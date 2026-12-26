import type { GameState, SimEvent } from '../core/types.ts';

export interface HapticsAdapter {
  setEnabled(enabled: boolean): void;
  setReducedMotion(reduced: boolean): void;
  handleEvents(events: readonly SimEvent[], state: GameState): void;
  pulse(pattern: number | readonly number[]): void;
}

function canVibrate(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.vibrate === 'function'
  );
}

/**
 * Thin Vibration API wrapper for tactile feedback on supported devices.
 * Safely no-ops on desktop / headless environments and respects both the
 * user toggle and `prefers-reduced-motion`.
 */
export function createHapticsAdapter(initial?: {
  enabled?: boolean;
  reducedMotion?: boolean;
}): HapticsAdapter {
  let enabled = initial?.enabled ?? true;
  let reducedMotion = initial?.reducedMotion ?? false;

  const vibrate = (pattern: number | readonly number[]): void => {
    if (!enabled || reducedMotion || !canVibrate()) return;
    try {
      navigator.vibrate(
        typeof pattern === 'number' ? pattern : [...pattern],
      );
    } catch {
      // Ignore vibration failures in restricted contexts.
    }
  };

  return {
    setEnabled(value: boolean): void {
      enabled = value;
    },

    setReducedMotion(value: boolean): void {
      reducedMotion = value;
    },

    pulse(pattern: number | readonly number[]): void {
      vibrate(pattern);
    },

    handleEvents(events: readonly SimEvent[], _state: GameState): void {
      if (!enabled || reducedMotion || events.length === 0) return;

      for (const ev of events) {
        switch (ev.type) {
          case 'hit':
            if (ev.judgment === 'perfect') {
              vibrate(12);
            } else if (ev.judgment === 'great') {
              vibrate(8);
            } else {
              vibrate(6);
            }
            break;
          case 'miss':
            vibrate(35);
            break;
          case 'levelComplete':
            vibrate([15, 25, 15]);
            break;
          case 'overdriveChange':
            if (ev.active) {
              vibrate([10, 18, 10]);
            }
            break;
          default:
            break;
        }
      }
    },
  };
}
