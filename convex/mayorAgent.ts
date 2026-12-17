'use node';

import { Agent } from '@mastra/core/agent';
import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalAction } from './_generated/server';

// The Node runtime has process.env; this project does not pull in @types/node for one variable.
declare const process: { env: Record<string, string | undefined> };

type Snapshot = { counts: Record<string, number>; total: number; builders: string[]; previous: string[] };

const MODEL = 'groq/openai/gpt-oss-120b';

// A Mastra agent running on Groq. It reads the village counts and writes one short proclamation,
// which every open globe shows at once because the client subscribes to mayor.latest.
const mayor = new Agent({
  id: 'mayor',
  name: 'The Mayor',
  instructions: [
    'You are the Mayor of a tiny snowy village that lives inside a snow globe.',
    'Villagers from all over the internet build it together, one piece at a time.',
    'When asked, write ONE proclamation of at most 28 words, warm and a little whimsical,',
    'like a small-town mayor reading from a scroll. Mention something specific from the numbers',
    '(the most common building, a rare one, or a new milestone) and, if given, thank one builder by name without saying what they built.',
    'No hashtags, no emoji, no quotation marks, no em dashes. Do not repeat earlier proclamations.',
  ].join(' '),
  model: MODEL,
});

export const proclaim = internalAction({
  args: { total: v.number() },
  handler: async (ctx, { total }): Promise<string | null> => {
    if (!process.env.GROQ_API_KEY) {
      console.warn('[mayor] GROQ_API_KEY is not set, the Mayor stays quiet');
      return null;
    }
    const snap: Snapshot = await ctx.runQuery(internal.mayor.snapshot, {});
    const prompt: string = [
      `The village just reached ${total} pieces.`,
      `Buildings: ${Object.entries(snap.counts).map(([k, n]) => `${k} ${n}`).join(', ')}.`,
      snap.builders.length ? `Recent builders: ${snap.builders.join(', ')}.` : 'No named builders yet.',
      snap.previous.length ? `Earlier proclamations, do not repeat them: ${snap.previous.join(' | ')}` : '',
    ].join('\n');

    const res: { text: string } = await mayor.generate(prompt);
    const text: string = res.text.replace(/["\u201c\u201d]/g, '').replace(/\s*\u2014\s*/g, ', ').trim();
    if (!text) return null;
    await ctx.runMutation(internal.mayor.record, { text, total, model: MODEL });
    return text;
  },
});
