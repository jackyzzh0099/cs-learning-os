import {readFileSync} from 'node:fs';
import {request} from './http.mjs';
const [cmd,...args]=process.argv.slice(2);
try{
 const paths={summary:'summary',list:'records',history:'history',export:'export',schema:'schema',state:'state'};
 let result;
 if(cmd==='preview'||cmd==='commit'){
  if(args.length!==1)throw Error('请提供 JSON 文件路径。');
  const data=JSON.parse(readFileSync(args[0],'utf8').replace(/^\uFEFF/,''));
  result=await request(cmd,cmd==='commit'?{preview:data}:data);
 }else if(Object.hasOwn(paths,cmd)){
  const query=new URLSearchParams();
  for(const arg of args){const eq=arg.indexOf('=');if(eq<1)throw Error('筛选参数使用 name=value。');query.set(arg.slice(0,eq),arg.slice(eq+1))}
  result=await request(paths[cmd]+'?'+query);
 }else throw Error('用法 node tools/cli.mjs summary | list kind=task | export | preview plan.json | commit preview.json | history | schema');
 console.log(JSON.stringify(result,null,2));
}catch(e){console.error(e.message);process.exitCode=1}
