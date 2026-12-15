import {state} from '../public/client.js';
import {home} from '../public/agenda.js';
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
import {partition} from '../public/treemap.js';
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
