/* JK로또 — 정적 웹앱 (빌드 도구 없음) */
(function () {
'use strict';

/* ---------- 저장소 ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('jk.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('jk.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const rnd = () => { const a = new Uint32Array(1); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : (a[0] = Math.random() * 4294967296); return a[0] / 4294967296; };

/* ---------- 회차 데이터 ---------- */
let DRAWS = [];
function loadDraws() {
  const base = (window.LOTTO_DRAWS || []).map(r => ({ no: r[0], date: r[1], nums: r.slice(2, 8), bonus: r[8], w1n: r[9], w1a: r[10] }));
  const extra = store.get('extra', []);
  const map = new Map(base.map(d => [d.no, d]));
  extra.forEach(d => { if (!map.has(d.no)) map.set(d.no, Object.assign({ manual: true }, d)); });
  DRAWS = [...map.values()].sort((a, b) => a.no - b.no);
}
loadDraws();
const latest = () => DRAWS[DRAWS.length - 1];
const byNo = no => DRAWS.find(d => d.no === no);

/* 추첨 일정: 1회 = 2002-12-07(토) 20:45 KST, 매주 토요일 */
const T0 = Date.UTC(2002, 11, 7, 11, 35); // 20:35 KST
const WEEK = 7 * 864e5;
function drawnNoByClock(now) { return Math.floor((now - T0) / WEEK) + 1; }
function drawDate(no) { return new Date(T0 + (no - 1) * WEEK); }
function fmtKDate(d) { // KST 기준 표시
  const k = new Date(d.getTime() + 9 * 36e5);
  return (k.getUTCMonth() + 1) + '월 ' + k.getUTCDate() + '일(' + '일월화수목금토'[k.getUTCDay()] + ')';
}
function fmtYmd(s) { return s ? s.slice(0, 4) + '.' + s.slice(4, 6) + '.' + s.slice(6, 8) : ''; }
function fmtWon(n) {
  if (!n) return '-';
  if (n >= 1e8) { const e = Math.floor(n / 1e8), m = Math.round((n % 1e8) / 1e4); return e + '억' + (m ? ' ' + m.toLocaleString() + '만' : '') + '원'; }
  return Math.round(n / 1e4).toLocaleString() + '만원';
}
const nextNo = () => Math.max(latest().no, drawnNoByClock(Date.now())) + 1;

/* ---------- 통계 ---------- */
let S = null;
function buildStats() {
  const N = DRAWS.length, last = latest().no;
  const freq = Array(46).fill(0), rec = Array(46).fill(0), rec20 = Array(46).fill(0), lastSeen = Array(46).fill(0);
  const sums = [], odd = Array(7).fill(0), low = Array(7).fill(0), cons = Array(6).fill(0), maxDec = Array(7).fill(0), decAvg = Array(5).fill(0);
  const combos = new Set();
  DRAWS.forEach((d, i) => {
    const age = N - i;
    d.nums.forEach(n => { freq[n]++; if (age <= 50) rec[n]++; if (age <= 20) rec20[n]++; lastSeen[n] = d.no; });
    const f = feat(d.nums);
    sums.push(f.sum); odd[f.odd]++; low[f.low]++; cons[Math.min(f.cons, 5)]++; maxDec[f.maxDec]++;
    f.dec.forEach((c, j) => decAvg[j] += c / N);
    combos.add(d.nums.join(','));
  });
  const sorted = sums.slice().sort((a, b) => a - b);
  const pct = p => sorted[Math.floor(p * (N - 1))];
  const gap = lastSeen.map((s, n) => n ? last - s : 0);
  S = { N, last, freq, rec, rec20, gap, sums, sorted, pct, odd, low, cons, maxDec, decAvg, combos,
    fMean: 6 * N / 45, fMax: Math.max(...freq.slice(1)), fMin: Math.min(...freq.slice(1)) };
}
function feat(nums) {
  const a = nums.slice().sort((x, y) => x - y);
  const dec = [0, 0, 0, 0, 0];
  a.forEach(n => dec[Math.min(4, Math.floor((n - 1) / 10))]++);
  let cons = 0; for (let i = 1; i < 6; i++) if (a[i] - a[i - 1] === 1) cons++;
  const ends = new Set(a.map(n => n % 10)).size;
  return { a, sum: a.reduce((s, n) => s + n, 0), odd: a.filter(n => n % 2).length, low: a.filter(n => n <= 22).length, dec, maxDec: Math.max(...dec), cons, ends };
}
buildStats();

/* ---------- 공 ---------- */
const bc = n => n <= 10 ? 'y' : n <= 20 ? 'b' : n <= 30 ? 'r' : n <= 40 ? 'g' : 'gr';
const ball = (n, cls) => '<span class="ball ' + bc(n) + (cls ? ' ' + cls : '') + '">' + n + '</span>';
const ballsHtml = (nums, opt) => {
  opt = opt || {};
  let h = nums.map(n => ball(n, (opt.s ? 's ' : '') + (opt.draw ? (opt.draw.nums.includes(n) ? 'hit' : (n === opt.draw.bonus ? 'hit' : 'off')) : ''))).join('');
  if (opt.bonus) h += '<span class="plus">+</span>' + ball(opt.bonus, opt.s ? 's' : '');
  return '<div class="balls">' + h + '</div>';
};

/* ---------- 등수 ---------- */
function rankOf(nums, d) {
  const m = nums.filter(n => d.nums.includes(n)).length, b = nums.includes(d.bonus);
  const r = m === 6 ? 1 : m === 5 && b ? 2 : m === 5 ? 3 : m === 4 ? 4 : m === 3 ? 5 : 0;
  return { m, b, r };
}
function rankBadge(x) {
  if (!x.r) return '<span class="rank">' + x.m + '개 일치 · 낙첨</span>';
  return '<span class="rank win' + (x.r <= 2 ? ' w1' : '') + '">' + x.r + '등' + (x.r === 2 ? ' (5+보너스)' : ' · ' + x.m + '개') + '</span>';
}

/* ---------- AI 추천 ---------- */
const STRATS = [
  { key: 'A', name: '균형 통계형', w: n => 0.55 * S.freq[n] / S.fMean + 0.45 * (S.rec[n] / (50 * 6 / 45)), ok: f => f.odd >= 2 && f.odd <= 4 && f.low >= 2 && f.low <= 4 && f.sum >= S.pct(.2) && f.sum <= S.pct(.8) && f.cons <= 1 && f.maxDec <= 2 },
  { key: 'B', name: '최근 강세형', w: n => Math.pow(S.rec[n] + 0.6, 2.2), ok: (f, a) => a.filter(n => HOT10.includes(n)).length >= 3 && f.sum >= S.pct(.1) && f.sum <= S.pct(.9) && f.odd >= 1 && f.odd <= 5 },
  { key: 'C', name: '미출현 반등형', w: n => Math.pow(S.gap[n] + 1, 0.9), ok: (f, a) => a.filter(n => S.gap[n] >= 10).length >= 2 && f.sum >= S.pct(.1) && f.sum <= S.pct(.9) && f.odd >= 2 && f.odd <= 4 },
  { key: 'D', name: '당첨 패턴 맞춤형', w: () => 1, ok: f => f.odd === 3 && f.low === 3 && f.sum >= S.pct(.35) && f.sum <= S.pct(.65) && f.ends >= 5 && f.maxDec <= 2 && f.cons <= 1 },
  { key: 'E', name: '연속번호 포함형', w: n => S.freq[n] / S.fMean, ok: f => f.cons === 1 && f.odd >= 2 && f.odd <= 4 && f.sum >= S.pct(.15) && f.sum <= S.pct(.85) && f.maxDec <= 3 }
];
let HOT10 = [], COLD10 = [];
function hotCold() {
  const ns = Array.from({ length: 45 }, (_, i) => i + 1);
  HOT10 = ns.slice().sort((a, b) => S.rec[b] - S.rec[a] || S.freq[b] - S.freq[a]).slice(0, 10);
  COLD10 = ns.slice().sort((a, b) => S.gap[b] - S.gap[a]).slice(0, 10);
}
hotCold();
function wpick(wf) {
  const pool = Array.from({ length: 45 }, (_, i) => i + 1), out = [];
  const w = pool.map(n => Math.max(0.0001, wf(n)));
  while (out.length < 6) {
    let t = 0; for (let i = 0; i < pool.length; i++) t += w[i];
    let x = rnd() * t, i = 0; for (; i < pool.length - 1; i++) { x -= w[i]; if (x <= 0) break; }
    out.push(pool[i]); pool.splice(i, 1); w.splice(i, 1);
  }
  return out.sort((a, b) => a - b);
}
function genLine(st, taken) {
  for (let t = 0; t < 4000; t++) {
    const a = wpick(st.w), f = feat(a), k = a.join(',');
    if (S.combos.has(k) || taken.has(k)) continue;
    if (st.ok(f, a)) return a;
  }
  return wpick(st.w);
}
function reasonOf(st, a) {
  const f = feat(a), parts = [];
  if (st.key === 'A') parts.push('전체·최근 출현 빈도를 반반 섞어 고르고, 한 번호대에 몰리지 않게 맞췄어요');
  if (st.key === 'B') { const h = a.filter(n => HOT10.includes(n)); parts.push('최근 50회 강세 번호 <b>' + h.join('·') + '</b> 포함'); }
  if (st.key === 'C') { const c = a.filter(n => S.gap[n] >= 10).sort((x, y) => S.gap[y] - S.gap[x]); parts.push('오래 쉰 번호 <b>' + c.map(n => n + '(' + S.gap[n] + '회)').join(' · ') + '</b> 반등 노림'); }
  if (st.key === 'D') parts.push('과거 당첨에서 가장 흔한 <b>홀짝 3:3 · 저고 3:3</b> 모양, 끝수도 고르게');
  if (st.key === 'E') { let p = ''; for (let i = 1; i < 6; i++) if (a[i] - a[i - 1] === 1) p = a[i - 1] + '-' + a[i]; parts.push('당첨번호 절반가량에 있는 연속번호 <b>' + p + '</b> 넣음'); }
  parts.push((st.key === 'D' ? '' : '홀짝 ' + f.odd + ':' + (6 - f.odd) + ' · ') + '합계 ' + f.sum);
  return parts.join(' · ');
}
function shortOf(k, a) {
  const f = feat(a);
  if (k === 'A') return '균형 · 홀짝 ' + f.odd + ':' + (6 - f.odd) + ' · 합 ' + f.sum;
  if (k === 'B') return '최근 강세 ' + a.filter(n => HOT10.includes(n)).join('·') + ' · 합 ' + f.sum;
  if (k === 'C') return '미출현 ' + a.filter(n => S.gap[n] >= 10).sort((x, y) => S.gap[y] - S.gap[x]).slice(0, 2).map(n => n + '(' + S.gap[n] + '회)').join('·') + ' · 합 ' + f.sum;
  if (k === 'D') return '당첨 패턴 3:3 · 합 ' + f.sum;
  let p = ''; for (let i = 1; i < 6; i++) if (a[i] - a[i - 1] === 1) p = a[i - 1] + '-' + a[i];
  return '연속 ' + p + ' · 홀짝 ' + f.odd + ':' + (6 - f.odd) + ' · 합 ' + f.sum;
}
function makeRec() {
  const taken = new Set();
  const lines = STRATS.map(st => { const a = genLine(st, taken); taken.add(a.join(',')); return { k: st.key, s: st.name, nums: a, why: reasonOf(st, a) }; });
  const r = { target: nextNo(), at: Date.now(), lines };
  store.set('rec', r);
  return r;
}
let REC = store.get('rec', null);
if (!REC || REC.target !== nextNo() || !REC.lines || REC.lines.length !== 5) REC = makeRec();

/* ---------- 상단 ---------- */
function renderTop() {
  const nx = nextNo();
  $('#nextdraw').innerHTML = '<b>' + nx + '회 추첨</b>' + fmtKDate(drawDate(nx)) + ' 20:35';
}

/* ---------- 추천 화면 ---------- */
function renderRec(anim) {
  $('#recTitle').textContent = REC.target + '회 AI 추천';
  $('#recSub').textContent = '1~' + S.last + '회 당첨번호 통계 기반 · 줄을 누르면 근거·저장';
  const list = $('#recList');
  list.className = 'reclist' + (anim ? ' pop' : '');
  list.innerHTML = REC.lines.map((l, i) =>
    '<div class="rl" data-line="' + i + '" role="button" tabindex="0" aria-label="' + l.k + '줄 자세히">' +
      '<div class="tag">' + l.k + '</div>' +
      '<div>' + ballsHtml(l.nums) + '<div class="rs">' + esc(shortOf(l.k, l.nums)) + '</div></div>' +
      '<span class="more" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></span>' +
    '</div>').join('');
  if (anim) list.querySelectorAll('.rl').forEach((c, i) => c.querySelectorAll('.ball').forEach((b, j) => b.style.animationDelay = (i * 60 + j * 45) + 'ms'));
  $('#hotBalls').innerHTML = HOT10.slice(0, 6).map(n => ball(n, 's')).join('');
  $('#coldBalls').innerHTML = COLD10.slice(0, 6).map(n => ball(n, 's')).join('');
}
const lineText = l => l.k + ' ' + l.nums.map(n => String(n).padStart(2, '0')).join(' ');
$('#btnRoll').onclick = () => { REC = makeRec(); renderRec(true); };
$('#btnCopyAll').onclick = () => copy('JK로또 ' + REC.target + '회 추천\n' + REC.lines.map(lineText).join('\n'));
$('#btnSaveSet').onclick = () => {
  const h = store.get('hist', []);
  const key = REC.lines.map(l => l.nums.join(',')).join('|');
  if (h.some(x => x.lines.map(l => l.nums.join(',')).join('|') === key)) return toast('이미 저장한 추천이에요');
  h.unshift({ id: uid(), target: REC.target, at: Date.now(), lines: REC.lines.map(l => ({ k: l.k, s: l.s, nums: l.nums })) });
  store.set('hist', h.slice(0, 60)); toast(REC.target + '회 추천 5줄을 기록했어요'); renderMine(); renderCheck();
};
function openLine(i) {
  const l = REC.lines[i];
  openSheet('<div class="grab"></div><h3>' + l.k + ' · ' + esc(l.s) + '</h3>' +
    '<div style="margin:12px 0">' + ballsHtml(l.nums) + '</div>' +
    '<p class="sub" style="color:var(--ink);font-size:15px">' + reasonOf(STRATS.find(s => s.key === l.k), l.nums) + '</p>' +
    '<div class="sheetrow"><button class="btn" id="lnCopy">복사</button><button class="btn" id="lnMine" style="white-space:nowrap">나의번호 저장</button><button class="btn dark" id="lnAna">분석</button></div>', sh => {
    sh.querySelector('#lnCopy').onclick = () => copy(lineText(l));
    sh.querySelector('#lnMine').onclick = () => { closeSheet(); addMine(l.nums, REC.target + '회 추천 ' + l.k); };
    sh.querySelector('#lnAna').onclick = () => { closeSheet(); ANA = l.nums.slice(); go('ana'); renderAna(); };
  });
}
$('#recList').addEventListener('click', e => { const r = e.target.closest('.rl'); if (r) openLine(+r.dataset.line); });
$('#recList').addEventListener('keydown', e => { const r = e.target.closest('.rl'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openLine(+r.dataset.line); } });

/* ---------- 나의번호 ---------- */
let MINE = store.get('mine', []);
function saveMine() { store.set('mine', MINE); }
function addMine(nums, name) {
  const k = nums.slice().sort((a, b) => a - b).join(',');
  if (MINE.some(m => m.nums.join(',') === k)) return toast('이미 나의번호에 있어요');
  MINE.push({ id: uid(), name: name || ('나의번호 ' + (MINE.length + 1)), nums: k.split(',').map(Number), at: Date.now() });
  saveMine(); renderMine(); renderCheck(); renderAnaPicks(); toast('나의번호에 저장했어요');
}
function renderMine() {
  $('#mineList').innerHTML = MINE.length ? MINE.map(m =>
    '<div class="card"><div class="rowhead"><span class="nm">' + esc(m.name) + '</span>' +
    '<span class="sp"></span>' +
    '<button class="iconbtn" aria-label="분석" data-mana="' + m.id + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7"/></svg></button>' +
    '<button class="iconbtn" aria-label="수정" data-medit="' + m.id + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></button>' +
    '<button class="iconbtn" aria-label="삭제" data-mdel="' + m.id + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg></button>' +
    '</div>' + ballsHtml(m.nums) + '</div>').join('')
    : '<div class="card empty-st"><b>아직 저장한 번호가 없어요</b>위의 ‘+ 번호 추가’로 고정 번호를 넣거나, 추천 화면에서 ‘나의번호로 저장’을 눌러 보세요.</div>';
  const h = store.get('hist', []);
  $('#histList').innerHTML = h.length ? h.map(x =>
    '<div class="card"><div class="rowhead"><span class="nm">' + x.target + '회 추천</span><span class="meta">' + new Date(x.at).toLocaleDateString('ko-KR') + '</span><span class="sp"></span>' +
    '<button class="iconbtn" aria-label="삭제" data-hdel="' + x.id + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg></button></div>' +
    x.lines.map(l => '<div class="line" style="margin-top:6px"><div class="tag" style="width:28px;height:28px;font-size:13px">' + l.k + '</div>' + ballsHtml(l.nums, { s: 1 }) + '</div>').join('') + '</div>').join('')
    : '<div class="card empty-st">추천 화면에서 ‘추천 기록 저장’을 누르면 여기에 쌓이고, 추첨 후 자동으로 맞춰 봐요.</div>';
}
$('#btnAddMine').onclick = () => openPicker({ title: '나의번호 추가', name: '나의번호 ' + (MINE.length + 1), done: (nums, name) => addMine(nums, name) });
$('#v-mine').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.mdel) {
    const i = MINE.findIndex(m => m.id === b.dataset.mdel), old = MINE[i];
    MINE.splice(i, 1); saveMine(); renderMine(); renderCheck(); renderAnaPicks();
    toast('‘' + old.name + '’ 삭제함', '되돌리기', () => { MINE.splice(i, 0, old); saveMine(); renderMine(); renderCheck(); renderAnaPicks(); });
  }
  if (b.dataset.medit) {
    const m = MINE.find(x => x.id === b.dataset.medit);
    openPicker({ title: '나의번호 수정', name: m.name, init: m.nums, done: (nums, name) => { m.nums = nums; m.name = name || m.name; saveMine(); renderMine(); renderCheck(); renderAnaPicks(); toast('수정했어요'); } });
  }
  if (b.dataset.mana) { ANA = MINE.find(x => x.id === b.dataset.mana).nums.slice(); go('ana'); renderAna(); }
  if (b.dataset.hdel) {
    const h = store.get('hist', []), i = h.findIndex(x => x.id === b.dataset.hdel), old = h[i];
    h.splice(i, 1); store.set('hist', h); renderMine(); renderCheck();
    toast('추천 기록 삭제함', '되돌리기', () => { const h2 = store.get('hist', []); h2.splice(i, 0, old); store.set('hist', h2); renderMine(); renderCheck(); });
  }
});
$('#btnExport').onclick = () => copy('JKLOTTO:' + btoa(unescape(encodeURIComponent(JSON.stringify({ mine: MINE, hist: store.get('hist', []), extra: store.get('extra', []) })))), '백업 코드를 복사했어요. 메모 앱 등에 붙여 두세요');
$('#btnImport').onclick = () => openSheet('<h3>백업 코드 붙여넣기</h3><p class="sub">‘백업 코드 복사’로 받은 JKLOTTO: 로 시작하는 글자를 붙여 넣으세요. 지금 번호에 합쳐집니다.</p><input class="txt" id="impTxt" autocomplete="off"><div class="sheetrow" style="margin-top:12px"><button class="btn" data-close>취소</button><button class="btn dark" id="impGo">불러오기</button></div>', sh => {
  sh.querySelector('#impGo').onclick = () => {
    try {
      const t = sh.querySelector('#impTxt').value.trim().replace(/^JKLOTTO:/, '');
      const o = JSON.parse(decodeURIComponent(escape(atob(t))));
      const have = new Set(MINE.map(m => m.nums.join(',')));
      (o.mine || []).forEach(m => { if (Array.isArray(m.nums) && m.nums.length === 6 && !have.has(m.nums.join(','))) MINE.push({ id: uid(), name: String(m.name || '나의번호').slice(0, 30), nums: m.nums.map(Number), at: m.at || Date.now() }); });
      saveMine();
      const h = store.get('hist', []); (o.hist || []).forEach(x => { if (!h.some(y => y.id === x.id)) h.push(x); }); store.set('hist', h);
      const ex = store.get('extra', []); (o.extra || []).forEach(x => { if (!ex.some(y => y.no === x.no)) ex.push(x); }); store.set('extra', ex);
      loadDraws(); buildStats(); hotCold(); closeSheet(); renderAll(); toast('불러왔어요');
    } catch (err) { toast('코드를 읽지 못했어요'); }
  };
});

/* ---------- 번호 고르기 시트 ---------- */
function openPicker(o) {
  let sel = (o.init || []).slice();
  const html = '<div class="grab"></div><h3>' + esc(o.title) + '</h3><p class="sub" id="pkCnt"></p>' +
    (o.name != null ? '<label class="lbl" for="pkName">이름</label><input class="txt" id="pkName" maxlength="30" value="' + esc(o.name) + '">' : '') +
    '<div class="grid45" id="pkGrid">' + Array.from({ length: 45 }, (_, i) => '<button data-n="' + (i + 1) + '">' + (i + 1) + '</button>').join('') + '</div>' +
    (o.bonus ? '<label class="lbl" for="pkBonus">보너스 번호</label><input class="txt" id="pkBonus" type="number" inputmode="numeric" min="1" max="45">' : '') +
    '<div class="sheetrow" style="margin-top:12px"><button class="btn" id="pkClear">초기화</button>' + (o.bonus ? '' : '<button class="btn" id="pkAuto">나머지 자동</button>') + '<button class="btn dark" id="pkOk">완료</button></div>';
  openSheet(html, sh => {
    const grid = sh.querySelector('#pkGrid');
    const paint = () => {
      grid.querySelectorAll('button').forEach(b => { const n = +b.dataset.n, on = sel.includes(n); b.className = on ? 'sel' : ''; b.style.background = on ? 'var(--' + bc(n) + ')' : ''; });
      sh.querySelector('#pkCnt').textContent = sel.length + ' / 6개 선택' + (sel.length === 6 ? ' — 완료를 누르세요' : '');
      sh.querySelector('#pkOk').disabled = sel.length !== 6;
    };
    grid.onclick = e => { const b = e.target.closest('button'); if (!b) return; const n = +b.dataset.n; if (sel.includes(n)) sel = sel.filter(x => x !== n); else if (sel.length < 6) sel.push(n); else toast('6개까지 고를 수 있어요'); paint(); };
    sh.querySelector('#pkClear').onclick = () => { sel = []; paint(); };
    const au = sh.querySelector('#pkAuto'); if (au) au.onclick = () => { while (sel.length < 6) { const n = 1 + Math.floor(rnd() * 45); if (!sel.includes(n)) sel.push(n); } paint(); };
    sh.querySelector('#pkOk').onclick = () => {
      const nums = sel.slice().sort((a, b) => a - b);
      let bonus = null;
      if (o.bonus) { bonus = +sh.querySelector('#pkBonus').value; if (!(bonus >= 1 && bonus <= 45) || nums.includes(bonus)) return toast('보너스 번호를 확인해 주세요 (1~45, 본번호와 달라야 함)'); }
      const nm = sh.querySelector('#pkName'); closeSheet(); o.done(nums, nm ? nm.value.trim() : null, bonus);
    };
    paint();
  });
}
let sheetCleanup = null;
function openSheet(html, init) {
  const sh = $('#sheet'); sh.innerHTML = html; sh.classList.add('on'); $('#back').classList.add('on');
  sh.querySelectorAll('[data-close]').forEach(b => b.onclick = closeSheet);
  if (init) init(sh);
}
function closeSheet() { $('#sheet').classList.remove('on'); $('#back').classList.remove('on'); if (sheetCleanup) { sheetCleanup(); sheetCleanup = null; } }
$('#back').onclick = closeSheet;
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

/* ---------- 당첨 확인 ---------- */
let VIEW_NO = null;
function renderDrawCard() {
  const d = byNo(VIEW_NO) || latest(); VIEW_NO = d.no;
  $('#drawCard').innerHTML =
    '<div class="dh"><button class="navb" id="dPrev" aria-label="이전 회차"' + (d.no <= DRAWS[0].no ? ' disabled' : '') + '><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M15 5l-7 7 7 7"/></svg></button>' +
    '<div style="flex:1;text-align:center"><b>' + d.no + '회 당첨번호</b><br><span>' + (d.date ? fmtYmd(d.date) : fmtKDate(drawDate(d.no))) + (d.manual ? ' · 직접 입력' : '') + '</span></div>' +
    '<button class="navb" id="dNext" aria-label="다음 회차"' + (d.no >= latest().no ? ' disabled' : '') + '><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg></button></div>' +
    '<div style="display:flex;justify-content:center">' + ballsHtml(d.nums, { bonus: d.bonus }) + '</div>' +
    '<div class="prize" style="text-align:center">' + (d.w1n ? '1등 ' + d.w1n + '명 · 1인당 ' + fmtWon(d.w1a) : d.manual ? '당첨금 정보 없음' : '1등 당첨자 없음') + '</div>';
  $('#dPrev').onclick = () => { const i = DRAWS.indexOf(d); if (i > 0) { VIEW_NO = DRAWS[i - 1].no; renderCheck(); } };
  $('#dNext').onclick = () => { const i = DRAWS.indexOf(d); if (i < DRAWS.length - 1) { VIEW_NO = DRAWS[i + 1].no; renderCheck(); } };
}
function renderStale() {
  const want = drawnNoByClock(Date.now()), have = latest().no;
  if (want <= have) { $('#staleBox').innerHTML = ''; return; }
  $('#staleBox').innerHTML = '<div class="banner"><p><b>' + (have + 1) + '회' + (want > have + 1 ? ' ~ ' + want + '회' : '') + ' 결과가 앱에 아직 없어요.</b><br>동행복권 결과를 보고 직접 넣으면 바로 맞춰 볼 수 있어요.</p>' +
    '<button class="btn sm dark" id="btnManual">' + (have + 1) + '회 직접 입력</button>' +
    '<a class="btn sm" href="https://www.dhlottery.co.kr/lt645/result" target="_blank" rel="noopener">동행복권 결과 보기</a></div>';
  $('#btnManual').onclick = () => openPicker({ title: (have + 1) + '회 당첨번호 입력', bonus: true, done: (nums, _n, bonus) => {
    const ex = store.get('extra', []); ex.push({ no: have + 1, date: '', nums, bonus }); store.set('extra', ex);
    loadDraws(); buildStats(); hotCold(); VIEW_NO = have + 1; renderAll(); toast((have + 1) + '회 결과를 저장했어요');
  } });
}
function checkRows(list, d) {
  return list.map(x => '<div class="card"><div class="rowhead"><span class="nm">' + esc(x.name) + '</span><span class="sp"></span>' + rankBadge(rankOf(x.nums, d)) + '</div>' + ballsHtml(x.nums, { draw: d }) + '</div>').join('');
}
function renderCheck() {
  renderDrawCard(); renderStale();
  const d = byNo(VIEW_NO);
  $('#mineCheckTitle').textContent = '나의번호 맞춰보기 · ' + d.no + '회';
  $('#mineCheck').innerHTML = MINE.length ? checkRows(MINE, d) : '<div class="card empty-st">나의번호를 저장하면 여기서 자동으로 등수를 알려 드려요.</div>';
  const h = store.get('hist', []);
  const done = h.filter(x => byNo(x.target)), wait = h.filter(x => !byNo(x.target));
  $('#histCheck').innerHTML = (done.map(x => { const dd = byNo(x.target); return '<h3 style="font-size:14px;margin:12px 0 6px">' + x.target + '회 추천 결과</h3>' + checkRows(x.lines.map(l => ({ name: l.k + ' ' + l.s, nums: l.nums })), dd); }).join('') +
    (wait.length ? '<p class="sub">' + wait.map(x => x.target + '회').join(', ') + ' 추천은 추첨 후 맞춰 볼 수 있어요.</p>' : '')) || '<div class="card empty-st">저장한 추천 기록이 없어요.</div>';
}

/* QR */
function parseQR(text) {
  const t = String(text || '').trim();
  const m = t.match(/[?&]v=(\d{3,4})([a-z0-9]+)/i);
  if (!m) return null;
  const no = parseInt(m[1], 10), games = [], re = /([a-z])(\d{12})/gi;
  let g;
  while ((g = re.exec(m[2]))) {
    if (g[1].toLowerCase() === 'n' || /^0+$/.test(g[2])) continue;
    const nums = g[2].match(/\d\d/g).map(Number);
    if (nums.every(n => n >= 1 && n <= 45) && new Set(nums).size === 6) games.push(nums.sort((a, b) => a - b));
  }
  return games.length ? { no, games } : null;
}
function isUrl(t) { try { const u = new URL(t); return /^https?:$/.test(u.protocol) ? u : null; } catch (e) { return null; } }
function showQR(text) {
  const box = $('#qrResult'), u = isUrl(text), p = parseQR(text);
  const official = u && /(^|\.)dhlottery\.co\.kr$/i.test(u.hostname);
  let h = '<div class="card" style="margin-top:12px">';
  if (p) {
    const d = byNo(p.no);
    h += '<div class="rowhead"><span class="nm">' + p.no + '회 용지 · ' + p.games.length + '게임</span><span class="sp"></span>' + (official ? '<span class="okmark">✓ 동행복권 QR</span>' : '') + '</div>';
    if (!d) h += '<p class="sub" style="margin:0 0 8px">' + (p.no > latest().no ? p.no + '회는 ' + (p.no > drawnNoByClock(Date.now()) ? '아직 추첨 전이에요 (' + fmtKDate(drawDate(p.no)) + ' 20:35).' : '결과가 앱에 아직 없어요. 위에서 직접 입력하거나 동행복권에서 확인하세요.') : '이 회차 정보가 없어요.') + '</p>';
    h += p.games.map((g, i) => '<div class="rowhead" style="margin:10px 0 6px"><span class="meta">' + 'ABCDE'[i] + '게임</span><span class="sp"></span>' + (d ? rankBadge(rankOf(g, d)) : '') + '</div>' + ballsHtml(g, d ? { draw: d } : {})).join('');
    h += '<div class="sheetrow" style="margin-top:12px">' + (u ? '<a class="btn dark" href="' + esc(u.href) + '" target="_blank" rel="noopener">동행복권 확인 페이지 열기</a>' : '') + '<button class="btn" id="qrToMine">나의번호로 저장</button></div>';
  } else if (u) {
    h += '<div class="rowhead"><span class="nm">QR 링크</span></div><p style="word-break:break-all;font-size:14px;margin:0 0 10px">' + esc(u.href) + '</p>' +
      (official ? '' : '<p class="warn" style="margin:0 0 10px">동행복권 주소가 아니에요. 열기 전에 주소를 확인하세요.</p>') +
      '<a class="btn dark wide" href="' + esc(u.href) + '" target="_blank" rel="noopener">링크 열기</a>';
  } else {
    h += '<p style="margin:0">로또 QR이 아니에요: <span style="word-break:break-all">' + esc(t0(text)) + '</span></p>';
  }
  box.innerHTML = h + '</div>';
  const tm = $('#qrToMine'); if (tm) tm.onclick = () => p.games.forEach((g, i) => addMine(g, p.no + '회 용지 ' + 'ABCDE'[i]));
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  if (p) store.set('lastQR', text);
}
const t0 = s => String(s).slice(0, 200);
$('#btnQrText').onclick = () => { const v = $('#qrText').value.trim(); if (v) showQR(v); };
$('#qrText').addEventListener('keydown', e => { if (e.key === 'Enter') $('#btnQrText').click(); });

let jsqrP = null;
function loadJsQR() {
  if (window.jsQR) return Promise.resolve(window.jsQR);
  if (!jsqrP) jsqrP = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'; s.onload = () => res(window.jsQR); s.onerror = () => { jsqrP = null; rej(new Error('jsQR')); }; document.head.appendChild(s); });
  return jsqrP;
}
let detector = null;
try { if ('BarcodeDetector' in window) detector = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { detector = null; }
async function decodeCanvas(cv) {
  if (detector) { try { const r = await detector.detect(cv); if (r && r.length) return r[0].rawValue; } catch (e) { /* jsQR 사용 */ } }
  const q = await loadJsQR(), ctx = cv.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, cv.width, cv.height), r = q(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
  return r ? r.data : null;
}
let stream = null, scanTimer = 0, camSession = 0, camStarting = false;
function cameraMessage(message) {
  $('#cameraStatus').textContent = message;
}
async function startCam() {
  if (stream || camStarting) return stopCam();
  if (!window.isSecureContext) {
    cameraMessage('카메라는 HTTPS 주소에서 사용할 수 있어요. https://로 시작하는 앱 주소를 Chrome 또는 Safari에서 열어 주세요. 사진으로 스캔도 이용할 수 있어요.');
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    cameraMessage('이 브라우저에서는 카메라를 열 수 없어요. 카카오톡 등의 내부 화면이라면 메뉴에서 외부 브라우저로 열기를 선택해 Chrome 또는 Safari로 열어 주세요.');
    return;
  }
  const session = ++camSession;
  camStarting = true;
  $('#btnCam span').textContent = '카메라 열기 취소';
  cameraMessage('카메라 권한 요청이 나오면 허용해 주세요.');
  const v = $('#scanVideo');
  try {
    const acquired = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
    if (session !== camSession) { acquired.getTracks().forEach(t => t.stop()); return; }
    stream = acquired;
    v.srcObject = stream;
    v.muted = true;
    $('#scanBox').classList.add('on');
    await v.play();
    if (session !== camSession) return;
    camStarting = false;
    $('#btnCam span').textContent = '스캔 멈추기';
    cameraMessage('로또 용지의 QR 코드를 네모 안에 맞춰 주세요.');
  } catch (e) {
    if (session !== camSession) return;
    stopCam();
    const messages = {
      NotAllowedError: '카메라 권한이 차단되어 있어요. 브라우저의 이 사이트 권한과 휴대폰 설정의 브라우저 카메라 권한을 허용한 뒤 다시 눌러 주세요. 내부 브라우저라면 Chrome 또는 Safari로 열어 주세요.',
      NotFoundError: '사용할 수 있는 카메라를 찾지 못했어요. 사진으로 스캔을 이용해 주세요.',
      NotReadableError: '다른 앱에서 카메라를 사용 중이거나 카메라를 열 수 없어요. 카메라를 사용하는 앱을 닫고 다시 시도해 주세요.'
    };
    cameraMessage(messages[e.name] || '카메라 영상을 시작하지 못했어요. Chrome 또는 Safari에서 다시 열거나 사진으로 스캔을 이용해 주세요.');
    return;
  }
  const cv = document.createElement('canvas');
  const tick = async () => {
    if (session !== camSession || !stream) return;
    if (v.readyState >= 2 && v.videoWidth && v.videoHeight) {
      try {
        const s = Math.min(v.videoWidth, v.videoHeight), k = Math.min(1, 900 / s);
        cv.width = cv.height = Math.round(s * k);
        cv.getContext('2d', { willReadFrequently: true }).drawImage(v, (v.videoWidth - s) / 2, (v.videoHeight - s) / 2, s, s, 0, 0, cv.width, cv.height);
        const t = await decodeCanvas(cv);
        if (session !== camSession) return;
        if (t) { stopCam(); cameraMessage('QR을 읽었어요. 아래에서 결과를 확인해 주세요.'); showQR(t); return; }
      } catch (e) {
        if (session !== camSession) return;
        stopCam();
        cameraMessage('QR 읽기 도구를 불러오거나 실행하지 못했어요. 인터넷 연결을 확인하고 다시 시도하거나 QR 주소를 직접 입력해 주세요.');
        return;
      }
    }
    if (session === camSession) scanTimer = setTimeout(tick, 180);
  };
  tick();
}
function stopCam() {
  ++camSession;
  camStarting = false;
  clearTimeout(scanTimer);
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null;
  const v = $('#scanVideo'); v.pause(); v.srcObject = null;
  $('#scanBox').classList.remove('on'); $('#btnCam span').textContent = '카메라로 스캔';
  cameraMessage('카메라로 스캔하거나 사진으로 스캔을 이용해 주세요.');
}
$('#btnCam').onclick = startCam;
document.addEventListener('visibilitychange', () => { if (document.hidden) stopCam(); });
window.addEventListener('pagehide', stopCam);
$('#qrFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  toast('QR 찾는 중…');
  const url = URL.createObjectURL(f), im = new Image();
  im.onload = async () => {
    URL.revokeObjectURL(url);
    const cv = document.createElement('canvas'), W = im.naturalWidth, H = im.naturalHeight;
    const tries = [[0, 0, W, H, 1600], [0, 0, W, H, 1000], [0, 0, W, H, 700], [W * .15, H * .15, W * .7, H * .7, 1200], [0, 0, W, H * .6, 1200], [0, H * .4, W, H * .6, 1200]];
    for (const [x, y, w, h, m] of tries) {
      const k = Math.min(1, m / Math.max(w, h)); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
      cv.getContext('2d', { willReadFrequently: true }).drawImage(im, x, y, w, h, 0, 0, cv.width, cv.height);
      try { const t = await decodeCanvas(cv); if (t) { showQR(t); toast('QR을 읽었어요'); return; } } catch (err) { toast('QR 읽기 도구를 불러오지 못했어요. 인터넷 연결을 확인해 주세요'); return; }
    }
    toast('QR을 찾지 못했어요. QR만 크게 나오게 다시 찍어 주세요');
  };
  im.onerror = () => toast('사진을 열 수 없어요');
  im.src = url;
};

/* ---------- 분석 ---------- */
let ANA = store.get('ana', null);
function renderAnaPicks() {
  const items = MINE.map(m => ({ n: m.name, a: m.nums })).concat(REC.lines.map(l => ({ n: '추천 ' + l.k, a: l.nums })));
  $('#anaPicks').innerHTML = items.map((x, i) => '<button class="chip" data-pi="' + i + '">' + esc(x.n) + '</button>').join('');
  $('#anaPicks').onclick = e => { const b = e.target.closest('button'); if (!b) return; ANA = items[+b.dataset.pi].a.slice(); renderAna(); };
}
$('#btnAnaPick').onclick = () => openPicker({ title: '분석할 번호 고르기', init: ANA || [], done: nums => { ANA = nums; renderAna(); } });
$('#btnAnaRand').onclick = () => { ANA = wpick(() => 1); renderAna(); };
const distScore = (dist, v) => Math.round(100 * dist[v] / Math.max(...dist));
function analyze(nums) {
  const f = feat(nums), N = S.N;
  const sumBin = sums => { const w = 10; return Math.floor(sums / w); };
  const sb = Array(30).fill(0); S.sums.forEach(s => sb[sumBin(s)]++);
  const comp = [
    { k: '홀짝', v: f.odd + ':' + (6 - f.odd), s: distScore(S.odd, f.odd), d: '과거 당첨의 ' + Math.round(100 * S.odd[f.odd] / N) + '%가 같은 홀짝 비율' },
    { k: '저고', v: f.low + ':' + (6 - f.low), s: distScore(S.low, f.low), d: '1~22 낮은 번호 ' + f.low + '개 · 과거 ' + Math.round(100 * S.low[f.low] / N) + '%와 같음' },
    { k: '합계', v: String(f.sum), s: distScore(sb, sumBin(f.sum)), d: '당첨 합계 중간 80% 구간은 ' + S.pct(.1) + '~' + S.pct(.9) },
    { k: '번호대', v: '최대 ' + f.maxDec + '개', s: distScore(S.maxDec, f.maxDec), d: '한 번호대에 ' + f.maxDec + '개 몰린 당첨은 ' + Math.round(100 * S.maxDec[f.maxDec] / N) + '%' },
    { k: '연속번호', v: f.cons + '쌍', s: distScore(S.cons, Math.min(f.cons, 5)), d: '연속 ' + f.cons + '쌍인 당첨은 ' + Math.round(100 * S.cons[Math.min(f.cons, 5)] / N) + '%' }
  ];
  const avgF = nums.reduce((s, n) => s + S.freq[n], 0) / 6;
  const fz = (avgF - S.fMean) / (S.fMax - S.fMin) * 2;
  comp.push({ k: '출현빈도', v: (avgF / S.fMean * 100).toFixed(0) + '%', s: Math.round(Math.max(0, 100 - Math.abs(fz) * 120)), d: '고른 번호의 평균 출현 ' + avgF.toFixed(0) + '회 (전체 평균 ' + S.fMean.toFixed(0) + '회)' });
  let best = 0, c3 = 0, c4 = 0, c5 = 0, bestNo = 0; const ex = S.combos.has(f.a.join(','));
  DRAWS.forEach(d => { const m = d.nums.filter(n => nums.includes(n)).length; if (m > best) { best = m; bestNo = d.no; } if (m === 3) c3++; if (m === 4) c4++; if (m >= 5) c5++; });
  const w = [1, 1, 1.4, 1, 0.8, 0.8];
  const score = Math.round(comp.reduce((s, c, i) => s + c.s * w[i], 0) / w.reduce((a, b) => a + b, 0) - (ex ? 15 : 0));
  return { f, comp, score: Math.max(0, Math.min(100, score)), sb, best, bestNo, c3, c4, c5, ex, avgF };
}
function oneLiner(r) {
  const good = r.comp.filter(c => c.s >= 70).map(c => c.k), bad = r.comp.filter(c => c.s < 40).sort((a, b) => a.s - b.s);
  let head = r.score >= 80 ? '과거 당첨번호와 아주 닮은 ‘무난한’ 조합이에요.' : r.score >= 60 ? '대체로 과거 당첨번호와 비슷한 모양이에요.' : r.score >= 40 ? '조금 개성 있는 조합이에요.' : '과거 당첨번호에서는 드문 모양이에요.';
  let tail = '';
  if (bad.length) {
    const b = bad[0];
    tail = b.k === '합계' ? (r.f.sum < S.pct(.1) ? ' 다만 번호 합이 작은 편(작은 번호 위주)이에요.' : ' 다만 번호 합이 큰 편(큰 번호 위주)이에요.')
      : b.k === '번호대' ? ' 다만 한 번호대에 번호가 몰려 있어요.'
      : b.k === '연속번호' ? ' 다만 연속번호가 많은 편이에요.'
      : b.k === '홀짝' ? ' 다만 홀수·짝수가 한쪽으로 치우쳤어요.'
      : b.k === '저고' ? ' 다만 낮은/높은 번호가 한쪽으로 치우쳤어요.'
      : ' 다만 출현 빈도가 한쪽으로 치우친 번호들이에요.';
  } else if (good.length >= 5) tail = ' 홀짝·합계·번호대가 모두 평균적이에요.';
  if (r.ex) tail += ' 이 조합은 예전에 1등으로 나온 적이 있어요!';
  return head + tail;
}
function renderAna() {
  $('#anaSlots').innerHTML = Array.from({ length: 6 }, (_, i) => ANA && ANA[i] ? '<button class="ball ' + bc(ANA[i]) + '" data-slot>' + ANA[i] + '</button>' : '<button class="ball empty" data-slot>?</button>').join('');
  $('#anaSlots').onclick = () => $('#btnAnaPick').click();
  if (!ANA || ANA.length !== 6) { $('#anaOut').innerHTML = '<div class="card empty-st" style="margin-top:14px"><b>번호 6개를 넣어 주세요</b>위의 나의번호·추천 칩을 누르거나 ‘번호 고르기’로 직접 골라요.</div>'; return; }
  store.set('ana', ANA);
  const r = analyze(ANA), C = 2 * Math.PI * 50, off = C * (1 - r.score / 100);
  const nf = ANA.map(n => {
    const pc = 100 * S.freq[n] / S.fMax, col = 'var(--' + bc(n) + ')';
    return '<div class="nf">' + ball(n, 's') + '<div class="tr"><i style="width:' + pc.toFixed(1) + '%;background:' + col + '"></i><em style="left:' + (100 * S.fMean / S.fMax).toFixed(1) + '%"></em></div><div class="v">' + S.freq[n] + '회</div>' +
      '<small>최근 50회 ' + S.rec[n] + '번 · ' + (S.gap[n] === 0 ? '지난 회차에 나옴' : S.gap[n] + '회 연속 안 나옴') + ' · 45개 중 ' + rankIn(S.freq, n) + '위</small></div>';
  }).join('');
  const decMax = Math.max(2, ...r.f.dec);
  const decs = ['1~10', '11~20', '21~30', '31~40', '41~45'].map((lb, i) =>
    '<div class="col"><div class="plot"><div class="bar" style="height:' + (r.f.dec[i] / decMax * 100).toFixed(0) + '%;background:var(--' + ['y', 'b', 'r', 'g', 'gr'][i] + ')"><b>' + r.f.dec[i] + '</b></div><div class="avg" style="bottom:' + (S.decAvg[i] / decMax * 100).toFixed(0) + '%"></div></div>' + lb + '</div>').join('');
  $('#anaOut').innerHTML =
    '<div class="score" style="margin-top:16px"><div class="gauge"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="none" stroke="#ffffff33" stroke-width="12"/><circle cx="60" cy="60" r="50" fill="none" stroke="var(--acc)" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg><div class="n"><div><b>' + r.score + '</b><small>패턴 적합도</small></div></div></div>' +
    '<div class="one">' + esc(oneLiner(r)) + '<small>점수가 높아도 당첨 확률이 높아지는 건 아니에요.</small></div></div>' +
    '<h2>항목별 점수</h2><div class="card bars">' + r.comp.map(c => '<div class="br"><span>' + c.k + ' <b>' + esc(c.v) + '</b></span><div class="tr"><i style="width:' + c.s + '%"></i></div><span class="v">' + c.s + '점</span><span class="d">' + esc(c.d) + '</span></div>').join('') + '</div>' +
    '<h2>번호별 출현 횟수 <span style="font-weight:500;font-size:13px;color:var(--mut)">(1~' + S.last + '회)</span></h2><div class="card">' + nf + '<p class="legend">세로 점선 = 번호당 평균 ' + S.fMean.toFixed(0) + '회</p></div>' +
    '<h2>합계 ' + r.f.sum + '의 위치</h2><div class="card"><div class="fig" id="sumFig"><svg></svg></div><p class="legend">막대 = 과거 당첨번호 합계 분포(10 단위), 노란 선 = 내 번호 합계</p></div>' +
    '<h2>번호대 분포</h2><div class="card"><div class="dec">' + decs + '</div><p class="legend">막대 = 내 번호 개수, 점선 = 과거 당첨 평균 개수</p></div>' +
    '<h2>과거 당첨 조합과 겹침</h2><div class="card bars">' +
      '<div class="br"><span>최대 일치</span><div></div><span class="v">' + r.best + '개</span><span class="d">' + (r.best ? r.bestNo + '회 당첨번호와 ' + r.best + '개 같음' + (r.ex ? ' — 1등 조합과 똑같아요' : '') : '') + '</span></div>' +
      '<div class="br"><span>3개 일치</span><div></div><span class="v">' + r.c3 + '회</span></div>' +
      '<div class="br"><span>4개 일치</span><div></div><span class="v">' + r.c4 + '회</span></div>' +
      '<div class="br"><span>5개 이상</span><div></div><span class="v">' + r.c5 + '회</span><span class="d">과거 ' + S.N.toLocaleString() + '회에 이 번호를 매번 샀다면 5등 이상 ' + (r.c3 + r.c4 + r.c5) + '번 (무작위 기대값 약 ' + Math.round(S.N * 0.0186) + '번)</span></div></div>';
  drawSum(r);
}
function rankIn(arr, n) { return 1 + arr.slice(1).filter(v => v > arr[n]).length; }
let sumRO = null;
function drawSum(r) {
  const fig = $('#sumFig'); if (!fig) return;
  const svg = fig.querySelector('svg');
  const draw = () => {
    const W = fig.clientWidth, H = fig.clientHeight; if (!W) return;
    const lo = 4, hi = 26, bins = r.sb.slice(lo, hi), mx = Math.max(...bins), pad = 18, bw = (W - 8) / bins.length;
    let h = '';
    bins.forEach((c, i) => { const bh = (H - pad - 8) * c / mx; h += '<rect x="' + (4 + i * bw + 1).toFixed(1) + '" y="' + (H - pad - bh).toFixed(1) + '" width="' + Math.max(1, bw - 2).toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="3" fill="var(--mut)" fill-opacity=".32"/>'; });
    const x = 4 + (Math.min(Math.max(r.f.sum, lo * 10), hi * 10) - lo * 10) / 10 * bw;
    h += '<line x1="' + x.toFixed(1) + '" x2="' + x.toFixed(1) + '" y1="4" y2="' + (H - pad) + '" stroke="var(--acc)" stroke-width="4" stroke-linecap="round"/>';
    const step = W < 420 ? 4 : 2;
    for (let i = 0; i <= bins.length; i += step) h += '<text x="' + (4 + i * bw).toFixed(1) + '" y="' + (H - 3) + '" font-size="11" text-anchor="' + (i === 0 ? 'start' : i >= bins.length ? 'end' : 'middle') + '" fill="var(--mut)">' + ((lo + i) * 10) + '</text>';
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.innerHTML = h;
  };
  if (sumRO) sumRO.disconnect(); sumRO = new ResizeObserver(draw); sumRO.observe(fig); draw();
}

/* ---------- 공통 ---------- */
let toastT = 0;
function toast(msg, act, fn) {
  const t = $('#toast'); t.innerHTML = '<span>' + esc(msg) + '</span>' + (act ? '<button>' + esc(act) + '</button>' : '');
  if (act) t.querySelector('button').onclick = () => { fn(); t.classList.remove('on'); };
  t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), act ? 5000 : 2200);
}
function copy(text, msg) {
  const ok = () => toast(msg || '복사했어요');
  const fb = () => { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); ok(); } catch (e) { toast('복사하지 못했어요'); } ta.remove(); };
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fb); else fb(); } catch (e) { fb(); }
}
const VIEWS = ['rec', 'mine', 'check', 'ana'];
function go(v) { if (location.hash !== '#' + v) location.hash = v; else route(); }
function route() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'rec';
  VIEWS.forEach(x => $('#v-' + x).classList.toggle('on', x === v));
  document.querySelectorAll('nav.tabs a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
  if (v !== 'check') stopCam();
  if (v === 'ana') renderAna();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
function renderAll() { renderTop(); renderRec(false); renderMine(); renderCheck(); renderAnaPicks(); renderAna(); }
renderAll(); route();

/* 홈 화면 앱 설치 */
let installPrompt = null;
const standalone = window.matchMedia('(display-mode: standalone)');
function updateInstallUI() {
  $('#installCard').hidden = standalone.matches || navigator.standalone === true;
  $('#btnInstall').textContent = installPrompt ? '앱 설치' : '설치 방법 보기';
}
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); installPrompt = e; updateInstallUI();
});
window.addEventListener('appinstalled', () => { installPrompt = null; $('#installCard').hidden = true; });
standalone.addEventListener('change', updateInstallUI);
$('#btnInstall').onclick = async () => {
  if (installPrompt) {
    const pending = installPrompt; installPrompt = null;
    try { await pending.prompt(); await pending.userChoice; }
    catch (e) { $('#installHelp').hidden = false; }
    updateInstallUI();
  } else { $('#installHelp').hidden = !$('#installHelp').hidden; }
};
updateInstallUI();

/* 오프라인(PWA) */
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) { /* 지원 안 됨 */ }
}
window.JK = { parseQR, analyze, feat, S: () => S, DRAWS: () => DRAWS, showQR };
})();
