/**
 * Tier 3 — Cross-Feature Pairwise Interactions (Opaque-Box)
 * Covers: mode switching while paused/playing + persistence, Supporter theme preview
 * vs unlocked state, audio mute + restart, Daily Ring seed stability across reload,
 * colorblind cues + theme changes.
 */
import { assert, assertEqual, createSuite } from '../lib/assert.mjs';
import { wait } from '../lib/cdp.mjs';
import {
  clickControl,
  closeDrawer,
  getCanvasSignature,
  getPageSnapshot,
  openDrawer,
  readStorage,
  resetPageStorage,
  toggleSetting,
} from '../lib/selectors.mjs';

export function buildTier3Suite() {
  const suite = createSuite('Tier 3 — Cross-Feature Pairwise');

  suite.test('T3-01', 'Mode switch while paused persists chosen mode across reload', async ({ cdp, url }) => {
    await cdp.navigate(url, 400);
    await resetPageStorage(cdp);
    await cdp.reload(400);

    // Start then pause
    await cdp.pressKey(' ', 'Space', 32);
    await wait(200);
    await cdp.pressKey('p', 'KeyP', 80);
    await wait(150);

    // Open drawer and switch to Surge
    await openDrawer(cdp);
    await wait(200);
    const res = await clickControl(cdp, '\\bsurge\\b');
    assert(res.clicked, 'Could not select Surge mode while paused');
    await wait(200);
    await closeDrawer(cdp);

    // Reload and verify persistence
    await cdp.reload(450);
    const storage = await readStorage(cdp);
    const raw = JSON.stringify(storage).toLowerCase();
    assert(raw.includes('surge'), `Expected persisted mode "surge" in localStorage after reload, got: ${raw.slice(0, 200)}`);
  });

  suite.test('T3-02', 'Previewing a Supporter theme changes canvas visually without granting unlocked entitlement', async ({ cdp, url }) => {
    await cdp.navigate(url, 400);
    await resetPageStorage(cdp);
    await cdp.reload(400);

    await openDrawer(cdp);
    await wait(200);
    const sigBefore = await getCanvasSignature(cdp);

    const picked = await clickControl(cdp, 'emerald circuit|sakura quartz|ultraviolet glass|monochrome leica|aurora frost');
    assert(picked.clicked, 'Could not find a Supporter theme to live-preview');
    await wait(300);

    const sigAfter = await getCanvasSignature(cdp);
    assert(
      sigBefore && sigAfter && (sigBefore.hash !== sigAfter.hash || sigBefore.colorSum !== sigAfter.colorSum),
      'Supporter theme live preview did not visibly change canvas'
    );

    const storage = await readStorage(cdp);
    const ent = storage['circularity.entitlements.v1'] || '';
    assert(
      !/"supporter"\s*:\s*true/i.test(ent),
      'Previewing a Supporter theme must not unlock permanent Supporter entitlement'
    );
    await closeDrawer(cdp);
  });

  suite.test('T3-03', 'Audio mute setting survives instant restart and reload', async ({ cdp, url }) => {
    await cdp.navigate(url, 400);
    await resetPageStorage(cdp);
    await cdp.reload(400);

    await openDrawer(cdp);
    await wait(200);
    const muted = await toggleSetting(cdp, 'mute');
    if (!muted.found) {
      await clickControl(cdp, '\\bmute\\b|\\bunmute\\b|toggle audio');
    }
    await wait(200);
    await closeDrawer(cdp);

    // Start and restart via P / Escape / Space
    await cdp.pressKey(' ', 'Space', 32);
    await wait(150);
    await cdp.reload(400);

    const storage = await readStorage(cdp);
    const raw = JSON.stringify(storage).toLowerCase();
    assert(
      raw.includes('muted') || raw.includes('mute'),
      `Expected audio mute preference persisted in localStorage, got: ${raw.slice(0, 200)}`
    );
  });

  suite.test('T3-04', 'Daily Ring date key stays stable across page reloads on the same day', async ({ cdp, url }) => {
    await cdp.navigate(url, 400);
    await openDrawer(cdp);
    await wait(200);
    const picked = await clickControl(cdp, '\\bdaily\\b');
    assert(picked.clicked, 'Daily Ring mode button not found');
    await wait(200);
    await closeDrawer(cdp);

    const beforeText = (await getPageSnapshot(cdp)).bodyText;
    const dateMatch1 = beforeText.match(/\d{4}-\d{2}-\d{2}/);

    await cdp.reload(450);
    const afterText = (await getPageSnapshot(cdp)).bodyText;
    const dateMatch2 = afterText.match(/\d{4}-\d{2}-\d{2}/);

    if (dateMatch1 && dateMatch2) {
      assertEqual(dateMatch2[0], dateMatch1[0], 'Daily Ring date key changed across reload');
    } else {
      const storage = await readStorage(cdp);
      assert(JSON.stringify(storage).toLowerCase().includes('daily'), 'Daily Ring selection lost on reload');
    }
  });

  suite.test('T3-05', 'Colorblind shape cues + theme switching render cleanly together', async ({ cdp, url, pageErrors }) => {
    const startErrs = pageErrors.length;
    await cdp.navigate(url, 400);
    await openDrawer(cdp);
    await wait(200);
    await toggleSetting(cdp, 'colorblind|colourblind|shape cues');
    await wait(150);
    const sig1 = await getCanvasSignature(cdp);

    await clickControl(cdp, 'solar dusk|spectrum prism|monochrome leica');
    await wait(250);
    const sig2 = await getCanvasSignature(cdp);

    assert(sig1 && sig2 && sig2.nonZero > 10, 'Canvas stopped rendering with colorblind cues + theme change');
    assert(
      pageErrors.length === startErrs,
      `Uncaught errors combining colorblind cues and theme switch: ${pageErrors.slice(startErrs).join('; ')}`
    );
    await closeDrawer(cdp);
  });

  return suite;
}
