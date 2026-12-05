import {all,one,query,random,digest,equal,fail,json} from './common.mjs';
const DAY=86400000;
const proofOK=p=>typeof p==='string'&&/^[0-9a-f]{64}$/.test(p);
export async function identify(req,db){
 const token=req.headers.get('Authorization');
 const raw=token?token.replace(/^Bearer /,''):req.headers.get('Cookie')?.match(/(?:^|; *)learning_session=([a-f0-9]{64})(?:;|$)/)?.[1];
 if(!proofOK(raw)||token&&!token.startsWith('Bearer '))fail(401,'请重新登录，或检查访问令牌。');
 const who=await one(db,'SELECT id,kind,label,scope,last_seen,expires FROM credentials WHERE digest=? AND kind=? AND expires>?',await digest(raw),token?'token':'session',Date.now());
 if(!who)fail(401,'登录或令牌已失效。');
 if(Date.now()-who.last_seen>3600000)await query(db,'UPDATE credentials SET last_seen=? WHERE id=?',Date.now(),who.id).run();
 return who;
}
async function limit(req,db){
 const bucket='auth-'+(req.headers.get('CF-Connecting-IP')||'local'), now=Date.now();
 const row=await one(db,'INSERT INTO limits VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN until_ms<=? THEN 1 ELSE min(hits+1,32) END,until_ms=CASE WHEN until_ms<=? THEN excluded.until_ms ELSE until_ms END RETURNING hits',bucket,now+10*60000,now,now);
 if(row.hits>12)fail(429,'尝试过于频繁，请在 10 分钟后再试。');return bucket;
}
export async function recheck(req,db,admin,proof){
 const bucket=await limit(req,db);
 if(!proofOK(proof)||!equal(await digest(proof),admin.verifier))fail(403,'密码验证失败。');
 await query(db,'DELETE FROM limits WHERE bucket=?',bucket).run();
}
export async function setup(req,env,admin,b){
 if(admin)fail(409,'管理员已经初始化，请登录。');
 await limit(req,env.DB);
 if(!env.SETUP_KEY||!equal(b.setupKey,env.SETUP_KEY))fail(403,'初始化密钥无效。');
 if(!proofOK(b.proof)||!proofOK(b.salt))fail(400,'无效的密码派生参数。');
 await query(env.DB,'INSERT INTO admin VALUES(1,?,?,?)',b.salt,await digest(b.proof),random()).run();
 return json({initialized:true},201);
}
function cookie(req,value,max){return 'learning_session='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+max+(new URL(req.url).protocol==='https:'?'; Secure':'')}
export async function login(req,db,admin,b){
 if(!admin)fail(409,'请先初始化管理员。');await recheck(req,db,admin,b.proof);
 const raw=random(),now=Date.now(),ua=(req.headers.get('User-Agent')||'未知浏览器').slice(0,180);
 await db.batch([query(db,'DELETE FROM credentials WHERE expires<=?',now),query(db,'DELETE FROM limits WHERE until_ms<=?',now),query(db,"INSERT INTO credentials VALUES(?,?,'session','admin',?,?,?,?)",crypto.randomUUID(),await digest(raw),ua,now,now,now+90*DAY)]);
 return json({ok:true},200,{'Set-Cookie':cookie(req,raw,90*86400)});
}
export async function security(req,db,admin,who,path,b){
 if(who.kind!=='session')fail(403,'此操作需要管理员网页登录。');
 if(path==='security'&&req.method==='GET')return json({current:who.id,credentials:await all(db,'SELECT id,kind,scope,label,created,last_seen,expires FROM credentials WHERE expires>? ORDER BY last_seen DESC',Date.now())});
 if(req.method!=='POST')fail(405,'请使用 POST。');
 if(path==='logout'){await query(db,'DELETE FROM credentials WHERE id=?',who.id).run();return json({ok:true},200,{'Set-Cookie':cookie(req,'',0)})}
 await recheck(req,db,admin,b.proof);
 if(path==='security/password'){
  if(!proofOK(b.newProof)||!proofOK(b.newSalt))fail(400,'新密码格式无效。');
  await db.batch([query(db,'UPDATE admin SET verifier=?,salt=?,signing=? WHERE id=1',await digest(b.newProof),b.newSalt,random()),query(db,"DELETE FROM credentials WHERE kind='session' AND id<>?",who.id)]);
 }else if(path==='security/revoke'){
  if(b.id==='others')await query(db,"DELETE FROM credentials WHERE kind='session' AND id<>?",who.id).run();
  else await query(db,'DELETE FROM credentials WHERE id=?',String(b.id)).run();
 }else if(path==='security/token'){
  if(!['read','write'].includes(b.scope)||!Number.isInteger(b.days)||b.days<1||b.days>365||typeof b.label!=='string'||!b.label.trim()||b.label.length>64)fail(422,'请提供名称、权限和 1–365 天有效期。');
  const raw=random(),id=crypto.randomUUID(),now=Date.now();
  const commands=[query(db,"INSERT INTO credentials VALUES(?,?,'token',?,?,?,?,?)",id,await digest(raw),b.scope,b.label.trim(),now,now,now+b.days*DAY)];
  if(b.rotate){const old=await one(db,"SELECT id FROM credentials WHERE id=? AND kind='token'",String(b.rotate));if(!old)fail(404,'旧令牌不存在。');commands.push(query(db,'DELETE FROM credentials WHERE id=?',old.id))}
  await db.batch(commands);return json({id,token:raw},201);
 }else fail(404,'未知的安全操作。');
 return json({ok:true});
}
