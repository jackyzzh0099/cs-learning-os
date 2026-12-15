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
