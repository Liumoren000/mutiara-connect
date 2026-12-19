import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'node:http';
import {readFileSync,readdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import './build.mjs';
const {handle}=await import('./dist/server/index.js');

export function openDB(path=':memory:') {
  const db=new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS applied (file TEXT PRIMARY KEY)');
  for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort()) {
    if(db.prepare('SELECT 1 FROM applied WHERE file=?').get(file)) continue;
    db.exec('BEGIN');
    db.exec(readFileSync('drizzle/'+file,'utf8'));
    db.prepare('INSERT INTO applied VALUES(?)').run(file);
    db.exec('COMMIT');
  }
  return {
    close:()=>db.close(),
    prepare(sql) {
      const stmt=db.prepare(sql);
      let values=[];
      return {
        bind(...args){ values=args; return this; },
        first:()=>stmt.get(...values)??null,
        all:()=>({results:stmt.all(...values)}),
        run:()=>({meta:stmt.run(...values)})
      };
    },
    batch(statements) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const results=statements.map(q=>q.run());
        db.exec('COMMIT');
        return results;
      } catch(error) { db.exec('ROLLBACK'); throw error; }
    }
  };
}
export function preview(db) {
  return createServer(async(req,res)=>{
    const base='http://127.0.0.1:'+req.socket.localPort;
    if(req.headers.host!==new URL(base).host){res.writeHead(400);res.end();return;}
    const chunks=[];
    for await(const chunk of req) chunks.push(chunk);
    const request=new Request(base+req.url,{method:req.method,headers:req.headers,
      body:chunks.length?Buffer.concat(chunks):undefined});
    const out=await handle(request,{DB:db,localPreview:true});
    res.writeHead(out.status,Object.fromEntries(out.headers));
    res.end(Buffer.from(await out.arrayBuffer()));
  });
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const port=Number(process.env.PORT||4173);
  preview(openDB('community.sqlite')).listen(port,'127.0.0.1',()=>{
    console.log('Local demo only: http://127.0.0.1:'+port+'/');
  });
}
