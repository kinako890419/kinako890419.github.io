import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

const W = 128;
const H = 72;

// No shine, tilt or flip animation: the screenshot shows only the sprite and what sits on it.
// The turned-away face is hidden too: headless Linux WebKit ignores backface-visibility and would
// draw it (mirrored) over the face being checked. opacity, not visibility: the ▸ link cursors set
// their own visibility on touch screens.
const STILL_CARD = `
  .face__holo { display: none !important; }
  .card-tilt { transform: none !important; }
  .card-inner { transition: none !important; }
  .card-scene:not([data-flipped]) .face--back,
  .card-scene[data-flipped] .face--front { opacity: 0 !important; }
`;

/** Pause the visible face's sprite on each frame and check the card shows exactly that frame. */
async function checkFrames(page: Page, side: 'front' | 'back') {
  const face = page.locator(`[data-face="${side}"]`);
  const { sheetUrl, times, covered } = await face.evaluate((el, W) => {
    const art = el.querySelector<HTMLElement>('.face__art')!;
    const anim = art.getAnimations()[0];
    const duration = Number(anim.effect!.getComputedTiming().duration);
    const times = (anim.effect as KeyframeEffect).getKeyframes().map((k) => Number(k.computedOffset) * duration + 1);

    // card pixels hidden under links (and their ▸ cursor in the left gutter), the status emoji and
    // the flip button, with a 1 px margin
    const box = el.getBoundingClientRect();
    const u = box.width / W;
    const covered = [...el.querySelectorAll('.face__links a, .face__status, .face__flip')].map((n) => {
      const r = n.getBoundingClientRect();
      const gutter = n.matches('a') ? parseFloat(getComputedStyle(n).fontSize) * 1.1 : 0;
      return [
        Math.floor((r.left - gutter - box.left) / u) - 1,
        Math.floor((r.top - box.top) / u) - 1,
        Math.ceil((r.right - box.left) / u) + 1,
        Math.ceil((r.bottom - box.top) / u) + 1,
      ];
    });
    return { sheetUrl: art.dataset.sheet!, times, covered };
  }, W);

  // the sprite sheet's own pixels, to compare against
  const res = await page.request.get(sheetUrl);
  const sheet = await sharp(await res.body())
    .ensureAlpha()
    .raw()
    .toBuffer();

  const isCovered = (x: number, y: number) =>
    covered.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1);

  for (const [i, t] of times.entries()) {
    await face.evaluate((el, t) => {
      for (const a of el.getAnimations({ subtree: true })) {
        a.pause();
        a.currentTime = t;
      }
    }, t);
    const shot = await sharp(await face.screenshot())
      .raw()
      .toBuffer({ resolveWithObject: true });
    const k = shot.info.width / W; // device px per sprite px
    let checked = 0;
    const wrong: string[] = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const s = ((i * H + y) * W + x) * 4;
        if (sheet[s + 3] < 255 || isCovered(x, y)) continue; // only opaque, uncovered sprite pixels
        const p = (Math.floor((y + 0.5) * k) * shot.info.width + Math.floor((x + 0.5) * k)) * shot.info.channels;
        const d = Math.max(
          Math.abs(shot.data[p] - sheet[s]),
          Math.abs(shot.data[p + 1] - sheet[s + 1]),
          Math.abs(shot.data[p + 2] - sheet[s + 2]),
        );
        checked++;
        if (d > 8) wrong.push(`(${x},${y})`);
      }
    }
    expect(checked, `${side} frame ${i}: pixels checked`).toBeGreaterThan(1000);
    expect(wrong.length, `${side} frame ${i}: pixels unlike the sprite, e.g. ${wrong.slice(0, 5).join(' ')}`).toBe(0);
  }
}

test('card shows each sprite frame exactly, front and back', async ({ page }) => {
  await page.goto('/');
  await page.addStyleTag({ content: STILL_CARD });
  await checkFrames(page, 'front');

  await page.locator('[data-face="front"] .face__flip').click();
  await expect(page.locator('[data-card]')).toHaveAttribute('data-flipped', '');
  await checkFrames(page, 'back');
});

test('card keeps showing whole frames after the window resizes', async ({ page }) => {
  await page.goto('/');
  await page.addStyleTag({ content: STILL_CARD });
  const size = page.viewportSize()!;
  // the card unit (--u) changes with the window, e.g. an iOS toolbar or rotation
  await page.setViewportSize({ width: Math.round(size.width * 0.8), height: Math.round(size.height * 0.7) });
  await page.waitForTimeout(100);
  await checkFrames(page, 'front');
});
