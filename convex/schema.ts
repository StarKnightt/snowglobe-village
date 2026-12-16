import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
import { PIECE_KINDS } from '../shared/village';

export const pieceKind = v.union(...PIECE_KINDS.map((k) => v.literal(k)));

export default defineSchema({
  // One row per occupied cell. The by_cell index is what makes a claim transactional.
  pieces: defineTable({
    x: v.number(),
    z: v.number(),
    kind: pieceKind,
    rot: v.number(), // quarter turns, 0-3
    villagerId: v.string(),
    villagerName: v.string(),
  }).index('by_cell', ['x', 'z']),

  // Written by the Mayor agent (Mastra on Groq) when the village hits a milestone.
  proclamations: defineTable({
    text: v.string(),
    total: v.number(),
    model: v.string(),
  }),

});
