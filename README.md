<p align="center">
  <img src="docs/three-walks.svg" width="100%" alt="Three Walks — Switzerland, Japan and Greece">
</p>

<p align="center">
  Three first-person walks by <strong>Bhavy</strong>, built with <strong>Three.js</strong>, <strong>WebGL 2</strong> and <strong>Web Audio</strong>.
</p>

<p align="center">
  <a href="https://x.com/Bhavani_00007"><img src="docs/follow.svg" width="268" alt="Follow me on X @Bhavani_00007"></a>
</p>

<table>
  <tr>
    <th width="33%" align="center" valign="top"><img src="docs/icons/peaks.svg" width="28" height="28" align="absmiddle" alt=""><br><a href="docs/staubbach.md">Staubbach Falls</a><br><sub>Lauterbrunnen, Switzerland</sub></th>
    <th width="33%" align="center" valign="top"><img src="docs/icons/blossom.svg" width="28" height="28" align="absmiddle" alt=""><br><a href="philosophers-path/README.md">Philosopher’s Path</a><br><sub>Kyoto, Japan</sub></th>
    <th width="33%" align="center" valign="top"><img src="docs/icons/dome.svg" width="28" height="28" align="absmiddle" alt=""><br><a href="oia/README.md">Oia</a><br><sub>Santorini, Greece</sub></th>
  </tr>
  <tr>
    <td align="center" valign="top">
      <a href="docs/staubbach.md"><img src="docs/images/staubbach-meadow.webp" width="100%" alt="Wildflowers along a timber fence, a chalet and Staubbach Falls against the Alps"></a><br>
      <a href="PROMPT.txt"><strong>Original prompt</strong></a><br>
      <sub><a href="src/">Code</a> · <a href="docs/staubbach.md">Guide</a></sub>
    </td>
    <td align="center" valign="top">
      <a href="philosophers-path/README.md"><img src="docs/images/kyoto-canal.webp" width="100%" alt="A sunlit canal and stone footbridge beneath an arch of pink cherry blossoms"></a><br>
      <a href="philosophers-path/PROMPT.txt"><strong>Original prompt</strong></a><br>
      <sub><a href="philosophers-path/src/">Code</a> · <a href="philosophers-path/README.md">Guide</a></sub>
    </td>
    <td align="center" valign="top">
      <a href="oia/README.md"><img src="docs/images/oia-steps.webp" width="100%" alt="Cascading bougainvillea and whitewashed steps above a blue dome and the Aegean"></a><br>
      <a href="oia/PROMPT.txt"><strong>Original prompt</strong></a><br>
      <sub><a href="oia/src/">Code</a> · <a href="oia/README.md">Guide</a></sub>
    </td>
  </tr>
</table>

Select a screenshot to see two more views from that walk, its controls and how it was built.

## <img src="docs/icons/prompt.svg" width="28" height="28" align="absmiddle" alt=""> Scene prompts

Each **Original prompt** link opens the full text. Expand a short version below to copy it, or use the template for a place of your own.

<details>
<summary><strong>Staubbach Falls · Meadow trail</strong></summary>

```text
Build a real-time first-person walk through Lauterbrunnen in Three.js.
Start on a twin-track gravel path between wildflowers and timber fences.
Pass a chalet, turn through the spruce grove and look up at Staubbach Falls.
Use warm afternoon light, indirect bounce and windblown spray against rock.
Let the rush of water grow louder as the walker approaches the basin.
Include free movement, a guided walk and separate music and nature controls.
```

</details>

<details>
<summary><strong>Philosopher’s Path · Cherry blossom canal</strong></summary>

```text
Build a real-time Three.js walk along Kyoto’s Philosopher’s Path in spring.
Arch mature cherry trees over the canal and the worn granite paving.
Place a stone lantern beside the log fence and a low bridge between banks.
Backlight the petals and let broken sunlight move over shallow, clear water.
Blend footsteps, a running brook and birds with optional soft music.
Let the walker explore both banks or follow a guided route onto the bridge.
```

</details>

<details>
<summary><strong>Oia · Cliffside steps</strong></summary>

```text
Build a real-time first-person walk down a winding stairway in Oia.
Frame the opening with white plaster, a weathered blue door and flowers.
Round the bend to reveal blue domes, a bell tower and boats in the caldera.
Use late-afternoon sunlight, warm reflected light and glints on the Aegean.
Layer the sea breeze, footfalls and distant bells with optional music.
Support free walking, a guided descent and a pause at the overlook.
```

</details>

<details>
<summary><strong>Template for a new walk</strong></summary>

```text
Build a real-time first-person walk through [place] in Three.js.
Start at [first viewpoint] and follow [route] toward [landmark].
Model [materials and details] and animate [motion in the scene].
Use [time of day], [weather] and indirect light to shape the view.
Blend [nearby sounds] and [distant sounds] with optional music.
Include keyboard and touch controls, free walking and a guided route.
Test the route in a browser and capture [three specific viewpoints].
```

</details>

## <img src="docs/icons/compass.svg" width="28" height="28" align="absmiddle" alt=""> Run a walk

Use Node.js 22.12 or later, npm and a browser with hardware-accelerated WebGL 2.

```sh
git clone https://github.com/bhavani2-c/staubbach-falls.git
cd staubbach-falls
```

Run `npm ci` in the folder for your walk, then build it there. The resulting HTML file runs offline.

| Folder | Build and open |
| --- | --- |
| Repository root | `npm run standalone` → `Staubbach.html` |
| [philosophers-path](philosophers-path/) | `npm run build` → `Philosophers Path.html` |
| [oia](oia/) | `npm run build` → `index.html` |

Press <kbd>Space</kbd> for a guided walk or use <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> to explore. Drag to look around. Press <kbd>H</kbd> to hide the controls for a screenshot.

---

<p align="center">
  <a href="film/README.md">How to render the 20-second Staubbach film</a> &nbsp;·&nbsp; <a href="https://x.com/Bhavani_00007">Follow @Bhavani_00007 on X</a>
</p>
