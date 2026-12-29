// 실제 브라우저 검사: 서버를 켠 뒤 node tests/e2e.mjs [주소] [스크린샷 폴더]
import { createRequire } from 'node:module'; import assert from 'node:assert/strict';
import { textOf, wordsOf, segments } from '../js/engine/text.js'; import { unpack, pack } from '../js/store.js';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const URL_ = process.argv[2] || 'http://localhost:8123/', DIR = process.argv[3];
const b = await chromium.launch(), errs = [];
const mk = async dev => { const c = await b.newContext({ ...devices[dev], locale: 'ko-KR', timezoneId: 'Asia/Seoul' }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); return [c, p]; };
const [ctx, first] = await mk('iPhone 13'); let p = first;
const shot = n => DIR && p.screenshot({ path: `${DIR}/${n}.png` });
const state = async () => unpack(await p.evaluate(() => ['A', 'B'].map(k => localStorage['dambi.save.' + k]).filter(Boolean).sort((x, y) => JSON.parse(y.slice(y.indexOf('|') + 1)).rev - JSON.parse(x.slice(x.indexOf('|') + 1)).rev)[0]));
const act = t => p.locator(`#panel [data-a=act][data-t=${t}]`).click();
// 강제 종료 흉내: 종료 이벤트 없이 페이지를 버리고 새로 연다
const kill = async () => { const n = await ctx.newPage(); n.on('pageerror', e => errs.push(e.message)); await p.close({ runBeforeUnload: false }); p = n; await p.goto(URL_); await p.waitForSelector('#panel .body'); };
const tiles = async () => { for (let g = 0; g < 80; g++) { const { cur: c } = await state(); if (c.phase !== 'q') return; const w = wordsOf(c.v), t = c.step === 'part' ? segments(c.v)[c.q.seg] : c.q.blanks.map(i => w[i]), pos = c.step === 'part' ? c.q.picked : c.q.filled; const i = c.q.tiles.findIndex((x, k) => !c.q.used.includes(k) && (c.step === 'part' ? t[x] : w[x]) === t[pos]); await p.locator(`[data-a=tile][data-i="${i}"]`).click(); } };
async function step(kill_) { const { cur: c } = await state(); if (c.phase !== 'q') return act('next');
  if (c.kind === 'link') { const { a } = { a: +c.link.match(/:(\d+)/)[1] }; await p.fill('#ans', textOf(`1:${a + c.i}`)); return act('submit'); }
  if (c.step === 'read') return act('skip'); if (c.step === 'part' || c.step === 'blank1') return tiles();
  if (c.step === 'blank2' || c.step === 'drill') { for (const [i, k] of c.q.blanks.entries()) if (!c.q.ok[i]) await p.fill('#b' + i, wordsOf(c.v)[k]); return act('submit'); }
  await p.fill('#ans', textOf(c.v)); return act('submit'); }
// 버튼을 뺀 '한 절씩' 화면을 저장 기록으로 연다(예전 기록·복습에서 쓰는 화면)
const auto = async () => { const st = await state(); st.view = 'auto'; st.tab = 'learn'; st.rev += 5; const raw = pack(st); await p.evaluate(r => { localStorage.clear(); localStorage['dambi.save.A'] = r; }, raw); await kill(); };
const until = async f => { for (let i = 0; i < 200; i++) { const s = await state(); if (f(s)) return s; await step(); } throw Error('멈춤'); };

p.setDefaultTimeout(6000); await p.goto(URL_); await p.waitForSelector('#oname'); await shot('01-onboarding');
await p.fill('#oname', '하늘'); await p.locator('[data-a=begin]').click(); await p.waitForTimeout(400);
assert.match(await p.locator('.who').innerText(), /하늘왕국/); await shot('30-pick');
// 범위 학습: 여러 장을 골라 펼쳐 보기 → 빈칸·초성 → 쓰기 채점
await p.locator('[data-a=pickch][data-c="2"]').click(); await p.locator('[data-a=pickch][data-c="3"]').click(); await shot('31-pick3'); await p.locator('[data-a=study]').click(); assert.equal(await p.locator('.sv').count(), 20); { const n = await p.evaluate(() => { const b = document.querySelector('.panel>.body').getBoundingClientRect().bottom; return [...document.querySelectorAll('.sv')].filter(x => x.getBoundingClientRect().bottom <= b).length; }); assert.ok(n >= 3, `한 화면에 ${n}절`); console.log('한 화면에 온전히 보이는 절:', n); } await shot('32-studyread');
await p.locator('.foot [data-a=studych]').click(); assert.equal(await p.locator('.sv').count(), 29); await p.locator('[data-a=pickview]').first().click(); await p.locator('[data-a=pickch][data-c="2"]').click(); await p.locator('[data-a=pickch][data-c="3"]').click();
await p.selectOption('#pb', '5'); await p.locator('[data-a=study]').click(); assert.equal(await p.locator('.sv').count(), 5); await p.locator('[data-a=studydone]').click(); await p.locator('.hole').first().click(); assert.equal(await p.locator('.hole.on').count(), 1); const hn = await p.locator('.hole').count(); await p.waitForTimeout(1500); await shot('33-blank'); await kill(); assert.equal(await p.locator('.hole.on').count(), 1, '연 빈칸 복원'); assert.equal(await p.locator('.hole').count(), hn);
await p.locator('[data-a=studydone]').click(); await p.locator('.sv').first().click(); assert.equal(await p.locator('.hid').count(), 4); await shot('34-cho'); await p.locator('[data-a=studydone]').click();
const five = [1, 2, 3, 4, 5].map(i => textOf('1:' + i)).join(' '); await p.fill('#stext', '예수 그리'); await kill(); assert.equal(await p.inputValue('#stext'), '예수 그리', '범위 답안 복원'); await shot('35-write');
await p.fill('#stext', five.replace('듣는 ', '')); await p.locator('[data-a=studysubmit]').click(); assert.match(await p.locator('.res').innerText(), /5절 중 4절/); await p.waitForTimeout(1500); assert.match(await p.locator('#gift').innerText(), /새 칭호\s*믿음이 자라나는 자/); await shot('36-writeresult');
// 선물: 자동 지급·칭호 고르기·아이템 놓기
{ const st = await state(); assert.ok(st.gifts.t2 && st.gifts.memo1); assert.equal(st.level, 3); assert.equal(await p.locator('#deco .ic').count(), 1); await p.locator('[data-a=pickview]').first().click(); await p.waitForTimeout(300); await shot('40-pickgift'); await p.locator('.who').click(); await p.waitForTimeout(200); await shot('41-gifts'); await p.locator('[data-a=wear][data-id=t1]').click(); await p.locator('[data-a=place][data-id=i3]').click(); assert.equal(await p.locator('#deco .ic').count(), 0); await p.locator('[data-a=place][data-id=i3]').click(); await p.locator('.sheet [data-a=close]').click(); await kill(); assert.match(await p.locator('.who').innerText(), /말씀의 씨앗이 심긴 자/); assert.equal(await p.locator('#deco .ic').count(), 1); await p.locator('[data-a=study]').click();
  const hi = await state(); hi.level = 21; hi.exp = 5600; hi.gifts = null; hi.title = hi.deco = null; hi.rev += 9; const [c3, z] = await mk('iPhone 13'); await z.goto(URL_); await z.evaluate(r => { localStorage['dambi.save.A'] = r; }, pack({ ...hi, view: 'pick' })); await z.reload(); await z.waitForTimeout(700); assert.match(await z.locator('#gift').innerText(), /개를 받았어요/); if (DIR) await z.screenshot({ path: `${DIR}/42-lv21.png` }); await z.waitForTimeout(2200); if (DIR) await z.screenshot({ path: `${DIR}/43-lv21.png` }); await z.locator('.lv').click(); await z.locator('.items').first().scrollIntoViewIfNeeded(); if (DIR) await z.screenshot({ path: `${DIR}/44-gifts21.png` }); await c3.close(); }
await p.locator('[data-a=go][data-id="1:3"]').click(); for (let i = 0; i < 60 && (await state()).view === 'auto'; i++) await step(); assert.match(await p.locator('.res').innerText(), /5절 중 4절/, '한 절 연습 뒤 결과로 복귀');
// 여기부터 '한 절씩' 학습: 새 기록으로
await p.goto(URL_ + 'manifest.webmanifest'); await p.evaluate(() => { localStorage.clear(); return new Promise(r => { const d = indexedDB.deleteDatabase('dambi'); d.onsuccess = d.onerror = d.onblocked = r; }); }); await kill(); await p.waitForSelector('#oname'); await p.fill('#oname', '하늘'); await p.locator('[data-a=begin]').click();
await auto(); await p.locator('[data-a=start]').click(); await p.waitForTimeout(1500); await shot('02-read');
let s = await until(s => s.cur.step === 'part' && s.cur.phase === 'q'); await p.waitForTimeout(1600); await shot('03-part');
await until(s => s.cur.step === 'cho' && s.cur.phase === 'q'); await shot('06-cho');
await p.fill('#ans', '예수 그리스도의 계시'); await kill(); assert.equal(await p.inputValue('#ans'), '예수 그리스도의 계시', '작성 중 답변 복원');
await p.fill('#ans', textOf('1:1').replace('반드시 ', '').replace('천사를', '천사가').replace('그 종들에게', '종들에게 그')); await act('submit'); await p.waitForTimeout(700); await shot('07-wrong');
s = await state(); const e0 = s.exp; assert.equal(s.cur.phase, 'ng'); await kill(); assert.equal((await state()).cur.phase, 'ng'); await act('next');
await p.fill('#ans', textOf('1:1')); await act('submit'); s = await state(); assert.equal(s.cur.phase, 'ok'); assert.ok(s.exp > e0); const e1 = s.exp; await p.waitForTimeout(500); await shot('09-clear');
await kill(); assert.equal((await state()).exp, e1, '성공 직후 종료해도 경험치 1회'); assert.equal(await p.locator('#sign').count(), 0);
await until(s => !s.cur); await p.waitForTimeout(400); s = await state(); assert.ok(s.today.done); await shot('12-home');
await p.locator('[data-k=map]').click(); await p.selectOption('#la', '1'); await p.selectOption('#lb', '2'); await p.locator('[data-a=range]').click();
s = await until(s => s.cur?.kind === 'link' && s.cur.i === 1 && s.cur.phase === 'q'); await p.fill('#ans', '요한은 하나님의'); await kill(); s = await state(); assert.equal(s.cur.i, 1); assert.equal(await p.inputValue('#ans'), '요한은 하나님의', '연결 암송 위치 복원'); await shot('10-link');
await until(s => s.cur?.phase === 'done'); await act('next'); await p.waitForTimeout(300); assert.equal((await state()).cur, null);
await p.locator('[data-k=review]').click(); await shot('13-review'); await p.locator('[data-k=map]').click(); await p.waitForTimeout(200); await shot('14-map');
await p.locator('#panel>.body').evaluate(e => e.scrollTop = 1e4); await shot('15-map2'); await p.locator('#panel>.body').evaluate(e => e.scrollTop = 0);
await p.locator('[data-a=verse][data-id="1:1"]').click(); await shot('16-verse'); await p.locator('[data-a=close]').click();
await p.locator('[data-a=settings]').click(); await shot('17-settings'); { const m = await p.evaluate(() => innerHeight - document.querySelector('.sheet').getBoundingClientRect().bottom); assert.ok(m >= 0, '팝업이 화면 안에 있음'); } assert.equal(await p.getByText('목표 기간').count(), 0); await p.locator('[data-a=copy]').click(); const bk = await p.inputValue('#bt'); assert.equal(unpack(bk).name, '하늘'); await p.locator('[data-a=saveset]').click(); assert.equal((await state()).today.quota, 2);
// 장 시험: 쓰다가 강제 종료 → 그대로 복원 → 제출 → 결과 유지
await p.locator('.tabs [data-k=exam]').click(); await shot('20-examlist'); await p.locator('[data-a=exam][data-c="1"]').click(); const T1 = Array.from({ length: 20 }, (_, i) => textOf(`1:${i + 1}`));
await p.fill('#paper', T1.slice(0, 4).join(' ')); await shot('21-exampaper'); await kill(); assert.equal(await p.inputValue('#paper'), T1.slice(0, 4).join(' '), '시험 답안 복원');
await p.fill('#paper', T1.slice(0, 18).join(' ').replace('듣는 ', '').replace('성령에', '성령을')); await p.locator('[data-a=submitexam]').click(); await p.waitForTimeout(100); if (await p.locator('#paper').count()) await p.locator('[data-a=submitexam]').click(); await p.waitForTimeout(400); await shot('22-examresult');
assert.equal((await state()).papers[1].res.ok, 16); await kill(); assert.match(await p.locator('.res').innerText(), /20절 중 16절/);
assert.equal(await p.locator('.marks button').count(), 4); assert.match(await p.locator('#ev3').innerText(), /빠짐/); assert.match(await p.locator('#ev10 .mine').innerText(), /성령을/); await p.locator('[data-a=jump][data-v="10"]').click(); await p.waitForTimeout(700); await shot('27-jump');
await p.locator('[data-a=newexam]').click(); await p.locator('[data-a=past]').click(); assert.match(await p.locator('.res').innerText(), /지난 시험.*16절/); await p.locator('.foot [data-a=past]').click(); await p.fill('#paper', T1.join('\n')); await p.locator('[data-a=submitexam]').click(); await p.waitForTimeout(500); await shot('23-evolve'); assert.equal((await state()).stage, 1); await p.locator('[data-a=close]').click(); await p.waitForTimeout(1500); await shot('24-exampass');
await p.locator('[data-k=learn]').click(); if (await p.locator('[data-a=pickview]').first().count()) await p.locator('[data-a=pickview]').first().click(); await shot('25-home-stage2');
// 백업 복원: 기록을 지운 새 기기에서
await p.locator('[data-a=settings]').click(); await p.locator('[data-a=import]').click(); await p.fill('#bt', '깨진 글자'); await p.locator('[data-a=doimport]').click(); assert.match(await p.locator('#bmsg').innerText(), /그대로/); await p.fill('#bt', bk); await p.locator('[data-a=doimport]').click(); await p.locator('[data-a=doimport]').click(); assert.equal((await state()).exp, unpack(bk).exp);
// localStorage가 통째로 사라져도 IndexedDB 사본으로 복구
await p.waitForTimeout(700); const before = (await state()).exp; await p.evaluate(() => localStorage.clear()); await kill(); assert.equal((await state()).exp, before, 'IndexedDB 복구');
// 오프라인
await p.evaluate(() => navigator.serviceWorker.ready.then(() => 1)); await p.waitForTimeout(500); await ctx.setOffline(true); await p.reload(); await p.waitForSelector('.who'); assert.match(await p.locator('.who').innerText(), /하늘왕국/);
assert.ok(await p.evaluate(() => document.fonts.ready.then(() => document.fonts.check('16px Jua')))); await ctx.setOffline(false);
// 화면 크기별: 가로 넘침·버튼 가림 없음
// 한 장 전체를 쓰면 틀려도 클리어, 다음 장으로
{ const { CHAPTERS } = await import('../data/revelation.krv.js'); const [c5, w] = await mk('iPhone SE'); await w.goto(URL_); await w.fill('#oname', '하늘'); await w.locator('[data-a=begin]').click();
  await w.evaluate(async t => { const { Store } = await import('./js/store.js'), R = await import('./js/engine/study.js'); const st = new Store(), x = await st.load(); R.choose(x, 1, 1, 20, 'write'); R.write(x, t); R.submit(x); x.tab = 'learn'; x.view = 'study'; st.save(x); await st.idbPut(); }, CHAPTERS[0].slice(0, 19).join(' '));
  const pg = await c5.newPage(); await w.close(); await pg.goto(URL_); await pg.getByText('1장 클리어!').waitFor(); await pg.screenshot({ path: (DIR || '/tmp') + '/50-clear.png' });
  assert.ok(await pg.evaluate(() => [...document.querySelectorAll('.steps .btn')].every(b => b.scrollWidth <= b.clientWidth && b.getBoundingClientRect().right <= innerWidth)), '결과 버튼 잘림');
  await pg.locator('[data-a=nextchap]').click(); // 아래에서 저장까지 확인
  await pg.getByText(/2장/).first().waitFor(); await pg.reload(); assert.ok(await pg.evaluate(async () => { const { Store } = await import('./js/store.js'); const x = await new Store().load(); return x.cleared[1] && x.study.a === 1; })); await c5.close(); }
// 쓰기를 마친 뒤 '다음으로': 고른 다음 장 → 없으면 이어지는 구간
{ const { CHAPTERS } = await import('../data/revelation.krv.js');
  await Promise.all([[[1], 1, 5, 'pick 1 1 6-10'], [[1], 16, 20, 'pick 2 2 1-5'], [[1, 3], 1, 20, 'study 1,3 3'], [[22], 17, 21, null]].map(async ([chs, a, z, want]) => {
    const [c, w] = await mk('iPhone SE'); await w.goto(URL_); await w.fill('#oname', '하늘'); await w.locator('[data-a=begin]').click();
    await w.evaluate(async ([chs, a, z, t]) => { const { Store } = await import('./js/store.js'), R = await import('./js/engine/study.js'); const st = new Store(), x = await st.load(); R.choose(x, chs[0], a, z, 'write'); chs.slice(1).forEach(k => R.toggle(x, k)); R.write(x, t); R.submit(x); x.tab = 'learn'; x.view = 'study'; st.save(x); await st.idbPut(); }, [chs, a, z, CHAPTERS[chs[0] - 1].slice(a - 1, z).join(' ')]);
    const p = await c.newPage(); await w.close(); await p.goto(URL_); await p.locator('.steps').waitFor(); const nb = p.locator('[data-a=nextchap]');
    if (!want) assert.equal(await nb.count(), 0); else { await nb.click(); const got = await p.evaluate(async () => { const { Store } = await import('./js/store.js'); const s = await new Store().load(), t = s.study; return `${s.view} ${t.chs} ${t.at}` + (t.chs.length === 1 ? ` ${t.a}-${t.b}` : ''); }); assert.equal(got, want); }
    await c.close(); })); }
// 만렙 미리보기: 숨은 동작으로만 열리고 진짜 기록은 한 글자도 바뀌지 않음
{ const [c, w] = await mk('iPhone SE'); await w.goto(URL_); await w.fill('#oname', '하늘'); await w.locator('[data-a=begin]').click();
  const raw = () => w.evaluate(async () => { const { Store } = await import('./js/store.js'); const s = await new Store().load(); return JSON.stringify([s.level, s.exp, s.stage, s.verses, s.exams, s.days, s.gifts, s.name]); }), before = await raw(), shot = n => DIR ? w.screenshot({ path: `${DIR}/${n}.png` }) : null;
  await w.locator('[data-a=settings]').click(); const v = w.locator('[data-a=ver]'); for (let i = 0; i < 6; i++) await v.click(); assert.ok(await w.locator('#peek').isHidden()); await v.click(); await w.locator('#peek').waitFor();
  const ls = () => w.evaluate(() => JSON.stringify({ ...localStorage })), l0 = await ls();
  await w.waitForTimeout(400); await shot('60-max'); assert.match(await w.locator('.who').innerText(), /인 맞은 자/); await w.locator('.who').click(); await shot('61-maxgifts'); assert.equal(await w.locator('.sheet .lock').count(), 0); 
  assert.equal(await w.locator('.grow button').count(), 6); for (let i = 0; i < 6; i++) { await w.locator('.grow button').nth(i).click(); await w.waitForTimeout(150); await shot('65-look' + i); assert.ok(await w.locator('.look .dambi').evaluate(e => e.naturalWidth > 0)); await w.getByRole('button', { name: '돌아가기' }).click(); }
  await w.locator('.grow button').first().click(); assert.ok(await w.getByRole('button', { name: '이전' }).isDisabled()); await w.getByRole('button', { name: '다음', exact: true }).click(); await w.locator('.lookbar h2', { hasText: '새싹' }).waitFor(); await w.getByRole('button', { name: '돌아가기' }).click();
  await w.locator('.sheet [data-a=place]').first().click(); await w.locator('.sheet [data-a=close]').click();
  await w.locator('#tabs button').nth(3).click(); await shot('62-maxmap'); await w.locator('#tabs button').nth(2).click(); await shot('63-maxexam'); await w.locator('#tabs button').nth(1).click(); await shot('64-maxreview');
  await w.locator('[data-a=settings]').click(); assert.equal(await w.locator('[data-a=import]').count(), 0); await w.locator('[data-a=saveset]').click(); await w.waitForTimeout(5200);
  assert.equal(await ls(), l0, '미리보기 중 저장됨'); await w.locator('[data-a=endpeek]').click(); assert.ok(await w.locator('#peek').isHidden()); assert.match(await w.locator('.who').innerText(), /말씀의 씨앗이 심긴 자/); assert.equal(await raw(), before);
  await w.locator('.who').click(); assert.equal(await w.locator('.grow button').count(), 1, '아직 못 얻은 모습은 눌리지 않음'); await w.locator('.sheet [data-a=close]').click();
  await w.locator('[data-a=settings]').click(); for (let i = 0; i < 7; i++) await w.locator('[data-a=ver]').click(); await w.locator('#peek').waitFor(); await w.reload(); await w.locator('.who').waitFor(); assert.match(await w.locator('.who').innerText(), /말씀의 씨앗이 심긴 자/); assert.equal(await raw(), before); await c.close(); }
// 초기화: '초기화'라고 써야만 지워지고, 두 칸과 사본 어디에서도 되살아나지 않으며, 백업으로는 되살릴 수 있음
{ const { CHAPTERS } = await import('../data/revelation.krv.js'); const [c, w0] = await mk('iPhone SE'); await w0.goto(URL_); await w0.fill('#oname', '하늘'); await w0.locator('[data-a=begin]').click();
  await w0.evaluate(async t => { const { Store } = await import('./js/store.js'), R = await import('./js/engine/study.js'); const st = new Store(), x = await st.load(); R.choose(x, 1, 1, 5, 'write'); R.write(x, t); R.submit(x); x.view = 'pick'; st.save(x); st.save(x); await st.idbPut(); }, CHAPTERS[0].slice(0, 5).join(' '));
  const w = await c.newPage(); await w0.close(); await w.goto(URL_); await w.locator('.who').waitFor(); await w.waitForTimeout(600);
  const get = () => w.evaluate(async () => { const { Store, unpack } = await import('./js/store.js'); const st = new Store(), f = x => x && [x.name, x.exp, Object.keys(x.verses).length]; return JSON.stringify([f(unpack(localStorage['dambi.save.A'])), f(unpack(localStorage['dambi.save.B'])), f(await st.idbGet())]); });
  const before = await get(); assert.match(before, /하늘/); await w.locator('[data-a=settings]').click(); await w.locator('[data-a=reset]').click(); await w.locator('.sheet [data-a=copy]').click(); const bk = await w.locator('#bt').inputValue();
  const go = w.locator('#rgo'); assert.ok(await go.isDisabled()); await w.fill('#rword', '초기'); assert.ok(await go.isDisabled()); if (DIR) await w.screenshot({ path: DIR + '/70-reset.png' }); await w.locator('.sheet [data-a=close]').click(); assert.equal((await get()).includes('하늘'), true);
  await w.locator('[data-a=settings]').click(); if (DIR) { await w.locator('[data-a=reset]').scrollIntoViewIfNeeded(); await w.screenshot({ path: DIR + '/71-set.png' }); } await w.locator('[data-a=reset]').click(); await w.fill('#rword', '초기화'); await go.click(); await w.locator('#oname').waitFor();
  assert.equal(await get(), '[["",0,0],["",0,0],["",0,0]]'); await w.reload(); await w.locator('#oname').waitFor(); await w.fill('#oname', '새이름'); await w.locator('[data-a=begin]').click(); assert.match(await w.locator('.who').innerText(), /새이름/); assert.match(await w.locator('.top').innerText(), /LV\s*1/);
  await w.locator('[data-a=settings]').click(); await w.locator('[data-a=import]').click(); await w.fill('#bt', bk); await w.getByRole('button', { name: '확인하기' }).click(); await w.getByRole('button', { name: '바꾸기' }).click(); assert.match(await w.locator('.who').innerText(), /하늘/); await c.close(); }
// 모든 칭호가 좁은 화면에서도 잘리지 않음
{ const { LEVELS } = await import('../js/engine/rewards.js'); const [c4, w] = await mk('iPhone SE'); await w.goto(URL_); await w.fill('#oname', '하늘'); await w.locator('[data-a=begin]').click(); for (const x of LEVELS.filter(x => x.kind === 'title')) assert.ok(await w.evaluate(n => { const e = document.querySelector('.who small'); e.lastChild.textContent = n; return e.scrollWidth <= e.clientWidth; }, x.name), x.name); await c4.close(); }
for (const [d, h] of [['iPhone SE'], ['Galaxy S9+'], ['Pixel 7'], ['iPhone 13 Pro Max'], ['iPhone SE', 260]]) { const [c2, q] = await mk(d); await q.goto(URL_); await q.fill('#oname', '가'.repeat(10)); await q.locator('[data-a=begin]').click(); if (h) { await q.evaluate(raw => { localStorage.clear(); localStorage['dambi.save.A'] = raw; }, bk); }
  const o = await q.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, btn: innerHeight - document.querySelector('.foot').getBoundingClientRect().bottom, ch: document.querySelector('.dambi').getBoundingClientRect().height })); assert.ok(o.over <= 0 && o.btn >= 0 && o.ch > 45, d + JSON.stringify(o)); if (DIR) await q.screenshot({ path: `${DIR}/size-${d.replace(/\W/g, '')}.png` }); await c2.close(); }
// 키보드가 올라온 상황(높이 330px, 입력 중)
await p.locator('.tabs [data-k=learn]').click(); await auto(); await p.locator('[data-a=weak],[data-a=start]').first().click(); await until(s => s.cur.step === 'blank2' || s.cur.step === 'recite'); await until(s => s.cur.step === 'recite' && s.cur.phase === 'q'); await p.locator('#ans').tap(); await p.setViewportSize({ width: 390, height: 370 }); await p.waitForTimeout(700); await shot('18-keyboard');
const k = await p.evaluate(() => { const r = x => document.querySelector(x).getBoundingClientRect(); return { b: r('.foot').bottom, h: innerHeight, a: r('#ans').height, c: r('.dambi').height }; }); assert.ok(k.b <= k.h && k.c > 50, JSON.stringify(k));
await p.locator('#ans').evaluate(e => e.blur()); await p.waitForTimeout(150); await p.locator('[data-k=exam]').click(); if (await p.locator('[data-a=examlist]').count()) await p.locator('[data-a=examlist]').click(); await p.locator('[data-a=exam][data-c="2"]').click(); await p.locator('#paper').tap(); await p.waitForTimeout(500); await shot('26-examkeyboard');
assert.deepEqual(errs, []); console.log('E2E 통과'); await b.close();
