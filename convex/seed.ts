import { v } from 'convex/values';
import { internalMutation } from './_generated/server';
import { piecesByKind } from './stats';
import { seedLayout } from '../shared/seedLayout';

/**
 * Fills an empty village so the first visitor lands in a real town, not a bare globe.
 * Seeded pieces are signed "Seed" in the app and in the README. Skips any taken cell, so it is safe to re-run.
 * Run: pnpm exec convex run seed:village '{"count": 90}' [--prod]
 */
export const village = internalMutation({
  args: { count: v.optional(v.number()) },
  handler: async (ctx, { count }) => {
    let added = 0;
    for (const p of seedLayout(count ?? 90)) {
      const taken = await ctx.db
        .query('pieces')
        .withIndex('by_cell', (q) => q.eq('x', p.x).eq('z', p.z))
        .unique();
      if (taken) continue;
      const id = await ctx.db.insert('pieces', {
        x: p.x,
        z: p.z,
        kind: p.kind,
        rot: p.rot,
        villagerId: 'seed',
        villagerName: 'Seed',
      });
      await piecesByKind.insert(ctx, (await ctx.db.get(id))!);
      added++;
    }
    return { added };
  },
});

/** Empties the village, pieces and counts together. For resetting a dev deployment between demo takes. */
export const clear = internalMutation({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query('pieces').collect();
    for (const doc of rows) {
      await piecesByKind.delete(ctx, doc);
      await ctx.db.delete(doc._id);
    }
    const notes = await ctx.db.query('proclamations').collect();
    for (const n of notes) await ctx.db.delete(n._id);
    return { removed: rows.length, proclamations: notes.length };
  },
});

/** Removes the Mayor's proclamations only, leaving the village standing. */
export const clearMayor = internalMutation({
  args: {},
  handler: async (ctx) => {
    const notes = await ctx.db.query('proclamations').collect();
    for (const n of notes) await ctx.db.delete(n._id);
    return { removed: notes.length };
  },
});
