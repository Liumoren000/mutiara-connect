import {copyFileSync, mkdirSync, rmSync} from 'node:fs';

// Publish only known browser files. No database, deployment metadata or server code.
const project = new URL('../part-b/', import.meta.url);
const output = new URL('./public/', import.meta.url);
rmSync(output, {recursive:true, force:true});
mkdirSync(new URL('vendor/', output), {recursive:true});
for (const file of [
  'index.html', 'portal.css', 'account.js', 'committee.js', 'community.js',
  'exports.js', 'neighbourhood.js', 'notices.js', 'passes.js', 'portal.js',
  'routes.js', 'vendor/encoder.js', 'vendor/reader.js', 'vendor/COPYING', 'vendor/LICENSE'
]) copyFileSync(new URL('web/' + file, project), new URL(file, output));
for (const file of ['style.css', 'map.js', 'data.js'])
  copyFileSync(new URL('shared/' + file, project), new URL(file, output));
copyFileSync(new URL('_headers', import.meta.url), new URL('_headers', output));
