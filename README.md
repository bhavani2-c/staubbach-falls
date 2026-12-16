# Three walks in Three.js

Explore a Swiss waterfall, a cherry-blossom canal in Kyoto, and the cliffs of Santorini. Each walk has its own source code, original text prompt, controls, and offline build.

| Scene | Source | Original prompt | Build from the repository root |
| --- | --- | --- | --- |
| [Staubbach Falls, Switzerland](#staubbach-falls) | [Source](src/) | [Prompt](PROMPT.txt) | `npm ci && npm run standalone` |
| [Philosopher’s Path, Japan](philosophers-path/README.md) | [Source](philosophers-path/src/) | [Prompt](philosophers-path/PROMPT.txt) | `cd philosophers-path && npm ci && npm run build` |
| [Oia, Greece](oia/README.md) | [Source](oia/src/) | [Prompt](oia/PROMPT.txt) | `cd oia && npm ci && npm run build` |

Run the command for the walk you want, then open the generated HTML file in that scene’s directory. Use **W A S D** to walk, drag to look around, or press **Space** for a guided stroll. Each scene uses WebGL 2 and generates its soundscape with Web Audio.

## Staubbach Falls

Explore Lauterbrunnen Valley in a first-person Three.js walk. Follow the meadow path past timber chalets, take the fork through the spruce grove, and look up through the spray at Staubbach Falls.

Run `npm ci` and `npm run dev`, then open the local URL in a WebGL 2 browser. To take the walk offline, run `npm run standalone` and open **Staubbach.html**. The generated file includes the scene, Three.js, and all 14 texture maps.

[Original scene prompt](PROMPT.txt) · [Render the 20-second film](film/README.md)

### Walk

Press **Space** to follow the gravel path from the meadow. At the yellow sign the walk takes the right fork, passes through the spruce grove, and ends facing up at the falls. The walk takes about six minutes. Drag to look around at any point. Press any movement key to take over.

| Action | Control |
| --- | --- |
| Walk and sidestep | W A S D |
| Walk faster | Hold Shift |
| Look around | Drag, or double-click to capture the mouse |
| Release mouse or stop following | Esc |
| Turn and tilt with keys | Left and right arrows, Q and E |
| Move forward and back | Up and down arrows |
| Follow the trail or stop | Space |
| Jump to the meadow, chalet, falls, or junction | 1, 2, 3, 4 |
| Nature sounds and piano | N and M independently |
| Open controls | Map icon or ? |
| Toggle full screen | F |
| Hide or show controls | H |

On a touch screen, drag on the left side to walk and on the right to look. The map button opens the viewpoint list and guided walk. Landscape shows the widest view. The first walking or looking gesture enables the natural soundscape. Music is opt-in.

### Source and builds

The project pins [Three.js 0.187.0](https://www.npmjs.com/package/three/v/0.187.0) and Vite 8.3.1. Use a recent Node.js with npm. Desktop Chromium with hardware acceleration gives the best tested experience.

- `npm run build` creates a static site in `dist/` with relative paths. Serve this directory over HTTP.
- `npm run preview` serves the built site locally.
- `npm run standalone` rebuilds the site and embeds scripts, styles and textures in `Staubbach.html`.
- Append `?lite` to reduce plant distances, resolution, antialiasing and shadow resolution, or `?high` to force the high settings.

### Rendering notes

- **Scale.** Each world unit is one metre. The eye is 1.65 m above the triangulated path. The waterfall leaves the rim at 310.6 m in scene coordinates and meets a basin at 12.75 m. The terrain, settlement and route are an artistic reconstruction guided by the supplied photograph and additional [Staubbach views](https://www.jimzuckerman.com/blog-post/staubbach-falls-lauterbrunnen-switzerland). The layout and hiking signs are illustrative.
- **Lighting.** A filtered HDR cubemap captured in the valley supplies indirect environment lighting and reflections. A half-resolution screen-space pass estimates nearby diffuse bounce and contact occlusion from depth and linear radiance. A directional shadow map follows the walker. A GPU luminance meter drives exposure adaptation before tone mapping, lens distortion, chromatic separation and grain. On hardware lacking renderable floating-point color, the renderer falls back to a lower dynamic range.
- **Water.** Moving layers use the time of flight of falling water. A depth-limited ray march integrates mist and shafts of light. Windblown spray, ripple shading, and wet stone finish the base.
- **Geometry.** The terrain, cliff walls, snow ridges, chalet exteriors, fences, vegetation and signposts are built from code. Close flowers and trees use geometry. Distant vegetation uses procedurally drawn cutouts. The walk is bounded around the paths, with exterior-only buildings. The environment probe is static and the local bounce pass can only sample surfaces visible to the camera.
- **Audio.** Web Audio synthesizes the water, wind, cowbells, footfalls, piano and pads locally. The waterfall is spatialized and gains high frequencies as the listener approaches.

### Material sources

The surface scans are [Poly Haven CC0 assets](https://polyhaven.com/license), bundled as WebP diffuse and OpenGL normal maps. All seven material pairs are in `public/textures/`.

| Use | Source |
| --- | --- |
| Fractured stone and wet boulders | [Rock Face 03](https://polyhaven.com/a/rock_face_03) |
| Stratified cliff detail | [Cliff Side](https://polyhaven.com/a/cliff_side) |
| Chalet timber | [Rough Wood](https://polyhaven.com/a/rough_wood) |
| Fence and post grain | [Wood Planks Grey](https://polyhaven.com/a/wood_planks_grey) |
| Wheel tracks | [Gravel Ground 01](https://polyhaven.com/a/gravel_ground_01) |
| Smaller stones | [Gravel](https://polyhaven.com/a/gravel) |
| Meadow soil | [Leafy Grass](https://polyhaven.com/a/leafy_grass) |

The [Three.js license](THREE-LICENSE.txt) is also included inside the single-file edition.
