import {once} from 'node:events';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {pbkdf2Sync} from 'node:crypto';
import {test} from 'node:test';
async function execute(file,args,input,env){
 const p=spawn(process.execPath,[file,...args],{env,stdio:'pipe',windowsHide:true});
 let output='',errors='';p.stdout.setEncoding('utf8').on('data',s=>output+=s);p.stderr.setEncoding('utf8').on('data',s=>errors+=s);p.stdin.end(input);
 const [code]=await once(p,'close');assert.equal(code,0,errors);return output;
}
test('real HTTP service, SQLite persistence, CLI and MCP stdio',async()=>{
 const tcp=createServer();await new Promise((ok,err)=>tcp.listen(0,'127.0.0.1',ok).on('error',err));
 const port=tcp.address().port;await new Promise(ok=>tcp.close(ok));
 const dir=await mkdtemp(join(tmpdir(),'learning-test-')),url='http://127.0.0.1:'+port;
 const env={...process.env,PORT:String(port),LEARNING_DATA:dir,LEARNING_URL:url};
 let server;
 async function start(){
  server=spawn(process.execPath,['server/local.mjs'],{env,stdio:['ignore','pipe','pipe'],windowsHide:true});
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(([code])=>{throw Error('服务退出 '+code)})]);
 }
 async function stop(){if(!server||server.exitCode!==null)return;const exited=once(server,'exit');server.kill();await exited}
 async function post(path,body,cookie){return fetch(url+'/api/v1/'+path,{method:'POST',headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)})}
 try{
  await start();
  const page=await fetch(url);assert.equal(page.status,200);assert.match(await page.text(),/src="\/main\.js"/);
  for(const file of ['main.js','client.js','ui.js','pages.js','admin.js','model.js','theme.js','styles.css','details.css','mark.svg']){
   const res=await fetch(url+'/'+file);assert.equal(res.status,200,file);assert.ok((await res.text()).length);
  }
  const setupKey=await readFile(join(dir,'setup-key.txt'),'utf8'),salt='a'.repeat(64);
  const proof=pbkdf2Sync('An automated test password','learning-os/v1/'+salt,600000,32,'sha256').toString('hex');
  assert.equal((await post('setup',{setupKey,salt,proof})).status,201);
  const login=await post('login',{proof});assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const generated=await post('security/token',{proof,label:'CLI integration',scope:'write',days:1},cookie);assert.equal(generated.status,201);
  env.LEARNING_TOKEN=(await generated.json()).token;
  const summary=JSON.parse(await execute('tools/cli.mjs',['summary'],'',env));assert.equal(summary.revision,0);assert.equal(summary.chaptersDone,0);assert.equal(summary.tasks,0);
  const messages=[
   {id:1,method:'initialize',params:{protocolVersion:'2025-11-25'}},
   {method:'notifications/initialized'},
   {id:2,method:'tools/list'},
   {id:3,method:'tools/call',params:{name:'learning_preview',arguments:{revision:0,ops:[{action:'create',record:{id:'fixture-chapter',kind:'chapter',title:'示例章节',status:'已完成'}}]}}}
  ];
  const send=async requests=>(await execute('tools/mcp.mjs',[],requests.map(x=>JSON.stringify({jsonrpc:'2.0',...x})).join('\n')+'\n',env)).trim().split('\n').map(x=>JSON.parse(x));
  const results=await send(messages);assert.equal(results[1].result.tools.length,6);
  const preview=results[2].result.structuredContent;assert.equal(preview.counts.create,1);
  const [commit]=await send([{id:4,method:'tools/call',params:{name:'learning_commit',arguments:{preview}}}]);assert.equal(commit.result.structuredContent.revision,1);
  await stop();await start();
  const result=JSON.parse(await execute('tools/cli.mjs',['list','id=fixture-chapter'],'',env));assert.equal(result.records[0].status,'已完成');
 }finally{await stop();await rm(dir,{recursive:true,force:true})}
});
