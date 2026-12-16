import {day,monday} from './model.js';
export const state={records:[],revision:0,section:'home',kind:'task',week:monday(),focusDay:day(),view:'列表',filters:{},selected:new Set(),history:[],security:null,initialized:false,salt:null,edit:null};
export async function api(path,data){
 const res=await fetch('/api/v1/'+path,{cache:'no-store',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});
 const out=await res.json();
 if(!res.ok){if(res.status===401&&!['login','bootstrap'].includes(path))window.dispatchEvent(new Event('session-ended'));throw Error(out.error||'请求失败。')}return out;
}
export const salt=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
export async function proof(password,saltValue){
 const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode('learning-os/v1/'+saltValue),iterations:600000,hash:'SHA-256'},key,256);
 return Array.from(new Uint8Array(bits),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function refresh(){Object.assign(state,await api('state'));state.history=(await api('history')).entries}
export const byId=id=>state.records.find(r=>r.id===id);
export const of=k=>state.records.filter(r=>r.kind===k).sort((a,b)=>(a.order??9999)-(b.order??9999)||a.title.localeCompare(b.title,'zh-CN',{numeric:true}));
export const pageInfo={classes:['课内任务','Coursework'],home:['概览','Overview'],outside:['课外任务','Independent study'],plan:['学习计划','Weekly planner'],routes:['学习路线','Curriculum'],projects:['工程项目','Project notebook'],goals:['竞赛与目标','Objectives'],abilities:['能力成长','Evidence'],assets:['学习资产','Library'],stats:['学习统计','Activity'],bridge:['AI 学习同步','Learning sync'],manage:['AI 管理','Agent access'],settings:['系统设置','Preferences']};
export const groupKinds={plan:['task','week','time'],routes:['route','chapter','concept'],projects:['project','milestone','test'],goals:['goal','milestone'],abilities:['ability'],assets:['note','resource','test']};
export const inWeek=(r,w=state.week)=>r.week===w||(r.date&&monday(r.date)===w);
export function tasksInWeek(w=monday()){return of('task').filter(r=>inWeek(r,w))}
export const statsDay=day;
