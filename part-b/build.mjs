import {existsSync, readFileSync, writeFileSync, readdirSync, mkdirSync, cpSync} from 'node:fs';
const read=file=>readFileSync(file,'utf8');
const assets={};
for(const dir of ['shared','web','web/vendor']) {
  for(const file of readdirSync(dir,{withFileTypes:true})) {
    if(file.isFile()) assets[(dir==='web/vendor'?'vendor/':'')+file.name]=read(dir+'/'+file.name);
  }
}
mkdirSync('dist/server',{recursive:true});
mkdirSync('dist/.openai',{recursive:true});
cpSync('drizzle','dist/.openai/drizzle',{recursive:true});
cpSync(existsSync('.openai/hosting.json')?'.openai/hosting.json':'hosting.example.json','dist/.openai/hosting.json');
const code=['session','accounts','operations','notices','store','actions','http'].map(name=>read('server/'+name+'.mjs')).join('\n');
writeFileSync('dist/server/index.js','const assets = '+JSON.stringify(assets)+';\n'+code);
