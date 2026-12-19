import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import {openDB,preview} from '../local.mjs';
const {handle}=await import('../dist/server/index.js');
const origin='https://mutiara.test';
const db=openDB();
const env={DB:db,ORGANIZER_EMAIL:'organizer@example.test'};
let now=Date.UTC(2026,11,19,8);
function client(name,environment=env) {
  const headers={'content-type':'application/json',origin,'x-mutiara':'portal'};
  if(name) Object.assign(headers,{'oai-authenticated-user-id':name,'oai-authenticated-user-email':name+'@example.test'});
  async function call(action,body,status=200,extra={}) {
    const req=new Request(origin+'/api/'+action,{method:body?'POST':'GET',headers:{...headers,...extra},body:body?JSON.stringify(body):undefined});
    const res=await handle(req,environment,now);
    const data=await res.json();
    if(status!==null)assert.equal(res.status,status,action+' '+(data.error??''));
    if(action==='login'&&res.ok){
      const cookie=res.headers.get('set-cookie');
      assert.match(cookie,/^__Host-mc=.+HttpOnly; SameSite=Lax; Max-Age=28800; Secure/);
      headers.cookie=cookie.split(';')[0];
      headers['x-csrf-token']=(await call('state')).user.csrf;
    }
    return status===null?res.status:data;
  }
  return {call,headers,state:()=>call('state'),login:()=>call('login',{profile:'Organizer'})};
}
const guest=client(),a=client('asha'),b=client('bala'),org=client('organizer'),reviewer=client('review');
const event={title:'Access survey',kind:'Workshop',venue:'Meeting hall',zone:'town',starts:'2027-04-12T09:00',capacity:1,description:'Discuss street access together.',state:'Draft'};
let id,pass,caseID;
test('Public seed is repeatable and contains no private fields',async()=>{
  const s=await guest.state();assert.equal(s.events.length,4);assert.equal((await guest.state()).events.length,4);
  for(const k of ['user','members','passes','roster','concerns','tasks'])assert.ok(!(k in s));
});
test('HTTPS redirect and browser response headers',async()=>{
  assert.equal((await handle(new Request('http://mutiara.test/'),env)).status,308);
  const page=await handle(new Request(origin+'/'),env);
  assert.match(page.headers.get('content-security-policy'),/object-src 'none'/);
  assert.equal(page.headers.get('cache-control'),'no-store');
});
test('Hosted login requires platform identity and ignores requested staff profile',async()=>{
  await guest.call('login',{profile:'Organizer'},401);
  await Promise.all([a.login(),b.login(),org.login(),reviewer.login()]);
  assert.equal((await a.state()).user.role,'Participant');
  assert.equal((await org.state()).user.role,'Organizer');
});
test('Reject unauthenticated, unauthorized, mismatched identity and cross-origin writes',async()=>{
  await guest.call('register',{event:'bay'},401);
  await a.call('event',event,403);await a.call('analytics',null,403);
  await a.call('register',{event:'bay'},403,{'x-csrf-token':'wrong'});
  await a.call('register',{event:'bay'},403,{origin:'https://other.test'});
  const other=client('test');await other.login();
  assert.ok(!(await other.call('state',null,200,{'oai-authenticated-user-id':'another'})).user);
});
test('Organizer assigns reviewer and revokes the old session',async()=>{
  const member=(await reviewer.state()).user;
  const record=(await org.state()).members.find(m=>m.id.endsWith(member.code));
  await org.call('role',{id:record.id,role:'Organizer'},400);
  await org.call('role',{id:record.id,role:'Reviewer'});
  assert.ok(!(await reviewer.state()).user);
  await reviewer.login();assert.equal((await reviewer.state()).user.role,'Reviewer');
});
test('Validate dates, capacity and field types on the server',async()=>{
  for(const change of [{starts:'2027-02-30T09:01'},{capacity:-1},{title:3},{zone:'bad'}])
    await org.call('event',{...event,...change},400);
});
test('Draft visibility, publication and stale edit detection',async()=>{
  id=(await org.call('event',event)).id;
  assert.ok(!(await guest.state()).events.some(e=>e.id===id));
  await a.call('register',{event:id},404);
  await org.call('event',{...event,id,state:'Open',version:1});
  await org.call('event',{...event,id,version:1},409);
  assert.ok((await guest.state()).events.some(e=>e.id===id));
});
test('Concurrent booking of last seat issues exactly one pass',async()=>{
  const statuses=await Promise.all([a,b].map(u=>u.call('register',{event:id},null)));
  assert.deepEqual([...statuses].sort(),[200,409]);
  const winner=statuses[0]===200?a:b;
  await winner.call('register',{event:id},409);
  await winner.call('cancel',{event:id});
  pass=(await a.call('register',{event:id})).pass;
  assert.match(pass,/^MC-[A-F0-9]{24}$/);
  assert.equal((await b.state()).passes.length,0);
  await org.call('event',{...event,id,version:2},409);
});
test('Check-in requires staff and rejects a wrong meeting, reuse and late cancellation',async()=>{
  await a.call('checkin',{event:id,pass},403);
  await org.call('checkin',{event:'walk',pass},409);
  await org.call('checkin',{event:id,pass});
  await org.call('checkin',{event:id,pass},409);
  await a.call('cancel',{event:id},409);
  assert.equal((await a.state()).passes[0].attended,now);
});
test('Committee task transitions persist and reject a stale status',async()=>{
  const fields={event:id,title:'Check projector',assignee:'Logistics',due:'2027-04-10'};
  await reviewer.call('task',fields,403);
  const t=await org.call('task',fields);
  const move={id:t.id,event:id,previous:'To do',status:'Done'};
  await org.call('task-status',move);await org.call('task-status',move,409);
});
test('Reviewer score updates in place, counts match and roster stays private',async()=>{
  const review={event:id,rating:4,note:'Check access.'};
  await a.call('review',review,403);await reviewer.call('review',review);
  await reviewer.call('review',{...review,rating:5});
  const data=await reviewer.call('analytics'),e=data.events.find(e=>e.id===id);
  assert.deepEqual([e.booked,e.attended,e.done,e.score],[1,1,1,5]);
  assert.ok(!(await reviewer.state()).roster);
  assert.equal((await org.state()).reviews.length,1);
});
test('Concern consent, visibility, follow-up, stage order and resolution',async()=>{
  const fields={zone:'bayan',category:'Noise',description:'Please check evening construction noise.'};
  await a.call('concern',fields,400);
  caseID=(await a.call('concern',{...fields,consent:true})).id;
  const msg={id:caseID,note:'A useful update'};
  assert.equal((await b.state()).concerns.length,0);
  await b.call('follow',msg,404);await a.call('respond',{...msg,stage:1},403);
  await a.call('follow',msg);await org.call('respond',{...msg,stage:2},409);
  for(let stage=1;stage<4;stage++)await org.call('respond',{...msg,stage});
  assert.equal((await a.state()).concerns[0].history.length,5);
  await a.call('follow',msg,409);
});
test('Logout, idle expiry and absolute lifetime invalidate server sessions',async()=>{
  await a.call('logout',{});assert.ok(!(await a.state()).user);
  now+=1800000;assert.ok(!(await b.state()).user);
  await b.login();
  for(let i=0;i<31;i++){now+=900000;assert.ok((await b.state()).user);}
  now+=900000;assert.ok(!(await b.state()).user);
});
test('SQLite file survives restart and authorized session is restored',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'mc-'));
  const file=join(folder,'state.sqlite');
  const runtime={DB:openDB(file)};
  try {
    const u=client('durable',runtime);await u.login();
    const p=await u.call('register',{event:'bay'});
    runtime.DB.close();runtime.DB=openDB(file);
    assert.equal((await u.state()).passes[0].pass,p.pass);
  } finally{runtime.DB.close();rmSync(folder,{recursive:true});}
});
test('Local adapter serves the UI and real HTTP API only on loopback',async()=>{
  const server=preview(db).listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  try {
    const base='http://127.0.0.1:'+server.address().port;
    assert.match(await (await fetch(base)).text(),/Mutiara Connect/);
    assert.equal((await (await fetch(base+'/api/state')).json()).local,true);
    assert.equal((await fetch(base+'/community.sqlite')).status,404);
  } finally{server.close();}
});
test('QR encoder and separate decoder round-trip a generated pass',()=>{
  const ctx={window:{},Uint8ClampedArray,console};
  for(const f of ['encoder','reader'])vm.runInNewContext(readFileSync('web/vendor/'+f+'.js','utf8'),ctx);
  const qr=ctx.window.encodePass(pass),width=(qr.size+8)*8;
  const data=new Uint8ClampedArray(width*width*4).fill(255);
  for(let y=0;y<width;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4;
    if(qr.getModule(Math.floor(x/8)-4,Math.floor(y/8)-4))data.fill(0,i,i+3);
  }
  const decoder=new ctx.QrCode();
  let decoded;decoder.callback=(err,value)=>{if(err)throw Error(err);decoded=value.result;};
  decoder.decode({width,height:width,data});assert.equal(decoded,pass);
});
test('CSV quotes formulas, HTML escapes input, PDF page count is correct',async()=>{
  const ctx={window:{MutiaraData:{zones:[]}},document:{querySelector:()=>null},TextEncoder,Blob};
  for(const f of ['exports','portal'])vm.runInNewContext(readFileSync('web/'+f+'.js','utf8'),ctx);
  assert.equal(ctx.csvCell(' =A1'),'"\' =A1"');
  assert.equal(vm.runInNewContext("esc('<demo>')",ctx),'&lt;demo&gt;');
  assert.match(await ctx.pdfPages([new Uint8Array(),new Uint8Array()]).text(),/Count 2/);
});
