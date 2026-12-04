import { expect, test, type Page } from '@playwright/test';

/** Resize, then let the page's resize handlers (card sizing) run before measuring. */
async function resizeTo(page: Page, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

/** Where the header's title and nav sit, and whether the page scrolls sideways. */
async function headerLayout(page: Page) {
  return page.evaluate(() => {
    const t = document.querySelector('.site-title')!.getBoundingClientRect();
    const n = document.querySelector('.site-nav')!.getBoundingClientRect();
    const wrapped = n.top >= t.bottom - 1;
    return {
      overlap: !wrapped && n.left < t.right,
      wrapped,
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
}

for (const path of ['/', '/en/']) {
  test(`header title and nav never overlap (${path})`, async ({ page }) => {
    await page.goto(path);
    for (const width of [320, 360, 375, 402, 430, 480, 520, 768, 1280]) {
      await resizeTo(page, width);
      const layout = await headerLayout(page);
      expect.soft(layout.overlap, `overlap at ${width}px`).toBe(false);
      expect.soft(layout.overflowX, `sideways scroll at ${width}px`).toBe(false);
      // only the smallest phones may push the nav onto a second line
      if (width >= 360) expect.soft(layout.wrapped, `nav wrapped at ${width}px`).toBe(false);
    }
  });
}

test('no page scrolls sideways', async ({ page }) => {
  await page.goto('/blog/');
  const post = await page.locator('main a[href*="/blog/"]').last().getAttribute('href');
  const paths = ['/', '/blog/', '/resume/', '/en/', '/en/blog/', '/en/resume/', '/404'];
  if (post) paths.push(post);
  for (const path of paths) {
    await page.goto(path);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect.soft(wide, `${path} scrolls sideways`).toBe(false);
  }
});
