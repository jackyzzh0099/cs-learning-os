import {day, monday, shift, taskStates as states, counted, plannedTask, tally} from './model.js';
import {state as s, of, byId, inWeek} from './client.js';
import {action, icon, esc, options} from './ui.js';

const labels = '一二三四五六日';
const deferred=t=>t.status==='顺延';
const planCount=items=>items.filter(plannedTask).length;
const skipped=t=>t.status==='跳过';
const done = t => t.status === '已完成';
const count = tasks => tasks.filter(done).length;
const short = date => date.slice(5).replace('-', '/');

export function onDate(task, date) {
  const first = task.start || task.due;
  return !!first && first <= date && date <= (task.due || first);
}

export function schedule(records, week) {
  const dates = Array.from({length:7}, (_,i) => shift(week,i));
  const tasks = records.filter(t => t.kind === 'task' && t.status !== '已归档' &&
    (t.week === week || dates.some(d => onDate(t,d))));
  const days = dates.map(date => tasks.filter(t => onDate(t,date)));
  const pending = tasks.filter(t => !dates.some(d => onDate(t,d)));
  return {dates, tasks, days, pending};
}

export function statusControl(t) {
  return '<select class="quickstate" data-status="'+esc(t.id)+'" aria-label="'+esc(t.title)+' 的状态" data-tone="'+esc(t.status)+'">'+
    options(states.filter(x => x !== '已归档' || t.status === x),t.status)+'</select>';
}


function slotPicker(t) {
  if (s.focusDay!=='pending'||t.start||t.due) return '';
  const choices = Array.from(labels,(name,i)=>[shift(s.week,i),'周'+name+' · '+short(shift(s.week,i))]);
  return '<label class="slot">安排到<select data-slot="'+esc(t.id)+'"><option value="">选择日期</option>'+
    options(choices,'')+'</select></label>';
}

const hue = t => deferred(t)?'deferred':skipped(t)?'skipped':done(t)?'green':t.track==='课内'?'violet':t.priority==='高'?'orange':t.priority==='低'?'pale':'blue';
const sum=(items,weight)=>items.reduce((n,t)=>n+weight(t),0);
const total=t=>t.expected||0;
export function daily(t){
  const span=t.start&&t.due?1+(Date.parse(t.due)-Date.parse(t.start))/86400000:1;
  return total(t)/span;
}
const fmt=n=>Number.isInteger(n)?String(n):'≈'+Number(n.toFixed(1));
const percent=(n,d)=>d?Math.round(100*n/d):0;
const number=i=>String(i+1).padStart(2,'0');

export function weekHeader(){
  const end=shift(s.week,6);
  return '<div class="range"><h1>'+s.week.slice(0,4)+' · '+short(s.week)+' – '+(end.slice(0,4)===s.week.slice(0,4)?'':end.slice(0,4)+'/')+short(end)+'</h1>'+
    action('move-week',icon('left')+'<span class="sr">上一周</span>','-7')+
    action('now','今天')+action('move-week',icon('right')+'<span class="sr">下一周</span>','7')+'</div>';
}

// Each segment uses the original estimate. Only outstanding work consumes time.
export function breakdown(items,weight=total){
  let completed=0,omitted=0,open=0;
  for(const t of items){
    if(!plannedTask(t))continue;
    if(done(t))completed+=weight(t);
    else if(skipped(t))omitted+=weight(t);
    else open+=weight(t);
  }
  const planned=completed+omitted+open;
  // Even an entirely untimed plan can be fully skipped.
  const allSkipped=!planned&&items.some(skipped)&&!items.some(counted);
  const pct=planned?percent(completed+omitted,planned)+'%':allSkipped?'100%':'—';
  return {completed,omitted,open,planned,pct};
}

function description(p){
  return '完成 '+fmt(p.completed)+' 分 · 跳过 '+fmt(p.omitted)+' 分 · 待办 '+fmt(p.open)+' 分';
}

function segments(p){
  const scale=p.planned?100/p.planned:0;
  const green=p.completed*scale,gray=p.planned?p.omitted*scale:p.pct==='100%'?100:0;
  const label=description(p);
  return '<svg class="segments" role="img" aria-label="'+label+'" viewBox="0 0 100 1" preserveAspectRatio="none">'+
    '<title>'+label+'</title><rect width="'+green+'" height="1" fill="var(--mint)"/>'+
    '<rect x="'+green+'" width="'+gray+'" height="1" fill="var(--skip)"/></svg>';
}

function column(d,items,max,i){
  const p=breakdown(items,daily);
  const height=x=>48*x/max;
  const label=(d===day()?'今天':'周'+labels[i])+' '+Number(d.slice(-2));
  const info=label+' · '+description(p);
  let top=48;
  const stack=[[p.completed,'mint'],[p.omitted,'skip'],[p.open,'hours']].map(([minutes,color])=>{
    const h=height(minutes);top-=h;
    return '<rect x="6" y="'+top+'" width="68" height="'+h+'" fill="var(--'+color+')"/>';
  }).join('');
  return '<button class="load" data-a="pick-day" data-id="'+d+'" aria-pressed="'+(s.focusDay===d)+'" title="'+info+'" aria-label="'+info+'">'+
    '<span>'+label+'</span><svg viewBox="0 0 80 48" preserveAspectRatio="none" aria-hidden="true">'+stack+'</svg>'+
    '<b>'+(p.planned?fmt(p.planned):planCount(items)?'未估':items.length?'0':'—')+'</b><small>'+count(items)+'/'+planCount(items)+'</small></button>';
}

function taskLine(t,i) {
  const range=t.start&&t.due&&t.start!==t.due?short(t.start)+'–'+short(t.due):short(t.start||t.due||'')||'待安排';
  const meta=[t.track==='课内'&&'课内',range,t.expected?t.expected+' 分':'未估时',t.actual?'已记 '+t.actual+' 分':'',t.priority==='高'?'高优先级':''].filter(Boolean);
  return '<div data-pair="'+i+'" class="entry '+hue(t)+(done(t)?' finished':'')+'">'+
    '<div class="entrytop">'+action('toggle-task','<span class="sr">'+(done(t)?'重新打开':'完成')+esc(t.title)+'</span><i></i>',t.id,'tick')+
    action('view','<strong><em>'+number(i)+'</em>'+esc(t.title)+'</strong><small>'+esc(meta.join(' · '))+'</small>',t.id,'taskname')+'</div>'+
    '<div class="entrytools">'+statusControl(t)+action('log-task','记录',t.id,'logbutton')+
    (counted(t)&&!done(t)?action(t.status==='进行中'?'toggle-task':'begin',t.status==='进行中'?'完成':t.status==='未开始'?'开始':'继续',t.id,'begin'):'')+'</div>'+
    slotPicker(t)+'</div>';
}

function block({t,i,w}){
  const label=number(i)+' '+t.title+' · '+fmt(w)+' 分钟 · '+esc(t.status)+' · '+(t.priority||'中')+'优先级';
  return '<div class="tile '+hue(t)+'" data-pair="'+i+'" data-weight="'+w+'">'+
    '<button class="face" data-a="log-task" data-id="'+esc(t.id)+'" title="'+esc(label)+'" aria-label="'+esc('记录 '+label)+'">'+
    '<span class="tagline"><b>'+number(i)+'</b> <span>'+t.status+'</span></span>'+
    '<strong>'+esc(t.title)+'</strong><span class="duration">'+fmt(w)+'<small> 分</small></span></button>'+
    (counted(t)&&!done(t)?action(t.status==='进行中'?'toggle-task':'begin',t.status==='进行中'?'✓ 完成':'▷ 开始',t.id,'tileaction'):'')+'</div>';
}

function workMap(items,weight,heading,course){
  const timed=items.map((t,i)=>({t,i,w:weight(t)})).filter(x=>x.w>0).sort((a,b)=>b.w-a.w);
  const included=items.filter(counted);
  const unknown=included.filter(t=>!weight(t)).length;
  const p=breakdown(items,weight);
  return '<section class="mapzone"><div class="maphead"><h2>'+heading+' <small>'+count(items)+' / '+planCount(items)+' 项完成</small></h2>'+
    (timed.length?'<div class="mapmode" role="group" aria-label="时间图布局"><button data-layout="grid">等分</button><button data-layout="exact">按时长</button></div>':'')+
    '<div class="key">'+(course?'<span class="violet">课内</span>':'<span class="orange">重要</span><span class="blue">普通</span><span class="pale">低</span>')+'<span class="green">完成</span>'+(items.some(skipped)?'<span class="skipped">跳过</span>':'')+(items.some(deferred)?'<span class="deferred">顺延</span>':'')+'</div></div>'+
    (timed.length?'<div class="treemap '+(timed.length>9?'dense':'')+'">'+timed.map(block).join('')+'</div>'+
    '<div class="workprogress"><b>'+p.pct+'</b>'+segments(p)+'<span>'+description(p)+'</span></div>':
    '<div class="blankmap">'+(items.length?'任务还没有预计用时。点「记录」补上分钟数，即可生成时间图。':'当前没有任务。可以在清单里添加，或从「待安排」选择日期。')+'</div>')+
    items.filter(t=>(skipped(t)||deferred(t))&&!weight(t)).map(t=>action('log-task',esc(t.title)+' · '+t.status+' · 未估时',t.id,hue(t)+' untimed')).join('')+
    '<div class="mapnote"><span class="scale-note"></span>绿色为完成，灰色为跳过。'+(items.some(deferred)?'玫红色为顺延，保留原面积，不计入计划用时。':'')+
    (weight===daily&&items.some(t=>daily(t)!==total(t))?'跨日用时按天均分。':'')+
    (unknown?'另有 '+unknown+' 项未估时，仅计入任务数。':'')+'</div></section>';
}

// Shanghai midnight, independent of the browser's local timezone.
export function capacity(tasks,now=new Date()){
  const date=day(now);
  const remaining=Math.max(1,Math.ceil((Date.parse(date+'T00:00:00+08:00')+86400000-now.getTime())/60000));
  const visible=tasks.filter(t=>t.kind==='task'&&t.status!=='已归档'&&onDate(t,date));
  const all=visible.filter(counted);
  const progress=breakdown(visible,daily);
  const open=all.filter(t=>!done(t));
  const needed=sum(open,daily),ratio=needed/remaining;
  const stops=[[61,189,142],[91,155,240],[247,149,62]];
  const pos=Math.min(1,ratio)*2,lo=pos<1?0:1;
  const color=stops[lo].map((v,i)=>Math.round(v+(stops[lo+1][i]-v)*(pos-lo)));
  const coursework=sum(open.filter(t=>t.track==='课内'),daily);
  return {...progress,skips:visible.filter(skipped).length,all,remaining,needed,ratio,color,coursework,outside:Math.max(0,needed-coursework),unknown:open.filter(t=>!total(t)).length};
}

const duration=n=>n<60?fmt(n)+' 分':Math.floor(n/60)+' 小时'+(n%60?' '+fmt(n%60)+' 分':'');
export function updateCapacity(root){
  const bar=root.querySelector('.capacity');
  if(!bar)return;
  const progress=capacity(s.records);
  const {completed,planned,skips,all,remaining,needed,ratio,color,unknown,coursework,outside}=progress;
  const pct=Math.round(ratio*100);
  bar.style.setProperty('--pressure','rgb('+color.join(' ')+')');
  bar.querySelector('.stack-slot').innerHTML=segments(progress);
  bar.querySelector('.completion b').textContent=progress.pct;
  bar.querySelector('.completion span').textContent='完成 '+fmt(completed)+' 分 · 跳过 '+fmt(progress.omitted)+' 分 · 共 '+fmt(planned)+' 分';
  bar.querySelector('.pressure progress').value=Math.min(1,ratio);
  bar.querySelector('.pressure b').textContent=pct+'%';
  bar.querySelector('.pressure span').textContent=duration(needed)+' / 距午夜 '+duration(remaining);
  bar.querySelector('.overview-count').textContent=short(day())+'　已完成 '+count(all)+' / '+(all.length+skips)+' 项'+(skips?' · 跳过 '+skips+' 项':'');
  bar.querySelector('.balance').textContent=(ratio>1?'超出 '+duration(needed-remaining):'余量 '+duration(remaining-needed))+(unknown?' · '+unknown+' 项未估时':'');
  for(const [id,label,minutes] of [['os','课外',outside],['course','课内',coursework]]){
    const group=all.filter(t=>(t.track==='课内')===(id==='course'));
    const btn=bar.querySelector('[data-id="'+id+'"]');
    btn.querySelector('em').textContent=label+' · '+(group.length-count(group))+' 项待办';
    btn.querySelector('strong').textContent=duration(minutes);
  }
}

function panel(list,idx,course){
  const heading=course?'课内任务':'课外任务';
  const ordered=[...list].sort((a,b)=>Number(done(a))-Number(done(b))||
    Number(b.status==='进行中')-Number(a.status==='进行中')||
    Number(b.priority==='高')-Number(a.priority==='高')||total(b)-total(a));
  const id=course?'class-add':'quick-add';
  return '<div class="workspace '+(course?'course':'os')+'">'+workMap(ordered,idx<0?total:daily,heading,course)+
    '<section class="queue"><h2>'+heading+'清单 <small>'+list.filter(t=>counted(t)&&!done(t)).length+' 项未完成</small></h2>'+
    '<form class="quick-add" id="'+id+'"><input name="title" required maxlength="120" autocomplete="off" aria-label="新建'+heading+'" placeholder="'+(course?'课内 · ':'')+(idx<0?'添加到本周':'添加到 '+short(s.focusDay))+'">'+
    '<input name="expected" type="number" min="1" max="10000000" placeholder="分钟" aria-label="预计分钟">'+
    '<button class="primary" aria-label="添加任务">'+icon('plus')+'</button></form>'+
    '<div class="entries">'+(ordered.map(taskLine).join('')||'<p class="quiet">还没有任务</p>')+'</div></section></div>';
}

export function home(){
  const only=s.section!=='home',course=s.section==='classes';
  const isCourse=t=>t.track==='课内';
  const {dates,tasks,days,pending}=schedule(of('task').filter(t=>!only||isCourse(t)===course),s.week);
  const weekProgress=breakdown(tasks);
  const max=Math.max(1,...days.map(items=>breakdown(items,daily).planned));
  const idx=dates.indexOf(s.focusDay);
  const list=s.focusDay==='pending'?pending:idx<0?tasks:days[idx];
  const goal=of('week').find(r=>r.week===s.week);
  const minutes=tally(s.records.filter(r=>inWeek(r,s.week)&&(!only||(r.kind==='task'&&isCourse(r)===course)))).minutes;
  const os=list.filter(t=>!isCourse(t)),classes=list.filter(isCourse);
  const chip=(v,label)=>'<button data-a="pick-day" data-id="'+v+'" aria-pressed="'+(s.focusDay===v)+'">'+label+'</button>';
  return (only?'':'<section class="capacity" aria-label="今日概览"><div class="dayinfo"><div class="daytitle"><h2>今日概览</h2><small class="overview-count"></small></div>'+
    '<div class="meter completion"><em>计划完成</em><b></b><div class="stack-slot"></div><span></span></div>'+
    '<div class="meter pressure"><em>时间占用</em><b></b><progress max="1" aria-label="今日未完成计划占剩余时间"></progress><span></span></div>'+
    '<div class="daydetail">未完成用时 / 距午夜<small class="balance"></small></div></div>'+
    '<div class="daylinks">'+['os','course'].map(id=>action('jump-today','<em></em><strong></strong>'+icon('right'),id,'daylink')).join('')+'</div></section>')+
    '<section class="timeline"><div class="weekstat"><div>整周完成 <b>'+count(tasks)+' / '+planCount(tasks)+' 项</b></div>'+
    segments(weekProgress)+
    '<small>实际记录 '+minutes+' 分钟</small><div class="switches">'+chip('all','整周')+chip('pending','待安排 '+pending.filter(t=>counted(t)&&!done(t)).length)+'</div></div>'+
    '<div class="columns">'+dates.map((d,i)=>column(d,days[i],max,i)).join('')+'</div></section>'+
    '<div class="belowweek"><span><i class="sw done-key"></i>完成　<i class="sw skip-key"></i>跳过　<i class="sw open-key"></i>待办 · 分钟</span>'+action('nav','管理周计划 '+icon('right'),'plan','plain')+'</div>'+
    (only?panel(list,idx,course):
      panel(os,idx,false)+panel(classes,idx,true))+
    (only?action('nav','返回概览 '+icon('right'),'home','plain'):'<footer class="goalrow">'+(goal?action('view','周目标　'+esc(goal.title),goal.id,'plain'):action('new','＋ 设置周目标','week','plain'))+
    action('nav','工程项目 '+icon('right'),'projects','plain')+'</footer>');
}
