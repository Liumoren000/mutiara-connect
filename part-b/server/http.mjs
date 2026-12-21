const security = {
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'strict-origin-when-cross-origin',
  'Cache-Control':'no-store',
  'Content-Security-Policy':"default-src 'self'; script-src 'self' https://unpkg.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://tile.openstreetmap.org https://unpkg.com; frame-src https://www.openstreetmap.org; object-src 'none'; base-uri 'none'; form-action 'self'"
};
function answer(body, status=200, headers={}) {
  return new Response(JSON.stringify(body),{status,headers:{...security,'Content-Type':'application/json; charset=utf-8',...headers}});
}
async function handle(request, env, now=Date.now()) {
  try {
    const url=new URL(request.url);
    const local=env.localPreview===true;
    if (!local && url.protocol!=='https:') {
      url.protocol='https:';
      return Response.redirect(url,308);
    }
    if (!url.pathname.startsWith('/api/')) {
      const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
      if (!Object.hasOwn(assets,file)) return answer({error:'Not found.'},404);
      const mime=file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'text/plain';
      return new Response(assets[file],{headers:{...security,'Content-Type':mime+'; charset=utf-8'}});
    }
    const db=env.DB;
    const action=url.pathname.slice(5);
    const {user,digest}=await session(db,request,env,now);
    if (request.method==='GET') {
      if (action==='state') {
        await prepareWorkshop(db,env,now);
        const data=await dashboard(db,user,local,now);
        if(data.user) data.user.mailEnabled=!!(env.RESEND_API_KEY&&env.MAIL_FROM);
        return answer(data);
      }
      if (action==='analytics') {
        requireRole(user,'Reviewer','Organizer');
        return answer({events:await listEvents(db,user.role==='Organizer')});
      }
      return answer({error:'Unknown resource.'},404);
    }
    if (request.method!=='POST') fail(405,'Method not allowed.');
    if (request.headers.get('origin')!==url.origin || request.headers.get('x-mutiara')!=='portal')
      fail(403,'Use the portal to submit this request.');
    if (request.headers.get('content-type')?.split(';')[0]!=='application/json') fail(415,'JSON is required.');
    if (+request.headers.get('content-length')>16384) fail(413,'Request too large.');
    const reader=request.body?.getReader();
    let raw='', size=0;
    const decoder=new TextDecoder();
    while (reader) {
      const {done,value}=await reader.read();
      if (done) break;
      size+=value.byteLength;
      if (size>16384) {await reader.cancel();fail(413,'Request too large.');}
      raw+=decoder.decode(value,{stream:true});
    }
    raw+=decoder.decode();
    let body;
    try {body=JSON.parse(raw);} catch {fail(400,'Invalid JSON.');}
    if (!body || Array.isArray(body) || typeof body!=='object') fail(400,'Invalid fields.');
    if (action==='login' || action==='signup') {
      const id=await authenticate(db,env,request,body,action,now);
      await auditEntry(db,id,action,'',now).run();
      const value=await startSession(db,id,env,now,digest);
      return answer({ok:true},200,{'Set-Cookie':value});
    }
    if(action==='recover') return answer(await recover(db,env,body,now,request));
    requireRole(user);
    if (request.headers.get('x-csrf-token')!==user.csrf) fail(403,'Your session changed. Reload before continuing.');
    if (action==='password') {
      await changePassword(db,user,body,now,env);
      await auditEntry(db,user.id,action,'',now).run();
      return answer({ok:true},200,{'Set-Cookie':cookie('',local)});
    }
    if (action==='logout') {
      await db.prepare('DELETE FROM sessions WHERE digest=?').bind(digest).run();
      await auditEntry(db,user.id,action,'',now).run();
      return answer({ok:true},200,{'Set-Cookie':cookie('',local)});
    }
    let result;
    if(action==='recovery-code') result=await issueRecovery(db,user,body,now,env);
    else if(action==='verify-email') result=await verifyEmail(db,user,body,now,env);
    else if(action==='notice') result=await writeNotice(db,user,body,now);
    else result=await mutate(db,user,action,body,now);
    if(!(action==='checkin'&&body.preview===true) && !(action==='role'&&body.operation)) {
      const target=action==='role'?body.id.slice(-10)+' · '+body.role:
        ['recovery-code','verify-email'].includes(action)?'':result.id || body.event || '';
      await auditEntry(db,user.id,action,target,now).run();
    }
    return answer(result);
  } catch(error) {
    if (error.status) return answer({error:error.message},error.status);
    console.error('Portal request failed',error.name);
    return answer({error:'The server could not complete the request. Please retry.'},500);
  }
}
export default {fetch:(request,env)=>handle(request,env)};
export {handle};
