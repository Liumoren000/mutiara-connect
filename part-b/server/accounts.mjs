const encoder = new TextEncoder();
// Hosted Web Crypto caps a single derivation. The HMAC key is stored outside D1.
const roundsFor = env => env.localPreview ? 600000 : 100000;
const setupMarker = 'organizer-activation-used';
async function passwordKey(env,password,salt,iterations) {
  const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({
    name:'PBKDF2', hash:'SHA-256', salt:encoder.encode(salt), iterations
  },key,256);
  if (env.localPreview) return hex(new Uint8Array(bits));
  if (!env.PASSWORD_PEPPER) fail(503,'Account verification is unavailable.');
  const pepper=await crypto.subtle.importKey('raw',encoder.encode(env.PASSWORD_PEPPER),
    {name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC',pepper,bits)));
}
function equalLengthSecret(a,b) {
  if(!a || !b || a.length!==b.length) return false;
  let difference=0;
  for(let i=0;i<a.length;i++) difference|=a.charCodeAt(i)^b.charCodeAt(i);
  return difference===0;
}
function validPassword(raw) {
  if(typeof raw!=='string'||raw.length<12||raw.length>128||!raw.trim())
    fail(400,'Use 12 to 128 characters for your password.');
  return raw;
}
async function throttle(db, identifier, now, limit) {
  const bucket=await hash(identifier);
  const result=await db.prepare(`INSERT INTO login_limits VALUES(?,1,?)
    ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits`)
    .bind(bucket,now+10*60*1000).first();
  if(result.hits>limit) fail(429,'Too many attempts. Please try again in ten minutes.');
  return bucket;
}
async function authenticate(db,env,request,body,action,now) {
  const rounds=roundsFor(env);
  const email=textField(body.email,160,5).toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400,'Enter a valid email address.');
  const password=validPassword(body.password);
  await db.prepare('DELETE FROM login_limits WHERE expires<=?').bind(now).run();
  const ip=request.headers.get('cf-connecting-ip');
  if(ip) await throttle(db,'ip:'+ip,now,80);
  const bucket=await throttle(db,'account:'+email,now,10);
  const existing=await db.prepare('SELECT a.*,c.paused FROM accounts a LEFT JOIN member_controls c ON c.member=a.member WHERE a.email=?').bind(email).first();
  if(action==='login') {
    const verifier=await passwordKey(env,password,existing?.salt??token(),existing?.iterations??rounds);
    if(!existing || existing.paused || !equalLengthSecret(verifier,existing.verifier))
      fail(401,'Email or password is incorrect.');
    await db.prepare('DELETE FROM login_limits WHERE bucket=?').bind(bucket).run();
    return existing.member;
  }
  const name=textField(body.name,80,2);
  if(existing) fail(409,'Account unavailable. Try signing in or choose another email.');
  const owner=Boolean(body.setup);
  const role=owner?'Organizer':'Participant';
  if(owner && (!equalLengthSecret(await hash(textField(body.setup,100)),env.OWNER_SETUP_DIGEST) ||
    await db.prepare('SELECT id FROM installation WHERE id=?').bind(setupMarker).first()))
    fail(403,'Invalid or already used organizer code.');
  // Reuse the original organizer primary key, so registrations and attendance remain linked.
  const previous=owner?await db.prepare(`SELECT id FROM members WHERE role='Organizer'
    AND NOT EXISTS(SELECT 1 FROM accounts WHERE accounts.member=members.id) ORDER BY joined LIMIT 1`).first():null;
  const member=previous?.id??token();
  const salt=token(), verifier=await passwordKey(env,password,salt,rounds);
  const updates=[];
  if(owner) updates.push(db.prepare('INSERT INTO installation VALUES(?)').bind(setupMarker));
  updates.push(previous?db.prepare('UPDATE members SET name=? WHERE id=?').bind(name,member):
    db.prepare('INSERT INTO members VALUES(?,?,?,?)').bind(member,name,role,now));
  updates.push(db.prepare('INSERT INTO accounts VALUES(?,?,?,?,?,?)').bind(member,email,salt,verifier,rounds,now));
  updates.push(db.prepare('DELETE FROM sessions WHERE member=?').bind(member));
  try { await db.batch(updates); }
  catch(error) {
    if(/unique|constraint/i.test(error.message)) fail(409,'This email or setup code has already been used.');
    throw error;
  }
  return member;
}
async function changePassword(db,user,body,now,env) {
  const rounds=roundsFor(env);
  const next=validPassword(body.next);
  const old=validPassword(body.current);
  if(next===old) fail(400,'Choose a different password.');
  const entry=await db.prepare('SELECT * FROM accounts WHERE member=?').bind(user.id).first();
  await throttle(db,'change:'+user.id+':'+Math.floor(now/600000),now,8);
  if(!entry || !equalLengthSecret(await passwordKey(env,old,entry.salt,entry.iterations),entry.verifier))
    fail(403,'Current password is incorrect.');
  const salt=token(), verifier=await passwordKey(env,next,salt,rounds);
  const [result]=await db.batch([
    db.prepare('UPDATE accounts SET salt=?,verifier=?,iterations=?,changed=? WHERE member=? AND verifier=?')
      .bind(salt,verifier,rounds,now,user.id,entry.verifier),
    db.prepare('UPDATE member_controls SET recovery=NULL,challenge=NULL,expires=NULL WHERE member=?').bind(user.id),
    db.prepare('DELETE FROM sessions WHERE member=?').bind(user.id)
  ]);
  changed(result,'Account changed. Please sign in again.');
}
