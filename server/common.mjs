export function fail(status,message){throw Object.assign(new Error(message),{status})}
export const hex=buf=>Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('');
export const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
export const digest=async str=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(str)));
export function equal(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0}
export const query=(db,sql,...args)=>args.length?db.prepare(sql).bind(...args):db.prepare(sql);
export async function all(db,sql,...args){return (await query(db,sql,...args).all()).results}
export async function one(db,sql,...args){return query(db,sql,...args).first()}
export function json(value,status=200,headers={}){return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8',...headers}})}
export async function body(req){
 if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))fail(415,'请以 application/json 发送。');
 const reader=req.body?.getReader();if(!reader)fail(400,'请求缺少 JSON。');
 const decoder=new TextDecoder();let str='',n=0;
 while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>2_000_000){await reader.cancel();fail(413,'请求超过 2 MB，请缩小范围。')}str+=decoder.decode(value,{stream:true})}
 try{const obj=JSON.parse(str+decoder.decode());if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error();return obj}catch{fail(400,'JSON 必须是对象，请检查括号与引号。')}
}
export async function sign(secret,obj){const enc=new TextEncoder();const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',key,enc.encode(JSON.stringify(obj))))}
