import test from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto';
import { CHAPTERS, SHA256 } from '../data/revelation.krv.js'; import { PHRASES } from '../data/phrases.js';
import * as T from '../js/engine/text.js';
const EXPECT = [20,29,22,11,14,17,17,13,21,11,19,17,18,20,8,21,18,24,21,15,27,21];
test('22장 404절, 원문 해시 일치', () => {
  assert.deepEqual(CHAPTERS.map(c => c.length), EXPECT); assert.equal(T.TOTAL, 404);
  assert.equal(createHash('sha256').update(CHAPTERS.flat().join('\n')).digest('hex'), SHA256);
});
test('다른 번역본(개역개정) 문구가 섞이지 않음', () => {
  const all = CHAPTERS.flat().join(' ');
  for (const w of ['들을지어다', '이제 있는 일과 장차 될 일을 기록하되', '속히 일어날 일', '볼지어다', '알파와 오메가라 이제도 있고 전에도 있었고 장차 올 자요 전능한 자라 하시니라']) assert.ok(!all.includes(w), w);
  assert.ok(CHAPTERS[0][7].includes('가라사대'));
});
test('의미 단위 나누기는 원문 글자를 바꾸지 않음', () => {
  for (const id in PHRASES) assert.equal(PHRASES[id].replaceAll(' / ', ' '), T.textOf(id), id);
  CHAPTERS.forEach((c, i) => c.forEach((t, j) => { const id = T.vid(i + 1, j + 1);
    assert.equal(T.chunks(id).flat().join(' '), t); assert.equal(T.segments(id).flat().join(' '), t); assert.ok(T.segments(id).every(s => s.length <= 11)); }));
});
test('초성', () => assert.equal(T.choseong('예수 그리스도의'), 'ㅇㅅ ㄱㄹㅅㄷㅇ'));
test('앞뒤 말씀', () => { assert.equal(T.nextOf('1:20'), '2:1'); assert.equal(T.prevOf('2:1'), '1:20'); assert.equal(T.prevOf('1:1'), null); assert.equal(T.nextOf('22:21'), null); });
