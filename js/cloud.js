// 선택 기능: claude.ai 아티팩트로 열었을 때만, 사용자가 켠 경우에만 본인 전용 공간에 사본을 저장한다.
// 일반 웹/PWA로 설치한 경우 이 모듈은 아무 일도 하지 않는다.
import { unpack } from './store.js';
let ref = null, timer = null, last = 0, busy = false, latest = null;
export async function connect() {
  if (!globalThis.claude?.use) return false;
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    if (!db || !user) return false;
    ref = db.doc(`data/users/${await user.id()}/save`); return true;
  } catch { return false; }
}
export async function pull() { if (!ref) return null; try { const s = await ref.get(); return s.exists ? unpack(s.data().raw) : null; } catch { return null; } }
export function push(raw, now = false) {
  if (!ref) return; latest = raw; clearTimeout(timer);
  timer = setTimeout(send, now ? 0 : Math.max(1500, 15000 - (Date.now() - last)));
}
async function send() {
  if (busy || !latest) return; busy = true; const raw = latest; latest = null; last = Date.now();
  try { await ref.set({ raw, at: last }); } catch { latest ||= raw; } finally { busy = false; }
}
export const flush = () => { if (latest) { clearTimeout(timer); send(); } };
export async function saveFile(filename, data) {
  if (globalThis.claude?.use) { const d = await claude.use('downloads'); if (!d) throw new Error('unavailable'); return d.save({ filename, data }); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3);
}
