// Reproduce the single-file deployment used in the Cloudflare dashboard.
import './build.mjs';
import {readFileSync, readdirSync, mkdirSync, writeFileSync} from 'node:fs';

const root = new URL('./public/',import.meta.url);
const read = path => readFileSync(new URL(path,root),'utf8');
const files = {};
for (const name of readdirSync(root,{recursive:true}).sort()) {
  if (/\.(js|html|css)$/.test(name) || name==='vendor/LICENSE' || name==='vendor/COPYING')
    files['/'+name] = read(name);
}
const headers = Object.fromEntries(read('_headers').trim().split('\n').slice(1)
  .map(line=>line.trim().split(/: (.*)/).slice(0,2)));
const worker = read('../worker.mjs');
const hook = '    if (!reads.has(path)';
if (!worker.includes(hook)) throw Error('Worker routing changed. Check the asset handler.');

const serve = `    const file = path === "/" ? "/index.html" : path;
    if (Object.hasOwn(files, file) && (request.method === "GET" || request.method === "HEAD")) {
      const type = file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : file.endsWith(".html") ? "text/html" : "text/plain";
      return new Response(request.method === "HEAD" ? null : files[file], {headers:{...assetHeaders,"content-type":type + "; charset=utf-8","cache-control":"no-cache"}});
    }
`;
const source = '// Browser assets from the Mutiara Connect Part B release.\nconst files = ' +
  JSON.stringify(files,null,2) + ';\nconst assetHeaders = ' + JSON.stringify(headers,null,2) +
  ';\n' + worker.replace(hook,serve+hook);

const folder = new URL('./dist/',import.meta.url);
mkdirSync(folder,{recursive:true});
const output = new URL('worker.mjs',folder);
writeFileSync(output,source);
const {default: portal} = await import(output.href);
const base = 'https://portal.example.test';
for (const [path, text] of Object.entries({...files, '/':files['/index.html']})) {
  const page = await portal.fetch(new Request(base+path));
  if (page.status!==200 || await page.text()!==text) throw Error('Asset mismatch at '+path);
}
console.log('Dashboard Worker verified with '+Object.keys(files).length+' files.');
