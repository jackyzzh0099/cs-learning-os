import {day, monday, shift, states, tally} from './model.js';
import {state as s, of, byId, inWeek} from './client.js';
import {action, icon, esc, options} from './ui.js';

const labels = '一二三四五六日';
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

const hue = t => done(t)?'green':t.priority==='高'?'orange':t.priority==='低'?'pale':'blue';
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

function column(d,items,max,i){
  const n=sum(items,daily),complete=sum(items.filter(done),daily);
  const height=x=>48*x/max;
  const label=(d===day()?'今天':'周'+labels[i])+' '+Number(d.slice(-2));
  return '<button class="load" data-a="pick-day" data-id="'+d+'" aria-pressed="'+(s.focusDay===d)+'" title="'+
    label+' · 预计 '+fmt(n)+' 分钟 · 完成 '+count(items)+'/'+items.length+' 项">'+
    '<span>'+label+'</span><svg viewBox="0 0 80 48" preserveAspectRatio="none" aria-hidden="true">'+
    '<rect x="6" y="'+(48-height(n))+'" width="68" height="'+height(n)+'" rx="3" fill="var(--hours)"/>'+
    '<rect x="6" y="'+(48-height(complete))+'" width="68" height="'+height(complete)+'" rx="3" fill="var(--mint)"/></svg>'+
    '<b>'+(n?fmt(n):items.length?'未估':'—')+'</b><small>'+count(items)+'/'+items.length+'</small></button>';
}

function taskLine(t,i) {
  const range=t.start&&t.due&&t.start!==t.due?short(t.start)+'–'+short(t.due):short(t.start||t.due||'')||'待安排';
  const meta=[range,t.expected?t.expected+' 分':'未估时',t.actual?'已记 '+t.actual+' 分':'',t.priority==='高'?'高优先级':''].filter(Boolean);
  return '<div data-pair="'+i+'" class="entry '+hue(t)+(done(t)?' finished':'')+'">'+
    '<div class="entrytop">'+action('toggle-task','<span class="sr">'+(done(t)?'重新打开':'完成')+esc(t.title)+'</span><i></i>',t.id,'tick')+
    action('view','<strong><em>'+number(i)+'</em>'+esc(t.title)+'</strong><small>'+esc(meta.join(' · '))+'</small>',t.id,'taskname')+'</div>'+
    '<div class="entrytools">'+statusControl(t)+action('log-task','记录',t.id,'logbutton')+
    (!done(t)?action(t.status==='进行中'?'toggle-task':'begin',t.status==='进行中'?'完成':t.status==='未开始'?'开始':'继续',t.id,'begin'):'')+'</div>'+
    slotPicker(t)+'</div>';
}

function block({t,i,w}){
  const label=number(i)+' '+t.title+' · '+fmt(w)+' 分钟 · '+esc(t.status)+' · '+(t.priority||'中')+'优先级';
  return '<div class="tile '+hue(t)+'" data-pair="'+i+'" data-weight="'+w+'">'+
    '<button class="face" data-a="log-task" data-id="'+esc(t.id)+'" title="'+esc(label)+'" aria-label="'+esc('记录 '+label)+'">'+
    '<span class="tagline"><b>'+number(i)+'</b> <span>'+t.status+'</span></span>'+
    '<strong>'+esc(t.title)+'</strong><span class="duration">'+fmt(w)+'<small> 分</small></span></button>'+
    (!done(t)?action(t.status==='进行中'?'toggle-task':'begin',t.status==='进行中'?'✓ 完成':'▷ 开始',t.id,'tileaction'):'')+'</div>';
}

function workMap(items,weight,heading){
  const timed=items.map((t,i)=>({t,i,w:weight(t)})).filter(x=>x.w>0).sort((a,b)=>b.w-a.w);
  const unknown=items.length-timed.length;
  const planned=sum(items,weight),finished=sum(items.filter(done),weight);
  const pct=percent(finished,planned);
  return '<section class="mapzone"><div class="maphead"><h2>'+heading+' <small>'+count(items)+' / '+items.length+' 项完成</small></h2>'+
    (timed.length?'<div class="mapmode" role="group" aria-label="时间图布局"><button data-layout="grid">等分</button><button data-layout="exact">按时长</button></div>':'')+
    '<div class="key"><span class="orange">重要</span><span class="blue">普通</span><span class="pale">低</span><span class="green">完成</span></div></div>'+
    (timed.length?'<div class="treemap '+(timed.length>9?'dense':'')+'">'+timed.map(block).join('')+'</div>'+
    '<div class="workprogress"><b>'+pct+'%</b><progress value="'+finished+'" max="'+planned+'" aria-label="按预计用时计算的完成进度"></progress>'+
    '<span>完成 '+fmt(finished)+' / '+fmt(planned)+' 分 · 剩余 '+fmt(planned-finished)+' 分</span></div>':
    '<div class="blankmap">'+(unknown?'任务还没有预计用时。点「记录」补上分钟数，即可生成时间图。':'当前没有任务。可以在清单里添加，或从「待安排」选择日期。')+'</div>')+
    '<div class="mapnote"><span class="scale-note"></span>绿色按已完成任务的预计用时计算。'+
    (weight===daily&&items.some(t=>daily(t)!==total(t))?'跨日用时按天均分。':'')+
    (unknown?'另有 '+unknown+' 项未估时，仅计入任务数。':'')+'</div></section>';
}

export function home(){
  const {dates,tasks,days,pending}=schedule(of('task'),s.week);
  const max=Math.max(1,...days.map(items=>sum(items,daily)));
  const idx=dates.indexOf(s.focusDay);
  const list=s.focusDay==='pending'?pending:idx<0?tasks:days[idx];
  const heading=idx<0?(list===pending?'待安排':'整周安排'):s.focusDay===day()?'今日安排':'周'+labels[idx]+'安排';
  const goal=of('week').find(r=>r.week===s.week);
  const minutes=tally(s.records.filter(r=>inWeek(r,s.week))).minutes;
  const ordered=[...list].sort((a,b)=>Number(done(a))-Number(done(b))||
    Number(b.status==='进行中')-Number(a.status==='进行中')||
    Number(b.priority==='高')-Number(a.priority==='高')||total(b)-total(a));
  const chip=(v,label)=>'<button data-a="pick-day" data-id="'+v+'" aria-pressed="'+(s.focusDay===v)+'">'+label+'</button>';
  return '<section class="timeline"><div class="weekstat"><div>整周完成 <b>'+count(tasks)+' / '+tasks.length+' 项</b></div>'+
    '<progress aria-label="整周完成项数" max="'+(tasks.length||1)+'" value="'+count(tasks)+'"></progress>'+
    '<small>实际记录 '+minutes+' 分钟</small><div class="switches">'+chip('all','整周')+chip('pending','待安排 '+pending.length)+'</div></div>'+
    '<div class="columns">'+dates.map((d,i)=>column(d,days[i],max,i)).join('')+'</div></section>'+
    '<div class="belowweek"><span>每日预计分钟 · 绿色为已完成部分 · 跨日均分</span>'+action('nav','管理周计划 '+icon('right'),'plan','plain')+'</div>'+
    '<div class="workspace">'+workMap(ordered,idx<0?total:daily,heading)+
    '<section class="queue"><h2>任务清单 <small>'+list.filter(t=>!done(t)).length+' 项未完成</small></h2>'+
    '<form id="quick-add"><input name="title" required maxlength="120" autocomplete="off" aria-label="新任务名称" placeholder="'+(idx<0?'添加到本周':'添加到 '+short(s.focusDay))+'">'+
    '<input name="expected" type="number" min="1" max="10000000" placeholder="分钟" aria-label="预计分钟">'+
    '<button class="primary" aria-label="添加任务">'+icon('plus')+'</button></form>'+
    '<div class="entries">'+(ordered.map(taskLine).join('')||'<p class="quiet">还没有任务</p>')+'</div></section></div>'+
    '<footer class="goalrow">'+(goal?action('view','周目标　'+esc(goal.title),goal.id,'plain'):action('new','＋ 设置周目标','week','plain'))+
    action('nav','工程项目 '+icon('right'),'projects','plain')+'</footer>';
}
