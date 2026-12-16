# The goal and the loop

Snowglobe Village is built the way The Golden Line and the NYC snow globe were: a goal that says when it is done, and a
builder/critic loop that checks screenshots against real photographs.

## Goal

```text
F:\hackathon\snowglobe-village runs as a live multiplayer snow-globe village (?demo=1 offline), opens at 60fps on an
RTX 4060 with no console errors, and the critic's last round found nothing major (or 5 rounds are done).
```

## Direction (world-taste)

```text
WORLD:      a glass snow globe on an oak desk; inside, a tiny snowy village everyone online builds together
TIME:       cozy winter night: the town glows from within, bokeh city lights through the window behind
HERO SHOT:  the whole globe on the walnut desk, the lit tree with its star, warm caustics on the wood
DIRECTION:  the NYC snow globe's Cozy Winter Night (warm glow inside, cool window behind, walnut and brass)
CAMERA:     low drone over the village for play; eye level at the street for the close shots
DIALS:      REALISM 5 · DENSITY 7 · LIFE 6
```

## The loop

Run this gauntlet until the critic finds nothing major, max 5 rounds:

1. Builder implements or improves the scene.
2. Builder runs `node tools/shots.mjs` (offline demo village, on the RTX 4060, fails on a software rasteriser or a
   console error): the fixed cameras (hero, close, wide, street, away, top) plus 3 mid-shake frames.
3. A separate critic agent, run sequentially and never in parallel, compares every screenshot against the real photos
   in `refs/<camera>/`: glass snow globes as product shots, snowy villages in the morning, winter rooftops and chimney
   smoke. It lists every concrete difference that makes it look fake (glass, snow colour and shadow tint, proportions,
   light direction, smoke, materials). No "looks good": only differences from the references, most visible first.
4. Builder fixes every major item, then repeats from step 2.

Each round's list, and how many items were fixed, is logged in `critic-log.md`.
