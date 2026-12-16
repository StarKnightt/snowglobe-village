# Hackathon log

- **Project:** Snowglobe Village
- **Event:** Build Break
- **What it does:** A cozy 3D snow-globe town that everyone online builds together, live, one cottage, pine or lamp at a time.
- **Live app:** https://snowglobe-village.vercel.app
- **Repo:** https://github.com/StarKnightt/snowglobe-village
- **Frontend:** Vercel
- **Convex deployment:** https://cheerful-warthog-471.convex.cloud
- **Components:** @convex-dev/presence, @convex-dev/rate-limiter, @convex-dev/aggregate, @convex-dev/batched-replay
- **Partner stack:** convex, sentry
- **Convex features:** schema, indexes, queries, mutations, internal mutations, realtime queries, optimistic updates, registered components
- **Auth:** none
- **AI models:** none
- **Started:** 2026-12-15T13:41:31Z
- **Last updated:** 2026-12-16T15:20:00Z

## Partner evidence

- **Convex:** shared village state: pieces with one-per-cell placement, presence, rate limits per villager and village-wide, aggregate piece counts that unlock new kinds, and live cursors through batched replay and a seed mutation for an empty deployment (`convex/schema.ts`, `convex/village.ts`, `convex/stats.ts`, `convex/presence.ts`, `convex/cursors.ts`, `convex/seed.ts`, `convex/convex.config.ts`, `src/net.ts`)
- **Sentry:** errors, a traced `village.place` span for every build, logs, metrics, and session replay that records the WebGPU canvas through manual snapshots (`src/sentry.ts`, `src/main.ts`)

## Log

### 2026-12-15 - working tree
No commits yet, so dates come from file modification times. Set up the Convex
backend: a pieces table indexed by cell, a place mutation that rejects taken
cells, presence, rate limiting, aggregate counts with unlock thresholds, and
live cursors with batched replay (`convex/`, `shared/village.ts`, `src/net.ts`).

### 2026-12-16 - working tree
Built the snow-globe world in three.js on WebGPU: half-timbered cottages with lit
windows, chimney smoke, a lit tree with a star, snowfall and a shake that stirs
the snow. The glass globe, base, desk and room are adapted from my earlier
nyc-snow-globe project and credited in the file header; the village, game and
backend are new. Added an offline demo mode with a seeded town (`src/scene/`,
`shared/seedLayout.ts`, `src/main.ts`).

### 2026-12-16 - working tree
Moved from a local anonymous deployment to a cloud dev deployment and checked
live building end to end. Added Sentry: a span per build, metrics and logs for
placed and refused pieces, and session replay with canvas frames, so a replay
shows the town going up (`src/sentry.ts`, `src/main.ts`).

### 2026-12-16 - working tree
Deployed the Convex functions to production and seeded it with 90 pieces signed
"Seed" so the first visitor lands in a real town (`convex/seed.ts`). Deployed the
frontend to Vercel from the public repo. Added the README with honest notes on
seeding and reused code.
