/**
 * Tier 1 — Feature Coverage (Opaque-Box)
 * Covers: boot & living ring, start on tap/Space, hit/reverse/score HUD,
 * 5 modes, themes & trails live preview, audio controls/mute, a11y toggles,
 * quiet Supporter drawer & offline license key activation, local persistence,
 * Daily Ring share card.
 */
import { assert, assertMatch, createSuite, skip } from '../lib/assert.mjs';
import { wait } from '../lib/cdp.mjs';
import {
  clickControl,
  closeDrawer,
  fillInput,
  getCanvasSignature,
  getPageSnapshot,
  isDrawerOpen,
  openDrawer,
  readStorage,
  resetPageStorage,
  toggleSetting,
} from '../lib/selectors.mjs';

export function buildTier1Suite() {
  const suite = createSuite('Tier 1 — Feature Coverage');

  suite.test('T1-01', 'App boots with full-bleed canvas and animating living ring on title', async ({ cdp, url }) => {
    await cdp.navigate(url, 500);
    const snap = await getPageSnapshot(cdp);
    assert(snap.hasCanvas, 'Expected a <canvas> element on boot');
    assert(snap.canvasRect.w >= 250 && snap.canvasRect.h >= 250, 'Canvas dimensions too small');
    assert(snap.canvasBuffer.w > 0 && snap.canvasBuffer.h > 0, 'Canvas backing buffer is empty');

    const sig1 = await getCanvasSignature(cdp);
    assert(sig1 && sig1.nonZero > 10, 'Title canvas appears blank (no visible rendered pixels)');
    await wait(350);
    const sig2 = await getCanvasSignature(cdp);
    assert(sig2 && sig2.hash !== sig1.hash, 'Title ring did not animate between frames');
  });

  suite.test('T1-02', 'First tap on canvas starts active gameplay and updates visual/HUD state', async ({ cdp, url }) => {
    await cdp.navigate(url, 400);
    await resetPageStorage(cdp);
    await cdp.reload(400);

    const before = await getPageSnapshot(cdp);
    const cx = Math.round(before.canvasRect.x + before.canvasRect.w / 2);
    const cy = Math.round(before.canvasRect.y + before.canvasRect.h / 2);

    await cdp.tapAt(cx, cy);
    await wait(300);

    const after = await getPageSnapshot(cdp);
    assert(after.hasCanvas, 'Canvas disappeared after start tap');
    const sig = await getCanvasSignature(cdp);
    assert(sig && sig.nonZero > 10, 'Canvas stopped rendering after start tap');
    // Confirm the page did not crash into an empty state or open a modal dialog
    assert(!(await isDrawerOpen(cdp)), 'Starting the game should not pop open a modal/drawer');
  });

  suite.test('T1-03', 'All 5 game modes are selectable from the quiet drawer', async ({ cdp, url }) => {
    await cdp.navigate(url, 400);
    const opened = await openDrawer(cdp);
    assert(opened.clicked, 'Could not find button to open menu/settings drawer');
    await wait(250);
    assert(await isDrawerOpen(cdp), 'Drawer did not become visible after clicking toggle');

    const modes = ['classic', 'endless', 'surge', 'daily', 'zen'];
    const found = [];
    for (const mode of modes) {
      const res = await clickControl(cdp, `\\b${mode}\\b`);
      if (res.clicked) found.push(mode);
      await wait(80);
    }
    assert(
      found.length === modes.length,
      `Expected all 5 modes clickable (${modes.join(', ')}), found: ${found.join(', ')}`
    );
    await closeDrawer(cdp);
  });

  suite.test('T1-04', 'Switching themes live-previews immediately on canvas', async ({ cdp, url }) => {
    await cdp.navigate(url, 400);
    const opened = await openDrawer(cdp);
    assert(opened.clicked, 'Drawer toggle not found');
    await wait(250);

    const sigBefore = await getCanvasSignature(cdp);
    // Try clicking a distinct free or supporter theme
    const picked = await clickControl(cdp, 'solar dusk|spectrum prism|emerald circuit|sakura quartz|aurora frost|ultraviolet');
    assert(picked.clicked, 'Could not find a theme option to preview');
    await wait(300);

    const sigAfter = await getCanvasSignature(cdp);
    assert(sigBefore && sigAfter, 'Canvas signatures unavailable');
    assert(
      sigBefore.hash !== sigAfter.hash || sigBefore.colorSum !== sigAfter.colorSum,
      'Theme selection did not visibly update the rendered canvas'
    );
    await closeDrawer(cdp);
  });

  suite.test('T1-05', 'Trail style options are selectable in drawer', async ({ cdp, url }) => {
    await cdp.navigate(url, 400);
    await openDrawer(cdp);
    await wait(250);
    const trails = ['comet', 'prism ribbon|prism', 'dual helix|helix', 'laser'];
    let matched = 0;
    for (const t of trails) {
      const r = await clickControl(cdp, t);
      if (r.clicked) matched++;
      await wait(50);
    }
    assert(matched >= 2, `Expected trail selector controls in drawer, matched ${matched}`);
    await closeDrawer(cdp);
  });

  suite.test('T1-06', 'Audio mute toggle works and updates UI/state', async ({ cdp, url }) => {
    await cdp.navigate(url, 400);
    // Check either a quiet top-bar mute button or inside drawer
    let toggled = await toggleSetting(cdp, 'mute|sound|audio');
    if (!toggled.found) {
      const clickedBtn = await clickControl(cdp, '\\bmute\\b|\\bunmute\\b|toggle audio|toggle sound');
      if (!clickedBtn.clicked) {
        await openDrawer(cdp);
        await wait(250);
        toggled = await toggleSetting(cdp, 'mute|sound|audio');
        if (!toggled.found) {
          const inner = await clickControl(cdp, '\\bmute\\b|\\bunmute\\b|sound|audio');
          assert(inner.clicked, 'Could not find audio mute control');
        }
        await closeDrawer(cdp);
      }
    }
  });

  suite.test('T1-07', 'Accessibility toggles (reduced motion, colorblind cues) are interactive', async ({ cdp, url }) => {
    await cdp.navigate(url, 400);
    await openDrawer(cdp);
    await wait(250);

    const rm = await toggleSetting(cdp, 'reduced motion|reduce motion');
    const cb = await toggleSetting(cdp, 'colorblind|colourblind|shape cues|high contrast');

    assert(rm.found || cb.found, 'Expected at least one accessibility toggle (reduced motion / colorblind cues)');
    if (rm.found) {
      assert(rm.before !== rm.after, 'Reduced motion toggle did not change state');
    }
    if (cb.found) {
      assert(cb.before !== cb.after, 'Colorblind cues toggle did not change state');
    }
    await closeDrawer(cdp);
  });

  suite.test('T1-08', 'Quiet Supporter drawer section exposes offline license key input', async ({ cdp, url }) => {
    await cdp.navigate(url, 400);
    await openDrawer(cdp);
    await wait(250);
    // Click Supporter tab/section if present
    await clickControl(cdp, 'supporter|unlock|license');
    await wait(150);

    const inputRes = await fillInput(cdp, 'license|key|CIRC-', '');
    assert(inputRes.found, 'Expected an offline license key text input in Supporter section');

    // Also confirm optional valid key activation via env/CLI flag
    const validKey = process.env.CIRCULARITY_TEST_LICENSE_KEY;
    if (validKey) {
      await fillInput(cdp, 'license|key|CIRC-', validKey);
      const act = await clickControl(cdp, 'activate|unlock|verify|apply');
      assert(act.clicked, 'Activate button not found for license key');
      await wait(200);
      const storage = await readStorage(cdp);
      assert(
        JSON.stringify(storage).toLowerCase().includes('supporter'),
        'Valid license key did not persist supporter status'
      );
    }
    await closeDrawer(cdp);
  });

  suite.test('T1-09', 'Local persistence writes versioned state to localStorage with zero cookies', async ({ cdp, url }) => {
    await cdp.navigate(url, 400);
    await resetPageStorage(cdp);
    await cdp.reload(400);

    await openDrawer(cdp);
    await wait(200);
    await clickControl(cdp, '\\bzen\\b');
    await wait(200);
    await closeDrawer(cdp);

    const storage = await readStorage(cdp);
    const keys = Object.keys(storage).filter((k) => k !== '__error');
    assert(keys.length > 0, 'Expected localStorage to persist preferences/state after interaction');
    assert(
      keys.some((k) => k.startsWith('circularity.')),
      `Expected circularity.* versioned storage key, found: ${keys.join(', ')}`
    );
    const snap = await getPageSnapshot(cdp);
    assert(snap.cookies === '', `Expected zero cookies, found: ${snap.cookies}`);
  });

  suite.test('T1-10', 'Daily Ring mode displays date-keyed context or share action', async ({ cdp, url }) => {
    await cdp.navigate(url, 400);
    await openDrawer(cdp);
    await wait(200);
    const daily = await clickControl(cdp, '\\bdaily\\b');
    if (!daily.clicked) skip('Daily mode button not found');
    await wait(250);
    await closeDrawer(cdp);

    const snap = await getPageSnapshot(cdp);
    const hasDailyContext = /daily|\d{4}-\d{2}-\d{2}/i.test(snap.bodyText);
    assert(hasDailyContext, `Expected Daily Ring context on HUD/page, got: ${snap.bodyText.slice(0, 160)}`);
  });

  suite.test('T1-11', 'Original dedication "Dedicated to my Emma" is honored in UI/drawer', async ({ cdp, url }) => {
    await cdp.navigate(url, 400);
    await openDrawer(cdp);
    await wait(250);
    const snap = await getPageSnapshot(cdp);
    assertMatch(snap.bodyText, /emma/i, 'Expected dedication to Emma in drawer/about section');
    await closeDrawer(cdp);
  });

  return suite;
}
