// Run from part-b with Node 24. Each test uses generated identities and an isolated database.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import './build.mjs';
import {openDB} from '../part-b/local.mjs';
import worker from './worker.mjs';
const {handle} = await import('../part-b/dist/server/index.js');
const destination = 'https://mutiara-connect.example.workers.dev';
const original = 'https://portal.example.test';
const writeHeaders = {'content-type':'application/json','x-mutiara':'portal','sec-fetch-site':'same-origin'};
const request = (host, action, data, headers={}) => new Request(host + '/api/' + action, data === undefined
  ? {headers} : {method:'POST', headers:{...writeHeaders,origin:host,...headers}, body:JSON.stringify(data)});

test('Every local script and stylesheet is published without server files or the previous host', () => {
  const dir = new URL('public/', import.meta.url);
  const files = readdirSync(dir, {recursive:true,withFileTypes:true}).filter(f=>f.isFile());
  assert.ok(files.every(f => /\.(js|css|html)$/.test(f.name) || ['_headers','COPYING','LICENSE'].includes(f.name)));
  for (const item of files) assert.doesNotMatch(readFileSync(item.parentPath + '/' + item.name, 'utf8'), /chatgpt\.site/i);
  for (const [,path] of readFileSync(new URL('index.html',dir),'utf8').matchAll(/(?:src|href)="\/([^"]+)"/g)) {
    assert.ok(readFileSync(new URL(path, dir)).length > 0);
  }
});

test('An existing account sees its booking and complaint after a fresh sign-in on the new host', async t => {
  const db = openDB();
  t.after(()=>db.close());
  const env = {DB:db, PASSWORD_PEPPER:crypto.randomUUID()};
  const api = req => handle(req,env,Date.UTC(2026,11,19,8));
  const credentials = {email:'community@example.test',password:crypto.randomUUID()};
  const signup = await api(request(original,'signup',{...credentials,name:'Participant'}));
  assert.equal(signup.status,200);
  const old = {cookie:signup.headers.get('set-cookie').split(';')[0]};
  const saved = await (await api(request(original,'state',undefined,old))).json();
  old['x-csrf-token'] = saved.user.csrf;
  const booking = await (await api(request(original,'register',{event:'walk'},old))).json();
  assert.ok(booking.pass);
  const complaint = await (await api(request(original,'concern',{
    zone:'town',category:'Noise',description:'Please check evening work noise.',consent:true
  },old))).json();
  assert.ok(complaint.id);
  t.mock.method(globalThis, 'fetch', async (url,init) => {
    const upstream = new Request(url,init);
    assert.equal(upstream.redirect,'manual');
    assert.ok(upstream.url.startsWith('https://'));
    assert.equal(upstream.headers.get('authorization'),null);
    assert.equal(upstream.headers.get('x-forwarded-host'),null);
    assert.doesNotMatch(upstream.headers.get('cookie') || '',/unrelated/);
    if (upstream.method === 'POST') assert.equal(upstream.headers.get('origin'),new URL(url).origin);
    const res = await api(upstream);
    res.headers.append('set-cookie','unrelated=abc; Secure');
    return res;
  });
  const call = (action, data, headers) => worker.fetch(request(destination,action,data,headers));
  assert.equal((await (await call('state')).json()).user,undefined);
  const login = await call('login',credentials,{authorization:'Bearer unrelated','x-forwarded-host':'example.org'});
  assert.equal(login.status,200);
  const cookies = login.headers.getSetCookie();
  assert.equal(cookies.length,1);
  assert.match(cookies[0],/^__Host-mc2=[a-f0-9]{64}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=28800$/);
  const current = {cookie:'unrelated=abc; '+cookies[0].split(';')[0]};
  const res = await call('state',undefined,current);
  assert.match(res.headers.get('cache-control'),/no-store/);
  assert.equal(res.headers.has('set-cookie'),false);
  const snapshot = await res.json();
  assert.equal(snapshot.user.code,saved.user.code);
  assert.equal(snapshot.passes[0].pass,booking.pass);
  assert.equal(snapshot.concerns[0].id,complaint.id);
  assert.equal((await call('analytics',undefined,current)).status,403);
  assert.equal((await call('logout',{},current)).status,403);
  current['x-csrf-token'] = snapshot.user.csrf;
  const logout = await call('logout',{},current);
  assert.match(logout.headers.get('set-cookie'),/^__Host-mc2=; .*Max-Age=0$/);
  assert.equal((await (await call('state',undefined,current)).json()).user,undefined);
  assert.equal((await (await api(request(original,'state',undefined,old))).json()).user.code,saved.user.code);
});

test('Cross-site writes, oversized bodies and unknown paths never reach the backend', async t => {
  const outbound = t.mock.method(globalThis,'fetch',()=>{throw Error();});
  const send = req => worker.fetch(req).then(r=>r.status);
  for (const headers of [{origin:original},{origin:'null'},{'sec-fetch-site':'cross-site'},{'x-mutiara':''}])
    assert.equal(await send(request(destination,'login',{},headers)),403);
  assert.equal(await send(request(destination,'login',{field:'x'.repeat(16384)})),413);
  assert.equal(await send(request(destination,'signup',{}, {'content-type':'text/plain'})),415);
  assert.equal(await send(request(destination,'login')),405);
  assert.equal(await send(request(destination,'state',{})),405);
  assert.equal(await send(request(destination,'other')),404);
  assert.equal(await send(new Request(destination+'//example.org/api/state')),404);
  assert.equal(await send(request('http://test.invalid','login',{})),400);
  assert.equal(outbound.mock.callCount(),0);
});

test('A redirect, HTML challenge or missing session cookie cannot become a successful sign-in', async t => {
  const responses = [Response.redirect(original),new Response('<html>Unavailable</html>'),Response.json({ok:true})];
  t.mock.method(globalThis,'fetch',()=>responses.shift());
  for (let i=0;i<3;i++) {
    const res = await worker.fetch(request(destination,'login',{}));
    assert.equal(res.status,502);
    assert.equal(res.headers.has('location'),false);
    assert.equal(res.headers.has('set-cookie'),false);
    assert.doesNotMatch(await res.text(),/example\.test|html/);
  }
});
