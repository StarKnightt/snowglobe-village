# Snowglobe Village

A cozy 3D snow-globe town that everyone online builds together, live.

**Play:** https://snowglobe-village.vercel.app (needs a WebGPU browser: recent Chrome, Edge or Safari)

**Demo video (82 s):** https://youtu.be/AGcSiU9MsWI

Open the page and you are a villager. Pick a cottage, pine, lamp or snowman, click the snow and it appears in the globe for every visitor at once. Bigger pieces (fences, the bakery, the chapel, the clock tower) unlock as the whole village grows. Shake the globe and the snow swirls up from the floor.

Built for [Build Break](https://buildbreak.sh) Week 1 with **Convex**, **Sentry** and **Mastra**.

## What it uses

**Convex** holds the shared village:

- `pieces` table with a `by_cell` index. Two villagers clicking the same cell at the same moment: Convex runs the mutations one after the other, the second sees the first's row and gets a friendly "someone got there first" (`convex/village.ts`).
- Optimistic updates, so your piece shows the instant you click (`src/net.ts`).
- `@convex-dev/presence` for who is in the village right now.
- `@convex-dev/rate-limiter` per villager and for the whole village, so a script cannot fill the globe.
- `@convex-dev/aggregate` counts pieces by kind without scanning the table; the counts drive the unlocks (`convex/stats.ts`).
- `@convex-dev/batched-replay` streams everyone's pointer as small batches and plays them back smoothly (`convex/cursors.ts`).

**Sentry** shows what villagers actually do (`src/sentry.ts`):

- Session replay, including the 3D canvas. WebGPU canvases are not captured automatically, so the app pushes a canvas frame to the replay right after a render, about four a second.
- A `village.place` span for every build, metrics for placed and refused pieces, and a log line per build.
- Errors, with the villager's generated name as the user.

**Mastra** runs the Mayor (`convex/mayorAgent.ts`):

- A Mastra `Agent` on Groq (`openai/gpt-oss-120b`), called from a Convex Node.js action.
- When a build lands the village on a milestone, the place mutation schedules the Mayor. It reads the piece counts and recent builders and writes a short proclamation to the `proclamations` table (`convex/mayor.ts`). Every open globe is subscribed to it, so the card under the title updates for everyone at once.
- At most one proclamation every 45 seconds. Without `GROQ_API_KEY` set on the deployment the Mayor stays quiet and the game works the same.

The rendering is three.js on WebGPU with TSL node materials: instanced pieces, snowfall and stirred-snow sprites, chimney smoke, and warm point lights inside the globe.

## Run it

```powershell
pnpm install
pnpm exec convex dev     # creates a dev deployment and writes .env.local
pnpm dev                 # http://127.0.0.1:5210
```

Copy `.env.example` for the Sentry DSN (optional; without it Sentry stays off). For the Mayor, set a Groq key on the Convex deployment: copy it, then `Get-Clipboard | pnpm exec convex env set GROQ_API_KEY`. `?demo=1` opens a seeded village with no backend at all.

Seed an empty deployment so it does not open bare:

```powershell
pnpm exec convex run seed:village '{"count": 90}'
```

## Honest notes

- **Seeded pieces.** The live village starts with about 90 pieces placed by `convex/seed.ts`, signed "Seed". Everything else was built by visitors.
- **Reused code.** The glass globe, base, desk, room and their textures (`src/scene/room.ts`, `src/scene/roomTextures.ts`) are adapted from my earlier project nyc-snow-globe and credited in those files. The village, the pieces, the game and the whole backend are new for Build Break.
- **Reference photos** used for art direction are not in this repo (`refs/` is ignored); the plan and sources are in `refs-plan.json`. `PROMPT.md` and `critic-log.md` record the build-and-critique loop used for the look.
- **Build log:** [`hackathon.md`](hackathon.md).
- Written with an AI coding agent (Claude Code) under my direction.

## License

MIT
