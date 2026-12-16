import {authorize} from './google.mjs';
import {query,one,all,fail,json,body} from './common.mjs';
import {snapshot} from './data.mjs';
import {header,processRow} from './commands.mjs';
import {grid,mirrors} from './mirror.mjs';
import {day} from '../public/model.js';

const now=()=>new Date().toISOString();
const current=db=>one(db,'SELECT * FROM bridge_state WHERE id=1');
const head=async db=>(await one(db,'SELECT coalesce(max(revision),0) AS n FROM journal')).n;
function config(env){
 try{
  const c=JSON.parse(env.SHEETS_CONFIG);
  if(/^[\w-]{30,100}$/.test(c.spreadsheet)&&c.client_email&&c.private_key)return c;
 }catch{}
 return null;
}
async function connect(c,send){
 const token=await authorize(c,send);
 if(!token)throw Error('AUTH');
 return async (path,data)=>{
  const res=await send('https://sheets.googleapis.com/v4/spreadsheets/'+c.spreadsheet+path,{
   redirect:'manual',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   ...(data?{method:'POST',body:JSON.stringify(data)}:{})});
  if(!res.ok)throw Error('SHEETS_'+res.status);
  return res.json();
 };
}
const read=async api=>{
 const {values}=await api('/values/Commands!A1:K5000?valueRenderOption=FORMULA');
 if(JSON.stringify(values?.[0])!==JSON.stringify(header))throw Error('HEADER');
 return values;
};
export async function sync(env,mode='cron',transport=globalThis.fetch.bind(globalThis)){
 const db=env.DB,c=config(env);
 if(!c)return 'UNCONFIGURED';
 const owner=crypto.randomUUID(),t=Date.now(),auto=['cron','web'].includes(mode);
 const lock=await one(db,`UPDATE bridge_state SET owner=?,until_ms=?,attempted=? WHERE id=1 AND until_ms<?
  AND (?=0 OR (paused=0 AND retry_ms<=?)) RETURNING *`,owner,t+180000,now(),t,+auto,t);
 if(!lock)return 'SKIPPED';
 const send=(url,options)=>transport(url,{...options,signal:AbortSignal.timeout(15000)});
 try{
  const admin=await one(db,'SELECT signing FROM admin WHERE id=1');
  if(!admin)throw Error('SETUP');
  const api=await connect(c,send);
  const rows=await read(api);
  if(mode==='test')return 'CONNECTED';
  const queue=rows.map((r,i)=>({r,i})).filter(({r,i})=>i&&r.some(Boolean)&&['PENDING','PROCESSING'].includes(r[7]));
  const requests=[];
  for(const {r,i} of queue.slice(0,5)){
   const receipt=await processRow(db,admin,r);
   const values=[receipt.status,receipt.stamp,JSON.stringify({revision:receipt.revision}),receipt.message].map(stringValue=>({userEnteredValue:{stringValue}}));
   requests.push({updateCells:{start:{sheetId:5,rowIndex:i,columnIndex:7},rows:[{values}],fields:'userEnteredValue'}});
  }
  const pending=queue.length-requests.length;
  const revision=await head(db),today=day(),stamp=now(),published=[c.spreadsheet,today,revision].join('/');
  if(published!==lock.published||mode==='manual'){
   const state=await snapshot(db);
   if(state.revision!==revision)throw Error('BUSY');
   requests.push(...await mirrors(db,state,today,stamp));
  }
  if(requests.length){
   const fresh=await read(api);
   if(queue.slice(0,5).some(({r,i})=>JSON.stringify(fresh[i])!==JSON.stringify(r)))throw Error('QUEUE_CHANGED');
  }
  requests.push(grid(6,[['key','value'],['last_sync',stamp],['last_success',stamp],['last_failure',lock.failed||''],
   ['data_version',revision],['pending',pending],['last_error',lock.error||''],['health',pending?'PENDING':'OK'],['trigger',mode]]));
  if((await current(db)).owner!==owner||Date.now()>t+150000)throw Error('BUSY');
  await api(':batchUpdate',{requests});
  await query(db,'UPDATE bridge_state SET published=?,success=?,pending=?,error=NULL,failures=0,retry_ms=0 WHERE owner=?',published,stamp,pending,owner).run();
  return 'OK';
 }catch(e){
  const code=/^(AUTH|SETUP|SHEETS_\d{3}|HEADER|BUSY|CAPACITY|QUEUE_CHANGED)$/.test(e.message)?e.message:'SYNC_FAILED';
  const wait=Math.min(3600000,60000*2**Math.min(lock.failures,6));
  await query(db,'UPDATE bridge_state SET failed=?,error=?,failures=failures+1,retry_ms=? WHERE owner=?',now(),code,Date.now()+wait,owner).run();
  return code;
 }finally{await query(db,'UPDATE bridge_state SET owner=NULL,until_ms=0 WHERE owner=?',owner).run()}
}

export async function bridge(req,env,who){
 if(who.kind!=='session'||who.scope!=='admin')fail(403,'请使用管理员会话。');
 const db=env.DB,c=config(env);
 if(req.method==='GET'){
  const {paused,pending,attempted,success,failed,error,failures,retry_ms,until_ms}=await current(db);
  const audit=await all(db,'SELECT id,kind,status,stamp,revision,message FROM bridge_receipts ORDER BY stamp DESC LIMIT 30');
  return json({paused,pending,attempted,success,failed,error,failures,retry_ms,busy:until_ms>Date.now(),audit,
   revision:await head(db),url:c?'https://docs.google.com/spreadsheets/d/'+c.spreadsheet+'/edit':null});
 }
 const {action}=await body(req);
 if(['pause','resume'].includes(action)){
  await query(db,'UPDATE bridge_state SET paused=? WHERE id=1',+(action==='pause')).run();
  return json({result:'OK'});
 }
 if(!['manual','test','retry'].includes(action))fail(422,'未知操作。');
 return json({result:await sync(env,action)});
}
