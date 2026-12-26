/**
 * Static Privacy, CSP, PWA, and Legacy Preservation Audit.
 * Runs purely against files on disk (no browser needed).
 */
import fs from 'node:fs';
import path from 'node:path';
import { assert, assertIncludes, assertMatch, createSuite, skip } from '../lib/assert.mjs';

const FORBIDDEN_PATTERNS = [
  { name: 'Google Analytics / GTM', re: /google-analytics\.com|googletagmanager\.com|\bgtag\s*\(|\bga\s*\(\s*['"]send/i },
  { name: 'Ad / DoubleClick / AdSense', re: /googlesyndication\.com|doubleclick\.net|adsbygoogle/i },
  { name: 'Tracking / Telemetry SDK', re: /\bmixpanel\b|\bamplitude\b|\bposthog\b|\bsegment\.(io|com)\b|\bhotjar\b|\bclarity\.ms\b|\bsentry\.io\b|\bfirebase\b|\bplausible\.io\b|\bumami\b/i },
  { name: 'Facebook Pixel', re: /connect\.facebook\.net|\bfbq\s*\(/i },
  { name: 'Navigator sendBeacon', re: /navigator\.sendBeacon\s*\(/ },
  { name: 'document.cookie write', re: /document\.cookie\s*=/ },
  { name: 'External CDN fonts/scripts', re: /https?:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)/i },
  { name: 'Runtime fetch/XHR/WebSocket to remote URL', re: /\bfetch\s*\(\s*['"`]https?:\/\/|new\s+WebSocket\s*\(\s*['"`]wss?:\/\/|new\s+EventSource\s*\(\s*['"`]https?:\/\//i },
];

function walkFiles(dir, exts) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

export function buildStaticAuditSuite() {
  const suite = createSuite('Static Privacy, CSP & PWA Audit');

  suite.test('S-01', 'Legacy 2018 Swift/SpriteKit files remain preserved', ({ repoRoot }) => {
    const legacyScene = path.join(repoRoot, 'Circularity', 'GameScene.swift');
    assert(fs.existsSync(legacyScene), `Expected legacy file to exist: ${legacyScene}`);
  });

  suite.test('S-02', 'web/index.html exists and enforces strict CSP with connect-src none', ({ webRoot }) => {
    const indexPath = path.join(webRoot, 'index.html');
    if (!fs.existsSync(indexPath)) skip('web/index.html not built yet');
    const html = fs.readFileSync(indexPath, 'utf8');
    assertMatch(
      html,
      /http-equiv\s*=\s*["']Content-Security-Policy["']/i,
      'Missing Content-Security-Policy meta tag'
    );
    assertIncludes(html, "connect-src 'none'", "CSP must include connect-src 'none'");
    assertIncludes(html, "default-src 'self'", "CSP must include default-src 'self'");
    assertIncludes(html, "script-src 'self'", "CSP must include script-src 'self'");
  });

  suite.test('S-03', 'Zero external <script>, <link>, or font tags in web/index.html', ({ webRoot }) => {
    const indexPath = path.join(webRoot, 'index.html');
    if (!fs.existsSync(indexPath)) skip('web/index.html not built yet');
    const html = fs.readFileSync(indexPath, 'utf8');
    const externalTag = /<(script|link|img)[^>]+(?:src|href)\s*=\s*["']https?:\/\//i;
    assert(!externalTag.test(html), `Found external resource tag in web/index.html: ${html.match(externalTag)?.[0]}`);
  });

  suite.test('S-04', 'Static scan of web/src/ finds zero analytics, telemetry, ad SDKs, cookies, or beacons', ({ webRoot }) => {
    const srcDir = path.join(webRoot, 'src');
    if (!fs.existsSync(srcDir)) skip('web/src/ not created yet');
    const files = walkFiles(srcDir, ['.ts', '.tsx', '.js', '.mjs', '.css', '.html']);
    assert(files.length > 0, 'Expected at least one source file under web/src/');

    const violations = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const pat of FORBIDDEN_PATTERNS) {
        const match = content.match(pat.re);
        if (match) {
          violations.push(`${path.relative(webRoot, file)}: [${pat.name}] matched "${match[0]}"`);
        }
      }
    }
    assert(violations.length === 0, `Privacy violations found:\n  - ${violations.join('\n  - ')}`);
  });

  suite.test('S-05', 'PWA manifest.webmanifest exists and is valid JSON with icons & standalone display', ({ webRoot, distRoot }) => {
    const candidates = [
      path.join(distRoot, 'manifest.webmanifest'),
      path.join(webRoot, 'public', 'manifest.webmanifest'),
      path.join(webRoot, 'manifest.webmanifest'),
    ];
    const manifestPath = candidates.find((p) => fs.existsSync(p));
    if (!manifestPath) skip('manifest.webmanifest not present yet');
    const raw = fs.readFileSync(manifestPath, 'utf8');
    const manifest = JSON.parse(raw);
    assert(typeof manifest.name === 'string' && manifest.name.length > 0, 'manifest.name missing');
    assert(manifest.start_url, 'manifest.start_url missing');
    assert(manifest.display === 'standalone' || manifest.display === 'fullscreen', 'manifest.display should be standalone or fullscreen');
    assert(Array.isArray(manifest.icons) && manifest.icons.length > 0, 'manifest.icons must be non-empty');
  });

  suite.test('S-06', 'Offline service worker sw.js exists and makes zero remote fetches', ({ webRoot, distRoot }) => {
    const candidates = [
      path.join(distRoot, 'sw.js'),
      path.join(webRoot, 'public', 'sw.js'),
      path.join(webRoot, 'sw.js'),
    ];
    const swPath = candidates.find((p) => fs.existsSync(p));
    if (!swPath) skip('sw.js not present yet');
    const code = fs.readFileSync(swPath, 'utf8');
    assertMatch(code, /caches\.open|addEventListener\s*\(\s*['"]fetch['"]/, 'sw.js should implement cache-first fetch handling');
    const remoteFetch = /https?:\/\/(?!localhost|127\.0\.0\.1)/i;
    assert(!remoteFetch.test(code), `sw.js references remote URL: ${code.match(remoteFetch)?.[0]}`);
  });

  suite.test('S-07', 'Vector app icon icon.svg exists and is valid SVG', ({ webRoot, distRoot }) => {
    const candidates = [
      path.join(distRoot, 'icon.svg'),
      path.join(webRoot, 'public', 'icon.svg'),
      path.join(webRoot, 'icon.svg'),
    ];
    const iconPath = candidates.find((p) => fs.existsSync(p));
    if (!iconPath) skip('icon.svg not present yet');
    const svg = fs.readFileSync(iconPath, 'utf8');
    assertMatch(svg, /<svg[\s>]/i, 'icon.svg missing <svg> root element');
    assertIncludes(svg, '</svg>', 'icon.svg missing closing </svg>');
    assert(!/https?:\/\/(?!www\.w3\.org)/i.test(svg), 'icon.svg must not reference external URLs');
  });

  return suite;
}
