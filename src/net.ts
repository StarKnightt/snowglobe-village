// Everything that talks to Convex: the village's pieces, who is here, and everyone's live pointer.
import { ConvexClient } from 'convex/browser';
import { ConvexError } from 'convex/values';
import { Player, Sender } from '@convex-dev/batched-replay';
import { api } from '../convex/_generated/api';
import { PIECE_KINDS, type PieceKind } from '../shared/village';

export const ROOM = 'village';
const url = import.meta.env.VITE_CONVEX_URL as string;
let _client: ConvexClient | null = null;
/** Made on first use, so the offline demo never opens a socket. */
export const client = () => (_client ??= new ConvexClient(url));

export interface Piece {
  id: string;
  x: number;
  z: number;
  kind: PieceKind;
  rot: number;
  by: string;
  mine: string;
  at: number;
}

export interface Villager {
  id: string;
  name: string;
  hue: number;
  online: boolean;
}

export interface Cursor {
  x: number;
  z: number;
  kind: PieceKind;
}

const ADJ = ['Maple', 'Juniper', 'Cocoa', 'Frosty', 'Hazel', 'Pepper', 'Willow', 'Clover', 'Bramble', 'Toffee', 'Ginger', 'Sorrel'];
const NOUN = ['Fox', 'Wren', 'Badger', 'Otter', 'Robin', 'Hare', 'Mole', 'Finch', 'Stoat', 'Owl', 'Vole', 'Lark'];

function randomId(n: number) {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, (b) => abc[b % abc.length]).join('');
}

/** Who you are in the village. Kept in this browser, no sign-in. */
export function me() {
  // ?guest=1 keeps the identity in this tab only, so one browser can play two villagers.
  const store = new URLSearchParams(location.search).get('guest') === '1' ? sessionStorage : localStorage;
  const localStorage_ = store;
  let id = localStorage_.getItem('sgv.id');
  if (!id) {
    id = randomId(16);
    localStorage_.setItem('sgv.id', id);
  }
  let name = localStorage_.getItem('sgv.name');
  if (!name) {
    const b = crypto.getRandomValues(new Uint8Array(2));
    name = `${ADJ[b[0] % ADJ.length]} ${NOUN[b[1] % NOUN.length]}`;
    localStorage_.setItem('sgv.name', name);
  }
  let hue = Number(localStorage_.getItem('sgv.hue'));
  if (!localStorage_.getItem('sgv.hue')) {
    hue = Math.floor(Math.random() * 360);
    localStorage_.setItem('sgv.hue', String(hue));
  }
  let tab = sessionStorage.getItem('sgv.tab');
  if (!tab) {
    tab = randomId(8);
    sessionStorage.setItem('sgv.tab', tab);
  }
  return { id, name, hue, tab, stream: `${id}:${tab}` };
}

export type Me = ReturnType<typeof me>;

export function watchPieces(cb: (pieces: Piece[]) => void) {
  return client().onUpdate(api.village.pieces, {}, (rows) => cb(rows as Piece[]));
}

export function watchTotals(cb: (v: { counts: Record<PieceKind, number>; total: number }) => void) {
  return client().onUpdate(api.stats.village, {}, cb);
}

export type PlaceResult = { ok: true } | { ok: false; code: string; by?: string; retryAfter?: number };

export interface Proclamation {
  id: string;
  text: string;
  total: number;
  at: number;
}

/** The Mayor agent's proclamations, newest first. Everyone sees a new one the moment it is written. */
export function watchMayor(cb: (rows: Proclamation[]) => void) {
  return client().onUpdate(api.mayor.latest, {}, (rows) => cb(rows as Proclamation[]));
}

export async function place(who: Me, x: number, z: number, kind: PieceKind, rot: number): Promise<PlaceResult> {
  try {
    await client().mutation(
      api.village.place,
      { villagerId: who.id, name: who.name, x, z, kind, rot },
      {
        // Show the piece at once; Convex swaps in the real row, or rolls this back if the cell was taken.
        optimisticUpdate: (store, a) => {
          const rows = store.getQuery(api.village.pieces, {});
          if (!rows || rows.some((p) => p.x === a.x && p.z === a.z)) return;
          store.setQuery(api.village.pieces, {}, [
            ...rows,
            { id: `pending:${a.x},${a.z}` as never, x: a.x, z: a.z, kind: a.kind, rot: a.rot, by: a.name, mine: a.villagerId, at: Date.now() },
          ]);
        },
      },
    );
    return { ok: true };
  } catch (e) {
    if (e instanceof ConvexError) {
      const d = e.data as { code?: string; by?: string; retryAfter?: number } | string;
      if (typeof d === 'object' && d?.code) return { ok: false, ...d, code: d.code };
    }
    console.warn('[place]', e);
    return { ok: false, code: 'error' };
  }
}

export async function removePiece(who: Me, id: string) {
  if (id.startsWith('pending:')) return;
  try {
    await client().mutation(api.village.remove, { villagerId: who.id, id: id as never });
  } catch (e) {
    console.warn('[remove]', e);
  }
}

/** Presence: heartbeats while the tab is visible, a beacon when it closes. */
export function joinVillage(who: Me, cb: (villagers: Villager[]) => void) {
  const interval = 10_000;
  const sessionId = JSON.stringify([who.tab, ROOM, who.id]);
  let sessionToken: string | null = null;
  let unsubscribe: (() => void) | null = null;
  let roomToken: string | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const beat = async () => {
    try {
      const r = await client().mutation(api.presence.heartbeat, {
        roomId: ROOM, userId: who.id, sessionId, interval, name: who.name, hue: who.hue,
      });
      sessionToken = r.sessionToken;
      if (r.roomToken !== roomToken) {
        roomToken = r.roomToken;
        unsubscribe?.();
        unsubscribe = client().onUpdate(api.presence.list, { roomToken }, (rows) => {
          cb(
            rows.map((u) => {
              const data = (u.data ?? {}) as { name?: string; hue?: number };
              return { id: u.userId, name: data.name ?? 'A villager', hue: data.hue ?? 200, online: u.online };
            }),
          );
        });
      }
    } catch (e) {
      console.warn('[presence]', e);
    }
  };
  const start = () => {
    void beat();
    if (timer) clearInterval(timer);
    timer = setInterval(beat, interval);
  };
  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
    if (sessionToken) void client().mutation(api.presence.disconnect, { sessionToken });
  };
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  addEventListener('pagehide', () => {
    if (!sessionToken) return;
    const blob = new Blob([JSON.stringify({ path: 'presence:disconnect', args: { sessionToken } })], { type: 'application/json' });
    navigator.sendBeacon(`${url}/api/mutation`, blob);
  });
  start();
}

/** Live pointers through batched-replay: we send ~4 batches a second, and replay everyone else smoothly. */
export function cursors(who: Me) {
  const sender = new Sender<{ x: number; z: number; k: number }>({
    send: (batch) => client().mutation(api.cursors.append, { room: ROOM, stream: who.stream, ...batch }).then(() => undefined),
    flushMs: 250,
    sampleMs: 33,
    onError: (e) => console.warn('[cursor]', e),
  });
  addEventListener('pagehide', () => void sender.flush());

  const player = new Player<{ x: number; z: number; k: number }>({
    interpolate: true,
    fetchAfter: async (stream, seq) => {
      const page = await client().query(api.cursors.history, { room: ROOM, stream, after: { seq, start: 0, creationTime: 0 }, limit: 50 });
      return page.batches;
    },
  });

  const latest = new Map<string, () => void>();
  let list: { stream: string; lastEnd: number }[] = [];

  const refresh = () => {
    const offset = player.clockOffset();
    const serverNow = offset !== undefined ? Date.now() + offset : Math.max(0, ...list.map((s) => s.lastEnd));
    const active = new Set(list.filter((s) => s.stream !== who.stream && s.lastEnd > serverNow - 60_000).map((s) => s.stream));
    for (const [stream, off] of latest) {
      if (!active.has(stream)) {
        off();
        latest.delete(stream);
      }
    }
    for (const stream of active) {
      if (latest.has(stream)) continue;
      latest.set(
        stream,
        client().onUpdate(api.cursors.latest, { room: ROOM, stream }, (batches) => {
          if (Array.isArray(batches)) player.ingest(stream, batches);
        }),
      );
    }
  };
  client().onUpdate(api.cursors.streams, { room: ROOM }, (r) => {
    list = r.streams;
    refresh();
  });
  setInterval(refresh, 5000);

  return {
    send(x: number, z: number, kind: PieceKind, keep = false) {
      sender.push({ x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, k: PIECE_KINDS.indexOf(kind) }, { keep });
    },
    /** Call once a frame: everyone else's pointer, by stream, at the replay playhead. */
    read(): Map<string, Cursor> {
      player.tick();
      const out = new Map<string, Cursor>();
      for (const stream of latest.keys()) {
        const v = player.value(stream);
        if (v) out.set(stream, { x: v.x, z: v.z, kind: PIECE_KINDS[v.k] ?? 'cottage' });
      }
      return out;
    },
  };
}
