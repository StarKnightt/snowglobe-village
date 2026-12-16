import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalMutation, internalQuery, query, type MutationCtx } from './_generated/server';
import { countsByKind } from './stats';

/** The Mayor speaks when the village reaches one of these sizes, then every 25 pieces after. */
const MILESTONES = [10, 25, 40, 60, 80, 100, 120];
const QUIET_MS = 45_000;

export function isMilestone(total: number) {
  return MILESTONES.includes(total) || (total > 120 && total % 25 === 0);
}

/** Called from place(): schedules a proclamation, at most one every QUIET_MS. */
export async function maybeProclaim(ctx: MutationCtx, total: number) {
  if (!isMilestone(total)) return;
  const last = await ctx.db.query('proclamations').order('desc').first();
  if (last && Date.now() - last._creationTime < QUIET_MS) return;
  await ctx.scheduler.runAfter(0, internal.mayorAgent.proclaim, { total });
}

export const latest = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query('proclamations').order('desc').take(3);
    return rows.map((r) => ({ id: r._id, text: r.text, total: r.total, at: r._creationTime }));
  },
});

/** What the Mayor gets to look at: how many of each building, and who built recently. */
export const snapshot = internalQuery({
  args: {},
  handler: async (ctx) => {
    const { counts, total } = await countsByKind(ctx);
    const recent = await ctx.db.query('pieces').order('desc').take(40);
    const builders = [...new Set(recent.map((p) => p.villagerName).filter((n) => n !== 'Seed'))].slice(0, 6);
    const previous = await ctx.db.query('proclamations').order('desc').take(3);
    return { counts, total, builders, previous: previous.map((p) => p.text) };
  },
});

export const record = internalMutation({
  args: { text: v.string(), total: v.number(), model: v.string() },
  handler: async (ctx, a) => {
    await ctx.db.insert('proclamations', { text: a.text.slice(0, 280), total: a.total, model: a.model });
  },
});
