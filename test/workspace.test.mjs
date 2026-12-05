import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pbkdf2Sync} from 'node:crypto';
import {connect} from '../server/sqlite.mjs';
import {handle} from '../server/app.mjs';
import {random} from '../server/common.mjs';
import {monday,shift} from '../public/model.js';
import {art,form,markdown} from '../public/ui.js';
const origin='https://learning.example', pass='Only a local automated test';
function addFixtures(db){
 const note={status:'未开始'};
 const week=monday();
 const fixtures=[
  ['fixture-route','route','示例路线',note],
  ['fixture-chapter','chapter','示例章节',{...note,routes:['fixture-route']}],
  ['fixture-project','project','示例项目',note],
  ['fixture-task','task','示例任务',{...note,week}]
 ];
 const stamp=new Date().toISOString();
 const insert=db.prepare('INSERT INTO records VALUES(?,?,?,?,1,?,?)');
 for(const [id,kind,title,fields] of fixtures)insert.bind(id,kind,title,JSON.stringify(fields),stamp,stamp).run();
}
function rig(){
 const db=connect(':memory:'), env={DB:db,SETUP_KEY:random()}, salt=random();
 const proof=pbkdf2Sync(pass,'learning-os/v1/'+salt,600000,32,'sha256').toString('hex');
 async function api(path,b,auth={},expected=200){
  const res=await handle(new Request(origin+'/api/v1/'+path,{headers:{Origin:origin,...auth,...(b===undefined?{}:{'Content-Type':'application/json'})},...(b===undefined?{}:{method:'POST',body:JSON.stringify(b)})}),env);
  const data=await res.json();assert.equal(res.status,expected,JSON.stringify(data));return {res,data};
 }
 const login=async()=>{const {res}=await api('login',{proof});assert.match(res.headers.get('set-cookie'),/HttpOnly; SameSite=Strict; Max-Age=7776000; Secure/);return {Cookie:res.headers.get('set-cookie').split(';')[0]}};
 return {db,api,proof,login,setup:()=>api('setup',{salt,proof,setupKey:env.SETUP_KEY},{},201)};
}
test('initialization, private records, revocable sessions and restricted tokens',async t=>{
 const {db,api,proof,login,setup}=rig();t.after(()=>db.close());
 await api('state',undefined,{},401);
 await setup();const a=await login(),b=await login();
 await api('security/token',{proof,label:'Reader',scope:'read',days:30}, {...a,Origin:'https://elsewhere.example'},403);
 const {data:s}=await api('state',undefined,a);
 assert.deepEqual(s.records,[]);
 const {data:token}=await api('security/token',{proof,label:'Reader',scope:'read',days:30},a,201);
 const access={Authorization:'Bearer '+token.token};
 await api('summary',undefined,access);
 await api('preview',{revision:0,ops:[]},access,403);
 await api('security',undefined,access,403);
 const {data:devices}=await api('security',undefined,a);assert.equal(devices.credentials.length,3);
 await api('security/revoke',{id:'others',proof},a);
 await api('state',undefined,b,401);await api('state',undefined,a);
 await api('security/revoke',{id:token.id,proof},a);
 await api('summary',undefined,access,401);
});
test('preview is read-only, signature and concurrent revision checks, retry and undo',async t=>{
 const {db,api,login,setup}=rig();t.after(()=>db.close());
 await setup();const a=await login(),b=await login();
 addFixtures(db);
 const next=shift(monday(),7);
 const plan={revision:0,ops:[{id:'fixture-task',action:'update',record:{week:next}},{id:'fixture-chapter',action:'update',record:{status:'已完成'}}]};
 const {data:p}=await api('preview',plan,a);
 const {data:other}=await api('preview',plan,b);
 assert.equal((await api('state',undefined,a)).data.revision,0);
 assert.equal(p.counts.move,1);
 const tampered=structuredClone(p);tampered.data.diff[0].after.title='changed';
 await api('commit',{preview:tampered},a,403);
 await api('commit',{preview:p},b,403);
 assert.equal((await api('commit',{preview:p},a)).data.changed,2);
 assert.equal((await api('commit',{preview:p},a)).data.replayed,true);
 await api('commit',{preview:other},b,409);
 assert.equal((await api('records?id=fixture-task',undefined,a)).data.records[0].week,next);
 const {data:u}=await api('preview',{mode:'undo',revision:1,target:1},a);
 await api('commit',{preview:u},a);
 assert.equal((await api('records?id=fixture-task',undefined,a)).data.records[0].week,monday());
});
test('batch validation, archive relationships, backup restoration and reauthentication',async t=>{
 const {db,api,proof,login,setup}=rig();t.after(()=>db.close());
 await setup();const a=await login();
 addFixtures(db);
 const {data:backup}=await api('export',undefined,a);
 assert.equal(backup.partial,false);assert.equal((await api('export?kind=task',undefined,a)).data.partial,true);
 await api('preview',{revision:0,ops:[{action:'update',id:'fixture-task',record:{title:'Valid'}},{action:'update',id:'fixture-project',record:{routes:['missing']}}]},a,422);
 await api('preview',{revision:0,ops:[{action:'delete',id:'fixture-route'}]},a,422);
 const {data:p}=await api('preview',{revision:0,ops:[{action:'update',id:'fixture-task',record:{title:'Changed'}}]},a);
 await api('commit',{preview:p},a);
 const {data:r}=await api('preview',{mode:'restore',revision:1,backup},a);
 await api('commit',{preview:r},a,403);
 await api('commit',{preview:r,proof},a);
 assert.match((await api('records?id=fixture-task',undefined,a)).data.records[0].title,/示例任务/);
});
test('safe Markdown and task form rendering use escaped content',()=>{
 assert.doesNotMatch(markdown('<img src=x onerror=alert(1)>'),/<img/);
 assert.match(art(),/0x3F800000/);
 assert.match(form({id:'a',kind:'task',title:'<example>',week:monday()},[]),/&lt;example&gt;/);
});
