import { v } from 'convex/values';
import { exposeApi } from '@convex-dev/batched-replay';
import { components } from './_generated/api';
import type { MutationCtx } from './_generated/server';
import { limits } from './village';

// Everyone's pointer over the globe: where they hover and which piece they hold.
// Each tab batches its samples into one append every ~250 ms; watchers replay them smoothly.
export const { append, latest, history, streams } = exposeApi(components.batchedReplay, {
  value: v.object({ x: v.number(), z: v.number(), k: v.number() }),
  retentionMs: 10 * 60_000,
  authorizeRead: async () => {},
  // No sign-in yet: the stream key is the villager id plus a per-tab id, both made in the browser.
  authorizeWrite: async (ctx: MutationCtx, { stream }) => {
    if (!stream || !/^[a-z0-9]{8,32}:[a-z0-9]{4,16}$/.test(stream)) throw new Error('bad stream');
    const villager = stream.split(':')[0];
    const ok = await limits.limit(ctx, 'cursor', { key: villager });
    if (!ok.ok) throw new Error('slow down');
    return stream;
  },
});
