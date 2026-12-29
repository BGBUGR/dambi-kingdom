import { VERSION, STAGES, OPEN_CHAPTERS, DAY } from './config.js';
import * as T from './engine/text.js';
import * as ST from './engine/state.js';
import * as S from './engine/session.js';
import { Store, pack, unpack } from './store.js';
import * as X from './engine/exam.js';
import * as R from './engine/study.js';
import * as G from './engine/rewards.js';
import { maxState } from './engine/preview.js';
import { CHARACTER, BACKGROUND, icon } from '../assets/config.js';
import { speak, stop, canSpeak } from './sound.js';
import * as cloud from './cloud.js';
import { LINES } from './lines.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const app = $('app'), panel = $('panel'), store = new Store();
let s, tab = 'learn', touched = Date.now(), shownStage = -1, voiceOn = -1, past = false, shownDue = 0;
const now = () => Date.now();
const pick = a => a[Math.floor(Math.random() * a.length)];
const mmss = sec => sec >= 3600 ? `${Math.floor(sec / 3600)}시간 ${Math.round(sec % 3600 / 60)}분` : `${Math.floor(sec / 60)}분`;
let real = null, taps = 0; // real: 만렙 미리보기 동안 치워 둔 진짜 기록. 미리보기 중에는 아무것도 저장하지 않는다
const save = () => { if (real) return; const got = s.name ? G.sync(s, now()) : []; if (!store.save(s) && !save.warned) { save.warned = true; note('기기 저장 공간을 쓸 수 없어요. 설정에서 백업해 주세요!'); } if (got.length) gift(got); };

/* ───── 캐릭터 연출 ───── */
/** 시험 칸에는 담비가 없으므로 꼭 필요한 안내는 제출 버튼 위에도 적는다 */
function note(t) { say(t); const e = $('emsg'); if (e) { e.hidden = false; e.textContent = t; } }
function say(t) { $('bubble').textContent = t; }
const isNight = () => { const h = new Date().getHours(); return h >= 21 || h < 6; };
/** 담비의 짧은 반응: hop(정답) · nod(오답) · 끝나면 잔잔한 숨쉬기로 돌아간다 */
function move(m) { const c = $('char'); c.classList.remove('hop', 'nod', 'party'); void c.offsetWidth; c.classList.add(m); }
function fx(text, stars) {
  const f = $('fx');
  if (text) { const e = document.createElement('span'); e.textContent = text; f.append(e); setTimeout(() => e.remove(), 1400); }
  for (let i = 0; i < (stars || 0); i++) { const e = document.createElement('i'), a = i / stars * 6.28; e.style.setProperty('--x', Math.cos(a) * 110 + 'px'); e.style.setProperty('--y', Math.sin(a) * 70 - 20 + 'px'); f.append(e); setTimeout(() => e.remove(), 950); }
}
function react(ev) {
  const has = t => ev.find(e => e.type === t);
  const xp = ev.filter(e => e.type === 'exp').reduce((a, e) => a + e.amount, 0);
  if (xp) fx(`+${xp} EXP`);
  if (has('evolve')) { say(pick(LINES.chapter)); return evolveModal(has('evolve').stage); }
  if (has('boss')) { move('party'); fx('', 14); return say(pick(LINES.chapter)); }
  if (has('level')) { move('party'); fx('', 10); return say(`레벨 ${has('level').level}! ${pick(LINES.ok)}`); }
  if (has('daily')) { move('party'); fx('', 10); return say(pick(LINES.done)); }
  if (has('clear') || has('linkok') || has('long')) { move('hop'); fx('', 8); return say(has('long') ? '오래 기억하고 있었구나!' : pick(LINES.ok)); }
  if (has('correct')) { move('hop'); return say(pick(LINES.ok)); }
  if (has('wrong')) { move('nod'); return say(pick(LINES.ng)); }
}
function evolveModal(g) {
  modal(`<div class="center"><h2>담비가 성장했어요!</h2>${CHARACTER.render(STAGES[g].id)}<p style="font-size:21px">${esc(STAGES[g].name)}</p><p class="small">장 시험을 통과한 만큼 열리는 단계예요.</p></div><div class="foot"><button class="btn" data-a="close">같이 가자!</button></div>`);
}

/* ───── 선물: 받는 순간 바로 적용되고, 위쪽에 잠깐 알려 준다 ───── */
const giftQ = []; let giftOn = false;
const WHAT = { title: '새 칭호', item: '새 아이템', stamp: '도장' };
function gift(got) {
  chrome();
  // 예전 기록을 처음 열 때만 한꺼번에 묶고, 평소에는 무엇을 받았는지 하나씩(같은 도장은 가장 큰 것만) 보여 준다
  if (got.length > 8) giftQ.push(`${icon('trophy')}<span><small>그동안 모은 선물</small>${got.length}개를 받았어요!</span>`);
  else giftQ.push(...got.filter((x, i) => x.kind !== 'stamp' || !got.slice(i + 1).some(y => y.icon === x.icon && y.kind === 'stamp')).map(x => `${icon(x.icon || 'crown')}<span><small>${WHAT[x.kind]}</small>${esc(x.name)}</span>`));
  if (!giftOn) nextGift();
}
function nextGift() {
  const e = $('gift'), h = giftQ.shift(); giftOn = !!h; e.hidden = !h; if (!h) return;
  e.innerHTML = h; e.classList.remove('in'); void e.offsetWidth; e.classList.add('in'); setTimeout(nextGift, 2300);
}
/** 지나온 담비 모습을 배경과 함께 크게 본다. 보기만 하고 지금 모습은 바뀌지 않는다 */
function lookModal(i) {
  const g = STAGES[i]; if (!g || i > s.stage) return;
  const go = (k, t) => `<button class="tool" data-a="look" data-i="${k}" ${STAGES[k] && k <= s.stage ? '' : 'disabled'}>${t}</button>`;
  modal(`<div class="look" style="background-image:url('${BACKGROUND[g.id]}')">${CHARACTER.render(g.id)}</div><div class="lookbar">${go(i - 1, '이전')}<div class="center"><h2>${esc(g.name)}</h2><p class="small">${i ? `장 시험 ${g.exam}장 통과` : '처음 만난 담비'}</p></div>${go(i + 1, '다음')}</div><div class="foot"><button class="btn" data-a="gifts">돌아가기</button></div>`);
}
function giftsModal() {
  const n = G.nextLevel(s), use = G.titleOf(s), on = G.placed(s), all = G.stamps(s).filter(x => G.has(s, x.id)), k = $('modal').querySelector('.sheet>div')?.scrollTop || 0;
  modal(`<h2>내 보물</h2>${n ? `<p class="small">레벨 ${n.lv} 선물: ${WHAT[n.kind]} ‘${esc(n.name)}’ · 경험치 ${n.left} 남음</p>` : '<p class="small">레벨 선물을 모두 모았어요!</p>'}
  <h3>담비 성장</h3><p class="small">${STAGES[s.stage + 1] ? `장 시험을 통과하면 자라요. 다음 ‘${esc(STAGES[s.stage + 1].name)}’까지 ${ST.counts(s).exam} / ${STAGES[s.stage + 1].exam}장` : '담비가 끝까지 자랐어요!'} 누르면 크게 볼 수 있어요.</p><div class="items grow">${STAGES.map((g, i) => `<${i > s.stage ? 'div class="lock"' : `button data-a="look" data-i="${i}" class="${i === s.stage ? 'now' : ''}"`} ${i === s.stage ? 'aria-current="true"' : ''}>${CHARACTER.render(g.id)}<small>${esc(g.name)}</small><small>${i > s.stage ? `시험 ${g.exam}장 통과` : i === s.stage ? '지금' : '달성'}</small></${i > s.stage ? 'div' : 'button'}>`).join('')}</div>
  <h3>칭호</h3><div class="tags">${G.mine(s, 'title').map(x => `<button class="tool" data-a="wear" data-id="${x.id}" aria-pressed="${x.name === use}">${esc(x.name)}</button>`).join('')}</div>
  <h3>아이템</h3><p class="small">누르면 담비 옆에 놓아요. 세 개까지 놓을 수 있어요.</p><div class="items">${G.LEVELS.filter(x => x.kind === 'item').map(x => G.has(s, x.id) ? `<button data-a="place" data-id="${x.id}" aria-pressed="${on.includes(x.id)}">${icon(x.icon)}<small>${esc(x.name)}</small></button>` : `<div class="lock">${icon(x.icon)}<small>레벨 ${x.lv}</small></div>`).join('')}</div>
  <h3>도장 ${all.length}개</h3>${G.nextStamps(s).map(x => `<div class="row"><span>${icon(x.icon)} ${x.name}</span><span>${x.now} / ${x.at}</span></div>`).join('')}<div class="items">${all.reverse().map(x => `<div>${icon(x.icon)}<small>${x.name}</small></div>`).join('')}</div>
  <div class="foot"><button class="btn" data-a="close">닫기</button></div>`);
  $('modal').querySelector('.sheet>div').scrollTop = k;
}

/* ───── 공통 화면 ───── */
const LV = ['미학습', '학습 중', '부분 암기', '무힌트 성공', '장기 기억'], MARK = ['·', '…', '◐', '✓', '★'];
function chrome() {
  const t = now(), a = ST.expFor(s.level), b = ST.expFor(s.level + 1), st = STAGES[s.stage];
  $('top').innerHTML = `<button class="lv m${Math.min(6, Math.floor(s.level / 5))}" data-a="gifts" aria-label="레벨 ${s.level}, 내 보물 보기"><span><small>LV</small>${s.level}</span></button><button class="who" data-a="gifts"><small>${icon(st.icon)}${esc(G.titleOf(s))}</small>${esc(s.name)}왕국</button><div class="xp"><span><i style="width:${(s.exp - a) / (b - a) * 100}%"></i></span><b>${s.exp - a} / ${b - a}</b></div><div class="streak">${icon('flame')}${ST.streak(s, t)}일</div><button class="gear" data-a="settings" aria-label="설정">${icon('settings')}</button>`;
  const due = S.dueReviews(s, t).length;
  $('tabs').innerHTML = [['learn', '학습', 'bible'], ['review', '복습', 'review-books'], ['exam', '시험', 'recitation-test'], ['map', '전체 진도', 'castle']].map(([k, n, g]) => `<button data-a="tab" data-k="${k}" aria-selected="${tab === k}">${icon(g)}${n}${k === 'review' && due ? `<em>${due}</em>` : ''}</button>`).join('');
  if (shownStage !== s.stage) { shownStage = s.stage; $('char').innerHTML = CHARACTER.render(st.id); $('bg').style.backgroundImage = `url("${BACKGROUND[st.id]}")`; }
  const deco = G.placed(s).map(id => icon(G.byId[id].icon)).join(''); if ($('deco').innerHTML !== deco) $('deco').innerHTML = deco;
  app.classList.toggle('is-night', isNight());
}
function render(keep) {
  const sc = keep && panel.querySelector('.body')?.scrollTop;
  const learn = tab !== 'learn' ? '' : s.view === 'auto' ? 'auto' : s.view === 'study' && s.study?.chs.length ? 'study' : 'pick';
  app.classList.toggle('study', learn === 'study');
  app.classList.toggle('paper', learn === 'study' || tab === 'exam' && !!s.examView && !X.paper(s, s.examView).res && !past);
  app.classList.toggle('long', tab === 'map' || tab === 'exam' || learn === 'pick' || (learn === 'auto' && !!s.cur && (s.cur.kind === 'link' || ['cho', 'recite'].includes(s.cur.step))));
  app.classList.toggle('exam', tab === 'exam'); app.classList.toggle('map', tab === 'map');
  chrome();
  panel.innerHTML = learn === 'pick' ? viewPick() : learn === 'study' ? viewStudy() : learn ? (s.cur ? (s.cur.kind === 'link' ? viewLink() : viewVerse()) : viewHome()) : tab === 'review' ? viewReview() : tab === 'exam' ? viewExam() : viewMap();
  const b = panel.querySelector('.body'); if (sc) b.scrollTop = sc;
}
const head = (chip, cls, ref, right = '') => `<div class="head"><span class="chip ${cls}">${chip}</span><span class="ref">${ref}</span><span class="dots">${right}</span></div>`;
const toPick = '<button class="tool" data-a="pickview">범위 고르기</button>';
const foot = h => `<div class="foot">${h}</div>`;
const listenBtn = ids => canSpeak() ? `<button class="tool" data-a="listen" data-ids="${ids}" aria-pressed="${voiceOn >= 0}">${voiceOn >= 0 ? '멈추기' : '듣기'}</button>` : '';
const box = (c, ph) => `<textarea class="ans" id="ans" placeholder="${ph}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" ${c.phase === 'q' ? '' : 'readonly'}>${esc(c.draft)}</textarea>`;
function hints(c, id) {
  const w = T.wordsOf(id);
  return (c.showCho ? `<p class="cho">${T.choseong(T.textOf(id))}</p>` : '') + (c.reveal ? `<p class="reveal">${esc(w.slice(Math.max(0, c.reveal - 3), c.reveal).join(' '))}</p>` : '');
}
const hintBtns = (c, cho = true) => `<div class="tools">${cho ? `<button class="tool" data-a="act" data-t="cho">초성 힌트</button>` : ''}<button class="tool" data-a="act" data-t="word">다음 단어 힌트</button></div>`;
function diff(g) {
  const ex = k => g.extras.filter(x => x.at === k).map(x => `<ins>${esc(x.text)}</ins> `).join('');
  const L = { miss: '빠진 단어', sub: '잘못 쓴 단어', move: '순서가 바뀐 구절' }, by = k => g.words.filter(x => x.st === k).map(x => x.w);
  const add = g.extras.filter(x => !x.moved).map(x => x.text);
  return `<div class="diff">${g.words.map((x, i) => ex(i) + (x.st === 'ok' ? esc(x.w) : `<span class="${x.st}">${esc(x.w)}${x.st === 'sub' ? `<del>${esc(x.typed)}</del>` : ''}</span>`)).join(' ')} ${ex(g.words.length)}</div>
  <div class="key">${Object.keys(L).filter(k => by(k).length).map(k => `<span>${L[k]}: <b>${esc(by(k).join(', '))}</b></span>`).join('')}${add.length ? `<span>더 쓴 말: <b>${esc(add.join(', '))}</b></span>` : ''}</div>`;
}

/* ───── 범위 학습: 공부할 장을 고르고 한 화면에 펼쳐 외운다 ───── */
const MODE = { read: '읽기', blank: '빈칸', cho: '초성', write: '쓰기' };
const modeTabs = (m, a) => `<div class="quick" role="group" aria-label="공부 방법">${R.MODES.map(k => `<button data-a="${a}" data-m="${k}" aria-pressed="${m === k}">${MODE[k]}</button>`).join('')}</div>`;
function viewPick() {
  const st = R.study(s), n = st.chs.length, one = n === 1 && st.chs[0], total = n === 1 ? st.b - st.a + 1 : st.chs.reduce((a, c) => a + T.chapterLen(c), 0);
  const opt = (from, N, sel) => Array.from({ length: N - from + 1 }, (_, i) => `<option ${from + i === sel ? 'selected' : ''}>${from + i}</option>`).join('');
  return `<div class="body" style="padding-top:10px">${store.ok ? '' : '<p class="warn">이 브라우저에서는 저장이 막혀 있어요. 사생활 보호 모드를 끄거나 설정에서 백업해 주세요.</p>'}<div class="wvh"><h2>공부할 장을 골라요</h2><span class="tip">${n ? `${n}개 장 · ${total}절` : '여러 장도 좋아요'}</span></div>
  <div class="chs">${Array.from({ length: 22 }, (_, i) => { const c = i + 1, N = T.chapterLen(c); let m = 0; for (let v = 1; v <= N; v++) if (s.verses[T.vid(c, v)]?.noHint) m++; return `<button data-a="pickch" data-c="${c}" aria-pressed="${st.chs.includes(c)}" aria-label="${c}장 ${N}절 중 ${m}절 암기">${c}<i><u style="width:${m / N * 100}%"></u></i></button>`; }).join('')}</div>
  ${one ? `<div class="pick" style="margin-top:12px">${one}장 <select id="pa" aria-label="시작 절">${opt(1, T.chapterLen(one), st.a)}</select>~<select id="pb" aria-label="끝 절">${opt(st.a, T.chapterLen(one), st.b)}</select>절</div>` : ''}
  ${modeTabs(st.mode, 'pickmode')}${(g => g ? `<button class="nextg" data-a="gifts">${icon(g.icon || 'crown')}<span>다음 선물: ${WHAT[g.kind]} ‘${esc(g.name)}’</span><b>EXP ${g.left} 남음</b></button>` : '')(G.nextLevel(s))}</div>` + foot(`<button class="btn" data-a="study">공부 시작</button>`);
}
function viewStudy() {
  const st = R.study(s), { c, a, b } = R.span(s), N = T.chapterLen(c), whole = a === 1 && b === N, m = st.mode, next = R.nextCh(s), list = R.ids(s);
  const hear = m === 'read' && canSpeak() ? `<button class="tool" data-a="listen" data-ids="${list.join()}" aria-pressed="${voiceOn >= 0}">${voiceOn >= 0 ? '멈추기' : '듣기'}</button>` : '';
  const where = st.chs.length > 1 ? `<div class="chips">${st.chs.map(x => `<button data-a="studych" data-c="${x}" aria-pressed="${x === c}">${x}장</button>`).join('')}</div>` : `<span class="ref">${whole ? `${c}장 전체` : `${c}장 ${a}~${b}절`}</span>`;
  const H = `<div class="head">${where}<span class="dots">${hear}<button class="tool" data-a="pickview">범위</button></span></div><div class="sbar">${modeTabs(m, 'studymode')}</div>`;
  const nextBtn = next ? `<button class="btn alt" data-a="studych" data-c="${next}">${next}장으로</button>` : '';
  if (m === 'write') {
    const p = R.draft(s), r = p.res;
    if (!r) return H + `<div class="body write"><textarea class="ans" id="stext" aria-label="${c}장 답안" placeholder="${a}절부터 ${b}절까지 이어서 써 보세요. 절 번호와 띄어쓰기는 채점하지 않아요." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">${esc(p.text)}</textarea></div>` + foot('<button class="btn" data-a="studysubmit">채점하기</button>');
    R.clear(s); // 한 장 전체를 채점했으면 점수와 상관없이 클리어
    return H + `<div class="body"><p class="res ${r.pass || whole ? 'good' : 'bad'}">${whole ? `${c}장 클리어! ` : ''}${r.pass ? `${r.n}절을 모두 정확하게 썼어요!` : `${r.pct}점 · ${r.n}절 중 ${r.ok}절 정확`}</p>${r.pass && whole && !s.exams[c] ? `<div class="tools" style="margin:0 0 8px"><button class="tool" data-a="exam" data-c="${c}">${c}장 시험 보기</button></div>` : ''}${marks(c, r)}</div>` +
      `<div class="foot steps three"><button class="btn alt" data-a="pickview">처음으로</button><button class="btn alt" data-a="rewrite">다시 쓰기</button>${b < N || c < 22 ? '<button class="btn" data-a="nextchap">다음으로</button>' : ''}</div>`;
  }
  const verse = id => {
    const v = T.parse(id)[1], w = T.wordsOf(id); let h;
    if (m === 'read') h = esc(T.textOf(id));
    else if (m === 'cho') h = st.open.includes(id) ? esc(T.textOf(id)) : `<span class="hid">${T.choseong(T.textOf(id))}</span>`;
    else { const bl = R.blanks(s, id); h = w.map((x, i) => !bl.includes(i) ? esc(x) : st.open.includes(`${id}:${i}`) ? `<button class="hole on" data-a="reveal" data-k="${id}:${i}">${esc(x)}</button>` : `<button class="hole" data-a="reveal" data-k="${id}:${i}" aria-label="빈칸 열기" style="width:${T.strip(x).length + .6}em"></button>`).join(' '); }
    return `<div class="sv" id="sv${v}" ${m === 'cho' ? `data-a="reveal" data-k="${id}" role="button" tabindex="0"` : ''}><b>${v}</b><p>${h}</p></div>`;
  };
  const tools = m === 'blank' ? `<div class="tools" style="margin:0 0 4px"><button class="tool" data-a="holes">빈칸 ${['더 많이', '더 많이', '적게'][st.lv]}</button><button class="tool" data-a="reseed">다른 빈칸</button></div>` : '';
  // 넘어가기 버튼은 말씀 끝에 두어 화면을 말씀으로 채운다
  return H + `<div class="body">${m === 'read' ? '' : `<p class="tip">${m === 'blank' ? '떠올린 다음 빈칸을 눌러 확인해요.' : '초성만 보고 외운 다음, 말씀을 눌러 확인해요.'}</p>`}${tools}${list.map(verse).join('')}${foot(`${nextBtn}<button class="btn" data-a="studydone">${m === 'read' ? '빈칸으로' : m === 'blank' ? '초성으로' : '쓰기로'} 넘어가기</button>`)}</div>`;
}

/* ───── 학습 패널 ───── */
const STEP = { read: '읽기·듣기', part: '부분 암기', blank1: '빈칸 채우기', blank2: '빈칸 쓰기', drill: '집중 연습', cho: '초성 암기', recite: '무힌트 암송' };
function viewVerse() {
  const c = s.cur, id = c.v, w = T.wordsOf(id), q = c.q, ok = c.phase === 'ok';
  const dots = c.kind === 'learn' ? c.plan.slice(0, S.MAX_STEPS).map((p, i) => { const at = c.plan.indexOf(c.step === 'drill' ? c.back : c.step); return `<i class="${i < at || (i === at && ok) ? 'done' : i === at ? 'on' : ''}"></i>`; }).join('') : c.early ? '자유 연습' : '복습';
  let body = '', f = '';
  const next = `<button class="btn" data-a="act" data-t="next">계속</button>`;
  if (c.step === 'read') {
    body = `<p class="verse">${esc(T.textOf(id))}</p><div class="tools">${listenBtn(id)}</div>`;
  } else if (c.step === 'part') {
    const seg = T.segments(id), done = seg.slice(0, ok ? seg.length : q.seg).flat();
    body = `<p class="tip">순서대로 눌러 이어 보세요 (${ok ? seg.length : q.seg + 1}/${seg.length})</p><p class="verse">${esc(done.join(' '))} ${ok ? '' : `<b style="font-weight:400;color:#1f6d9f">${esc(seg[q.seg].slice(0, q.picked).join(' '))}</b> <span class="slot cur">?</span>`}</p>` +
      (ok ? '' : `<div class="tiles">${q.tiles.map((x, i) => `<button class="tile" data-a="tile" data-i="${i}" ${q.used.includes(i) ? 'disabled' : ''}>${esc(seg[q.seg][x])}</button>`).join('')}</div>`);
    f = ok ? next : '';
  } else if (c.step === 'blank1') {
    let k = 0;
    body = `<p class="verse">${w.map((x, i) => { const b = q.blanks.indexOf(i); return b < 0 ? esc(x) : b < q.filled ? `<span class="slot full">${esc(x)}</span>` : `<span class="slot ${b === q.filled ? 'cur' : ''}">&nbsp;</span>`; }).join(' ')}</p>` +
      (ok ? '' : `<div class="tiles">${q.tiles.map((x, i) => `<button class="tile" data-a="tile" data-i="${i}" ${q.used.includes(i) ? 'disabled' : ''}>${esc(w[x])}</button>`).join('')}</div>`);
    f = ok ? next : '';
  } else if (c.step === 'blank2' || c.step === 'drill') {
    body = `<p class="tip">${c.step === 'drill' ? ok ? '좋아요! 잠시 뒤 복습에서 다시 만나요.' : '틀린 부분만 다시 써 보세요.' : '빈칸에 알맞은 말을 써 보세요.'}</p><p class="verse">${w.map((x, i) => { const b = q.blanks.indexOf(i); if (b < 0) return esc(x);
      const bad = q.show && !q.ok[b]; return `<span style="white-space:nowrap"><input class="bk ${ok && q.gave?.includes(b) ? 'bad' : ok || q.ok[b] ? 'good' : bad ? 'bad' : ''}" data-b="${b}" id="b${b}" aria-label="빈칸 ${b + 1}" style="width:${T.strip(x).length * 1.15 + 1}em" value="${esc(q.inputs[b])}" placeholder="${c.step === 'drill' || c.showCho ? T.choseong(T.strip(x)) : ''}" ${ok || q.ok[b] ? 'readonly' : ''} autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">${bad && !ok ? `<span class="fix">${esc(x)}</span>` : ''}</span>`; }).join(' ')}</p>${!ok && c.step === 'blank2' && !c.showCho ? '<div class="tools"><button class="tool" data-a="act" data-t="cho">초성 힌트</button></div>' : ''}`;
    f = ok ? next : '<button class="btn" data-a="act" data-t="submit">확인</button>';
  } else {
    if (c.phase === 'q') {
      const pv = T.prevOf(id);
      body = (c.step === 'cho' ? `<p class="cho">${T.choseong(T.textOf(id))}</p>` : c.cue === 'prev' && pv ? `<p class="cue"><small>${T.label(pv)} 다음 말씀은?</small>${esc(T.textOf(pv))}</p>` : '') +
        (c.step === 'cho' ? '' : hints(c, id)) + (c.step === 'cho' && c.reveal ? hints({ reveal: c.reveal }, id) : '') + box(c, c.step === 'cho' ? '초성을 보고 말씀을 써 보세요' : '말씀을 그대로 써 보세요 (띄어쓰기는 괜찮아요)') + hintBtns(c, c.step !== 'cho' && !c.showCho);
      f = '<button class="btn" data-a="act" data-t="submit">채점하기</button>';
    } else if (ok) {
      body = `<p class="res good">${c.step === 'cho' ? '초성만 보고 성공!' : c.graded === 'ng' ? '이번엔 정확해! 잠시 뒤 한 번 더 확인할게.' : c.hinted ? '힌트로 성공! 다음엔 힌트 없이 해 보자.' : '힌트 없이 완벽해!'}</p><p class="verse">${esc(T.textOf(id))}</p>${s.verses[id].due ? `<p class="tip">다음 복습: ${when(s.verses[id].due)}</p>` : ''}`; f = next;
    } else { body = `<p class="res bad">${Math.round(c.result.accuracy * 100)}% 맞았어요. ${c.step === 'cho' && c.errs >= 2 ? '잠시 뒤 복습에서 다시 만나요.' : '색칠된 곳만 다시!'}</p>${diff(c.result)}`; f = `<button class="btn" data-a="act" data-t="next">${c.step === 'cho' && c.errs < 2 ? '고쳐 쓰기' : c.step === 'cho' ? '다음 말씀으로' : '틀린 곳 연습하기'}</button>`; }
  }
  return head(STEP[c.step], c.kind === 'review' ? 'review' : '', T.label(id), dots + toPick) + `<div class="body">${body}</div>` + (c.kind === 'learn' ? `<div class="foot steps"><button class="btn ${ok ? '' : 'step'}" data-a="act" data-t="prev" ${S.canPrev(c) ? '' : 'disabled'}>이전으로</button>${ok ? '' : f}<button class="btn ${ok ? '' : 'step'}" data-a="act" data-t="${ok ? 'next' : 'skip'}">다음으로</button></div>` : f ? foot(f) : '');
}
function when(t) {
  if (t == null) return '없음'; const d = t - now(); if (d <= 0) return '지금'; if (d < 3600e3) return `${Math.ceil(d / 60e3)}분 뒤`;
  const n = Math.round((ST.dayStart(t) - ST.dayStart(now())) / DAY); return n === 0 ? '오늘 조금 뒤' : n === 1 ? '내일' : `${n}일 뒤`;
}
/** 마지막으로 학습한 때: 맞힌 말씀은 '암기 완료', 틀렸거나 건너뛴 말씀은 '학습'으로 적는다 */
function ago(id) {
  const v = s.verses[id]; if (!v?.last) return '';
  const d = Math.max(0, now() - v.last), t = d < 60e3 ? '방금' : d < 3600e3 ? `${Math.floor(d / 60e3)}분 전` : d < DAY ? `${Math.floor(d / 3600e3)}시간 전` : `${Math.floor(d / DAY)}일 전`;
  return `${t} ${v.learned && v.lastOk ? '암기 완료' : '학습'}`;
}
function viewLink() {
  const c = s.cur, l = S.parseLink(c.link), n = l.b - l.a + 1, boss = S.isBoss(c.link), H = r => head(boss ? '장 전체 암송' : '연결 암송', boss ? 'boss' : 'link', S.linkLabel(c.link), r + toPick);
  if (c.phase === 'done') {
    const ng = c.res.flatMap((x, i) => x === 'ng' ? [l.a + i] : []);
    return H(`${n}절`) + `<div class="body"><p class="res ${c.out === 'ng' ? 'bad' : 'good'}">${c.out === 'ok' ? `${n}절을 힌트 없이 이어서 암송했어요!` : c.out === 'hint' ? '끝까지 이었어요! 다음엔 힌트 없이.' : `${n}절 중 ${n - ng.length}절을 이었어요.`}</p><div class="grid">${c.res.map((x, i) => `<div class="cell ${x === 'ok' ? 's3' : x === 'hint' ? 's2' : ''}" style="text-align:center;${x === 'ng' ? 'background:#ffd2c4;color:#9c2f1b' : ''}">${l.a + i}절<small>${x === 'ok' ? '✓' : x === 'hint' ? '힌트' : '다시'}</small></div>`).join('')}</div><p class="tip" style="margin-top:10px">${ng.length ? `${ng.join(', ')}절은 복습에 넣어 두었어요. ` : ''}${s.links[c.link].due ? `이 구간은 ${when(s.links[c.link].due)} 다시 만나요.` : ''}</p></div>` + foot('<button class="btn" data-a="act" data-t="next">계속</button>');
  }
  const id = S.linkVerse(c), prev = l.a + c.i > 1 ? T.prevOf(id) : null; let body, f;
  if (c.phase === 'q') {
    body = (prev ? `<p class="cue"><small>바로 앞 말씀</small>…${esc(T.wordsOf(prev).slice(-5).join(' '))}</p>` : '') + hints(c, id) + box(c, `${T.parse(id)[1]}절을 이어서 써 보세요`) + hintBtns(c, !c.showCho); f = '<button class="btn" data-a="act" data-t="submit">확인</button>';
  } else {
    body = c.phase === 'ok' ? `<p class="res good">${c.hinted ? '힌트로 이었어요' : '정확해요!'}</p><p class="verse">${esc(T.textOf(id))}</p>` : `<p class="res bad">여기를 다시 기억해 두자!</p>${diff(c.result)}`; f = `<button class="btn" data-a="act" data-t="next">${c.i < n - 1 ? '다음 절 잇기' : '결과 보기'}</button>`;
  }
  return H(`${T.parse(id)[1]}절 (${c.i + 1}/${n})`) + `<div class="body">${body}</div>` + foot(f);
}
function viewHome() {
  const t = now(), d = S.todo(s, t), dd = ST.day(s, t), rv = d.reviews.length, lk = d.links.length + d.queue.length;
  const none = d.empty && !s.stash, weak = S.weakVerses(s), c = ST.counts(s);
  const title = none ? (c.learned ? '오늘의 학습을 마쳤어요!' : '준비 완료') : s.stash ? '하던 학습이 기다리고 있어요' : d.next && d.newLeft ? `다음 말씀은 ${T.label(d.next)}` : '기억을 지킬 시간이에요';
  return `<div class="body" style="padding-top:12px">${store.ok ? '' : '<p class="warn">이 브라우저에서는 저장이 막혀 있어요. 사생활 보호 모드를 끄거나 설정에서 백업해 주세요.</p>'}<div class="wvh"><h2>${title}</h2>${toPick}</div>
  <div class="row"><span>새 말씀</span><span>${d.neu} / ${Math.max(d.quota + (s.today.extra || 0), d.neu)}절</span></div><div class="row"><span>예정된 복습</span><span>${rv ? rv + '절' : '없음'}</span></div><div class="row"><span>누적 연결 암송</span><span>${lk ? lk + '구간' : '없음'}</span></div>${d.exams.length ? `<div class="row"><span>볼 수 있는 장 시험</span><span>${d.exams.join(', ')}장</span></div>` : ''}<div class="row"><span>오늘 학습 시간</span><span>${mmss(dd.sec)}</span></div></div>` +
    foot(none && d.exams.length ? `<button class="btn" data-a="exam" data-c="${d.exams[0]}">${d.exams[0]}장 시험 보기</button>` : none ? (d.next ? '<button class="btn alt wide" data-a="extra">새 말씀 한 절 더</button>' : '') + (c.learned ? `<button class="btn" data-a="weak">${weak.length ? '약한 말씀 연습' : '외운 말씀 연습'}</button>` : '') : `<button class="btn" data-a="start">${s.stash ? '이어서 암기하기' : '오늘의 학습 시작'}</button>`);
}

/* ───── 복습 · 진도 패널 ───── */
const groups = ids => { const g = {}; for (const id of ids) { const [c, v] = T.parse(id); (g[c] ||= []).push(v); } return Object.entries(g).map(([c, v]) => [c, v.sort((a, b) => a - b)]); };
function viewReview() {
  const t = now(), due = S.dueReviews(s, t), links = S.dueLinks(s, t), weak = S.weakVerses(s).slice(0, 6), d = ST.day(s, t);
  const soon = S.known(s).filter(id => s.verses[id]?.due > t).sort((a, b) => s.verses[b].last - s.verses[a].last).slice(0, 6);
  const item = (id, r) => `<div class="row"><span>${T.label(id)}<small class="small" style="display:block" data-ago="${id}">${ago(id)}</small></span><span>${r} <button class="tool" data-a="verse" data-id="${id}">보기</button></span></div>`;
  return `<div class="body" style="padding-top:12px"><h2>${due.length ? `지금 복습할 말씀 ${due.length}절` : '지금 복습할 말씀은 없어요'}</h2><p class="tip">오늘 복습 성공 ${d.rok} · 다시 볼 말씀 ${d.rng}${links.length ? ` · 연결 구간 ${links.length}` : ''}</p>
  ${groups(due).map(([c, v]) => `<div class="row"><span>${c}장 ${v[0]}${v.length > 1 ? '~' + v.at(-1) : ''}절</span><span><button class="tool" data-a="writeall" data-c="${c}" data-f="${v[0]}" data-l="${v.at(-1)}">한 번에 쓰기</button></span></div>`).join('')}
  ${due.slice(0, 8).map(id => item(id, s.verses[id].lastOk === false ? '최근에 틀림' : s.verses[id].noHint ? '복습 날' : '힌트 없이 도전')).join('')}
  ${weak.length ? `<h3>약한 말씀</h3>${weak.map(id => { const w = T.wordsOf(id), k = Object.entries(s.verses[id].weak).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => w[x[0]]); return item(id, esc(k.join(', '))); }).join('')}` : ''}
  ${soon.length ? `<h3>최근 학습한 말씀</h3>${soon.map(id => `<div class="row"><span>${T.label(id)}</span><span data-ago="${id}">${ago(id)}</span></div>`).join('')}` : ''}</div>` +
    foot(due.length ? '<button class="btn" data-a="review">한 절씩 복습</button>' : ST.counts(s).learned ? '<button class="btn alt wide" data-a="weak">미리 연습하기</button>' : '<button class="btn" data-a="tab" data-k="learn">첫 말씀 외우러 가기</button>');
}
function viewMap() {
  const t = now(), c = ST.counts(s), all = Object.keys(s.verses).map(id => ST.mastery(s.verses[id])), N = T.TOTAL;
  const started = all.filter(x => x > 0).length, col = ['', '#7fc1e6', '#ffc933', '#7ccb59', '#357a2c'];
  const days = Object.values(s.days), sum = k => days.reduce((a, d) => a + d[k], 0), rate = (a, b) => a + b ? Math.round(a / (a + b) * 100) + '%' : '–';
  const ch = [...new Set([...OPEN_CHAPTERS, ...Object.keys(s.verses).map(id => T.parse(id)[0])])].sort((a, b) => a - b), D = new Date(t), first = new Date(D.getFullYear(), D.getMonth(), 1).getDay(), last = new Date(D.getFullYear(), D.getMonth() + 1, 0).getDate();
  const wk = Array.from({ length: 7 }, (_, i) => { const x = new Date(t); x.setDate(x.getDate() - 6 + i); const d = s.days[ST.dayKey(+x)]; return { n: '일월화수목금토'[x.getDay()], v: d ? Math.ceil(d.sec / 60) : 0 }; }), mx = Math.max(5, ...wk.map(x => x.v));
  const g = STAGES[s.stage + 1], opt = (n, sel) => Array.from({ length: n }, (_, i) => `<option ${i + 1 === sel ? 'selected' : ''}>${i + 1}</option>`).join('');
  return `<div class="body" style="padding-top:12px"><h2>요한계시록 404절 중 ${c.memo}절 암기</h2>
  <div class="bar" style="margin-top:6px">${[4, 3, 2, 1].map(k => `<i style="width:${all.filter(x => x === k).length / N * 100}%;background:${col[k]}"></i>`).join('')}</div>
  <div class="big"><div><b>${(started / N * 100).toFixed(1)}%</b><span>학습 진행</span></div><div><b>${(c.memo / N * 100).toFixed(1)}%</b><span>암기 완료</span></div><div><b>${c.long}</b><span>장기 기억</span></div></div>
  ${ch.map(k => { const n = T.chapterLen(k), ids = Array.from({ length: n }, (_, i) => T.vid(k, i + 1)), mm = ids.filter(id => s.verses[id]?.noHint).length;
    return `<h3>${k}장 · ${mm}/${n}절 암기 (${Math.round(mm / n * 100)}%)${s.exams[k] ? ' · 장 시험 통과' : ''}</h3><div class="grid">${ids.map((id, i) => { const v = s.verses[id], m = ST.mastery(v); return `<button class="cell s${m} ${ST.isDue(v, t) ? 'due' : ''}" data-a="verse" data-id="${id}" aria-label="${i + 1}절 ${LV[m]}${ST.isDue(v, t) ? ' 복습 필요' : ''}">${i + 1}<small>${MARK[m]}${v?.linked ? ' ∞' : ''}</small></button>`; }).join('')}</div>`; }).join('')}
  <div class="legend">${LV.map((x, i) => `<span><i class="s${i}">${MARK[i]}</i>${x}</span>`).join('')}<span><i style="background:var(--coral);color:#fff">!</i>복습 필요</span><span>∞ 연결 암송 성공</span></div>
  <h3>원하는 구간 이어서 암송</h3><div class="pick"><select id="lc" aria-label="장">${OPEN_CHAPTERS.map(k => `<option value="${k}">${k}장</option>`).join('')}</select><select id="la" aria-label="시작 절">${opt(T.chapterLen(ch[0]), 1)}</select>~<select id="lb" aria-label="끝 절">${opt(T.chapterLen(ch[0]), Math.max(2, Math.min(5, c.learned)))}</select>절 <button class="tool" data-a="range">암송하기</button></div><p class="tip" id="emsg" role="status" style="margin-top:8px" hidden></p>
  <h3>22장 여정</h3><div class="chaps">${Array.from({ length: 22 }, (_, i) => { const k = i + 1, o = ch.includes(k); return `<div class="${s.exams[k] ? 'pass' : s.cleared[k] ? 'clear' : o ? 'open' : ''}">${k}장<small>${s.exams[k] ? '통과' : s.cleared[k] ? '클리어' : o ? '도전 중' : T.chapterLen(k) + '절'}</small></div>`; }).join('')}</div><p class="small" style="margin-top:6px">범위를 골라 하는 학습과 장 시험은 22장 모두 할 수 있어요.</p>
${g ? `<h3>다음 성장: ${esc(g.name)}</h3><div class="row"><span>통과한 장 시험</span><span>${c.exam} / ${g.exam}장</span></div>` : ''}
  <h3>${D.getMonth() + 1}월 학습 달력</h3><div class="cal">${[...'일월화수목금토'].map(x => `<b style="font-weight:400;color:var(--soft)">${x}</b>`).join('')}${'<span></span>'.repeat(first)}${Array.from({ length: last }, (_, i) => { const k = ST.dayKey(+new Date(D.getFullYear(), D.getMonth(), i + 1)); return `<span class="${s.days[k]?.acts ? 'on' : ''} ${i + 1 === D.getDate() ? 'now' : ''}">${i + 1}</span>`; }).join('')}</div>
  <h3>최근 7일 학습 시간(분)</h3><div class="week">${wk.map(x => `<div>${x.v || ''}<i style="height:${x.v / mx * 62}%"></i>${x.n}</div>`).join('')}</div>
  <h3>누적 기록</h3><div class="row"><span>학습한 날</span><span>${ST.totalDays(s)}일</span></div><div class="row"><span>학습 시간</span><span>${mmss(sum('sec'))}</span></div><div class="row"><span>정답률</span><span>${rate(sum('ok'), sum('ng'))}</span></div><div class="row"><span>복습 성공률</span><span>${rate(sum('rok'), sum('rng'))}</span></div></div>`;
}

/* ───── 시험 패널: 한 장을 빈 종이에 통째로 쓴다 ───── */
function viewExam() {
  const ch = s.examView;
  if (!ch) {
    const ready = S.todo(s, now()).exams;
    return `<div class="body" style="padding-top:12px"><h2>장 시험</h2><p class="tip">한 장을 처음부터 끝까지 힌트 없이 써요. 쓰던 답안은 장마다 저장돼요.</p><div class="grid">${Array.from({ length: 22 }, (_, i) => { const k = i + 1, log = s.examLog[k] || [], best = Math.max(0, ...log.map(x => x.pct)), p = s.papers[k], w = p && !p.res && p.text;
      return `<button class="cell ${s.exams[k] ? 's3' : w ? 's2' : log.length ? 's1' : 's0'} ${ready.includes(k) ? 'due' : ''}" data-a="exam" data-c="${k}">${k}장<small>${w ? '쓰는 중' : s.exams[k] ? '통과' : log.length ? `최고 ${best}%` : T.chapterLen(k) + '절'}</small></button>`; }).join('')}</div></div>`;
  }
  const p = X.paper(s, ch), log = s.examLog[ch] || [], back = '<button class="tool" data-a="examlist">목록</button>', H = head('장 시험', 'boss', `계시록 ${ch}장`, back);
  const old = s.examPast[ch], r = past ? old : p.res;
  if (!r) return head('장 시험', 'boss', `계시록 ${ch}장`, (old ? '<button class="tool" data-a="past">지난 결과</button>' : '') + back) + `<div class="body write"><textarea class="ans" id="paper" aria-label="${ch}장 답안" placeholder="1절부터 ${T.chapterLen(ch)}절까지 이어서 써 보세요. 절 번호와 띄어쓰기는 채점하지 않아요." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">${esc(p.text)}</textarea></div>` + '<p class="tip note" id="emsg" role="status" hidden></p>' + foot('<button class="btn" data-a="submitexam">답안 제출하기</button>');
  const bad = r.verses.some(x => !x.ok);
  return H + `<div class="body"><p class="res ${r.pass ? 'good' : 'bad'}">${past ? '지난 시험: ' : ''}${r.pass ? `${ch}장 전체를 완벽하게 썼어요!` : `${r.pct}점 · ${r.n}절 중 ${r.ok}절 정확`}</p>
  ${log.length > 1 ? `<p class="tip">점수 기록: ${log.slice(-6).map(x => x.pct).join(' → ')}</p>` : ''}${marks(ch, r)}${r.pass && !past ? `<p class="tip" style="margin-top:10px">다음 확인 시험: ${when(s.links[X.bossId(ch)].due)}</p>` : ''}</div>` +
    foot(past ? '<button class="btn" data-a="past">답안지로 돌아가기</button>' : `<button class="btn ${bad ? '' : 'alt '}wide" data-a="newexam">새 종이에 다시 쓰기</button>`);
}
/** 채점 결과: 틀린 종류별 개수 · 절 번호판 · 틀린 절 비교 (시험·범위 쓰기 공용) */
function marks(ch, r) {
  const bad = r.verses.filter(x => !x.ok), k = X.tally(r), none = bad.filter(x => x.blank).length;
  const sum = [['빠진 단어', k.miss, 'miss'], ['잘못 쓴 단어', k.sub, 'sub'], ['순서 바뀜', k.move, 'move'], ['더 쓴 말', k.add, 'add'], ['안 쓴 절', none, 'miss']].filter(x => x[1]);
  return `${sum.length ? `<div class="sum">${sum.map(x => `<span class="${x[2]}">${x[0]} ${x[1]}</span>`).join('')}</div>` : ''}${bad.length ? '<p class="tip">틀린 절 번호를 누르면 그 자리로 가요.</p>' : ''}<div class="marks">${r.verses.map(x => x.ok ? `<span class="o">${x.v}</span>` : `<button class="${x.blank ? 'n' : 'x'}" data-a="jump" data-v="${x.v}" aria-label="${x.v}절 틀림">${x.v}</button>`).join('')}</div>${bad.map(x => wrongVerse(ch, x)).join('')}`;
}
/** 틀린 절 하나: 원문(틀린 자리 색칠)과 내가 쓴 답을 위아래로 비교 */
function wrongVerse(ch, x) {
  const id = T.vid(ch, x.v), top = `<div class="wv" id="ev${x.v}"><div class="wvh"><b>${x.v}절</b><button class="tool" data-a="go" data-id="${id}">연습하기</button></div>`;
  if (x.blank) return top + `<small>쓰지 않은 말씀</small><p class="diff"><span class="miss">${esc(T.textOf(id))}</span></p></div>`;
  const add = k => x.extras.filter(e => e.at === k).map(e => `<span class="add">${esc(e.text)}</span> `).join('');
  const mine = x.words.map((w, i) => add(i) + (w.st === 'ok' ? esc(w.w) : w.st === 'sub' ? `<span class="sub">${esc(w.typed)}</span>` : '<span class="gap">빠짐</span>')).join(' ') + ' ' + add(x.words.length);
  return top + `<small>원문</small><p class="diff">${x.words.map(w => w.st === 'ok' ? esc(w.w) : `<span class="${w.st}">${esc(w.w)}</span>`).join(' ')}</p><small>내가 쓴 답</small><p class="diff mine">${mine}</p></div>`;
}

/* ───── 팝업 ───── */
function modal(html) { $('modal').innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div>${html}</div></div>`; $('modal').hidden = false; }
function closeModal() { $('modal').hidden = true; $('modal').innerHTML = ''; }
function verseModal(id) {
  const v = s.verses[id], m = ST.mastery(v), w = T.wordsOf(id), weak = v ? Object.entries(v.weak).sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => w[x[0]]) : [];
  modal(`<h2>${T.label(id)}</h2><p class="verse" ${m >= 3 ? 'hidden' : ''} id="vt">${esc(T.textOf(id))}</p>${m >= 3 ? '<button class="tool" data-a="peek">말씀 보기</button>' : ''}<div class="tools">${listenBtn(id)}</div>
  <div class="row" style="margin-top:8px"><span>숙련도</span><span>${LV[m]}</span></div><div class="row"><span>정답 / 오답 / 힌트</span><span>${v ? `${v.ok} / ${v.ng} / ${v.hints}` : '0 / 0 / 0'}</span></div><div class="row"><span>다음 복습</span><span>${v?.learned ? when(v.due) : '–'}</span></div>${weak.length ? `<div class="row"><span>취약 단어</span><span>${esc(weak.join(', '))}</span></div>` : ''}
  <div class="foot"><button class="btn alt" data-a="close">닫기</button><button class="btn" data-a="go" data-id="${id}">${v?.learned ? '암송 연습' : '이 말씀 외우기'}</button></div>`);
}
const inDays = n => { const d = new Date(ST.dayStart(now())); d.setDate(d.getDate() + n - 1); return +d; };
function settingsModal() {
  const g = s.settings.goal, q = ST.dailyQuota(s, now());
  modal(`<h2>설정</h2><h3>이름</h3><input class="t" id="sname" maxlength="10" value="${esc(s.name)}">
  <h3>목표 기간</h3><select id="sgoal" style="width:100%">${[['free', '기간 없이 자유롭게'], ['90', '90일 안에'], ['180', '180일 안에'], ['365', '365일 안에'], ['date', '날짜 직접 정하기']].map(([k, n]) => `<option value="${k}" ${g.type === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
  <input class="t" type="date" id="sdate" style="margin-top:8px" value="${g.end ? ST.dayKey(g.end) : ''}" min="${ST.dayKey(now())}" ${g.type === 'date' ? '' : 'hidden'}>
  <div id="sfree" ${g.type === 'free' ? '' : 'hidden'} style="margin-top:8px">하루 새 말씀 <select id="snew">${[1, 2, 3, 4, 5, 7, 10].map(n => `<option ${s.settings.dailyNew === n ? 'selected' : ''}>${n}</option>`).join('')}</select> 절</div>
  <p class="small" id="squota" style="margin-top:6px">하루 새 말씀 ${q}절씩 외워요. 밀려도 남은 날에 맞춰 다시 나눠요.</p>
  ${canSpeak() ? `<h3>말씀 듣기</h3><label class="sw">말씀 듣기 속도 <select id="srate">${[[.6, '느리게'], [.9, '보통'], [1.2, '빠르게']].map(([v, n]) => `<option value="${v}" ${s.settings.ttsRate === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}
  ${real ? '<p class="small">미리보기에서는 백업, 불러오기, 초기화를 할 수 없어요.</p>' : `<h3>기록 백업</h3><p class="small">학습 기록은 이 기기에만 저장돼요. 앱을 지우거나 기기를 바꾸기 전에 꼭 백업해 주세요.</p>
  <label class="sw" id="cloudrow" ${cloudOK ? '' : 'hidden'}><input type="checkbox" id="scloud" ${s.settings.cloud ? 'checked' : ''}>내 Claude 계정에도 사본 저장</label>
  <div class="tools"><button class="tool" data-a="export">파일로 저장</button><button class="tool" data-a="copy">글자로 복사</button><button class="tool" data-a="import">불러오기</button></div><div id="bk"></div>
  <h3>처음부터 다시</h3><div class="tools"><button class="tool danger" data-a="reset">기록 초기화</button></div>`}
  <h3>정보</h3><p class="small"><span data-a="ver">담비의 왕국 ${VERSION}</span> · 본문: 성경전서 개역한글판 (대한성서공회, 1961)<br>글꼴: 주아, 고운돋움 (SIL OFL)</p>
  <div class="foot"><button class="btn" data-a="saveset">완료</button></div>`);
}
/** 되돌릴 수 없으므로 '초기화'라고 직접 써야 버튼이 열린다 */
function resetModal() {
  const c = ST.counts(s);
  modal(`<h2>정말 처음부터 다시 할까요?</h2><p class="warn">레벨 ${s.level}, 암기 ${c.memo}절, 시험 통과 ${c.exam}장과 칭호, 아이템, 쓰던 답안이 모두 지워져요. 되돌릴 수 없어요.</p><p class="small">나중에 되살리고 싶다면 먼저 백업해 두세요.${s.settings.cloud ? ' Claude 계정에 저장한 사본은 지워지지 않아요.' : ''}</p>
  <div class="tools"><button class="tool" data-a="copy">글자로 복사</button><button class="tool" data-a="export">파일로 저장</button></div><div id="bk"></div>
  <h3>지우려면 아래에 ‘초기화’라고 써 주세요</h3><input class="t" id="rword" autocomplete="off" placeholder="초기화" aria-label="확인 글자">
  <div class="tools"><button class="tool danger" id="rgo" data-a="doreset" disabled>모두 지우기</button></div>
  <div class="foot"><button class="btn" data-a="close">그만두기</button></div>`);
}
function onboarding(found) {
  modal(`<div class="center">${CHARACTER.render('baby')}<h2>안녕! 나는 담비야.</h2><p>요한계시록을 함께 외우면서<br>우리 왕국을 키워 줄래?</p></div>${found ? '<button class="btn alt" style="width:100%;margin-top:12px" data-a="restorecloud">저장된 내 왕국 불러오기</button>' : ''}<h3>왕국의 주인 이름</h3><input class="t" id="oname" maxlength="10" placeholder="닉네임" autocomplete="off"><p class="small" id="opre" style="margin:6px 0 0">이름을 넣으면 왕국 이름이 정해져요.</p>
  <label class="sw" id="cloudrow" ${cloudOK ? '' : 'hidden'}><input type="checkbox" id="scloud"><span>내 Claude 계정에도 기록 사본 저장<br><span class="small">켜 두면 이 기기의 기록이 지워져도 되살릴 수 있어요. 나만 볼 수 있어요.</span></span></label>
  <div class="foot"><button class="btn" data-a="begin">왕국으로 들어가기</button></div>`);
}

/* ───── 동작 ───── */
function go(fn) { tab = s.tab = 'learn'; s.view = 'auto'; closeModal(); hush(); fn(); save(); render(); say(s.cur ? intro() : pick(LINES.done)); }
const intro = () => { const c = s.cur; return c.kind === 'link' ? '이어서 암송해 보자!' : c.kind === 'review' ? pick(LINES.review) : c.step === 'read' ? pick(LINES.read) : '이어서 해 보자!'; };
function hush() { stop(); voiceOn = -1; document.querySelectorAll('.sv.now').forEach(x => x.classList.remove('now')); }
function act(a) {
  const c = s.cur, t = now(), was = c?.manual; ST.day(s, t);
  const ev = S.act(s, a, t); let moved = false;
  if (['next', 'lit', 'prev', 'skip'].includes(a.t)) hush();
  if (!s.cur && was && s.back) { // 결과·지도에서 고른 한 절 연습은 끝나면 보던 화면으로 돌아간다
    s.cur = s.stash; s.stash = null; tab = s.tab = s.back.tab; s.view = s.back.view; s.back = null; save(); render(); react(ev); return;
  }
  if (!s.cur) moved = S.startNext(s, t); // 한 과제가 끝나면 자동으로 다음 학습
  save();
  const miss = ev.find(e => e.type === 'miss');
  if (miss) { react(ev); chrome(); const b = panel.querySelector(`[data-a=tile][data-i="${miss.i}"]`); b?.classList.remove('no'); void b?.offsetWidth; b?.classList.add('no'); return; }
  if (a.t === 'submit' || !['draft', 'blank'].includes(a.t)) { if (document.activeElement?.matches?.('textarea,input') && ['submit', 'next', 'prev', 'skip'].includes(a.t)) document.activeElement.blur(); render(a.t === 'tile' || a.t === 'lit'); }
  if (moved) say(intro()); else if (!s.cur) say(pick(LINES.done)); else if (['next', 'prev', 'skip'].includes(a.t)) say('');
  react(a.t === 'skip' ? ev.filter(e => !['clear', 'correct'].includes(e.type)) : ev);
}
const actions = {
  act: b => act({ t: b.dataset.t }), tile: b => act({ t: 'tile', i: +b.dataset.i }),
  tab: b => { hush(); tab = b.dataset.k; s.tab = tab; save(); render(); },
  exam: b => { hush(); past = false; tab = s.tab = 'exam'; s.examView = +b.dataset.c; X.paper(s, s.examView); save(); closeModal(); render(); say(s.papers[s.examView].text ? '쓰던 데부터 이어가자!' : '천천히 떠올려 보자.'); },
  past: () => { past = !past; render(); }, jump: b => $('ev' + b.dataset.v)?.scrollIntoView({ block: 'start', behavior: 'smooth' }),
  examlist: () => { past = false; s.examView = 0; save(); render(); }, newexam: () => { past = false; X.newPaper(s, s.examView); save(); render(); say('천천히 떠올려 보자.'); },
  submitexam: b => {
    const ch = s.examView, p = X.paper(s, ch), a = X.amount(ch, p.text);
    if (!p.text.trim()) return note('한 글자부터 시작해 보자!');
    if (a < .9 && !b.dataset.ok) { b.dataset.ok = 1; b.textContent = '이대로 채점하기'; return note(`아직 ${Math.round(a * 100)}%쯤 썼어. 그래도 채점할까?`); }
    const ev = X.submitExam(s, ch, now()); document.activeElement?.blur?.(); save(); render(); react(ev);
  },
  pickview: () => { hush(); s.view = 'pick'; s.back = null; save(); render(); say('어디를 공부할까?'); },
  pickch: b => { R.toggle(s, +b.dataset.c); save(); render(true); }, pickmode: b => { R.setMode(s, b.dataset.m); save(); render(true); },
  study: () => { if (!R.study(s).chs.length) return say('공부할 장을 하나 골라 줘!'); s.view = 'study'; save(); render(); say(R.draft(s).text && s.study.mode === 'write' ? '쓰던 데부터 이어가자!' : '천천히 떠올려 보자.'); },
  studych: b => { hush(); R.goto(s, +b.dataset.c); save(); render(); }, studymode: b => { hush(); R.setMode(s, b.dataset.m); save(); render(); },
  reveal: b => { R.open(s, b.dataset.k); save(); render(true); }, reseed: () => { s.study.seed = s.serial++; s.study.open = []; save(); render(true); },
  holes: () => { s.study.lv = (s.study.lv + 1) % 3; s.study.open = []; save(); render(true); },
  studydone: () => { hush(); const ev = R.finish(s, now()); R.setMode(s, R.MODES[R.MODES.indexOf(s.study.mode) + 1]); save(); render(); say('이제 조금 더 떠올려 보자!'); react(ev); },
  studysubmit: b => {
    const p = R.draft(s), a = R.amount(s); if (!p.text.trim()) return say('한 글자부터 시작해 보자!');
    if (a < .9 && !b.dataset.ok) { b.dataset.ok = 1; b.textContent = '이대로 채점하기'; return say(`아직 ${Math.round(a * 100)}%쯤 썼어. 그래도 채점할까?`); }
    const ev = R.submit(s, now()); document.activeElement?.blur?.(); save(); render(); react(ev);
  },
  nextchap: () => {
    const n = R.nextCh(s); // 여러 장을 골랐으면 고른 다음 장으로 이어서 간다
    if (n) { hush(); R.goto(s, n); save(); render(); say(`이제 ${n}장이야. 천천히 떠올려 보자.`); return; }
    // 방금 쓴 절 바로 다음 구간을 미리 골라 두고, 절 수는 범위 화면에서 정하게 한다
    const { c, a, b } = R.span(s), N = T.chapterLen(c), len = b - a + 1, more = b < N; if (!more && c >= 22) return; hush();
    if (more) R.choose(s, c, b + 1, b + len, 'read'); else R.choose(s, c + 1, 1, len === N ? T.chapterLen(c + 1) : len, 'read');
    s.view = 'pick'; s.back = null;
    save(); render(); $('pa')?.scrollIntoView({ block: 'nearest' }); say('다음은 몇 절까지 외울까?');
  },
  rewrite: () => { R.rewrite(s); save(); render(); say('천천히 떠올려 보자.'); },
  writeall: b => { R.choose(s, +b.dataset.c, +b.dataset.f, +b.dataset.l, 'write'); s.tab = tab = 'learn'; actions.study(); },
  gifts: () => { if (s.name) giftsModal(); }, look: b => lookModal(+b.dataset.i), wear: b => { G.wear(s, b.dataset.id); save(); chrome(); giftsModal(); }, place: b => { G.place(s, b.dataset.id); save(); chrome(); giftsModal(); },
  start: () => go(() => S.startNext(s, now())),
  extra: () => go(() => { s.today.extra++; S.startNext(s, now()); }),
  review: () => go(() => { const id = S.dueReviews(s, now())[0]; if (s.cur?.kind === 'review' && !s.cur.manual) return; S.startManual(s, 'verse', id, now()); }),
  weak: () => go(() => { const all = S.known(s).filter(id => s.verses[id]?.learned), w = S.weakVerses(s).filter(id => all.includes(id)); const id = w[0] || all.sort((a, b) => s.verses[a].last - s.verses[b].last)[0]; if (id) S.startManual(s, 'verse', id, now()); }),
  range: () => { const a = +$('la').value, b = +$('lb').value, c = +$('lc').value; if (b <= a) return note('끝 절을 더 뒤로 골라 줘!'); if (a === 1 && b === T.chapterLen(c)) return actions.exam({ dataset: { c } }); go(() => S.startManual(s, 'link', S.linkId(c, a, b), now())); },
  verse: b => { verseModal(b.dataset.id); }, go: b => { const back = tab === 'learn' && s.view === 'auto' ? null : { tab, view: s.view }; go(() => { s.back = back; S.startManual(s, 'verse', b.dataset.id, now()); }); },
  peek: b => { $('vt').hidden = false; b.remove(); }, settings: () => { taps = 0; settingsModal(); }, close: () => { hush(); closeModal(); render(true); },
  listen: b => { if (voiceOn >= 0) { hush(); return mark(); } const ids = b.dataset.ids.split(','), t = ids.map(T.textOf); speak(t, s.settings.ttsRate, i => { voiceOn = i; mark(); document.querySelectorAll('.sv.now').forEach(x => x.classList.remove('now')); if (i >= 0 && ids.length > 1) { const x = $('sv' + T.parse(ids[i])[1]); x?.classList.add('now'); x?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }); },
  ver: () => { if (!real && ++taps >= 7) preview(true); }, endpeek: () => preview(false),
  saveset: () => {
    s.name = $('sname').value.trim() || s.name; const type = $('sgoal').value, g = s.settings.goal; let end = g.end;
    if (type === 'free') end = null; else if (type === 'date') end = $('sdate').value ? +new Date($('sdate').value + 'T12:00') : inDays(365); else if (type !== g.type) end = inDays(+type);
    s.settings.goal = { type, end }; s.settings.dailyNew = +$('snew').value; if ($('srate')) s.settings.ttsRate = +$('srate').value;
    s.settings.cloud = !!cloudOK && !!$('scloud')?.checked; ST.rollDay(s, now()).quota = ST.dailyQuota(s, now()); save(); closeModal(); render();
  },
  reset: () => { if (!real) resetModal(); },
  doreset: async () => {
    if (real || $('rword')?.value.trim() !== '초기화') return;
    const rev = s.rev; hush(); s = ST.newState(now()); s.rev = rev; ST.rollDay(s, now()); cloudSave = null;
    store.save(s); store.save(s); await store.idbPut(); // 두 칸과 사본을 모두 빈 기록으로 덮어 옛 기록이 되살아나지 않게 한다
    giftQ.length = 0; tab = 'learn'; past = false; shownStage = -1; render(); say(''); onboarding(null); connectCloud(true);
  },
  export: async () => { try { await cloud.saveFile(`dambi-${ST.dayKey(now())}.json`, pack(s)); } catch { $('bk').innerHTML = '<p class="warn">파일로 저장하지 못했어요. 글자로 복사를 써 주세요.</p>'; } },
  copy: async () => { const raw = pack(s); $('bk').innerHTML = '<p class="small" id="cp" style="margin:8px 0 4px">아래 글자를 메모장에 붙여 두세요.</p><textarea readonly id="bt" aria-label="백업 내용"></textarea>'; $('bt').value = raw; $('bt').select(); try { await navigator.clipboard.writeText(raw); $('cp').textContent = '복사했어요. 메모장에 붙여 두세요.'; } catch { /* 직접 복사 */ } },
  import: () => { $('bk').innerHTML = '<p class="small" style="margin:8px 0 4px">백업 파일을 고르거나 글자를 붙여 넣으세요.</p><input type="file" id="bf" accept=".json,application/json,text/plain" style="margin-bottom:6px;max-width:100%"><textarea id="bt" aria-label="백업 붙여넣기"></textarea><div id="bmsg"></div><button class="tool" data-a="doimport">확인하기</button>'; },
  doimport: b => {
    const st = unpack($('bt').value.trim()); if (!st) { $('bmsg').innerHTML = '<p class="warn">백업 내용이 올바르지 않아요. 지금 기록은 그대로예요.</p>'; return; }
    if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = '바꾸기'; $('bmsg').innerHTML = `<p class="warn">${esc(st.name)}왕국 · 레벨 ${Number(st.level)} · 암기 ${ST.counts(st).memo}절 기록으로 지금 기록을 바꿉니다.</p>`; return; }
    adopt(st);
  },
  begin: () => { const n = $('oname').value.trim(); if (!n) { $('oname').focus(); $('opre').textContent = '이름을 먼저 지어 줘!'; return; } s.name = n; s.settings.cloud = !!cloudOK && !!$('scloud')?.checked; ask(); closeModal(); s.view = 'pick'; tab = s.tab = 'learn'; save(); render(); say('어디부터 외워 볼까?'); },
  restorecloud: () => adopt(cloudSave), usecloud: () => adopt(cloudSave),
};
/** 관리자용 만렙 미리보기 켜고 끄기. 끄거나 앱을 다시 열면 진짜 기록으로 돌아온다 */
function preview(on) {
  taps = 0; hush(); clearTimeout(preview.t);
  if (on) { save(); store.flush(); real = s; s = maxState(real.name, real.settings, now()); } else { const d = store.read(); s = d && d.rev > real.rev ? d : real; real = null; ST.rollDay(s, now()); }
  $('peek').hidden = !on; shownStage = -1; past = false; tab = on || s.tab !== 'exam' || !s.examView ? 'learn' : 'exam'; closeModal(); render(); say(on ? '끝까지 자란 모습이야!' : '돌아왔구나!');
}
function adopt(st) { if (real) return; const rev = Math.max(st.rev, s.rev); s = st; s.rev = rev; ST.rollDay(s, now()); shownStage = -1; tab = 'learn'; save(); closeModal(); render(); say('돌아왔구나!'); }
function mark() { document.querySelectorAll('[data-a=listen]').forEach(b => { b.textContent = voiceOn >= 0 ? '멈추기' : '듣기'; b.setAttribute('aria-pressed', voiceOn >= 0); }); }
const ask = () => { try { navigator.storage?.persist?.().catch(() => {}); } catch { /* 미지원 */ } };

document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled || !s) return; actions[b.dataset.a]?.(b); });
document.addEventListener('input', e => {
  const x = e.target;
  if (x.id === 'paper') { X.paper(s, s.examView).text = x.value; save(); }
  else if (x.id === 'stext') { R.write(s, x.value); save(); }
  else if (x.id === 'ans') act({ t: 'draft', text: x.value });
  else if (x.dataset.b != null) act({ t: 'blank', i: +x.dataset.b, text: x.value });
  else if (x.id === 'rword') $('rgo').disabled = x.value.trim() !== '초기화';
  else if (x.id === 'oname') $('opre').textContent = x.value.trim() ? `${x.value.trim()}왕국이 세워질 거야!` : '이름을 넣으면 왕국 이름이 정해져요.';
  else if (x.id === 'sgoal') { $('sdate').hidden = x.value !== 'date'; $('sfree').hidden = x.value !== 'free'; quota(); } else if (['sdate', 'snew'].includes(x.id)) quota();
});
function quota() { const type = $('sgoal').value, end = type === 'date' ? ($('sdate').value ? +new Date($('sdate').value + 'T12:00') : null) : type === 'free' ? null : inDays(+type); const q = ST.dailyQuota({ ...s, settings: { goal: { type, end }, dailyNew: +$('snew').value } }, now()); $('squota').textContent = `하루 새 말씀 ${q}절씩 외워요. 밀려도 남은 날에 맞춰 다시 나눠요.`; }
document.addEventListener('change', async e => { if (['pa', 'pb'].includes(e.target.id)) { R.setRange(s, +$('pa').value, +$('pb').value); save(); render(true); } if (e.target.id === 'bf' && e.target.files[0]) $('bt').value = await e.target.files[0].text(); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target.matches('.bk')) { const n = $('b' + (+e.target.dataset.b + 1)); n && !n.readOnly ? n.focus() : act({ t: 'submit' }); } if (e.key === 'Enter' && e.target.matches('.sv[data-a]')) actions.reveal(e.target); if (e.key === 'Escape' && s?.name && !$('modal').hidden) actions.close(); });
for (const t of ['pointerdown', 'keydown', 'input']) document.addEventListener(t, () => { touched = now(); }, { passive: true, capture: true });

/* 키보드: 보이는 영역에 맞춰 높이를 줄이고, 입력 중에는 담비를 작게 남긴다 */
const vv = window.visualViewport;
function fit() { const h = vv ? vv.height : innerHeight; document.documentElement.style.setProperty('--h', h + 'px'); app.style.transform = vv?.offsetTop ? `translateY(${vv.offsetTop}px)` : ''; }
vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit); addEventListener('resize', fit); fit();
document.addEventListener('focusin', e => { if (e.target.matches('.panel textarea,.panel .bk') && matchMedia('(pointer:coarse)').matches) { app.classList.add('typing'); setTimeout(() => e.target.scrollIntoView({ block: 'center' }), 300); } });
document.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches?.('.panel textarea,.panel .bk')) app.classList.remove('typing'); }, 60));
// 힌트·채점 버튼을 눌러도 키보드가 먼저 닫히며 버튼이 밀리는 현상을 막는다
panel.addEventListener('pointerdown', e => { if (e.target.closest('.btn,.tool') && app.classList.contains('typing')) e.preventDefault(); });

/* 학습 시간 기록 (화면이 보이고 90초 안에 조작했을 때만) */
setInterval(() => {
  if (!s?.name || document.hidden) return; const c = s.cur;
  if (((tab === 'learn' && (s.view === 'study' || (c && s.view === 'auto'))) || (tab === 'exam' && s.examView)) && now() - touched < 90e3) { ST.day(s, now()).sec += 5; save(); }
  const due = S.dueReviews(s, now()).length; // 복습 시각이 되면 화면에 바로 알려 준다
  if (due !== shownDue) { shownDue = due; if (tab === 'review' || (!c && tab === 'learn' && s.view === 'auto')) render(true); else chrome(); }
  panel.querySelectorAll('[data-ago]').forEach(e => { const t = ago(e.dataset.ago); if (e.textContent !== t) e.textContent = t; });
  if (!c && ST.dayKey(now()) !== s.today?.date) { ST.rollDay(s, now()); save(); if (!document.activeElement?.matches?.('textarea,input')) render(true); }
}, 5000);
addEventListener('pagehide', () => { store.flush(); cloud.flush(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hush(); store.flush(); cloud.flush(); }
  else if (s?.name) { const d = real ? null : store.read(); if (d && d.rev > s.rev) s = d; ST.rollDay(s, now()); if (!document.activeElement?.matches?.('textarea,input')) render(true); else chrome(); }
});
// 다른 탭에서 학습했다면 최신 기록으로 맞춘다 (경험치 중복·덮어쓰기 방지)
addEventListener('storage', () => { const d = real ? null : store.read(); if (d && s && d.rev > s.rev) { s = d; render(true); } });

/* ───── 시작 ───── */
let cloudOK = false, cloudSave = null;
async function boot() {
  s = store.read() || await store.load();
  const back = s?.name; s ||= ST.newState(now());
  store.listeners.push(raw => { if (s.settings.cloud) cloud.push(raw); });
  const gap = now() - s.lastSeen; ST.rollDay(s, now()); if (s.tab === 'exam' && s.examView) tab = 'exam'; render(); 
  if (!back) { say(''); onboarding(null); }
  else {
    const due = S.dueReviews(s, now()).length;
    say(gap > 3 * DAY ? pick(LINES.long) : tab === 'exam' ? '쓰던 답안부터 이어가자!' : s.view === 'study' ? '보던 데부터 이어가자!' : s.view !== 'auto' ? pick(LINES.hello) : s.cur ? (due && gap > 6 * 3600e3 ? `아까 외우던 말씀부터! 복습 ${due}절도 기다려.` : LINES.resume[0]) : pick(LINES.hello)); save();
  }
  if (back) ask();
  connectCloud(!back);
}
async function connectCloud(fresh) {
  cloudOK = await cloud.connect(); if (!cloudOK) return;
  if ($('cloudrow')) $('cloudrow').hidden = false;
  if (fresh || s.settings.cloud) cloudSave = await cloud.pull();
  if (!cloudSave?.name) return;
  if (!s.name && $('oname')) { const v = $('oname').value; onboarding(true); $('oname').value = v; }
  else if (s.settings.cloud && cloudSave.rev > s.rev + 1) modal(`<h2>더 최근 기록이 있어요</h2><p>다른 기기에서 학습한 ${esc(cloudSave.name)}왕국(레벨 ${Number(cloudSave.level)}, 암기 ${ST.counts(cloudSave).memo}절)을 불러올까요?</p><div class="foot"><button class="btn alt" data-a="close">이 기기 기록 유지</button><button class="btn" data-a="usecloud">불러오기</button></div>`);
}
boot();
if ('serviceWorker' in navigator && !globalThis.claude && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
