/* 두근두근 자리뽑기 */
(() => {
'use strict';
const KEY = 'classroom-seating-v1';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = t => String(t ?? '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const uid = () => Math.random().toString(36).slice(2, 9);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.floor(Math.random() * a.length)];
const TILT = [-1.5, 1, 0, 1.5, -1, .5];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const fmtDate = iso => { const d = new Date(iso); return `${d.getFullYear()}.${d.getMonth()+1}.${d.getDate()} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`; };

// ---------- 데이터 ----------
function newClass(name) {
  return { id: uid(), name, students: [],
    layout: { cols: [4, 4, 4, 4], disabled: [], firstSide: 'window' },
    rules: { separate: [], sepNear: false, together: [], fixed: [], front: [], avoidLast: true, manualAll: false },
    assign: {}, history: [] };
}
const SAMPLE_NAMES = '김서연 이지우 박하은 최민서 정수아 강지민 조예은 윤서윤 장하린 임채원 한유나 오다은 서지아 신예린 권소율 황나연 안시은 송가은 전하윤 홍수빈 고은채 문서현 양지원 손아린 배유진 백다인 허윤아 남궁민지';
function emptyState() { const c = newClass('우리 반'); return { version: 1, current: c.id, classes: [c], view: 'teacher', cview: 'student', lastBackup: null }; }
let S;
function load() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (v && v.classes && v.classes.length) {
      // 예전 미리보기의 예시 반은 지움
      v.classes = v.classes.filter(c => !(c.name === '예시 반' && c.students.map(s => s.name).join(' ') === SAMPLE_NAMES));
      delete v.fresh;
      if (v.classes.length) { if (!v.classes.find(c => c.id === v.current)) v.current = v.classes[0].id; return v; }
    }
  } catch (e) {}
  return emptyState();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('브라우저에 저장하지 못했습니다. 백업 파일을 내보내 주세요.'); } }
S = load();
const C = () => S.classes.find(c => c.id === S.current) || S.classes[0];

// ---------- 자리 ----------
const sid = (c, r, sd) => `c${c}-r${r}-${sd}`;
const parse = id => { const m = /^c(\d+)-r(\d+)-([LR])$/.exec(id) || []; return { c: +m[1], r: +m[2], sd: m[3] }; };
function seatList(cls) {
  const a = [];
  cls.layout.cols.forEach((rows, i) => { for (let r = 1; r <= rows; r++) for (const sd of ['L', 'R']) { const id = sid(i + 1, r, sd); if (!cls.layout.disabled.includes(id)) a.push(id); } });
  return a;
}
const seatLabel = id => { const p = parse(id); return `${p.c}분단 ${p.r}줄 ${p.sd === 'L' ? '왼쪽' : '오른쪽'}`; };
function cleanAssign(cls, A) {
  const seats = new Set(seatList(cls)), ids = new Set(cls.students.map(s => s.id)), out = {}, used = new Set();
  for (const [k, v] of Object.entries(A || {})) if (seats.has(k) && ids.has(v) && !used.has(v)) { out[k] = v; used.add(v); }
  return out;
}

// ---------- 조건 ----------
function ctx(cls, skipHistId) {
  const seats = seatList(cls), set = new Set(seats), ids = new Set(cls.students.map(s => s.id));
  const partner = {}, near = {};
  const xy = id => { const p = parse(id); return [(p.c - 1) * 2 + (p.sd === 'L' ? 0 : 1), p.r]; };
  for (const s of seats) {
    const p = parse(s), o = sid(p.c, p.r, p.sd === 'L' ? 'R' : 'L');
    partner[s] = set.has(o) ? o : null;
    const [x, y] = xy(s);
    near[s] = seats.filter(t => { if (t === s) return false; const [a, b] = xy(t); return Math.abs(a - x) <= 1 && Math.abs(b - y) <= 1; });
  }
  const R = cls.rules, fixedSeat = {}, fixedBy = {}, front = {}, sep = {}, mate = {}, last = {};
  R.fixed.forEach(f => { if (ids.has(f.sid) && set.has(f.seat)) { fixedSeat[f.sid] = f.seat; fixedBy[f.seat] = f.sid; } });
  R.front.forEach(f => { if (ids.has(f.sid)) front[f.sid] = f.n; });
  const add = (a, b) => (sep[a] = sep[a] || new Set()).add(b);
  R.separate.forEach(([a, b]) => { if (ids.has(a) && ids.has(b)) { add(a, b); add(b, a); } });
  R.together.forEach(([a, b]) => { if (ids.has(a) && ids.has(b)) { mate[a] = b; mate[b] = a; } });
  if (R.avoidLast) {
    const h = cls.history.find(x => x.id !== skipHistId);
    if (h) for (const [seat, s] of Object.entries(h.assign)) {
      const p = parse(seat), o = h.assign[sid(p.c, p.r, p.sd === 'L' ? 'R' : 'L')];
      if (o) last[s] = o;
    }
  }
  return { seats, partner, near, fixedSeat, fixedBy, front, sep, sepNear: R.sepNear, mate, last };
}
function ok(cx, A, s, seat) {
  if (cx.fixedSeat[s] && cx.fixedSeat[s] !== seat) return false;
  if (cx.fixedBy[seat] && cx.fixedBy[seat] !== s) return false;
  if (cx.front[s] && parse(seat).r > cx.front[s]) return false;
  const p = cx.partner[seat], po = p ? A[p] : null;
  if (cx.mate[s] && (!p || (po && po !== cx.mate[s]))) return false;
  if (po && cx.mate[po] && cx.mate[po] !== s) return false;
  if (po && (cx.last[s] === po || cx.last[po] === s)) return false;
  const sp = cx.sep[s];
  if (sp) for (const o of (cx.sepNear ? cx.near[seat] : (p ? [p] : []))) if (A[o] && sp.has(A[o])) return false;
  return true;
}
function reasons(cls, cx, A, s, seat) {
  const out = [], name = id => (cls.students.find(x => x.id === id) || {}).name || '';
  if (cx.fixedSeat[s] && cx.fixedSeat[s] !== seat) out.push(`고정 자리(${seatLabel(cx.fixedSeat[s])})가 아님`);
  if (cx.fixedBy[seat] && cx.fixedBy[seat] !== s) out.push(`${name(cx.fixedBy[seat])}의 고정 자리`);
  if (cx.front[s] && parse(seat).r > cx.front[s]) out.push(`앞쪽 ${cx.front[s]}줄 안이 아님`);
  const p = cx.partner[seat], po = p ? A[p] : null;
  if (cx.mate[s] && po !== cx.mate[s]) out.push(`${name(cx.mate[s])}와(과) 짝이 아님`);
  if (po && (cx.last[s] === po)) out.push(`지난번 짝(${name(po)})과 다시 짝`);
  const sp = cx.sep[s];
  if (sp) for (const o of (cx.sepNear ? cx.near[seat] : (p ? [p] : []))) if (A[o] && sp.has(A[o])) out.push(`${name(A[o])}와(과) 떨어져야 함`);
  return out;
}
function attempt(cx, seats, studs, base) {
  const A = { ...base }, occ = {};
  for (const [k, v] of Object.entries(A)) occ[v] = k;
  const free = new Set(seats.filter(x => !A[x]));
  const put = (s, x) => { A[x] = s; occ[s] = x; free.delete(x); };
  const pend = new Set(studs);
  for (const s of studs) { const f = cx.fixedSeat[s]; if (f) { if (!free.has(f) || !ok(cx, A, s, f)) return null; put(s, f); pend.delete(s); } }
  for (const s of shuffle([...pend])) {
    if (!pend.has(s)) continue;
    const m = cx.mate[s]; if (!m) continue;
    if (occ[m]) {
      const p = cx.partner[occ[m]];
      if (!p || !free.has(p) || !ok(cx, A, s, p)) return null;
      put(s, p); pend.delete(s);
    } else if (pend.has(m)) {
      const opts = [];
      for (const x of free) { const px = cx.partner[x]; if (!px || !free.has(px)) continue;
        A[px] = m; const a = ok(cx, A, s, x); delete A[px];
        if (!a) continue; A[x] = s; const b = ok(cx, A, m, px); delete A[x];
        if (b) opts.push([x, px]); }
      if (!opts.length) return null;
      const [x, px] = pick(opts); put(s, x); put(m, px); pend.delete(s); pend.delete(m);
    }
  }
  const rest = shuffle([...pend]).sort((a, b) => (cx.front[a] || 99) - (cx.front[b] || 99));
  for (const s of rest) {
    const cand = [...free].filter(x => ok(cx, A, s, x));
    if (!cand.length) return null;
    put(s, pick(cand));
  }
  return A;
}
function generate(cls, { only = null, skipHistId = null, ms = 900 } = {}) {
  const cx = ctx(cls, skipHistId);
  let seats = cx.seats, studs = cls.students.map(s => s.id), base = {};
  if (only) {
    const cur = cleanAssign(cls, cls.assign), sel = new Set(only);
    seats = Object.keys(cur).filter(k => sel.has(cur[k]));
    studs = seats.map(k => cur[k]);
    for (const [k, v] of Object.entries(cur)) if (!sel.has(v)) base[k] = v;
    // 고정된 학생은 그대로
    cx.fixedSeat = Object.fromEntries(Object.entries(cx.fixedSeat).filter(([s]) => sel.has(s)));
  }
  if (studs.length > seats.length) return null;
  const t0 = performance.now();
  for (let i = 0; i < 20000 && performance.now() - t0 < ms; i++) { const A = attempt(cx, seats, studs, base); if (A) return A; }
  return null;
}
function diagnose(cls) {
  const n = cls.students.length, seats = seatList(cls), out = [];
  if (!n) return ['학생 명단이 비어 있습니다.'];
  if (n > seats.length) out.push(`학생 ${n}명인데 자리는 ${seats.length}석입니다. "분단 구성"에서 자리를 ${n - seats.length}석 더 만들어 주세요.`);
  const cx = ctx(cls), maxN = Math.max(0, ...Object.values(cx.front));
  for (let k = 1; k <= maxN; k++) {
    const need = Object.values(cx.front).filter(v => v <= k).length, have = seats.filter(x => parse(x).r <= k).length;
    if (need > have) out.push(`앞쪽 ${k}줄 안에 앉아야 하는 학생이 ${need}명인데 자리는 ${have}석뿐입니다.`);
  }
  cls.rules.fixed.forEach(f => { if (!seats.includes(f.seat)) out.push(`고정 자리 ${seatLabel(f.seat)}가 지금 분단 구성에 없습니다.`); });
  if (!out.length) out.push('떨어뜨리기, 짝, 지난번 짝 조건이 서로 맞지 않을 수 있습니다. 조건을 조금 줄이거나 직접 배치해 주세요.');
  return out;
}

// ---------- 교실 그리기 ----------
const CLIP = `<svg class="clip" viewBox="0 0 12 32" aria-hidden="true"><path d="M3 9V25a3 3 0 0 0 6 0V5a4.5 4.5 0 0 0-9 0v19" fill="none" stroke="var(--clip)" stroke-width="1.6" stroke-linecap="round"/></svg>`;
const DESK = `<div class="desk"><svg viewBox="0 0 260 90" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="dkg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dca468"/><stop offset="1" stop-color="#b87a3f"/></linearGradient></defs><polygon points="14,12 246,12 236,82 24,82" fill="url(#dkg)"/><rect x="44" y="22" width="172" height="50" rx="4" fill="#e2b07a" stroke="#9c6630" stroke-opacity=".55" stroke-width="2"/><rect x="0" y="0" width="260" height="13" rx="3" fill="#b9793c"/><rect x="0" y="0" width="260" height="5" rx="2" fill="#e3ae72"/><rect x="18" y="82" width="224" height="8" rx="2" fill="#8a5a2b"/></svg><span>교탁</span><img class="plant" src="plant.png" alt=""></div>`;
// 분단 색: 연보라 → 민트 → 연핑크 → 하늘색 순서로 반복
const tone = c => ['purple', 'mint', 'pink', 'sky'][(c - 1) % 4];
function roomHTML(cls, A, view, o = {}) {
  const T = view === 'teacher', cols = cls.layout.cols, Cn = cols.length, R = Math.max(1, ...cols);
  let order = [...Array(Cn).keys()].map(i => i + 1);
  if (cls.layout.firstSide !== 'window') order.reverse();
  if (T) order.reverse();
  const rows = [...Array(R).keys()].map(i => i + 1); if (T) rows.reverse();
  const sides = T ? ['R', 'L'] : ['L', 'R'];
  const byId = Object.fromEntries(cls.students.map(s => [s.id, s]));
  const dis = new Set(cls.layout.disabled), sel = o.sel || new Set(), warn = o.warn || {};
  let idx = 0; const total = seatList(cls).length;
  const seat = (c, r, sd) => {
    if (r > cols[c - 1]) return `<div class="seat off"></div>`;
    const id = sid(c, r, sd);
    if (dis.has(id)) return o.mode === 'edit' ? `<div class="seat ghost" data-seat="${id}" role="button" tabindex="0" aria-label="${seatLabel(id)} 책상 놓기"><div class="note"><span class="nm">책상 없음</span></div></div>` : `<div class="seat off"></div>`;
    const st = byId[A[id]], cl = ['seat', tone(c)];
    if (sel.has(id)) cl.push('sel');
    let delay = '';
    if (o.reveal) { cl.push('reveal'); delay = ` style="--d:${(total > 1 ? idx / (total - 1) : 0) * 2.3}s"`; }
    idx++;
    const attrs = (o.mode === 'class' || o.mode === 'blank') ? '' : ` data-seat="${id}" role="button" tabindex="0" aria-label="${seatLabel(id)}${st ? ' ' + esc(st.name) : ' 빈자리'}"`;
    let inner;
    if (o.mode === 'blank') inner = `<div class="note d${(c + r) % 6}" style="--rot:${TILT[(c * 3 + r) % 6]}deg"><span class="nm">?</span></div>`;
    else if (st) inner = `<div class="note d${st.deco % 6}" style="--rot:${TILT[st.deco % 6]}deg">${st.deco % 6 === 2 ? CLIP : ''}<span class="nm">${esc(st.name)}</span></div>`;
    else inner = `<div class="note empty"><span class="nm">${o.mode === 'edit' ? '' : '+'}</span></div>`;
    const w = warn[id] ? `<span class="warn" title="${esc(warn[id].join(', '))}">!</span>` : '';
    return `<div class="${cl.join(' ')}"${attrs}${delay}>${inner}${w}</div>`;
  };
  const seats = `<div class="seats">${rows.map(r => `<div class="srow">${order.map(c => `<div class="col">${sides.map(sd => seat(c, r, sd)).join('')}</div>`).join('')}</div>`).join('')}</div>`;
  const labels = `<div class="labels">${order.map(c => `<span class="${tone(c)}"><b>${c}분단</b></span>`).join('')}</div>`;
  const left = T ? '◀ 복도' : '◀ 창가', right = T ? '창가 ▶' : '복도 ▶';
  const front = `<div class="front"><span class="side l">${left}</span>${DESK}<span class="side r">${right}</span></div>`;
  const floor = T ? `${seats}${labels}${front}` : `${front}${labels}${seats}`;
  const board = `<div class="board">칠판</div>`;
  return { cls: 'room ' + (T ? 'teacher' : 'student'), html: T ? `<div class="floor">${floor}</div>${board}` : `${board}<div class="floor">${floor}</div>` };
}
function draw(roomEl, cls, A, view, o) {
  const r = roomHTML(cls, A, view, o);
  roomEl.className = r.cls; roomEl.innerHTML = r.html;
  fit(roomEl.parentElement, roomEl, cls); fitNames(roomEl);
}
function fit(stage, room, cls, W, H, max = 190) {
  W = W || stage.clientWidth - 16; H = H || stage.clientHeight - 16;
  const Cn = cls.layout.cols.length, R = Math.max(1, ...cls.layout.cols);
  const sw = W / (Cn * 2.1 + (Cn - 1) * .42 + 1.0), sh = H / (R * 1.0 + (R - 1) * .24 + 3.3);
  room.style.setProperty('--s', Math.max(24, Math.min(sw, sh, max)) + 'px');
}
function fitNames(room) {
  room.querySelectorAll('.nm').forEach(el => {
    el.style.fontSize = '';
    const box = el.parentElement.clientWidth * .9, w = el.scrollWidth;
    if (w > box && box > 0) el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize) * box / w) + 'px';
  });
}

// ---------- 공통 UI ----------
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
function modal(html, acts, wide) {
  return new Promise(res => {
    const box = $('#mbox'); box.className = 'box' + (wide ? ' wide' : '');
    box.innerHTML = html + `<div class="acts">${acts.map((a, i) => `<button class="btn ${a.cls || ''}" data-i="${i}" type="button">${esc(a.label)}</button>`).join('')}</div>`;
    $('#modal').classList.add('on');
    box.querySelectorAll('.acts button').forEach(b => b.addEventListener('click', () => { $('#modal').classList.remove('on'); res(acts[+b.dataset.i].value); }));
    const f = box.querySelector('.acts .main') || box.querySelector('.acts button'); f && f.focus();
  });
}
const confirmBox = (msg, ok = '확인', danger) => modal(`<p>${msg}</p>`, [{ label: '취소', value: false }, { label: ok, value: true, cls: danger ? 'main danger' : 'main' }]);
function download(name, blob) {
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
  catch (e) { toast('이 화면에서는 파일을 내려받을 수 없습니다.'); }
}

// ---------- 탭 ----------
let tab = 'students';
$$('nav button').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; $$('nav button').forEach(x => x.setAttribute('aria-selected', x === b)); $$('.panel').forEach(p => p.classList.toggle('on', p.id === 'p-' + tab)); renderAll(); }));


// ---------- 자리 배치 탭 ----------
const sel = new Set(); let trayPick = null;
function warnings(cls, A) {
  const cx = ctx(cls), w = {};
  for (const [seat, s] of Object.entries(A)) { const r = reasons(cls, cx, A, s, seat); if (r.length) w[seat] = r; }
  return w;
}
function renderSeat() {
  const cls = C(); cls.assign = cleanAssign(cls, cls.assign);
  draw($('#seatRoom'), cls, cls.assign, S.view, { sel, warn: warnings(cls, cls.assign) });
  $('#view').textContent = (S.view === 'teacher' ? '교사 시점' : '학생 시점') + ' ⇄ 전환';
  const placed = new Set(Object.values(cls.assign)), unplaced = cls.students.filter(s => !placed.has(s.id));
  $('#hint').textContent = !cls.students.length ? '먼저 "학생 명단"에서 명단을 넣어 주세요.'
    : cls.rules.manualAll ? '교사 직접 지정 모드입니다. 아래 목록에서 이름을 누른 뒤 자리를 누르세요. 정해 둔 자리가 교실에서 그대로 공개됩니다.'
    : '자리를 눌러 고르세요. 두 자리를 고르면 서로 바꿀 수 있고, 여러 명을 고르면 그 학생들만 다시 섞을 수 있습니다.';
  $('#tray').classList.toggle('on', unplaced.length > 0);
  $('#trayChips').innerHTML = unplaced.map(s => `<button class="chip" type="button" data-sid="${s.id}" aria-pressed="${trayPick === s.id}">${esc(s.name)}</button>`).join('');
  const occSel = [...sel].filter(k => cls.assign[k]);
  $('#selbar').classList.toggle('on', sel.size > 0);
  $('#selInfo').textContent = `${sel.size}자리 선택`;
  $('#swap').disabled = sel.size !== 2;
  $('#reshuffle').disabled = occSel.length < 2;
  $('#fixSel').disabled = occSel.length < 1;
  $('#unseat').disabled = occSel.length < 1;
}
function seatClick(id) {
  const cls = C();
  if (trayPick) {
    const prev = cls.assign[id]; cls.assign[id] = trayPick; trayPick = null;
    save(); renderSeat(); if (prev) toast('원래 앉아 있던 학생은 아래 목록으로 옮겼습니다.'); return;
  }
  sel.has(id) ? sel.delete(id) : sel.add(id); renderSeat();
}
function bindSeatRoom(room, fn) {
  room.addEventListener('click', e => { const s = e.target.closest('[data-seat]'); if (s) fn(s.dataset.seat); });
  room.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const s = e.target.closest('[data-seat]'); if (s) { e.preventDefault(); fn(s.dataset.seat); } });
}
bindSeatRoom($('#seatRoom'), seatClick);
$('#trayChips').addEventListener('click', e => { const b = e.target.closest('[data-sid]'); if (!b) return; trayPick = trayPick === b.dataset.sid ? null : b.dataset.sid; sel.clear(); renderSeat(); });
$('#auto').addEventListener('click', async () => {
  const cls = C();
  if (Object.keys(cls.assign).length && !await confirmBox('지금 배치를 지우고 조건에 맞게 새로 배치할까요?', '새로 배치')) return;
  const A = generate(cls);
  if (!A) { await modal(`<h2>조건을 모두 지키는 배치를 찾지 못했습니다</h2><ul>${diagnose(cls).map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="muted">"모두 비우기" 후 직접 배치할 수도 있습니다.</p>`, [{ label: '확인', value: 1, cls: 'main' }]); return; }
  cls.assign = A; sel.clear(); trayPick = null; save(); renderSeat(); toast('자리를 배치했습니다.');
});
async function runCheck(out) {
  const cls = C();
  if (cls.rules.manualAll) {
    const n = cls.students.length, m = Object.keys(cleanAssign(cls, cls.assign)).length, w = Object.keys(warnings(cls, cleanAssign(cls, cls.assign))).length;
    const good = n > 0 && m === n;
    const msg2 = `교사 직접 지정 모드입니다. ${n}명 중 ${m}명의 자리를 정했습니다.` + (good ? ' 교실에서 이 자리가 그대로 공개됩니다.' : ' 남은 학생의 자리를 정해 주세요.') + (w ? ` 조건과 다른 자리 ${w}곳(주황색 !)이 있지만 선생님이 정한 대로 공개됩니다.` : '');
    if (out) { out.textContent = (good ? '✓ ' : '⚠ ') + msg2; out.style.color = good ? '#166534' : '#b42318'; }
    else await modal(`<h2>${good ? '점검 완료' : '자리를 마저 정해 주세요'}</h2><p>${esc(msg2)}</p>`, [{ label: '확인', value: 1, cls: 'main' }]);
    return;
  }
  const A = generate(cls, { ms: 1200 });
  const msg = A ? `조건을 모두 지키는 배치가 가능합니다. (학생 ${cls.students.length}명, 자리 ${seatList(cls).length}석) 교실에서 안심하고 뽑으세요.` : diagnose(cls).join(' ');
  if (out) { out.textContent = (A ? '✓ ' : '⚠ ') + msg; out.style.color = A ? '#166534' : '#b42318'; }
  else await modal(`<h2>${A ? '점검 완료' : '조건을 확인해 주세요'}</h2><p>${esc(msg)}</p>`, [{ label: '확인', value: 1, cls: 'main' }]);
}
$('#check').addEventListener('click', () => runCheck());
$('#check2').addEventListener('click', () => runCheck($('#checkOut')));
$('#clear').addEventListener('click', async () => { if (!await confirmBox('모든 학생을 자리에서 뺄까요? 아래 목록에서 한 명씩 직접 앉힐 수 있습니다.', '모두 비우기')) return; C().assign = {}; sel.clear(); save(); renderSeat(); });
$('#view').addEventListener('click', () => { S.view = S.view === 'teacher' ? 'student' : 'teacher'; save(); renderSeat(); });
$('#swap').addEventListener('click', () => { const cls = C(), [a, b] = [...sel], t = cls.assign[a]; if (cls.assign[b]) cls.assign[a] = cls.assign[b]; else delete cls.assign[a]; if (t) cls.assign[b] = t; else delete cls.assign[b]; sel.clear(); save(); renderSeat(); });
$('#reshuffle').addEventListener('click', () => {
  const cls = C(), only = [...sel].map(k => cls.assign[k]).filter(Boolean);
  const A = generate(cls, { only });
  if (!A) { toast('조건 때문에 선택한 학생들만으로는 다시 섞을 수 없습니다.'); return; }
  cls.assign = A; sel.clear(); save(); renderSeat(); toast(`${only.length}명의 자리를 다시 섞었습니다.`);
});
$('#fixSel').addEventListener('click', () => {
  const cls = C();
  for (const k of sel) { const s = cls.assign[k]; if (!s) continue; cls.rules.fixed = cls.rules.fixed.filter(f => f.sid !== s && f.seat !== k); cls.rules.fixed.push({ sid: s, seat: k }); }
  sel.clear(); save(); renderSeat(); toast('자리를 고정했습니다. "자리 규칙"에서 풀 수 있습니다.');
});
$('#unseat').addEventListener('click', () => { const cls = C(); for (const k of sel) delete cls.assign[k]; sel.clear(); save(); renderSeat(); });
$('#unsel').addEventListener('click', () => { sel.clear(); trayPick = null; renderSeat(); });
function snapshot(cls, A, source) { return { id: uid(), date: new Date().toISOString(), source, assign: { ...A }, names: Object.fromEntries(cls.students.map(s => [s.id, s.name])) }; }
$('#saveHist').addEventListener('click', () => { const cls = C(); if (!Object.keys(cls.assign).length) { toast('저장할 배치가 없습니다.'); return; } cls.history.unshift(snapshot(cls, cls.assign, '직접 저장')); save(); toast('기록에 저장했습니다.'); });

// 이미지, 인쇄
function cleanRoom(W, H) {
  const cls = C(), wrap = document.createElement('div'), room = document.createElement('div');
  wrap.style.cssText = `position:fixed;left:-99999px;top:0;width:${W}px;height:${H}px;display:flex;align-items:center;justify-content:center;background:#fff`;
  wrap.appendChild(room); document.body.appendChild(wrap);
  const r = roomHTML(cls, cls.assign, S.view, { mode: 'class' }); room.className = r.cls; room.innerHTML = r.html;
  fit(wrap, room, cls, W - 20, H - 20); fitNames(room);
  return { wrap, room };
}
$('#png').addEventListener('click', async () => {
  if (!window.htmlToImage) { toast('이미지 기능을 불러오지 못했습니다.'); return; }
  const { wrap, room } = cleanRoom(1600, 1000);
  try {
    await new Promise(r => setTimeout(r, 60));
    const blob = await htmlToImage.toBlob(room, { pixelRatio: 2, backgroundColor: '#ffffff' });
    download(`자리뽑기_${today()}.png`, blob); toast('이미지를 저장했습니다.');
  } catch (e) { toast('이미지를 만들지 못했습니다.'); }
  wrap.remove();
});
$('#print').addEventListener('click', () => {
  // A4 가로 한 장에 배치도를 꽉 채워 인쇄
  const pa = $('#printArea'), cls = C();
  pa.innerHTML = `<div class="pr-page"><h2 class="pr-title">자리 배치표 (${today()})</h2><div class="pr-stage" id="prStage"><div class="room" id="prRoom"></div></div></div>`;
  pa.style.display = 'block';
  const stage = $('#prStage'), room = $('#prRoom'), r = roomHTML(cls, cls.assign, S.view, { mode: 'class' });
  room.className = r.cls; room.innerHTML = r.html;
  fit(stage, room, cls, stage.clientWidth - 8, stage.clientHeight - 8, 1000);
  // 남는 공간이 없을 때까지 자리를 키움 (넘치지 않는 가장 큰 크기 찾기)
  const floor = room.querySelector('.floor'), seats = room.querySelector('.seats');
  const over = () => {
    const pad = parseFloat(getComputedStyle(floor).paddingLeft) * 2;
    return room.scrollHeight > room.clientHeight + 1 || floor.scrollHeight > floor.clientHeight + 1
      || seats.offsetWidth > floor.clientWidth - pad + 1;
  };
  let lo = parseFloat(room.style.getPropertyValue('--s')), hi = lo * 3;
  for (let k = 0; k < 18; k++) {
    const mid = (lo + hi) / 2;
    room.style.setProperty('--s', mid + 'px');
    if (over()) hi = mid; else lo = mid;
  }
  room.style.setProperty('--s', lo * .98 + 'px'); fitNames(room);
  pa.style.display = '';
  try { window.print(); } catch (e) { toast('이 화면에서는 인쇄할 수 없습니다.'); }
});

// ---------- 학생 명단 ----------
function parseLines(text) {
  return text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
    const t = l.split(/\t|,|\s+/).filter(Boolean);
    if (/^\d+$/.test(t[0])) return { name: t[1] || '' };
    return { name: t[0] };
  }).filter(r => r.name && !/^(이름|성명|번호)$/.test(r.name));
}
function setStudents(rows, mode) {
  const cls = C();
  const start = mode === 'add' ? cls.students.length : 0;
  const list = rows.map((r, i) => ({ id: uid(), name: String(r.name).trim(), deco: (start + i) % 6 }));
  if (mode === 'add') cls.students.push(...list);
  else { cls.students = list; cls.assign = {}; cls.rules = { ...cls.rules, separate: [], together: [], fixed: [], front: [] }; }
  cls.savedAt = stamp();
  sel.clear(); save(); renderAll(); toast(`${list.length}명을 ${mode === 'add' ? '추가' : '불러왔'}습니다.`);
}
async function askMode(n) {
  if (!C().students.length) return 'replace';
  return modal(`<h2>${n}명을 읽었습니다</h2><p>지금 명단을 바꿀까요, 아니면 뒤에 추가할까요? 바꾸면 현재 자리와 학생별 조건이 지워집니다. (기록은 남습니다)</p>`,
    [{ label: '취소', value: null }, { label: '뒤에 추가', value: 'add' }, { label: '명단 바꾸기', value: 'replace', cls: 'main' }]);
}
function stamp() { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${p(d.getHours())}:${p(d.getMinutes())}`; }
function markSaved() { C().savedAt = stamp(); save(); renderSavedAt(); }
function renderSavedAt() { const c = C(); $('#savedAt').textContent = c.savedAt ? `✔ 이 브라우저에 저장됨 · 마지막 저장 ${c.savedAt}` : ''; }
function commitTable() {
  const cls = C();
  $$('#stuBody tr[data-id]').forEach(tr => { const s = cls.students.find(x => x.id === tr.dataset.id), v = tr.querySelector('input[data-f=name]').value.trim(); if (s && v) s.name = v; });
}
async function saveRoster() {
  const rows = parseLines($('#paste').value);
  if (rows.length) {
    if (C().students.length && !await confirmBox(`붙여넣은 ${rows.length}명으로 명단을 저장할까요? 지금 명단 대신 새 명단이 저장되고, 현재 자리와 학생별 조건이 지워집니다.`, '저장하기')) return;
    setStudents(rows, 'replace'); $('#paste').value = ''; toast(`${rows.length}명 명단을 저장했습니다.`); return;
  }
  if (!C().students.length) { toast('저장할 이름이 없습니다. 이름을 붙여넣거나 엑셀 파일을 올려 주세요.'); return; }
  commitTable(); markSaved(); renderAll(); toast(`${C().students.length}명 명단을 저장했습니다.`);
}
$('#pasteReplace').addEventListener('click', saveRoster);
$('#pasteAdd').addEventListener('click', () => { const rows = parseLines($('#paste').value); if (!rows.length) { toast('붙여넣은 이름이 없습니다.'); return; } setStudents(rows, 'add'); $('#paste').value = ''; });
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
$('#xls').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return; e.target.value = '';
  $('#xlsInfo').textContent = '파일을 읽는 중…';
  try {
    if (!window.XLSX) await loadScript('xlsx.full.min.js');
    const buf = await f.arrayBuffer();
    let wb;
    if (/\.csv$/i.test(f.name)) {
      let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (x) { text = new TextDecoder('euc-kr').decode(buf); }
      wb = XLSX.read(text.replace(/^\uFEFF/, ''), { type: 'string' });
    } else wb = XLSX.read(buf, { type: 'array' });
    const data = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }).map(r => r.map(v => String(v).trim()));
    const rows = sheetRows(data);
    if (!rows.length) { $('#xlsInfo').textContent = '이름을 찾지 못했습니다. 이름이 들어 있는 첫 번째 시트를 확인해 주세요.'; return; }
    $('#xlsInfo').textContent = `${rows.length}명을 찾았습니다: ${rows.slice(0, 4).map(r => r.name).join(', ')}${rows.length > 4 ? ' …' : ''}`;
    const m = await askMode(rows.length); if (m) setStudents(rows, m);
  } catch (err) { $('#xlsInfo').textContent = '파일을 읽지 못했습니다. 엑셀(.xlsx, .xls) 또는 CSV 파일인지 확인해 주세요.'; }
});
function sheetRows(data) {
  data = data.filter(r => r.some(Boolean));
  if (!data.length) return [];
  const hi = data.findIndex(r => r.some(v => /^(이름|성명|학생\s*이름)$/.test(v)));
  let ni, body;
  if (hi >= 0) { const h = data[hi]; ni = h.findIndex(v => /^(이름|성명|학생\s*이름)$/.test(v)); body = data.slice(hi + 1); }
  else {
    const w = Math.max(...data.map(r => r.length)), share = (i, re) => data.filter(r => re.test(r[i] || '')).length / data.length;
    for (let i = 0; i < w; i++) if (ni === undefined && share(i, /[가-힣A-Za-z]/) > .7) ni = i;
    body = data;
  }
  if (ni === undefined || ni < 0) return [];
  return body.map(r => ({ name: r[ni] })).filter(r => r.name);
}
function renderStudents() {
  const cls = C();
  for (const id of [...stuChk]) if (!cls.students.some(s => s.id === id)) stuChk.delete(id);
  $('#stuTitle').textContent = `학생 명단 (${cls.students.length}명)`;
  renderSavedAt();
  updDelSel();
  $('#stuBody').innerHTML = cls.students.map(s => `<tr data-id="${s.id}"><td><input type="checkbox" class="chk" data-chk="${s.id}"${stuChk.has(s.id) ? ' checked' : ''} aria-label="${esc(s.name)} 선택"></td><td><input data-f="name" value="${esc(s.name)}" aria-label="이름"></td><td><button class="btn sm danger" type="button" data-del="${s.id}">삭제</button></td></tr>`).join('') || `<tr><td colspan="3" class="muted">아직 학생이 없습니다. 위에서 명단을 붙여넣거나 엑셀 파일을 올려 주세요.</td></tr>`;
}
const stuChk = new Set();
function updDelSel() {
  const n = stuChk.size, all = C().students.length;
  $('#delSel').disabled = !n; $('#delSel').textContent = n ? `선택한 학생 삭제 (${n}명)` : '선택한 학생 삭제';
  $('#chkAll').checked = all > 0 && n === all; $('#chkAll').indeterminate = n > 0 && n < all;
}
function removeStudents(ids) {
  const cls = C(), del = new Set(ids);
  cls.students = cls.students.filter(x => !del.has(x.id));
  const r = cls.rules; r.separate = r.separate.filter(p => !p.some(id => del.has(id))); r.together = r.together.filter(p => !p.some(id => del.has(id))); r.fixed = r.fixed.filter(f => !del.has(f.sid)); r.front = r.front.filter(f => !del.has(f.sid));
  cls.assign = cleanAssign(cls, cls.assign);
  ids.forEach(id => stuChk.delete(id));
  cls.savedAt = stamp(); save(); renderAll();
}
$('#chkAll').addEventListener('change', e => {
  stuChk.clear(); if (e.target.checked) C().students.forEach(s => stuChk.add(s.id));
  $$('#stuBody [data-chk]').forEach(c => c.checked = e.target.checked); updDelSel();
});
$('#delSel').addEventListener('click', async () => {
  const cls = C(), ids = cls.students.filter(s => stuChk.has(s.id)).map(s => s.id); if (!ids.length) return;
  const names = cls.students.filter(s => stuChk.has(s.id)).map(s => esc(s.name));
  const msg = ids.length === cls.students.length ? `학생 ${ids.length}명 전체를 명단에서 지울까요?` : `${names.slice(0, 5).join(', ')}${names.length > 5 ? ` 외 ${names.length - 5}명` : ''}, 모두 ${ids.length}명을 명단에서 지울까요?`;
  if (!await confirmBox(msg + ' 이 학생들의 자리와 조건도 함께 지워집니다.', '지우기', true)) return;
  removeStudents(ids); toast(`${ids.length}명을 명단에서 지웠습니다.`);
});
$('#stuBody').addEventListener('change', e => {
  if (e.target.dataset.chk) { if (e.target.checked) stuChk.add(e.target.dataset.chk); else stuChk.delete(e.target.dataset.chk); updDelSel(); return; }
  const tr = e.target.closest('tr[data-id]'); if (!tr) return;
  const s = C().students.find(x => x.id === tr.dataset.id), f = e.target.dataset.f;
  s[f] = e.target.value.trim(); markSaved();
});
$('#stuBody').addEventListener('click', async e => {
  const b = e.target.closest('[data-del]'); if (!b) return;
  const cls = C(), s = cls.students.find(x => x.id === b.dataset.del);
  if (!await confirmBox(`${esc(s.name)} 학생을 명단에서 지울까요?`, '지우기', true)) return;
  removeStudents([s.id]);
});
$('#addStu').addEventListener('click', () => { const cls = C(), n = cls.students.length + 1; cls.students.push({ id: uid(), name: `새 학생 ${n}`, deco: cls.students.length % 6 }); save(); renderStudents(); const ins = $$('#stuBody input[data-f=name]'); ins[ins.length - 1].select(); });

// ---------- 분단 구성 ----------
function renderLayout() {
  const cls = C(), L = cls.layout;
  $('#colCount').textContent = L.cols.length;
  $('#colRows').innerHTML = L.cols.map((n, i) => `<div><p>${i + 1}분단</p><span class="step"><button type="button" data-cr="${i}" data-d="-1" aria-label="${i + 1}분단 줄 빼기">−</button><b>${n}줄</b><button type="button" data-cr="${i}" data-d="1" aria-label="${i + 1}분단 줄 더하기">+</button></span></div>`).join('');
  $$('input[name=side]').forEach(r => r.checked = r.value === L.firstSide);
  const n = seatList(cls).length, m = cls.students.length;
  $('#seatCount').textContent = `자리 ${n}석 / 학생 ${m}명` + (n < m ? ` · ${m - n}석이 부족합니다` : n > m ? ` · 빈자리 ${n - m}석` : ' · 딱 맞습니다');
  $('#seatCount').style.color = n < m ? '#b42318' : '';
  draw($('#editRoom'), cls, cleanAssign(cls, cls.assign), S.view, { mode: 'edit' });
}
$('#p-layout').addEventListener('click', e => {
  const cls = C(), L = cls.layout, b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cc) { const d = +b.dataset.cc; if (d > 0 && L.cols.length < 6) L.cols.push(L.cols[L.cols.length - 1] || 4); if (d < 0 && L.cols.length > 1) L.cols.pop(); }
  else if (b.dataset.cr !== undefined) { const i = +b.dataset.cr; L.cols[i] = Math.min(10, Math.max(1, L.cols[i] + +b.dataset.d)); }
  else return;
  L.disabled = L.disabled.filter(id => { const p = parse(id); return p.c <= L.cols.length && p.r <= L.cols[p.c - 1]; });
  cls.assign = cleanAssign(cls, cls.assign); save(); renderLayout();
});
$$('input[name=side]').forEach(r => r.addEventListener('change', () => { C().layout.firstSide = r.value; save(); renderLayout(); }));
bindSeatRoom($('#editRoom'), id => { const L = C().layout; L.disabled = L.disabled.includes(id) ? L.disabled.filter(x => x !== id) : [...L.disabled, id]; C().assign = cleanAssign(C(), C().assign); save(); renderLayout(); });

// ---------- 자리 규칙 ----------
function renderRules() {
  const cls = C(), R = cls.rules, st = cls.students, nm = id => esc((st.find(s => s.id === id) || {}).name || '(지운 학생)');
  const opts = st.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
  ['#sepA', '#sepB', '#togA', '#togB', '#fixS', '#frS'].forEach(q => { const v = $(q).value; $(q).innerHTML = opts; if (v) $(q).value = v; });
  if ($('#sepB').selectedIndex === 0 && st.length > 1 && $('#sepB').value === $('#sepA').value) $('#sepB').selectedIndex = 1;
  if ($('#togB').selectedIndex === 0 && st.length > 1 && $('#togB').value === $('#togA').value) $('#togB').selectedIndex = 1;
  $('#fixSeat').innerHTML = seatList(cls).map(k => `<option value="${k}">${seatLabel(k)}</option>`).join('');
  const maxR = Math.max(1, ...cls.layout.cols);
  $('#frN').innerHTML = [...Array(maxR).keys()].map(i => `<option value="${i + 1}">앞쪽 ${i + 1}줄 안</option>`).join('');
  $('#frN').value = Math.min(2, maxR);
  const li = (txt, key, i) => `<li><span>${txt}</span><button class="btn sm danger" type="button" data-rm="${key}" data-i="${i}">빼기</button></li>`;
  $('#sepList').innerHTML = R.separate.map((p, i) => li(`${nm(p[0])} ↔ ${nm(p[1])}`, 'separate', i)).join('');
  $('#togList').innerHTML = R.together.map((p, i) => li(`${nm(p[0])} ♥ ${nm(p[1])}`, 'together', i)).join('');
  $('#fixList').innerHTML = R.fixed.map((f, i) => li(`${nm(f.sid)} → ${seatLabel(f.seat)}`, 'fixed', i)).join('');
  $('#frList').innerHTML = R.front.map((f, i) => li(`${nm(f.sid)} → 앞쪽 ${f.n}줄 안`, 'front', i)).join('');
  $('#sepNear').checked = R.sepNear; $('#avoidLast').checked = R.avoidLast; $('#manualAll').checked = !!R.manualAll;
  const placed = Object.keys(cleanAssign(cls, cls.assign)).length;
  $('#manualInfo').textContent = R.manualAll ? `지금 ${cls.students.length}명 중 ${placed}명의 자리를 정했습니다.` : '';
}
const rulePair = (key, a, b) => {
  const R = C().rules, A = $(a).value, B = $(b).value;
  if (!A || !B || A === B) { toast('서로 다른 두 학생을 고르세요.'); return; }
  const other = key === 'separate' ? 'together' : 'separate', has = (k) => R[k].some(p => p.includes(A) && p.includes(B));
  if (has(key)) { toast('이미 있는 조건입니다.'); return; }
  if (has(other)) { toast('같은 두 학생에게 "떨어뜨리기"와 "함께 앉히기"를 함께 넣을 수 없습니다.'); return; }
  if (key === 'together' && R.together.some(p => p.includes(A) || p.includes(B))) { toast('한 학생은 짝 조건을 하나만 가질 수 있습니다.'); return; }
  R[key].push([A, B]); save(); renderRules();
};
$('#sepAdd').addEventListener('click', () => rulePair('separate', '#sepA', '#sepB'));
$('#togAdd').addEventListener('click', () => rulePair('together', '#togA', '#togB'));
$('#fixAdd').addEventListener('click', () => { const R = C().rules, s = $('#fixS').value, k = $('#fixSeat').value; if (!s || !k) return; R.fixed = R.fixed.filter(f => f.sid !== s && f.seat !== k); R.fixed.push({ sid: s, seat: k }); save(); renderRules(); });
$('#frAdd').addEventListener('click', () => { const R = C().rules, s = $('#frS').value; if (!s) return; R.front = R.front.filter(f => f.sid !== s); R.front.push({ sid: s, n: +$('#frN').value }); save(); renderRules(); });
$('#p-rules').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (!b) return; C().rules[b.dataset.rm].splice(+b.dataset.i, 1); save(); renderRules(); });
$('#sepNear').addEventListener('change', e => { C().rules.sepNear = e.target.checked; save(); });
$('#avoidLast').addEventListener('change', e => { C().rules.avoidLast = e.target.checked; save(); });
$('#manualAll').addEventListener('change', e => { C().rules.manualAll = e.target.checked; save(); renderRules(); toast(e.target.checked ? '교사 직접 지정을 켰습니다. 교실에서는 정해 둔 자리가 그대로 공개됩니다.' : '교사 직접 지정을 껐습니다. 교실에서 무작위로 뽑습니다.'); });
$('#goManual').addEventListener('click', async () => {
  const cls = C();
  if (!cls.rules.manualAll) { cls.rules.manualAll = true; }
  if (Object.keys(cls.assign).length && await confirmBox('지금 자리를 모두 비우고 처음부터 직접 지정할까요? "그대로 두기"를 누르면 지금 자리에서 고쳐 나갑니다.', '모두 비우고 시작')) cls.assign = {};
  save(); $('nav button[data-tab=seat]').click(); toast('아래 목록에서 이름을 누른 뒤 자리를 누르세요.');
});

// ---------- 기록 ----------
function renderHistory() {
  const cls = C();
  $('#histList').innerHTML = cls.history.map((h, i) => `<li><span><b>${fmtDate(h.date)}</b> <span class="muted">${esc(h.source)} · ${Object.keys(h.assign).length}명</span></span><span class="row-f"><button class="btn sm" type="button" data-hv="${i}">보기</button><button class="btn sm" type="button" data-hr="${i}">복원</button><button class="btn sm danger" type="button" data-hd="${i}">삭제</button></span></li>`).join('') || '<li class="muted">아직 기록이 없습니다.</li>';
}
$('#histList').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const cls = C();
  if (b.dataset.hv !== undefined) {
    const h = cls.history[+b.dataset.hv];
    const tmp = { ...cls, students: Object.entries(h.names).map(([id, name], i) => ({ id, name, deco: (cls.students.find(s => s.id === id) || { deco: i % 6 }).deco })) };
    const p = modal(`<h2>${fmtDate(h.date)} 배치</h2><div id="hvStage" style="height:60vh;display:flex;justify-content:center;align-items:center"><div class="room" id="hvRoom"></div></div>`, [{ label: '닫기', value: 1, cls: 'main' }], true);
    const r = roomHTML(tmp, h.assign, S.view, { mode: 'class' }); $('#hvRoom').className = r.cls; $('#hvRoom').innerHTML = r.html; fit($('#hvStage'), $('#hvRoom'), tmp); fitNames($('#hvRoom'));
    await p;
  } else if (b.dataset.hr !== undefined) {
    const h = cls.history[+b.dataset.hr];
    if (!await confirmBox(`${fmtDate(h.date)}의 자리로 되돌릴까요? 지금 배치는 바뀝니다.`, '복원')) return;
    cls.assign = cleanAssign(cls, h.assign);
    const lost = Object.keys(h.assign).length - Object.keys(cls.assign).length;
    save(); toast(lost > 0 ? `복원했습니다. ${lost}명은 지금 명단이나 자리에 없어 빠졌습니다.` : '복원했습니다.');
    $('nav button[data-tab=seat]').click();
  } else if (b.dataset.hd !== undefined) {
    if (!await confirmBox('이 기록을 지울까요?', '지우기', true)) return;
    cls.history.splice(+b.dataset.hd, 1); save(); renderHistory();
  }
});

// ---------- 설정·백업 ----------
function renderSettings() {
  $('#bkInfo').textContent = S.lastBackup ? `마지막 백업: ${fmtDate(S.lastBackup)}` : '아직 백업한 적이 없습니다.';
}
$('#exportBk').addEventListener('click', () => { S.lastBackup = new Date().toISOString(); save(); download(`두근두근자리뽑기_백업_${today()}.json`, new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' })); renderSettings(); });
$('#importBk').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return; e.target.value = '';
  try {
    const v = JSON.parse(await f.text());
    if (!v || !Array.isArray(v.classes) || !v.classes.length) throw 0;
    if (!await confirmBox(`백업 파일에 반 ${v.classes.length}개가 있습니다. 지금 데이터를 이 백업으로 바꿀까요?`, '불러오기')) return;
    S = v; if (!S.classes.find(c => c.id === S.current)) S.current = S.classes[0].id; save(); renderAll(); toast('백업을 불러왔습니다.');
  } catch (err) { toast('올바른 백업 파일이 아닙니다.'); }
});
$('#wipe').addEventListener('click', async () => {
  if (!await confirmBox('이 컴퓨터에 저장된 모든 반, 명단, 기록을 지울까요?', '다음', true)) return;
  if (!await confirmBox('정말 지울까요? 백업 파일이 없으면 되돌릴 수 없습니다.', '모두 지우기', true)) return;
  try { localStorage.removeItem(KEY); } catch (e) {}
  S = emptyState(); save(); renderAll(); toast('모두 지웠습니다.');
});

// ---------- 자리 뽑기 화면 ----------
let clDrawn = null, clHistId = null, busy = false;
function renderCl(reveal) {
  const cls = C();
  draw($('#clRoom'), cls, clDrawn || {}, S.cview, { mode: clDrawn ? 'class' : 'blank', reveal });
  $('#clView').textContent = S.cview === 'teacher' ? '학생 시점' : '교사 시점';
}
$('#goClass').addEventListener('click', async () => {
  const cls = C();
  if (!cls.students.length) { toast('먼저 학생 명단을 넣어 주세요.'); return; }
  clDrawn = null; clHistId = null; S.cview = 'student';
  $('#cl').classList.add('on'); $('#drawBtn').style.display = ''; $('#clMsg').style.display = 'none';
  try { await document.documentElement.requestFullscreen(); } catch (e) {}
  renderCl(false);
});
const wait = ms => new Promise(r => setTimeout(r, ms));
async function doDraw() {
  if (busy) return; busy = true;
  const cls = C(), manual = cls.rules.manualAll;
  const A = manual ? cleanAssign(cls, cls.assign) : generate(cls, { skipHistId: clHistId });
  if (manual && Object.keys(A).length < cls.students.length) { $('#clMsg').textContent = '아직 자리가 정해지지 않은 학생이 있습니다'; $('#clMsg').style.display = 'block'; busy = false; return; }
  if (!A) { $('#clMsg').textContent = '잠시 후 다시 눌러 주세요'; $('#clMsg').style.display = 'block'; busy = false; return; }
  $('#clMsg').style.display = 'none'; $('#drawBtn').style.display = 'none';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cd = $('#cd'), sp = cd.querySelector('span');
  cd.classList.add('on');
  for (const n of [3, 2, 1]) { sp.textContent = n; sp.style.animation = 'none'; void sp.offsetWidth; sp.style.animation = ''; await wait(reduce ? 150 : 560); }
  cd.classList.remove('on');
  clDrawn = A; renderCl(!reduce);
  cls.assign = { ...A };
  const snap = snapshot(cls, A, '교실 뽑기');
  if (clHistId) { const i = cls.history.findIndex(h => h.id === clHistId); if (i >= 0) cls.history.splice(i, 1); }
  clHistId = snap.id; cls.history.unshift(snap); save();
  busy = false;
}
$('#drawBtn').addEventListener('click', doDraw);
$('#clRedo').addEventListener('click', doDraw);
$('#clView').addEventListener('click', () => { S.cview = S.cview === 'teacher' ? 'student' : 'teacher'; save(); renderCl(false); });
$('#clExit').addEventListener('click', async () => {
  if (!await confirmBox('자리 뽑기 화면을 나갈까요?', '나가기')) return;
  $('#cl').classList.remove('on');
  try { if (document.fullscreenElement) await document.exitFullscreen(); } catch (e) {}
  renderAll();
});

// ---------- 전체 ----------
function renderAll() {
  if (tab === 'seat') renderSeat();
  if (tab === 'students') renderStudents();
  if (tab === 'layout') renderLayout();
  if (tab === 'rules') renderRules();
  if (tab === 'history') renderHistory();
  if (tab === 'settings') renderSettings();
}
const refit = () => {
  const cls = C();
  if ($('#cl').classList.contains('on')) { fit($('#clStage'), $('#clRoom'), cls); fitNames($('#clRoom')); }
  if (tab === 'seat') { fit($('#seatStage'), $('#seatRoom'), cls); fitNames($('#seatRoom')); }
  if (tab === 'layout') { fit($('#editStage'), $('#editRoom'), cls); fitNames($('#editRoom')); }
};
const ro = new ResizeObserver(refit);
ro.observe(document.body); ro.observe($('#clStage'));
document.addEventListener('fullscreenchange', () => setTimeout(refit, 60));
save();
renderAll();
})();
