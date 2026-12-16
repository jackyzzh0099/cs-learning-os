import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {connect} from '../server/sqlite.mjs';
import {snapshot} from '../server/data.mjs';
import {sync,bridge} from '../server/bridge.mjs';
import {processRow,header} from '../server/commands.mjs';
import {mirrors} from '../server/mirror.mjs';

const admin={signing:'fixture'};
const date='2026-12-16';
function row(id,version,data,type='create_daily_plan'){
 return [id,type,1,date+'T00:00:00Z','chatgpt',version,JSON.stringify({date,...data}),'PENDING'];
}
const first=row('example-001',0,{plan:[{id:'sample',title:'=1+1',expected:40}]});
const review=row('example-002',1,{feedback:[{id:'sample',status:'已完成',minutes:35}],summary:'完成',assessment:'合格',plan:[{id:'second',title:'阅读'}]},'commit_daily_review');
function fixture(t){
 const db=connect(':memory:');t.after(()=>db.close());
 db.prepare("INSERT INTO admin VALUES(1,'x','x','fixture')").run();
 return db;
}
test('daily feedback, assessment and plan are atomic and replay-safe',async t=>{
 const db=fixture(t),run=r=>processRow(db,admin,r);
 assert.equal((await run(first)).status,'APPLIED');
 const bad=row('example-bad',1,{...JSON.parse(review[6]),plan:[{id:'x',title:'x',expected:-1}]},'commit_daily_review');
 assert.equal((await run(bad)).status,'REJECTED');
 assert.equal((await snapshot(db)).revision,1);
 db.prepare("CREATE TRIGGER simulate_failure BEFORE INSERT ON bridge_receipts BEGIN SELECT RAISE(ABORT,'crash'); END").run();
 await assert.rejects(run(review));
 assert.equal((await snapshot(db)).revision,1);
 db.prepare('DROP TRIGGER simulate_failure').run();
 assert.equal((await run(review)).status,'APPLIED');
 assert.equal((await run(review)).status,'APPLIED');
 assert.equal((await run(review.with(6,'{}'))).status,'REJECTED');
 assert.equal((await run(first.with(0,'example-stale'))).status,'CONFLICT');
 const state=await snapshot(db);
 assert.equal(state.records.length,3);assert.equal(state.revision,2);
 assert.equal(state.records.find(r=>r.id==='sample').actual,35);
 const views=await mirrors(db,state,date,'now');
 assert.ok(JSON.stringify(views).includes('"stringValue":"=1+1"'));
 assert.ok(!JSON.stringify(views).includes('formulaValue'));
});
test('reject unknown actions, malformed payloads, forbidden mutations and API token admin',async t=>{
 const db=fixture(t);
 for(const [i,r] of [first.with(1,'delete'),first.with(6,'{'),first.with(4,'admin'),first.with(2,2),
 first.with(6,JSON.stringify({date,plan:[{id:'abc',title:'abc',actual:10}]}))].entries()){
  assert.equal((await processRow(db,admin,r.with(0,'invalid-'+i))).status,'REJECTED');
 }
 await assert.rejects(bridge({}, {DB:db},{kind:'token',scope:'write'}),{status:403});
 assert.equal((await snapshot(db)).revision,0);
});
test('Google outage after commit, backoff, lock, retry and pause',async t=>{
 const db=fixture(t);
 const key=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({format:'pem',type:'pkcs8'});
 const env={DB:db,SHEETS_CONFIG:JSON.stringify({spreadsheet:'s'.repeat(40),private_key:key,client_email:'test@example.invalid'})};
 let down=true,batches=0;
 const send=async(url,options)=>{
  if(url.includes('oauth2'))return Response.json({access_token:'fixture'});
  if(url.includes('/values/'))return Response.json({values:[header,first]});
  batches++;assert.ok(options.body.includes('APPLIED'));
  return new Response('{}',{status:down?503:200});
 };
 assert.equal(await sync(env,'cron',send),'SHEETS_503');
 assert.equal((await snapshot(db)).revision,1);
 assert.equal(await sync(env,'cron',send),'SKIPPED');
 down=false;
 const result=await Promise.all([sync(env,'retry',send),sync(env,'retry',send)]);
 assert.deepEqual(result.sort(),['OK','SKIPPED']);
 assert.equal((await snapshot(db)).revision,1);assert.equal(batches,2);
 db.prepare('UPDATE bridge_state SET paused=1').run();
 assert.equal(await sync(env,'web',send),'SKIPPED');
});

test('milestone, assessment and site preferences appear without arbitrary notes or secrets',async t=>{
 const db=fixture(t);
 for(const [id,kind,value] of [
  ['milestone1','milestone',{}],
  ['bridge.preferences','note',{description:'休息两天'}],
  ['other','note',{description:'private memo'}]
 ])db.prepare("INSERT INTO records VALUES(?,?,?,?,1,'2026-12-01','2026-12-01')").bind(id,kind,id,JSON.stringify(value)).run();
 for(const command of [
  row('milestone-01',0,{milestone:{id:'milestone1',status:'已完成'}},'update_milestone'),
  row('assess-001',1,{assessment:'练习通过'},'update_progress_assessment'),
  first.with(5,2),
  row('feedback-001',3,{summary:'完成',feedback:[{id:'sample',minutes:15}]},'submit_daily_feedback'),
  row('update-001',4,{task:{id:'sample',next:'token=PrivateValue'}},'update_task')
 ])assert.equal((await processRow(db,admin,command)).status,'APPLIED');
 const views=JSON.stringify(await mirrors(db,await snapshot(db),date,'now'));
 assert.match(views,/休息两天/);assert.match(views,/练习通过/);
 assert.doesNotMatch(views,/private memo|PrivateValue/);
});

test('a failed API call never exposes credentials and a stale lease expires',async t=>{
 const db=fixture(t);
 db.prepare("UPDATE bridge_state SET owner='lost', until_ms=1").run();
 const env={DB:db,SHEETS_CONFIG:JSON.stringify({spreadsheet:'x'.repeat(40),client_email:'test',private_key:'not a key'})};
 assert.equal(await sync(env),'SYNC_FAILED');
 const info=await (await bridge({method:'GET'},env,{kind:'session',scope:'admin'})).json();
 assert.equal(info.busy,false);assert.equal(info.failures,1);
 assert.doesNotMatch(JSON.stringify(info),/not a key|client_email/);
});

test('bridge admin page escapes sheet-sourced values and displays controls',async()=>{
 const {state}=await import('../public/client.js');
 const {bridgePage}=await import('../public/admin.js');
 state.bridge={revision:5,url:'https://docs.google.com/spreadsheets/d/test/edit',pending:0,
 audit:[{id:'<script>',kind:'update_task',status:'APPLIED',revision:4,stamp:'2026-12-10T00:00:00Z'}]};
 state.records=[{id:'bridge.preferences',kind:'note',description:'</textarea><script>alert(1)</script>'}];
 const html=bridgePage();
 for(const label of ['手动同步','测试连接','暂停自动同步','重试失败同步','查看同步工作簿','同步诊断','AI 操作审计'])assert.ok(html.includes(label));
 assert.doesNotMatch(html,/<script>/);
 assert.match(html,/&lt;script&gt;/);
});
