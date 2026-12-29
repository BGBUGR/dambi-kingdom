import { CHAPTERS } from '../../data/revelation.krv.js';
import { PHRASES } from '../../data/phrases.js';

export const chapterLen = c => CHAPTERS[c - 1].length;
export const TOTAL = CHAPTERS.reduce((a, c) => a + c.length, 0);
export const vid = (c, v) => `${c}:${v}`;
export const parse = id => id.split(':').map(Number);
export const label = id => { const [c, v] = parse(id); return `계시록 ${c}장 ${v}절`; };
export const textOf = id => { const [c, v] = parse(id); return CHAPTERS[c - 1][v - 1]; };
export const wordsOf = id => textOf(id).split(' ');
export const prevOf = id => { const [c, v] = parse(id); return v > 1 ? vid(c, v - 1) : c > 1 ? vid(c - 1, chapterLen(c - 1)) : null; };
export const nextOf = id => { const [c, v] = parse(id); return v < chapterLen(c) ? vid(c, v + 1) : c < CHAPTERS.length ? vid(c + 1, 1) : null; };

export const strip = s => (s || '').normalize('NFC').replace(/[^가-힣ㄱ-ㅎㅏ-ㅣ0-9A-Za-z]/g, '');

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
export const choseong = s => [...s].map(ch => {
  const n = ch.charCodeAt(0) - 0xAC00;
  return n >= 0 && n < 11172 ? CHO[Math.floor(n / 588)] : ch;
}).join('');

// 의미 단위 자동 나누기: 연결어미·쉼 자리에서 끊되 2~5어절을 유지한다.
const BREAK = /(라|고|며|니|매|사|여|서|자|데|로|에|요|를|을|은|는|이|가|아멘|,)$/;
const STRONG = /(라|고|며|니|매|시고|시며|자라|이라|노라|사대|하여|아멘|터이요|자요|로되|거늘|는데)$/;
export function chunks(id) {
  if (PHRASES[id]) return PHRASES[id].split(' / ').map(x => x.split(' '));
  const w = wordsOf(id), out = []; let cur = [];
  w.forEach((x, i) => {
    cur.push(x);
    const left = w.length - i - 1;
    if (left === 0) return;
    if (left >= 2 && ((cur.length >= 2 && STRONG.test(x)) || (cur.length >= 4 && BREAK.test(x)) || cur.length >= 5)) { out.push(cur); cur = []; }
  });
  if (cur.length) out.push(cur);
  return out;
}
// 부분 암기용 구간: 6~9어절씩
export function segments(id) {
  const out = [];
  for (const c of chunks(id)) {
    const last = out.at(-1);
    if (last && last.length + c.length <= 8) last.push(...c); else out.push([...c]);
  }
  if (out.length > 1 && out.at(-1).length < 3) { const t = out.pop(); out.at(-1).push(...t); }
  return out;
}
