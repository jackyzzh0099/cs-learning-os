import {bridge} from './bridge.mjs';
import {body,fail,json,one,all} from './common.mjs';
import {identify,setup,login,recheck,security} from './auth.mjs';
import {snapshot,preview,commit} from './data.mjs';
import {tally,kinds,layout,fields} from '../public/model.js';
function select(rows,p){
 const q=p.get('q')?.toLowerCase(), from=p.get('from'),to=p.get('to');
 const filtered=rows.filter(r=>{
  for(const key of ['id','kind','status','week','priority','track'])if(p.has(key)&&r[key]!==p.get(key))return false;
  for(const key of ['routes','projects','goals','concepts','chapters'])if(p.has(key)&&!r[key]?.includes(p.get(key)))return false;
  const date=r.date||r.start||r.due||r.week||r.updated.slice(0,10);
  return (!from||date>=from)&&(!to||date<=to)&&(!q||JSON.stringify(r).toLowerCase().includes(q));
 });
 return filtered.sort((a,b)=>p.get('sort')==='title'?a.title.localeCompare(b.title,'zh-CN'):p.get('sort')==='updated'?b.updated.localeCompare(a.updated):(a.order??9999)-(b.order??9999)||a.id.localeCompare(b.id));
}
async function route(req,env,asset){
 const url=new URL(req.url),prefix='/api/v1/',path=url.pathname.slice(prefix.length);
 if(!url.pathname.startsWith(prefix)){
  if(!['GET','HEAD'].includes(req.method))fail(405,'方法不支持。');return asset(url.pathname);
 }
 if(!['GET','POST'].includes(req.method))fail(405,'方法不支持。');
 if(req.method==='POST'&&!req.headers.has('Authorization')&&req.headers.get('Origin')!==url.origin)fail(403,'请从本站页面执行此操作。');
 const db=env.DB,admin=await one(db,'SELECT * FROM admin WHERE id=1');
 if(path==='bootstrap'&&req.method==='GET')return json({initialized:!!admin,salt:admin?.salt||null});
 if(path==='setup'&&req.method==='POST')return setup(req,env,admin,await body(req));
 if(path==='login'&&req.method==='POST')return login(req,db,admin,await body(req));
 const who=await identify(req,db);
 if(path==='bridge')return bridge(req,env,who);
 if(path==='logout'||path==='security'||path.startsWith('security/'))return security(req,db,admin,who,path,req.method==='POST'?await body(req):{});
 if(req.method==='GET'){
  if(path==='history'){return json({entries:(await all(db,'SELECT revision,actor,source,stamp,diff FROM journal ORDER BY revision DESC LIMIT 100')).map(({diff,...r})=>({...r,changes:JSON.parse(diff).map(({before,after})=>({id:(after||before).id,title:(after||before).title,action:before?after?'修改':'删除':'新增'}))}))})}
  if(path==='schema')return json({version:1,kinds,fields,layout});
  if(!['state','summary','records','export'].includes(path))fail(404,'接口不存在。');
  const s=await snapshot(db);if(path==='state')return json(s);
  const p=url.searchParams,rows=select(s.records,p);
  if(path==='summary')return json({revision:s.revision,...tally(rows)});
  if(path==='export'){
   const partial=['id','q','from','to','kind','status','week','priority','track','routes','projects','goals','concepts','chapters'].some(k=>p.has(k));
   return json({...s,partial,exported:new Date().toISOString(),records:rows});
  }
  const page=Number(p.get('page')||1),limit=Number(p.get('limit')||50);
  if(!Number.isInteger(page)||page<1||!Number.isInteger(limit)||limit<1||limit>200)fail(422,'页码从 1 开始，每页 1–200 条。');
  return json({revision:s.revision,total:rows.length,page,limit,records:rows.slice((page-1)*limit,page*limit)});
 }
 if(who.scope==='read')fail(403,'这是只读令牌。');
 const b=await body(req);
 if(path==='preview')return json(await preview(db,admin,who,await snapshot(db),b));
 if(path==='commit')return json(await commit(db,admin,who,b,()=>recheck(req,db,admin,b.proof)));
 fail(404,'接口不存在。');
}
export async function handle(req,env,asset){
 let res;try{res=await route(req,env,asset)}catch(e){res=json({error:e.status?e.message:'服务暂时不可用，请检查数据库迁移和绑定。',code:e.status||500},e.status||500)}
 const h=new Headers(res.headers);
 h.set('Cache-Control','no-store');h.set('X-Content-Type-Options','nosniff');h.set('Referrer-Policy','no-referrer');h.set('X-Frame-Options','DENY');
 h.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
 h.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
 if(new URL(req.url).protocol==='https:')h.set('Strict-Transport-Security','max-age=31536000');
 return new Response(req.method==='HEAD'?null:res.body,{headers:h,status:res.status});
}
