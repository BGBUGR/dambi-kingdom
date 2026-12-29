// 앱 아이콘 생성: node tools/make_icons.mjs (Playwright 필요, 개발용)
import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const at = p => new URL('../assets/' + p, import.meta.url).pathname, data = p => 'data:image/webp;base64,' + readFileSync(at(p)).toString('base64');
const b = await chromium.launch(), p = await b.newPage();
for (const [name, size, w] of [['icon-180', 180, 104], ['icon-192', 192, 104], ['icon-512', 512, 104], ['icon-maskable', 512, 84]]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<style>body{margin:0;height:100vh;overflow:hidden;background:url(${data('bg/01-seed-cottage.webp')}) 40% bottom/auto 125%}img{position:absolute;width:${w}%;left:${50 - w / 2}%;bottom:${w > 100 ? -6 : 6}%}</style><img src="${data('character/baby.webp')}">`);
  await p.waitForTimeout(200); await p.screenshot({ path: at(`icons/${name}.png`) });
}
await b.close();
