// =====================================================
// 원자·이온 표상 연구용 웹앱 (v2)
// 문항은 data/data.csv 에서 읽어 옵니다. 이 파일에는 문항 문구를 적지 않습니다.
// 설정(서버 주소, 파일 위치, 캔버스 크기)은 js/config.js 에 있습니다.
// =====================================================

const CFG = window.APP_CONFIG;
const CANVAS_W = CFG.CANVAS_WIDTH;
const CANVAS_H = CFG.CANVAS_HEIGHT;

// ===== 1. 상태 =====
const state = {
  items: [], // data.csv 의 사용 문항 (enabled=TRUE)
  basic: [], // section=basic
  flow: [], // section=pre, main (화면 순서)
  index: 0, // flow 안에서 현재 위치
  responseId: '', // 응답 코드 (자동). 연구용 참여자코드(P001 등)는 연구책임자가 따로 부여
  startedAt: '',
  answers: {}, // id → { choice, text, symbols: [], image }
  submitted: false,
};

// ===== 2. 화면 요소 =====
const $ = (id) => document.getElementById(id);
const el = {
  consentCheck: $('consentCheck'),
  doneContact: $('doneContact'),
  screens: { start: $('screenStart'), task: $('screenTask'), done: $('screenDone') },
  basicFields: $('basicFields'),
  startError: $('startError'),
  btnStart: $('btnStart'),
  chipLabel: $('chipLabel'),
  chipProgress: $('chipProgress'),
  instructionText: $('instructionText'),
  stimulusBox: $('stimulusBox'),
  stimulusImg: $('stimulusImg'),
  choiceBox: $('choiceBox'),
  choiceOptions: $('choiceOptions'),
  canvasBox: $('canvasBox'),
  bgCanvas: $('bgCanvas'),
  drawCanvas: $('drawCanvas'),
  toolPen: $('toolPen'),
  toolStamp: $('toolStamp'),
  toolEraser: $('toolEraser'),
  btnUndo: $('btnUndo'),
  btnClearAll: $('btnClearAll'),
  colorButtons: Array.from(document.querySelectorAll('[data-color]')),
  sizeButtons: Array.from(document.querySelectorAll('[data-size]')),
  symbolBox: $('symbolBox'),
  textBox: $('textBox'),
  textAnswer: $('textAnswer'),
  taskError: $('taskError'),
  btnNext: $('btnNext'),
  doneTitle: $('doneTitle'),
  doneSub: $('doneSub'),
  doneCode: $('doneCode'),
  retryBox: $('retryBox'),
  btnRetry: $('btnRetry'),
  previewGrid: $('previewGrid'),
  toast: $('toast'),
  submitOverlay: $('submitOverlay'),
};

// ===== 3. 작은 도구들 =====
let toastTimer = null;
function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), 1800);
}

function showScreen(name) {
  Object.entries(el.screens).forEach(([k, s]) => s.classList.toggle('active', k === name));
  window.scrollTo(0, 0);
}

function showError(box, msg) {
  box.textContent = msg || '';
  box.hidden = !msg;
}

function escapeHtml(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function splitOptions(s) {
  return String(s || '')
    .split('|')
    .map((x) => x.trim())
    .filter(Boolean);
}

function imagePath(file) {
  return file ? CFG.IMAGE_DIR + file : '';
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('그림을 불러오지 못함: ' + src));
    img.src = src;
  });
}

// 응답 코드: 날짜(YYMMDD) + 영문·숫자 4자리. 헷갈리는 글자(0,O,1,I,L)는 뺌
// 그림 파일 이름과 시트 행을 이어 주는 번호. 연구책임자가 참여자코드를 줄 때 대응표에 씀
function makeResponseId() {
  const d = new Date();
  const ymd =
    String(d.getFullYear()).slice(2) +
    String(d.getMonth() + 1).padStart(2, '0') +
    String(d.getDate()).padStart(2, '0');
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const rand = new Uint32Array(4);
  crypto.getRandomValues(rand);
  const tail = Array.from(rand, (n) => chars[n % chars.length]).join('');
  return `${ymd}-${tail}`;
}

// ===== 4. CSV 읽기 =====
// 큰따옴표로 감싼 칸(쉼표·줄바꿈 포함)을 처리하는 작은 CSV 해석기
function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const header = rows.shift().map((h) => h.trim());
  return rows
    .filter((r) => r.some((c) => c.trim() !== ''))
    .map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] || '').trim()])));
}

async function loadQuestions() {
  const res = await fetch(CFG.QUESTIONS_CSV, { cache: 'no-store' });
  if (!res.ok) throw new Error('문항 파일을 읽지 못함 (' + res.status + ')');
  const rows = parseCsv(await res.text());
  const items = rows.filter((r) => r.enabled.toUpperCase() === 'TRUE');
  if (!items.length) throw new Error('사용할 문항이 없음');
  return items;
}

// ===== 5. 그림판 =====
// 그림판 내부 크기는 기기와 관계없이 1280×720으로 고정 → 저장 그림 크기가 모두 같음
const ctxBg = el.bgCanvas.getContext('2d');
const ctx = el.drawCanvas.getContext('2d');
[el.bgCanvas, el.drawCanvas].forEach((c) => {
  c.width = CANVAS_W;
  c.height = CANVAS_H;
});

// 굵기 3단계: 펜 선 굵기, 지우개 굵기, 입자(원) 반지름 (단위: 1280×720 그림판 기준 픽셀)
const SIZES = {
  small: { pen: 3, eraser: 16, stamp: 12 },
  medium: { pen: 6, eraser: 30, stamp: 20 },
  large: { pen: 12, eraser: 56, stamp: 30 },
};

const drawing = {
  tool: 'pen', // 'pen' | 'stamp' | 'eraser'
  color: '#111827',
  size: 'medium',
  isDown: false,
  pointerId: null,
  current: null, // 그리는 중인 선
  // 작업 기록. 되돌리기는 마지막 작업을 빼고 처음부터 다시 그림
  // { type: 'stroke', erase, color, width, points } / { type: 'stamp', color, r, x, y } / { type: 'clear' }
  ops: [],
};
const MAX_OPS = 2000; // 기록이 지나치게 길어지지 않게 (넘으면 가장 오래된 것부터 되돌리기 불가)

function drawBackground(img) {
  ctxBg.fillStyle = '#ffffff';
  ctxBg.fillRect(0, 0, CANVAS_W, CANVAS_H);
  if (img) ctxBg.drawImage(img, 0, 0, CANVAS_W, CANVAS_H);
}

function pointFromEvent(e) {
  const rect = el.drawCanvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) * CANVAS_W) / rect.width,
    y: ((e.clientY - rect.top) * CANVAS_H) / rect.height,
  };
}

// --- 작업 하나를 그림판에 그리기 ---
function paintSegment(op, from, to) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = op.erase ? 'destination-out' : 'source-over';
  ctx.strokeStyle = op.color;
  ctx.lineWidth = op.width;
  ctx.beginPath();
  ctx.moveTo(from[0], from[1]);
  ctx.lineTo(to[0] + 0.01, to[1] + 0.01);
  ctx.stroke();
  ctx.restore();
}

function paintStamp(op) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.beginPath();
  ctx.arc(op.x, op.y, op.r, 0, Math.PI * 2);
  ctx.fillStyle = op.color;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; // 노랑처럼 옅은 색도 경계가 보이게
  ctx.stroke();
  ctx.restore();
}

function paintOp(op) {
  if (op.type === 'clear') ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  else if (op.type === 'stamp') paintStamp(op);
  else if (op.type === 'stroke') {
    const pts = op.points;
    for (let i = 0; i < pts.length; i++) paintSegment(op, pts[Math.max(0, i - 1)], pts[i]);
  }
}

function redrawAll() {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  drawing.ops.forEach(paintOp);
}

function pushOp(op) {
  drawing.ops.push(op);
  if (drawing.ops.length > MAX_OPS) drawing.ops.shift();
  updateUndoButton();
}

function updateUndoButton() {
  el.btnUndo.disabled = drawing.ops.length === 0;
}

// 새 문항을 시작할 때 그림판과 기록을 비움
function clearDrawing() {
  drawing.ops = [];
  drawing.current = null;
  drawing.isDown = false;
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  updateUndoButton();
}

// --- 손가락·펜 입력 ---
el.drawCanvas.addEventListener('pointerdown', (e) => {
  if (drawing.isDown) return; // 두 손가락 동시 입력 무시
  e.preventDefault();
  const p = pointFromEvent(e);
  const sz = SIZES[drawing.size];

  if (drawing.tool === 'stamp') {
    const op = { type: 'stamp', color: drawing.color, r: sz.stamp, x: p.x, y: p.y };
    paintStamp(op);
    pushOp(op);
    return; // 입자는 누른 자리에 하나만 찍음 (끌어도 움직이지 않음)
  }

  drawing.isDown = true;
  drawing.pointerId = e.pointerId;
  el.drawCanvas.setPointerCapture?.(e.pointerId);
  const erase = drawing.tool === 'eraser';
  drawing.current = {
    type: 'stroke',
    erase,
    color: drawing.color,
    width: erase ? sz.eraser : sz.pen,
    points: [[p.x, p.y]],
  };
  paintSegment(drawing.current, [p.x, p.y], [p.x, p.y]);
});

el.drawCanvas.addEventListener('pointermove', (e) => {
  if (!drawing.isDown || e.pointerId !== drawing.pointerId) return;
  e.preventDefault();
  const p = pointFromEvent(e);
  const pts = drawing.current.points;
  const last = pts[pts.length - 1];
  pts.push([p.x, p.y]);
  paintSegment(drawing.current, last, [p.x, p.y]);
});

function endStroke(e) {
  if (!drawing.isDown || (e && e.pointerId !== drawing.pointerId)) return;
  drawing.isDown = false;
  drawing.pointerId = null;
  if (drawing.current) pushOp(drawing.current);
  drawing.current = null;
}
window.addEventListener('pointerup', endStroke);
window.addEventListener('pointercancel', endStroke);

// --- 도구 버튼 ---
function setTool(tool) {
  drawing.tool = tool;
  el.toolPen.classList.toggle('active', tool === 'pen');
  el.toolStamp.classList.toggle('active', tool === 'stamp');
  el.toolEraser.classList.toggle('active', tool === 'eraser');
  el.drawCanvas.dataset.tool = tool;
}
function setColor(color) {
  drawing.color = color;
  el.colorButtons.forEach((b) => b.classList.toggle('active', b.dataset.color === color));
  if (drawing.tool === 'eraser') setTool('pen'); // 지우개 상태에서 색을 고르면 펜으로
}
function setSize(size) {
  drawing.size = size;
  el.sizeButtons.forEach((b) => b.classList.toggle('active', b.dataset.size === size));
}
el.toolPen.addEventListener('click', () => setTool('pen'));
el.toolStamp.addEventListener('click', () => setTool('stamp'));
el.toolEraser.addEventListener('click', () => setTool('eraser'));
el.colorButtons.forEach((b) => b.addEventListener('click', () => setColor(b.dataset.color)));
el.sizeButtons.forEach((b) => b.addEventListener('click', () => setSize(b.dataset.size)));

el.btnUndo.addEventListener('click', () => {
  if (drawing.isDown || !drawing.ops.length) return;
  drawing.ops.pop();
  redrawAll();
  updateUndoButton();
});

// 전체 지우기도 기록에 남겨서, 실수로 눌렀으면 [되돌리기]로 살릴 수 있음
el.btnClearAll.addEventListener('click', () => {
  if (drawing.isDown || !drawing.ops.length) return;
  if (drawing.ops[drawing.ops.length - 1].type === 'clear') return;
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  pushOp({ type: 'clear' });
  showToast('그림을 모두 지웠어요. [되돌리기]로 되살릴 수 있어요');
});

// 그림판에 무언가 그렸는지 확인 (지우개로 다 지운 경우도 '빈 그림'으로 봄)
function hasDrawing() {
  const data = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H).data;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return true;
  return false;
}

// 응답 틀 + 학생 그림을 합친 PNG (1280×720)
function compositePng() {
  const out = document.createElement('canvas');
  out.width = CANVAS_W;
  out.height = CANVAS_H;
  const octx = out.getContext('2d');
  octx.drawImage(el.bgCanvas, 0, 0);
  octx.drawImage(el.drawCanvas, 0, 0);
  return out.toDataURL('image/png');
}

// ===== 6. 선택지 버튼 =====
function renderOptions(container, options, current, onPick) {
  container.innerHTML = '';
  options.forEach((opt) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'optBtn' + (opt === current ? ' active' : '');
    b.textContent = opt;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', opt === current ? 'true' : 'false');
    b.addEventListener('click', () => {
      container.querySelectorAll('.optBtn').forEach((x) => {
        x.classList.toggle('active', x === b);
        x.setAttribute('aria-checked', x === b ? 'true' : 'false');
      });
      onPick(opt);
    });
    container.appendChild(b);
  });
}

// ===== 7. 시작 화면 (기본정보) =====
// 기본정보 입력 방식: text(단답형) / select(드롭다운) / choice(버튼 선택)
function renderStart() {
  el.basicFields.innerHTML = '';
  state.basic.forEach((item) => {
    const fieldId = `basic_${item.id}`;
    const wrap = document.createElement('div');
    wrap.innerHTML = `<label class="fieldLabel" for="${fieldId}">${escapeHtml(item.prompt)}</label>`;
    const set = (v) => {
      state.answers[item.id] = { choice: v };
      validateStart();
    };

    if (item.input === 'text') {
      const input = document.createElement('input');
      input.type = 'text';
      input.id = fieldId;
      input.autocomplete = 'off';
      input.maxLength = 40;
      input.addEventListener('input', () => set(input.value.trim()));
      wrap.appendChild(input);
    } else if (item.input === 'select') {
      const sel = document.createElement('select');
      sel.id = fieldId;
      sel.innerHTML =
        '<option value="">선택</option>' +
        splitOptions(item.options)
          .map((o) => `<option value="${escapeHtml(o)}">${escapeHtml(o)}</option>`)
          .join('');
      sel.addEventListener('change', () => set(sel.value));
      wrap.appendChild(sel);
    } else {
      const group = document.createElement('div');
      group.className = 'optGroup';
      group.id = fieldId;
      group.setAttribute('role', 'radiogroup');
      group.setAttribute('aria-label', item.label);
      renderOptions(group, splitOptions(item.options), '', set);
      wrap.appendChild(group);
    }
    el.basicFields.appendChild(wrap);
  });
  validateStart();
}

function validateStart() {
  const ok = el.consentCheck.checked && state.basic.every((it) => state.answers[it.id]?.choice);
  el.btnStart.disabled = !ok;
  if (ok) showError(el.startError, '');
  return ok;
}

el.btnStart.addEventListener('click', () => {
  if (!validateStart()) {
    showError(el.startError, '참여 동의에 표시하고, 모든 항목을 입력해 주세요.');
    return;
  }
  state.consent = el.consentCheck.checked;
  state.responseId = makeResponseId();
  state.startedAt = new Date().toISOString();
  state.index = 0;
  // 시작 후에는 기본정보도 고칠 수 없게 잠금
  el.basicFields.querySelectorAll('button, input, select').forEach((x) => (x.disabled = true));
  el.consentCheck.disabled = true;
  renderTask();
});

// ===== 8. 문항 화면 =====
// input 값에 따라 보여 줄 부분
const LAYOUT = {
  choice: { choice: true },
  draw_text: { canvas: true, text: true },
  symbol_text: { symbols: true, text: true },
  judge_draw_text: { choice: true, canvas: true, text: true },
};

function currentItem() {
  return state.flow[state.index];
}

async function renderTask() {
  const item = currentItem();
  const layout = LAYOUT[item.input];
  if (!layout) {
    showError(el.taskError, `알 수 없는 응답 방식: ${item.input} (data.csv 확인 필요)`);
    return;
  }
  const ans = (state.answers[item.id] = { choice: '', text: '', symbols: [], image: '' });

  showScreen('task');
  el.chipLabel.textContent = item.label;
  el.chipProgress.textContent = `${state.index + 1} / ${state.flow.length}`;
  el.instructionText.textContent = item.prompt;
  showError(el.taskError, '');

  const isLast = state.index === state.flow.length - 1;
  el.btnNext.textContent = isLast ? '제출' : '다음';
  el.btnNext.disabled = false;

  // 제시 자료
  el.stimulusBox.hidden = !item.image;
  if (item.image) el.stimulusImg.src = imagePath(item.image);
  else el.stimulusImg.removeAttribute('src');

  // 선택 (사전 질문, 2-다 판단)
  el.choiceBox.hidden = !layout.choice;
  if (layout.choice) {
    renderOptions(el.choiceOptions, splitOptions(item.options), '', (v) => (ans.choice = v));
  }

  // 기호 입력칸 (3-나)
  el.symbolBox.hidden = !layout.symbols;
  el.symbolBox.innerHTML = '';
  if (layout.symbols) {
    splitOptions(item.options).forEach((name, i) => {
      const div = document.createElement('div');
      const inputId = `symbol_${i}`;
      div.innerHTML = `<label for="${inputId}">${escapeHtml(name)}</label>
        <input type="text" id="${inputId}" autocomplete="off" autocapitalize="off" spellcheck="false" />`;
      div.querySelector('input').addEventListener('input', (e) => (ans.symbols[i] = e.target.value));
      ans.symbols[i] = '';
      el.symbolBox.appendChild(div);
    });
  }

  // 설명 글
  el.textBox.hidden = !layout.text;
  el.textAnswer.value = '';

  // 그림판
  el.canvasBox.hidden = !layout.canvas;
  if (layout.canvas) {
    setTool('pen');
    setColor('#111827');
    setSize('medium');
    clearDrawing();
    drawBackground(null);
    if (item.frame) {
      try {
        drawBackground(await loadImage(imagePath(item.frame)));
      } catch (err) {
        console.error(err);
        showError(el.taskError, '응답 틀 그림을 불러오지 못했어요. 선생님께 알려 주세요.');
      }
    }
  }
}

el.textAnswer.addEventListener('input', () => {
  const item = currentItem();
  if (item) state.answers[item.id].text = el.textAnswer.value;
});

// 학생이 무언가 입력하면 '빠진 응답' 안내를 지움
['input', 'click', 'pointerdown'].forEach((ev) =>
  el.screens.task.addEventListener(ev, (e) => {
    if (e.target !== el.btnNext) showError(el.taskError, '');
  })
);

// 빠진 응답이 있으면 안내 문구를, 없으면 빈 문자열을 돌려줌
function missingMessage(item) {
  const layout = LAYOUT[item.input];
  const ans = state.answers[item.id];
  if (layout.choice && !ans.choice) return item.input === 'choice' ? '답을 하나 골라 주세요.' : '판단을 골라 주세요.';
  if (layout.canvas && !hasDrawing()) return '그림판에 그림을 그려 주세요.';
  if (layout.symbols && ans.symbols.some((s) => !String(s || '').trim())) return '기호 입력칸을 모두 채워 주세요.';
  if (layout.text && !String(ans.text || '').trim()) return '설명을 글로 써 주세요.';
  return '';
}

el.btnNext.addEventListener('click', async () => {
  const item = currentItem();
  const msg = missingMessage(item);
  if (msg) {
    showError(el.taskError, msg);
    return;
  }
  const isLast = state.index === state.flow.length - 1;
  // 넘어갈 때마다 묻지 않음 (시작 화면에서 안내함). 제출할 때만 한 번 확인
  if (isLast && !confirm('제출할까요? 제출한 뒤에는 고칠 수 없어요.')) return;

  // 이 문항 응답 확정 (그림은 응답 틀과 합쳐 저장)
  if (LAYOUT[item.input].canvas) state.answers[item.id].image = compositePng();

  if (isLast) {
    await submit();
  } else {
    state.index += 1;
    renderTask();
  }
});

// ===== 9. 제출 =====
// 저장 키 규칙: 기본정보·선택형은 key 그대로, 본 문항은 key 뒤에 _text, _image, _judge, _symbol1, _symbol2
function buildPayload() {
  const p = {
    app_version: 'v2',
    response_id: state.responseId,
    consent: state.consent ? '동의' : '',
    started_at: state.startedAt,
    submitted_at: new Date().toISOString(),
  };
  state.items.forEach((item) => {
    const ans = state.answers[item.id] || {};
    const layout = LAYOUT[item.input] || {};
    const k = item.key;
    // 기본정보(단답·드롭다운·선택)와 사전 질문은 key 그대로 한 칸
    if (item.section === 'basic' || item.input === 'choice') {
      p[k] = ans.choice || '';
      return;
    }
    if (layout.choice) p[`${k}_judge`] = ans.choice || '';
    if (layout.symbols) (ans.symbols || []).forEach((s, i) => (p[`${k}_symbol${i + 1}`] = s));
    if (layout.text) p[`${k}_text`] = ans.text || '';
    if (layout.canvas) p[`${k}_image`] = ans.image || '';
  });
  return p;
}

function setOverlay(on) {
  el.submitOverlay.classList.toggle('show', on);
  el.submitOverlay.setAttribute('aria-hidden', on ? 'false' : 'true');
}

async function submit() {
  el.btnNext.disabled = true;
  setOverlay(true);
  let ok = true;
  try {
    // Apps Script는 다른 주소라 응답 내용을 읽을 수 없음(no-cors). 네트워크 오류만 잡힘
    await fetch(CFG.SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(buildPayload()),
      mode: 'no-cors',
      cache: 'no-store',
    });
  } catch (err) {
    console.error(err);
    ok = false;
  } finally {
    setOverlay(false);
  }
  state.submitted = ok;
  renderDone(ok);
}

el.btnRetry.addEventListener('click', submit);

// ===== 10. 완료 화면 =====
function renderDone(ok) {
  showScreen('done');
  el.doneTitle.textContent = ok ? '제출 완료' : '제출이 잘 안 됐어요';
  el.doneSub.textContent = ok
    ? '수고했어요. 응답이 선생님께 전달되었어요.'
    : '인터넷 연결을 확인하고 [다시 제출]을 눌러 주세요. 그래도 안 되면 이 화면을 선생님께 보여 주세요.';
  el.retryBox.hidden = ok;
  el.doneCode.textContent = state.responseId;
  const S = CFG.STUDY;
  el.doneContact.textContent = `연구에 대해 궁금한 점은 연구책임자 ${S.PI_NAME}(${S.PI_EMAIL})에게 문의해 주세요.`;
  el.previewGrid.innerHTML = state.flow
    .filter((it) => it.section === 'main')
    .map(previewHtml)
    .join('');
}

function previewHtml(item) {
  const ans = state.answers[item.id] || {};
  const layout = LAYOUT[item.input] || {};
  const parts = [];
  if (layout.choice && ans.choice) parts.push(`판단: ${escapeHtml(ans.choice)}`);
  if (layout.symbols) {
    splitOptions(item.options).forEach((name, i) =>
      parts.push(`${escapeHtml(name)}: ${escapeHtml(ans.symbols?.[i] || '')}`)
    );
  }
  if (ans.text) parts.push(escapeHtml(ans.text));
  return `
    <div class="previewItem">
      <div class="meta"><div class="q">${escapeHtml(item.label)}</div></div>
      <div class="body">
        ${ans.image ? `<img alt="${escapeHtml(item.label)} 그림" src="${ans.image}" />` : ''}
        <div class="previewText">${parts.join('\n\n')}</div>
      </div>
    </div>`;
}

// 응답 중에 창을 닫거나 새로고침하려 하면 경고
window.addEventListener('beforeunload', (e) => {
  const inProgress = state.responseId && !state.submitted;
  if (inProgress) {
    e.preventDefault();
    e.returnValue = '';
  }
});

// ===== 11. 시작 =====
async function init() {
  try {
    state.items = await loadQuestions();
  } catch (err) {
    console.error(err);
    showError(
      el.startError,
      '문항을 불러오지 못했어요. (파일을 더블클릭해 열었다면 로컬 서버로 열어 주세요)'
    );
    return;
  }
  state.basic = state.items.filter((it) => it.section === 'basic');
  state.flow = state.items.filter((it) => it.section === 'pre' || it.section === 'main');
  // 다음 문항 그림을 미리 받아 두어 화면 전환을 빠르게
  state.items.forEach((it) => [it.image, it.frame].filter(Boolean).forEach((f) => loadImage(imagePath(f)).catch(() => {})));
  renderStart();
}

// 연구 안내 문구 채우기 (js/config.js 의 STUDY)
function renderStudyInfo() {
  const S = CFG.STUDY;
  $('studyTitle').textContent = S.TITLE;
  $('studyPurpose').textContent = S.PURPOSE;
  $('studyDuration').textContent = S.DURATION;
  $('studyPi').textContent = `${S.PI_NAME} (${S.PI_AFFILIATION}) · ${S.PI_EMAIL}`;
  $('studyIrb').textContent = S.IRB_NO;
}

el.consentCheck.addEventListener('change', validateStart);
renderStudyInfo();
init();
