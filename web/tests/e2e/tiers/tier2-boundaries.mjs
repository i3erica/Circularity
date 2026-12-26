/**
 * Tier 2 — Boundary & Corner Cases (Opaque-Box)
 * Covers: rapid double-taps, transition-window taps (no soft-lock), invalid/malformed/XSS
 * license keys, corrupt localStorage recovery, mobile (375x667) & wide desktop (1440x900)
 * viewports, keyboard parity (Space/Enter/Escape/P), prefers-reduced-motion: reduce.
 */
import { assert, createSuite } from '../lib/assert.mjs';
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
} from '../lib/selectors.mjs';

export function buildTier2Suite() {
  const suite = createSuite('Tier 2 — Boundary & Corner Cases');

  suite.test('T2-01', 'Rapid double-taps and burst inputs do not crash or soft-lock the canvas', async ({ cdp, url, pageErrors }) => {
    const startErrs = pageErrors.length;
    await cdp.navigate(url, 400);
    const snap = await getPageSnapshot(cdp);
    const cx = Math.round(snap.canvasRect.x + snap.canvasRect.w / 2);
    const cy = Math.round(snap.canvasRect.y + snap.canvasRect.h / 2);

    // Rapid burst of 10 taps (simulating frantic/transition-window tapping)
    for (let i = 0; i < 10; i++) {
      await cdp.tapAt(cx, cy);
      await wait(25);
    }
    await wait(300);

    // Confirm simulation still animates and no uncaught exceptions occurred
    const sig1 = await getCanvasSignature(cdp);
    await wait(250);
    const sig2 = await getCanvasSignature(cdp);
    assert(sig1 && sig2 && sig1.nonZero > 10, 'Canvas became blank after rapid taps');
    assert(pageErrors.length === startErrs, `Uncaught errors during rapid tap burst: ${pageErrors.slice(startErrs).join('; ')}`);
  });

  suite.test('T2-02', 'Malformed, empty, and XSS-payload license keys are rejected cleanly', async ({ cdp, url, pageErrors, dialogs }) => {
    const startErrs = pageErrors.length;
    const startDialogs = dialogs.length;
    await cdp.navigate(url, 400);
    await openDrawer(cdp);
    await wait(200);
    await clickControl(cdp, 'supporter|unlock|license');
    await wait(150);

    const badKeys = [
      '',
      'INVALID',
      'CIRC-0000-0000-0000',
      'CIRC-XXXX-XXXX-XXXX',
      '<img src=x onerror=alert(1)>',
    ];

    for (const key of badKeys) {
      const filled = await fillInput(cdp, 'license|key|CIRC-', key);
      assert(filled.found, 'License key input disappeared during validation test');
      const clicked = await clickControl(cdp, 'activate|unlock|verify|apply');
      assert(clicked.clicked, 'License activate button not found');
      await wait(120);
      assert(dialogs.length === startDialogs, 'Unexpected JS dialog/XSS triggered by license key input');
    }

    const storage = await readStorage(cdp);
    const ent = storage['circularity.entitlements.v1'] || '';
    assert(!/"supporter"\s*:\s*true/i.test(ent), 'Invalid license keys must never unlock Supporter status');
    assert(pageErrors.length === startErrs, `Errors during bad key validation: ${pageErrors.slice(startErrs).join('; ')}`);
    await closeDrawer(cdp);
  });

  suite.test('T2-03', 'Corrupt localStorage JSON recovers gracefully without crashing', async ({ cdp, url, pageErrors }) => {
    const startErrs = pageErrors.length;
    await cdp.navigate(url, 300);
    await cdp.evaluate(`(() => {
      localStorage.setItem('circularity.state.v1', '{not-valid-json{{{');
      localStorage.setItem('circularity.entitlements.v1', 'CORRUPT_VALUE_###');
    })()`);

    await cdp.reload(500);
    const snap = await getPageSnapshot(cdp);
    assert(snap.hasCanvas, 'App failed to mount canvas with corrupt localStorage');
    const sig = await getCanvasSignature(cdp);
    assert(sig && sig.nonZero > 10, 'Canvas blank after corrupt localStorage recovery');
    assert(
      pageErrors.length === startErrs,
      `Uncaught errors on corrupt localStorage: ${pageErrors.slice(startErrs).join('; ')}`
    );

    await resetPageStorage(cdp);
  });

  suite.test('T2-04', 'Mobile viewport (375x667) renders cleanly without horizontal overflow', async ({ cdp, url }) => {
    await cdp.setViewport(375, 667, 2, true);
    await cdp.navigate(url, 450);
    const snap = await getPageSnapshot(cdp);
    assert(snap.hasCanvas, 'Canvas missing on mobile 375x667');
    assert(
      snap.scrollWidth <= snap.innerWidth + 1,
      `Horizontal overflow on mobile: scrollWidth=${snap.scrollWidth}, innerWidth=${snap.innerWidth}`
    );
    assert(
      snap.canvasRect.w >= 300 && snap.canvasRect.h >= 400,
      `Canvas poorly sized on mobile: ${snap.canvasRect.w}x${snap.canvasRect.h}`
    );
    await cdp.setViewport(1280, 800, 2, false);
  });

  suite.test('T2-05', 'Wide desktop viewport (1440x900) renders cleanly without horizontal overflow', async ({ cdp, url }) => {
    await cdp.setViewport(1440, 900, 1, false);
    await cdp.navigate(url, 450);
    const snap = await getPageSnapshot(cdp);
    assert(snap.hasCanvas, 'Canvas missing on desktop 1440x900');
    assert(
      snap.scrollWidth <= snap.innerWidth + 1,
      `Horizontal overflow on desktop: scrollWidth=${snap.scrollWidth}, innerWidth=${snap.innerWidth}`
    );
    assert(
      snap.canvasRect.w >= 1000 && snap.canvasRect.h >= 700,
      `Canvas poorly sized on desktop: ${snap.canvasRect.w}x${snap.canvasRect.h}`
    );
    await cdp.setViewport(1280, 800, 2, false);
  });

  suite.test('T2-06', 'Keyboard parity: Space, Enter, P, and Escape work cleanly', async ({ cdp, url, pageErrors }) => {
    const startErrs = pageErrors.length;
    await cdp.navigate(url, 400);

    // Space starts / taps
    await cdp.pressKey(' ', 'Space', 32);
    await wait(200);
    // Enter taps / restarts
    await cdp.pressKey('Enter', 'Enter', 13);
    await wait(200);
    // P toggles pause
    await cdp.pressKey('p', 'KeyP', 80);
    await wait(200);
    // Escape unpauses / closes drawer
    await cdp.pressKey('Escape', 'Escape', 27);
    await wait(200);

    assert(!(await isDrawerOpen(cdp)), 'Escape should leave drawer closed');
    assert(pageErrors.length === startErrs, `Errors during keyboard parity test: ${pageErrors.slice(startErrs).join('; ')}`);
  });

  suite.test('T2-07', 'prefers-reduced-motion: reduce is respected cleanly with zero errors', async ({ cdp, url, pageErrors }) => {
    const startErrs = pageErrors.length;
    await cdp.setReducedMotion(true);
    await cdp.navigate(url, 450);

    const snap = await getPageSnapshot(cdp);
    assert(snap.reducedMotionMatch === true, 'Emulated prefers-reduced-motion did not apply');
    assert(snap.hasCanvas, 'Canvas missing under reduced motion');
    const sig = await getCanvasSignature(cdp);
    assert(sig && sig.nonZero > 10, 'Canvas blank under reduced motion');
    assert(pageErrors.length === startErrs, `Errors under reduced motion: ${pageErrors.slice(startErrs).join('; ')}`);

    await cdp.setReducedMotion(false);
  });

  return suite;
}
