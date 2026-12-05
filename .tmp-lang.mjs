import { chromium } from 'playwright';

const browser = await chromium.launch();

async function login(page) {
  await page.goto('http://localhost:5173/connexion', { waitUntil: 'networkidle' });
  await page.selectOption('select[name="language"]', 'fr');
  await page.fill('input[name="identifier"]', 'Doyen@gmail.com');
  await page.fill('input[name="password"]', 'Doyen');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/app', { timeout: 30000 });
  await page.waitForTimeout(1200);
}

async function check(width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  await login(page);

  const before = await page.evaluate(() => ({
    headerSelects: document.querySelectorAll('header select[name="language"]').length,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  }));
  console.log(`${width} initial`, JSON.stringify(before));

  const trigger = page.locator('header button[aria-label="Langue"]');
  console.log(`${width} icon visible`, await trigger.isVisible());
  await trigger.click();
  await page.waitForTimeout(250);
  const menu = await page.evaluate(() => {
    const el = document.querySelector('header [role="menu"]');
    const r = el?.getBoundingClientRect();
    return r
      ? {
          left: Math.round(r.left),
          right: Math.round(r.right),
          top: Math.round(r.top),
          viewport: window.innerWidth,
          items: [...el.querySelectorAll('[role="menuitemradio"]')].map((b) => b.textContent?.trim()),
        }
      : null;
  });
  console.log(`${width} menu`, JSON.stringify(menu));
  await page.screenshot({ path: `/tmp/opencode/lang-menu-${width}.png` });

  await page.getByRole('menuitemradio', { name: 'English' }).click();
  await page.waitForTimeout(300);
  console.log(
    `${width} switched`,
    await page.evaluate(() => ({
      lang: document.documentElement.lang,
      menuOpen: !!document.querySelector('header [role="menu"]'),
      account: [...document.querySelectorAll('header button')].some((b) =>
        b.textContent?.includes('Account'),
      ),
    })),
  );

  await page.locator('header button[aria-label="Language"]').click();
  await page.getByRole('menuitemradio', { name: 'Français' }).click();
  await page.waitForTimeout(200);
  console.log(`${width} back`, await page.evaluate(() => document.documentElement.lang));

  await page.close();
}

await check(1280, 900);
await check(320, 700);
await browser.close();
