import { expect, test, type Locator } from '@playwright/test';

const press = (el: Locator, touch: boolean | undefined) => (touch ? el.tap() : el.click());

for (const safariFocus of [false, true]) {
  test.describe(safariFocus ? 'with Safari focus rules' : 'with default focus', () => {
    if (safariFocus) {
      // Safari (iOS and macOS) does not focus a link on click: focus just leaves the old element
      // (relatedTarget null). Linux WebKit and Chrome do focus it, so simulate Safari here.
      test.beforeEach(async ({ page }) => {
        await page.addInitScript(() =>
          document.addEventListener(
            'mousedown',
            (e) => {
              if (!(e.target as Element).closest?.('a')) return;
              e.preventDefault();
              (document.activeElement as HTMLElement | null)?.blur();
            },
            true,
          ),
        );
      });
    }

    for (const path of ['/', '/blog/', '/resume/']) {
      test(`switches ${path} to English`, async ({ page }, info) => {
        const touch = info.project.use.hasTouch;
        await page.goto(path);
        await press(page.locator('.lang-btn'), touch);
        await press(page.locator('.lang-list a[hreflang="en"]'), touch);
        await expect(page).toHaveURL(new RegExp(`/en${path}$`));
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      });
    }
  });
}

test('menu closes on outside tap, Escape and the button', async ({ page }, info) => {
  const touch = info.project.use.hasTouch;
  const list = page.locator('.lang-list');
  const btn = page.locator('.lang-btn');
  await page.goto('/resume/');

  await press(btn, touch);
  await expect(list).toBeVisible();
  // the footer: never under the dropdown, unlike the heading on a narrow screen
  await press(page.locator('.site-footer'), touch);
  await expect(list).toBeHidden();

  await press(btn, touch);
  await expect(list).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(btn).toBeFocused();

  await press(btn, touch);
  await press(btn, touch);
  await expect(list).toBeHidden();
});
