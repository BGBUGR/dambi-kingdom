// 학습 진행 엔진. 화면과 무관한 순수 로직이며 현재 문제 전체가 state.cur에 들어 있어
// 어느 순간에 저장·종료되어도 그대로 복원된다.
import { LADDER, LINK_LADDER, EXP, DAY, HOUR, MIN, LONG_TERM_GAP, OPEN_CHAPTERS } from '../config.js';
import { textOf, wordsOf, segments, chunks, vid, parse, chapterLen, strip, label } from './text.js';
import { grade, wrongIdx, prefixWords } from './grade.js';
import { V, award, day, dayKey, dayStart, isDue, mastery, openVerses, rollDay, stageOf } from './state.js';

// 시드 난수: 복원해도 같은 문제가 나오도록 한다
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const shuffle = (arr, r) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* ───────── 누적 연결 계획 ───────── */
/** 5절마다 한 번: 5→1~5, 10→6~10 …, 장 끝의 남은 절도 한 묶음. 장 전체[1,N]는 시험 칸에서 본다 */
export function linksAfter(n, N) {
  const out = [], rem = N % 5;
  if (n % 5 === 0) out.push([n - 4, n]);
  else if (n === N) out.push([Math.min(n - 1, n - rem + 1), n]);
  if (n === N) out.push([1, N]);
  return out;
}
export const linkId = (c, a, b) => `${c}:${a}-${b}`;
export const parseLink = id => { const m = id.match(/^(\d+):(\d+)-(\d+)$/).slice(1).map(Number); return { c: m[0], a: m[1], b: m[2] }; };
export const isBoss = id => { const { c, a, b } = parseLink(id); return a === 1 && b === chapterLen(c); };
/** 자동으로 나오는 5절 묶음인지 (직접 고른 구간이나 예전 버전의 짧은 구간은 자동 복습에 넣지 않는다) */
export const isPlanned = id => { const { c, a, b } = parseLink(id); return linksAfter(b, chapterLen(c)).some(x => x[0] === a && x[1] === b); };
export const linkLabel = id => { const { c, a, b } = parseLink(id); return `계시록 ${c}장 ${a}~${b}절`; };

/* ───────── 문제 만들기 ───────── */
export function blankIdx(id, v, ratio, r, only) {
  const w = wordsOf(id);
  if (only?.length) return [...only].sort((a, b) => a - b).slice(0, 12);
  const n = Math.max(1, Math.round(w.length * ratio));
  // 취약 단어를 먼저, 그 다음 무작위
  const order = shuffle(w.map((_, i) => i), r).sort((a, b) => (v.weak[b] || 0) - (v.weak[a] || 0));
  return order.slice(0, n).sort((a, b) => a - b);
}
function setStep(s, step, only) {
  const c = s.cur, v = V(s, c.v), r = rng(s.serial++);
  Object.assign(c, { step, phase: 'q', draft: '', reveal: 0, showCho: false, hinted: false, result: null, errs: 0, q: null });
  if (step === 'read') c.q = { lit: 0, round: 1 };
  if (step === 'part') c.q = { seg: 0, picked: 0, tiles: shuffle(segments(c.v)[0].map((_, i) => i), r), used: [] };
  if (step === 'blank1') { const b = blankIdx(c.v, v, .28, r); c.q = { blanks: b, filled: 0, tiles: shuffle(b, r), used: [] }; }
  if (step === 'blank2' || step === 'drill') { const b = blankIdx(c.v, v, .5, r, only); c.q = { blanks: b, inputs: b.map(() => ''), ok: b.map(() => false), show: false }; }
}

const skill = s => s.recent.length < 5 ? .5 : s.recent.reduce((a, b) => a + b, 0) / s.recent.length;
/** 한 절은 하루에 최대 3단계만 하고 넘어간다. 무힌트 확인은 연결 암송과 복습이 나눠 맡는다.
 *  잘 외우는 사람은 초성 대신 바로 무힌트에 도전한다. */
export const MAX_STEPS = 3;
export function plan(s, id) {
  const n = wordsOf(id).length;
  if (skill(s) >= .7) return ['read', 'blank2', 'recite'];
  return ['read', n > 16 ? 'part' : 'blank1', 'cho'];
}
const isLast = c => c.plan.indexOf(c.step) >= Math.min(MAX_STEPS, c.plan.length) - 1; // 예전 저장(6단계)도 3단계에서 끝난다

export function startLearn(s, id, now, manual = false) {
  s.cur = { tid: s.serial++, kind: 'learn', v: id, manual, plan: plan(s, id), fails: 0, at: now };
  setStep(s, 'read');
}
export function startReview(s, id, now, manual = false) {
  const v = V(s, id);
  s.cur = { tid: s.serial++, kind: 'review', v: id, manual, early: !isDue(v, now), graded: null, cue: v.tries % 2 && parse(id)[1] > 1 ? 'prev' : 'ref', at: now };
  setStep(s, 'recite');
}
export function startLink(s, id, now, manual = false) {
  s.cur = { tid: s.serial++, kind: 'link', link: id, manual, i: 0, res: [], phase: 'q', draft: '', reveal: 0, showCho: false, hinted: false, result: null, at: now };
}
/** 사용자가 직접 고른 학습. 하던 학습은 보관했다가 끝나면 되돌린다. */
export function startManual(s, kind, id, now) {
  if (s.cur && !s.cur.manual && s.cur.phase !== 'done') s.stash = s.cur;
  if (kind === 'link') startLink(s, id, now, true);
  else if (V(s, id).learned) startReview(s, id, now, true);
  else startLearn(s, id, now, true);
}

/* ───────── 오늘 할 일 고르기 ───────── */
/** 학습 범위 + 시험으로 이미 외운 것이 확인된 말씀 */
export const known = s => [...new Set([...openVerses(), ...Object.keys(s.verses).filter(id => s.verses[id].learned)])];
export function dueReviews(s, now) {
  const score = v => (now - v.due) / DAY + v.ng / Math.max(1, v.tries) * 3 + Math.min(2, v.hints * .2) + (v.lastOk === false ? 4 : 0) + (v.noHint ? 0 : 1);
  return known(s).filter(id => isDue(s.verses[id], now)).sort((a, b) => score(s.verses[b]) - score(s.verses[a]));
}
export const dueLinks = (s, now) => Object.keys(s.links).filter(id => s.links[id].due != null && s.links[id].due <= now && !isBoss(id) && isPlanned(id) && !s.linkQueue.includes(id));
export const nextNew = s => openVerses().find(id => !s.verses[id]?.learned) || null;

export function todo(s, now) {
  const t = rollDay(s, now), nn = nextNew(s), queue = s.linkQueue.filter(x => !isBoss(x) && isPlanned(x));
  const exams = [...new Set([...s.linkQueue, ...Object.keys(s.links).filter(x => s.links[x].due != null && s.links[x].due <= now)].filter(isBoss).map(x => parseLink(x).c))]; // 볼 때가 된 장 시험
  const left = nn ? Math.max(0, t.quota + t.extra - t.neu) : 0;
  return { reviews: dueReviews(s, now), links: dueLinks(s, now), queue, exams, newLeft: left, next: nn, quota: t.quota, neu: t.neu,
    empty: !dueReviews(s, now).length && !dueLinks(s, now).length && !queue.length && !left };
}
/** 다음 학습을 자동으로 시작. 할 일이 없으면 false */
export function startNext(s, now) {
  if (s.stash) { s.cur = s.stash; s.stash = null; return true; }
  const t = todo(s, now);
  s.mix = s.mix || 0;
  // 방금 외운 말씀의 연결 암송 → 복습(3개마다 새 말씀 1절) → 새 말씀 → 이전 연결 구간. 장 전체는 시험 칸에서 본다
  if (t.queue.length) { startLink(s, t.queue[0], now); return true; }
  if (t.reviews.length && (s.mix < 3 || !t.newLeft)) { s.mix++; startReview(s, t.reviews[0], now); return true; }
  if (t.newLeft) { s.mix = 0; startLearn(s, t.next, now); return true; }
  if (t.links.length) { startLink(s, t.links[0], now); return true; }
  s.cur = null; return false;
}

/* ───────── 결과 반영 ───────── */
const did = (s, now) => { day(s, now).acts++; };
export function weaken(v, idx) { idx.forEach(i => { v.weak[i] = Math.min(9, (v.weak[i] || 0) + 2); }); }
export function heal(v) { for (const i in v.weak) if (--v.weak[i] <= 0) delete v.weak[i]; }
const memo = (s, ok) => { s.recent.push(ok ? 1 : 0); if (s.recent.length > 12) s.recent.shift(); };

export function schedule(v, now) {
  let gap = LADDER[Math.min(v.rung, LADDER.length - 1)];
  if (gap >= DAY) { const n = Math.max(1, Math.round(gap / DAY * v.ease)); const d = new Date(dayStart(now)); d.setDate(d.getDate() + n); d.setHours(3); v.due = d.getTime(); }
  else v.due = now + gap;
}
/** 복습 결과로 간격을 조정한다. outcome: ok | hint | ng */
export function reschedule(v, outcome, now) {
  if (outcome === 'ok') { v.rung = Math.min(LADDER.length - 1, v.rung + 1); v.ease = Math.min(1.6, v.ease + .08); }
  if (outcome === 'hint') { v.rung = Math.max(0, Math.min(v.rung, 2)); v.ease = Math.max(.6, v.ease - .05); }
  if (outcome === 'ng') { v.rung = Math.max(0, Math.min(v.rung - 2, 2)); v.ease = Math.max(.6, v.ease - .15); }
  schedule(v, now);
}

export function checkGrowth(s, now, ev) {
  const g = stageOf(s);
  if (g > s.stage) { s.stage = g; ev.push({ type: 'evolve', stage: g }); }
  const t = rollDay(s, now);
  if (!t.done && day(s, now).acts > 0 && todo(s, now).empty) { t.done = true; award(s, `daily@${t.date}`, EXP.daily, now, ev); ev.push({ type: 'daily' }); }
}

/** 단계 성공 → 피드백 화면으로 */
function pass(s, now, ev) {
  const c = s.cur, v = V(s, c.v), d = day(s, now);
  did(s, now); v.last = now; d.ok++;
  c.phase = 'ok';
  const key = `${c.step}:${c.v}`;
  if (c.kind === 'learn') {
    if (c.step === 'read') { v.read++; award(s, key, EXP.read, now, ev); d.ok--; }
    if (c.step === 'part') award(s, key, EXP.part, now, ev);
    if (c.step === 'blank1' || c.step === 'blank2') { v.part = true; award(s, key, EXP.blank, now, ev); }
    if (c.step === 'cho') award(s, key, c.hinted ? EXP.blank : EXP.cho, now, ev);
    if (c.step !== 'drill' && isLast(c)) finishVerse(s, now, ev, true);
  } else if (c.step === 'recite') {
    if (!c.graded) c.graded = c.hinted ? 'hint' : 'ok';
    finishReview(s, now, ev);
  }
  ev.push({ type: 'correct' });
}
function finishVerse(s, now, ev, ok) {
  const c = s.cur, v = V(s, c.v), d = day(s, now), first = !v.learned, clean = ok && !c.hinted;
  if (ok) { v.tries++; v.ok++; v.lastOk = true; memo(s, clean && !c.fails); }
  if (c.step === 'recite' && ok) {
    v.lastRecite = now;
    if (c.hinted) award(s, `hinted:${c.v}`, EXP.hinted, now, ev);
    else { v.noHint++; heal(v); award(s, `recite:${c.v}`, EXP.recite, now, ev); }
  }
  if (first) {
    v.learned = true; v.rung = 0; v.ease = Math.max(.7, 1 - c.fails * .1); schedule(v, now);
    d.neu++; rollDay(s, now).neu++;
    const [ch, n] = parse(c.v), N = chapterLen(ch);
    // 1절부터 여기까지 모두 외웠을 때만 해당 연결 암송을 예약
    for (const [a, b] of linksAfter(n, N)) {
      let all = true; for (let i = a; i <= b; i++) all &&= !!s.verses[vid(ch, i)]?.learned;
      const id = linkId(ch, a, b); if (all && !s.links[id]?.ok && !s.linkQueue.includes(id)) s.linkQueue.push(id);
    }
    ev.push({ type: 'clear', id: c.v });
  }
}
function finishReview(s, now, ev) {
  const c = s.cur, v = V(s, c.v), d = day(s, now);
  if (c.graded === 'ng') return; // 틀린 뒤 다시 맞힌 것은 복습 실패로 이미 기록됨
  let first = 0; const gap = v.lastRecite ? now - v.lastRecite : 0;
  v.tries++; v.ok++; v.lastOk = true; v.lastRecite = now; d.rok++;
  if (c.graded === 'ok') {
    v.noHint++; memo(s, true); heal(v); first = award(s, `recite:${c.v}`, EXP.recite, now, ev); // 첫 무힌트 성공
    if (gap >= LONG_TERM_GAP && !v.long) { v.long = true; ev.push({ type: 'long', id: c.v }); }
  }
  if (!c.early) { reschedule(v, c.graded, now); if (!first) award(s, `review:${c.tid}`, c.graded === 'ok' ? EXP.review : EXP.review / 2, now, ev); }
  else if (!first) award(s, `practice:${c.v}@${dayKey(now)}`, 3, now, ev);
}
function fail(s, g, now, ev) {
  const c = s.cur, v = V(s, c.v), d = day(s, now);
  did(s, now); v.last = now; v.tries++; v.ng++; v.lastOk = false; d.ng++; c.fails = (c.fails || 0) + 1; c.errs++;
  weaken(v, wrongIdx(g)); c.phase = 'ng'; c.result = g;
  if (c.step === 'recite') memo(s, false);
  if (c.kind === 'review' && c.step === 'recite' && !c.graded) {
    c.graded = 'ng'; d.rng++; v.lastRecite = now; v.long = false; reschedule(v, 'ng', now);
  }
  ev.push({ type: 'wrong' });
}

/* ───────── 입력 처리 ───────── */
/** 화면에서 일어난 일을 반영하고 연출용 이벤트 목록을 돌려준다 */
export function act(s, a, now = Date.now()) {
  const ev = [], c = s.cur;
  if (!c) return ev;
  rollDay(s, now);
  if (c.kind === 'link') { linkAct(s, a, now, ev); checkGrowth(s, now, ev); return ev; }
  const v = V(s, c.v), words = wordsOf(c.v), q = c.q;

  if (a.t === 'draft' && c.phase === 'q') c.draft = a.text;
  else if (a.t === 'cho' && c.phase === 'q' && !c.showCho) { c.showCho = true; c.hinted = true; v.hints++; }
  else if (a.t === 'word' && c.phase === 'q') {
    const k = prefixWords(textOf(c.v), c.draft);
    c.reveal = Math.min(words.length, k + 1); c.hinted = true; v.hints++; weaken(v, [Math.min(k, words.length - 1)]);
  }
  else if (a.t === 'lit' && c.step === 'read' && c.phase === 'q') {
    const n = chunks(c.v).length;
    if (q.lit < n) q.lit++; else if (q.round < 2 && a.again) { q.round++; q.lit = 0; } else pass(s, now, ev);
  }
  else if (a.t === 'tile' && c.phase === 'q' && (c.step === 'part' || c.step === 'blank1')) {
    const target = c.step === 'part' ? segments(c.v)[q.seg] : q.blanks.map(i => words[i]);
    const val = i => c.step === 'part' ? target[i] : words[i];
    const pos = c.step === 'part' ? q.picked : q.filled;
    if (q.used.includes(a.i)) return ev;
    if (val(q.tiles[a.i]) !== target[pos]) {
      c.errs++; did(s, now);
      const wi = c.step === 'part' ? segments(c.v).slice(0, q.seg).flat().length + pos : q.blanks[pos];
      weaken(v, [wi]); ev.push({ type: 'miss', i: a.i });
    } else {
      q.used.push(a.i); if (c.step === 'part') q.picked++; else q.filled++;
      ev.push({ type: 'tick' });
      if (pos + 1 === target.length) {
        if (c.step === 'part' && q.seg + 1 < segments(c.v).length) {
          q.seg++; q.picked = 0; q.used = []; q.tiles = shuffle(segments(c.v)[q.seg].map((_, i) => i), rng(s.serial++));
        } else pass(s, now, ev);
      }
    }
  }
  else if (a.t === 'blank' && c.phase === 'q') q.inputs[a.i] = a.text;
  else if (a.t === 'submit' && c.phase === 'q') {
    if (c.step === 'blank2' || c.step === 'drill') {
      const bad = [];
      q.blanks.forEach((w, i) => { q.ok[i] = grade(words[w], q.inputs[i]).ok; if (!q.ok[i]) bad.push(w); });
      if (!bad.length) pass(s, now, ev);
      else {
        c.errs++; v.ng++; day(s, now).ng++; did(s, now); weaken(v, bad); q.show = true; ev.push({ type: 'wrong' });
        if (c.errs >= 2) { q.gave = bad.map(w => q.blanks.indexOf(w)); q.blanks.forEach((w, i) => { q.inputs[i] = words[w]; }); c.phase = 'ok'; } // 두 번 틀리면 답을 보여 주고 넘어간다
      }
    } else if (strip(c.draft)) {
      const g = grade(textOf(c.v), c.draft);
      if (g.ok) { c.result = g; pass(s, now, ev); } else fail(s, g, now, ev);
    }
  }
  else if (a.t === 'next' && c.phase !== 'q') advance(s, now, ev);
  else if (a.t === 'prev' && canPrev(c)) setStep(s, c.plan[prevStep(c)]);
  else if (a.t === 'skip' && c.kind === 'learn') skip(s, now, ev);
  checkGrowth(s, now, ev);
  return ev;
}
/** 이전으로: 바로 앞 단계(집중 연습 중이면 원래 단계)를 처음부터 다시 한다 */
const prevStep = c => c.step === 'drill' ? c.plan.indexOf(c.back) : c.plan.indexOf(c.step) - 1;
export const canPrev = c => c.kind === 'learn' && prevStep(c) >= 0;
/** 다음으로: 풀지 않은 단계는 경험치 없이 건너뛴다. 마지막 단계를 건너뛴 말씀은 곧 복습에서 다시 만난다 */
function skip(s, now, ev) {
  const c = s.cur;
  if (c.step === 'read' && c.phase === 'q') pass(s, now, ev); // 읽기는 '다음으로'를 누르면 읽은 것으로 기록한다
  if (c.phase === 'ok') return advance(s, now, ev);
  if (c.step !== 'drill' && !isLast(c)) return setStep(s, c.plan[c.plan.indexOf(c.step) + 1]);
  finishVerse(s, now, ev, false); s.cur = null;
}
function advance(s, now, ev) {
  const c = s.cur, learn = c.kind === 'learn';
  const leave = () => { finishVerse(s, now, ev, false); s.cur = null; }; // 못 외웠어도 넘어가고 10분 뒤 복습에서 다시 만난다
  if (c.phase === 'ng') {
    if (c.step === 'cho') { if (c.errs >= 2) leave(); else { c.phase = 'q'; c.result = null; } return; } // 한 번만 고쳐 쓰기
    c.back = 'recite'; setStep(s, 'drill', wrongIdx(c.result)); return;                                   // 틀린 어절만 한 번 연습
  }
  if (learn && c.step === 'drill') return leave();
  if (learn && isLast(c) && c.q?.gave) return leave();
  if (learn && !isLast(c)) { setStep(s, c.plan[c.plan.indexOf(c.step) + 1]); return; }
  s.cur = null;
}

/* ───────── 연결 암송 (장 전체 암송 포함) ───────── */
export const linkVerse = c => { const { c: ch, a } = parseLink(c.link); return vid(ch, a + c.i); };
function linkAct(s, a, now, ev) {
  const c = s.cur, { a: from, b: to } = parseLink(c.link), id = c.phase === 'done' ? null : linkVerse(c);
  if (a.t === 'draft' && c.phase === 'q') c.draft = a.text;
  else if (a.t === 'cho' && c.phase === 'q' && !c.showCho) { c.showCho = true; c.hinted = true; V(s, id).hints++; }
  else if (a.t === 'word' && c.phase === 'q') { c.reveal = Math.min(wordsOf(id).length, prefixWords(textOf(id), c.draft) + 1); c.hinted = true; V(s, id).hints++; }
  else if (a.t === 'submit' && c.phase === 'q' && strip(c.draft)) {
    const v = V(s, id), g = grade(textOf(id), c.draft), d = day(s, now);
    did(s, now); v.tries++; v.last = v.lastRecite = now;
    if (g.ok) { v.ok++; d.ok++; if (!c.hinted) { v.noHint++; heal(v); } ev.push({ type: 'correct' }); }
    else { v.ng++; d.ng++; v.lastOk = false; weaken(v, wrongIdx(g)); if (v.learned) { v.rung = Math.max(0, v.rung - 1); v.due = Math.min(v.due ?? Infinity, now + 10 * MIN); } ev.push({ type: 'wrong' }); }
    c.res.push(g.ok ? (c.hinted ? 'hint' : 'ok') : 'ng'); c.result = g; c.phase = g.ok ? 'ok' : 'ng';
  }
  else if (a.t === 'next' && (c.phase === 'ok' || c.phase === 'ng')) {
    if (c.i < to - from) { c.i++; Object.assign(c, { phase: 'q', draft: '', reveal: 0, showCho: false, hinted: false, result: null }); }
    else finishLink(s, now, ev);
  }
  else if (a.t === 'next' && c.phase === 'done') s.cur = null;
}
function finishLink(s, now, ev) {
  const c = s.cur, { c: ch, a, b } = parseLink(c.link);
  const L = (s.links[c.link] ||= { ok: 0, ng: 0, hint: 0, rung: 0, due: null, last: null });
  const ng = c.res.filter(x => x === 'ng').length, hint = c.res.filter(x => x === 'hint').length;
  const out = ng ? 'ng' : hint ? 'hint' : 'ok';
  L[out]++; L.last = now; s.linkQueue = s.linkQueue.filter(x => x !== c.link);
  const due = n => { const d = new Date(dayStart(now)); d.setDate(d.getDate() + n); d.setHours(3); L.due = d.getTime(); };
  if (out === 'ok') {
    due(LINK_LADDER[L.rung = Math.min(L.rung + 1, LINK_LADDER.length - 1)] / DAY); // 7일 → 14일 → 30일 …
    for (let i = a; i <= b; i++) V(s, vid(ch, i)).linked = true;
    const boss = isBoss(c.link);
    if (boss) { if (!s.exams[ch]) s.exams[ch] = now; award(s, `boss:${ch}`, EXP.boss, now, ev); ev.push({ type: 'boss', ch }); }
    else award(s, `link:${c.link}`, EXP.linkVerse * (b - a + 1), now, ev);
    ev.push({ type: 'linkok' });
  } else { L.rung = 0; due(1); award(s, `linktry:${c.link}@${dayKey(now)}`, c.res.length - ng, now, ev); }
  if (!isPlanned(c.link)) L.due = null;
  c.out = out; c.phase = 'done';
}

export function weakVerses(s) {
  const w = id => Object.values(s.verses[id].weak).reduce((a, b) => a + b, 0) + (s.verses[id].lastOk === false ? 3 : 0);
  return known(s).filter(id => s.verses[id] && w(id) > 2).sort((a, b) => w(b) - w(a));
}
export { mastery, label, OPEN_CHAPTERS, HOUR };
