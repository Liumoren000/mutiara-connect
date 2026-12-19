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
  return (local ? 'mc=' : '__Host-mc=') + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
    (value ? lifetime / 1000 : 0) + (local ? '' : '; Secure');
}

// Hosted identity comes exclusively from the platform. The loopback adapter supplies fixtures.
async function identity(request, env, fixture) {
  if (env.localPreview === true) {
    const names = {Participant:'Asha Lim', Organizer:'Ravi Tan', Reviewer:'Nur Ali', Guest:'Jo Lee'};
    if (!Object.hasOwn(names, fixture)) fail(400, 'Choose a local test profile.');
    return {id:'local-' + fixture, name:names[fixture], role:fixture === 'Guest' ? 'Participant' : fixture};
  }
  const id = request.headers.get('oai-authenticated-user-id');
  const email = request.headers.get('oai-authenticated-user-email')?.toLowerCase();
  if (!id || !email) fail(401, 'Please sign in with ChatGPT.');
  let name = request.headers.get('oai-authenticated-user-full-name') || 'Community member';
  if (request.headers.get('oai-authenticated-user-full-name-encoding') === 'percent-encoded-utf-8') {
    try { name = decodeURIComponent(name); } catch { name = 'Community member'; }
  }
  return {id:await hash(id), name:name.slice(0,80), role:email === env.ORGANIZER_EMAIL ? 'Organizer' : 'Participant'};
}

async function startSession(db, request, env, body, now, previous) {
  const profile = await identity(request, env, body.profile);
  const sid = token(32);
  const csrf = token(24);
  const digest = await hash(sid);
  const {id, name, role} = profile;
  await db.batch([
    db.prepare(`INSERT INTO members(id,name,role,joined) VALUES(?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name,
      role=CASE WHEN excluded.role='Organizer' THEN 'Organizer' WHEN members.role='Reviewer' THEN 'Reviewer' ELSE 'Participant' END`).bind(id,name,role,now),
    db.prepare('DELETE FROM sessions WHERE digest=? OR seen<=? OR created<=?').bind(previous, now-idle, now-lifetime),
    db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').bind(digest,id,csrf,now,now)
  ]);
  return cookie(sid, env.localPreview === true);
}

async function session(db, request, env, now) {
  const local = env.localPreview === true;
  const key = local ? 'mc=' : '__Host-mc=';
  const sid = (request.headers.get('cookie') || '').split(/;\s*/).find(x=>x.startsWith(key))?.slice(key.length);
  if (!sid || !/^[a-f0-9]{64}$/.test(sid)) return {digest:''};
  const digest = await hash(sid);
  const row = await db.prepare(`SELECT m.id,m.name,m.role,s.csrf,s.created,s.seen
    FROM sessions s JOIN members m ON m.id=s.member WHERE s.digest=?`).bind(digest).first();
  if (!row) return {digest};
  if (now-row.seen >= idle || now-row.created >= lifetime ||
      (!local && row.id !== await hash(request.headers.get('oai-authenticated-user-id') || ''))) {
    await db.prepare('DELETE FROM sessions WHERE digest=?').bind(digest).run();
    return {digest};
  }
  await db.prepare('UPDATE sessions SET seen=? WHERE digest=?').bind(now,digest).run();
  return {digest,user:row};
}
