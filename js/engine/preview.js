// 관리자용 만렙 미리보기: 끝까지 키운 왕국을 보여 주는 가짜 기록. 저장하지 않고, 진짜 기록과 섞이지 않는다.
import { DAY, STAGES, LONG_TERM_GAP } from '../config.js';
import { newState, newVerse, rollDay, dayKey, expFor } from './state.js';
import { chapterLen, vid } from './text.js';
import { LEVELS, sync } from './rewards.js';

export function maxState(name, settings, now = Date.now()) {
  const s = newState(now - 365 * DAY), top = LEVELS.at(-1).lv;
  s.name = name; s.settings = { ...s.settings, ...settings, cloud: false }; s.level = top; s.exp = expFor(top); s.stage = STAGES.length - 1;
  for (let c = 1; c <= 22; c++) {
    s.exams[c] = s.cleared[c] = now - DAY; s.examLog[c] = [{ at: now - DAY, ok: chapterLen(c), pct: 100, pass: true }];
    for (let v = 1; v <= chapterLen(c); v++) s.verses[vid(c, v)] = { ...newVerse(), read: 3, tries: 5, ok: 5, learned: true, noHint: 3, long: true, linked: true, rung: 8, last: now - DAY, lastOk: now - DAY - LONG_TERM_GAP, due: now + 60 * DAY };
  }
  for (let i = 0; i < 365; i++) s.days[dayKey(now - i * DAY)] = { sec: 1200 + i % 7 * 120, ok: 10, ng: 0, rok: 5, rng: 0, neu: 1, exp: 50, acts: 5 };
  rollDay(s, now); s.today.done = true; sync(s, now); return s;
}
