import {kinds,states,day,monday,shift,tally} from './model.js';
import {state as s,byId,of,pageInfo,groupKinds,inWeek,tasksInWeek} from './client.js';
import {esc,action,options,pill,empty,title,row,rows,section,art,icon} from './ui.js';
const go=(key,label)=>action('nav',esc(label),key,'ghost');
const add=(k)=>action('new',icon('plus')+' 新建'+kinds[k],k,'primary');
const metric=(t,n)=>'<div class="metric"><strong>'+esc(n)+'</strong><small>'+esc(t)+'</small></div>';
const stamp=x=>new Date(x).toLocaleString('zh-CN',{hour12:false,timeZone:'Asia/Shanghai'});
function todayTasks(){return of('task').filter(r=>!['已完成','已归档'].includes(r.status)&&(r.start===day()||r.due===day()))}
export function home(){
 const week=monday(),tasks=tasksInWeek(week),top=[...tasks].filter(r=>!['已完成','已归档','暂停'].includes(r.status)).sort((a,b)=>['高','中','低'].indexOf(a.priority||'低')-['高','中','低'].indexOf(b.priority||'低'))[0];
 const goal=of('week').find(r=>r.week===week),stats=tally(s.records.filter(r=>inWeek(r,week)));
 return title('Learning workspace','学习总览',new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'long',day:'numeric',weekday:'long'}).format(new Date()))+
 '<section class="hero"><div><div class="eyebrow">本周优先任务</div><h2>'+esc(top?.title||'为本周选一个起点')+'</h2><p>'+esc(top?.next||top?.description||'安排一个本周可以完成的学习任务。')+'</p><div class="actions">'+(top?action('view','打开任务',top.id,'primary'):add('task'))+'</div></div>'+art()+'</section>'+
 '<div class="grid2">'+section('本周计划', (goal?row(goal):empty('本周尚未设置核心目标。'))+rows(tasks.slice(0,3),'本周尚未安排任务。'),go('plan','查看整周'))+
 section('学习记录','<div class="grid3">'+metric('已完成任务',stats.done+'/'+stats.tasks)+metric('学习分钟',stats.minutes)+metric('已读章节条目',tally(s.records).chaptersDone)+'</div>',go('stats','查看统计'))+
 section('今天要做',rows(todayTasks(),'今天没有指定开始或截止的待办。'))+section('正在推进的项目',rows(of('project').filter(r=>r.status==='进行中'),'当前没有进行中的项目。'),go('projects','项目册'))+
 section('阶段目标',rows(of('goal').slice(0,3)))+section('最近变更',historyHTML(s.history.slice(0,3),false))+'</div>';
}
export function historyHTML(entries,undo=true){return entries.length?entries.map(e=>'<div class="historyline"><strong>'+esc(e.changes[0]?.title||'数据变更')+'</strong><p class="muted">'+esc(stamp(e.stamp)+' · '+e.source+' · '+e.changes.length+' 项')+'</p>'+ (undo?action('undo','预览撤销',e.revision,'ghost'):'')+'</div>').join(''):empty('完成第一次修改后，这里会记录时间、来源和变更内容。')}
function selectFilter(key,label,entries){
 return '<label class="field">'+label+'<select data-filter="'+key+'"><option value="">全部</option>'+entries.map(([id,t])=>'<option value="'+esc(id)+'"'+(s.filters[key]===id?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>';
}
function filterHTML(){return '<details><summary>筛选记录</summary><div class="filtergrid">'+
 ['status','priority','track'].map((k,i)=>selectFilter(k,['状态','优先级','主支线'][i],(i===0?states:i===1?['高','中','低']:['主线','支线']).map(x=>[x,x]))).join('')+
 ['routes','projects','concepts','goals'].map((k,i)=>selectFilter(k,['路线','项目','知识点','目标'][i],of(['route','project','concept','goal'][i]).map(r=>[r.id,r.title]))).join('')+
 ['from','to'].map((key,i)=>'<label class="field">'+(i?'截止至':'起始于')+'<input type="date" data-filter="'+key+'" value="'+esc(s.filters[key])+'"></label>').join('')+'</div>'+action('filters-clear','清除筛选','','ghost')+'</details>'}
function filtered(items){return items.filter(r=>Object.entries(s.filters).every(([key,v])=>{if(!v)return true;const date=r.date||r.start||r.due||r.week||r.updated.slice(0,10);return key==='from'?date>=v:key==='to'?date<=v:Array.isArray(r[key])?r[key].includes(v):r[key]===v}))}
function taskRows(items){
 return items.length?items.map(r=>'<div class="row"><input class="wk-check" aria-label="选择 '+esc(r.title)+'" type="checkbox" data-select="'+esc(r.id)+'"'+(s.selected.has(r.id)?' checked':'')+'>'+action('view','<span class="rowmain"><strong>'+esc(r.title)+'</strong><small>'+esc([r.priority&&r.priority+'优先级',r.status,r.due&&'截止 '+r.due].filter(Boolean).join(' · '))+'</small></span>',r.id,'rowlink')+'</div>').join(''):empty('没有符合条件的任务。');
}
function plan(){
 const tasks=filtered(tasksInWeek(s.week));
 const plan=of('week').find(r=>r.week===s.week);
 return '<div class="sectionhead">'+title('Weekly planner','学习计划')+add(s.kind)+'</div><div class="card"><div class="sectionhead"><div class="dateswitch">'+action('week-prev',icon('left')+'<span class="sr">上一周</span>','','iconbtn')+'<strong>'+esc(s.week)+' 至 '+shift(s.week,6)+'</strong>'+action('week-next',icon('right')+'<span class="sr">下一周</span>','','iconbtn')+'</div>'+action('this-week','本周','','ghost')+'</div>'+ (plan?row(plan):action('new','设置本周目标','week','ghost'))+'<label class="field">跳至日期<input data-weekpicker type="date" value="'+s.week+'"></label></div>'+
 '<div class="tabs">'+groupKinds.plan.map(k=>action('kind',kinds[k],k,k===s.kind?'active':'ghost')).join('')+'</div>'+
 (s.kind!=='task'?section(kinds[s.kind],rows(of(s.kind).filter(r=>inWeek(r)))):section('本周任务','<div class="tabs">'+['列表','看板','日程'].map(v=>action('viewmode',v,v,s.view===v?'active':'ghost')).join('')+'</div>'+filterHTML()+
 '<div class="actions">'+action('bulk','批量调整'+(s.selected.size?'（'+s.selected.size+'）':''),'','button')+action('carry','查看往周未完成任务','','ghost')+'</div>'+
 (s.view==='列表'?taskRows(tasks):s.view==='看板'?'<div class="board">'+states.map(st=>'<div class="lane"><h3>'+st+'</h3>'+taskRows(tasks.filter(r=>r.status===st))+'</div>').join('')+'</div>':
 '<div class="weekstrip">'+Array.from({length:7},(_,i)=>shift(s.week,i)).map(d=>'<div class="datecell"><strong>'+d.slice(5)+'</strong>'+rows(tasks.filter(r=>(r.start||r.due)===d),'无安排')+'</div>').join('')+'</div>'+section('本周其他任务',rows(tasks.filter(r=>!(r.start||r.due)||(r.start||r.due)<s.week||(r.start||r.due)>shift(s.week,6)),'均已排入本周日程。')))));
}
function catalog(){
 const [name,en]=pageInfo[s.section],items=filtered(of(s.kind));
 return '<div class="sectionhead">'+title(en,name)+add(s.kind)+'</div><div class="tabs">'+groupKinds[s.section].map(k=>action('kind',kinds[k],k,k===s.kind?'active':'ghost')).join('')+'</div>'+section(kinds[s.kind]+' · '+items.length,filterHTML()+rows(items,'还没有符合条件的记录。'))+
 (s.kind==='concept'?section('跨课程复用',rows(of('concept').filter(r=>(r.routes?.length||0)>1),'一个知识点关联多条路线后，这里会提示可复用的学习记录。')):'');
}
function stats(){
 const t=tally(s.records), list=(label,val)=>'<div class="statrow"><span>'+esc(label)+'</span><strong>'+esc(val)+'</strong></div>';
 const hist=Array.from({length:8},(_,i)=>shift(monday(),-7*(7-i))).map(w=>{const ts=tasksInWeek(w);return list(w,ts.length?ts.filter(r=>r.status==='已完成').length+' / '+ts.length:'无任务')}).join('');
 return title('Activity','学习统计','任务实际分钟与独立学习时长相加。一次学习选择一种方式登记。')+
 '<div class="grid3">'+metric('累计分钟',t.minutes)+metric('已完成 / 全部任务',t.done+' / '+t.tasks)+metric('笔记、资源与测试',t.assets)+'</div><div class="grid2">'+section('近八周任务完成情况',hist)+section('各路线学习投入',of('route').map(r=>list(r.title,tally(s.records.filter(x=>x.routes?.includes(r.id))).minutes+' 分钟')).join('')+'<p class="muted">跨路线记录会计入每条关联路线。</p>')+section('项目与里程碑',of('project').map(p=>{const m=of('milestone').filter(r=>r.projects?.includes(p.id));return list(p.title,m.length?m.filter(r=>r.status==='已完成').length+'/'+m.length+' 个里程碑':p.status)}).join(''))+section('阅读进度',of('route').map(p=>{const a=of('chapter').filter(r=>r.routes?.includes(p.id));return a.length?list(p.title,a.filter(r=>r.status==='已完成').length+'/'+a.length+' 个章、节条目'):''}).join(''))+'</div>';
}
export function businessPage(){return s.section==='home'?home():s.section==='plan'?plan():s.section==='stats'?stats():catalog()}
