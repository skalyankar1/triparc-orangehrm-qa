// Probe 8: which sub-resources delay the login page's "load" event?
import { chromium } from '@playwright/test';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const start = new Map<any, number>(); const done: string[] = [];
  p.on('request', r => start.set(r, Date.now()));
  p.on('requestfinished', r => done.push(`${String(Date.now() - start.get(r)!).padStart(6)}ms ${r.url().slice(0, 110)}`));
  p.on('requestfailed', r => done.push(`FAILED ${r.failure()?.errorText} ${r.url().slice(0, 110)}`));
  const t = Date.now();
  await p.goto('https://opensource-demo.orangehrmlive.com/web/index.php/auth/login', { waitUntil: 'domcontentloaded', timeout: 60_000 });
  console.log('domcontentloaded', Date.now() - t, 'ms');
  await p.getByPlaceholder('Username').waitFor({ timeout: 60_000 });
  console.log('login form usable', Date.now() - t, 'ms');
  await p.waitForLoadState('load', { timeout: 60_000 }).then(() => console.log('load', Date.now() - t, 'ms')).catch(() => console.log('load event NOT reached in 60s'));
  const pending = [...start.keys()].filter(r => !done.some(d => d.includes(r.url().slice(0, 110))));
  console.log('slowest finished:\n' + done.sort().reverse().slice(0, 6).join('\n'));
  console.log('still pending:\n' + pending.map(r => '  ' + r.url()).join('\n'));
  await b.close();
})();
