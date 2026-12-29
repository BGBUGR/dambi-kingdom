// 범위 학습: 공부할 장(여러 장 가능)이나 절 구간을 직접 고르고, 한 장을 한 화면에 펼쳐 외운다.
// 읽기·빈칸·초성은 스스로 떠올리는 연습이라 '암기 완료'로 치지 않고, 쓰기만 채점해 기록한다.
import { EXP, DAY } from '../config.js';
import { vid, chapterLen, strip } from './text.js';
import { V, award, day, rollDay, dayStart } from './state.js';
import { rng, blankIdx, checkGrowth, parseLink } from './session.js';
import { gradeRange, applyVerses, slim, clean, amountOf } from './exam.js';

export const MODES = ['read', 'blank', 'cho', 'write'];
const RATIO = [.3, .5, .75];
export const study = s => (s.study ||= { chs: [1], a: 1, b: chapterLen(1), at: 1, mode: 'read', seed: s.serial++, lv: 0, open: [], done: {} });
const reset = st => { st.at = st.chs[0]; st.open = []; st.done = {}; };

/** 장을 누를 때마다 넣고 뺀다. 한 장만 고르면 절 구간도 정할 수 있다 */
export function toggle(s, ch) {
  const st = study(s), i = st.chs.indexOf(ch);
  if (i >= 0) st.chs.splice(i, 1); else st.chs = [...st.chs, ch].sort((a, b) => a - b);
  st.a = 1; st.b = st.chs.length === 1 ? chapterLen(st.chs[0]) : 0; reset(st);
}
export function setRange(s, a, b) { const st = study(s), N = chapterLen(st.chs[0]); st.a = Math.min(Math.max(1, a), N); st.b = Math.min(Math.max(st.a, b), N); reset(st); }
export function choose(s, ch, a, b, mode) { const st = study(s); st.chs = [ch]; st.mode = mode; setRange(s, a, b); }
/** 지금 펼친 장의 절 구간 */
export const span = s => { const st = study(s); return st.chs.length === 1 ? { c: st.at, a: st.a, b: st.b } : { c: st.at, a: 1, b: chapterLen(st.at) }; };
export const ids = s => { const { c, a, b } = span(s); return Array.from({ length: b - a + 1 }, (_, i) => vid(c, a + i)); };
export function setMode(s, m) { const st = study(s); st.mode = m; st.open = []; }
export function goto(s, ch) { const st = study(s); if (st.chs.includes(ch)) { st.at = ch; st.open = []; } }
export const nextCh = s => { const st = study(s); return st.chs[st.chs.indexOf(st.at) + 1] || null; };

/** 가릴 단어. 저장·복원해도 같은 자리가 가려진다. 자주 틀린 단어를 먼저 가린다 */
export function blanks(s, id) { const st = study(s), n = +id.replace(':', '0'); return blankIdx(id, s.verses[id] || { weak: {} }, RATIO[st.lv], rng(st.seed * 7919 + n)); }
export function open(s, key) { const st = study(s), i = st.open.indexOf(key); if (i >= 0) st.open.splice(i, 1); else st.open.push(key); }

/** 읽기·빈칸·초성을 마침: 절마다 처음 한 번만 경험치 */
export function finish(s, now = Date.now()) {
  const ev = [], st = study(s); if (st.mode === 'write') return ev;
  rollDay(s, now); day(s, now).acts++; let n = 0;
  for (const id of ids(s)) {
    const v = V(s, id); v.last = now; if (st.mode === 'read') v.read++;
    const key = st.mode === 'read' ? `read:${id}` : `see:${st.mode}:${id}`;
    n += award(s, key, st.mode === 'read' ? EXP.read : 1, now, []);
  }
  if (n) ev.push({ type: 'exp', amount: n });
  st.done[`${st.at}:${st.mode}`] = 1; checkGrowth(s, now, ev); return ev;
}

/* ───── 쓰기 ───── */
const key = s => { const { c, a, b } = span(s); return `${c}:${a}-${b}`; };
export const draft = s => s.drafts[key(s)] || { text: '', res: null };
export function write(s, text) { s.drafts[key(s)] = { text, res: null }; if (!text) delete s.drafts[key(s)]; }
export const amount = s => { const { c, a, b } = span(s); return amountOf(c, a, b, draft(s).text); };
export function submit(s, now = Date.now()) {
  const ev = [], p = s.drafts[key(s)]; if (!p || p.res || !strip(clean(p.text))) return ev;
  const { c, a, b } = span(s), g = gradeRange(c, a, b, p.text), before = s.level, exp = s.exp;
  rollDay(s, now); day(s, now).acts++;
  applyVerses(s, c, g, now, true);
  if (s.exp > exp) ev.push({ type: 'exp', amount: s.exp - exp }); if (s.level > before) ev.push({ type: 'level', level: s.level });
  if (g.pass) {
    // 이 구간에 들어 있는 5절 연결 암송은 해낸 것으로 본다
    const inside = x => { const l = parseLink(x); return l.c === c && l.a >= a && l.b <= b && !(l.a === 1 && l.b === chapterLen(c)); };
    s.linkQueue = s.linkQueue.filter(x => !inside(x));
    for (const x in s.links) if (inside(x) && s.links[x].due != null && s.links[x].due <= now) s.links[x].due = dayStart(now) + 7 * DAY;
    ev.push({ type: 'linkok' });
  } else ev.push({ type: 'wrong' });
  p.res = slim(g, now); clear(s); study(s).done[`${c}:write`] = 1;
  for (const k in s.drafts) if (s.drafts[k].res && k !== key(s)) delete s.drafts[k]; // 지난 채점지는 지금 것만 남긴다
  checkGrowth(s, now, ev); return ev;
}
/** 한 장 전체를 써서 채점까지 마치면 틀린 절이 있어도 그 장은 클리어로 남긴다 (장 시험 통과와는 따로) */
export function clear(s) { const { c, a, b } = span(s); if (a === 1 && b === chapterLen(c) && draft(s).res) s.cleared[c] ||= draft(s).res.at; }
export const rewrite = s => { delete s.drafts[key(s)]; };
