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
const activation=crypto.randomUUID();
const setupHash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(activation))).toString('hex');
const env={DB:db,OWNER_SETUP_DIGEST:setupHash,PASSWORD_PEPPER:crypto.randomUUID()};
let now=Date.UTC(2026,11,19,8);
function client(name,environment=env) {
  const headers={'content-type':'application/json',origin,'x-mutiara':'portal'};
  const credentials={email:name+'@example.test',password:crypto.randomUUID()};
  async function call(action,body,status=200,extra={}) {
    const req=new Request(origin+'/api/'+action,{method:body?'POST':'GET',headers:{...headers,...extra},body:body?JSON.stringify(body):undefined});
    const res=await handle(req,environment,now);
    const data=await res.json();
    if(status!==null)assert.equal(res.status,status,action+' '+(data.error??''));
    if(['signup','login'].includes(action)&&res.ok){
      const cookie=res.headers.get('set-cookie');
      assert.match(cookie,/^__Host-mc2=.+HttpOnly; SameSite=Lax; Max-Age=28800; Secure/);
      headers.cookie=cookie.split(';')[0];
      headers['x-csrf-token']=(await call('state')).user.csrf;
    }
    return status===null?res.status:data;
  }
  return {call,headers,credentials,state:()=>call('state'),login:()=>call('login',credentials),
    signup:()=>call('signup',{...credentials,name,role:'Organizer',setup:name==='organizer'?activation:''})};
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
test('Registration defaults to participant and an activation code can only be used once',async()=>{
  db.prepare("INSERT INTO members VALUES('legacy','Earlier owner','Organizer',?)").bind(now).run();
  db.prepare("INSERT INTO registrations VALUES('first','walk','legacy',?,NULL,NULL)").bind(now).run();
  await Promise.all([a.signup(),b.signup(),org.signup(),reviewer.signup()]);
  assert.equal((await a.state()).user.role,'Participant');
  assert.equal((await org.state()).user.role,'Organizer');
  assert.equal((await org.state()).passes[0].event,'walk');
  await guest.call('signup',{name:'Another',email:'new@example.test',password:crypto.randomUUID(),setup:activation},403);
});
test('Reject repeated addresses, malformed mail, short passwords and incorrect credentials',async()=>{
  await guest.call('signup',{...a.credentials,email:a.credentials.email.toUpperCase(),name:'Other'},409);
  await guest.call('signup',{...a.credentials,email:'bad'},400);
  await guest.call('signup',{...a.credentials,password:'tiny'},400);
  await guest.call('login',{...a.credentials,password:crypto.randomUUID()},401);
  await guest.call('login',{...a.credentials,email:'missing@example.test'},401);
});
test('Salted password verifier and token digest are separate from account data',async()=>{
  const row=db.prepare('SELECT * FROM accounts WHERE email=?').bind(a.credentials.email).first();
  assert.notEqual(row.verifier,a.credentials.password);
  assert.equal(row.salt.length,32);
  assert.ok(!JSON.stringify(await a.state()).includes(row.verifier));
  assert.notEqual(db.prepare('SELECT digest FROM sessions WHERE member=?').bind(row.member).first().digest,a.headers.cookie.split('=')[1]);
});
test('Password change revokes every session and refuses the old password',async()=>{
  const other=client('other');await other.signup();
  const second=client('other');await second.call('login',other.credentials);
  const next=crypto.randomUUID();
  await other.call('password',{current:other.credentials.password,next});
  assert.ok(!(await second.state()).user);
  await other.call('login',other.credentials,401);
  await other.call('login',{email:other.credentials.email,password:next});
});
test('Login throttling blocks excess attempts',async()=>{
  const data={email:'limited@example.test',password:crypto.randomUUID()};
  for(let i=0;i<10;i++) await guest.call('login',data,401);
  await guest.call('login',data,429);
});
test('Reject unauthenticated, unauthorized, unrecognized cookie and cross-origin writes',async()=>{
  await guest.call('register',{event:'bay'},401);
  await a.call('event',event,403);await a.call('analytics',null,403);
  await a.call('register',{event:'bay'},403,{'x-csrf-token':'wrong'});
  await a.call('register',{event:'bay'},403,{origin:'https://other.test'});
  assert.ok(!(await a.call('state',null,200,{cookie:'__Host-mc2=invalid'})).user);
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
  await org.call('checkin',{event:id,pass,preview:true},409);
  await org.call('event',{...event,id,state:'Open',version:2,rehearsal:true});
  const preview=await org.call('checkin',{event:id,pass,preview:true});
  assert.equal(preview.name,'asha');
  assert.equal((await a.state()).passes[0].attended,null);
  await org.call('checkin',{event:id,pass},409);
  await org.call('checkin',{event:id,pass,...preview,proof:'wrong'},409);
  await org.call('checkin',{event:id,pass,...preview});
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
  const runtime={DB:openDB(file),localPreview:false,PASSWORD_PEPPER:crypto.randomUUID()};
  try {
    const u=client('durable',runtime);await u.signup();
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
// Exercise the same canvas pixel format as web/passes.js, without native BarcodeDetector.
function readGenerated(value,unit) {
  const ctx={window:{},Uint8ClampedArray,console};
  ctx.self=ctx.window;
  for(const file of ['vendor/encoder','vendor/reader','passes'])
    vm.runInNewContext(readFileSync('web/'+file+'.js','utf8'),ctx);
  const qr=ctx.window.encodePass(value),width=(qr.size+8)*unit;
  const data=new Uint8ClampedArray(width*width*4).fill(255);
  for(let y=0;y<width;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4;
    if(qr.getModule(Math.floor(x/unit)-4,Math.floor(y/unit)-4)){
      data[i]=16;data[i+1]=46;data[i+2]=38;
    }
  }
  ctx.document={createElement:()=>({getContext:()=>({
    drawImage(){},getImageData:()=>({data,width,height:width})
  })})};
  return ctx.decodeFrame({width,height:width});
}
test('QR encoder and independent decoder round-trip a generated pass',async()=>{
  assert.equal(await readGenerated(pass,10),pass);
});
test('Previously unreadable passes decode at three different image scales',async()=>{
  for(const value of ['MC-1A3A4BF72E33167F5AA7E805','MC-545EB013C5EB4CA5B17BD89F','MC-29BE73A7982F54B816C52089']){
    for(const unit of [4,8,10])assert.equal(await readGenerated(value,unit),value);
  }
});
test('CSV quotes formulas, HTML escapes input, PDF page count is correct',async()=>{
  const ctx={window:{MutiaraData:{zones:[]}},document:{querySelector:()=>null},TextEncoder,Blob};
  for(const f of ['exports','portal'])vm.runInNewContext(readFileSync('web/'+f+'.js','utf8'),ctx);
  assert.equal(ctx.csvCell(' =A1'),'"\' =A1"');
  assert.equal(vm.runInNewContext("esc('<demo>')",ctx),'&lt;demo&gt;');
  assert.match(await ctx.pdfPages([new Uint8Array(),new Uint8Array()]).text(),/Count 2/);
});

test('Notices use Malaysia dates and stay stable across reloads and midnight',async()=>{
  const d=openDB();
  try{
    const at=async t=>(await handle(new Request(origin+'/api/state'),{DB:d},t)).json();
    const t=Date.UTC(2026,11,19,16,3);
    const a=await at(t);
    assert.equal(a.now,'2026-12-20T00:03');
    assert.equal(a.notices.length,5);
    assert.equal(a.notices.find(n=>n.id==='N004').start,'2026-12-20');
    assert.deepEqual((await at(t+86400000)).notices,a.notices);
    assert.ok(a.notices.every(n=>n.state==='Published'));
  }finally{d.close();}
});
test('Staff publication, withdrawal and stale notice writes obey role and version checks',async()=>{
  await org.login();await a.login();await reviewer.login();
  const sample={...(await org.state()).notices[0],title:'Sample detour near the hall',state:'Draft'};
  delete sample.id;
  await guest.call('notice',sample,401);
  await a.call('notice',sample,403);
  await reviewer.call('notice',sample,403);
  for(const invalid of [{end:'2024-01-01'},{zone:'other'},{severity:'Bad'},{state:'Live'},{start:'2026-02-30'}]){
    await org.call('notice',{...sample,...invalid},400);
  }
  const {id}=await org.call('notice',sample);
  const find=async c=>(await c.state()).notices.find(n=>n.id===id);
  assert.equal((await find(org)).state,'Draft');
  for(const c of [guest,a,reviewer])assert.equal(await find(c),undefined);
  const update={...sample,id,state:'Published',version:1};
  await org.call('notice',update);
  assert.equal((await find(guest)).version,2);
  await org.call('notice',{...update,title:'Stale edit'},409);
  assert.equal((await find(a)).title,sample.title);
  await org.call('notice',{...update,version:2,state:'Draft'});
  assert.equal(await find(guest),undefined);
});
test('Only published notices for a map area count, with inclusive start and end dates',()=>{
  const ctx={window:{MutiaraData:{zones:[]}},document:{querySelector:()=>null}};
  for(const f of ['portal','notices'])vm.runInNewContext(readFileSync('web/'+f+'.js','utf8'),ctx);
  const n={zone:'bayan',state:'Published',start:'2027-01-01',end:'2027-01-03'};
  ctx.sample=n;
  vm.runInNewContext("state={now:'2027-01-01T12:00',notices:[sample,{...sample,state:'Draft'},{...sample,zone:'town'}]}",ctx);
  assert.equal(ctx.areaNotices('bayan').length,1);
  assert.equal(ctx.noticePhase(n),'Active');
  assert.equal(ctx.noticePhase(n,n.end),'Active');
  assert.equal(ctx.noticePhase(n,'2026-12-31'),'Upcoming');
  assert.equal(ctx.noticePhase(n,'2027-01-04'),'Archived');
});

test('Organizer access controls preserve records, revoke sessions and keep the log private',async()=>{
  const c=client('member-controls');await c.signup();
  const code=(await c.state()).user.code;
  const {id}=(await org.state()).members.find(m=>m.id.endsWith(code));
  await c.call('role',{id,operation:'restore'},403);
  await org.call('role',{id,operation:'revoke'});
  assert.ok(!(await c.state()).user);
  await c.login();
  await org.call('role',{id,operation:'pause'});
  assert.ok(!(await c.state()).user);await c.call('login',c.credentials,401);
  await org.call('role',{id,operation:'restore'});await c.login();
  const log=(await org.state()).audit;
  assert.ok(log.some(x=>x.subject===code&&x.action==='pause'));
  for(const value of [pass,c.credentials.password,c.credentials.email])assert.ok(!JSON.stringify(log).includes(value));
  for(const client of [guest,c,reviewer])assert.ok(!('audit' in await client.state()));
  await org.call('role',{id:'legacy',operation:'pause'},403);
});
test('Recovery codes rotate, work only once and invalidate all other sessions',async()=>{
  const c=client('rescue');await c.signup();
  const {password:current,email}=c.credentials,next=crypto.randomUUID();
  await c.call('recovery-code',{current:next},403);
  const first=await c.call('recovery-code',{current}),last=await c.call('recovery-code',{current});
  assert.equal((await c.state()).user.hasCode,true);
  await guest.call('recover',{email,next,...first},400);
  await guest.call('recover',{email,next,...last});
  await guest.call('recover',{email,next,...last},400);
  assert.ok(!(await c.state()).user);
  await c.call('login',c.credentials,401);await c.call('login',{email,password:next});
  assert.equal((await c.state()).user.hasCode,false);
});
test('Email confirmation uses a mocked inbox, expires and can only be redeemed once',async()=>{
  const c=client('mail');await c.signup();await c.call('verify-email',{},503);
  const original=globalThis.fetch,at=now;let code;
  env.RESEND_API_KEY='test';env.MAIL_FROM='test@example.test';
  try {
    globalThis.fetch=async(url,opts)=>{
      assert.equal(url,'https://api.resend.com/emails');
      const payload=JSON.parse(opts.body);assert.deepEqual(payload.to,[c.credentials.email]);
      code=payload.text.split(' ')[1];return new Response('{}');
    };
    await c.call('verify-email',{});now+=600001;
    await c.call('verify-email',{code},409);await c.call('verify-email',{});
    await c.call('verify-email',{code});await c.call('verify-email',{code},409);
    assert.ok((await c.state()).user.verified);
  } finally {globalThis.fetch=original;now=at;delete env.RESEND_API_KEY;delete env.MAIL_FROM;}
});
test('A cancelled, broken, oversized or superseded scan cannot restore a previous pass',async()=>{
  const field={value:pass},upload={},video={isConnected:true},camera={},info={};
  const ctx={window:{},clearTimeout,setTimeout,$:s=>({'#checkin':{elements:{pass:field}},'#upload':upload,'#video':video,'#camera':camera,'#scan-info':info})[s]};
  vm.runInNewContext(readFileSync('web/passes.js','utf8'),ctx);ctx.setupScanner();
  ctx.createImageBitmap=async f=>{if(f.bad)throw Error();return {close(){},value:f.value};};
  ctx.decodeFrame=async img=>img.value;
  const read=file=>upload.onchange({target:{files:[file]}});
  for(const invalid of [{bad:true},{value:'foreign'},{size:8000001}]){
    await read({value:pass});assert.equal(field.value,pass);await read(invalid);assert.equal(field.value,'');
  }
  await read({value:pass});upload.oncancel();assert.equal(field.value,'');
  let resolve;
  const slow=read({value:new Promise(done=>resolve=done)});
  await read({bad:true});resolve(pass);await slow;assert.equal(field.value,'');
  await read({value:pass});await camera.onclick();assert.equal(field.value,'');
});
test('Normal check-in enforces the start window, confirmation timeout and version changes',async()=>{
  await org.login();await a.login();
  const meeting={...event,starts:new Date(now+28800000+3600000).toISOString().slice(0,16),state:'Open'};
  const {id}=await org.call('event',meeting);
  const data={event:id,...await a.call('register',{event:id})},preview={...data,preview:true};
  await org.call('checkin',preview,409);
  const saved=now;
  try{
    now=Date.parse(meeting.starts+':00+08:00')-1800000;await org.login();
    const ticket=await org.call('checkin',preview);
    now+=120001;await org.call('checkin',{...data,...ticket},409);
    const second=await org.call('checkin',preview);
    await org.call('event',{...meeting,id,version:1,title:'Renamed meeting'});
    await org.call('checkin',{...data,...second},409);
    now+=3*3600000;await org.login();await org.call('checkin',preview,409);
  }finally{now=saved;}
});

test('Optional classroom provisioning runs once and never creates another organizer',async()=>{
  const store=openDB(),p=client('demo-student'),r=client('demo-reviewer');
  const settings={...env,DB:store,CLASSROOM_SETUP:JSON.stringify({Participant:p.credentials,Reviewer:r.credentials})};
  try{
    const visitor=client('visitor',settings);
    for(let i=0;i<2;i++)assert.equal((await visitor.state()).events.length,5);
    assert.equal(store.prepare("SELECT count(*) AS n FROM members WHERE role='Organizer'").first().n,0);
    for(const [person,role] of [[p,'Participant'],[r,'Reviewer']]){
      const c=client('session',settings);
      await c.call('login',person.credentials);
      assert.equal((await c.state()).user.role,role);
    }
  }finally{store.close();}
});
