import {home,statusControl,onDate} from './agenda.js';
import {kinds,states,taskStates,plannedTask,day,monday,shift,tally} from './model.js';
import {state as s,byId,of,pageInfo,groupKinds,inWeek,tasksInWeek} from './client.js';
import {esc,action,options,pill,empty,title,row,rows,section,art,icon} from './ui.js';
const go=(key,label)=>action('nav',esc(label),key,'ghost');
const add=(k)=>action('new',icon('plus')+' 新建'+kinds[k],k,'primary');
const metric=(t,n)=>'<div class="metric"><strong>'+esc(n)+'</strong><small>'+esc(t)+'</small></div>';
const stamp=x=>new Date(x).toLocaleString('zh-CN',{hour12:false,timeZone:'Asia/Shanghai'});
export function historyHTML(entries,undo=true){return entries.length?entries.map(e=>'<div class="historyline"><strong>'+esc(e.changes[0]?.title||'数据变更')+'</strong><p class="muted">'+esc(stamp(e.stamp)+' · '+e.source+' · '+e.changes.length+' 项')+'</p>'+ (undo?action('undo','预览撤销',e.revision,'ghost'):'')+'</div>').join(''):empty('完成第一次修改后，这里会记录时间、来源和变更内容。')}
function selectFilter(key,label,entries){
 return '<label class="field">'+label+'<select data-filter="'+key+'"><option value="">全部</option>'+entries.map(([id,t])=>'<option value="'+esc(id)+'"'+(s.filters[key]===id?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>';
}
function filterHTML(){return '<details><summary>筛选记录</summary><div class="filtergrid">'+
 ['status','priority','track'].map((k,i)=>selectFilter(k,['状态','优先级','类别'][i],(i===0?(s.kind==='task'?taskStates:states):i===1?['高','中','低']:['主线','支线','课内']).map(x=>[x,x]))).join('')+
 ['routes','projects','concepts','goals'].map((k,i)=>selectFilter(k,['路线','项目','知识点','目标'][i],of(['route','project','concept','goal'][i]).map(r=>[r.id,r.title]))).join('')+
 ['from','to'].map((key,i)=>'<label class="field">'+(i?'截止至':'起始于')+'<input type="date" data-filter="'+key+'" value="'+esc(s.filters[key])+'"></label>').join('')+'</div>'+action('filters-clear','清除筛选','','ghost')+'</details>'}
function filtered(items){return items.filter(r=>Object.entries(s.filters).every(([key,v])=>{if(!v)return true;const date=r.date||r.start||r.due||r.week||r.updated.slice(0,10);return key==='from'?date>=v:key==='to'?date<=v:Array.isArray(r[key])?r[key].includes(v):r[key]===v}))}
function taskRows(items){
 return items.length?items.map(r=>'<div class="row"><input class="wk-check" aria-label="选择 '+esc(r.title)+'" type="checkbox" data-select="'+esc(r.id)+'"'+(s.selected.has(r.id)?' checked':'')+'>'+action('view','<span class="rowmain"><strong>'+esc(r.title)+'</strong><small>'+esc([r.priority&&r.priority+'优先级',r.status,r.due&&'截止 '+r.due].filter(Boolean).join(' · '))+'</small></span>',r.id,'rowlink')+statusControl(r)+'</div>').join(''):empty('没有符合条件的任务。');
}
function plan(){
 const tasks=filtered(tasksInWeek(s.week));
 const plan=of('week').find(r=>r.week===s.week);
 return '<div class="sectionhead">'+title('Weekly planner','学习计划')+add(s.kind)+'</div><div class="card"><div class="sectionhead"><div class="dateswitch">'+action('week-prev',icon('left')+'<span class="sr">上一周</span>','','iconbtn')+'<strong>'+esc(s.week)+' 至 '+shift(s.week,6)+'</strong>'+action('week-next',icon('right')+'<span class="sr">下一周</span>','','iconbtn')+'</div>'+action('this-week','本周','','ghost')+'</div>'+ (plan?row(plan):action('new','设置本周目标','week','ghost'))+'<label class="field">跳至日期<input data-weekpicker type="date" value="'+s.week+'"></label></div>'+
 '<div class="tabs">'+groupKinds.plan.map(k=>action('kind',kinds[k],k,k===s.kind?'active':'ghost')).join('')+'</div>'+
 (s.kind!=='task'?section(kinds[s.kind],rows(of(s.kind).filter(r=>inWeek(r)))):section('本周任务','<div class="tabs">'+['列表','看板','日程'].map(v=>action('viewmode',v,v,s.view===v?'active':'ghost')).join('')+'</div>'+filterHTML()+
 '<div class="actions">'+action('bulk','批量调整'+(s.selected.size?'（'+s.selected.size+'）':''),'','button')+action('carry','查看往周未完成任务','','ghost')+'</div>'+
 (s.view==='列表'?taskRows(tasks):s.view==='看板'?'<div class="board">'+taskStates.map(st=>'<div class="lane"><h3>'+st+'</h3>'+taskRows(tasks.filter(r=>r.status===st))+'</div>').join('')+'</div>':
 '<div class="weekstrip">'+Array.from({length:7},(_,i)=>shift(s.week,i)).map(d=>'<div class="datecell"><strong>'+d.slice(5)+'</strong>'+rows(tasks.filter(r=>onDate(r,d)),'无安排')+'</div>').join('')+'</div>'+section('本周其他任务',rows(tasks.filter(r=>!(r.start||r.due)||(r.due||r.start)<s.week||(r.start||r.due)>shift(s.week,6)),'均已排入本周日程。')))));
}
function catalog(){
 const [name,en]=pageInfo[s.section],items=filtered(of(s.kind));
 return '<div class="sectionhead">'+title(en,name)+add(s.kind)+'</div><div class="tabs">'+groupKinds[s.section].map(k=>action('kind',kinds[k],k,k===s.kind?'active':'ghost')).join('')+'</div>'+section(kinds[s.kind]+' · '+items.length,filterHTML()+rows(items,'还没有符合条件的记录。'))+
 (s.kind==='concept'?section('跨课程复用',rows(of('concept').filter(r=>(r.routes?.length||0)>1),'一个知识点关联多条路线后，这里会提示可复用的学习记录。')):'');
}
function stats(){
 const t=tally(s.records), list=(label,val)=>'<div class="statrow"><span>'+esc(label)+'</span><strong>'+esc(val)+'</strong></div>';
 const hist=Array.from({length:8},(_,i)=>shift(monday(),-7*(7-i))).map(w=>{const ts=tasksInWeek(w).filter(plannedTask);return list(w,ts.length?ts.filter(r=>r.status==='已完成').length+' / '+ts.length:'无任务')}).join('');
 return title('Activity','学习统计','任务实际分钟与独立学习时长相加。一次学习选择一种方式登记。')+
 '<div class="grid3">'+metric('累计分钟',t.minutes)+metric('已完成 / 计划任务',t.done+' / '+t.tasks)+metric('笔记、资源与测试',t.assets)+'</div><div class="grid2">'+section('近八周任务完成情况',hist)+section('各路线学习投入',of('route').map(r=>list(r.title,tally(s.records.filter(x=>x.routes?.includes(r.id))).minutes+' 分钟')).join('')+'<p class="muted">跨路线记录会计入每条关联路线。</p>')+section('项目与里程碑',of('project').map(p=>{const m=of('milestone').filter(r=>r.projects?.includes(p.id));return list(p.title,m.length?m.filter(r=>r.status==='已完成').length+'/'+m.length+' 个里程碑':p.status)}).join(''))+section('阅读进度',of('route').map(p=>{const a=of('chapter').filter(r=>r.routes?.includes(p.id));return a.length?list(p.title,a.filter(r=>r.status==='已完成').length+'/'+a.length+' 个章、节条目'):''}).join(''))+'</div>';
}
export function businessPage(){return ['home','outside','classes'].includes(s.section)?home():s.section==='plan'?plan():s.section==='stats'?stats():catalog()}
