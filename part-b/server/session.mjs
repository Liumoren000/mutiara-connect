const idle = 30 * 60 * 1000;
const lifetime = 8 * 60 * 60 * 1000;
const hex = bytes => Array.from(bytes, v => v.toString(16).padStart(2, '0')).join('');
const token = (n = 16) => hex(crypto.getRandomValues(new Uint8Array(n)));
const hash = async value => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
const requireRole = (user, ...allowed) => {
  if (!user) fail(401, 'Please sign in again. Your session has ended.');
  if (allowed.length && !allowed.includes(user.role)) fail(403, 'Your role cannot perform this action.');
};

function cookie(value, local) {
  return (local ? 'mc2=' : '__Host-mc2=') + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
    (value ? lifetime / 1000 : 0) + (local ? '' : '; Secure');
}

async function startSession(db, id, env, now, previous) {
  const sid = token(32);
  const csrf = token(24);
  const digest = await hash(sid);
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE digest=? OR seen<=? OR created<=?').bind(previous, now-idle, now-lifetime),
    db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').bind(digest,id,csrf,now,now)
  ]);
  return cookie(sid, env.localPreview === true);
}

async function session(db, request, env, now) {
  const local = env.localPreview === true;
  const key = local ? 'mc2=' : '__Host-mc2=';
  const sid = (request.headers.get('cookie') || '').split(/;\s*/).find(x=>x.startsWith(key))?.slice(key.length);
  if (!sid || !/^[a-f0-9]{64}$/.test(sid)) return {digest:''};
  const digest = await hash(sid);
  const row = await db.prepare(`SELECT m.id,m.name,m.role,s.csrf,s.created,s.seen
    FROM sessions s JOIN members m ON m.id=s.member JOIN accounts a ON a.member=m.id WHERE s.digest=? AND NOT EXISTS(SELECT 1 FROM member_controls WHERE member=m.id AND paused=1)`).bind(digest).first();
  if (!row) return {digest};
  if (now-row.seen >= idle || now-row.created >= lifetime) {
    await db.prepare('DELETE FROM sessions WHERE digest=?').bind(digest).run();
    return {digest};
  }
  await db.prepare('UPDATE sessions SET seen=? WHERE digest=?').bind(now,digest).run();
  return {digest,user:row};
}
