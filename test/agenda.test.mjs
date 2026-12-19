import {state} from '../public/client.js';
import {home,capacity,breakdown} from '../public/agenda.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {schedule,statusControl} from '../public/agenda.js';

test('spanning tasks appear each day and count once, including across weeks',()=>{
 const t={kind:'task',week:'2026-12-07',start:'2026-12-13',due:'2026-12-15'};
 const {tasks,days,pending}=schedule([t,{...t,status:'已归档'},{...t,kind:'goal'}],'2026-12-14');
 assert.deepEqual(tasks,[t]);
 assert.deepEqual(days.map(a=>a.length),[1,1,0,0,0,0,0]);
 assert.deepEqual(pending,[]);
});
test('undated, start-only and deadline-only records stay reachable',()=>{
 const week='2026-12-14', t={kind:'task',week};
 const {days,pending}=schedule([t,{...t,due:week},{...t,start:'2026-12-20'}],week);
 assert.deepEqual(days.map(a=>a.length),[1,0,0,0,0,0,1]);
 assert.deepEqual(pending,[t]);
 assert.doesNotMatch(statusControl({...t,title:'"><img>',id:'x'}),/<img|已归档/);
});
import {partition,modular} from '../public/treemap.js';
import {daily} from '../public/agenda.js';

test('rectangles keep time proportions, fit the plot and never overlap',()=>{
 for(const weights of [[],[5],[35,15,10],[150,37,12,9,7,3,2,1,1,1]]){
  const boxes=partition(weights,327,240);
  const total=weights.reduce((a,b)=>a+b,0);
  assert.equal(boxes.length,weights.length);
  boxes.forEach(({x,y,w,h},i)=>{
   assert.ok(Math.abs(w*h/(327*240)-weights[i]/total)<1e-9);
   assert.ok(x>=0&&y>=0&&x+w<=327.00001&&y+h<=240.00001);
   for(const b of boxes.slice(i+1))assert.ok(b.x>=x+w-1e-8||b.y>=y+h-1e-8||b.x+b.w<=x+1e-8||b.y+b.h<=y+1e-8);
  });
 }
});
test('shared daily estimates preserve total time and never invent missing time',()=>{
 assert.equal(daily({start:'2026-12-31',due:'2027-01-02',expected:60}),20);
 assert.equal(daily({due:'2027-01-02',expected:35}),35);
 assert.equal(daily({}),0);
});

test('home renders estimated and unscheduled tasks without fake time',()=>{
 const week='2026-12-14';
 const backup={...state};
 try {
  Object.assign(state,{week,focusDay:'all',records:[{kind:'task',week,title:'<img>',status:'未开始',id:'a',expected:10},{kind:'task',week,title:'Read',id:'b',status:'未开始'}]});
  assert.match(home(),/data-weight="10"/);
  assert.match(home(),/1 项未估时/);
  assert.doesNotMatch(home(),/<img>/);
  state.focusDay='pending';
  assert.match(home(),/data-slot="b"/);
 } finally {Object.assign(state,backup)}
});

test('each weekly row spans the entire plot with a shared baseline',()=>{
 const weights=[80,60,50,50,45,40,35,30,25,25,25,20,20,15,10,10];
 for(const [width,height] of [[735,480],[350,544],[610,464]]){
  const boxes=partition(weights,width,height);
  for(const y of new Set(boxes.map(b=>b.y))){
   const row=boxes.filter(b=>b.y===y);
   assert.ok(row.every(b=>b.h===row[0].h));
   assert.ok(Math.abs(row.reduce((s,b)=>s+b.w,0)-width)<1e-7);
  }
 }
});

test('modular tiles fill the grid with integer spans and no overlaps',()=>{
 for(const n of [1,2,3,4,9,10,16,25,34,48,60]){
  for(const [w,h] of [[800,480],[360,540]]){
   const boxes=modular(Array.from({length:n},(_,i)=>n-i),w,h);
   assert.equal(boxes.length,n);
   assert.ok(Math.abs(boxes.reduce((s,b)=>s+b.w*b.h,0)-w*h)<.001);
   boxes.forEach(({x,y,w:bw,h:bh},i)=>{
    if(n>=10&&n<=24){
     for(const ratio of [x/w*(w>h?8:4),y/h*6,bw/w*(w>h?8:4),bh/h*6])
      assert.ok(Math.abs(ratio-Math.round(ratio))<1e-6);
    }
    for(const b of boxes.slice(i+1))assert.ok(b.x>=x+bw-1e-8||b.y>=y+bh-1e-8||b.x+b.w<=x+1e-8||b.y+b.h<=y+1e-8);
   });
  }
 }
});

test('capacity combines school and OS across Shanghai midnight, including paused tasks',()=>{
 const start='2026-02-01', t={kind:'task',start,expected:30,status:'暂停'};
 const arr=[t,{...t,track:'课内'},{...t,status:'已完成'},{...t,status:'已归档'}];
 const now=new Date(start+'T22:00:00+08:00');
 assert.equal(capacity(arr,now).ratio,.5);
 assert.equal(capacity(arr,now).coursework,30);
 assert.equal(capacity(arr,now).outside,30);
 assert.deepEqual(capacity(arr,now).color,[91,155,240]);
 assert.equal(capacity(arr,new Date(start+'T23:30:00+08:00')).ratio,2);
 assert.equal(capacity(arr,new Date('2026-02-02T00:00:00+08:00')).needed,0);
});

test('skips count towards the original plan but are never outstanding or complete',()=>{
 const start='2026-01-05', base={kind:'task',start,week:start,expected:30,status:'跳过',title:'sample',id:'x'};
 const now=new Date(start+'T18:00:00+08:00');
 const only=capacity([base],now);
 assert.equal(only.planned,30);assert.equal(only.omitted,30);assert.equal(only.completed,0);
 assert.equal(only.needed,0);
 assert.equal(only.skips,1);
 assert.equal(only.pct,'100%');
 assert.equal(breakdown([{status:'跳过'}]).pct,'100%');
 const mixed=capacity([base,{...base,status:'已完成',expected:45},{...base,status:'暂停',expected:15}],now);
 assert.equal(mixed.completed,45);
 assert.equal(mixed.planned,90);
 assert.equal(mixed.needed,15);
 const backup={...state};
 try{
  Object.assign(state,{records:[base],week:start,focusDay:start,section:'home'});
  const html=home();
  assert.match(html,/tile skipped/);
  assert.match(html,/workprogress"><b>100%<\/b>/);
  assert.match(html,/<rect x="0" width="100" height="1" fill="var\(--skip\)"/);
  assert.match(html,/0 项未完成/);
  assert.doesNotMatch(html,/NaN|Infinity|max="0"/);
 }finally{Object.assign(state,backup)}
});

test('minute totals split completion, skips and open work',()=>{
 const t={expected:15,status:'跳过'},d={expected:45,status:'已完成'};
 assert.deepEqual(breakdown([d,t]),{completed:45,omitted:15,open:0,planned:60,pct:'100%'});
 assert.equal(breakdown([t]).pct,'100%');
 assert.equal(breakdown([d]).pct,'100%');
 assert.equal(breakdown([d,t,{expected:30,status:'暂停'}]).pct,'67%');
 assert.equal(breakdown([]).pct,'—');
});
test('only overview has daily summary and both sets of tasks',()=>{
 const backup={...state},week='2026-01-05';
 try{
  Object.assign(state,{week,focusDay:week,records:['主线','课内'].map((track,i)=>({
   id:'sample'+i,kind:'task',status:i?'跳过':'已完成',week,start:week,title:track,track,expected:30
  }))});
  for(const section of ['home','classes','outside']){
   state.section=section;
   const html=home();
   assert.equal(html.includes('class="capacity"'),section==='home');
   assert.equal(html.includes('class="workspace course"'),section!=='outside');
   assert.equal(html.includes('class="workspace os"'),section!=='classes');
   assert.match(html,/class="segments"/);
  }
 }finally{Object.assign(state,backup)}
});
