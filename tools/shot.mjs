// node tools/shot.mjs <path|url> <out.png> [--w 1536] [--h 1024] [--full] [--wait 500] [--click "css"] [--eval "js"]
// Prints console errors and failed requests, so a screenshot doubles as a smoke test.
import { launch, BASE } from './browser.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
// Git Bash rewrites a leading slash to its install folder; undo that.
const target = args[0].replace(/^[A-Z]:\/Program Files\/Git(?=\/)/i, '');
const out = args[1];
const width = Number(opt('--w', 1536));
const browser = await launch();
try {
  const page = await browser.newPage({
    viewport: { width, height: Number(opt('--h', width < 600 ? 844 : 1024)) },
    isMobile: width < 600,
    hasTouch: width < 600,
  });
  page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 400)));
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 400)));
  page.on('response', (r) => r.status() >= 400 && console.log('HTTP', r.status(), r.url()));
  const res = await page.goto(target.startsWith('http') ? target : BASE + target, { waitUntil: 'load', timeout: 45000 });
  await page.waitForTimeout(Number(opt('--wait', 600)));
  if (args.includes('--click')) {
    await page.click(opt('--click'));
    await page.waitForTimeout(500);
  }
  if (args.includes('--eval')) console.log('EVAL', JSON.stringify(await page.evaluate(opt('--eval'))));
  if (args.includes('--full')) {
    // Walk the page once so lazy images load before the capture.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 700) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 60));
      }
      scrollTo(0, 0);
    });
    await page.waitForTimeout(400);
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 1) console.log('OVERFLOW-X', overflow, 'px');
  await page.screenshot({ path: out, fullPage: args.includes('--full') });
  console.log('STATUS', res?.status(), 'TITLE', await page.title(), '->', out);
} finally {
  await browser.close();
}
