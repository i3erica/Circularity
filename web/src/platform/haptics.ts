import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import type { GameState, SimEvent } from '../core/types.ts';

export interface HapticsAdapter {
  setEnabled(enabled: boolean): void;
  setReducedMotion(reduced: boolean): void;
  handleEvents(events: readonly SimEvent[], state: GameState): void;
  pulse(pattern: number | readonly number[]): void;
}

function isNative(): boolean {
  try {
    return typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function canVibrate(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.vibrate === 'function'
  );
}

/**
 * Unified haptics adapter: uses native Taptic Engine feedback via
 * `@capacitor/haptics` inside the iOS/Android shell and falls back to the
 * Web Vibration API in browsers. Safely no-ops on desktop / headless
 * environments and respects both the user toggle and `prefers-reduced-motion`.
 */
export function createHapticsAdapter(initial?: {
  enabled?: boolean;
  reducedMotion?: boolean;
}): HapticsAdapter {
  let enabled = initial?.enabled ?? true;
  let reducedMotion = initial?.reducedMotion ?? false;

  const nativeImpact = (style: ImpactStyle): void => {
    void Haptics.impact({ style }).catch(() => {
      // Ignore haptics failures on simulators or unsupported hardware.
    });
  };

  const nativeNotification = (type: NotificationType): void => {
    void Haptics.notification({ type }).catch(() => {
      // Ignore haptics failures on simulators or unsupported hardware.
    });
  };

  const vibrate = (pattern: number | readonly number[]): void => {
    if (!enabled || reducedMotion) return;
    if (isNative()) {
      const ms = typeof pattern === 'number' ? pattern : (pattern[0] ?? 10);
      nativeImpact(
        ms >= 20
          ? ImpactStyle.Heavy
          : ms >= 11
            ? ImpactStyle.Medium
            : ImpactStyle.Light,
      );
      return;
    }
    if (!canVibrate()) return;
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

      const useNative = isNative();
      for (const ev of events) {
        switch (ev.type) {
          case 'hit':
            if (useNative) {
              nativeImpact(
                ev.judgment === 'perfect'
                  ? ImpactStyle.Heavy
                  : ev.judgment === 'great'
                    ? ImpactStyle.Medium
                    : ImpactStyle.Light,
              );
            } else if (ev.judgment === 'perfect') {
              vibrate(12);
            } else if (ev.judgment === 'great') {
              vibrate(8);
            } else {
              vibrate(6);
            }
            break;
          case 'miss':
            if (useNative) {
              nativeNotification(NotificationType.Error);
            } else {
              vibrate(35);
            }
            break;
          case 'levelComplete':
            if (useNative) {
              nativeNotification(NotificationType.Success);
            } else {
              vibrate([15, 25, 15]);
            }
            break;
          case 'overdriveChange':
            if (ev.active) {
              if (useNative) {
                nativeNotification(NotificationType.Success);
              } else {
                vibrate([10, 18, 10]);
              }
            }
            break;
          default:
            break;
        }
      }
    },
  };
}
