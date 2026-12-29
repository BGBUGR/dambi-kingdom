// 채점기. 띄어쓰기·문장부호는 무시하고, 글자 단위로 정렬한 뒤 어절 단위로 결과를 돌려준다.
import { strip } from './text.js';

// 개역한글 인쇄본마다 다른 옛 표기(볼찌어다/볼지어다, 세째/셋째 등)는 같은 글자로 본다.
const VARIANTS = [
  [/찌(?=어다|로다|니|라)/g, '지'], [/찐(?=저)/g, '진'], [/쌔/g, '새'], [/륙/g, '육'], [/세(?=째)/g, '셋'], [/네(?=째)/g, '넷'],
];
function variantMap(o) {
  const m = {};
  for (const [re, alt] of VARIANTS) for (const x of o.matchAll(re)) m[x.index] = alt;
  return m;
}

/** @returns {{ok:boolean, words:{w:string,st:'ok'|'miss'|'sub'|'move',typed:string}[], extras:{at:number,text:string,moved?:boolean}[], accuracy:number}} */
export function grade(original, typed, breaks = []) {
  const words = original.split(' ');
  const ow = words.map(strip);
  const O = ow.join(''), U = strip(typed);
  const alt = variantMap(O);
  const eq = (i, j) => O[i] === U[j] || alt[i] === U[j];
  const n = O.length, m = U.length;
  const D = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n; i >= 0; i--) for (let j = m; j >= 0; j--) {
    if (i === n) D[i][j] = (m - j) * 2;
    else if (j === m) D[i][j] = (n - i) * 2;
    else if (eq(i, j)) D[i][j] = D[i + 1][j + 1];
    else D[i][j] = Math.min(D[i + 1][j + 1] + 3, D[i + 1][j] + 2, D[i][j + 1] + 2);
  }
  const owner = []; ow.forEach((x, k) => { for (const _ of x) owner.push(k); });
  const info = words.map((w, k) => ({ w, len: ow[k].length, hit: 0, typed: '', bad: false }));
  const gaps = {}; // k번째 어절 앞에 끼어든 글자
  // 같은 점수의 정렬이 여럿이면 '어절(또는 절)이 통째로 빠졌다'고 보는 쪽을 고른다.
  // 예) 15절 '그의…'을 빼고 16절 '그 오른손…'을 썼을 때 15절만 빠진 것으로 표시
  const at = []; ow.reduce((p, x, k) => (at[k] = p, p + x.length), 0); at.push(n);
  const verseAt = breaks.map(k => at[k]).concat(n), isVerse = new Set(verseAt), isWord = new Set(at);
  const skipTo = (i, j) => {
    const free = e => e > i && D[e][j] + 2 * (e - i) === D[i][j];
    if (breaks.length && isVerse.has(i)) { const e = verseAt.find(free); if (e != null) return e; }
    if (!isWord.has(i) || i === n) return 0;
    const len = ow[owner[i]].length; let p = 0; while (p < len && j + p < m && eq(i + p, j + p)) p++;
    return p === len ? 0 : at.find(free) || 0;
  };
  let i = 0, j = 0;
  while (i < n || j < m) {
    const e = skipTo(i, j); if (e) { for (; i < e; i++) info[owner[i]].bad = true; continue; }
    const k = i < n ? owner[i] : words.length;
    const atStart = i === n || i === 0 || owner[i - 1] !== k;
    if (i < n && j < m && eq(i, j) && D[i][j] === D[i + 1][j + 1]) { info[k].hit++; info[k].typed += U[j]; i++; j++; }
    else if (i < n && D[i][j] === D[i + 1][j] + 2) { info[k].bad = true; i++; }
    else if (j < m && D[i][j] === D[i][j + 1] + 2) {
      if (atStart) gaps[k] = (gaps[k] || '') + U[j]; else { info[k].bad = true; info[k].typed += U[j]; }
      j++;
    } else { info[k].bad = true; info[k].typed += U[j]; i++; j++; }
  }
  const res = info.map(x => ({ w: x.w, typed: x.typed, st: !x.bad ? 'ok' : x.typed ? 'sub' : 'miss' }));
  // 끼어든 글자가 바로 옆 틀린 어절의 일부면 그 어절의 오타로 합친다.
  const extras = [];
  for (const key of Object.keys(gaps)) {
    const k = +key, t = gaps[key];
    if (k > 0 && res[k - 1].st !== 'ok' && t.length <= 3) { res[k - 1].typed += t; res[k - 1].st = 'sub'; }
    else if (k < res.length && res[k].st === 'sub') res[k].typed = t + res[k].typed;
    else if (k < res.length && res[k].st === 'miss' && Math.abs(t.length - ow[k].length) <= 1) { res[k].typed = t; res[k].st = 'sub'; }
    else extras.push({ at: k, text: t });
  }
  // 순서 바뀜: 빠진 어절 묶음이 다른 자리에 그대로 들어 있으면 '이동'
  if (extras.length) for (let a = 0; a < res.length; a++) if (res[a].st === 'miss') {
    let b = a; while (b + 1 < res.length && res[b + 1].st === 'miss') b++;
    for (let e = Math.min(b, a + 30); e >= a; e--) {
      const s = ow.slice(a, e + 1).join('');
      const hit = s.length >= 2 && extras.find(x => x.text.includes(s) && x.at !== a);
      if (hit) { for (let q = a; q <= e; q++) res[q].st = 'move'; hit.moved = true; break; }
    }
    a = b;
  }
  const ok = D[0][0] === 0;
  return { ok, words: res, extras, accuracy: res.filter(x => x.st === 'ok').length / res.length };
}
export const wrongIdx = g => g.words.flatMap((x, i) => x.st === 'ok' ? [] : [i]);

/** 원문 앞에서부터 맞게 입력한 어절 수 (다음 단어 힌트용) */
export function prefixWords(original, typed) {
  const U = strip(typed); let p = 0, k = 0;
  for (const w of original.split(' ')) { const s = strip(w); if (grade(s, U.slice(p, p + s.length)).ok) { p += s.length; k++; } else break; }
  return k;
}
