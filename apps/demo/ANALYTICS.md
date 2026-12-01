# Demo analytics (PostHog)

The demo reports anonymous workout events so you can see how many people start a
workout and how many finish it. Nothing is sent unless `VITE_POSTHOG_KEY` is set at
build time, and browsers with Do Not Track enabled are skipped.

## Turn it on

1. The project key is already set in `apps/demo/.env.production` (it is a public key that
   can only send events, so it is safe to commit). To use a different PostHog project,
   put your key in `apps/demo/.env.production.local` (git-ignored), which takes priority.
   EU projects also set `VITE_POSTHOG_HOST=https://eu.i.posthog.com`.
2. Build and deploy as usual: `pnpm build`, then `pnpm --filter demo deploy`.

## Events

| Event               | Fires when                                                    | Properties                                             |
| ------------------- | ------------------------------------------------------------- | ------------------------------------------------------ |
| `$pageview`         | the demo loads                                                | standard URL fields                                    |
| `workout_started`   | user presses Start (the pre-timer countdown counts as started)| `timer_type`, `countdown_enabled`, `elapsed_seconds`   |
| `workout_completed` | the timer reaches its finished state                          | `timer_type`, `elapsed_seconds`                        |
| `workout_abandoned` | reset, stop, or a settings change before the timer finishes   | `timer_type`, `elapsed_seconds`, `reason`, `during_countdown` |
| `workout_paused`    | a running workout is paused                                   | `timer_type`, `elapsed_seconds`                        |

Each run produces one `workout_started` and then at most one of `workout_completed` /
`workout_abandoned`. Closing the tab mid-workout sends neither, so "started but never
completed" is the full drop-off, and `workout_abandoned` is the subset that explicitly quit.

## Read the numbers

In PostHog: Product analytics -> New insight -> **Funnel**, step 1 `workout_started`,
step 2 `workout_completed`. Break down by `timer_type`, since a 4-minute Tabata and a
20-minute AMRAP finish at very different rates. To ignore people who changed their mind
during the 10-second countdown, add a filter to your analysis on the abandoned events with
`during_countdown = false`, or exclude runs shorter than a few seconds.

## Privacy

Events use a random ID stored in `localStorage` (`wt_anon_id`) and
`$process_person_profile: false`, so no person profiles are created.

## Using it in your own app

`TimerProvider` and `WorkoutTimer` accept a vendor-neutral `onTimerEvent` callback
(`start | pause | complete | abandon`). The demo's `src/analytics.ts` is one consumer.
