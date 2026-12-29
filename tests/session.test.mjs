import test from 'node:test'; import assert from 'node:assert/strict';
import * as S from '../js/engine/session.js'; import * as ST from '../js/engine/state.js'; import { textOf, wordsOf, chunks, segments, vid } from '../js/engine/text.js';
import { Store, pack, unpack } from '../js/store.js'; import * as X from '../js/engine/exam.js'; import * as G from '../js/engine/rewards.js'; import * as R from '../js/engine/study.js'; import { CHAPTERS } from '../data/revelation.krv.js';
import { DAY, HOUR, MIN } from '../js/config.js';
const T0 = new Date(2027, 0, 4, 9).getTime();
const clone = s => unpack(pack(s));
/** 현재 문제를 정답으로 푼다. 매 동작마다 저장→복원을 거친다 */
export function solve(s, t) {
  const c = s.cur, A = a => S.act(s, a, t);
  if (c.kind === 'link') { if (c.phase === 'q') { A({ t: 'draft', text: textOf(S.linkVerse(c)) }); return A({ t: 'submit' }); } return A({ t: 'next' }); }
  if (c.phase !== 'q') return A({ t: 'next' });
  const w = wordsOf(c.v);
  if (c.step === 'read') return A({ t: 'lit' });
  if (c.step === 'part' || c.step === 'blank1') {
    const target = c.step === 'part' ? segments(c.v)[c.q.seg] : c.q.blanks.map(i => w[i]); const pos = c.step === 'part' ? c.q.picked : c.q.filled;
    const i = c.q.tiles.findIndex((x, k) => !c.q.used.includes(k) && (c.step === 'part' ? target[x] : w[x]) === target[pos]); return A({ t: 'tile', i });
  }
  if (c.step === 'blank2' || c.step === 'drill') { c.q.blanks.forEach((b, i) => A({ t: 'blank', i, text: w[b] })); return A({ t: 'submit' }); }
  A({ t: 'draft', text: textOf(c.v) }); return A({ t: 'submit' });
}
const run = (s, t) => { let n = 0; while (s.cur) { solve(s, t); assert.ok(++n < 500); } };
const fresh = () => { const s = ST.newState(T0); s.settings.dailyNew = 20; return s; };

test('한 절은 3단계만 학습 → 당일 복습 예약, 저장·복원해도 동일', () => {
  let s = fresh(); S.startNext(s, T0); assert.equal(s.cur.v, '1:1');
  const seen = new Set();
  while (s.cur) { seen.add(s.cur.step); const a = clone(s), b = clone(s); solve(a, T0); solve(b, T0); assert.deepEqual(a, b); s = a; }
  assert.deepEqual([...seen], ['read', 'part', 'cho']);
  const v = s.verses['1:1']; assert.ok(v.learned); assert.equal(v.noHint, 0); assert.equal(v.long, false); assert.equal(v.due, T0 + 10 * MIN);
});
test('누적 순서: 5절마다 한 번만 연결 암송, 마지막은 장 시험', () => {
  const s = fresh(), order = []; let n = 0;
  while (S.startNext(s, T0) && n++ < 60) { order.push(s.cur.v || s.cur.link); run(s, T0); }
  assert.deepEqual(order.slice(0, 9), ['1:1', '1:2', '1:3', '1:4', '1:5', '1:1-5', '1:6', '1:7', '1:8']); assert.deepEqual(order.filter(x => x.includes('-')), ['1:1-5', '1:6-10', '1:11-15', '1:16-20']);
  assert.equal(order.at(-1), '1:16-20'); assert.equal(ST.counts(s).memo, 20); assert.deepEqual(S.todo(s, T0).exams, [1]);
  assert.equal(s.stage, 0, '장 시험을 보기 전에는 성장하지 않음'); X.paper(s, 1).text = CHAPTERS[0].join(' '); X.submitExam(s, 1, T0);
  assert.equal(s.stage, 1); assert.deepEqual(S.todo(s, T0).exams, []); assert.ok(s.verses['1:7'].linked);
});
test('복습: 간격이 늘고, 7일 이상 쉰 뒤 무힌트 성공이어야 장기 기억', () => {
  const s = fresh(); s.settings.dailyNew = 1; S.startNext(s, T0); run(s, T0);
  let t = T0; const v = s.verses['1:1'], gaps = [];
  for (let i = 0; i < 6; i++) { const from = t; t = Math.max(v.due, t) + HOUR; gaps.push((t - from) / DAY); assert.ok(S.dueReviews(s, t).includes('1:1')); S.startReview(s, '1:1', t); run(s, t); if (gaps.at(-1) < 6) assert.equal(v.long, false); }
  assert.ok(v.long); assert.ok(gaps.at(-1) > gaps[2]);
});
test('틀리면 간격이 짧아지고 틀린 어절만 한 번 연습한 뒤 넘어감', () => {
  const s = fresh(); S.startNext(s, T0); run(s, T0); const v = s.verses['1:1']; v.rung = 4; v.due = T0;
  const t = T0 + DAY; S.startReview(s, '1:1', t); const exp = s.exp;
  S.act(s, { t: 'draft', text: textOf('1:1').replace('반드시 ', '') }, t); S.act(s, { t: 'submit' }, t);
  assert.equal(s.cur.phase, 'ng'); assert.equal(v.rung, 2); S.act(s, { t: 'next' }, t);
  assert.equal(s.cur.step, 'drill'); assert.deepEqual(s.cur.q.blanks, [7]);
  solve(s, t); solve(s, t); assert.equal(s.cur, null); assert.equal(v.rung, 2); assert.equal(s.exp, exp);
});
test('힌트를 쓰면 성공이지만 무힌트 성공은 아님', () => {
  const s = fresh(); s.recent = [1, 1, 1, 1, 1]; S.startNext(s, T0); while (s.cur.step !== 'recite') solve(s, T0);
  S.act(s, { t: 'word' }, T0); solve(s, T0); assert.ok(s.verses['1:1'].learned); assert.equal(s.verses['1:1'].noHint, 0); assert.equal(ST.mastery(s.verses['1:1']), 2);
});
test('경험치: 연타·재저장·재학습으로 중복 지급되지 않음', () => {
  const s = fresh(); s.recent = [1, 1, 1, 1, 1]; S.startNext(s, T0); while (s.cur.step !== 'recite') solve(s, T0);
  S.act(s, { t: 'draft', text: textOf('1:1') }, T0); S.act(s, { t: 'submit' }, T0); const e = s.exp;
  for (let i = 0; i < 5; i++) S.act(s, { t: 'submit' }, T0); assert.equal(s.exp, e);
  const r = clone(s); S.act(r, { t: 'submit' }, T0); assert.equal(r.exp, e);
  S.act(s, { t: 'next' }, T0); s.cur = null;
  for (let i = 0; i < 5; i++) { S.startLearn(s, '1:1', T0, true); run(s, T0); } assert.equal(s.exp, e);
  for (let i = 0; i < 5; i++) { S.startManual(s, 'verse', '1:1', T0); run(s, T0); } assert.ok(s.exp <= e + 3);
});
test('연결 암송: 틀려도 끝까지 진행, 내일 다시, 틀린 절은 복습으로', () => {
  const s = fresh(); for (let i = 0; i < 5; i++) { S.startNext(s, T0); run(s, T0); } S.startNext(s, T0); assert.equal(s.cur.link, '1:1-5');
  S.act(s, { t: 'draft', text: '요한은' }, T0); S.act(s, { t: 'submit' }, T0); S.act(s, { t: 'next' }, T0);
  const r = clone(s); assert.equal(r.cur.i, 1); run(r, T0);
  assert.equal(r.links['1:1-5'].ng, 1); assert.ok(r.links['1:1-5'].due > T0); assert.equal(r.verses['1:1'].linked, false); assert.ok(r.verses['1:1'].due <= T0 + 10 * MIN);
});
test('직접 선택하면 하던 학습을 보관했다가 그대로 되돌림', () => {
  const s = fresh(); S.startNext(s, T0); run(s, T0); S.startNext(s, T0); solve(s, T0); solve(s, T0); const before = clone(s).cur;
  S.startManual(s, 'verse', '1:1', T0); run(s, T0); S.startNext(s, T0); assert.deepEqual(clone(s).cur, before);
});
test('오래 쉬어도 레벨·진도 유지, 연속 일수만 다시 시작', () => {
  const s = fresh(); s.settings.dailyNew = 3; for (let i = 0; i < 4; i++) { S.startNext(s, T0); run(s, T0); }
  const { exp, level } = s, c = ST.counts(s), t = T0 + 40 * DAY; ST.rollDay(s, t);
  assert.equal(s.exp, exp); assert.equal(s.level, level); assert.deepEqual(ST.counts(s), c); assert.equal(ST.streak(s, T0), 1); assert.equal(ST.streak(s, t), 0); assert.equal(ST.totalDays(s), 1);
});
test('목표 기간별 하루 분량과 재조정', () => {
  const s = fresh(); s.settings.goal = { type: '90', end: T0 + 89 * DAY }; assert.equal(ST.dailyQuota(s, T0), 5);
  assert.equal(ST.dailyQuota(s, T0 + 45 * DAY), 9); s.settings.goal.end = T0 + 364 * DAY; assert.equal(ST.dailyQuota(s, T0), 2);
});
const fakeLS = () => { const m = {}; return { m, getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };
test('저장소: 마지막 칸이 깨져도 직전 상태로 복구', () => {
  const ls = fakeLS(), st = new Store(ls), s = fresh(); S.startNext(s, T0);
  st.save(s); s.cur.draft = '예수'; st.save(s); assert.equal(st.read().cur.draft, '예수');
  const k = Object.keys(ls.m).find(k => unpack(ls.m[k]).rev === s.rev); ls.m[k] = ls.m[k].slice(0, 80);
  const r = st.read(); assert.equal(r.rev, s.rev - 1); assert.equal(r.cur.v, '1:1');
  assert.equal(unpack('엉뚱한 값'), null); clearTimeout(st.timer);
});

test('장 시험: 통째로 써서 채점, 숫자·줄바꿈 무시, 연타해도 한 번만 지급', () => {
  for (let c = 1; c <= 22; c++) { const s = fresh(); X.paper(s, c).text = CHAPTERS[c - 1].map((t, i) => `${i + 1} ${t}`).join('\n'); X.submitExam(s, c, T0); assert.ok(s.papers[c].res.pass, c + '장'); assert.equal(s.papers[c].res.ok, CHAPTERS[c - 1].length); const e = s.exp; X.submitExam(s, c, T0); X.submitExam(clone(s), c, T0); assert.equal(s.exp, e);
    X.newPaper(s, c); X.paper(s, c).text = CHAPTERS[c - 1].join(''); X.submitExam(s, c, T0 + HOUR); assert.equal(s.exp, e + 20 * 1); }
});
test('장 시험: 어느 절이 틀렸는지 정확히 구분', () => {
  const s = fresh(), t = [...CHAPTERS[0]]; t[2] = t[2].replace('듣는 ', ''); t[9] = t[9].replace('성령에', '성령을'); t[14] = '';
  X.paper(s, 1).text = t.join(' '); X.submitExam(s, 1, T0); const r = s.papers[1].res;
  assert.equal(r.pass, false); assert.deepEqual(r.verses.filter(v => !v.ok).map(v => v.v), [3, 10, 15]); assert.ok(r.verses[14].blank); assert.ok(r.pct < 100);
  assert.equal(s.exams[1], undefined); assert.equal(s.stage, 0); assert.ok(s.verses['1:1'].learned); assert.ok(!s.verses['1:3'].learned); assert.equal(s.verses['1:15'], undefined);
});
test('성장: 서로 다른 장 0·1·4·8·14·22개 통과', () => {
  const s = fresh(), at = {}; let n = 0; for (const c of [5, 22, 3, 9, 1, 2, 4, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]) { X.paper(s, c).text = CHAPTERS[c - 1].join(' '); X.submitExam(s, c, T0); at[++n] = s.stage; }
  assert.deepEqual([1, 3, 4, 7, 8, 13, 14, 21, 22].map(k => at[k]), [1, 1, 2, 2, 3, 3, 4, 4, 5]); assert.ok(pack(s).length < 6e5);
});
test('예전 0.1.0 저장 기록도 그대로 열림', () => { const s = fresh(); S.startNext(s, T0); delete s.papers; delete s.examLog; delete s.examView; const r = clone(s); assert.deepEqual(r.papers, {}); assert.equal(r.cur.v, '1:1'); });

test('장 시험: 22장 어느 절을 빼도 그 절만 틀린 것으로 나옴', () => {
  for (let c = 1; c <= 22; c++) for (let k = c % 3; k < CHAPTERS[c - 1].length; k += 3) { const r = X.gradeChapter(c, CHAPTERS[c - 1].filter((_, i) => i !== k).join(' ')); assert.deepEqual(r.verses.filter(v => !v.ok).map(v => v.v), [k + 1], `${c}:${k + 1}`); assert.ok(!r.pass); }
});

test('계속 틀려도 같은 절에 붙잡히지 않고 넘어가며, 곧 복습으로 돌아옴', () => {
  for (const recent of [[], [1, 1, 1, 1, 1]]) {
    const s = fresh(); s.recent = recent; S.startNext(s, T0); let n = 0;
    while (s.cur) { const c = s.cur; assert.ok(++n < 40, c.step);
      if (c.phase === 'q' && ['cho', 'recite'].includes(c.step)) { S.act(s, { t: 'draft', text: '틀린 답' }, T0); S.act(s, { t: 'submit' }, T0); }
      else if (c.phase === 'q' && ['blank2', 'drill'].includes(c.step)) { S.act(s, { t: 'blank', i: 0, text: '가' }, T0); S.act(s, { t: 'submit' }, T0); }
      else solve(s, T0); }
    const v = s.verses['1:1']; assert.ok(v.learned); assert.equal(v.noHint, 0); assert.equal(v.lastOk, false); assert.equal(v.due, T0 + 10 * MIN); S.startNext(s, T0); assert.equal(s.cur.v, '1:2');
  }
});
test('0.1.1에서 하던 6단계 학습도 3단계에서 끝남', () => { const s = fresh(); S.startNext(s, T0); s.cur.plan = ['read', 'part', 'blank1', 'blank2', 'cho', 'recite']; const r = clone(s), seen = new Set(); while (r.cur) { seen.add(r.cur.step); solve(r, T0); } assert.equal(seen.size, 3); assert.ok(r.verses['1:1'].learned); });
test('첫 무힌트 성공 보상은 복습에서 한 번만', () => { const s = fresh(); S.startNext(s, T0); run(s, T0); const e = s.exp, t = T0 + HOUR; S.startReview(s, '1:1', t); run(s, t); assert.equal(s.exp, e + 20); assert.equal(s.verses['1:1'].noHint, 1); const t2 = t + 9 * HOUR; S.startReview(s, '1:1', t2); run(s, t2); assert.equal(s.exp, e + 30); });

test('장마다 5절 묶음이 빠짐·겹침 없이 이어짐', () => { for (let c = 1; c <= 22; c++) { const N = CHAPTERS[c - 1].length, seen = []; for (let n = 1; n <= N; n++) for (const [a, b] of S.linksAfter(n, N)) if (!(a === 1 && b === N)) { assert.ok(b - a <= 4 && b > a); for (let i = a; i <= b; i++) seen.push(i); } assert.equal(new Set(seen).size, N, c); } });
test('예전에 쌓인 짧은 연결 구간은 더 나오지 않음', () => { const s = fresh(); s.linkQueue = ['1:3-4', '1:1-4']; s.links['1:1-2'] = { ok: 1, ng: 0, hint: 0, rung: 0, due: T0 - 1, last: T0 }; const t = S.todo(s, T0); assert.equal(t.queue.length + t.links.length, 0); S.startNext(s, T0); assert.equal(s.cur.v, '1:1'); });
test('새 종이를 받아도 지난 시험 결과가 남음', () => { const s = fresh(); X.paper(s, 1).text = CHAPTERS[0].join(' ').replace('듣는 ', '').replace('성령에', '성령을'); X.submitExam(s, 1, T0); X.newPaper(s, 1); const r = clone(s).examPast[1]; assert.equal(r.ok, 18); assert.deepEqual(X.tally(r), { miss: 1, sub: 1, move: 0, add: 0 }); });

test('범위 학습: 여러 장·절 구간 선택, 빈칸은 복원해도 같은 자리', () => {
  const s = fresh(); R.study(s); R.toggle(s, 3); R.toggle(s, 2); assert.deepEqual(s.study.chs, [1, 2, 3]); assert.equal(R.ids(s).length, 20); R.goto(s, 2); assert.equal(R.ids(s).length, 29); assert.equal(R.nextCh(s), 3);
  R.toggle(s, 1); R.toggle(s, 3); R.setRange(s, 5, 9); assert.deepEqual(R.ids(s), ['2:5', '2:6', '2:7', '2:8', '2:9']); R.setRange(s, 9, 3); assert.deepEqual(R.ids(s), ['2:9']);
  const a = R.blanks(s, '2:9'); assert.ok(a.length); assert.deepEqual(R.blanks(clone(s), '2:9'), a);
});
test('범위 학습: 읽기·빈칸·초성은 암기로 치지 않고 경험치도 절마다 한 번', () => {
  const s = fresh(); R.setRange(s, 1, 5); R.finish(s, T0); assert.equal(s.exp, 10); R.finish(s, T0); assert.equal(s.exp, 10); R.setMode(s, 'blank'); R.finish(s, T0); assert.equal(s.exp, 15); assert.equal(ST.counts(s).memo, 0); assert.equal(ST.counts(s).learned, 0);
});
test('범위 쓰기: 절별 채점·한 번만 지급·장 시험과 구분·복습 인정', () => {
  const s = fresh(); R.choose(s, 2, 3, 7, 'write'); const all = CHAPTERS[1].slice(2, 7); R.write(s, all.filter((_, i) => i !== 2).join(' ')); R.submit(s, T0);
  let r = R.draft(s).res; assert.deepEqual(r.verses.filter(v => !v.ok).map(v => v.v), [5]); assert.equal(s.exp, 80 + (s.today.done ? 30 : 0)); const e = s.exp; R.submit(s, T0); R.submit(clone(s), T0); assert.equal(s.exp, e);
  assert.ok(s.verses['2:3'].learned); assert.equal(s.verses['2:5'], undefined); assert.equal(s.exams[2], undefined); assert.equal(s.stage, 0);
  const t = T0 + 2 * DAY; assert.equal(S.dueReviews(s, t).length, 4); R.rewrite(s); R.write(s, all.join('\n')); R.submit(s, t); assert.ok(R.draft(s).res.pass); assert.equal(S.dueReviews(s, t).length, 0); assert.equal(ST.counts(s).memo, 5);
});

test("'다음으로' 건너뛰기·'이전으로'", () => {
  const s = fresh(); S.startNext(s, T0); assert.equal(S.canPrev(s.cur), false); S.act(s, { t: 'skip' }, T0); const at = s.cur.step; assert.notEqual(at, 'read'); S.act(s, { t: 'prev' }, T0); assert.equal(s.cur.step, 'read');
  const e = s.exp; for (let i = 0; i < 9 && s.cur; i++) S.act(s, { t: 'skip' }, T0); assert.equal(s.cur, null); assert.equal(s.exp, e); assert.equal(s.verses['1:1'].noHint, 0); assert.ok(s.verses['1:1'].due);
});

test('선물: 레벨마다 하나, 한 번만, 저장·복원 유지, 고른 것 적용', () => {
  assert.deepEqual(G.LEVELS.map(x => x.lv), Array.from({ length: 30 }, (_, i) => i + 1)); const ids = [...G.LEVELS, ...G.stamps(fresh())].map(x => x.id); assert.equal(new Set(ids).size, ids.length);
  let s = fresh(); assert.equal(G.sync(s, T0).length, 0); assert.equal(G.titleOf(s), '말씀의 씨앗이 심긴 자'); R.choose(s, 1, 1, 5, 'write'); R.write(s, CHAPTERS[0].slice(0, 5).join(' ')); R.submit(s, T0);
  const got = G.sync(s, T0).map(x => x.id); assert.ok(['t2', 'memo1', 'memo3', 'memo5', 'days1'].every(x => got.includes(x)), got.join()); assert.equal(G.sync(s, T0).length, 0); s = clone(s); assert.equal(G.sync(s, T0).length, 0);
  s.level = 9; G.sync(s, T0); assert.equal(G.titleOf(s), '양 같은 신앙인'); assert.deepEqual(G.placed(s), ['i5', 'i7', 'i9']); G.wear(s, 't2'); G.wear(s, 't30'); G.place(s, 'i5'); G.place(s, 'i29'); assert.equal(G.titleOf(s), '믿음이 자라나는 자'); assert.deepEqual(G.placed(s), ['i7', 'i9']);
});
test('밀린 복습을 한 번에 써도 복습 경험치, 하루 한 번', () => { const s = fresh(); const w = t => { R.rewrite(s); R.write(s, CHAPTERS[0].slice(0, 3).join(' ')); R.submit(s, t); }; R.choose(s, 1, 1, 3, 'write'); w(T0); const e = s.exp, t = T0 + 2 * DAY; w(t); const f = s.exp - e; assert.ok(f === 30 || f === 60, String(f)); const g = s.exp; w(t); assert.equal(s.exp, g); });

test('한 장 전체를 채점하면 점수와 상관없이 클리어, 일부만 쓰면 아님, 옛 기록도 이어짐', () => {
  let s = fresh(); R.choose(s, 1, 1, 5, 'write'); R.write(s, CHAPTERS[0].slice(0, 5).join(' ')); R.submit(s, T0); assert.ok(!s.cleared[1]);
  R.choose(s, 1, 1, 20, 'write'); R.write(s, CHAPTERS[0].slice(0, 9).join(' ')); R.submit(s, T0); assert.ok(s.cleared[1]); assert.ok(!s.exams[1]); assert.equal(ST.stageOf(s), 0);
  const old = clone(s); delete old.cleared; assert.deepEqual(unpack(pack(old)).cleared, {});
});
