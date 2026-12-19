import test from 'node:test';
import assert from 'node:assert/strict';
import {preview,commit,snapshot} from '../server/data.mjs';
import {connect} from '../server/sqlite.mjs';
import {capacity,home} from '../public/agenda.js';
import {state} from '../public/client.js';

for(const track of ['课内','支线'])test('顺延跨周、时长、任务池与撤销 '+track,async t=>{
 const db=connect(':memory:'),admin={signing:'test'},who={id:'tester',kind:'session'};
 const saved={...state};
 t.after(()=>{db.close();Object.assign(state,saved)});
 const plan=async body=>{const s=await snapshot(db);return preview(db,admin,who,s,{revision:s.revision,...body})};
 const save=p=>commit(db,admin,who,{preview:p},async()=>{});
 const start='2026-12-13',week='2026-12-07',tomorrow='2026-12-14';
 const record={kind:'task',id:'x',title:'作业',track,week,start,due:start,expected:45,priority:'高',actual:10,description:'章节'};
 await save(await plan({ops:[{action:'create',record}]}));
 const defer={ops:[{action:'update',id:'x',record:{status:'顺延'}}]};
 const p=await plan(defer);
 assert.equal(p.counts.create,1);
 await save(p);
 assert.ok((await save(p)).replayed);
 const {records}=await snapshot(db);
 assert.equal(records.length,2);
 const copy=records.find(r=>r.id!=='x');
 for(const [key,value] of Object.entries({track,priority:'高',description:'章节',expected:45,actual:undefined,status:'未开始',week:tomorrow,start:tomorrow,due:tomorrow}))assert.equal(copy[key],value);
 const today=capacity(records,new Date(start+'T06:00Z'));
 assert.equal(today.planned,0);assert.equal(today.needed,0);assert.equal(today.skips,0);
 assert.equal(capacity(records,new Date(tomorrow+'T06:00Z')).needed,45);
 Object.assign(state,{records,week,focusDay:start,section:track==='课内'?'classes':'outside'});
 assert.match(home(),/tile deferred" data-pair="0" data-weight="45"/);
 assert.match(home(),/data-status="x"[^>]*data-tone="顺延"/);
 Object.assign(state,{week:tomorrow,focusDay:tomorrow});
 assert.match(home(),/tile (violet|orange)" data-pair="0" data-weight="45"/);
 await save(await plan({mode:'undo',target:2}));
 assert.equal((await snapshot(db)).records.length,1);
 await save(await plan(defer));
 await save(await plan({ops:[{action:'update',id:'x',record:{status:'暂停'}}]}));
 assert.equal((await plan(defer)).counts.create,0);
});

test('Sheets update_task defers once even on command replay',async t=>{
 const {processRow}=await import('../server/commands.mjs');
 const db=connect(':memory:'),admin={signing:'test'},who={id:'test',kind:'session'};
 t.after(()=>db.close());
 const date='2026-12-19';
 const p=await preview(db,admin,who,await snapshot(db),{revision:0,ops:[{action:'create',record:{
  id:'sample',kind:'task',week:'2026-12-14',start:date,title:'sample',expected:30
 }}]});
 await commit(db,admin,who,{preview:p});
 const row=['test-defer','update_task',1,new Date().toISOString(),'chatgpt',1,JSON.stringify({date,task:{id:'sample',status:'顺延'}})];
 for(let i=0;i<2;i++)assert.equal((await processRow(db,admin,row)).status,'APPLIED');
 const {records}=await snapshot(db);
 assert.equal(records.length,2);
 assert.equal(records.find(r=>r.start==='2026-12-20').status,'未开始');
});
