# <img src="../docs/icons/dome.svg" width="34" height="34" align="absmiddle" alt=""> Oia

**Santorini, Greece** &nbsp;·&nbsp; [All three walks](../README.md) &nbsp;·&nbsp; [Original prompt](PROMPT.txt) &nbsp;·&nbsp; [Source code](src/)

<img src="../docs/images/oia-steps.webp" width="100%" alt="Cascading bougainvillea and whitewashed steps above a blue dome and the Aegean">

Descend the stone steps past the blue door and flowering bougainvillea. From the last landing, watch the boats pass the church dome below.

<p align="center">
  <img src="../docs/images/oia-door.webp" width="49%" alt="A weathered blue door beside terracotta pots of geraniums">
  <img src="../docs/images/oia-overlook.webp" width="49%" alt="A blue church dome and bell tower overlooking sailboats in the caldera">
  <br><em>The blue door at the bend and the church above the caldera.</em>
</p>

## Take the walk

Run `npm ci` and `npm run build` in this directory. Open the generated **index.html** directly in a hardware-accelerated browser. It includes Three.js 0.187.0, the full scene, materials, shaders, sounds and controls in one file. No connection or server is required for playback. The renderer uses WebGL 2 with floating-point render targets. A landscape window shows the full breadth of the village and caldera.

| Action | Desktop |
| --- | --- |
| Walk and sidestep | W A S D |
| Look around | Drag, or use left and right arrows to turn and Q / E to tilt |
| Walk forward or back | Up and down arrows |
| Walk faster | Hold Shift |
| Start or pause the guided stroll | Space or the play button |
| Jump to the upper steps, blue door or overlook | 1, 2 or 3 |
| Enable or mute all sound | M or the speaker |
| Toggle music | B or the musical note |
| Show the controls and viewpoint picker | ? |
| Hide or restore the interface | H |
| Toggle fullscreen when available | F |

Touch the circular pad to move and drag the scene to look around. Tap the question mark for the three saved views. The sound starts muted. Enable it with the speaker, then turn off the note to hear just the wind, surf, footfalls and occasional bells. Pausing the stroll leaves the water, boats and plants in motion. Moving or looking around takes control back from the guide.

## How the scene works

- The lane follows two independent curves. Forty stone steps descend 6.6 metres to the overlook. Hand-shaped coping and chipped stone edges follow the bends. Travel is confined to the lane and landing. The surrounding roofs and interiors are scenery.
- This is an artistic interpretation of Oia. The sea lies 138 metres beneath the modeled upper terrace. Twelve vessels follow long curved routes. The level, layout and boat positions were chosen for the composition.
- A linear half-float renderer captures the sunlit scene from the light direction and integrates one indirect bounce into a grid of irradiance probes at startup. An HDR sky, local screen-space contact shading and colour transfer fill in smaller details. The probe grid and sun shadow map remain fixed while the leaves sway. A luminance meter adapts exposure over time before a filmic roll-off maps the image to the display.
- Web Audio generates the entire soundscape, including the plucked strings, felt piano partials, pads and reverberation. Walking distance controls both footfalls and camera motion. The system's reduced motion preference disables head bob and idle breathing.

## Build from source

The editable files live in **src/**. With Node.js and npm installed, run these commands from this directory.

```sh
npm ci
npm run build
npm start
```

Open [the loopback preview](http://127.0.0.1:4177/). Run `npm run build` again after editing. The build embeds the Three.js license in the HTML.

For a lighter render, append `?lite` to the URL. Touch devices use that profile by default. Use `?stroll` to start walking on load or `?clean&view=2` for an unobstructed view of the caldera. URL view indices start at zero. Press H to restore the controls.

## Visual references

The supplied photograph guided the wide-angle composition. Additional studies of the [stairway and church proportions](https://i.pinimg.com/736x/d5/89/40/d589409f0d5cbb787b09cc026fb4bd7c.jpg) and [vaults, bells and sea](https://images.squarespace-cdn.com/content/v1/6115d66cb356dc2356e173ca/1628833874268-BOY2NFJHHF4M8RIHN0DJ/Santorini7.jpg) guided the modeling. All scenery is generated in code.

---

[← All three walks](../README.md) &nbsp;·&nbsp; [Follow me on X @Bhavani_00007](https://x.com/Bhavani_00007)
