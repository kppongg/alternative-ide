/* Alternative IDE — renderer */
'use strict';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const stripAnsi = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');

const TEMPLATE = `#include <RaptorX4.h>

void setup() {
  Serial.begin(115200);
  raptorBegin();
  beep();
}

void loop() {

}
`;

let monaco, editor;
let sketch = null;      // {dir, name, readOnly, isNew, files:[{name, model, savedVer}], removed:[]}
let active = 0;
let busy = false;
let boardPorts = [], uf2Drive = null, uf2Board = null, chosenPort = null;
// บอร์ดที่เลือก: มีผลกับการตรวจโค้ด/อัปโหลด ตัวจำลอง 3D ใช้หุ่นตัวเดิมทั้งสองบอร์ด
const BOARDS = {
  x4: { name: 'RAPTOR X4', chip: 'RP2040', drive: 'RPI-RP2', plugs: 8 },
  '2350b': { name: 'RAPTOR 2350B', chip: 'RP2350B', drive: 'RP2350', plugs: 12 },
};
let board = BOARDS[localStorage.getItem('altide.board')] ? localStorage.getItem('altide.board') : 'x4';
let lastErrors = [];
let fontSize = +(localStorage.getItem('fontSize') || 15);
let ws = null, preview = null, regenLock = false;
// โทรศัพท์ / ไอแพด (จอสัมผัส ไม่มีเมาส์): ใช้เขียนโปรแกรมและจำลองได้ แต่อัปโหลดลงบอร์ดต้องใช้คอมพิวเตอร์
if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) document.documentElement.classList.add('mobile');   // Blockly workspace + read-only code preview
const blockMode = () => !!(sketch && sketch.blocks != null);

// ====================================================================== Monaco
window.MonacoEnvironment = {
  getWorkerUrl: () => 'vendor/vs/base/worker/workerMain.js',
};
require.config({ paths: { vs: 'vendor/vs' } });
require(['vs/editor/editor.main'], () => { monaco = window.monaco; init(); });

function init() {
  monaco.editor.defineTheme('alt-dark', {
    base: 'vs-dark', inherit: true,
    rules: [
      { token: 'comment', foreground: '6c7a89', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'F5A623' },
      { token: 'keyword.directive', foreground: 'c792ea' },
      { token: 'string', foreground: 'a5d6a7' },
      { token: 'number', foreground: 'f78c6c' },
      { token: 'type', foreground: '6cb6ff' },
      { token: 'identifier', foreground: 'e6e8eb' },
      { token: 'delimiter', foreground: '9aa3ae' },
    ],
    colors: {
      'editor.background': '#14161a',
      'editor.foreground': '#e6e8eb',
      'editorLineNumber.foreground': '#4b535e',
      'editorLineNumber.activeForeground': '#F5A623',
      'editor.lineHighlightBackground': '#1c1f25',
      'editor.selectionBackground': '#3a3220',
      'editorCursor.foreground': '#FFFFFF',
      'editorIndentGuide.background1': '#22262d',
      'editorBracketMatch.border': '#00000000', 'editorBracketMatch.background': '#F5A62333',
      'editorSuggestWidget.background': '#1e2227',
      'editorSuggestWidget.selectedBackground': '#3a3220',
      'editorSuggestWidget.highlightForeground': '#F5A623',
      'editorHoverWidget.background': '#1e2227',
      'editorError.foreground': '#ff6b6b',
      'minimap.background': '#14161a',
      'scrollbarSlider.background': '#2d323a99',
    },
  });
  editor = monaco.editor.create($('#editor'), {
    theme: 'alt-dark', language: 'cpp', automaticLayout: true,
    fontFamily: "'IBM Plex Mono', Consolas, 'IBM Plex Sans Thai', monospace", fontSize,
    lineNumbers: 'on', minimap: { enabled: true, scale: 1 }, tabSize: 2, insertSpaces: true,
    renderWhitespace: 'none', smoothScrolling: true, cursorBlinking: 'blink', cursorStyle: 'line', cursorWidth: 2, glyphMargin: true,
    suggest: { showWords: false, preview: true }, quickSuggestions: { other: true, comments: false, strings: false },
    fixedOverflowWidgets: true, scrollBeyondLastLine: false, padding: { top: 8 },
  });
  // ฟอนต์โหลดเสร็จหลังสร้าง editor: ให้วัดความกว้างตัวอักษรใหม่ ไม่งั้นคลิกแล้วเคอร์เซอร์ไปผิดตัว
  const remeasure = () => { try { monaco.editor.remeasureFonts(); } catch (e) {} };
  Promise.all(['400 14px "IBM Plex Mono"', 'italic 400 14px "IBM Plex Mono"', '700 14px "IBM Plex Mono"'].map((f) => document.fonts.load(f).catch(() => {})))
    .then(() => document.fonts.ready).then(remeasure);
  document.fonts.addEventListener('loadingdone', remeasure);
  editor.onDidChangeCursorPosition((e) => { $('#st-pos').textContent = `บรรทัด ${e.position.lineNumber}, ตัวที่ ${e.position.column}`; });
  registerLanguage();
  bindKeys();
  buildMenus();
  bindUi();
  setBoard(board);
  window.ide.onLog(onLog);
  window.ide.onPorts(onPorts);
  window.ide.ports().then(onPorts);
  window.ide.onCloseRequest(onCloseRequest);
  window.ide.info().then((i) => { $('#st-ver').textContent = 'v' + i.version; if (!i.vendorOk) log('ไม่พบ arduino-cli ในโฟลเดอร์ของโปรแกรม — ติดตั้งใหม่\n', 'err'); });
  initBlocks();
  initSide();
  newSketch('blocks');
}

// ---------------------------------------------------------------- language: autocomplete / hover / signature help
const CMD = new Map();
function parseSig(sig) {
  const m = sig.match(/^(.*?)\s*([A-Za-z_]\w*)\((.*)\)$/);
  const params = m[3].trim() ? m[3].split(',').map((p) => p.trim()) : [];
  return { ret: m[1], name: m[2], params, sig };
}
function registerLanguage() {
  for (const [sig, doc, group, inc] of window.RX4_COMMANDS) {
    const p = parseSig(sig);
    const list = CMD.get(p.name) || [];
    list.push({ ...p, doc, group, inc });
    CMD.set(p.name, list);
  }
  const K = monaco.languages.CompletionItemKind;
  monaco.languages.registerCompletionItemProvider('cpp', {
    triggerCharacters: ['.'],
    provideCompletionItems(model, pos) {
      const word = model.getWordUntilPosition(pos);
      const range = { startLineNumber: pos.lineNumber, endLineNumber: pos.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
      const before = model.getLineContent(pos.lineNumber).slice(0, word.startColumn - 1);
      if (/\bSerial\d?\.$/.test(before)) {
        return { suggestions: window.RX4_SERIAL.map(([sig, doc]) => {
          const name = sig.replace(/\(.*/, '');
          const args = sig.match(/\((.*)\)/)[1];
          return { label: { label: name, detail: '(' + args + ')' }, kind: K.Method, documentation: { value: doc }, insertText: args ? `${name}($1)` : `${name}()`, insertTextRules: 4, range, sortText: '0' + name };
        }) };
      }
      if (/\.\s*$/.test(before)) return { suggestions: [] };
      const sugg = [];
      for (const [name, list] of CMD) {
        const c = list[0];
        const req = c.params.filter((p) => !p.includes('='));
        const snip = `${name}(${req.map((p, i) => '${' + (i + 1) + ':' + p.split(/\s+/).pop().replace(/[*&]/g, '') + '}').join(', ')})`;
        sugg.push({
          label: { label: name, detail: '(' + c.params.join(', ') + ')', description: c.doc.length > 46 ? c.doc.slice(0, 44) + '…' : c.doc },
          kind: c.group === 'Arduino' ? K.Function : K.Method,
          documentation: { value: docMd(list) },
          detail: c.sig,
          insertText: snip, insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range, sortText: (c.group === 'Arduino' ? '2' : '1') + name,
        });
      }
      for (const [label, body, doc] of window.RX4_SNIPPETS) {
        sugg.push({ label: { label, description: 'โครงคำสั่ง' }, kind: K.Snippet, documentation: doc, detail: doc, insertText: body, insertTextRules: 4, range, sortText: '3' + label });
      }
      for (const kw of ['Serial', 'HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'true', 'false', 'RX4_BRAKE', 'RX4_COAST', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'int', 'long', 'float', 'bool', 'void', 'unsigned', 'const', 'return', 'break', 'while', 'for', 'if', 'else', 'switch', 'case', '#include', '#define']) {
        sugg.push({ label: kw, kind: K.Keyword, insertText: kw, range, sortText: '4' + kw });
      }
      return { suggestions: sugg };
    },
  });
  monaco.languages.registerHoverProvider('cpp', {
    provideHover(model, pos) {
      const w = model.getWordAtPosition(pos);
      if (!w || !CMD.has(w.word)) return null;
      return { range: new monaco.Range(pos.lineNumber, w.startColumn, pos.lineNumber, w.endColumn), contents: [{ value: docMd(CMD.get(w.word)) }] };
    },
  });
  monaco.languages.registerSignatureHelpProvider('cpp', {
    signatureHelpTriggerCharacters: ['(', ','],
    signatureHelpRetriggerCharacters: [','],
    provideSignatureHelp(model, pos) {
      const text = model.getValueInRange({ startLineNumber: pos.lineNumber, startColumn: 1, endLineNumber: pos.lineNumber, endColumn: pos.column });
      let depth = 0, comma = 0, i = text.length - 1;
      for (; i >= 0; i--) {
        const ch = text[i];
        if (ch === ')') depth++;
        else if (ch === '(') { if (depth === 0) break; depth--; }
        else if (ch === ',' && depth === 0) comma++;
      }
      if (i < 0) return null;
      const name = (text.slice(0, i).match(/([A-Za-z_]\w*)\s*$/) || [])[1];
      if (!name || !CMD.has(name)) return null;
      const sigs = CMD.get(name).map((c) => ({ label: `${c.name}(${c.params.join(', ')})`, documentation: { value: c.doc }, parameters: c.params.map((p) => ({ label: p })) }));
      return { value: { signatures: sigs, activeSignature: 0, activeParameter: comma }, dispose() {} };
    },
  });
}
function docMd(list) {
  return list.map((c) => `**${c.sig}**\n\n${c.doc}` + (c.inc ? `\n\n_ต้องมี_ \`#include <${c.inc}>\`` : '')).join('\n\n---\n\n');
}

// ====================================================================== บอร์ด
function setBoard(id, why) {
  if (!BOARDS[id]) return;
  const changed = id !== board;
  board = id;
  localStorage.setItem('altide.board', id);
  $('#board-sel').value = id;
  window.RX4Blocks.setPlugs(BOARDS[id].plugs);
  onPorts({ ports: boardPorts, uf2: uf2Drive, uf2Board });
  if (changed) { log(`ใช้บอร์ด ${BOARDS[id].name}${why ? ' — ' + why : ''}\n`, 'ok'); buildMenus(); }
}
// โปรแกรมที่ใช้ได้เฉพาะ RAPTOR 2350B: ใช้ไลบรารี RaptorX42350B หรือบล็อกเซนเซอร์ A8–A11
function needs2350B(sk) {
  if (sk.files.some((f) => /^\s*#\s*include\s*[<"]RaptorX42350B/m.test(f.content))) return true;
  const has = (o) => !!o && typeof o === 'object' && ((/^rx_(analog|digital)$/.test(o.type) && +(o.fields || {}).CH > 7) || Object.values(o).some(has));
  try { return !!sk.blocks && has(JSON.parse(sk.blocks)); } catch (e2) { return false; }
}
// ข้อควรรู้เมื่อนำโปรแกรมไปใช้บนบอร์ดที่เลือก
function boardNotes() {
  const src = sketch.files.map((f) => f.model.getValue()).join('\n').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
  if (board === '2350b') {
    if (/\bservo(Us|Off|Range)?\s*\(\s*0\s*[,)]/.test(src)) log('หมายเหตุ: RAPTOR 2350B มีช่องเซอร์โว S1–S6 ไม่มี S0 คำสั่ง servo(0, …) จะไม่ทำงาน\n', 'info');
    if (/\bGPIO_A[4-7]\b/.test(src) && !/RaptorX42350B/.test(src)) log('หมายเหตุ: บน RAPTOR 2350B ให้เสียบอัลตราโซนิกที่ A8–A11 แทน A4–A7 (A6 → A10, A7 → A11)\n', 'info');
  } else if (/\b(analog|digital)\s*\(\s*(A?8|A?9|A?10|A?11)\s*\)/.test(src)) log('หมายเหตุ: ช่อง A8–A11 มีเฉพาะ RAPTOR 2350B\n', 'info');
}

// ====================================================================== sketch model
function lang(name) { return /\.(ino|c|cpp|h|hpp)$/i.test(name) ? 'cpp' : 'plaintext'; }
function loadSketch(sk, { isNew = false } = {}) {
  if (board !== '2350b' && needs2350B(sk)) setBoard('2350b', 'โปรแกรมนี้เขียนไว้สำหรับบอร์ดนี้');
  if (sketch) sketch.files.forEach((f) => f.model.dispose());
  sketch = {
    dir: sk.dir, name: sk.name, readOnly: !!sk.readOnly, isNew, removed: [],
    files: sk.files.map((f) => {
      const model = monaco.editor.createModel(f.content.replace(/\r\n/g, '\n'), lang(f.name));
      model.onDidChangeContent(() => { renderTabs(); });
      return { name: f.name, model, savedVer: isNew ? -1 : model.getAlternativeVersionId() };
    }),
  };
  sketch.blocks = sk.blocks != null ? sk.blocks : null;
  sketch.savedBlocks = isNew ? undefined : sketch.blocks;
  active = 0;
  clearMarkers(); showEmpty();
  applyMode();
  if (blockMode()) loadWorkspace(sketch.blocks);
  showTab(0);
  document.title = `${sk.name} — Alternative IDE`;
}
function newSketch(kind = 'blocks', example) {
  return window.ide.newName().then((n) => {
    const name = example ? example.name : n.name;
    const dir = example ? n.dir.replace(/[^\\/]+$/, name) : n.dir;
    loadSketch({ dir, name, files: [{ name: name + '.ino', content: kind === 'blocks' ? '' : TEMPLATE }],
      blocks: kind === 'blocks' ? JSON.stringify(example ? example.json : window.RX4Blocks.START) : null, readOnly: !!example }, { isNew: true });
  });
}
const isDirty = (f) => f.model.getAlternativeVersionId() !== f.savedVer;
const anyDirty = () => sketch && (sketch.files.some(isDirty) || sketch.removed.length > 0 || sketch.blocks !== sketch.savedBlocks);

function showTab(i) {
  active = i;
  const f = sketch.files[i];
  editor.setModel(f.model);
  if (preview) preview.setModel(sketch.files[0].model);
  editor.focus();
  $('#st-file').textContent = sketch.dir + '\\' + f.name;
  renderTabs();
}
function renderTabs() {
  const el = $('#tabs');
  const errCount = {};
  lastErrors.forEach((e) => { if (e.file) errCount[e.file] = (errCount[e.file] || 0) + 1; });
  el.innerHTML = '';
  sketch.files.forEach((f, i) => {
    const b = document.createElement('button');
    b.className = 'tab' + (i === active ? ' active' : '');
    b.innerHTML = `<span>${esc(f.name)}</span>` + (errCount[f.name] ? `<span class="err">${errCount[f.name]}</span>` : '') +
      (isDirty(f) ? '<span class="dirty" title="ยังไม่ได้บันทึก"></span>' : '') + (i > 0 ? '<span class="x" title="ลบแท็บนี้">×</span>' : '');
    b.onclick = (ev) => { if (ev.target.classList.contains('x')) removeTab(i); else showTab(i); };
    b.oncontextmenu = (ev) => { ev.preventDefault(); if (i > 0) renameTab(i); };
    el.appendChild(b);
  });
  const add = document.createElement('button');
  add.className = 'tab-add'; add.title = 'เพิ่มแท็บใหม่'; add.textContent = '+';
  add.onclick = addTab;
  el.appendChild(add);
  if (sketch.readOnly) { const r = document.createElement('span'); r.className = 'ro'; r.textContent = 'ตัวอย่าง · กดบันทึกเพื่อเก็บเป็นของตัวเอง'; el.appendChild(r); }
  document.title = `${anyDirty() ? '● ' : ''}${sketch.name} — Alternative IDE`;
}
async function addTab() {
  const name = await prompt('เพิ่มแท็บใหม่', 'ตั้งชื่อแท็บ (ตัวอักษรอังกฤษ/ตัวเลข) เช่น <code>Motor</code> หรือ <code>config.h</code>', '');
  if (!name) return;
  let n = name.trim().replace(/[^\w.\-]/g, '_');
  if (!/\.(ino|h|hpp|cpp|c)$/i.test(n)) n += '.ino';
  if (sketch.files.some((f) => f.name.toLowerCase() === n.toLowerCase())) return alertBox('ชื่อซ้ำ', `มีแท็บ ${esc(n)} อยู่แล้ว`);
  const model = monaco.editor.createModel('', lang(n));
  model.onDidChangeContent(renderTabs);
  sketch.files.push({ name: n, model, savedVer: -1 });
  sketch.removed = sketch.removed.filter((r) => r !== n);
  showTab(sketch.files.length - 1);
}
async function removeTab(i) {
  const f = sketch.files[i];
  const r = await window.ide.confirm({ message: `ลบแท็บ "${f.name}" ?`, detail: 'ไฟล์จะถูกลบเมื่อกดบันทึก', buttons: ['ลบ', 'ยกเลิก'] });
  if (r !== 0) return;
  if (f.savedVer !== -1) sketch.removed.push(f.name);
  f.model.dispose();
  sketch.files.splice(i, 1);
  showTab(Math.min(active, sketch.files.length - 1));
}
async function renameTab(i) {
  const f = sketch.files[i];
  const name = await prompt('เปลี่ยนชื่อแท็บ', 'ชื่อใหม่', f.name);
  if (!name || name === f.name) return;
  let n = name.trim().replace(/[^\w.\-]/g, '_');
  if (!/\.(ino|h|hpp|cpp|c)$/i.test(n)) n += '.ino';
  if (f.savedVer !== -1) sketch.removed.push(f.name);
  f.name = n; f.savedVer = -1;
  renderTabs();
}

function payload() {
  return { name: sketch.name, files: sketch.files.map((f) => ({ name: f.name, content: f.model.getValue() })) };
}
async function save() {
  if (!sketch) return false;
  if (sketch.readOnly) return saveAs();
  await window.ide.save({ dir: sketch.dir, name: sketch.name, files: payload().files, removed: sketch.removed, blocks: sketch.blocks });
  sketch.savedBlocks = sketch.blocks;
  sketch.files.forEach((f) => { f.savedVer = f.model.getAlternativeVersionId(); });
  sketch.removed = []; sketch.isNew = false;
  window.ide.addRecent(sketch.dir);
  renderTabs();
  log(`บันทึกแล้ว: ${sketch.dir}\n`, 'ok');
  return true;
}
async function saveAs() {
  const r = await window.ide.saveAs({ ...payload(), blocks: sketch.blocks });
  if (!r) return false;
  const cur = active;
  sketch.dir = r.dir; sketch.name = r.name; sketch.readOnly = false; sketch.isNew = false; sketch.removed = []; sketch.savedBlocks = sketch.blocks;
  sketch.files.forEach((f, i) => { f.name = r.files[i].name; f.savedVer = f.model.getAlternativeVersionId(); });
  window.ide.addRecent(r.dir);
  showTab(cur);
  log(`บันทึกแล้ว: ${r.dir}\n`, 'ok');
  return true;
}
async function askSaveFirst() {
  if (!anyDirty()) return true;
  const r = await window.ide.confirm({ message: `บันทึก "${sketch.name}" ก่อนไหม?`, detail: 'มีการแก้ไขที่ยังไม่ได้บันทึก', buttons: ['บันทึก', 'ไม่บันทึก', 'ยกเลิก'] });
  if (r === 2) return false;
  if (r === 0) return save();
  return true;
}
async function openSketch(p) {
  if (!(await askSaveFirst())) return;
  try {
    const sk = await window.ide.open(p);
    if (!sk) return;
    loadSketch(sk);
    window.ide.addRecent(sk.dir);
    buildMenus();
  } catch (e) { alertBox('เปิดไม่ได้', esc(e.message || e)); }
}
async function openExample(dir) {
  if (!(await askSaveFirst())) return;
  loadSketch(await window.ide.openExample(dir));
}
async function onCloseRequest() {
  if (await askSaveFirst()) { await serialClose(); window.ide.closeConfirmed(); }
}

// ====================================================================== วางเส้นทางสนาม 120 ซม. (ช่อง 1–8) → SET
function routeDialog() {
  if (!sketch) return;
  const last = (() => { try { return JSON.parse(localStorage.getItem('altide.route') || '{}'); } catch (e) { return {}; } })();
  modal('วางเส้นทางสนาม 120 ซม.', `<p>ใส่ลำดับช่องที่จะวิ่ง เช่น <b>1-3-4-5-7-6-8-2</b> โปรแกรมจะหาทางเลี่ยงกำแพงให้ แล้วสร้างคำสั่ง FTurn / BTurn / FFd / BBd ใส่ชุดคำสั่ง SET ที่เลือก ช่วงที่ตรงกับ SET3 / SET4 ในตัวอย่างจะได้ค่าระยะที่จูนไว้แล้ว ช่วงอื่นใส่ 0 ไว้ให้จูนในสนามจริง</p>
  <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:10px 0">
    <label>ลำดับช่อง <input type="text" id="rt-seq" style="width:220px" value="${esc(last.seq || '1-3-4-5-7-6-8-2')}"></label>
    <label>ใส่ใน <select id="rt-set">${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<option value="${n}"${n === (last.set || 1) ? ' selected' : ''}>SET${n}</option>`).join('')}</select></label>
  </div>
  <pre id="rt-out" style="max-height:300px;overflow:auto;background:#14171b;border:1px solid #2c3139;border-radius:8px;padding:10px;font:13px/1.45 'IBM Plex Mono',monospace;white-space:pre"></pre>`,
  [['ยกเลิก', closeModal], ['ใส่ในโปรแกรม', applyRoute, true]]);
  const upd = () => { try { $('#rt-out').textContent = `void SET${$('#rt-set').value}() {\n${window.RX4Route.toC($('#rt-seq').value)}}`; $('#rt-out').style.color = ''; } catch (e) { $('#rt-out').textContent = e.message; $('#rt-out').style.color = 'var(--red)'; } };
  $('#rt-seq').oninput = upd; $('#rt-set').onchange = upd; upd(); $('#rt-seq').focus();
}
function applyRoute() {
  const seqText = $('#rt-seq').value, n = +$('#rt-set').value;
  let p;
  try { p = window.RX4Route.plan(seqText); } catch (e) { return; }
  const seq = p.seq.join('-');
  try { localStorage.setItem('altide.route', JSON.stringify({ seq, set: n })); } catch (e) {}
  closeModal();
  if (blockMode()) {
    // บล็อก: แทนที่ "ชุดคำสั่ง SET n" (หรือสร้างใหม่) และให้ภารกิจเรียก SET n
    const old = ws.getAllBlocks(false).find((b) => b.type === 'rx4_setdef' && +b.getFieldValue('N') === n);
    let xy = old ? old.getRelativeToSurfaceXY() : null;
    if (old) old.dispose(false);
    const list = window.RX4Route.toBlocks(seqText);
    const chain = (arr) => arr.reduceRight((next, b) => (next ? { ...b, next: { block: next } } : b), null);
    if (!xy) { const bb = ws.getBlocksBoundingBox(); xy = { x: bb.left, y: bb.bottom + 40 }; }
    const def = Blockly.serialization.blocks.append({ type: 'rx4_setdef', x: xy.x, y: xy.y, fields: { N: n, NOTE: seq }, inputs: { DO: { block: chain(list) } } }, ws);
    def.numbered_ = true;
    let run = ws.getAllBlocks(false).find((b) => b.type === 'rx4_run');
    const calls = ws.getAllBlocks(false).some((b) => b.type === 'rx4_setcall' && String(b.getFieldValue('N')) === String(n) && b.getRootBlock().type === 'rx4_run');
    if (!run) run = Blockly.serialization.blocks.append({ type: 'rx4_run', x: xy.x, y: xy.y - 140, inputs: { DO: { block: { type: 'rx4_setcall', fields: { N: String(n) }, next: { block: { type: 'rx4_st' } } } } } }, ws);
    else if (!calls) {
      const c = Blockly.serialization.blocks.append({ type: 'rx4_setcall', fields: { N: String(n) } }, ws);
      const conn = run.getInput('DO').connection, first = conn.targetBlock();
      if (first) first.previousConnection.disconnect();
      conn.connect(c.previousConnection);
      if (first) c.nextConnection.connect(first.previousConnection);
    }
    log(`ใส่เส้นทาง ${seq} ในบล็อก "ชุดคำสั่ง SET ${n}" แล้ว\n`, 'ok');
  } else {
    // โค้ด C: แทนที่ตัวฟังก์ชัน SETn() ในแท็บ xRUN.ino (หรือไฟล์หลัก) ถ้าไม่มีให้เพิ่มท้ายไฟล์
    const body = window.RX4Route.toC(seqText);
    const f = sketch.files.find((x) => x.name.toLowerCase() === 'xrun.ino') || sketch.files[0];
    const m = f.model, src = m.getValue(), re = new RegExp('void\\s+SET' + n + '\\s*\\(\\s*\\)\\s*\\{');
    const hit = re.exec(src);
    let out;
    if (hit) {
      let i = hit.index + hit[0].length, depth = 1;
      for (; i < src.length && depth; i++) { if (src[i] === '{') depth++; else if (src[i] === '}') depth--; }
      out = src.slice(0, hit.index + hit[0].length) + '\n' + body + src.slice(i - 1);
    } else out = src.replace(/\s*$/, '\n') + `\nvoid SET${n}() {\n${body}}\n`;
    m.pushEditOperations([], [{ range: m.getFullModelRange(), text: out }], () => null);
    showTab(sketch.files.indexOf(f));
    const main = sketch.files[0].model.getValue(), runM = /void\s+RUN\s*\(\s*\)\s*\{([\s\S]*?)\n\}/.exec(main);
    const called = runM && new RegExp('^\\s*SET' + n + '\\s*\\(', 'm').test(runM[1]);
    log(`ใส่เส้นทาง ${seq} ใน SET${n}() แท็บ ${f.name} แล้ว${called ? '' : ` — อย่าลืมเรียก SET${n}(); ใน RUN() ของไฟล์หลัก`}\n`, 'ok');
  }
  if (simApi && simApi.useStart && sim) { try { const fs = document.querySelector('[data-a=field]'); if (fs && fs.value === 'zone8') simApi.useStart(String(p.seq[0])); } catch (e) {} }
}
// ====================================================================== menus
async function buildMenus() {
  const info = await window.ide.info();
  const item = (label, k, fn, dis) => ({ label, k, fn, dis });
  const recent = info.recent.map((d) => item(d.split(/[\\/]/).pop(), '', () => openSketch(d)));
  const M = {
    file: [
      item('สร้างโปรแกรมใหม่ (บล็อก)', 'Ctrl+N', async () => { if (await askSaveFirst()) newSketch('blocks'); }),
      item('สร้างโปรแกรมใหม่ (โค้ด C)', '', async () => { if (await askSaveFirst()) newSketch('code'); }),
      item('เปิด…', 'Ctrl+O', () => openSketch()),
      recent.length ? { label: 'เปิดล่าสุด' } : null, ...recent,
      '-',
      item('บันทึก', 'Ctrl+S', save),
      item('บันทึกเป็น…', 'Ctrl+Shift+S', saveAs),
      item('เพิ่มแท็บใหม่', '', addTab),
      window.ide.web ? item('ดาวน์โหลดลงเครื่อง (.zip)', '', webDownload, !sketch)
        : item('เปิดโฟลเดอร์ของโปรแกรมนี้', '', () => window.ide.reveal(sketch.dir + '\\' + sketch.files[0].name), !sketch || sketch.isNew),
      '-',
      item('ตรวจโค้ด', 'Ctrl+R', compile),
      item('อัปโหลดลงบอร์ด', 'Ctrl+U', upload),
    ].filter(Boolean),
    edit: [
      item('เลิกทำ', 'Ctrl+Z', () => editor.trigger('m', 'undo')),
      item('ทำซ้ำ', 'Ctrl+Y', () => editor.trigger('m', 'redo')),
      '-',
      item('ค้นหา', 'Ctrl+F', () => editor.getAction('actions.find').run()),
      item('ค้นหาและแทนที่', 'Ctrl+H', () => editor.getAction('editor.action.startFindReplaceAction').run()),
      item('ไปที่บรรทัด…', 'Ctrl+G', () => editor.getAction('editor.action.gotoLine').run()),
      '-',
      item('ใส่/เอา คอมเมนต์ //', 'Ctrl+/', () => editor.getAction('editor.action.commentLine').run()),
      item('จัดย่อหน้าอัตโนมัติ', 'Shift+Alt+F', () => editor.getAction('editor.action.formatDocument')?.run()),
      item('เลือกทั้งหมด', 'Ctrl+A', () => editor.setSelection(editor.getModel().getFullModelRange())),
      '-',
      item('วางเส้นทางสนาม 120 ซม. → SET…', '', routeDialog),
      '-',
      item('ขยายตัวอักษร', 'Ctrl+=', () => zoom(1)),
      item('ย่อตัวอักษร', 'Ctrl+-', () => zoom(-1)),
    ],
    help: [
      item('อัปโหลดไม่ได้? (โหมด BOOTSEL)', '', showBootselHelp),
      item('ปุ่มลัด', '', showKeys),
      item('รายการคำสั่ง RaptorX4', '', showCommands),
      '-',
      item('เกี่ยวกับ Alternative IDE', '', () => alertBox('Alternative IDE', `เวอร์ชัน ${info.version}<br>โปรแกรมเขียนโค้ดสำหรับบอร์ด RAPTOR X4 และ RAPTOR 2350B<br>ALTERNATIVE ROBOTICS<br><br><span style="color:var(--dim)">ใช้ arduino-cli + arduino-pico (Earle Philhower) + Monaco Editor</span>`)),
    ],
  };
  const ex = await window.ide.examples();
  const ex2 = board === '2350b' ? await window.ide.examples('2350b') : [];
  const exItem = (e) => ({ label: e.name.replace(/^\d+_/, '').replace(/_/g, ' '), num: (e.name.match(/^\d+/) || [''])[0], fn: () => openExample(e.dir) });
  M.examples = [{ label: 'บล็อก' }, ...window.RX4Blocks.EXAMPLES.map((e, i) => ({ label: e.title, num: 'B' + (i + 1), fn: async () => { if (await askSaveFirst()) newSketch('blocks', e); } })), '-', ...(ex2.length ? [{ label: 'โค้ด C · RAPTOR 2350B' }, ...ex2.map(exItem), '-'] : []), { label: ex2.length ? 'โค้ด C · RaptorX4 (ใช้ได้ทั้ง 2 บอร์ด)' : 'โค้ด C · RaptorX4' }, ...ex.map(exItem)];
  for (const [key, items] of Object.entries(M)) {
    const pop = $('#menu-' + key);
    pop.innerHTML = '';
    for (const it of items) {
      if (it === '-') { pop.insertAdjacentHTML('beforeend', '<div class="msep"></div>'); continue; }
      if (!it.fn) { pop.insertAdjacentHTML('beforeend', `<div class="mlabel">${esc(it.label)}</div>`); continue; }
      const b = document.createElement('button');
      b.className = 'mi'; b.disabled = !!it.dis;
      b.innerHTML = (it.num ? `<span class="num">${it.num}</span>` : '') + `<span>${esc(it.label)}</span>` + (it.k ? `<span class="k">${it.k}</span>` : '');
      b.onclick = () => { closeMenus(); it.fn(); };
      pop.appendChild(b);
    }
  }
}
function closeMenus() { document.querySelectorAll('.menu.open').forEach((m) => m.classList.remove('open')); }
function zoom(d) { fontSize = Math.max(10, Math.min(28, fontSize + d)); editor.updateOptions({ fontSize }); localStorage.setItem('fontSize', fontSize); }

// ====================================================================== keys & UI
function bindKeys() {
  const KM = monaco.KeyMod, KC = monaco.KeyCode;
  editor.addCommand(KM.CtrlCmd | KC.KeyS, save);
  editor.addCommand(KM.CtrlCmd | KM.Shift | KC.KeyS, saveAs);
  editor.addCommand(KM.CtrlCmd | KC.KeyR, compile);
  editor.addCommand(KM.CtrlCmd | KC.KeyU, upload);
  editor.addCommand(KM.CtrlCmd | KC.KeyO, () => openSketch());
  editor.addCommand(KM.CtrlCmd | KC.KeyN, async () => { if (await askSaveFirst()) newSketch(); });
  editor.addCommand(KM.CtrlCmd | KM.Shift | KC.KeyM, toggleSerial);
  editor.addCommand(KC.F5, () => { if (!simOpen) toggleSim(); else runSim(); });
  editor.addCommand(KM.CtrlCmd | KC.Equal, () => zoom(1));
  editor.addCommand(KM.CtrlCmd | KC.Minus, () => zoom(-1));
  document.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('.monaco-editor')) return;
    if (e.key === 'F5') { e.preventDefault(); if (!simOpen) toggleSim(); else runSim(); return; }
    if (!e.ctrlKey) { if (e.key === 'Escape') { closeMenus(); closeModal(); } return; }
    const k = e.key.toLowerCase();
    const map = { s: e.shiftKey ? saveAs : save, r: compile, u: upload, o: () => openSketch(), m: e.shiftKey ? toggleSerial : null };
    if (map[k]) { e.preventDefault(); map[k](); }
  });
}
function bindUi() {
  document.querySelectorAll('.menu-btn').forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); const m = b.parentElement; const was = m.classList.contains('open'); closeMenus(); if (!was) m.classList.add('open'); };
    b.onmouseenter = () => { if (document.querySelector('.menu.open') && !b.parentElement.classList.contains('open')) { closeMenus(); b.parentElement.classList.add('open'); } };
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.menu')) closeMenus(); });
  $('#btn-compile').onclick = compile;
  $('#btn-sim').onclick = toggleSim;
  $('#btn-upload').onclick = upload;
  $('#btn-serial').onclick = toggleSerial;
  $('#board').onclick = choosePort;
  $('#board-sel').onchange = (e) => { setBoard(e.target.value); e.target.blur(); };
  document.querySelectorAll('.btab').forEach((b) => { b.onclick = () => showPanel(b.dataset.panel); });
  $('#btn-clear').onclick = () => { if ($('#panel-serial').classList.contains('active')) $('#serial-out').textContent = ''; else $('#log').innerHTML = ''; };
  $('#btn-bottom-toggle').onclick = () => { $('#bottom').classList.toggle('min'); $('#btn-bottom-toggle').textContent = $('#bottom').classList.contains('min') ? '▴' : '▾'; };
  $('#btn-serial-connect').onclick = () => (serialPort ? serialClose() : serialOpen());
  $('#serial-in').addEventListener('keydown', (e) => { if (e.key === 'Enter') serialSend(); });
  $('#serial-baud').onchange = async () => { if (serialPort) { await serialClose(); serialOpen(); } };
  bindSplits();
  $('#btn-side').onclick = (e) => { e.stopPropagation(); $('.layout').classList.toggle('side-open'); };
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#side, #btn-side, .modal')) $('.layout').classList.remove('side-open'); });
}
// ---- ลากปรับขนาดส่วนต่าง ๆ (แผงข้อความ / แผงข้าง / โค้ดตัวอย่างข้างบล็อก) จำค่าไว้
function bindSplits() {
  const root = document.documentElement.style;
  const narrow = () => innerWidth <= 900;
  const S = { bottom: 130, side: 340, preview: narrow() ? 0 : 32 };
  try { Object.assign(S, JSON.parse(localStorage.getItem('altide.splits') || '{}')); } catch (e) {}
  const last = { bottom: S.bottom > 40 ? S.bottom : 130, side: S.side > 0 ? S.side : 340, preview: S.preview > 0 ? S.preview : 32 };
  const apply = () => {
    root.setProperty('--bottom-h', S.bottom + 'px');
    root.setProperty('--side-w', S.side + 'px');
    root.setProperty('--preview-w', S.preview + '%');
    $('#bottom').classList.toggle('min', S.bottom <= 34); $('#btn-bottom-toggle').textContent = S.bottom <= 34 ? '▴' : '▾';
    requestAnimationFrame(() => { if (ws) Blockly.svgResize(ws); });
  };
  const save = () => { try { localStorage.setItem('altide.splits', JSON.stringify(S)); } catch (e) {} };
  const drag = (el, fn) => {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('drag'); document.body.classList.add('dragging');
      document.body.style.cursor = getComputedStyle(el).cursor;
      const mv = (ev) => { fn(ev); apply(); };
      const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.classList.remove('drag'); document.body.classList.remove('dragging'); document.body.style.cursor = ''; save(); };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    });
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  drag($('#split-bottom'), (e) => { const r = $('.center').getBoundingClientRect(); let h = r.bottom - e.clientY; h = clamp(h, 34, r.height - 80); if (h < 60) h = 34; S.bottom = Math.round(h); if (h > 34) last.bottom = S.bottom; });
  drag($('#split-side'), (e) => { const r = $('.layout').getBoundingClientRect(); let w = r.right - e.clientX; w = clamp(w, 0, r.width - 320); if (w < 140) w = 0; S.side = Math.round(w); if (w) last.side = S.side; });
  drag($('#split-preview'), (e) => { const r = $('#blockview').getBoundingClientRect(); let p = (r.right - e.clientX) / r.width * 100; p = clamp(p, 0, 80); if (p * r.width / 100 < 140) p = 0; S.preview = Math.round(p * 10) / 10; if (p) last.preview = S.preview; });
  $('#split-bottom').ondblclick = () => { S.bottom = S.bottom > 34 ? 34 : last.bottom; apply(); save(); };
  $('#split-side').ondblclick = () => { S.side = S.side ? 0 : last.side; apply(); save(); };
  $('#split-preview').ondblclick = () => { S.preview = S.preview ? 0 : last.preview; apply(); save(); };
  // ปุ่ม ▾ / ▴ เดิม และการเปิดแผงจากที่อื่น ใช้ค่าเดียวกัน
  $('#btn-bottom-toggle').onclick = () => { S.bottom = S.bottom > 34 ? 34 : last.bottom; apply(); save(); };
  bindSplits.openBottom = () => { if (S.bottom <= 34) { S.bottom = last.bottom; apply(); save(); } };
  apply();
}
function showPanel(name) {
  document.querySelectorAll('.btab').forEach((b) => b.classList.toggle('active', b.dataset.panel === name));
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('active', p.id === 'panel-' + name));
  if (bindSplits.openBottom) bindSplits.openBottom();
  $('#btn-serial').classList.toggle('active', name === 'serial');
}

// ====================================================================== output log + progress
function log(text, kind = 'out') {
  const el = $('#log');
  const span = document.createElement('span');
  const t = stripAnsi(text);
  span.className = kind === 'err' ? (/(error|ผิดพลาด|failed)/i.test(t) ? 'err' : '') : kind === 'info' ? 'info' : kind === 'ok' ? 'ok' : '';
  span.textContent = t;
  el.appendChild(span);
  while (el.childNodes.length > 3000) el.removeChild(el.firstChild);
  el.scrollTop = el.scrollHeight;
}
function onLog({ text, kind }) {
  log(text, kind);
  const t = stripAnsi(text);
  if (/Resetting|Converting to uf2|Scanning for RP2040|Flashing|Wrote \d+ bytes|กำลังอัปโหลด|คัดลอกไฟล์/.test(t)) {
    const stage = /Wrote \d+ bytes/.test(t) ? 'เขียนลงบอร์ดเสร็จ' : /Flashing|คัดลอก/.test(t) ? 'กำลังเขียนลงบอร์ด…' : /Resetting/.test(t) ? 'กำลังรีเซ็ตบอร์ด…' : 'กำลังอัปโหลด…';
    progress('run', stage, /Wrote|Flashing/.test(t) ? 92 : 75);
  }
}
let progTimer = null;
function progress(state, text, pct) {
  const p = $('#progress');
  p.className = 'progress' + (state === 'err' ? ' err' : state === 'done' ? ' done' : '');
  $('#progress-text').textContent = text || '';
  const st = $('#st-progress'); st.textContent = text || ''; st.style.color = state === 'err' ? 'var(--red)' : state === 'done' ? 'var(--green)' : 'var(--amber)';
  if (progTimer) { clearInterval(progTimer); progTimer = null; }
  if (state === 'run') $('#progress-bar').style.width = (pct || 5) + '%';
  else if (state === 'est') {
    const t0 = Date.now(); const est = pct; const cap = text && /อัปโหลด/.test(text) ? 60 : 92;
    $('#progress-bar').style.width = '3%';
    progTimer = setInterval(() => {
      const f = Math.min(cap, 3 + (cap - 3) * (1 - Math.exp(-(Date.now() - t0) / est * 1.6)));
      $('#progress-bar').style.width = f + '%';
    }, 200);
  } else $('#progress-bar').style.width = state === 'idle' ? '0' : '100%';
  if (state === 'done' || state === 'err') setTimeout(() => { if (!busy) { p.className = 'progress'; $('#progress-bar').style.width = '0'; } }, 4000);
}
function setBusy(b) {
  busy = b;
  $('#btn-compile').disabled = b; $('#btn-upload').disabled = b;
}

// ====================================================================== compile / upload
async function compile() {
  if (busy || !sketch) return;
  if (window.ide.web) return webOnly(false);
  setBusy(true); showPanel('output');
  $('#log').innerHTML = '';
  const est = +(localStorage.getItem('est:' + sketch.name) || 25000);
  progress('est', 'กำลังตรวจโค้ด…', est);
  boardNotes();
  const r = await window.ide.compile({ ...payload(), board });
  setBusy(false);
  if (r.busy) return;
  if (r.code === 0) localStorage.setItem('est:' + sketch.name, r.ms);
  handleResult(r, 'compile');
}
async function upload(custom) {
  if (custom instanceof Event) custom = null;
  if (busy || !sketch) return;
  if (window.ide.web) return webOnly(true);
  const port = chosenPort && boardPorts.find((p) => p.address === chosenPort) ? chosenPort : (boardPorts.find((p) => p.pico) || {}).address;
  if (!port && !uf2Drive) {
    // still compile, then tell how to get into BOOTSEL
    showBootselHelp(true);
  }
  setBusy(true); showPanel('output');
  $('#log').innerHTML = '';
  const reopen = !!serialPort;
  await serialClose();
  const est = +(localStorage.getItem('est:' + sketch.name) || 25000) + 6000;
  progress('est', 'กำลังตรวจโค้ดและอัปโหลด…', est);
  if (!custom) boardNotes();
  const r = await window.ide.upload({ sketch: custom || payload(), port, board });
  setBusy(false);
  if (r.busy) return;
  if (r.stage === 'compile') return handleResult(r, 'compile');
  if (r.code === 0) {
    clearMarkers();
    progress('done', 'อัปโหลดสำเร็จ');
    log(`\nอัปโหลดสำเร็จ (${r.via})\n`, 'ok');
    setCards(`<div class="ok-card"><h3>อัปโหลดสำเร็จ</h3><p>โปรแกรมถูกเขียนลงบอร์ดแล้ว (${esc(r.via)}) บอร์ดเริ่มทำงานทันที</p></div>`, 'good', 'สำเร็จ');
    if (custom) Dash.clear();
    if (custom || reopen || $('#panel-serial').classList.contains('active') || !$('#dash').hidden) setTimeout(() => serialOpen(true), 1800);
    if (custom) setTimeout(() => sideTab('dash'), 100);
    return;
  }
  progress('err', 'อัปโหลดไม่สำเร็จ');
  if (r.noBoard) { showBootselHelp(); return; }
  if (r.wrongBoard) {
    setCards(`<div class="help"><h3>บอร์ดที่เสียบไม่ใช่ ${BOARDS[board].name}</h3><p>เลือกบอร์ดให้ตรงกับที่เสียบอยู่ (ช่องเลือกบอร์ดที่แถบด้านบน) แล้วกดอัปโหลดอีกครั้ง</p></div>`, 'bad', 'เลือกบอร์ดผิด');
    return;
  }
  const errs = window.ThaiErrors.parse((r.out || '') + '\n' + (r.err || ''));
  renderErrors(errs.length ? errs : [{ severity: 'error', file: null, line: 0, title: 'อัปโหลดไม่สำเร็จ', explain: 'ดูข้อความต้นฉบับด้านล่าง หรือใช้วิธี BOOTSEL (เมนู ช่วยเหลือ)', raw: [stripAnsi(r.err || '').trim().split('\n').slice(-6).join('\n')], tool: true }]);
}
// ฉบับเว็บ: ตรวจโค้ดและอัปโหลดต้องใช้โปรแกรมบนเครื่อง (arduino-cli)
function webDownload() { if (sketch) window.ide.download({ ...payload(), blocks: sketch.blocks }).then(() => log('ดาวน์โหลดแล้ว: ' + sketch.name + '\n', 'ok')).catch((e) => log('ดาวน์โหลดไม่ได้: ' + (e.message || e) + '\n', 'err')); }
function webOnly(isUpload) {
  setCards(`<div class="help"><h3>${isUpload ? 'อัปโหลดลงบอร์ด' : 'ตรวจโค้ด'} ใช้ได้ในโปรแกรมบนเครื่อง</h3>
  <p>ฉบับเว็บเขียนบล็อก/โค้ด C และทดลองใน <b>จำลอง 3D</b> ได้ครบ แต่การแปลงโค้ดและเขียนลงบอร์ดต้องใช้ Alternative IDE บน Windows</p>
  <ol><li>กด <b>ดาวน์โหลดลงเครื่อง</b> จะได้ไฟล์ .zip (หรือ .ino)</li><li>เปิด Alternative IDE บนเครื่อง → ไฟล์ → เปิด… เลือกไฟล์ .ino ที่แตกออกมา</li><li>กด อัปโหลดลงบอร์ด</li></ol>
  <p><button class="btn primary" id="web-dl">ดาวน์โหลดลงเครื่อง</button> <button class="btn" id="web-sim">ลองใน จำลอง 3D</button></p></div>`, '', '');
  $('#web-dl').onclick = webDownload;
  $('#web-sim').onclick = () => { if (!simOpen) toggleSim(); };
}
function handleResult(r, what) {
  const text = stripAnsi((r.out || '') + '\n' + (r.err || ''));
  if (r.code === 0) {
    clearMarkers();
    progress('done', 'โค้ดถูกต้อง');
    const m = text.match(/Sketch uses (\d+) bytes \((\d+)%\)/);
    const g = text.match(/Global variables use (\d+) bytes \((\d+)%\)/);
    log(`\nตรวจโค้ดผ่าน ใช้เวลา ${(r.ms / 1000).toFixed(1)} วินาที\n`, 'ok');
    const warn = window.ThaiErrors.parse(text).filter((e) => e.severity === 'warning');
    let html = `<div class="ok-card"><h3>โค้ดถูกต้อง พร้อมอัปโหลด</h3><p>ไม่พบข้อผิดพลาด (${(r.ms / 1000).toFixed(1)} วินาที)</p>` +
      (m ? `<p style="margin-top:8px">หน่วยความจำโปรแกรม ${(+m[1] / 1024).toFixed(1)} KB (${m[2]}%)</p><div class="meter"><i style="width:${Math.max(2, m[2])}%"></i></div>` : '') +
      (g ? `<p style="margin-top:6px">RAM ${(+g[1] / 1024).toFixed(1)} KB (${g[2]}%)</p><div class="meter"><i style="width:${Math.max(2, g[2])}%"></i></div>` : '') + '</div>';
    lastErrors = warn;
    setCards(html + warn.map(cardHtml).join(''), 'good', warn.length ? `คำเตือน ${warn.length}` : 'ผ่าน');
    bindCards(warn); setMarkers(warn); renderTabs();
    return;
  }
  progress('err', 'พบจุดผิด');
  let errs = window.ThaiErrors.parse(text);
  if (!errs.length) errs = [{ severity: 'error', file: null, line: 0, title: 'ตรวจโค้ดไม่ผ่าน', explain: 'ดูข้อความต้นฉบับด้านล่าง', raw: text.trim().split('\n').slice(-8), tool: true }];
  renderErrors(errs);
}
function renderErrors(errs) {
  lastErrors = errs;
  const n = errs.filter((e) => e.severity === 'error').length;
  setCards(errs.map(cardHtml).join(''), 'bad', n ? `ผิด ${n} จุด` : '');
  bindCards(errs);
  setMarkers(errs);
  renderTabs();
  const first = errs.find((e) => e.line && sketch.files.some((f) => f.name === e.file));
  if (first) jumpTo(first);
}
function cardHtml(e, i) {
  const loc = e.line ? `<span class="card-loc">${esc(e.file || '')} · <b>บรรทัด ${e.line}</b></span>` : '';
  return `<div class="card ${e.severity === 'warning' ? 'warn' : ''}" data-i="${i}">
    <div class="card-top"><span class="card-badge">${e.severity === 'warning' ? 'คำเตือน' : 'ผิด'}</span>${loc}</div>
    <h3>${esc(e.title)}</h3><p>${e.explain}</p>
    <details ${e.known ? '' : 'open'}><summary>ข้อความต้นฉบับจากคอมไพเลอร์</summary><div class="raw">${esc((e.raw || []).join('\n').replace(/^.*?[\\/]([^\\/]+:\d+)/gm, '$1'))}</div></details>
  </div>`;
}
function bindCards(errs) {
  document.querySelectorAll('.card').forEach((c) => {
    c.onclick = (ev) => { if (ev.target.closest('details')) return; const e = errs[+c.dataset.i]; if (e) jumpTo(e); };
  });
}
function setCards(html, cls, count) {
  sideTab('cards');
  $('#cards').innerHTML = html;
  const c = $('#err-count'); c.textContent = count || ''; c.className = 'count ' + (cls || '');
}
function showEmpty() {
  lastErrors = [];
  setCards(`<div class="empty"><div class="empty-icon">✓</div><p>กด <b>ตรวจโค้ด</b> เพื่อดูว่าโปรแกรมถูกต้องไหม<br>ถ้ามีจุดผิด จะแสดงคำอธิบายภาษาไทยที่นี่</p></div>`, '', '');
}
function jumpTo(e) {
  if (!e.line) return;
  const i = sketch.files.findIndex((f) => f.name === e.file);
  if (i < 0) return;
  if (blockMode()) { preview.revealLineInCenter(e.line); preview.setPosition({ lineNumber: e.line, column: e.col || 1 }); return; }
  if (i !== active) showTab(i);
  editor.revealLineInCenter(e.line);
  editor.setPosition({ lineNumber: e.line, column: e.col || 1 });
  editor.focus();
}
let decos = null;
function clearMarkers() {
  if (!sketch) return;
  sketch.files.forEach((f) => monaco.editor.setModelMarkers(f.model, 'gcc', []));
  if (decos) decos.clear();
}
function setMarkers(errs) {
  clearMarkers();
  for (const f of sketch.files) {
    const mine = errs.filter((e) => e.file === f.name && e.line);
    monaco.editor.setModelMarkers(f.model, 'gcc', mine.map((e) => {
      const lineLen = f.model.getLineMaxColumn(Math.min(e.line, f.model.getLineCount()));
      return { severity: e.severity === 'warning' ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Error, message: e.title + '\n' + e.explain.replace(/<[^>]+>/g, ''), startLineNumber: e.line, endLineNumber: e.line, startColumn: Math.min(e.col || 1, lineLen - 1) || 1, endColumn: lineLen };
    }));
  }
}

// ====================================================================== board ports
// RAPTOR 2350B ใช้หมายเลข USB ของตัวเอง (2E8A:F00F) บอร์ดอื่นที่เป็น Pico แสดงเป็น RAPTOR X4 เหมือนเดิม
const portName = (p) => (p.pid === '0xf00f' || p.pid === '0xf10f' ? BOARDS['2350b'].name : BOARDS.x4.name);
function onPorts({ ports, uf2, uf2Board: ub }) {
  boardPorts = ports || []; uf2Drive = uf2; uf2Board = ub || null;
  const chip = board === 'x4' ? 'Raspberry Pi Pico (RP2040)' : `${BOARDS[board].name} (${BOARDS[board].chip})`;
  const pico = boardPorts.filter((p) => p.pico);
  const b = $('#board');
  let port = chosenPort && boardPorts.find((p) => p.address === chosenPort);
  if (!port) port = pico[0];
  if (port) {
    b.className = 'board ok';
    $('#board-text').textContent = (port.pico ? portName(port) : 'พอร์ต') + ' · ' + port.address;
    $('#st-board').textContent = `${chip} · ${port.address}`;
  } else if (uf2) {
    b.className = 'board boot';
    $('#board-text').textContent = `โหมด BOOTSEL · ${uf2.replace('\\', '')}`;
    $('#st-board').textContent = `บอร์ดอยู่ในโหมด BOOTSEL (ไดรฟ์ ${BOARDS[uf2Board || board].drive})`;
  } else {
    b.className = 'board';
    $('#board-text').textContent = 'ไม่พบบอร์ด';
    $('#st-board').textContent = `${chip} · ยังไม่เสียบบอร์ด`;
  }
}
function choosePort() {
  if (!boardPorts.length) return showBootselHelp();
  const rows = boardPorts.map((p) => `<button class="mi" data-a="${esc(p.address)}"><span>${esc(p.address)}</span><span class="k">${p.pico ? portName(p) + (portName(p) === BOARDS.x4.name ? ' / Pico' : '') : esc(p.label || '')}</span></button>`).join('');
  modal('เลือกพอร์ตของบอร์ด', `<div>${rows}</div><p style="color:var(--dim);font-size:12.5px">บอร์ด RAPTOR X4 จะแสดงเป็น "RAPTOR X4 / Pico" (USB VID 2E8A) บอร์ด RAPTOR 2350B จะแสดงเป็น "RAPTOR 2350B" หลังอัปโหลดโปรแกรมครั้งแรก</p>`, [['ปิด', closeModal]]);
  document.querySelectorAll('#modal-body .mi').forEach((b) => { b.onclick = () => { chosenPort = b.dataset.a; closeModal(); onPorts({ ports: boardPorts, uf2: uf2Drive, uf2Board }); }; });
}
function currentPort() {
  const p = chosenPort && boardPorts.find((x) => x.address === chosenPort);
  return p ? p.address : (boardPorts.find((x) => x.pico) || {}).address;
}

// ====================================================================== Serial Monitor (Web Serial)
let serialPort = null, serialReader = null, serialClosing = false;
function toggleSerial() {
  if ($('#panel-serial').classList.contains('active') && !$('#bottom').classList.contains('min')) { showPanel('output'); return; }
  showPanel('serial');
  if (!serialPort) serialOpen(true);
  $('#serial-in').focus();
}
function serialState(text, on) {
  const s = $('#serial-state'); s.textContent = text; s.className = 'serial-state' + (on ? ' on' : '');
  $('#btn-serial-connect').textContent = on ? 'ตัดการเชื่อมต่อ' : 'เชื่อมต่อ';
}
async function serialOpen(quiet) {
  if (serialPort || busy) return;
  const com = currentPort();
  if (!com) { serialState('ไม่พบบอร์ด', false); if (!quiet) showBootselHelp(); return; }
  try {
    await window.ide.serialWant(com);
    const port = await navigator.serial.requestPort();
    await port.open({ baudRate: +$('#serial-baud').value });
    serialPort = port;
    serialState(`เชื่อมต่อ ${com} · ${$('#serial-baud').value}`, true);
    readLoop(port);
  } catch (e) {
    serialPort = null;
    const busyPort = /busy|denied|Failed to open/i.test(String(e));
    serialState(busyPort ? 'พอร์ตถูกใช้อยู่' : 'เชื่อมต่อไม่ได้', false);
    if (!quiet) appendSerial(`\n[เชื่อมต่อ ${com} ไม่ได้: ${busyPort ? 'มีโปรแกรมอื่นเปิดพอร์ตนี้อยู่' : e.message}]\n`);
  }
}
async function readLoop(port) {
  const dec = new TextDecoder();
  while (port.readable && serialPort === port) {
    serialReader = port.readable.getReader();
    try {
      for (;;) {
        const { value, done } = await serialReader.read();
        if (done) break;
        appendSerial(dec.decode(value, { stream: true }));
      }
    } catch (e) { if (!serialClosing) appendSerial('\n[การเชื่อมต่อหลุด — บอร์ดถูกถอดหรือรีเซ็ต]\n'); break; }
    finally { try { serialReader.releaseLock(); } catch (_) {} }
  }
  if (serialPort === port && !serialClosing) { try { await port.close(); } catch (_) {} serialPort = null; serialState('ยังไม่เชื่อมต่อ', false); }
}
async function serialClose() {
  if (!serialPort) return;
  serialClosing = true;
  const p = serialPort;
  try { if (serialReader) await serialReader.cancel(); } catch (_) {}
  try { await p.close(); } catch (_) {}
  serialPort = null; serialClosing = false;
  serialState('ยังไม่เชื่อมต่อ', false);
}
let serialBuf = '';
let lineBuf = '';
function appendSerial(t) {
  const el = $('#serial-out');
  lineBuf += t;
  let out = '', i;
  while ((i = lineBuf.indexOf('\n')) >= 0) {
    const line = lineBuf.slice(0, i + 1); lineBuf = lineBuf.slice(i + 1);
    if (!(line[0] === '@' && Dash.feed(line.trim()))) out += line;
  }
  if (lineBuf && lineBuf[0] !== '@') { out += lineBuf; lineBuf = ''; }
  if (!out) return;
  serialBuf += out;
  if (serialBuf.length > 200000) serialBuf = serialBuf.slice(-150000);
  el.textContent = serialBuf;
  if ($('#serial-autoscroll').checked) el.scrollTop = el.scrollHeight;
}
async function serialSend() {
  const inp = $('#serial-in');
  if (!serialPort || !serialPort.writable) { appendSerial('\n[ยังไม่ได้เชื่อมต่อ]\n'); return; }
  const eol = $('#serial-eol').value.replace('\\r', '\r').replace('\\n', '\n');
  const w = serialPort.writable.getWriter();
  await w.write(new TextEncoder().encode(inp.value + eol));
  w.releaseLock();
  inp.value = '';
}

// ====================================================================== dialogs
function modal(title, body, actions) {
  $('#modal-title').textContent = title;
  $('#modal-body').innerHTML = body;
  const a = $('#modal-actions'); a.innerHTML = '';
  actions.forEach(([label, fn, primary]) => { const b = document.createElement('button'); b.className = 'btn' + (primary ? ' primary' : ''); b.textContent = label; b.onclick = fn; a.appendChild(b); });
  $('#modal').hidden = false;
}
function closeModal() { $('#modal').hidden = true; }
function alertBox(title, html) { modal(title, `<p>${html}</p>`, [['ตกลง', closeModal, true]]); }
function prompt(title, label, value) {
  return new Promise((res) => {
    modal(title, `<p>${label}</p><input type="text" id="prompt-in" value="${esc(value)}">`, [['ยกเลิก', () => { closeModal(); res(null); }], ['ตกลง', () => { const v = $('#prompt-in').value; closeModal(); res(v); }, true]]);
    const i = $('#prompt-in'); i.focus(); i.select();
    i.onkeydown = (e) => { if (e.key === 'Enter') { const v = i.value; closeModal(); res(v); } };
  });
}
function showBootselHelp(beforeUpload) {
  const html = `<div class="help"><h3>${beforeUpload ? 'ยังไม่พบบอร์ด' : 'ไม่พบบอร์ด / อัปโหลดไม่ได้'}</h3>
  <ol>
    <li>เสียบสาย USB-C ให้แน่น (สายต้องส่งข้อมูลได้ ไม่ใช่สายชาร์จอย่างเดียว)</li>
    <li>ถ้ายังไม่เจอ: <b>กดปุ่ม BOOT ค้างไว้</b> แล้วกด <b>RESET</b> หนึ่งครั้ง จากนั้นปล่อย BOOT</li>
    <li>จะมีไดรฟ์ชื่อ <b>${BOARDS[board].drive}</b> ขึ้นมา และมุมขวาบนจะเป็น "โหมด BOOTSEL"</li>
    <li>กด <b>อัปโหลดลงบอร์ด</b> อีกครั้ง โปรแกรมจะคัดลอกไฟล์ให้เอง</li>
  </ol>
  <p style="margin-top:8px;color:var(--muted);font-size:13px">หรือลากไฟล์ <code>.uf2</code> ไปวางในไดรฟ์ ${BOARDS[board].drive} เอง ไฟล์อยู่ที่โฟลเดอร์ build หลังกดตรวจโค้ด</p></div>`;
  if (beforeUpload) { log('ยังไม่พบบอร์ด: จะตรวจโค้ดก่อน แล้วลองหาไดรฟ์ ' + BOARDS[board].drive + '\n', 'info'); return; }
  setCards(html, 'bad', 'ไม่พบบอร์ด');
}
function showKeys() {
  const k = [['Ctrl+R', 'ตรวจโค้ด'], ['Ctrl+U', 'อัปโหลดลงบอร์ด'], ['Ctrl+S', 'บันทึก'], ['Ctrl+Shift+S', 'บันทึกเป็น'], ['Ctrl+O', 'เปิด'], ['Ctrl+N', 'สร้างใหม่'], ['Ctrl+F', 'ค้นหา'], ['Ctrl+H', 'ค้นหาและแทนที่'], ['Ctrl+/', 'คอมเมนต์'], ['Ctrl+Space', 'แสดงคำสั่งที่ใช้ได้'], ['Ctrl+Shift+M', 'Serial Monitor'], ['Ctrl+= / Ctrl+-', 'ขยาย/ย่อตัวอักษร']];
  modal('ปุ่มลัด', '<table style="width:100%;border-collapse:collapse">' + k.map(([a, b]) => `<tr><td style="padding:4px 0"><span class="kbd">${a}</span></td><td>${b}</td></tr>`).join('') + '</table>', [['ปิด', closeModal, true]]);
}
function showCommands() {
  const groups = {};
  for (const [sig, doc, g] of window.RX4_COMMANDS) (groups[g] = groups[g] || []).push([sig, doc]);
  const html = Object.entries(groups).map(([g, l]) => `<h3 style="color:var(--amber);font-size:14px;margin:14px 0 4px">${esc(g)}</h3>` + l.map(([s, d]) => `<div style="margin:3px 0"><code>${esc(s.replace(/^\S+\s+/, ''))}</code> ${esc(d)}</div>`).join('')).join('');
  const diff = board === '2350b' ? '<p style="margin:0 0 8px"><b>บน RAPTOR 2350B</b> ใช้คำสั่งชุดนี้ได้เหมือนกัน ต่างกันที่: เซนเซอร์มี A0–A11, เซอร์โวมี S1–S6 (ไม่มี S0), อัลตราโซนิกเสียบ A10 (trig) กับ A11 (echo)<br>คำสั่งของไลบรารี <code>RaptorX42350B.h</code> ดูได้จากเมนู ตัวอย่าง → โค้ด C · RAPTOR 2350B</p>' : '';
  modal('รายการคำสั่ง RaptorX4', `<div style="max-height:60vh;overflow:auto;font-size:13px">${diff}${html}</div>`, [['ปิด', closeModal, true]]);
}

// ====================================================================== blocks mode
function initBlocks() {
  ws = Blockly.inject($('#blockly'), {
    toolbox: window.RX4Blocks.TOOLBOX, theme: window.RX4Blocks.THEME, renderer: 'zelos',
    media: 'vendor/blockly/media/', trashcan: true, sounds: false,
    grid: { spacing: 24, length: 2, colour: '#262a31', snap: true },
    zoom: { controls: true, wheel: true, startScale: 0.85, maxScale: 2, minScale: 0.4 },
    move: { scrollbars: true, drag: true, wheel: false },
  });
  ws.addChangeListener(Blockly.Events.disableOrphans);
  ws.addChangeListener((e) => { if (!e.isUiEvent && !regenLock) regen(); });
  preview = monaco.editor.create($('#preview'), {
    theme: 'alt-dark', readOnly: true, automaticLayout: true, minimap: { enabled: false }, fontSize: 13,
    fontFamily: "'IBM Plex Mono', Consolas, 'IBM Plex Sans Thai', monospace", lineNumbers: 'on', scrollBeyondLastLine: false,
    renderLineHighlight: 'none', glyphMargin: false, folding: false, padding: { top: 6 },
  });
  document.querySelectorAll('.mode-btn').forEach((b) => { b.onclick = () => switchMode(b.dataset.mode); });
}
function loadWorkspace(json, layout) {
  regenLock = true;
  try { ws.clear(); Blockly.serialization.workspaces.load(JSON.parse(json), ws); if (layout) window.RX4Blocks.layoutTops(ws); }
  catch (e) { log('อ่านไฟล์บล็อกไม่ได้: ' + e.message + '\n', 'err'); }
  regenLock = false;
  regen(true);
  Blockly.svgResize(ws);
  ws.zoomToFit();
  if (ws.scale > 0.9) ws.setScale(0.9);
}
// บล็อกหมวด RAPTOR X4 ใช้ชุดคำสั่งจากตัวอย่าง 11: เพิ่ม/อัปเดตแท็บชุดคำสั่งให้เอง (เอาออกเมื่อเลิกใช้และยังไม่ได้แก้)
function syncSPT(use) {
  const T = window.RX4SPT; if (!T) return;
  const all = { ...T.files, ...(window.RX4Blocks.generate.extraFiles || {}) };
  for (const [name, content] of Object.entries(all)) {
    const i = sketch.files.findIndex((f) => f.name === name);
    if (use && i < 0) {
      const model = monaco.editor.createModel(content, lang(name));
      model.onDidChangeContent(renderTabs);
      sketch.files.push({ name, model, savedVer: -1, spt: true });
      sketch.removed = sketch.removed.filter((r) => r !== name);
    } else if (use && sketch.files[i].model.getValue() !== content) sketch.files[i].model.setValue(content);
    else if (!use && i > 0 && (sketch.files[i].model.getValue() === content || name === 'xRUN.ino')) {
      if (sketch.files[i].savedVer !== -1) sketch.removed.push(name);
      sketch.files[i].model.dispose(); sketch.files.splice(i, 1);
    }
  }
}
function regen(initial) {
  if (!blockMode()) return;
  const code = window.RX4Blocks.generate(ws);
  const m = sketch.files[0].model;
  if (m.getValue() !== code) m.setValue(code);
  syncSPT(window.RX4Blocks.generate.usesSPT);
  const json = JSON.stringify(Blockly.serialization.workspaces.save(ws));
  if (initial && sketch.savedBlocks !== undefined) sketch.savedBlocks = json;
  sketch.blocks = json;
  renderTabs();
}
function applyMode() {
  const bm = blockMode();
  $('#blockview').hidden = !bm || simOpen;
  $('#editor').style.display = bm || simOpen ? 'none' : '';
  $('#tabs').style.display = bm || simOpen ? 'none' : '';
  $('#simview').hidden = !simOpen;
  $('#btn-sim').classList.toggle('active', simOpen);
  if (simApi) simApi.show(simOpen);
  document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', (b.dataset.mode === 'blocks') === bm));
  if (bm) setTimeout(() => Blockly.svgResize(ws), 0);
}
async function switchMode(to) {
  if (!sketch || (to === 'blocks') === blockMode()) return;
  if (to === 'code') {
    sketch.blocks = null;
    applyMode(); showTab(0);
    log('เปลี่ยนเป็นโค้ด C แล้ว — กดสลับกลับเป็นบล็อกได้ทุกเมื่อ ค่าที่แก้ในโค้ดจะตามไปด้วย\n', 'ok');
    return;
  }
  // โค้ด C → บล็อก: แปลงคำสั่งที่รู้จักเป็นบล็อก ส่วนที่เหลือเก็บไว้ในบล็อก "โค้ด C"
  let res;
  try { res = window.RX4Blocks.fromC(sketch.files.map((f) => ({ name: f.name, text: f.model.getValue(), edited: isDirty(f) }))); }
  catch (e) { log('แปลงโค้ดเป็นบล็อกไม่ได้: ' + (e.message || e) + '\n', 'err'); return; }
  if (res.notes.length || res.raw) {
    const detail = [res.raw ? `มี ${res.raw} คำสั่งที่ไม่มีบล็อกตรงกัน จะอยู่ในบล็อก "โค้ด C" (แก้ข้อความในบล็อกได้)` : '', ...res.notes].filter(Boolean).join('\n');
    const r = await (window.__testConfirm || window.ide.confirm)({ message: 'สลับเป็นบล็อก?', detail, buttons: ['สลับเป็นบล็อก', 'ยกเลิก'] });
    if (r !== 0) return;
  }
  const json = JSON.stringify(res.json);
  sketch.blocks = json;
  applyMode();
  loadWorkspace(json, true);
  log(`สลับเป็นบล็อกแล้ว: SET ${res.sets} ชุด${res.raw ? `, คำสั่งโค้ด C ${res.raw} บล็อก` : ''}${res.globals ? `, โค้ดระดับไฟล์ ${res.globals} บล็อก` : ''}\n`, 'ok');
}

// ====================================================================== side panel: results / live values
function sideTab(name) {
  document.querySelectorAll('.stab').forEach((b) => b.classList.toggle('active', b.dataset.side === name));
  $('#cards').hidden = name !== 'cards';
  $('#dash').hidden = name !== 'dash';
  if (name === 'dash' && !serialPort && !busy && !simOpen) serialOpen(true);
}
function initSide() {
  document.querySelectorAll('.stab').forEach((b) => { b.onclick = () => sideTab(b.dataset.side); });
  const up = Dash.mount($('#dash'), async (cmd) => {
    if (simOpen && sim && (!serialPort || !serialPort.writable)) { sim.direct(cmd); return; }
    if (!serialPort || !serialPort.writable) return;
    const w = serialPort.writable.getWriter();
    try { await w.write(new TextEncoder().encode(cmd + '\n')); } finally { w.releaseLock(); }
  });
  up.onclick = async () => {
    const content = await (await fetch('dash/AltDash/AltDash.ino')).text();
    upload({ name: 'AltDash', files: [{ name: 'AltDash.ino', content }] });
  };
}

// ====================================================================== 3D simulator (phase 3)
var simOpen = false, sim = null, simApi = null, simSerialShown = false;
function whenSimView() {
  return window.SimView ? Promise.resolve() : new Promise((r) => window.addEventListener('simview-ready', r, { once: true }));
}
async function toggleSim() {
  if (simOpen) { simOpen = false; if (sim) sim.stop(); applyMode(); if (blockMode()) setTimeout(() => Blockly.svgResize(ws), 0); return; }
  simOpen = true;
  applyMode();
  if (!sim) {
    sim = window.RX4Sim.createSim({ field: 'track' });
    // รวมบรรทัด serial แล้วแสดงทีละเฟรม (โปรแกรมที่พิมพ์ถี่ ๆ จะไม่ทำให้หน้าจอค้าง)
    let simSerQ = [], simSerT = 0;
    sim.on('serial', (line) => {
      if (!simSerialShown && line[0] !== '@') { simSerialShown = true; showPanel('serial'); }
      simSerQ.push(line);
      if (simSerQ.length > 400) simSerQ.splice(0, simSerQ.length - 300);
      if (!simSerT) simSerT = setTimeout(() => { simSerT = 0; const q = simSerQ; simSerQ = []; appendSerial(q.join('\n') + '\n'); }, 100);
    });
    await whenSimView();
    simApi = window.SimView.mount($('#simview'), sim);
    simApi.onRun = runSim;
    simApi.show(true);
  }
}
// รวมไฟล์ของโปรแกรม: ไฟล์ .ino หลักก่อน แล้วไฟล์อื่น (ตัด #include "ไฟล์ในโปรแกรม" ออก)
function sketchSource() {
  if (blockMode()) regen();
  const local = new Set(sketch.files.map((f) => f.name));
  const fix = (t) => t.replace(/^[ \t]*#[ \t]*include[ \t]*"([^"]+)".*$/gm, (m, f) => (local.has(f) ? '' : m));
  const ordered = [...sketch.files.filter((f) => /\.h(pp)?$/i.test(f.name)), sketch.files[0], ...sketch.files.slice(1).filter((f) => !/\.h(pp)?$/i.test(f.name))];
  return ordered.map((f) => fix(f.model.getValue())).join('\n');
}
async function runSim() {
  if (!sketch || !sim) return;
  simApi.message('');
  simSerialShown = false;
  const src = sketchSource();
  const p = sim.run(src);
  await new Promise((r) => setTimeout(r, 0));
  const skipped = sim.S.skipped || [];
  if (sim.S.status !== 'error' && skipped.length) simApi.message('คำสั่งเหล่านี้ไม่มีในตัวจำลอง จึงข้ามไป (บนบอร์ดจริงยังทำงาน): ' + skipped.join(', '), 'warn');
  simApi.snapCam();
  const r = await p;
  if (r && r.error) simApi.message(r.error, 'error');
}
