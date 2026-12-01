/**
 * Minimal PostHog analytics for the demo site.
 *
 * Sends anonymous custom events straight to PostHog's capture endpoint, so no
 * extra dependency is needed. It does nothing unless VITE_POSTHOG_KEY is set at
 * build time, and it respects the browser's Do Not Track setting.
 *
 * Events:
 *   $pageview           demo opened
 *   workout_started     user pressed Start (includes the pre-timer countdown)
 *   workout_completed   timer reached its finished state
 *   workout_abandoned   reset / stopped / settings changed before finishing
 *   workout_paused      user paused a running workout
 *
 * Completion rate = workout_completed / workout_started. To exclude people who
 * bail during the countdown, filter workout_abandoned on during_countdown=false
 * (or build the funnel on started -> completed and break down by timer_type).
 */
import type { TimerLifecycleEvent } from '@workout-timer/react';

const API_KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
const HOST =
  (import.meta.env.VITE_POSTHOG_HOST as string | undefined)?.replace(/\/$/, '') ||
  'https://us.i.posthog.com';

const ID_STORAGE_KEY = 'wt_anon_id';

function isEnabled(): boolean {
  if (!API_KEY) return false;
  if (typeof navigator !== 'undefined' && navigator.doNotTrack === '1') return false;
  return true;
}

function randomId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }
}

let cachedId: string | undefined;

/** Random anonymous ID, persisted in localStorage when available. Not tied to a person. */
function getDistinctId(): string {
  if (cachedId) return cachedId;
  try {
    const stored = localStorage.getItem(ID_STORAGE_KEY);
    if (stored) {
      cachedId = stored;
      return stored;
    }
    cachedId = randomId();
    localStorage.setItem(ID_STORAGE_KEY, cachedId);
  } catch {
    cachedId = cachedId ?? randomId();
  }
  return cachedId;
}

function capture(event: string, properties: Record<string, unknown> = {}): void {
  if (!isEnabled()) return;
  try {
    void fetch(`${HOST}/i/v0/e/`, {
      method: 'POST',
      // text/plain keeps this a "simple" CORS request (no preflight), like posthog-js.
      headers: { 'Content-Type': 'text/plain' },
      keepalive: true,
      body: JSON.stringify({
        api_key: API_KEY,
        event,
        distinct_id: getDistinctId(),
        properties: {
          $process_person_profile: false,
          $current_url: window.location.href,
          $host: window.location.host,
          $pathname: window.location.pathname,
          $lib: 'workout-timer-demo',
          ...properties,
        },
        timestamp: new Date().toISOString(),
      }),
    }).catch(() => undefined);
  } catch {
    // Analytics must never break the app.
  }
}

/** Call once at startup. */
export function initAnalytics(): void {
  capture('$pageview');
}

function secondsOf(ms: number): number {
  return Math.round(ms / 100) / 10;
}

/** Pass to <WorkoutTimer onTimerEvent={...} />. */
export function trackTimerEvent(event: TimerLifecycleEvent): void {
  const common = {
    timer_type: event.timerType,
    elapsed_seconds: secondsOf(event.elapsedMs),
  };

  switch (event.type) {
    case 'start':
      capture('workout_started', { ...common, countdown_enabled: event.countdownEnabled });
      return;
    case 'pause':
      capture('workout_paused', common);
      return;
    case 'complete':
      capture('workout_completed', common);
      return;
    case 'abandon':
      capture('workout_abandoned', {
        ...common,
        reason: event.reason,
        during_countdown: event.duringCountdown,
      });
      return;
  }
}
