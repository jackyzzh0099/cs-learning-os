import http from 'node:http';
import {mkdirSync,existsSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {connect} from './sqlite.mjs';
import {handle} from './app.mjs';
import {random} from './common.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)), dir=resolve(process.env.LEARNING_DATA||join(root,'.private'));
mkdirSync(dir,{recursive:true,mode:0o700});
const db=connect(join(dir,'learning.sqlite')), keyfile=join(dir,'setup-key.txt');
if(!db.prepare('SELECT id FROM admin').first()&&!existsSync(keyfile))writeFileSync(keyfile,random(),{mode:0o600,flag:'wx'});
const secret=existsSync(keyfile)?readFileSync(keyfile,'utf8').trim():'';
const port=Number(process.env.PORT||4173),host='127.0.0.1',origin='http://'+host+':'+port;
const types={js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml'};
const assets=new Map(readdirSync(join(root,'public')).map(name=>['/'+name,name]));
function asset(path){
 const name=assets.get(path==='/'?'/index.html':path);return name?new Response(readFileSync(join(root,'public',name)),{headers:{'Content-Type':types[name.split('.').pop()]+'; charset=utf-8'}}):new Response('Not found',{status:404});
}
const server=http.createServer(async(input,out)=>{
 try{
  if(input.headers.host!==host+':'+port||!input.url.startsWith('/')||input.url.startsWith('//')){out.writeHead(403).end();return}
  const request=new Request(origin+input.url,{method:input.method,headers:{...input.headers,'CF-Connecting-IP':'loopback'},...(['GET','HEAD'].includes(input.method)?{}:{body:input,duplex:'half'})});
  const res=await handle(request,{DB:db,SETUP_KEY:secret},asset);
  out.writeHead(res.status,Object.fromEntries(res.headers));out.end(Buffer.from(await res.arrayBuffer()));
 }catch{out.writeHead(500).end()}
});
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'端口已被使用。请打开已经运行的工作台，或设置 PORT 后重试。':e.message);process.exitCode=1});
server.listen(port,host,()=>{
 console.log('学习工作台 '+origin+'\n关闭此窗口会停止本地服务。');
 if(process.argv.includes('--open')){
  const unconfigured=!db.prepare('SELECT id FROM admin').first();
  const url=origin+(unconfigured?'/#setup='+secret:'/');
  const cmd=process.platform==='win32'?'rundll32.exe':process.platform==='darwin'?'open':'xdg-open';
  const child=spawn(cmd,process.platform==='win32'?['url.dll,FileProtocolHandler',url]:[url],{stdio:'ignore',detached:true,windowsHide:true});
  child.on('error',()=>console.log('请手动打开本地地址，首次初始化密钥位于 .private/setup-key.txt。'));child.unref();
 }
});
