import { v } from 'convex/values';
import { Presence } from '@convex-dev/presence';
import { components } from './_generated/api';
import { mutation, query } from './_generated/server';
import { cleanName } from './village';

export const presence = new Presence(components.presence);

export const heartbeat = mutation({
  args: {
    roomId: v.string(),
    userId: v.string(),
    sessionId: v.string(),
    interval: v.number(),
    name: v.string(),
    hue: v.number(),
  },
  handler: async (ctx, { roomId, userId, sessionId, interval, name, hue }) => {
    if (userId.length > 64 || sessionId.length > 64 || roomId.length > 64) throw new Error('bad id');
    const tokens = await presence.heartbeat(ctx, roomId, userId, sessionId, interval);
    await presence.updateRoomUser(ctx, roomId, userId, { name: cleanName(name), hue: Math.round(hue) % 360 });
    return tokens;
  },
});

export const list = query({
  args: { roomToken: v.string() },
  handler: async (ctx, { roomToken }) => presence.list(ctx, roomToken),
});

export const disconnect = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, { sessionToken }) => presence.disconnect(ctx, sessionToken),
});
