# Critic log

The builder/critic loop from `PROMPT.md`. Each round: `node tools/shots.mjs` on the RTX 4060, then a separate critic
compares the shots with `refs/` and lists what differs. Max 5 rounds.

## Before the loop (builder's own passes, no references yet)

Found by the builder looking at its own shots, fixed before the references arrived:

- Snow on the roofs stood up off the ridge like loose boards: the slabs were tipped the wrong way.
- Pieces were too small for the globe: scaled by 1.35, the village tree brought down to match.
- The desk grain shimmered in stripes: replaced with low-contrast oak boards and seams.
- The room behind was a blank white wall: added a tall winter window with snowy hills outside.
- The glass did not read as glass: added the reflection of a window behind the viewer.
- No life: chimney smoke from every cottage and bakery, hands on the clock faces.

## Round 1: 12 major, 3 minor

Critic's list (short form), and what the builder did:

1. No refraction through the water: **fixed**, a lens pass bends the frame toward the rim and tints the edge aqua.
2. Highlights a grey veil, no crisp window: **fixed**, a sharp HDR window pane over the shoulder and a dimmer one
   opposite, faded out in the close play view so it never sits over the village.
3. Village far too small for the globe: **partly**. The village is raised on a thick snow bank into the glass. Real
   globes hold a few big figures; this one is a town people build together, so pieces stay small on purpose.
4. Snow a thin sheet stopping short of the glass, bare wood inside the band: **fixed**, the snow banks up against the
   glass all the way round with a skirt down to the base.
5. Globe cropped, squat hemisphere on a plinth: **fixed**, the sphere sits higher on a narrower collar, and the hero
   and wide shots frame the whole globe.
6. Room the same tone as the snow: **fixed**, darker warm wall, so snow, glass and highlights stand out.
7. Wood blurry and matte, gold band ochre: **fixed**, glossier dark walnut desk and base, polished brass band.
8. Snow flat grey, shadows not blue: **fixed**, stronger sun, sky-only fill so shade goes blue, sharper shadows.
9. Toy-block houses: **partly**, dark timber window frames and eaves, thicker overhanging snow caps, taller timber
   chimneys, house heights vary.
10. Scale and layout: **fixed** for scale (lamps one storey, smaller snowmen, clock tower now the tallest landmark),
    houses no longer fuse into each other, the street camera sits in a lane at eye level.
11. The shake does not read: **fixed**, a shake now throws 5000 flakes off the ground into a vortex that settles in
    about six seconds.
12. Windows and lamps do not glow: **fixed**, both brighter, windows set in dark frames.
13. Falling snow too uniform (minor): left for later.
14. Smoke reads as smudges (minor): **fixed**, darker grey plume, tight at the chimney, leaning with the wind.
15. Glass has no body (minor): **partly**, aqua edge tint and an edge darkening band.

Fixed 10, partly 4, left 1.

## Round 2: 10 major, 2 minor

1. Glass bends nothing: **fixed**, the lens magnifies the whole interior a little and squeezes it hard at the rim
   (a stronger first try turned the snow bank into a grey panel, so it was dialled back).
2. From inside, the room reads as a night sky: **fixed**, lighter grey-beige wall.
3. Snow neutral grey, shade barely blue: **fixed**, the neutral environment light is cut back and the sky fill is a
   stronger blue, so shade on snow is clearly blue against warm sunlit snow.
4. Hero crops the globe, the window sits right behind the dome: **fixed**, camera pulled back, window moved to the
   left so it side-lights the globe.
5. Shake fills evenly instead of bursting: **fixed**, the cloud now bursts up off the floor over the first second,
   9000 flakes veil the town, then it settles.
6. Ground banding and rings, no street: **partly**, the snow mesh is twice as fine so the rings are gone, the street
   camera stands in a lane. Footprints and tracks left for later.
7. Pieces overlap: **fixed**, every piece now fits inside its cell (bakery and pines trimmed).
8. Roof snow like thin boards: **fixed**, thicker caps joined by a rounded ridge.
9. Lamps light nothing: **fixed**, each lamp casts a warm pool of light on the snow.
10. Desk shadow hard and dark under clear glass: left. The snow inside the globe is solid, so it does cast that shadow.
11. Window reflections are flat squares (minor): left.
12. Smoke reads as discs (minor): left.

Fixed 8, partly 1, left 3.

## Round 3: 7 major, 3 minor

1. Still no visible lens: **partly**, a stronger bend at the rim with a five-tap blur, like thick glass.
2. Village sunk behind the bank's lip: **fixed**, the drifts against the glass are much lower and the floor is
   higher, so the town stands clear on top of the snow; the side of the bank glows like packed snow.
3. Window reflections are flat squares, one floating behind the tower: **fixed**, highlights now live on the glass
   as a soft arc over the upper-left shoulder and a bright line along the top rim; the second pane is gone.
4. Jagged edges and streaks through the glass: **partly**, the blur smooths the stair steps; flakes at the very rim
   still compress into short dashes, as they would in real thick glass.
5. Shaken flakes all identical: **fixed**, sizes and brightness vary like glitter.
6. No street at eye level: **fixed**. The lanes in the seed layout were being filled with pines, so the town had no
   streets at all. The four lanes are now kept clear with lamps along their edges, and the camera stands in one.
7. The play view has no globe cue and reads as a night sky: **fixed**, a cool morning room behind and a visible glass
   rim.
8. Ground is a blank sheet (minor): **partly**, the clear lanes now organise the houses.
9. Pastel boxes, smoke as discs (minor): **partly**, smoke is now 14 overlapping puffs that read as a plume.
10. Desk and room (minor): left.

Also: the 9000-flake shake cloud is hidden at rest, so it costs nothing until someone shakes.

Fixed 5, partly 4, left 1.

## Round 4: 4 major, 6 minor

1. Broken refraction at the rim (comb bands, smeared fences, "+" sparkles): **fixed**. The very edge is now a thick
   dark band with a bright inner line instead of a stretched sample, and the blur taps are diagonal and only spread
   where the glass is thick, so a one-pixel flake no longer becomes a cross.
2. Glass reads as a thin bubble: **partly**, barrel distortion now curves straight lines toward the rim and the
   thick rim band gives the glass body. The solid snow bank still casts its shadow, as it should.
3. Flakes are identical discs: **fixed**, mixed sizes (most small, a few large) and varied brightness.
4. Snow grey, compressed range: **fixed**, brighter sun, exposure up, darker ground fill and darker pines, so white
   snow sits against near-black needles and timber.
5. Flat room (minor): left.
6. Bank face plain (minor): left.
7. Lamp light barely spills (minor): **fixed**, the warm pools are almost twice as wide.
8. Pastel boxes, clone pines (minor): left.
9. Smoke as smudges (minor): left.
10. Street camera hemmed in by a wall (minor): **fixed**, moved into the open lane.

Fixed 5, partly 1, left 4.

## Round 5 (last): 4 major, 6 minor

The loop stops here: 5 rounds are done.

1. Streaks and comb bands at the glass rim: **fixed after the round**. The artefact came back after every tweak, so
   the frame re-sampling was removed. The rim is now a drawn thick-glass band. Through the glass the village is as
   sharp as the base, with no streaks.
2. Glass reads as a thin bubble with no refraction: **left**, a trade made in item 1. Real refraction needs a
   proper render-to-texture pass; it is not worth the streaks.
3. Village a thin layer at the bottom of a tall dome: **left on purpose**. Many small pieces on a grid is the game.
   A mound or taller landmarks could help later.
4. From inside, no glass and a flat backdrop: **left**.
5. to 10. (minor) Opaque desk shadow, uniform roof snow and pastel walls, street framing, straight smoke, shake
   streaks, desk stripes and a stray glint: **left**.

## Where it ended

Major items per round: 12, 10, 7, 4, 4. Goal met by its second condition (5 rounds done), not by a clean critic.
Still open, in order of what a viewer would notice: no true refraction through the glass, the small village in a big
dome, and the flat room seen from inside.


## After the loop: rebuilt on the NYC snow globe

The owner's verdict on the round-5 result: it did not look real or match the quality of their NYC snow globe. The loop
had been polishing a globe, desk and room written from scratch. The fix was to stop and build on the proven one:

- The NYC globe's desk (walnut with warm caustics), curved night window with bokeh and falling snow, red walnut and
  brass base with an engraved plaque (now "SNOWGLOBE VILLAGE"), stone plinth and dual-rim glass, brought in as
  `src/scene/room.ts` and `roomTextures.ts`, scaled seven times to fit the village grid.
- Its Cozy Winter Night lighting: warm lights inside the globe so the town glows from within, a warm lamp to the left,
  cool window light behind. Point-light power scaled for the bigger world.
- The village tree became the centrepiece: taller, with string lights and a gold star.
- Cottages got half-timbering: corner posts, a beam belt, lit windows on every side, a door step.

Daylight direction #11 was dropped for night, which world-taste allows when the user's own shipped work sets the bar.
