#!/usr/bin/env node
/**
 * Circularity (2026 Elite Edition) — Zero-Dependency Opaque-Box E2E Test Runner
 *
 * Usage:
 *   node web/tests/e2e/run-e2e.mjs
 *   node web/tests/e2e/run-e2e.mjs --static-only
 *   node web/tests/e2e/run-e2e.mjs --tiers=static,1,2,3,4
 *   node web/tests/e2e/run-e2e.mjs --dist=web/dist
 *   node web/tests/e2e/run-e2e.mjs --base-url=http://127.0.0.1:4173
 *   node web/tests/e2e/run-e2e.mjs --json
 *
 * Optional env:
 *   CHROME_PATH                 Override path to google-chrome/chromium
 *   CIRCULARITY_TEST_LICENSE_KEY Optional valid offline Supporter key to test unlock flow
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { runSuites } from './lib/assert.mjs';
import { isChromeAvailable, launchBrowserSession } from './lib/cdp.mjs';
import { startStaticServer } from './lib/server.mjs';
import { buildStaticAuditSuite } from './tiers/static-audit.mjs';
import { buildTier1Suite } from './tiers/tier1-features.mjs';
import { buildTier2Suite } from './tiers/tier2-boundaries.mjs';
import { buildTier3Suite } from './tiers/tier3-pairwise.mjs';
import { buildTier4Suite } from './tiers/tier4-scenarios.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, '../..');
const REPO_ROOT = path.resolve(WEB_ROOT, '..');

function parseArgs(argv) {
  const opts = {
    staticOnly: false,
    json: false,
    tiers: new Set(['static', '1', '2', '3', '4']),
    distRoot: path.join(WEB_ROOT, 'dist'),
    baseUrl: null,
  };

  for (const arg of argv) {
    if (arg === '--static-only') {
      opts.staticOnly = true;
      opts.tiers = new Set(['static']);
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg.startsWith('--tiers=')) {
      opts.tiers = new Set(arg.slice('--tiers='.length).split(',').map((s) => s.trim().toLowerCase()));
    } else if (arg.startsWith('--dist=')) {
      opts.distRoot = path.resolve(process.cwd(), arg.slice('--dist='.length));
    } else if (arg.startsWith('--base-url=')) {
      opts.baseUrl = arg.slice('--base-url='.length);
    } else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node web/tests/e2e/run-e2e.mjs [--static-only] [--tiers=static,1,2,3,4] [--dist=PATH] [--base-url=URL] [--json]');
      process.exit(0);
    }
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const needsBrowser = !opts.staticOnly && ['1', '2', '3', '4'].some((t) => opts.tiers.has(t));

  const context = {
    repoRoot: REPO_ROOT,
    webRoot: WEB_ROOT,
    distRoot: opts.distRoot,
    url: opts.baseUrl,
    cdp: null,
    networkRequests: [],
    consoleErrors: [],
    pageErrors: [],
    dialogs: [],
    clearTelemetry: () => {},
  };

  let serverHandle = null;
  let browserHandle = null;

  try {
    const suites = [];
    if (opts.tiers.has('static')) suites.push(buildStaticAuditSuite());

    if (needsBrowser) {
      if (!isChromeAvailable()) {
        throw new Error('google-chrome/chromium not found. Run with --static-only or set CHROME_PATH.');
      }

      if (!context.url) {
        const serveDir = fs.existsSync(path.join(opts.distRoot, 'index.html'))
          ? opts.distRoot
          : fs.existsSync(path.join(WEB_ROOT, 'index.html'))
            ? WEB_ROOT
            : null;
        if (!serveDir) {
          throw new Error(
            `No built app found at ${opts.distRoot}/index.html or ${WEB_ROOT}/index.html. Run "npm run build" in web/ or pass --static-only.`
          );
        }
        serverHandle = await startStaticServer(serveDir);
        context.url = serverHandle.url;
        if (!opts.json) {
          console.log(`Serving ${serveDir} at ${context.url}`);
        }
      }

      browserHandle = await launchBrowserSession({ width: 1280, height: 800 });
      context.cdp = browserHandle.cdp;
      context.networkRequests = browserHandle.networkRequests;
      context.consoleErrors = browserHandle.consoleErrors;
      context.pageErrors = browserHandle.pageErrors;
      context.dialogs = browserHandle.dialogs;
      context.clearTelemetry = browserHandle.clearTelemetry;

      if (opts.tiers.has('1')) suites.push(buildTier1Suite());
      if (opts.tiers.has('2')) suites.push(buildTier2Suite());
      if (opts.tiers.has('3')) suites.push(buildTier3Suite());
      if (opts.tiers.has('4')) suites.push(buildTier4Suite());
    }

    const summary = await runSuites(suites, context, { json: opts.json });

    if (opts.json) {
      console.log(JSON.stringify(summary, null, 2));
    } else {
      console.log(
        `\nSummary: ${summary.passed} passed, ${summary.failed} failed, ${summary.skipped} skipped (${summary.total} total) in ${summary.durationMs}ms`
      );
    }

    process.exitCode = summary.failed > 0 ? 1 : 0;
  } finally {
    if (browserHandle) await browserHandle.close();
    if (serverHandle) await serverHandle.close();
  }
}

main().catch((err) => {
  console.error(`E2E runner error: ${err?.message || err}`);
  process.exit(1);
});
