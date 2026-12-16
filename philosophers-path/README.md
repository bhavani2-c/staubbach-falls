# <img src="../docs/icons/blossom.svg" width="34" height="34" align="absmiddle" alt=""> Philosopher’s Path

**Kyoto, Japan** &nbsp;·&nbsp; [All three walks](../README.md) &nbsp;·&nbsp; [Original prompt](PROMPT.txt) &nbsp;·&nbsp; [Source code](src/)

<img src="../docs/images/kyoto-canal.webp" width="100%" alt="A sunlit canal and stone footbridge beneath an arch of pink cherry blossoms">

Walk beside the canal under cherry blossoms. Stop at the stone lantern, then cross the granite bridge to watch petals drift through the reflections.

<p align="center">
  <img src="../docs/images/kyoto-lantern.webp" width="49%" alt="A stone lantern beside the shaded path and log fence">
  <img src="../docs/images/kyoto-bridge.webp" width="49%" alt="Sunlight on the water from the middle of the footbridge">
  <br><em>The stone lantern on the west bank and the canal seen from the bridge.</em>
</p>

## Take the walk

Run `npm ci` and `npm run build` in this directory. Open the generated **Philosophers Path.html** in a browser with hardware-accelerated WebGL 2 and half-float color buffers. The standalone file embeds Three.js, the scene, shaders and texture maps. No internet connection or local server is needed. On first load it takes a moment to build the trees, compile the shaders and capture indirect light.

Start with **M** for sound, then **Space** for a guided walk. The first stroll goes from the west bank to the middle of the footbridge. Press Space there to continue to the other bank. You can take over at any time with a movement key or by dragging.

| Action | Controls |
| --- | --- |
| Move and sidestep | W A S D |
| Walk forward or back | Up or down arrow |
| Look around | Drag, or use left and right arrows to turn and Q / E to tilt |
| Walk faster | Hold Shift |
| Start or stop the guided walk | Space or the walking icon |
| Enable or mute all audio | M or the speaker icon |
| Toggle the music layer | B or the menu |
| Hide or restore controls | H |
| Stop the guided walk and close the menu | Escape |
| Jump to the path, lantern, bridge or water | 1, 2, 3 or 4 |

On a touch screen, drag on the left to move and on the right to look around. The menu also offers a direct jump to the bridge. A touch device automatically uses a lighter scene. Add `?low` to the address to request it on a desktop. The camera respects the system’s reduced-motion setting for head bob and sway.

## Implementation

This is an artistic reconstruction of a 100 m stretch of the canal with two walkable banks and three crossings. The playable section extends for 74 m along each side. The houses, gardens and foothills provide scenery beyond the walking routes.

- `src/sakura.js` builds 30 trees from tapering branches with procedurally generated bark and layered, alpha-tested sprays of flowers. `src/garden.js` generates additional shrubs, blossoms, ground cover and hills. `src/petals.js` animates cupped individual petals using instanced geometry.
- `src/kyoto.js` builds the gates, houses, roof tiles, log rails, carved stone lantern, boundary markers and bridges. `src/terrain.js` generates convex, beveled embankment stones and individually worn pavers.
- `src/light.js` captures the directly lit surfaces at startup in a half-float render target. It integrates their reflected light at five heights with 48 samples per texel. This approximates one diffuse bounce, with an HDR environment supplying sky illumination. The key light is raised slightly above the visible disc for more light on the path. Indirect light and the main shadow map are cached. A moving shader offset adds the small change in dappled light under the trees.
- `src/river.js` and `src/lens.js` combine a clipped planar reflection, depth-based refraction, animated wave slopes, caustics, grass motion and glints. Refraction is a screen-space approximation, so the edge of the frame can lose detail. The camera meters log luminance, adapts exposure over time and applies atmospheric scattering, bloom, lens distortion, chromatic aberration and grain. The final image is tone-mapped for a standard browser display.
- `src/walk.js` and `src/bounds.js` handle free walking and the guided route. `src/audio.js` synthesizes brook, breeze, footsteps, birds, piano, plucked strings and pads in Web Audio. The master starts muted and the music can be switched off independently.

## Build and verify

Use Node.js and npm from this folder. The locked dependencies are Three.js 0.187.0 and esbuild 0.28.2.

```sh
npm ci
npm test
npm run build
npm start
```

The build embeds the source and local maps in `Philosophers Path.html` using `src/shell.html` as its template. The development server compiles on request at [127.0.0.1:5741](http://127.0.0.1:5741/).

The movement tests cover the deck profile, both railings at several frame rates, the full length of each bank and all three crossings. The standalone build was also exercised offline in Chromium on an Apple M4 Pro. The checks included walking, crossing in both directions, stopping at a parapet, a complete guided approach, touch emulation, resizing and audio controls. The browser reported approximately 50–60 fps at 1080p in that test. Other GPUs and viewport sizes will vary.

## References and materials

The opening view follows the supplied photograph. Additional visual references came from [Nippon.com](https://www.nippon.com/es/guide-to-japan/gu003021/) and [Kyoto photographer Imamiya](https://www.imamiya.jp/haruhanakyoko/info/tetsugaku.htm). The renderer builds the scenery from code and local textures.

The ten local texture maps are from five [CC0 Poly Haven materials](https://polyhaven.com/license).

- [Granular Concrete](https://polyhaven.com/a/granular_concrete) by Michael Jenkins and Dario Barresi
- [Japanese Stone Wall](https://polyhaven.com/a/japanese_stone_wall) by Charlotte Baglioni, Rico Cilliers and Dario Barresi
- [Dry River Pebbles](https://polyhaven.com/a/dry_river_pebbles) by Amal Kumar
- [Forest Floor](https://polyhaven.com/a/forest_floor) by eye-candy.xyz
- [Mossy Rock](https://polyhaven.com/a/mossy_rock) by Rob Tuytel

The [Three.js r187](https://github.com/mrdoob/three.js/releases/tag/r187) MIT license is included in the standalone file.

---

[← All three walks](../README.md) &nbsp;·&nbsp; [Follow me on X @Bhavani_00007](https://x.com/Bhavani_00007)
