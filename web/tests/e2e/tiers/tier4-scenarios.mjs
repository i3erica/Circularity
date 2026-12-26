/**
 * Tier 4 — Real-World User Scenarios, Live Zero-Tracking & Flow-Preserving Audits
 */
import { assert, createSuite } from '../lib/assert.mjs';
import { wait } from '../lib/cdp.mjs';
import {
  clickControl,
  closeDrawer,
  getCanvasSignature,
  getPageSnapshot,
  isDrawerOpen,
  openDrawer,
  resetPageStorage,
} from '../lib/selectors.mjs';

export function buildTier4Suite() {
  const suite = createSuite('Tier 4 — Scenarios, Privacy & Flow Audit');

  suite.test('T4-01', 'First-time user sees diegetic prompt with zero tutorial wall, zero cookie banner, zero popup', async ({ cdp, url, dialogs }) => {
    await cdp.navigate(url, 400);
    await resetPageStorage(cdp);
    await cdp.reload(500);

    const snap = await getPageSnapshot(cdp);
    assert(snap.hasCanvas, 'Canvas missing for first-time user');
    assert(dialogs.length === 0, `Unexpected blocking JS dialog on launch: ${dialogs.map((d) => d.message).join(', ')}`);
    assert(!(await isDrawerOpen(cdp)), 'Drawer/modal must not auto-open on first launch');

    const text = snap.bodyText;
    assert(!/accept cookies|cookie consent|privacy banner|allow tracking/i.test(text), 'Detected cookie/tracking banner');
    assert(/tap|space|start/i.test(text), `Expected concise diegetic start cue (TAP/SPACE), got: ${text.slice(0, 160)}`);
    assert(text.length < 400, `Expected minimal diegetic UI on title screen (no tutorial wall), got ${text.length} chars`);
  });

  suite.test('T4-02', 'Live zero-tracking audit: zero outbound requests beyond localhost and zero cookies', async ({ cdp, url, networkRequests, clearTelemetry }) => {
    clearTelemetry();
    await cdp.navigate(url, 500);
    // Exercise user interactions: start game, tap, open drawer, preview theme, close
    await cdp.pressKey(' ', 'Space', 32);
    await wait(250);
    await openDrawer(cdp);
    await wait(250);
    await clickControl(cdp, 'solar dusk|spectrum prism|emerald circuit');
    await wait(200);
    await closeDrawer(cdp);
    await wait(250);

    const allowedOrigins = ['http://127.0.0.1', 'http://localhost', 'data:', 'blob:', 'about:'];
    const outbound = networkRequests.filter(
      (req) => req.url && !allowedOrigins.some((prefix) => req.url.startsWith(prefix))
    );
    assert(
      outbound.length === 0,
      `Forbidden outbound network requests detected:\n  - ${outbound.map((r) => `${r.method} ${r.url}`).join('\n  - ')}`
    );

    const cookieRes = await cdp.send('Network.getAllCookies');
    const cookies = cookieRes?.cookies || [];
    assert(cookies.length === 0, `Expected zero browser cookies, found: ${cookies.map((c) => c.name).join(', ')}`);
    const docCookie = await cdp.evaluate('document.cookie');
    assert(docCookie === '', `Expected empty document.cookie, found: ${docCookie}`);
  });

  suite.test('T4-03', 'Flow-preserving monetization: no upsell interrupts gameplay; external links use noopener noreferrer', async ({ cdp, url, dialogs }) => {
    await cdp.navigate(url, 400);
    // Start active play and tap multiple times
    await cdp.pressKey(' ', 'Space', 32);
    for (let i = 0; i < 6; i++) {
      await wait(120);
      await cdp.pressKey(' ', 'Space', 32);
    }
    await wait(300);
    assert(!(await isDrawerOpen(cdp)), 'No monetization modal/drawer should interrupt active gameplay');
    assert(dialogs.length === 0, 'No blocking dialog should appear during gameplay');

    // Open Supporter drawer quietly on explicit user click
    await openDrawer(cdp);
    await wait(200);
    const unsafeLinks = await cdp.evaluate(`(() => {
      return Array.from(document.querySelectorAll('a[href^="http"]')).filter(a => {
        const rel = (a.getAttribute('rel') || '').toLowerCase();
        return !rel.includes('noopener') || !rel.includes('noreferrer');
      }).map(a => a.getAttribute('href'));
    })()`);
    assert(
      unsafeLinks.length === 0,
      `External links must have rel="noopener noreferrer": ${unsafeLinks.join(', ')}`
    );
    await closeDrawer(cdp);
  });

  suite.test('T4-04', 'Offline PWA readiness: manifest link present and assets load cleanly from localhost', async ({ cdp, url }) => {
    await cdp.navigate(url, 500);
    const pwaInfo = await cdp.evaluate(`(() => {
      const link = document.querySelector('link[rel="manifest"]');
      const href = link ? link.getAttribute('href') : null;
      const cspMeta = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
      const csp = cspMeta ? cspMeta.getAttribute('content') || '' : '';
      return { hasManifestLink: !!link, href, csp };
    })()`);
    assert(pwaInfo.hasManifestLink, 'Missing <link rel="manifest"> in document');
    assert(
      /connect-src\s+'none'/i.test(pwaInfo.csp),
      `Expected strict connect-src 'none' CSP to remain active, got: ${pwaInfo.csp || '(missing)'}`
    );

    const manifestUrl = new URL(pwaInfo.href || 'manifest.webmanifest', url);
    const manifestRes = await fetch(manifestUrl);
    assert(manifestRes.ok, `Manifest at ${manifestUrl} returned HTTP ${manifestRes.status}`);
    const manifestJson = await manifestRes.json();
    assert(!!manifestJson.name, `Manifest at ${manifestUrl} missing required "name" field`);

    for (const asset of ['sw.js', 'icon.svg']) {
      const assetUrl = new URL(asset, url);
      const assetRes = await fetch(assetUrl);
      assert(assetRes.ok, `PWA asset at ${assetUrl} returned HTTP ${assetRes.status}`);
    }
  });

  suite.test('T4-05', 'Zero console errors and zero uncaught exceptions across full play + drawer session', async ({ cdp, url, consoleErrors, pageErrors, clearTelemetry }) => {
    clearTelemetry();
    await cdp.navigate(url, 450);
    await cdp.pressKey(' ', 'Space', 32);
    await wait(300);
    const sig1 = await getCanvasSignature(cdp);
    await openDrawer(cdp);
    await wait(200);
    await clickControl(cdp, '\\bclassic\\b');
    await closeDrawer(cdp);
    await wait(300);
    const sig2 = await getCanvasSignature(cdp);

    assert(sig1 && sig2 && sig2.nonZero > 10, 'Canvas did not remain rendered across session');
    assert(
      consoleErrors.length === 0,
      `Console errors detected:\n  - ${consoleErrors.join('\n  - ')}`
    );
    assert(
      pageErrors.length === 0,
      `Uncaught page exceptions detected:\n  - ${pageErrors.join('\n  - ')}`
    );
  });

  return suite;
}
