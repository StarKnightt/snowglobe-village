import { ConvexError, v } from 'convex/values';
import { MINUTE, RateLimiter } from '@convex-dev/rate-limiter';
import { components } from './_generated/api';
import { mutation, query } from './_generated/server';
import { pieceKind } from './schema';
import { countsByKind, piecesByKind } from './stats';
import { maybeProclaim } from './mayor';
import { isInTown, isReserved, isUnlocked } from '../shared/village';

export const limits = new RateLimiter(components.rateLimiter, {
  // About one piece every 4 s per villager, with a few saved up for a burst.
  place: { kind: 'token bucket', rate: 15, period: MINUTE, capacity: 5 },
  // The whole village: a ceiling so a script cannot fill the globe in a second.
  placeGlobal: { kind: 'token bucket', rate: 600, period: MINUTE, capacity: 60 },
  // Cursor batches arrive about 4 a second per tab; this leaves room and stops a flood.
  cursor: { kind: 'token bucket', rate: 600, period: MINUTE, capacity: 20 },
});

const villagerId = v.string();
const name = v.string();

export function cleanName(raw: string) {
  const s = raw.replace(/[^\p{L}\p{N} '-]/gu, '').trim().slice(0, 24);
  return s || 'A villager';
}

export const pieces = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query('pieces').collect();
    return rows.map((p) => ({
      id: p._id,
      x: p.x,
      z: p.z,
      kind: p.kind,
      rot: p.rot,
      by: p.villagerName,
      mine: p.villagerId,
      at: p._creationTime,
    }));
  },
});

export const place = mutation({
  args: { villagerId, name, x: v.number(), z: v.number(), kind: pieceKind, rot: v.number() },
  handler: async (ctx, a) => {
    if (a.villagerId.length < 8 || a.villagerId.length > 64) throw new ConvexError('bad villager');
    if (!isInTown(a.x, a.z) || isReserved(a.x, a.z)) throw new ConvexError({ code: 'outside' });

    const { total } = await countsByKind(ctx);
    if (!isUnlocked(a.kind, total)) throw new ConvexError({ code: 'locked' });

    // Two villagers clicking the same cell: both mutations read this index, Convex serialises them,
    // and the second one sees the first one's row and loses cleanly.
    const taken = await ctx.db
      .query('pieces')
      .withIndex('by_cell', (q) => q.eq('x', a.x).eq('z', a.z))
      .unique();
    if (taken) throw new ConvexError({ code: 'taken', by: taken.villagerName });

    const mine = await limits.limit(ctx, 'place', { key: a.villagerId });
    if (!mine.ok) throw new ConvexError({ code: 'slow', retryAfter: mine.retryAfter });
    const all = await limits.limit(ctx, 'placeGlobal');
    if (!all.ok) throw new ConvexError({ code: 'busy', retryAfter: all.retryAfter });

    const id = await ctx.db.insert('pieces', {
      x: a.x,
      z: a.z,
      kind: a.kind,
      rot: ((Math.round(a.rot) % 4) + 4) % 4,
      villagerId: a.villagerId,
      villagerName: cleanName(a.name),
    });
    const doc = (await ctx.db.get(id))!;
    await piecesByKind.insert(ctx, doc);
    await maybeProclaim(ctx, total + 1);
    return { id, total: total + 1 };
  },
});

/** A villager can take back their own piece, nobody else's. */
export const remove = mutation({
  args: { villagerId, id: v.id('pieces') },
  handler: async (ctx, { villagerId, id }) => {
    const doc = await ctx.db.get(id);
    if (!doc) return null;
    if (doc.villagerId !== villagerId) throw new ConvexError({ code: 'not-yours' });
    await piecesByKind.delete(ctx, doc);
    await ctx.db.delete(id);
    return null;
  },
});
