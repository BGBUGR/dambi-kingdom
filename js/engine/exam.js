// 장 시험: 한 장 전체를 빈 종이에 이어서 쓰고 한 번에 채점한다. 답안은 장별로 따로 보관한다.
import { EXP, DAY, MIN, LONG_TERM_GAP, LINK_LADDER } from '../config.js';
import { CHAPTERS } from '../../data/revelation.krv.js';
import { vid, strip, chapterLen } from './text.js';
import { grade } from './grade.js';
import { V, award, day, dayKey, dayStart, isDue, rollDay } from './state.js';
import { linkId, checkGrowth, weaken, heal, schedule, reschedule } from './session.js';

export const bossId = ch => linkId(ch, 1, chapterLen(ch));
export const paper = (s, ch) => (s.papers[ch] ||= { text: '', res: null });
/** 새 답안지. 채점 결과는 '지난 결과'로 남겨 언제든 다시 볼 수 있다 */
export const newPaper = (s, ch) => { const old = s.papers[ch]?.res; if (old) s.examPast[ch] = old; return (s.papers[ch] = { text: '', res: null }); };
/** 절 번호를 함께 적어도 되도록 숫자는 무시한다 */
export const clean = t => (t || '').replace(/[0-9]/g, '');
/** 원문 대비 쓴 분량 (0~1 이상) */
export const amountOf = (ch, a, b, text) => strip(clean(text)).length / strip(CHAPTERS[ch - 1].slice(a - 1, b).join('')).length;
export const amount = (ch, text) => amountOf(ch, 1, chapterLen(ch), text);

export const gradeChapter = (ch, text) => gradeRange(ch, 1, chapterLen(ch), text);
export function gradeRange(ch, a, b, text) {
  const vs = CHAPTERS[ch - 1].slice(a - 1, b), starts = []; vs.reduce((n, t) => (starts.push(n), n + t.split(' ').length), 0);
  const g = grade(vs.join(' '), clean(text), starts); let at = 0;
  const verses = vs.map((t, i) => {
    const n = t.split(' ').length, from = at, last = i === vs.length - 1; at += n;
    const words = g.words.slice(from, from + n);
    const extras = g.extras.filter(x => x.at >= from && (x.at < from + n || (last && x.at === from + n))).map(x => ({ ...x, at: x.at - from }));
    const ok = !extras.length && words.every(w => w.st === 'ok');
    return { v: a + i, ok, blank: words.every(w => w.st === 'miss'), words, extras };
  });
  return { pass: g.ok, pct: Math.floor(g.accuracy * 100), verses };
}

/** 절별 채점 결과를 암기 기록에 반영한다 (장 시험·범위 쓰기 공용) */
export function applyVerses(s, ch, g, now, reward = false) {
  const d = day(s, now);
  for (const x of g.verses) {
    const id = vid(ch, x.v), known = s.verses[id]?.learned;
    if (x.blank && !known) continue;
    const v = V(s, id); v.tries++; v.last = now;
    if (x.ok) {
      if (v.lastRecite && now - v.lastRecite >= LONG_TERM_GAP) v.long = true;
      v.ok++; v.noHint++; v.lastOk = true; v.lastRecite = now; d.ok++; heal(v); if (g.pass) v.linked = true;
      if (!known) { v.learned = true; v.rung = 2; schedule(v, now); d.neu++; rollDay(s, now).neu++; }
      else if (isDue(v, now)) { reschedule(v, 'ok', now); d.rok++; if (reward && s.ledger[`recite:${id}`]) award(s, `review:${id}@${dayKey(now)}`, EXP.review, now, []); } // 한꺼번에 써도 그 절의 복습으로 인정
      if (reward) award(s, `recite:${id}`, EXP.recite, now, []);
    } else {
      v.ng++; v.lastOk = false; v.lastRecite = now; v.long = false; d.ng++;
      if (!x.blank) weaken(v, x.words.flatMap((w, i) => w.st === 'ok' ? [] : [i]));
      if (known) { v.rung = Math.max(0, v.rung - 1); v.due = Math.min(v.due ?? Infinity, now + 10 * MIN); }
    }
  }
}
/** 맞은 절은 본문을 저장하지 않아 저장 용량을 아낀다 */
export const slim = (g, now) => ({ at: now, pass: g.pass, pct: g.pass ? 100 : Math.min(99, g.pct), ok: g.verses.filter(x => x.ok).length, n: g.verses.length, verses: g.verses.map(x => x.ok || x.blank ? { v: x.v, ok: x.ok, blank: x.blank && !x.ok } : x) });

export function submitExam(s, ch, now = Date.now()) {
  const ev = [], p = paper(s, ch);
  if (p.res || !strip(clean(p.text))) return ev; // 이미 채점한 답안은 다시 채점·지급하지 않는다
  const g = gradeChapter(ch, p.text), d = day(s, now), okN = g.verses.filter(x => x.ok).length;
  d.acts++;
  applyVerses(s, ch, g, now);
  const id = bossId(ch), L = (s.links[id] ||= { ok: 0, ng: 0, hint: 0, rung: 0, due: null, last: null });
  const due = n => { const t = new Date(dayStart(now)); t.setDate(t.getDate() + n); t.setHours(3); L.due = t.getTime(); };
  L.last = now; s.linkQueue = s.linkQueue.filter(x => x !== id);
  if (g.pass) {
    L.ok++; L.rung = Math.min(L.rung + 1, LINK_LADDER.length - 1); due(LINK_LADDER[L.rung] / DAY);
    if (s.exams[ch]) award(s, `reexam:${ch}@${dayKey(now)}`, 20, now, ev);
    s.exams[ch] ||= now; award(s, `boss:${ch}`, EXP.boss, now, ev); ev.push({ type: 'boss', ch });
  } else { L.ng++; L.rung = 0; due(1); ev.push({ type: 'wrong' }); }
  (s.examLog[ch] ||= []).push({ at: now, ok: okN, pct: g.pass ? 100 : Math.min(99, g.pct), pass: g.pass });
  if (s.examLog[ch].length > 20) s.examLog[ch].shift();
  p.res = slim(g, now);
  checkGrowth(s, now, ev);
  return ev;
}
/** 결과 요약: 빠진·잘못 쓴·순서 바뀐·더 쓴 단어 수 */
export function tally(res) {
  const t = { miss: 0, sub: 0, move: 0, add: 0 };
  for (const v of res.verses) if (v.words) { for (const w of v.words) if (w.st !== 'ok') t[w.st]++; t.add += v.extras.filter(x => !x.moved).length; }
  return t;
}
