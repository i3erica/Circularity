/**
 * Minimal Chrome DevTools Protocol (CDP) client using Node 22 built-in WebSocket.
 * Launches headless google-chrome with an isolated temporary user-data-dir and
 * guarantees full process + profile cleanup on close().
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);

  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }
  return null;
}

function makeTempProfileDir() {
  const base =
    process.env.E2E_TMP_DIR ||
    path.join(os.homedir(), '.gemini', 'jetski', 'scratch', 'teamwork_tmp', 'circularity-e2e');
  fs.mkdirSync(base, { recursive: true });
  return fs.mkdtempSync(path.join(base, 'chrome-'));
}

export async function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export function isChromeAvailable() {
  return findChromeBinary() !== null;
}

export class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect(timeoutMs = 10000) {
    if (typeof WebSocket !== 'function') {
      throw new Error('Global WebSocket is unavailable (requires Node 22+).');
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`CDP WebSocket connection timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;

      ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolve(this);
      });
      ws.addEventListener('error', (err) => {
        clearTimeout(timer);
        reject(new Error(`CDP WebSocket error: ${err?.message || 'connection failed'}`));
      });
      ws.addEventListener('message', (event) => {
        let msg;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve: res, reject: rej, timer: t } = this.pending.get(msg.id);
          clearTimeout(t);
          this.pending.delete(msg.id);
          if (msg.error) {
            rej(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
          } else {
            res(msg.result);
          }
        } else if (msg.method) {
          const handlers = this.listeners.get(msg.method);
          if (handlers) {
            for (const fn of handlers) {
              try {
                fn(msg.params);
              } catch {
                // Swallow listener errors so CDP loop keeps running
              }
            }
          }
        }
      });
    });
  }

  on(method, handler) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(handler);
    return () => this.listeners.get(method)?.delete(handler);
  }

  send(method, params = {}, timeoutMs = 15000) {
    if (!this.ws || this.ws.readyState !== 1) {
      return Promise.reject(new Error(`CDP socket not open for ${method}`));
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP command ${method} timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression, { returnByValue = true, awaitPromise = true } = {}) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue,
      awaitPromise,
    });
    if (res.exceptionDetails) {
      const desc =
        res.exceptionDetails.exception?.description ||
        res.exceptionDetails.text ||
        'Evaluation failed';
      throw new Error(`Page eval error: ${desc}`);
    }
    return res.result?.value;
  }

  async setViewport(width, height, deviceScaleFactor = 2, mobile = false) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor,
      mobile,
    });
  }

  async setReducedMotion(reduce = true) {
    await this.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }],
    });
  }

  async pressKey(key, code = key, keyCode = 0) {
    await this.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key,
      code,
      windowsVirtualKeyCode: keyCode,
      nativeVirtualKeyCode: keyCode,
    });
    await wait(35);
    await this.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key,
      code,
      windowsVirtualKeyCode: keyCode,
      nativeVirtualKeyCode: keyCode,
    });
  }

  async tapAt(x, y) {
    await this.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x,
      y,
      button: 'left',
      clickCount: 1,
    });
    await wait(25);
    await this.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x,
      y,
      button: 'left',
      clickCount: 1,
    });
  }

  async navigate(url, waitMs = 600) {
    const loaded = new Promise((resolve) => {
      const off = this.on('Page.loadEventFired', () => {
        off();
        resolve();
      });
      setTimeout(() => {
        off();
        resolve();
      }, 8000);
    });
    await this.send('Page.navigate', { url });
    await loaded;
    if (waitMs > 0) await wait(waitMs);
  }

  async reload(waitMs = 600) {
    const loaded = new Promise((resolve) => {
      const off = this.on('Page.loadEventFired', () => {
        off();
        resolve();
      });
      setTimeout(() => {
        off();
        resolve();
      }, 8000);
    });
    await this.send('Page.reload', { ignoreCache: false });
    await loaded;
    if (waitMs > 0) await wait(waitMs);
  }

  close() {
    for (const { reject, timer } of this.pending.values()) {
      clearTimeout(timer);
      reject(new Error('CDP client closed'));
    }
    this.pending.clear();
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
  }
}

export async function launchBrowserSession({ width = 1280, height = 800 } = {}) {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    throw new Error('No Chromium/Chrome binary found. Set CHROME_PATH or install google-chrome.');
  }

  const profileDir = makeTempProfileDir();
  const args = [
    '--headless=new',
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--disable-background-networking',
    '--disable-default-apps',
    '--disable-extensions',
    '--disable-sync',
    '--metrics-recording-only',
    '--no-first-run',
    '--mute-audio',
    `--window-size=${width},${height}`,
    `--user-data-dir=${profileDir}`,
    '--remote-debugging-port=0',
    'about:blank',
  ];

  const proc = spawn(chromeBin, args, { stdio: ['ignore', 'ignore', 'pipe'] });

  let wsEndpoint;
  try {
    wsEndpoint = await new Promise((resolve, reject) => {
      let stderrBuf = '';
      const timer = setTimeout(() => {
        reject(new Error(`Timed out waiting for Chrome DevTools WS URL. stderr: ${stderrBuf}`));
      }, 15000);

      proc.stderr.on('data', (chunk) => {
        stderrBuf += chunk.toString();
        const match = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (match) {
          clearTimeout(timer);
          resolve(match[1]);
        }
      });
      proc.on('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Chrome exited prematurely with code ${code}. stderr: ${stderrBuf}`));
      });
    });

    // Discover page target websocket via HTTP /json/list on debugging port
    const debugUrl = new URL(wsEndpoint);
    const listUrl = `http://${debugUrl.hostname}:${debugUrl.port}/json/list`;
    let pageWsUrl = null;
    for (let i = 0; i < 20; i++) {
      const resp = await fetch(listUrl);
      const targets = await resp.json();
      const page = targets.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) {
        pageWsUrl = page.webSocketDebuggerUrl;
        break;
      }
      await wait(100);
    }
    if (!pageWsUrl) {
      throw new Error('Could not find Chrome page target WebSocket URL.');
    }

    const cdp = new CdpClient(pageWsUrl);
    await cdp.connect();

    const networkRequests = [];
    const consoleErrors = [];
    const pageErrors = [];
    const dialogs = [];

    cdp.on('Network.requestWillBeSent', (params) => {
      networkRequests.push({
        url: params.request?.url || '',
        type: params.type || '',
        method: params.request?.method || 'GET',
      });
    });
    cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params.type === 'error') {
        const text = (params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        consoleErrors.push(text);
      }
    });
    cdp.on('Runtime.exceptionThrown', (params) => {
      const desc =
        params.exceptionDetails?.exception?.description ||
        params.exceptionDetails?.text ||
        'Uncaught exception';
      pageErrors.push(desc);
    });
    cdp.on('Page.javascriptDialogOpening', (params) => {
      dialogs.push({ type: params.type, message: params.message });
      cdp.send('Page.handleJavaScriptDialog', { accept: false }).catch(() => {});
    });

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.setViewport(width, height, 2, false);

    return {
      cdp,
      chromeBin,
      networkRequests,
      consoleErrors,
      pageErrors,
      dialogs,
      clearTelemetry() {
        networkRequests.length = 0;
        consoleErrors.length = 0;
        pageErrors.length = 0;
        dialogs.length = 0;
      },
      async close() {
        cdp.close();
        if (!proc.killed) {
          proc.kill('SIGTERM');
          await new Promise((r) => {
            const t = setTimeout(() => {
              try {
                proc.kill('SIGKILL');
              } catch {
                // ignore
              }
              r();
            }, 3000);
            proc.once('exit', () => {
              clearTimeout(t);
              r();
            });
          });
        }
        try {
          fs.rmSync(profileDir, { recursive: true, force: true });
        } catch {
          // ignore cleanup failure
        }
      },
    };
  } catch (err) {
    try {
      proc.kill('SIGKILL');
    } catch {
      // ignore
    }
    try {
      fs.rmSync(profileDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
    throw err;
  }
}
