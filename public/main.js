import {updateCapacity} from './agenda.js';
import {weekHeader} from './agenda.js';
import {bindMap} from './treemap.js';
import {day,monday,shift,taskStates as states,kinds,layout,fields} from './model.js';
import {state as s,api,refresh,of,byId,pageInfo,groupKinds,salt,proof} from './client.js';
import {$,esc,icon,action,empty,options,art,defaults,id as uuid,rows,row,pill,dialog,close,notify,form as editForm,readForm,markdown} from './ui.js';
import {businessPage} from './pages.js';
import {bridgePage,settingsPage,managePage,adminAction,adminSubmit,saveOps,displayPreview} from './admin.js';
const drafts=new Map();
const draftKey=(id='quick-add')=>s.week+'/'+s.focusDay+'/'+id;
setInterval(()=>updateCapacity(app),15000);
const app=$('#app');let authenticated=false,setupKey=new URLSearchParams(location.hash.slice(1)).get('setup')||'';
if(setupKey)history.replaceState(null,'',location.pathname);
$('.skiplink').addEventListener('click',e=>{const main=$('#main');if(main){e.preventDefault();main.tabIndex=-1;main.focus()}});
const brand='<div class="brand"><span class="brandmark">'+icon('stack')+'</span><div class="brandname">栈间<small>CS Learning OS</small></div></div>';
const navIcon=k=>k==='bridge'?'manage':k==='classes'?'assets':k==='stats'?'abilities':k;
function lock(){
 drafts.clear();authenticated=false;s.records=[];s.history=[];s.security=null;s.bridge=null;s.selected.clear();s.edit=null;if($('#dialog').open)close();
 const setup=!s.initialized;
 app.innerHTML='<main class="loginwrap" id="main"><section class="loginart">'+brand+'<div><div class="eyebrow">STACK SPACE</div><h1>这一周，<br>从今天开始。</h1><p>安排每日任务，记录学习进度。</p></div>'+'</section><section class="logincard"><div class="eyebrow">PERSONAL WORKSPACE</div><h2>'+(setup?'建立你的工作台':'欢迎回来')+'</h2><p class="muted">'+(setup?'设置一个只有你知道的管理员密码，开始记录学习进度。':'输入管理员密码，继续上次的学习。')+'</p><form id="authform">'+(setup&&!setupKey?'<label class="field">初始化密钥<input name="key" type="password" required autocomplete="off"></label>':'')+'<label class="field">管理员密码<input type="password" name="pass" autocomplete="'+(setup?'new-password':'current-password')+'" '+(setup?'minlength="12" maxlength="300" placeholder="至少 12 个字符"':'')+' required></label>'+(setup?'<label class="field">再次输入密码<input type="password" name="repeat" required autocomplete="new-password"></label>':'')+'<p class="auth-error notice-error" role="alert"></p><button class="primary">'+(setup?'创建并进入':'进入工作台')+'</button></form><p class="muted">'+(setup?'本地双击启动脚本会自动填入初始化密钥。':'此浏览器最多保持登录 90 天，可在设置中随时撤销。')+'</p></section></main>';
}
async function boot(){const conf=await api('bootstrap');Object.assign(s,conf);
 if(conf.initialized){try{await refresh();authenticated=true;await navigate(location.hash.slice(1)||'home',false);return}catch(e){if(!/登录|令牌/.test(e.message))throw e}}
 lock();
}
function nav(){return [['学习空间',['home','outside','classes','plan','routes','projects']],['长期积累',['goals','abilities','assets','stats']],['管理',['manage','bridge','settings']]].map(([label,keys])=>'<div class="navgroup"><div class="navlabel">'+label+'</div>'+keys.map(k=>'<button class="navitem '+(s.section===k?'active':'')+'" '+(s.section===k?'aria-current="page"':'')+' data-a="nav" data-id="'+k+'">'+icon(navIcon(k))+'<span>'+pageInfo[k][0]+'</span></button>').join('')+'</div>').join('')}
async function show(){
 if(!authenticated)return;
 if(['settings','manage'].includes(s.section))s.security=await api('security');
 if(s.section==='bridge')s.bridge=await api('bridge');
 const offsets=new Map([...app.querySelectorAll('.entries')].map(e=>[e.dataset.scope,e.scrollTop]));
 const body=s.section==='bridge'?bridgePage():s.section==='manage'?managePage():s.section==='settings'?settingsPage():businessPage();
 app.innerHTML='<div class="shell studio"><aside class="sidebar" aria-label="侧栏">'+brand+'<nav>'+nav()+'</nav></aside><button class="scrim" data-a="menu" aria-label="关闭导航"></button><main class="main" id="main"><header class="topbar"><div class="lnav"><button class="mobilemenu iconbtn" data-a="menu" aria-label="展开导航">'+icon('menu')+'</button>'+(['home','outside','classes'].includes(s.section)?weekHeader():'<div class="breadcrumbs">我的工作台　/　'+pageInfo[s.section][0]+'</div>')+'</div><div class="toolbar">'+action('search',icon('search')+'<span class="sr">搜索</span> <span>搜索</span><kbd>Ctrl K</kbd>','','button')+action('new',icon('plus')+'<span class="sr">新建任务</span> 新建任务','task','primary')+'</div></header>'+body+'</main></div>';
 bindMap(app);
 updateCapacity(app);
 for(const f of app.querySelectorAll('.quick-add')){
  const list=f.nextElementSibling,key=draftKey(f.id);
  list.dataset.scope=key;
  list.scrollTop=offsets.get(key)||0;
  for(const [k,value] of Object.entries(drafts.get(key)||{}))f.elements[k].value=value;
 }
}
async function navigate(key,push=true){if(!Object.hasOwn(pageInfo,key))key='home';if(['home','outside','classes'].includes(key)&&/^\d{4}-/.test(s.focusDay)&&monday(s.focusDay)!==s.week)s.focusDay=s.week===monday()?day():'all';s.section=key;s.kind=groupKinds[key]?.[0]||'task';s.filters={};s.selected.clear();if(push)history.pushState(null,'','#'+key);await show();window.scrollTo(0,0)}
function detail(id){
 const r=byId(id);if(!r)throw Error('找不到这条记录，请刷新。');
 const back=s.records.filter(x=>layout[x.kind].some(k=>fields[k][1]==='refs'&&x[k]?.includes(id)));
 const displayed=layout[r.kind].filter(k=>!['description','status'].includes(k)&&r[k]!=null&&r[k]!==''&&(!Array.isArray(r[k])||r[k].length));
 const values=displayed.map(k=>{const [label,type]=fields[k],v=r[k];
 return '<dt>'+esc(label)+'</dt><dd>'+(type==='refs'?v.map(ref=>action('view',esc(byId(ref)?.title||ref),ref,'ghost')).join(' '):type==='url'?'<a href="'+esc(v)+'" target="_blank" rel="noreferrer">打开资料链接</a>':type==='text'?markdown(v):esc(v))+'</dd>';
 }).join('');
 dialog(r.title,'<p>'+pill(kinds[r.kind])+pill(r.status)+'</p><div class="bodycopy">'+markdown(r.description||'')+'</div><dl class="metadata">'+values+'</dl>'+
 (back.length?'<details><summary>引用本条目的记录（'+back.length+'）</summary>'+rows(back)+'</details>':'')+
 '<p class="muted">'+esc('记录 ID '+r.id+' · 版本 '+r.version+' · 最近修改 '+new Date(r.updated).toLocaleDateString('zh-CN'))+'</p><div class="actions entry-actions">'+action('edit','编辑',id,'primary')+(r.kind==='task'&&r.status!=='已完成'?action('done','标为完成',id):'')+action('copy','复制',id,'ghost')+action('archive','归档',id,'ghost')+action('delete','删除',id,'danger')+'</div>');
}
function newRecord(kind,course=s.section==='classes'){
 const r=defaults(kind,['home','outside','classes','plan'].includes(s.section)?s.week:monday());
 if(course&&kind==='task')r.track='课内';
 if(kind==='task'&&['home','outside','classes'].includes(s.section)&&/^\d{4}-/.test(s.focusDay))r.start=s.focusDay;
 return r
}
function edit(r){s.edit={record:r,revision:s.revision};dialog((byId(r.id)?'编辑':'新建')+kinds[r.kind],editForm(r,s.records))}
function search(){dialog('搜索整个工作台','<label class="field">章节、任务、项目或笔记<input id="searchbox" type="search" autocomplete="off" placeholder="例如：章节标题、项目名称、待复习"></label><div class="searchresults" id="found"></div>');$('#searchbox').focus();$('#found').innerHTML=empty('输入关键词即可查找。')}
function policyError(e){
 const dest=document.querySelector('#dialog[open]')||$('#authform');
 if(dest){let err=dest.querySelector('.notice-error');if(!err){err=document.createElement('p');err.className='notice-error';err.setAttribute('role','alert');dest.prepend(err)}err.textContent=e.message;err.scrollIntoView({block:'nearest'})}
 else notify(e.message);
}
async function onAction(a,id,el){
 if(a==='close'){close();return}
 if(a==='nav'){if($('#dialog').open)close();await navigate(id);return}
 if(a==='menu'){const open=$('.shell').classList.toggle('menu-open');$('.mobilemenu')?.setAttribute('aria-expanded',String(open));return}
 if(a==='search'){search();return}
 if(a==='view'){detail(id);return}
 if(a==='jump-today'){
  s.week=monday();s.focusDay=day();s.selected.clear();
  if(s.section==='classes'&&id==='os')await navigate('home');else await show();
  const dest=document.querySelector(id==='course'?'.workspace.course':'.workspace.os');
  dest.tabIndex=-1;dest.focus({preventScroll:true});
  dest.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});return
 }
 if(a==='pick-day'){s.focusDay=id;await show();return}
 if(a==='move-week'||a==='now'){
  s.week=a==='now'?monday():shift(s.week,Number(id));
  if(a==='now')s.focusDay=day();
  else if(/^\d{4}-/.test(s.focusDay))s.focusDay=shift(s.focusDay,Number(id));
  s.selected.clear();await show();return
 }
 if(a==='log-task'){
  const r=byId(id);
  s.edit={record:r,revision:s.revision};
  dialog(r.title,'<form id="tasklog"><div class="formgrid">'+
   '<label class="field">状态<select name="status">'+options(states.filter(x=>x!=='已归档'),r.status)+'</select></label>'+
   '<label class="field">优先级<select name="priority">'+options([['','未指定'],'高','中','低'],r.priority||'')+'</select></label>'+
   '<label class="field">预计总分钟<input type="number" min="0" max="10000000" name="expected" value="'+(r.expected??'')+'"></label>'+
   '<label class="field">本次增加分钟（已记 '+(r.actual||0)+'）<input autofocus type="number" name="extra" min="0" max="10000000" placeholder="0"></label>'+
   '<label class="field wide">追加备注<textarea name="note" rows="2" placeholder="这次做到哪里了？"></textarea></label></div>'+
   '<div class="actions"><button type="submit" class="primary">保存</button><button type="submit" name="finish" value="yes">保存并完成</button>'+
   action('view','详情',id,'ghost')+'</div></form>');
  return
 }
 if(a==='begin'){await saveOps([{action:'update',id,record:{status:'进行中'}}],show);return}
 if(a==='toggle-task'){
  const status=byId(id).status==='已完成'?'进行中':'已完成';
  await saveOps([{action:'update',id,record:{status}}],show);return
 }
 if(a==='new'){edit(newRecord(id));return}
 if(a==='edit'){edit(byId(id));return}
 if(a==='copy'){const {version,created,updated,completed,...r}=byId(id);edit({...r,id:uuid(),title:r.title+'（副本）'});return}
 if(a==='done'||a==='archive'){await saveOps([{action:'update',id,record:{status:a==='done'?'已完成':'已归档'}}],show);return}
 if(a==='delete'){await displayPreview({revision:s.revision,ops:[{action:'delete',id}]});return}
 if(a==='kind'){s.kind=id;s.filters={};s.selected.clear();await show();return}
 if(a==='viewmode'){s.view=id;await show();return}
 if(['week-prev','week-next','this-week'].includes(a)){s.week=a==='this-week'?monday():shift(s.week,a==='week-prev'?-7:7);s.selected.clear();await show();return}
 if(a==='filters-clear'){s.filters={};await show();return}
 if(a==='carry'){const arr=of('task').filter(t=>t.week<s.week&&!['已归档','已完成','跳过','顺延'].includes(t.status));dialog('往周未完成任务',arr.length?arr.map(r=>row(r,action('carry-one','移到当前周',r.id,'ghost'))).join(''):empty('没有遗留任务。'));return}
 if(a==='carry-one'){await displayPreview({revision:s.revision,ops:[{id,action:'update',record:{week:s.week}}]});return}
 if(a==='bulk'){
  if(!s.selected.size)throw Error('请先勾选要调整的任务。');
  dialog('调整 '+s.selected.size+' 项任务','<form id="bulkform"><label class="field">迁移到哪一周<input name="week" type="date"></label><label class="field">新状态<select name="status"><option value="">保留原值</option>'+options(states,'')+'</select></label><label class="field">新优先级<select name="priority"><option value="">保留原值</option>'+options(['高','中','低'],'')+'</select></label><button class="primary">查看修改预览</button></form>');return
 }
 await adminAction(a,id,show);
}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-a]');if(!el||el.disabled)return;const a=el.dataset.a;
 e.preventDefault();el.disabled=true;try{await onAction(a,el.dataset.id||'',el)}catch(e){policyError(e)}finally{el.disabled=false}
});
document.addEventListener('submit',async e=>{
 const f=e.target;e.preventDefault();const button=e.submitter;if(button)button.disabled=true;
 try{
 if(f.id==='authform'){
  const data=new FormData(f),p=data.get('pass'),setup=!s.initialized;
  if(setup&&p!==data.get('repeat'))throw Error('两次输入的密码不同。');
  const ns=setup?salt():s.salt,v=await proof(p,ns);
  if(setup){await api('setup',{setupKey:setupKey||data.get('key'),salt:ns,proof:v});s.initialized=true;s.salt=ns;setupKey=''}
  await api('login',{proof:v});await refresh();authenticated=true;await navigate('home');return;
 }
 if(f.id==='tasklog'){
  const {record:r,revision}=s.edit, data=new FormData(f);
  const record={status:button?.name==='finish'?'已完成':data.get('status')};
  if(data.get('expected')!==String(r.expected??''))record.expected=data.get('expected')===''?null:Number(data.get('expected'));
  if(data.get('priority')!==(r.priority||''))record.priority=data.get('priority')||null;
  if(Number(data.get('extra')))record.actual=(r.actual||0)+Number(data.get('extra'));
  const note=data.get('note').trim();
  if(note)record.description=[r.description,day()+' '+note].filter(Boolean).join('\n\n');
  await saveOps([{action:'update',id:r.id,record}],show,revision);return
 }
 if(f.matches('.quick-add')){
  const title=f.elements.title.value.trim();
  if(!title)throw Error('请输入任务名称。');
  const key=draftKey(f.id),draft=drafts.get(key),expected=Number(f.elements.expected.value);
  await saveOps([{action:'create',record:{...newRecord('task',f.id==='class-add'),title,...(expected?{expected}:{})}}],()=>{if(drafts.get(key)===draft)drafts.delete(key);return show()});
  $('#'+f.id+' input')?.focus({preventScroll:true});return
 }
 if(f.id==='record-form'){const {record:r,revision}=s.edit;const value=readForm(r,f);await saveOps([byId(r.id)?{action:'update',id:r.id,record:value}:{action:'create',record:{id:r.id,kind:r.kind,...value}}],show,revision);return}
 if(f.id==='bulkform'){const data=new FormData(f),patch=Object.fromEntries([...data].filter(([,v])=>v));if(patch.week)patch.week=monday(patch.week);await displayPreview({revision:s.revision,ops:[...s.selected].map(id=>({action:'update',id,record:patch}))});return}
 await adminSubmit(f,show);
 }catch(err){policyError(err)}finally{if(button)button.disabled=false}
});
document.addEventListener('change',async e=>{try{const t=e.target;
 if(t.matches('[data-slot]')&&t.value){
  const id=t.dataset.slot;
  t.disabled=true;
  try {await saveOps([{action:'update',id,record:{start:t.value}}],show)}
  catch(err){t.value='';throw err}
  finally{t.disabled=false}
  return
 }
 if(t.matches('[data-status]')){
  const id=t.dataset.status, previous=byId(id).status;
  t.disabled=true;
  try {await saveOps([{action:'update',id,record:{status:t.value}}],show)}
  catch(err){t.value=previous;throw err}
  finally{t.disabled=false}
  return
 }
 if(t.matches('[data-filter]')){s.filters[t.dataset.filter]=t.value;await show();$('details:has([data-filter])')?.setAttribute('open','')}
 if(t.matches('[data-select]')){t.checked?s.selected.add(t.dataset.select):s.selected.delete(t.dataset.select);for(const b of document.querySelectorAll('[data-a="bulk"]'))b.textContent='批量调整（'+s.selected.size+'）'}
 if(t.matches('[data-weekpicker]')&&t.value){s.week=monday(t.value);s.selected.clear();await show()}
 if(t.id==='theme'){document.documentElement.dataset.theme=t.value;localStorage.setItem('learning-theme',t.value)}
 if(t.id==='jsonfile'&&t.files[0]){if(t.files[0].size>2000000)throw Error('文件超过 2 MB。');$('#importform textarea').value=await t.files[0].text()}
 }catch(err){policyError(err)}});
document.addEventListener('input',e=>{if(e.target.matches('.quick-add input'))drafts.set(draftKey(e.target.form.id),Object.fromEntries(new FormData(e.target.form)));if(e.target.id==='searchbox'){const q=e.target.value.trim().toLowerCase();$('#found').innerHTML=q?rows(s.records.filter(r=>JSON.stringify(r).toLowerCase().includes(q)).slice(0,100),'没有找到匹配记录。'):empty('输入关键词即可查找。')}});
document.addEventListener('keydown',e=>{if(authenticated&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search()}if(e.key==='Escape')$('.shell')?.classList.remove('menu-open')});
window.addEventListener('popstate',()=>{if(authenticated)navigate(location.hash.slice(1),false).catch(policyError)});
window.addEventListener('session-ended',lock);
document.addEventListener('visibilitychange',async()=>{if(authenticated&&!document.hidden&&!$('#dialog').open){try{await refresh();await show()}catch(err){policyError(err)}}});
boot().catch(e=>{app.innerHTML='<main id="main" class="logincard"><h1>暂时无法打开工作台</h1><p>'+esc(e.message)+'</p><a href="/">重新加载</a></main>'});

// The scroll event does not bubble. Track each scroll container independently.
const scrollTimers=new WeakMap();
document.addEventListener('scroll',event=>{
 const node=event.target===document?document.documentElement:event.target;
 if(!(node instanceof Element))return;
 node.classList.add('is-scrolling');
 clearTimeout(scrollTimers.get(node));
 scrollTimers.set(node,setTimeout(()=>node.classList.remove('is-scrolling'),650));
},{capture:true,passive:true});
