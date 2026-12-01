import type { TimerConfig } from '../hooks/useTimerConfig';

/**
 * Vendor-neutral lifecycle events for a workout run.
 *
 * A "run" starts when the user presses Start (this includes the pre-timer
 * countdown, see `duringCountdown` on abandon events) and ends with exactly one
 * of `complete` or `abandon`.
 */
interface LifecycleEventBase {
  timerType: string;
  config: TimerConfig;
  /** Time spent in the workout itself (excludes the pre-timer countdown), in ms. */
  elapsedMs: number;
}

export type TimerLifecycleEvent =
  | (LifecycleEventBase & { type: 'start'; countdownEnabled: boolean })
  | (LifecycleEventBase & { type: 'pause' })
  | (LifecycleEventBase & { type: 'complete' })
  | (LifecycleEventBase & {
      type: 'abandon';
      /** `reset` = reset button or settings change, `stop` = timer cancelled. */
      reason: 'reset' | 'stop';
      /** True when the run was abandoned before the real workout began. */
      duringCountdown: boolean;
    });

/** Minimal slice of the core `Timer` this module relies on. */
export interface LifecycleTimerSource {
  on(event: string, callback: (...args: unknown[]) => void): void;
  getSnapshot(): { elapsed: number; isCountdown?: boolean };
}

export interface LifecycleTrackerOptions {
  timerType: string;
  config: TimerConfig;
  countdownEnabled: boolean;
  emit: (event: TimerLifecycleEvent) => void;
}

// Mirrors the string values of the core `TimerState` enum.
const STATE = {
  IDLE: 'idle',
  RUNNING: 'running',
  PAUSED: 'paused',
  FINISHED: 'finished',
  CANCELLED: 'cancelled',
} as const;

/**
 * Listens to a timer's `stateChange` events and reports start / pause /
 * complete / abandon exactly once per run.
 *
 * It deliberately uses `stateChange` rather than the `start`/`finish`/`reset`
 * events: `CountdownWrapper` does not forward `start`, `pause` or `reset` from
 * the wrapped timer, and it re-attaches its forwarding listeners on every run,
 * so after a reset `finish` can fire more than once. The `active` flag below
 * makes the reported events idempotent.
 */
export function attachLifecycleTracker(
  timer: LifecycleTimerSource,
  options: LifecycleTrackerOptions
): void {
  const { timerType, config, countdownEnabled } = options;

  let active = false;
  let duringCountdown = false;
  let lastElapsedMs = 0;

  const emit = (event: TimerLifecycleEvent): void => {
    try {
      options.emit(event);
    } catch {
      // Analytics must never break the timer.
    }
  };

  const base = (elapsedMs: number): LifecycleEventBase => ({ timerType, config, elapsedMs });

  timer.on('tick', (...args: unknown[]) => {
    const snap = args[0] as { elapsed?: number; isCountdown?: boolean } | undefined;
    if (!snap) return;
    duringCountdown = Boolean(snap.isCountdown);
    if (!snap.isCountdown && typeof snap.elapsed === 'number') {
      lastElapsedMs = snap.elapsed;
    }
  });

  timer.on('stateChange', (...args: unknown[]) => {
    switch (args[0]) {
      case STATE.RUNNING:
        if (active) return; // resume, not a new run
        active = true;
        duringCountdown = countdownEnabled;
        lastElapsedMs = 0;
        emit({ ...base(0), type: 'start', countdownEnabled });
        return;

      case STATE.PAUSED:
        if (active) emit({ ...base(lastElapsedMs), type: 'pause' });
        return;

      case STATE.FINISHED: {
        if (!active) return;
        active = false;
        const snap = timer.getSnapshot();
        const elapsedMs = snap.isCountdown ? lastElapsedMs : snap.elapsed;
        emit({ ...base(elapsedMs), type: 'complete' });
        return;
      }

      case STATE.IDLE:
      case STATE.CANCELLED:
        if (!active) return;
        active = false;
        emit({
          ...base(duringCountdown ? 0 : lastElapsedMs),
          type: 'abandon',
          reason: args[0] === STATE.CANCELLED ? 'stop' : 'reset',
          duringCountdown,
        });
        return;

      default:
        return;
    }
  });
}
