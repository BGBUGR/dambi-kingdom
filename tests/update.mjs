// 새 버전 알림: 쓰던 중에 새 버전이 나와도 저절로 바뀌지 않고, '바꾸기'를 누르면 바뀌며 기록은 그대로다. 실행: node tests/update.mjs [스크린샷 폴더]
import { createRequire } from 'node:module'; import assert from 'node:assert/strict'; import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'; import { createServer } from 'node:http'; import { tmpdir } from 'node:os'; import { join, extname } from 'node:path';
const { chromium, devices } = createRequire(import.meta.url)('playwright'), root = new URL('..', import.meta.url).pathname, dir = mkdtempSync(join(tmpdir(), 'dambi-'));
cpSync(root, dir, { recursive: true, filter: f => !f.includes('/.git') });
const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json' };
const srv = createServer((q, r) => { try { let f = new URL(q.url, 'http://x').pathname; if (f === '/') f = '/index.html'; const b = readFileSync(join(dir, f)); r.writeHead(200, { 'content-type': type[extname(f)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } });
await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch();
try {
  const c = await b.newContext({ ...devices['iPhone SE'], defaultBrowserType: undefined }), p = await c.newPage(); await p.goto(url); await p.fill('#oname', '하늘'); await p.locator('[data-a=begin]').click();
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => 1)); await p.waitForTimeout(1500); assert.ok(await p.locator('#newver').isHidden(), '처음 설치 때는 알리지 않음');
  await p.reload(); await p.locator('.who').waitFor(); await p.locator('[data-a=exam], #tabs button').nth(2).click(); await p.locator('[data-a=exam][data-c="1"]').click(); await p.locator('textarea').fill('예수 그리스도의 계시라');
  const edit = (f, x, y) => { const t = readFileSync(join(dir, f), 'utf8'); assert.ok(t.includes(x)); writeFileSync(join(dir, f), t.replace(x, y)); }, ver = /VERSION = '([^']+)'/.exec(readFileSync(join(dir, 'js/config.js'), 'utf8'))[1];
  edit('js/config.js', ver, '9.9.9'); edit('sw.js', `dambi-${ver}`, 'dambi-9.9.9');
  await p.evaluate(() => { document.activeElement.blur(); document.dispatchEvent(new Event('visibilitychange')); }); await p.locator('#newver').waitFor({ timeout: 15000 });
  assert.equal(await p.locator('textarea').inputValue(), '예수 그리스도의 계시라'); if (process.argv[2]) await p.screenshot({ path: process.argv[2] + '/80-new.png' });
  await p.locator('[data-a=update]').click(); await p.waitForFunction(() => document.querySelector('textarea')?.value === '예수 그리스도의 계시라'); assert.ok(await p.locator('#newver').isHidden());
  await p.locator('#tabs button').first().click(); await p.locator('[data-a=settings]').click(); assert.match(await p.locator('[data-a=ver]').innerText(), /9\.9\.9/); if (process.argv[2]) await p.screenshot({ path: process.argv[2] + '/81-set.png' }); console.log('새 버전 알림 통과');
} finally { await b.close(); srv.close(); rmSync(dir, { recursive: true, force: true }); }
