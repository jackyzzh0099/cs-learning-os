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

function taskLine(t) {
  const range = t.start && t.due && t.start !== t.due ? short(t.start)+' – '+short(t.due) :
    t.start ? short(t.start) : t.due ? short(t.due)+' 截止' : '待安排';
  const meta = [range,byId(t.projects?.[0])?.title || byId(t.routes?.[0])?.title,
    t.expected && t.expected+' 分钟',t.priority==='高' && '高优先级'].filter(Boolean);
  return '<div class="todo'+(done(t)?' finished':'')+'">'+
    action('toggle-task','<span class="sr">'+(done(t)?'重新打开':'完成')+esc(t.title)+'</span><i></i>',t.id,'tick')+
    action('view','<strong>'+esc(t.title)+'</strong><small>'+esc(meta.join('　·　'))+'</small>',t.id,'taskname')+
    statusControl(t)+slotPicker(t)+'</div>';
}

function slotPicker(t) {
  if (s.focusDay!=='pending'||t.start||t.due) return '';
  const choices = Array.from(labels,(name,i)=>[shift(s.week,i),'周'+name+' · '+short(shift(s.week,i))]);
  return '<label class="slot">安排到<select data-slot="'+esc(t.id)+'"><option value="">选择日期</option>'+
    options(choices,'')+'</select></label>';
}

function calendar(date, tasks, selected, i) {
  const today = date===day();
  return '<button class="weekday" data-a="pick-day" data-id="'+date+'" aria-pressed="'+selected+'" '+
    (today?'aria-current="date" ':'')+'aria-label="'+date+'，已完成 '+count(tasks)+' 项，共 '+tasks.length+' 项">'+
    '<span>'+(today?'今天':'周'+labels[i])+'</span><b>'+Number(date.slice(-2))+'</b><small>'+
    (tasks.length?count(tasks)+'/'+tasks.length:'—')+'</small></button>';
}

function progress(tasks) {
  const n = count(tasks), percent = tasks.length ? Math.round(n*100/tasks.length) : 0;
  return '<div class="progressbox"><div class="dial"><svg viewBox="0 0 110 110" aria-hidden="true">'+
    '<circle cx="55" cy="55" r="49"/><circle cx="55" cy="55" r="49" pathLength="100" stroke-dasharray="'+percent+' 100"/></svg>'+
    '<b>'+percent+'<small>%</small></b></div><div><h2>整周进度</h2><p>完成 '+n+' / '+tasks.length+' 项</p></div></div>';
}

export function home() {
  const week = s.week, {dates,tasks,days,pending} = schedule(of('task'),week);
  const idx = dates.indexOf(s.focusDay);
  const list = s.focusDay==='pending' ? pending : idx<0 ? tasks : days[idx];
  const heading = idx<0 ? (list===pending?'待安排':'整周任务') :
    (s.focusDay===day()?'今日任务':'周'+labels[idx]+'任务');
  const goal = of('week').find(r=>r.week===week);
  const minutes = tally(s.records.filter(r=>inWeek(r,week))).minutes;
  const ordered = [...list].sort((a,b)=>Number(done(a))-Number(done(b)) ||
    Number(b.status==='进行中')-Number(a.status==='进行中') ||
    Number(b.priority==='高')-Number(a.priority==='高') ||
    (a.start||a.due||'z').localeCompare(b.start||b.due||'z'));
  const end = dates[6];
  const dateLabel = d => Number(d.slice(5,7))+'月'+Number(d.slice(-2))+'日';
  const chip = (v,label) => '<button data-a="pick-day" data-id="'+v+'" aria-pressed="'+(s.focusDay===v)+'">'+label+'</button>';
  return '<section class="horizon"><div class="weekhead"><div><div class="year">'+week.slice(0,4)+'　/　'+(week===monday()?'本周':'周计划')+'</div>'+
    '<h1>'+dateLabel(week)+' – '+(end.slice(0,4)!==week.slice(0,4)?end.slice(0,4)+'年':'')+dateLabel(end)+'</h1></div>'+
    '<div class="weeknav">'+action('move-week',icon('left')+'<span class="sr">上一周</span>','-7')+
    action('now','今天')+action('move-week',icon('right')+'<span class="sr">下一周</span>','7')+'</div></div>'+
    '<div class="calendar">'+dates.map((d,i)=>calendar(d,days[i],idx===i,i)).join('')+'</div></section>'+
    '<div class="desk"><section class="sheet agenda"><div class="agendahead"><h2>'+heading+' <small>'+count(list)+'/'+list.length+'</small></h2>'+
    '<div class="views">'+chip('all','整周 '+tasks.length)+chip('pending','待安排 '+pending.length)+'</div></div>'+
    '<form id="quick-add"><input name="title" required maxlength="120" autocomplete="off" aria-label="新任务名称" placeholder="'+
    (idx<0?'添加到这一周':'添加到 '+short(s.focusDay))+'，回车保存"><button class="primary" aria-label="添加任务">'+icon('plus')+'</button></form>'+
    (ordered.map(taskLine).join('')||'<p class="quiet">'+(idx>=0?'这天还没有任务。可以在「待安排」里给任务选日期。':list===pending?'没有待安排的任务。':'这一周还没有任务。')+'</p>')+
    '</section><aside class="insights"><section class="sheet summary">'+progress(tasks)+
    '<div class="numbers"><div>进行中<b>'+tasks.filter(t=>t.status==='进行中').length+' 项</b></div><div>已记录<b>'+minutes+' 分钟</b></div></div>'+
    (goal?action('view',esc(goal.title),goal.id,'weekgoal'):action('new',icon('plus')+' 设置周目标','week','weekgoal'))+
    action('nav','管理周计划 '+icon('right'),'plan','weekgoal')+'</section>'+
    '<section class="sheet ongoing"><h2>在做的项目</h2>'+
    (of('project').filter(t=>t.status==='进行中').slice(0,4).map(t=>action('view',esc(t.title)+icon('right'),t.id,'weekgoal')).join('')||
    action('nav','打开工程项目 '+icon('right'),'projects','weekgoal'))+'</section></aside></div>';
}
