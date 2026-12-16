import { taskStates, kinds, fields, layout, monday, day } from './model.js';

const $ = (selector, root = document) => root.querySelector(selector);
const id = () => crypto.randomUUID();

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

const paths = {
  outside:'<path d="M3 5h18v13H3zM8 21h8M12 18v3M7 9l3 2-3 2m5 0h4"/>',
  home: '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  plan: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M7 3v4m10-4v4M3 10h18m-14 5 2 2 4-4"/>',
  routes: '<circle cx="6" cy="5" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.5 5H15a3.5 3.5 0 1 1 0 7H9a3.5 3.5 0 0 0 0 7h6.5"/>',
  projects: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2.4 2.5h7.9A1.7 1.7 0 0 1 21 9.2v9.1a1.7 1.7 0 0 1-1.7 1.7H4.7A1.7 1.7 0 0 1 3 18.3z"/><path d="m10 12-2 2 2 2m4-4 2 2-2 2"/>',
  goals: '<path d="M5 21V4c6-4 8 4 15 0v10c-7 4-9-4-15 0"/>',
  abilities:'<path d="M4 20h16M7 16v-3m5 3V9m5 7V5"/>',
  assets:'<path d="M4 5v14l7-2.5 9 2.5V5l-9-2-7 2zm7-2v13.5"/>',
  manage:'<path d="M8 5V3m8 2V3M8 21v-2m8 2v-2M3 8h2m14 0h2M3 16h2m14 0h2"/><rect x="5" y="5" width="14" height="14" rx="3"/><path d="m8.5 10 2 2-2 2m4 0h3"/>',
  settings:'<path d="M4 7h8m5 0h3M4 17h3m5 0h8"/><circle cx="14.5" cy="7" r="2.5"/><circle cx="9.5" cy="17" r="2.5"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  time:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  stack:'<path d="m2 7 8-4 12 5-8 4-12-5zm0 5 12 5 8-4m-20 9 0 0m0-5 12 5 8-4"/>',
  left:'<path d="m15 5-7 7 7 7"/>',
  right:'<path d="m9 5 7 7-7 7"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>'
};

function icon(name) {
  return paths[name] ? `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>` : '';
}

// The html parameter is for composed UI markup. Escape record text before passing it.
function action(a, html, target = '', cls = 'button') {
  return `<button type="button" class="${esc(cls)}" data-a="${esc(a)}" data-id="${esc(target)}">${html}</button>`;
}

function options(values, selected) {
  return values.map(entry => {
    const [value, label] = Array.isArray(entry) ? entry : [entry, entry];
    return `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`;
  }).join('');
}

function pill(text) {
  return text ? `<span class="pill">${esc(text)}</span>` : '';
}

function empty(text) {
  return `<p class="empty">${esc(text)}</p>`;
}

function title(english, heading, description) {
  return `<header class="pagehead"><div>${english ? `<span class="eyebrow">${esc(english)}</span>` : ''}<h1>${esc(heading)}</h1>${description ? `<p>${esc(description)}</p>` : ''}</div></header>`;
}

function row(record, extraHTML = '') {
  const detail = [
    kinds[record.kind], record.stage,
    record.kind === 'task' && record.priority ? `${record.priority}优先级` : '',
    record.due ? `截止 ${record.due}` : record.date,
  ].filter(Boolean);
  return `<div class="row"><button type="button" class="rowlink rowmain" data-a="view" data-id="${esc(record.id)}"><strong>${esc(record.title)}</strong><small>${esc(detail.join(' · '))}</small></button>${pill(record.status)}${extraHTML}</div>`;
}

function rows(records, emptyMsg = '这里还没有记录。') {
  return records.length ? `<div class="rows">${records.map(record => row(record)).join('')}</div>` : empty(emptyMsg);
}

function section(name, html, endHTML = '') {
  return `<section class="card"><header class="sectionhead"><h2>${esc(name)}</h2>${endHTML}</header>${html}</section>`;
}

function defaults(kind, week = monday()) {
  const base = {id: id(), kind, title: '', status: '未开始'};
  if (kind === 'task' || kind === 'week') base.week = week || monday();
  if (kind === 'task') Object.assign(base, {track: '主线', priority: '中'});
  if (kind === 'concept') base.level = '未学习';
  if (['time', 'test', 'note'].includes(kind)) base.date = day();
  return base;
}

function art() {
  const binary = '00111111100000000000000000000000';
  const bits = [...binary].map((bit, i) => {
    const type = i === 0 ? 'sign' : i < 9 ? 'exponent' : 'fraction';
    return `<span class="bit ${type}">${bit}</span>`;
  }).join('');
  return `<figure class="word-art" role="img" aria-label="单精度浮点数 1.0，符号位为零，指数为 01111111，23 位小数全为零。"><figcaption class="art-caption">IEEE 754 <span>binary32</span></figcaption><div class="bit-grid" aria-hidden="true">${bits}</div><div class="art-legend" aria-hidden="true"><span class="key-sign">符号</span><span class="key-exponent">指数</span><span class="key-fraction">小数</span></div><div class="art-value"><span>0x3F800000</span><strong>1.0</strong></div></figure>`;
}

let toastTimer;
function notify(text) {
  const node = $('#notice');
  node.textContent = String(text);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.textContent = ''; }, 5200);
}

function dialog(heading, html) {
  const node = $('#dialog');
  node.innerHTML = `<div class="sectionhead"><h2 id="dialog-title">${esc(heading)}</h2><button class="iconbtn ghost" type="button" data-a="close" aria-label="关闭弹窗">${icon('close')}</button></div>${html}`;
  if (!node.open) node.showModal();
  node.scrollTop = 0;
  return node;
}

function close() {
  const node = $('#dialog');
  if (node.open) node.close();
}

function download(filename, text, mime = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], {type:mime}));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

// Render a deliberately small Markdown subset. User text never becomes raw markup.
function inline(text) {
  const tokens = /`([^`\n]+)`|\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\((https?:\/\/[^\s<>)]+)\)|\*([^*\n]+)\*/gi;
  let html = '', offset = 0;
  for (const match of text.matchAll(tokens)) {
    html += esc(text.slice(offset, match.index));
    const [,code,bold,label,url,italic] = match;
    if (code !== undefined) html += `<code>${esc(code)}</code>`;
    else if (bold !== undefined) html += `<strong>${esc(bold)}</strong>`;
    else if (url !== undefined) html += `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
    else html += `<em>${esc(italic)}</em>`;
    offset = match.index + match[0].length;
  }
  return html + esc(text.slice(offset));
}

function highlight(source) {
  const pattern = /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\b(?:auto|break|case|char|class|const|continue|def|double|else|enum|export|false|float|for|from|function|if|import|include|int|let|long|null|return|short|signed|sizeof|static|struct|switch|true|typedef|unsigned|void|while|yield)\b|\b(?:0x[\da-f]+|\d+(?:\.\d+)?)\b/gi;
  let html = '', offset = 0;
  for (const match of source.matchAll(pattern)) {
    const token = match[0];
    const cls = token[0] === '/' ? 'comment' : /^["']/.test(token) ? 'str' : /^\d/.test(token) ? 'num' : 'kw';
    html += esc(source.slice(offset, match.index)) + `<span class="${cls}">${esc(token)}</span>`;
    offset = match.index + token.length;
  }
  return html + esc(source.slice(offset));
}

function markdown(text) {
  const parts = [], paragraph = [], list = [];
  let listTag = '', code = null, language = '';
  function flushParagraph() {
    if (paragraph.length) parts.push(`<p>${paragraph.splice(0).map(inline).join('<br>')}</p>`);
  }
  function flushList() {
    if (list.length) parts.push(`<${listTag}>${list.splice(0).map(item => `<li>${inline(item)}</li>`).join('')}</${listTag}>`);
  }
  function flushCode() {
    parts.push(`<pre class="code"${language ? ` aria-label="${esc(language)} 代码"` : ''}><code>${highlight(code.join('\n'))}</code></pre>`);
    code = null;
  }
  for (const line of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const fence = line.match(/^ {0,3}```([\w+-]*)\s*$/);
    if (code !== null) {
      if (fence && !fence[1]) flushCode();
      else code.push(line);
      continue;
    }
    if (fence) {
      flushParagraph(); flushList(); code = []; language = fence[1]; continue;
    }
    const item = line.match(/^\s*(?:([-*+])|\d+[.)])\s+(.+)$/);
    if (item) {
      flushParagraph();
      const tag = item[1] ? 'ul' : 'ol';
      if (listTag !== tag) flushList();
      listTag = tag; list.push(item[2]); continue;
    }
    flushList();
    if (!line.trim()) { flushParagraph(); continue; }
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      const level = Math.min(heading[1].length + 2, 6);
      parts.push(`<h${level}>${inline(heading[2])}</h${level}>`); continue;
    }
    if (line.startsWith('> ')) {
      flushParagraph(); parts.push(`<blockquote>${inline(line.slice(2))}</blockquote>`); continue;
    }
    paragraph.push(line);
  }
  if (code !== null) flushCode();
  flushParagraph(); flushList();
  return `<div class="markdown">${parts.join('')}</div>`;
}

const primaryFields = {
  task: ['status','week','priority','track','due','expected','actual','description'],
  week: ['week','status','description','review'],
  route: ['status','stage','description','next'],
  chapter: ['status','stage','description','evidence'],
  concept: ['level','lastReview','description','evidence'],
  project: ['status','stage','stack','description','next'],
  milestone: ['status','due','description'],
  test: ['status','date','description','evidence'],
  goal: ['scope','status','due','description'],
  ability: ['status','stage','evidence','next'],
  note: ['date','description'],
  resource: ['url','description'],
  time: ['date','actual','description']
};

function relationField(key, record, records) {
  const [label,,targets] = fields[key];
  const available = records.filter(other => other.id !== record.id && targets.includes(other.kind));
  const selected = new Set(record[key] || []);
  const list = available.map(other => `<label class="ref-option"><input type="checkbox" name="${key}" value="${esc(other.id)}"${selected.has(other.id) ? ' checked' : ''}><span>${esc(other.title)} <small>${esc(kinds[other.kind])}</small></span></label>`).join('');
  return `<details class="ref-picker wide"><summary>${esc(label)}<small data-ref-count>${selected.size} 项</small></summary>${available.length ? `<input type="search" class="ref-search" aria-label="筛选${esc(label)}" placeholder="输入标题筛选"><div class="ref-list">${list}</div>` : '<p class="muted">暂无可关联的记录。</p>'}</details>`;
}

function field(key, record, allRecords) {
  const [label, fieldType] = fields[key];
  const type=key==='status'&&record.kind==='task'?taskStates:fieldType;
  const current = record[key] ?? '';
  const required = key === 'week' && ['week','task'].includes(record.kind) ||
    record.kind === 'time' && ['date','actual'].includes(key);
  if (type === 'refs') return relationField(key, record, allRecords);
  const attr = `id="field-${key}" name="${key}"${required ? ' required' : ''}`;
  let input;
  if (Array.isArray(type)) {
    input = `<select ${attr}>${options([['','未设置'], ...type], current)}</select>`;
  } else if (type === 'text') {
    input = `<textarea ${attr} maxlength="12000" rows="${key === 'description' ? 5 : 3}">${esc(current)}</textarea>`;
  } else {
    const htmlType = type === 'monday' ? 'date' : type === 'line' ? 'text' : type;
    const limits = type === 'number' ? ' step="1" min="0" max="10000000"' : type === 'monday' ? ' step="7" min="0001-01-01"' : type === 'url' ? ' maxlength="2048"' : type === 'line' ? ' maxlength="240"' : '';
    input = `<input ${attr} type="${htmlType}" value="${esc(current)}"${limits}>`;
  }
  return `<label class="field${['text','url'].includes(type) ? ' wide' : ''}" for="field-${key}">${esc(label)}${input}</label>`;
}

function form(record, allRecords) {
  const keys = layout[record.kind] || [];
  const main = (primaryFields[record.kind] || []).filter(key => keys.includes(key));
  const extra = keys.filter(key => !main.includes(key) && fields[key][1] !== 'refs');
  const refs = keys.filter(key => fields[key][1] === 'refs');
  const render = subset => subset.map(key => field(key, record, allRecords)).join('');
  return `<form id="record-form" autocomplete="off"><div class="formgrid"><label class="field wide" for="field-title">${esc(kinds[record.kind])}名称<input id="field-title" name="title" required maxlength="160" value="${esc(record.title)}"></label>${render(main)}</div>${refs.length ? `<details class="editor-group"><summary>关联记录</summary><div class="formgrid">${render(refs)}</div></details>` : ''}${extra.length ? `<details class="editor-group"><summary>更多字段</summary><div class="formgrid">${render(extra)}</div></details>` : ''}<div class="actions"><button type="button" class="ghost" data-a="close">取消</button><button type="submit" class="primary">保存记录</button></div></form>`;
}

function readForm(record, element) {
  const data = new FormData(element);
  const result = {id:record.id, kind:record.kind, title:String(data.get('title') || '').trim()};
  for (const key of layout[record.kind]) {
    const type = fields[key][1];
    const value = type === 'refs' ? data.getAll(key) : data.get(key);
    const blank = value === null || value === '' || Array.isArray(value) && !value.length;
    if (blank) {
      if (record[key] !== undefined) result[key] = null;
    } else result[key] = type === 'number' ? Number(value) : value;
  }
  return result;
}

if (typeof document !== 'undefined') {
  document.addEventListener('input', event => {
    if (!event.target.classList.contains('ref-search')) return;
    const needle = event.target.value.trim().toLocaleLowerCase();
    for (const label of event.target.closest('.ref-picker').querySelectorAll('.ref-option')) {
      label.hidden = !label.textContent.toLocaleLowerCase().includes(needle);
    }
  });
  document.addEventListener('change', event => {
    const picker = event.target.closest('.ref-picker');
    if (picker) $('[data-ref-count]', picker).textContent = `${picker.querySelectorAll('input:checked').length} 项`;
  });
  document.addEventListener('invalid', event => {
    for (let panel = event.target.closest('details'); panel; panel = panel.parentElement.closest('details')) panel.open = true;
  }, true);
}

export { $, esc, icon, action, options, pill, empty, title, row, rows, section, id, defaults, art, notify, dialog, close, download, markdown, form, readForm };
