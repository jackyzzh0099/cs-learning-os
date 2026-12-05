import {state as s,api,proof,salt,refresh,of,byId} from './client.js';
import {day,kinds,fields} from './model.js';
import {$,esc,action,title,section,empty,dialog,notify,download,close,options} from './ui.js';
import {historyHTML} from './pages.js';
let pending;
const time=n=>new Date(n).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
const password='<label class="field">管理员密码<input type="password" name="password" required autocomplete="current-password"></label>';
const fileField='<label class="field">读取 JSON 文件<input id="jsonfile" type="file" accept=".json,application/json"></label>';
function passForm(label,extra=''){return '<form id="secureform">'+extra+password+'<div class="actions"><button class="primary">'+esc(label)+'</button></div></form>'}
function safejson(text){try{return JSON.parse(text.replace(/^\uFEFF/,''))}catch{throw Error('JSON 格式错误。请粘贴完整对象，去掉 Markdown 围栏。')}}
function tokenRows(){return (s.security?.credentials||[]).filter(x=>x.kind==='token').map(t=>'<div class="historyline"><strong>'+esc(t.label)+'</strong><p class="muted">'+esc([t.scope==='read'?'只读':'读写','创建 '+time(t.created),'最近活动 '+time(t.last_seen),'到期 '+time(t.expires)].join(' · '))+'</p><div class="actions">'+action('rotate','轮换',t.id,'ghost')+action('revoke','撤销',t.id,'danger')+'</div></div>').join('')||empty('还没有为 AI 签发令牌。')}
function exportFilters(){
 const choose=(name,label,items)=>'<label class="field">'+label+'<select name="'+name+'"><option value="">全部</option>'+items.map(([v,t])=>'<option value="'+esc(v)+'">'+esc(t)+'</option>').join('')+'</select></label>';
 return '<form id="exportform"><div class="formgrid">'+choose('kind','类型',Object.entries(kinds))+choose('routes','学习路线',of('route').map(r=>[r.id,r.title]))+choose('projects','项目',of('project').map(r=>[r.id,r.title]))+
 '<label class="field">起始日期<input name="from" type="date"></label><label class="field">截止日期<input name="to" type="date"></label>'+choose('format','格式',[['json','JSON'],['md','Markdown'],['csv','CSV']])+'</div><button class="button">导出学习数据</button></form>';
}
export function managePage(){return title('Agent access','AI 管理','导出学习上下文，让 AI 提出调整方案，再核对每一项修改。')+'<div class="grid2">'+section('学习数据导出',exportFilters())+section('导入修改方案','<p>将包含 revision 和 ops 的 JSON 放入预览窗口。确认后，页面和数据库会一起更新。</p>'+action('import-plan','导入 JSON 方案','','primary'))+
 section('访问令牌',tokenRows(),action('token','创建令牌','','button'))+section('业务备份与恢复','<p>完整业务备份包含所有学习记录和关联。恢复前请先下载当前备份。</p><div class="actions">'+action('backup','下载完整备份')+action('restore','预览恢复','','ghost')+'</div>')+'</div>'+section('操作历史',historyHTML(s.history),action('audit-export','导出历史','','ghost'))}
function device(ua){return (/Edg\//.test(ua)?'Edge':/Firefox\//.test(ua)?'Firefox':/Chrome\//.test(ua)?'Chrome':/Safari\//.test(ua)?'Safari':'浏览器')+' · '+(/Android/.test(ua)?'Android 手机或平板':/iPhone/.test(ua)?'iPhone':/iPad/.test(ua)?'iPad':/Windows/.test(ua)?'Windows 电脑':/Mac/.test(ua)?'Mac':/Linux/.test(ua)?'Linux':'系统未知')}
export function settingsPage(){return title('Preferences','系统设置')+'<div class="grid2">'+section('界面外观','<label class="field">主题<select id="theme">'+[['system','跟随系统'],['light','浅色'],['dark','深色']].map(([v,t])=>'<option value="'+v+'"'+(v===document.documentElement.dataset.theme?' selected':'')+'>'+t+'</option>').join('')+'</select></label>')+
 section('管理员','<div class="actions">'+action('password','修改密码')+action('logout','退出当前浏览器','','ghost')+'</div>')+'</div>'+section('已登录的浏览器',(s.security?.credentials||[]).filter(r=>r.kind==='session').map(r=>'<div class="historyline"><strong>'+esc(device(r.label))+'</strong> '+(r.id===s.security.current?'（当前会话）':'')+'<p class="muted">'+esc('首次登录 '+time(r.created)+' · 最近活动 '+time(r.last_seen)+' · 有效至 '+time(r.expires))+'</p>'+ (r.id!==s.security.current?action('revoke','撤销此会话',r.id,'ghost'):'')+'</div>').join(''),action('revoke','撤销其他会话','others','ghost'))}
export async function saveOps(ops,show,revision=s.revision){const p=await api('preview',{revision,ops});await api('commit',{preview:p});await afterSave(show)}
async function afterSave(show){close();s.selected.clear();await refresh();await show();notify('修改已保存')}
const labels={id:'标识',kind:'类型',title:'名称',version:'版本',created:'创建时间',updated:'修改时间',completed:'完成时间'};
function scalar(v){if(Array.isArray(v))return v.map(x=>byId(x)?.title||x).join('、');return String(v??'（空）')}
export async function displayPreview(b){
 const p=await api('preview',b);pending=p;
 const diff=p.data.diff.map(({before,after})=>{const r=after||before;
 const keys=[...new Set([...Object.keys(before||{}),...Object.keys(after||{})])].filter(k=>!['id','kind','version','created','updated','completed'].includes(k)&&JSON.stringify(before?.[k])!==JSON.stringify(after?.[k]));
 return '<details class="historyline" open><summary>'+esc((before?after?'修改':'删除':'新增')+' · '+r.title)+'</summary><dl class="metadata">'+keys.map(k=>'<dt>'+esc(fields[k]?.[0]||labels[k]||k)+'</dt><dd><del>'+esc(scalar(before?.[k]))+'</del><br><strong>'+esc(scalar(after?.[k]))+'</strong></dd>').join('')+'</dl></details>';
 }).join('');
 const dangerous=p.data.mode==='restore'||p.counts.delete>0;
 dialog('确认修改预览','<p>新增 '+p.counts.create+' 项 · 修改 '+p.counts.update+' 项（含迁移 '+p.counts.move+' 项）· 删除 '+p.counts.delete+' 项</p><div class="changes">'+diff+'</div><form id="commitform">'+(dangerous?password:'')+'<div class="actions">'+action('close','取消','','ghost')+'<button class="primary">确认写入数据库</button></div></form>');
}
export async function adminAction(a,id,show){
 if(a==='backup'){download('learning-'+day()+'-backup.json',JSON.stringify(await api('export'),null,2));return}
 if(a==='audit-export'){download('learning-history.json',JSON.stringify(await api('history'),null,2));return}
 if(a==='undo'){await displayPreview({mode:'undo',revision:s.revision,target:Number(id)});return}
 if(a==='restore'||a==='import-plan'){
  if(a==='restore')download('before-restore-'+day()+'-backup.json',JSON.stringify(await api('export'),null,2));
  dialog(a==='restore'?'恢复业务备份':'导入 AI 修改方案','<form id="importform" data-mode="'+a+'">'+fileField+'<label class="field">JSON 内容<textarea class="jsoninput" name="data" required></textarea></label><button class="primary">检查并预览</button></form>');return
 }
 if(a==='logout'){await api('logout',{});location.reload();return}
 if(['password','token','rotate','revoke'].includes(a)){
  const old=s.security?.credentials.find(r=>r.id===id);
  const fields=a==='password'?'<label class="field">新密码（至少 12 个字符）<input name="newpassword" type="password" minlength="12" maxlength="300" autocomplete="new-password" required></label>':a==='token'||a==='rotate'?'<label class="field">令牌名称<input name="label" maxlength="64" required value="'+esc(old?.label||'')+'"></label><label class="field">权限<select name="scope"><option value="read">只读</option><option value="write"'+(old?.scope==='write'?' selected':'')+'>业务读写</option></select></label><label class="field">有效天数<input name="days" type="number" min="1" max="365" value="30" required></label>':'';
  const name={token:'创建访问令牌',rotate:'轮换令牌并使旧令牌失效',password:'修改密码并退出其他浏览器',revoke:'撤销访问权限'}[a];
  dialog(name,passForm(name,fields));$('#secureform').dataset.op=a;$('#secureform').dataset.id=id;return;
 }
}
export async function adminSubmit(form,show){
 const f=new FormData(form);
 if(form.id==='exportform'){
  const format=f.get('format'),params=new URLSearchParams([...f].filter(([k,v])=>k!=='format'&&v));
  const out=await api('export?'+params),name='learning-'+day()+'.'+format;
  if(format==='json')download(name,JSON.stringify(out,null,2));else if(format==='md')download(name,out.records.map(r=>'## '+r.title+'\n\n'+kinds[r.kind]+' · '+r.status+'\n\n'+(r.description||r.evidence||'')).join('\n\n'),'text/markdown');
  else {const csv=v=>{let t=String(v??'');if(/^[=+@\-\t\r]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"'};download(name,'\uFEFF'+[['ID','类型','名称','状态','说明'],...out.records.map(r=>[r.id,kinds[r.kind],r.title,r.status,r.description])].map(a=>a.map(csv).join(',')).join('\r\n'),'text/csv')}return
 }
 if(form.id==='importform'){const value=safejson(f.get('data'));await displayPreview(form.dataset.mode==='restore'?{mode:'restore',revision:s.revision,backup:value}:{...value,mode:'import'});return}
 if(form.id==='commitform'){await api('commit',{preview:pending,...(f.has('password')?{proof:await proof(f.get('password'),s.salt)}:{})});pending=null;await afterSave(show);return}
 if(form.id==='secureform'){
  const a=form.dataset.op,id=form.dataset.id,p=await proof(f.get('password'),s.salt);
  if(a==='password'){const ns=salt();await api('security/password',{proof:p,newSalt:ns,newProof:await proof(f.get('newpassword'),ns)});s.salt=ns}
  if(a==='revoke')await api('security/revoke',{id,proof:p});
  if(a==='token'||a==='rotate'){
   const t=await api('security/token',{proof:p,label:f.get('label'),days:Number(f.get('days')),scope:f.get('scope'),...(a==='rotate'?{rotate:id}:{})});
   await show();dialog('保存一次性令牌','<p>将此值存入密码管理器。关闭后只显示令牌名称。</p><code class="secretvalue">'+esc(t.token)+'</code>');return;
  }
  close();await show();notify('设置已保存');
 }
}
