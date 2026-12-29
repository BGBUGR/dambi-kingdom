// 선물: 조건이 되면 바로 받는다(받기 버튼·재화·뽑기 없음). 이름·순서·조건은 이 파일에서만 바꾼다.
import { counts, totalDays, expFor } from './state.js';

const T = (lv, name) => ({ id: `t${lv}`, kind: 'title', lv, name });
const I = (lv, name, icon) => ({ id: `i${lv}`, kind: 'item', lv, name, icon });
/** 레벨이 오를 때마다 하나씩: 짝수는 칭호, 홀수는 풍경에 놓는 아이템 */
export const LEVELS = [
  T(1, '말씀의 씨앗이 심긴 자'), T(2, '믿음이 자라나는 자'), I(3, '새싹 화단', 'sprout'), T(4, '말씀을 지키는 자'), I(5, '생각 등불', 'hint'), T(6, '어린아이 심령'), I(7, '펼친 말씀책', 'bible'),
  T(8, '양 같은 신앙인'), I(9, '어린 나무', 'sapling'), T(10, '흰 옷 입은 자'), I(11, '책 더미', 'review-books'), T(12, '다대오와 함께하는'), I(13, '따뜻한 화로', 'flame'),
  T(14, '성전의 기둥'), I(15, '반짝이는 별', 'star'), T(16, '세상을 밝게 비추는'), I(17, '깃펜 두루마리', 'recitation-test'), T(18, '세상의 빛과 소금'), I(19, '황금 열쇠', 'key'),
  T(20, '새 노래를 부르는 자'), I(21, '꽃 피는 나무', 'mature-tree'), T(22, '작은 이긴자'), I(23, '월계 문장', 'check'), T(24, '인내로 결실하는 자'), I(25, '황금 트로피', 'trophy'),
  T(26, '등과 기름 준비하는 자'), I(27, '작은 성', 'castle'), T(28, '두루마기 빨아입는 자'), I(29, '빛나는 왕관', 'crown'), T(30, '인 맞은 자'),
];
export const byId = Object.fromEntries(LEVELS.map(x => [x.id, x]));

/** 도장: 레벨 사이에도 자주 받는 작은 기념 */
const steps = [
  { k: 'read', icon: 'bible', name: n => `${n}절 읽음`, at: [5, 20, 50, 100, 150, 200, 250, 300, 350, 404] },
  { k: 'memo', icon: 'check', name: n => `${n}절 암기`, at: [1, 3, 5, 10, 15, 20, ...Array.from({ length: 38 }, (_, i) => 30 + i * 10), 404] },
  { k: 'days', icon: 'calendar', name: n => `${n}일 공부`, at: [1, 3, 5, 7, 10, 14, 21, 30, 50, 75, 100, 150, 200, 300, 365] },
];
const values = s => ({ read: Object.values(s.verses).filter(v => v.read).length, memo: counts(s).memo, days: totalDays(s) });
export function stamps(s) {
  const n = values(s);
  return [...steps.flatMap(x => x.at.map(a => ({ id: `${x.k}${a}`, kind: 'stamp', icon: x.icon, name: x.name(a), ok: n[x.k] >= a }))),
    ...Array.from({ length: 22 }, (_, i) => ({ id: `ch${i + 1}`, kind: 'stamp', icon: 'trophy', name: `${i + 1}장 완주`, ok: !!s.exams[i + 1] }))];
}
/** 종류별로 바로 다음에 받을 도장과 남은 수 */
export const nextStamps = s => { const n = values(s); return steps.flatMap(x => { const a = x.at.find(a => a > n[x.k]); return a ? [{ icon: x.icon, name: x.name(a), now: n[x.k], at: a }] : []; }); };

/** 새로 받은 선물을 기록하고 돌려준다. 한 번 받은 선물은 없어지지 않고, 두 번 받지도 않는다 */
export function sync(s, now = Date.now()) {
  s.gifts ||= {};
  const got = [...LEVELS.filter(x => x.lv <= s.level), ...stamps(s).filter(x => x.ok)].filter(x => !s.gifts[x.id]);
  for (const x of got) s.gifts[x.id] = now;
  return got.filter(x => x.id !== 't1');
}
export const has = (s, id) => !!s.gifts?.[id];
export const mine = (s, kind) => LEVELS.filter(x => x.kind === kind && has(s, x.id));
/** 고르지 않으면 가장 최근 칭호·아이템 세 개를 저절로 쓴다 */
export const titleOf = s => (has(s, s.title) && byId[s.title] || mine(s, 'title').at(-1) || LEVELS[0]).name;
export const placed = s => (s.deco || mine(s, 'item').slice(-3).map(x => x.id)).filter(id => has(s, id)).slice(0, 3);
export const wear = (s, id) => { if (has(s, id)) s.title = id; };
export function place(s, id) { if (!has(s, id)) return; const p = placed(s); s.deco = p.includes(id) ? p.filter(x => x !== id) : [...p, id].slice(-3); }
export const nextLevel = s => { const x = LEVELS.find(x => x.lv > s.level); return x && { ...x, left: expFor(x.lv) - s.exp }; };
