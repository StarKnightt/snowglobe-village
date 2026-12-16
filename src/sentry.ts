// Sentry: errors, traces of every build, logs, metrics and session replay (canvas included),
// so a judge can open one villager's session and watch the town go up.
import * as Sentry from '@sentry/browser';

const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
const params = new URLSearchParams(location.search);
// Screenshot and offline runs (?demo=1, ?shots) stay out of the project's data.
export const sentryOn = !!dsn && params.get('demo') !== '1' && !params.has('shots');

if (sentryOn) {
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    release: `snowglobe-village@${import.meta.env.VITE_RELEASE ?? 'dev'}`,
    integrations: [
      Sentry.browserTracingIntegration(),
      // The town is the canvas, so replay records it; text has no personal data to mask.
      Sentry.replayIntegration({ maskAllText: false, blockAllMedia: false }),
      // WebGPU canvases are not picked up on their own, so frames are pushed by hand right after a render.
      Sentry.replayCanvasIntegration({ quality: 'medium', enableManualSnapshot: true, maxCanvasSize: [960, 540] }),
    ],
    tracesSampleRate: 1.0,
    tracePropagationTargets: [/convex\.(cloud|site)/],
    replaysSessionSampleRate: 1.0,
    replaysOnErrorSampleRate: 1.0,
  });
}

export { Sentry };

/** Time a step of the game as a span; a no-op wrapper when Sentry is off. */
export function span<T>(name: string, op: string, attrs: Record<string, string | number | boolean>, fn: () => Promise<T>): Promise<T> {
  if (!sentryOn) return fn();
  return Sentry.startSpan({ name, op, attributes: attrs }, fn);
}

export function count(name: string, attrs: Record<string, string | number | boolean> = {}) {
  if (sentryOn) Sentry.metrics.count(name, 1, { attributes: attrs });
}

export function log(msg: string, attrs: Record<string, string | number | boolean> = {}) {
  if (sentryOn) Sentry.logger.info(msg, attrs);
}

export function villager(id: string, name: string) {
  if (sentryOn) Sentry.setUser({ id, username: name });
}

export function capture(e: unknown) {
  if (sentryOn) Sentry.captureException(e);
}

let lastSnap = 0;
/** Call right after a frame renders; sends ~4 canvas frames a second to the session replay. */
export function snapCanvas(canvas: HTMLCanvasElement, now: number) {
  if (!sentryOn || now - lastSnap < 250) return;
  lastSnap = now;
  const c = Sentry.getClient()?.getIntegrationByName<{ name: string; snapshot: (el?: HTMLCanvasElement, o?: { skipRequestAnimationFrame?: boolean }) => Promise<void> }>('ReplayCanvas');
  void c?.snapshot(canvas, { skipRequestAnimationFrame: true });
}
