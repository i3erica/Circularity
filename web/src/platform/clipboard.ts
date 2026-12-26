export interface ClipboardResult {
  ok: boolean;
  method: 'clipboard' | 'fallback' | 'failed';
}

/**
 * Copies text (such as the Daily Ring share card) safely with zero network calls.
 * Tries the Async Clipboard API first, then falls back to an off-screen textarea.
 */
export async function copyTextToClipboard(text: string): Promise<ClipboardResult> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return { ok: true, method: 'clipboard' };
    } catch {
      // Fall through to execCommand fallback.
    }
  }

  if (typeof document === 'undefined' || !document.body) {
    return { ok: false, method: 'failed' };
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const copied =
      typeof document.execCommand === 'function' &&
      document.execCommand('copy');
    textarea.remove();
    return copied
      ? { ok: true, method: 'fallback' }
      : { ok: false, method: 'failed' };
  } catch {
    return { ok: false, method: 'failed' };
  }
}
