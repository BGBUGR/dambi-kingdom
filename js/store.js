// 저장소. 변경 즉시 localStorage 두 칸(A/B)에 번갈아 쓰고 IndexedDB에 사본을 둔다.
// 쓰는 도중 강제 종료되어 한 칸이 깨져도 다른 칸으로 복구된다.
import { SCHEMA, newState } from './engine/state.js';
const KEYS = ['dambi.save.A', 'dambi.save.B'];
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
export const pack = st => { const b = JSON.stringify(st); return hash(b) + '|' + b; };
export function unpack(raw) {
  if (typeof raw !== 'string') return null;
  const i = raw.indexOf('|'); if (i < 1) return null;
  const b = raw.slice(i + 1); if (hash(b) !== raw.slice(0, i)) return null;
  try { return migrate(JSON.parse(b)); } catch { return null; }
}
/** 이전 버전 저장도 빠진 항목을 채워 그대로 사용한다 */
export function migrate(st) {
  if (!st || typeof st !== 'object' || typeof st.verses !== 'object' || !(st.schema <= SCHEMA)) return null;
  const base = newState(st.created || Date.now());
  return { ...base, ...st, settings: { ...base.settings, ...st.settings }, schema: SCHEMA };
}

export class Store {
  constructor(ls = globalThis.localStorage) { this.ls = ls; this.ok = true; this.listeners = []; }
  read() {
    const all = KEYS.map(k => { try { return unpack(this.ls.getItem(k)); } catch { return null; } }).filter(Boolean);
    return all.sort((a, b) => b.rev - a.rev)[0] || null;
  }
  async load() {
    const a = this.read(), b = await this.idbGet();
    return [a, b].filter(Boolean).sort((x, y) => y.rev - x.rev)[0] || null;
  }
  save(st) {
    st.rev++; st.lastSeen = Date.now();
    const raw = pack(st);
    try { this.ls.setItem(KEYS[st.rev % 2], raw); this.ok = true; } catch { this.ok = false; }
    this.pending = raw; clearTimeout(this.timer); this.timer = setTimeout(() => this.idbPut(), 400);
    this.listeners.forEach(f => f(raw, st));
    return this.ok;
  }
  flush() { if (this.pending) this.idbPut(); }
  db() {
    return this._db ||= new Promise((res, rej) => {
      const r = indexedDB.open('dambi', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async idbPut() { const raw = this.pending; this.pending = null; if (!raw) return; try { (await this.db()).transaction('kv', 'readwrite').objectStore('kv').put(raw, 'save'); } catch { this._db = null; } }
  async idbGet() {
    try {
      const db = await Promise.race([this.db(), new Promise((_, j) => setTimeout(j, 1500))]);
      return await new Promise(res => { const r = db.transaction('kv').objectStore('kv').get('save'); r.onsuccess = () => res(unpack(r.result)); r.onerror = () => res(null); });
    } catch { return null; }
  }
}
