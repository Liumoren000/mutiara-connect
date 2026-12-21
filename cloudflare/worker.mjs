// Only the Worker talks to the existing server. No browser redirects or second database.
const backend = 'https://mutiara-community-bowen.supplecoast4.chatgpt.site';
const reads = new Set(['/api/state', '/api/analytics']);
const writes = new Set([
  'signup', 'login', 'logout', 'password', 'recovery-code', 'recover', 'verify-email', 'event', 'notice', 'register',
  'cancel', 'checkin', 'task', 'task-status', 'role', 'review', 'concern', 'follow', 'respond'
].map(action => '/api/' + action));
const sessionActions = new Set(['/api/login','/api/signup','/api/logout','/api/password']);
const jsonHeaders = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'private, no-store',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin'
};
function error(status, message) {
  return Response.json({error:message}, {status, headers:jsonHeaders});
}
function unavailable() {
  return error(502, 'The portal is temporarily unavailable. Please try again.');
}

// Bound chunked requests even when their Content-Length is missing.
async function readJsonBytes(stream) {
  const buffer = new Uint8Array(16384);
  const reader = stream?.getReader();
  let used = 0;
  while (reader) {
    const {done, value} = await reader.read();
    if (done) break;
    if (used + value.length > buffer.length) {
      await reader.cancel();
      return null;
    }
    buffer.set(value, used);
    used += value.length;
  }
  return buffer.subarray(0, used);
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (url.protocol !== 'https:') {
      if (request.method !== 'GET') return error(400, 'HTTPS is required.');
      url.protocol = 'https:';
      return Response.redirect(url.href, 308);
    }
    if (!reads.has(path) && !writes.has(path)) return error(404, 'Not found.');
    const write = writes.has(path);
    if (request.method !== (write ? 'POST' : 'GET')) return error(405, 'Method not allowed.');

    const incoming = request.headers;
    const headers = new Headers({accept:'application/json'});
    if (write) {
      // Check the browser's origin before mapping it to the fixed upstream origin.
      const site = incoming.get('sec-fetch-site');
      if (incoming.get('origin') !== url.origin || incoming.get('x-mutiara') !== 'portal' ||
          (site && site !== 'same-origin')) return error(403, 'Submit from this portal.');
      if (incoming.get('content-type')?.split(';')[0].trim() !== 'application/json')
        return error(415, 'JSON is required.');
      if (Number(incoming.get('content-length')) > 16384) return error(413, 'Request too large.');
      headers.set('origin', backend);
      headers.set('content-type', 'application/json');
      headers.set('x-mutiara', 'portal');
      if (incoming.has('x-csrf-token')) headers.set('x-csrf-token', incoming.get('x-csrf-token'));
    }
    const session = incoming.get('cookie')?.split(/;\s*/).find(c => /^__Host-mc2=[0-9a-f]{64}$/.test(c));
    if (session) headers.set('cookie', session);
    try {
      const body = write ? await readJsonBytes(request.body) : undefined;
      if (body === null) return error(413, 'Request too large.');
      const response = await fetch(backend + path, {
        method:request.method, headers, redirect:'manual', body
      });
      if ((response.status >= 300 && response.status < 400) ||
          response.headers.get('content-type')?.split(';')[0] !== 'application/json') return unavailable();
      const outgoing = new Headers(jsonHeaders);
      if (response.ok && sessionActions.has(path)) {
        const cookies = response.headers.getSetCookie?.() ?? response.headers.getAll('Set-Cookie');
        const login = path === '/api/login' || path === '/api/signup';
        const value = cookies.map(c => c.split(';')[0]).find(c =>
          login ? /^__Host-mc2=[0-9a-f]{64}$/.test(c) : c === '__Host-mc2=');
        if (!value) return unavailable();
        outgoing.set('set-cookie', value + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + (login ? 28800 : 0));
      }
      return new Response(response.body, {status:response.status, headers:outgoing});
    } catch {
      return unavailable();
    }
  }
};
