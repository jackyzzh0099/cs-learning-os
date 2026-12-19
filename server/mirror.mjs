import {shift,monday,tally} from '../public/model.js';
import {all} from './common.mjs';

const select=(r,names)=>names.map(k=>Array.isArray(r[k])?r[k].join(','):r[k]??'');
const redact=s=>typeof s==='string'?s
 .replace(/-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*/gi,'[已隐藏]')
 .replace(/https?:\/\/\S+|[a-zA-Z0-9_=-]{32,}|(?:password|token|secret|密钥|密码|口令)\s*[:：=]\s*\S+/gi,'[已隐藏]'):s;
export function grid(sheetId,table){
 if(table.length>5000)throw Error('CAPACITY');
 const rows=table.map(row=>({values:row.map(v=>({userEnteredValue:typeof v==='number'?{numberValue:v}:{stringValue:String(v)}}))}));
 return {updateCells:{range:{sheetId,startRowIndex:0,endRowIndex:5000,startColumnIndex:0,endColumnIndex:table[0].length},rows,fields:'userEnteredValue'}};
}
export async function mirrors(db,{records,revision},today,stamp){
 const of=kind=>records.filter(r=>r.kind===kind);
 const tasks=of('task'),active=tasks.filter(t=>t.status!=='已归档');
 const on=d=>active.filter(t=>(t.start||t.due)<=d&&d<=(t.due||t.start)).map(t=>t.id);
 const compact=r=>[r.id,redact(r.title),r.status,redact(r.stage),redact(r.next),r.due,redact(r.description?.slice(0,400))];
 const prefs=records.find(r=>r.kind==='note'&&r.id==='bridge.preferences'&&r.status!=='已归档');
 const history=await all(db,"SELECT id,kind,stamp,revision,details FROM bridge_receipts WHERE status='APPLIED' ORDER BY revision DESC");
 const last=history.map(r=>JSON.parse(r.details)).find(p=>p.assessment);
 const journal=await all(db,`SELECT j.revision,j.stamp,json_group_array(json_object(
   'id',coalesce(d.value->>'$.after.id',d.value->>'$.before.id'),
   'status',d.value->>'$.after.status','minutes',d.value->>'$.after.actual')) AS changes
   FROM journal j,json_each(j.diff) d
   WHERE coalesce(d.value->>'$.after.kind',d.value->>'$.before.kind') IN ('task','time','goal','milestone','chapter','week')
   GROUP BY j.revision ORDER BY j.revision DESC LIMIT 30`);
 const context={schema_version:1,data_version:revision,snapshot_updated_at:stamp,timezone:'Asia/Shanghai',today,
  goals:of('goal').map(compact),routes:of('route').map(compact),
  current_week:of('week').filter(w=>w.week===monday(today)).map(compact),
  week_tasks:active.filter(t=>t.week===monday(today)).map(t=>t.id),
  yesterday_tasks:on(shift(today,-1)),today_tasks:on(today),
  important:active.filter(t=>t.priority==='高'&&!['已完成','跳过','顺延'].includes(t.status)).map(t=>t.id),
  progress:tally(records),chapters:of('chapter').map(compact),
  preferences:redact(prefs?.description||''),assessment:redact(last?.assessment||''),
  recent:history.slice(0,5).map(h=>[h.id,h.kind,h.stamp,h.revision])};
 function bounded(v){const raw=JSON.stringify(v);return raw.length<=45000?raw:JSON.stringify({truncated:true,count:v.length})}
 const entries=Object.entries(context).map(([k,v])=>[k,typeof v==='object'?bounded(v):v]);
 const taskCols='id week start due title track priority expected actual status chapters routes projects goals description next review version updated'.split(' ');
 const mileCols='id title due status description next projects goals version updated'.split(' ');
 const render=(r,cols)=>select(r,cols).map((v,i)=>['title','description','next','review'].includes(cols[i])?redact(v):v);
 const log=[['id','type','date','revision','detail_json'],
  ...history.map(h=>[h.id,h.kind,h.stamp,h.revision,JSON.stringify(JSON.parse(h.details),(k,v)=>['summary','extra','assessment','advice','comment','description','title','next'].includes(k)?redact(v):v)]),
  ...journal.map(j=>['rev-'+j.revision,'recent_edit',j.stamp,j.revision,bounded(JSON.parse(j.changes))]),
  ...of('time').map(r=>[r.id,'time',r.date,r.version,JSON.stringify({title:redact(r.title),actual:r.actual})]),
  ...tasks.filter(t=>t.actual||t.completed).map(t=>[t.id,'task_total',t.completed||t.updated,t.version,JSON.stringify({actual:t.actual,status:t.status,title:redact(t.title)})])];
 return [grid(0,[['key','value'],...entries]),grid(1,[taskCols,...tasks.map(t=>render(t,taskCols))]),
  grid(2,log),grid(3,[mileCols,...of('milestone').map(r=>render(r,mileCols))]),
  grid(4,[['key','value'],['rules',context.preferences],['version',prefs?.version||0]])];
}
