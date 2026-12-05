export async function request(path,data){
 const base=new URL(process.env.LEARNING_URL||'http://127.0.0.1:4173');
 if(base.username||base.password||base.search||base.hash||base.pathname!=='/'||!(base.protocol==='https:'||base.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(base.hostname)))throw Error('LEARNING_URL 需要 HTTPS 地址，或本机 HTTP 地址。');
 const token=process.env.LEARNING_TOKEN;
 if(!/^[0-9a-f]{64}$/.test(token||''))throw Error('请通过 LEARNING_TOKEN 提供访问令牌。');
 const res=await fetch(new URL('/api/v1/'+path,base),{redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+token,...(data===undefined?{}:{'Content-Type':'application/json'})},...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)})});
 const value=await res.json();if(!res.ok)throw Error(res.status+' '+(value.error||'请求失败'));return value;
}
