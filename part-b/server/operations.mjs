function auditEntry(db,actor,action,subject,now) {
  return db.prepare('INSERT INTO audit_log(actor,action,subject,at) VALUES(?,?,?,?)').bind(actor,action,subject,now);
}
async function manageMember(db,user,b,now) {
  const op=choose(b.operation,['pause','restore','revoke']),id=textField(b.id,80);
  if(!await db.prepare("SELECT id FROM members WHERE id=? AND role!='Organizer'").bind(id).first())
    fail(403,'Only participant and reviewer accounts can be managed here.');
  const writes=[];
  if(op!=='revoke') writes.push(db.prepare(`INSERT INTO member_controls(member,paused) VALUES(?,?)
    ON CONFLICT(member) DO UPDATE SET paused=excluded.paused`).bind(id,op==='pause'?1:0));
  writes.push(db.prepare('DELETE FROM sessions WHERE member=?').bind(id),auditEntry(db,user.id,op,id.slice(-10),now));
  await db.batch(writes);
  return {};
}

async function issueRecovery(db,user,b,now,env) {
  const entry=await db.prepare('SELECT * FROM accounts WHERE member=?').bind(user.id).first();
  await throttle(db,'recovery:'+user.id+':'+Math.floor(now/600000),now,6);
  const key=await passwordKey(env,validPassword(b.current),entry.salt,entry.iterations);
  if(!equalLengthSecret(entry.verifier,key)) fail(403,'Current password is incorrect.');
  const code=token(20).toUpperCase();
  const result=await db.prepare(`INSERT INTO member_controls(member,recovery)
    SELECT member,? FROM accounts WHERE member=? AND verifier=?
    ON CONFLICT(member) DO UPDATE SET recovery=excluded.recovery`).bind(await hash(code),user.id,key).run();
  changed(result,'Sign in again to issue a recovery code.');
  return {code};
}
async function recover(db,env,b,now,request) {
  const email=textField(b.email,160,5).toLowerCase(),code=await hash(textField(b.code,40,40).toUpperCase());
  const next=validPassword(b.next),window=Math.floor(now/600000);
  await db.prepare('DELETE FROM login_limits WHERE expires<=?').bind(now).run();
  await throttle(db,'reset:'+email+':'+window,now,6);
  await throttle(db,'reset-ip:'+(request.headers.get('cf-connecting-ip')||'local')+':'+window,now,50);
  const account=await db.prepare(`SELECT a.member FROM accounts a JOIN member_controls c ON c.member=a.member
    WHERE a.email=? AND c.recovery=? AND c.paused=0`).bind(email,code).first();
  if(!account) fail(400,'Invalid or expired recovery details.');
  const id=account.member,salt=token(),rounds=roundsFor(env);
  const verifier=await passwordKey(env,next,salt,rounds);
  const [result]=await db.batch([
    db.prepare(`UPDATE accounts SET salt=?,verifier=?,iterations=?,changed=? WHERE member=?
      AND EXISTS(SELECT 1 FROM member_controls WHERE member=? AND recovery=? AND paused=0)`)
      .bind(salt,verifier,rounds,now,id,id,code),
    db.prepare('DELETE FROM sessions WHERE member=? AND EXISTS(SELECT 1 FROM member_controls WHERE member=? AND recovery=?)').bind(id,id,code),
    db.prepare('UPDATE member_controls SET recovery=NULL,challenge=NULL,expires=NULL WHERE member=? AND recovery=?').bind(id,code)
  ]);
  changed(result,'This code is no longer available.');
  await auditEntry(db,id,'reset','',now).run();
  return {ok:true};
}

async function verifyEmail(db,user,b,now,env) {
  if(!env.RESEND_API_KEY||!env.MAIL_FROM) fail(503,'Email delivery has not been configured.');
  const scope=user.id+':'+Math.floor(now/600000);
  if(b.code!==undefined) {
    await throttle(db,'verify:'+scope,now,8);
    const result=await db.prepare(`UPDATE member_controls SET verified=?,challenge=NULL,expires=NULL
      WHERE member=? AND challenge=? AND expires>?`).bind(now,user.id,await hash(textField(b.code,12,12).toUpperCase()),now).run();
    changed(result,'Invalid or expired verification code.');
    return {ok:true};
  }
  await throttle(db,'send:'+scope,now,2);
  const {email}=await db.prepare('SELECT email FROM accounts WHERE member=?').bind(user.id).first();
  const code=token(6).toUpperCase();
  await db.prepare(`INSERT INTO member_controls(member,challenge,expires) VALUES(?,?,?)
    ON CONFLICT(member) DO UPDATE SET challenge=excluded.challenge,expires=excluded.expires`)
    .bind(user.id,await hash(code),now+600000).run();
  const res=await fetch('https://api.resend.com/emails',{method:'POST',
    headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({from:env.MAIL_FROM,to:[email],subject:'Verify your Mutiara Connect email',
      text:'Enter '+code+' in My account within ten minutes. If you did not request this code, ignore this message.'})});
  if(!res.ok) fail(503,'Delivery failed. Please try again later.');
  return {ok:true};
}

// Optional one-time classroom setup. No endpoint accepts a role, password or invitation for this step.
async function prepareWorkshop(db,env,now) {
  const marker='classroom-workshop-v1';
  if(!env.CLASSROOM_SETUP||await db.prepare('SELECT id FROM installation WHERE id=?').bind(marker).first())return;
  const users=JSON.parse(env.CLASSROOM_SETUP);
  const batch=[db.prepare('INSERT INTO installation VALUES(?)').bind(marker)];
  const rounds=roundsFor(env);
  for(const role of ['Participant','Reviewer']) {
    const {email,password}=users[role],salt=token(),id=token();
    if(!/^[a-z0-9-]+@example\.test$/.test(email))fail(503,'Invalid rehearsal settings.');
    const key=await passwordKey(env,validPassword(password),salt,rounds);
    batch.push(db.prepare('INSERT INTO members VALUES(?,?,?,?)').bind(id,'Demo '+role,role,now),
      db.prepare('INSERT INTO accounts VALUES(?,?,?,?,?,?)').bind(id,email,salt,key,rounds,now));
  }
  const day=myTime(now+14*86400000).slice(0,10),event=token(8);
  batch.push(db.prepare(`INSERT INTO events VALUES(?,'Bayan Lepas access workshop','Workshop','Community meeting room','bayan',?,2,
    'Classroom rehearsal. Review the route from the bus stop to the accessible entrance.','Open',1,1)`).bind(event,day+'T14:00'),
    db.prepare("INSERT INTO tasks VALUES(?,?,'Mark the accessible entrance','Venue team',?,'To do')").bind(token(8),event,day));
  try {await db.batch(batch);}
  catch(error){if(!await db.prepare('SELECT id FROM installation WHERE id=?').bind(marker).first())throw error;}
}
