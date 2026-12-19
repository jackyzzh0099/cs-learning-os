// Shared by browser, server and management tools. All domain fields are declared here.
export const kinds={task:'学习任务',week:'周计划',route:'学习路线',chapter:'章节',concept:'知识点',project:'工程项目',milestone:'里程碑',test:'测试记录',goal:'阶段目标',ability:'能力',note:'笔记',resource:'资源',time:'学习时长'};
export const states=['未开始','进行中','已完成','暂停','待复习','已归档'];
export const taskStates=[...states.slice(0,-1),'跳过','顺延','已归档'];
export const plannedTask=t=>t.status!=='已归档'&&t.status!=='顺延';
export const counted=t=>plannedTask(t)&&t.status!=='跳过';
export const mastery=['未学习','正在学习','初步理解','能够解释','能够应用','熟练掌握','需要复习'];
const any=Object.keys(kinds);
export const fields={
 description:['说明 / Markdown','text'], status:['状态',states], priority:['优先级',['高','中','低']], track:['类别',['主线','支线','课内']], week:['所属周（周一）','monday'],start:['开始日期','date'],due:['截止日期','date'],expected:['预计分钟','number'],actual:['实际分钟','number'],order:['排序值','number'],next:['下一步行动','text'],url:['代码或资料链接','url'],stage:['阶段 / 版本','line'],stack:['技术栈','line'],features:['功能与成果','text'],issues:['难点 / 已知问题','text'],review:['总结 / 复盘','text'],evidence:['学习证据 / 测试结果','text'],level:['掌握程度',mastery],lastReview:['最近复习','date'],scope:['目标周期',['长期','学期','月度','周度']],date:['记录日期','date'],
 routes:['关联路线','refs',['route']],projects:['关联项目','refs',['project']],concepts:['关联知识点','refs',['concept']],chapters:['关联章节','refs',['chapter']],goals:['关联目标','refs',['goal']],abilities:['成长能力','refs',['ability']],requires:['前置记录','refs',any],links:['相关记录 / 学习证据','refs',any]};
const common=['description','status','order'];
export const layout=Object.fromEntries(Object.entries({
 task:'week priority track start due expected actual routes projects concepts chapters goals abilities requires links url evidence next review',
 week:'week goals routes next review links',route:'stage goals concepts requires links url next review',chapter:'stage routes concepts requires projects links issues evidence review url next',
 concept:'level lastReview routes projects requires links evidence issues',project:'stage stack features issues evidence next review routes goals concepts abilities links url',
 milestone:'due projects goals links next',test:'date projects chapters links evidence url',goal:'scope start due stage routes projects abilities links next review',
 ability:'stage goals links evidence next',note:'date routes chapters projects concepts goals links url',resource:'routes chapters projects concepts links url',time:'date actual routes projects chapters links'
}).map(([k,v])=>[k,[...common,...v.split(' ')]]));
export function day(d=new Date()){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)}
export function shift(d,offset){const date=new Date(d+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+offset);return date.toISOString().slice(0,10)}
export function monday(d=day()){return shift(d,-((new Date(d+'T12:00:00Z').getUTCDay()+6)%7))}
export function tally(items){
 const tasks=items.filter(r=>r.kind==='task'), times=items.filter(r=>r.kind==='time');
 return {tasks:tasks.filter(plannedTask).length,done:tasks.filter(r=>r.status==='已完成').length,minutes:[...tasks,...times].reduce((n,r)=>n+(r.actual||0),0),projects:items.filter(r=>r.kind==='project').length,chaptersDone:items.filter(r=>r.kind==='chapter'&&r.status==='已完成').length,assets:items.filter(r=>['note','resource','test'].includes(r.kind)).length};
}
