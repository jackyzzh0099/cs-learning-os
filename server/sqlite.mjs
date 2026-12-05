import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';
const migrations=new URL('../migrations/',import.meta.url);
export function connect(file){
 const conn=new DatabaseSync(file);conn.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS schema_migrations(name TEXT PRIMARY KEY)');
 for(const name of readdirSync(migrations).filter(x=>x.endsWith('.sql')).sort()){
  if(conn.prepare('SELECT 1 FROM schema_migrations WHERE name=?').get(name))continue;
  conn.exec('BEGIN IMMEDIATE');try{conn.exec(readFileSync(new URL(name,migrations),'utf8'));conn.prepare('INSERT INTO schema_migrations VALUES(?)').run(name);conn.exec('COMMIT')}catch(e){conn.exec('ROLLBACK');throw e}
 }
 function statement(sql,params=[]){
  const q=conn.prepare(sql);
  return {bind:(...args)=>statement(sql,args),first:()=>q.get(...params)||null,all:()=>({results:q.all(...params)}),run:()=>q.run(...params)};
 }
 return {prepare:statement,batch(list){conn.exec('BEGIN IMMEDIATE');try{const result=list.map(s=>s.all());conn.exec('COMMIT');return result}catch(e){conn.exec('ROLLBACK');throw e}},close:()=>conn.close()};
}
