import {cpSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url)),out=join(root,'dist');
mkdirSync(join(out,'server'),{recursive:true});mkdirSync(join(out,'public'),{recursive:true});
for(const name of ['app','auth','data','common','bridge','commands','mirror','google'])cpSync(join(root,'server',name+'.mjs'),join(out,'server',name+'.mjs'));
cpSync(join(root,'public/model.js'),join(out,'public/model.js'));
const assets=Object.fromEntries(readdirSync(join(root,'public')).map(n=>['/'+n,readFileSync(join(root,'public',n),'utf8')]));
const worker=`import {sync} from './bridge.mjs';
import {handle} from './app.mjs';
const assets=${JSON.stringify(assets)};
const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
function asset(path){const p=path==='/'?'/index.html':path;return Object.hasOwn(assets,p)?new Response(assets[p],{headers:{'Content-Type':types[p.split('.').pop()]+'; charset=utf-8'}}):new Response('Not found',{status:404})}
export default {
 async fetch(req,env,ctx){
  const response=await handle(req,env,asset);
  if(response.ok && req.method==='POST' && new URL(req.url).pathname==='/api/v1/commit' && env.SHEETS_CONFIG)
   ctx.waitUntil(sync(env,'web').catch(()=>{}));
  return response;
 },
 async scheduled(event,env){await sync(env)}
};
`;
writeFileSync(join(out,'server/index.js'),worker);console.log('Worker 构建完成 · '+Object.keys(assets).length+' 个浏览器资源');
