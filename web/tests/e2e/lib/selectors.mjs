/**
 * Opaque-box DOM and canvas inspection helpers evaluated inside the browser page.
 * Avoids coupling to internal class names or module structure.
 */

export async function getPageSnapshot(cdp) {
  return cdp.evaluate(`(() => {
    const canvas = document.querySelector('canvas');
    const cRect = canvas ? canvas.getBoundingClientRect() : null;
    const text = (document.body?.innerText || '').trim();
    const buttons = Array.from(document.querySelectorAll('button, [role="button"], a')).map(el => ({
      tag: el.tagName.toLowerCase(),
      text: (el.innerText || el.textContent || '').trim().slice(0, 60),
      ariaLabel: el.getAttribute('aria-label') || '',
      dataTestId: el.getAttribute('data-testid') || '',
      disabled: !!el.disabled,
      visible: (() => {
        const r = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none' && parseFloat(st.opacity) > 0;
      })(),
    }));
    return {
      title: document.title,
      hasCanvas: !!canvas,
      canvasRect: cRect ? { x: cRect.x, y: cRect.y, w: cRect.width, h: cRect.height } : null,
      canvasBuffer: canvas ? { w: canvas.width, h: canvas.height } : null,
      bodyText: text.slice(0, 2000),
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
      cookies: document.cookie,
      reducedMotionMatch: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      buttons,
    };
  })()`);
}

/**
 * Compute a lightweight FNV-1a fingerprint of the canvas pixel buffer.
 * Used to verify the canvas is genuinely rendered and actively animating.
 */
export async function getCanvasSignature(cdp) {
  return cdp.evaluate(`(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas || canvas.width === 0 || canvas.height === 0) return null;
    // Sample down onto a tiny offscreen canvas for fast deterministic hashing
    const s = document.createElement('canvas');
    s.width = 48;
    s.height = 48;
    const ctx = s.getContext('2d');
    if (!ctx) return null;
    try {
      ctx.drawImage(canvas, 0, 0, 48, 48);
      const data = ctx.getImageData(0, 0, 48, 48).data;
      let hash = 2166136261;
      let nonZero = 0;
      let colorSum = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
        if (r + g + b > 10 && a > 0) nonZero++;
        colorSum += r + g + b;
        hash ^= r; hash = Math.imul(hash, 16777619);
        hash ^= g; hash = Math.imul(hash, 16777619);
        hash ^= b; hash = Math.imul(hash, 16777619);
      }
      return { hash: (hash >>> 0).toString(16), nonZero, colorSum };
    } catch (e) {
      return { error: String(e) };
    }
  })()`);
}

/**
 * Click the first visible button/control matching a regex against
 * aria-label, title, data-testid, or visible text.
 */
export async function clickControl(cdp, patternSource, flags = 'i') {
  return cdp.evaluate(`(() => {
    const re = new RegExp(${JSON.stringify(patternSource)}, ${JSON.stringify(flags)});
    const els = Array.from(document.querySelectorAll('button, [role="button"], [role="tab"], [role="switch"], label, a'));
    for (const el of els) {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || st.visibility === 'hidden' || st.display === 'none') continue;
      const hay = [
        el.getAttribute('aria-label') || '',
        el.getAttribute('title') || '',
        el.getAttribute('data-testid') || '',
        (el.innerText || el.textContent || '').trim(),
      ].join(' | ');
      if (re.test(hay)) {
        el.click();
        return { clicked: true, label: hay.slice(0, 100) };
      }
    }
    return { clicked: false };
  })()`);
}

/**
 * Open the quiet settings / menu / supporter drawer if not already open.
 */
export async function openDrawer(cdp) {
  const alreadyOpen = await isDrawerOpen(cdp);
  if (alreadyOpen) return { clicked: true, alreadyOpen: true };
  return clickControl(cdp, 'menu|settings|drawer|customize|options|supporter|themes|gear|≡|☰');
}

export async function isDrawerOpen(cdp) {
  return cdp.evaluate(`(() => {
    const drawer = document.querySelector('[role="dialog"], [aria-modal="true"], aside, [data-testid*="drawer" i], .drawer');
    if (!drawer) return false;
    const r = drawer.getBoundingClientRect();
    const st = getComputedStyle(drawer);
    return r.width > 120 && r.height > 120 && st.visibility !== 'hidden' && st.display !== 'none' && parseFloat(st.opacity) > 0.1 && r.right > 0 && r.left < window.innerWidth;
  })()`);
}

export async function closeDrawer(cdp) {
  const res = await clickControl(cdp, '^close$|dismiss|×|✕|close drawer|close menu');
  if (res.clicked) return res;
  await cdp.pressKey('Escape', 'Escape', 27);
  return { clicked: true, viaEscape: true };
}

/**
 * Toggle a checkbox/switch input whose label, aria-label, or parent text matches pattern.
 */
export async function toggleSetting(cdp, patternSource) {
  return cdp.evaluate(`(() => {
    const re = new RegExp(${JSON.stringify(patternSource)}, 'i');
    const inputs = Array.from(document.querySelectorAll('input[type="checkbox"], [role="switch"]'));
    for (const el of inputs) {
      const label = el.closest('label') || (el.id ? document.querySelector('label[for="' + el.id + '"]') : null);
      const hay = [
        el.getAttribute('aria-label') || '',
        el.getAttribute('data-testid') || '',
        el.getAttribute('name') || '',
        label ? (label.innerText || label.textContent || '') : '',
        el.parentElement ? (el.parentElement.innerText || '') : '',
      ].join(' | ');
      if (re.test(hay)) {
        const before = el.type === 'checkbox' ? el.checked : el.getAttribute('aria-checked') === 'true';
        el.click();
        const after = el.type === 'checkbox' ? el.checked : el.getAttribute('aria-checked') === 'true';
        return { found: true, before, after, label: hay.slice(0, 100) };
      }
    }
    return { found: false };
  })()`);
}

/**
 * Fill a text input matching pattern and trigger input/change events.
 */
export async function fillInput(cdp, patternSource, value) {
  return cdp.evaluate(`(() => {
    const re = new RegExp(${JSON.stringify(patternSource)}, 'i');
    const inputs = Array.from(document.querySelectorAll('input[type="text"], input:not([type]), input[type="search"]'));
    for (const el of inputs) {
      const hay = [
        el.getAttribute('aria-label') || '',
        el.getAttribute('placeholder') || '',
        el.getAttribute('data-testid') || '',
        el.getAttribute('name') || '',
        el.closest('label')?.innerText || '',
      ].join(' | ');
      if (re.test(hay)) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(el, ${JSON.stringify(value)});
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return { found: true, value: el.value, label: hay.slice(0, 100) };
      }
    }
    return { found: false };
  })()`);
}

export async function readStorage(cdp) {
  return cdp.evaluate(`(() => {
    const out = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        out[k] = localStorage.getItem(k);
      }
    } catch (e) {
      return { __error: String(e) };
    }
    return out;
  })()`);
}

export async function resetPageStorage(cdp) {
  await cdp.evaluate(`(() => {
    try { localStorage.clear(); } catch {}
    try { sessionStorage.clear(); } catch {}
  })()`);
}
