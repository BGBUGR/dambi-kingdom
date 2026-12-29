import { OPEN_CHAPTERS, STAGES, levelNeed, DAY } from '../config.js';
import { TOTAL, chapterLen, vid } from './text.js';

export const SCHEMA = 1;
export const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const dayStart = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };

export function newState(now = Date.now()) {
  return {
    schema: SCHEMA, rev: 0, created: now, lastSeen: now, name: '',
    settings: { minutes: 0, ttsRate: 0.9, goal: { type: 'free', end: null }, dailyNew: 2, cloud: false },
    verses: {}, links: {}, linkQueue: [], cur: null, stash: null, serial: 1,
    exp: 0, level: 1, stage: 0, ledger: {}, days: {}, today: null, quick: null, recent: [], exams: {}, papers: {}, examLog: {}, examPast: {}, examView: 0, tab: 'learn',
    gifts: null, title: null, deco: null, // 받은 선물, 고른 칭호, 풍경에 놓은 아이템(null이면 자동)
    cleared: {}, study: null, drafts: {}, view: 'pick', back: null, // 범위 학습: 고른 범위, 쓰던 답안, 학습 칸 화면(pick·study·auto), 한 절 연습 뒤 돌아갈 곳
  };
}
export const newVerse = () => ({
  read: 0, tries: 0, ok: 0, ng: 0, hints: 0, weak: {}, // weak: {어절번호: 점수}
  learned: false, noHint: 0, long: false, linked: false, rung: 0, ease: 1, due: null, last: null, lastOk: null, part: false,
});
export const V = (s, id) => (s.verses[id] ||= newVerse());

export const openVerses = () => OPEN_CHAPTERS.flatMap(c => Array.from({ length: chapterLen(c) }, (_, i) => vid(c, i + 1)));

/** 숙련도: 0 미학습 1 학습 중 2 부분 암기 3 무힌트 성공 4 장기 기억 확인 */
export function mastery(v) {
  if (!v) return 0;
  if (v.long) return 4;
  if (v.noHint > 0) return 3;
  if (v.learned || v.part) return 2;
  return v.read || v.tries ? 1 : 0;
}
export const isDue = (v, now) => !!v && v.learned && v.due != null && v.due <= now;

export function day(s, now) {
  return (s.days[dayKey(now)] ||= { sec: 0, ok: 0, ng: 0, rok: 0, rng: 0, neu: 0, exp: 0, acts: 0 });
}
/** 연속 학습 일수: 오늘 아직 학습 전이면 어제까지의 기록을 보여 준다. */
export function streak(s, now) {
  let t = dayStart(now), n = 0;
  const has = x => s.days[dayKey(x)]?.acts > 0;
  if (!has(t)) t = addDays(t, -1);
  while (has(t)) { n++; t = addDays(t, -1); }
  return n;
}
export const totalDays = s => Object.values(s.days).filter(d => d.acts > 0).length;

export function counts(s) {
  const vs = Object.values(s.verses);
  return { memo: vs.filter(v => v.noHint > 0).length, long: vs.filter(v => v.long).length, exam: Object.keys(s.exams).length, learned: vs.filter(v => v.learned).length };
}
export function stageOf(s) {
  const n = counts(s).exam; let r = 0;
  STAGES.forEach((g, i) => { if (n >= g.exam) r = i; });
  return Math.max(r, s.stage); // 한 번 오른 단계는 내려가지 않는다
}

/** 목표 기간에 따라 하루 새 말씀 수를 계산. 밀려도 남은 분량을 남은 날로 다시 나눈다. */
export function dailyQuota(s, now) {
  const g = s.settings.goal;
  if (g.type === 'free' || !g.end) return s.settings.dailyNew;
  const left = TOTAL - counts(s).learned;
  const days = Math.max(1, Math.round((dayStart(g.end) - dayStart(now)) / DAY) + 1);
  return Math.max(1, Math.ceil(left / days));
}
export function rollDay(s, now) {
  const k = dayKey(now);
  if (s.today?.date !== k) {
    s.today = { date: k, quota: dailyQuota(s, now), neu: 0, extra: 0, done: false };
    s.quick = null;
    // 날짜가 붙은 중복 방지 기록은 7일이 지나면 정리(영구 기록은 유지)
    const old = dayKey(now - 7 * DAY);
    for (const key of Object.keys(s.ledger)) { const m = key.match(/@(\d{4}-\d\d-\d\d)$/); if (m && m[1] < old) delete s.ledger[key]; }
  }
  return s.today;
}

/** 경험치 지급. key가 장부에 있으면 절대 다시 지급하지 않는다. */
export function award(s, key, amount, now, ev) {
  if (s.ledger[key]) return 0;
  s.ledger[key] = 1;
  s.exp += amount; day(s, now).exp += amount;
  ev.push({ type: 'exp', amount });
  while (s.exp >= expFor(s.level + 1)) { s.level++; ev.push({ type: 'level', level: s.level }); }
  return amount;
}
export function expFor(level) { let t = 0; for (let i = 1; i < level; i++) t += levelNeed(i); return t; }
