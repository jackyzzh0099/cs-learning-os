import {snapshot,preview,commit} from './data.mjs';
import {one,query,digest,fail} from './common.mjs';
import {monday} from '../public/model.js';

export const header='command_id command_type schema_version created_at source expected_version payload_json status processed_at result_json error_message'.split(' ');
const allowed={
 submit_daily_feedback:['feedback','summary','extra'],
 create_daily_plan:['plan','advice'],
 commit_daily_review:['feedback','summary','extra','plan','assessment','advice','available'],
 update_task:['task'], update_milestone:['milestone'], update_progress_assessment:['assessment']
};
function check(ok){if(!ok)fail(422,'invalid')}
function fields(obj,names){
 check(obj && typeof obj==='object' && !Array.isArray(obj) &&
  Object.keys(obj).every(k=>names.includes(k)&&obj[k]!=null));
}
function operations(id,type,p,state){
 check(typeof type==='string'&&Object.hasOwn(allowed,type));
 fields(p,['date',...allowed[type]]);
 check(typeof p.date==='string' && /^\d{4}-\d\d-\d\d$/.test(p.date) && Number.isFinite(Date.parse(p.date)) &&
  new Date(p.date).toISOString().startsWith(p.date));
 const ops=[],byId=new Map(state.records.map(r=>[r.id,r]));
 const minutes=v=>Number.isInteger(v)&&v>=0&&v<=1440;
 for(const k of ['summary','extra','advice','assessment'])if(k in p)check(typeof p[k]==='string'&&p[k].trim()&&p[k].length<=1800);
 if('available' in p)check(minutes(p.available));
 if(type==='commit_daily_review')check(p.summary&&p.assessment&&p.feedback&&p.plan);
 if(type==='submit_daily_feedback')check(p.feedback&&p.summary);
 if(type==='create_daily_plan')check(p.plan?.length);
 if(type==='update_progress_assessment')check(p.assessment);
 function edit(item,kind,keys,create=false){
  fields(item,['id',...keys]);
  const {id,...record}=item, old=byId.get(id);
  check(typeof id==='string' && Object.keys(record).length && (old?old.kind===kind&&old.status!=='已归档':create));
  check(record.status!=='已归档');
  if('expected' in record)check(minutes(record.expected));
  if('minutes' in record){
   check(minutes(record.minutes));
   record.actual=(old.actual||0)+record.minutes;
   delete record.minutes;
  }
  if('comment' in record){
   check(typeof record.comment==='string'&&record.comment.length<=1500);
   record.review=[old.review,record.comment].filter(Boolean).join('\n');
   delete record.comment;
  }
  if(create){
   if(old)check((old.start||old.due)===p.date&&(!old.due||old.due===p.date));
   record.start=p.date;record.due=p.date;record.week=monday(p.date);
   if(!old)Object.assign(record,{kind,status:'未开始'});
   else check(!['跳过','顺延','已完成'].includes(old.status));
  }
  ops.push({id,action:old?'update':'create',record});
 }
 const planFields=['title','priority','track','expected','next','description','chapters','projects','routes','goals'];
 if(type==='update_task')edit(p.task,'task',[...planFields,'status','comment','start','due','week']);
 if(type==='update_milestone')edit(p.milestone,'milestone',['status','due','next','description']);
 for(const key of ['feedback','plan'])if(key in p){
  check(Array.isArray(p[key])&&p[key].length<=40);
  for(const item of p[key])key==='plan'?edit(item,'task',planFields,true):edit(item,'task',['status','minutes','comment']);
 }
 if(p.summary||p.assessment||p.advice){
  const description=[p.summary,p.extra,p.assessment,p.advice].filter(Boolean).join('\n');
  ops.push({action:'create',record:{id:'review-'+id,kind:'note',date:p.date,title:p.date+' · 学习督导',description}});
 }
 return ops;
}

export async function processRow(db,admin,row){
 const [id,kind,schema,created,source,version,raw]=row;
 const stamp=new Date().toISOString();
 const invalid={status:'REJECTED',stamp,message:'请检查命令格式、字段和关联记录。'};
 if(typeof id!=='string'||!/^[-a-zA-Z0-9_]{8,72}$/.test(id)||typeof raw!=='string'||raw.length>24000)return invalid;
 const fingerprint=await digest(JSON.stringify(row.slice(0,7)));
 const prior=await one(db,'SELECT * FROM bridge_receipts WHERE id=?',id);
 if(prior)return prior.fingerprint===fingerprint?prior:{...invalid,message:'命令 ID 已被其他内容使用。'};
 const state=await snapshot(db);
 const record=(status,revision,message,details='{}')=>query(db,
  'INSERT INTO bridge_receipts VALUES(?,?,?,?,?,?,?,?)',id,fingerprint,
  typeof kind==='string'&&Object.hasOwn(allowed,kind)?kind:'invalid',status,stamp,revision,message,details);
 try{
  check([1,'1'].includes(schema)&&source==='chatgpt'&&typeof created==='string'&&
   /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/.test(created)&&Number.isFinite(Date.parse(created))&&
   ['string','number'].includes(typeof version)&&/^(0|[1-9]\d{0,14})$/.test(String(version)));
  if(+version!==state.revision)fail(409,'stale');
  let payload;
  try{payload=JSON.parse(raw)}catch{fail(422,'invalid')}
  const ops=operations(id,kind,payload,state);
  const actor={kind:'token',label:'学习督导',id:'sheets:'+id};
  const proposal=await preview(db,admin,actor,state,{revision:state.revision,ops});
  const revision=state.revision+1;
  await commit(db,admin,actor,{preview:proposal},null,record('APPLIED',revision,'',raw));
  return {status:'APPLIED',revision,stamp,message:''};
 }catch(e){
  if(![409,422,413].includes(e.status))throw e;
  const result=e.status===409?{status:'CONFLICT',stamp,message:'版本或记录冲突，请重读快照并使用新 ID。'}:invalid;
  await record(result.status,state.revision,result.message).run();
  return {...result,revision:state.revision};
 }
}
