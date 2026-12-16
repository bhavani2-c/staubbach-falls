# Staubbach Falls film

Follow a single journey from the wildflower meadow to the cliff rim in 20 seconds. The six camera moves use the same geometry, light, wind and water simulation as the interactive walk. The film tools render the WebGL canvas directly so the controls stay off-screen.

| Time | Shot |
| --- | --- |
| 0.00 s | Glide past lupines and the timber fence toward the Alps |
| 3.33 s | Rise past the geraniums on the chalet balcony |
| 6.67 s | Follow the yellow Staubbachfall marker at the fork |
| 10.00 s | Clear the spruce trees for a full view of the cascade |
| 13.33 s | Approach the spray and wet rocks above the basin |
| 16.67 s | Tilt up the falling water to the sunlit cliff rim |

## Render locally

Use a machine with hardware-accelerated WebGL 2 and H.264 WebCodecs encoding. The renderer was tested on Apple silicon. Install Node.js, npm, Python 3.11, and FFmpeg with ffprobe, libx264 and AAC support. Run these commands from the project root.

```sh
npm ci
npm ci --prefix film
(cd film && npx playwright install chromium)
python3.11 -m venv .venv
.venv/bin/python -m pip install -r film/requirements.txt

node film/render.mjs --preview
node film/render.mjs
.venv/bin/python film/score.py
.venv/bin/python film/edit.py
```

The final **Staubbach Falls.mp4** contains 1,200 frames of 1920 × 1080 video at 60 fps and 48 kHz stereo audio. The movie, intermediate footage, previews and cached audio stay local. Allow about 1 GB of working space after installing dependencies.

## Adjust the film

- [shots.json](shots.json) defines each camera move. Each pose gives X, Y and Z in metres followed by yaw, pitch and vertical field of view in degrees. The clock sets the starting simulation time in seconds.
- [render.mjs](render.mjs) starts Vite on loopback and launches headless Chromium. It renders two samples per frame at 2560 × 1440. WebCodecs encodes at 1440p or 1080p depending on hardware. To recapture one take, run `node film/render.mjs pool`.
- [edit.py](edit.py) combines the shutter samples, downsamples the picture, blends the transitions and verifies the running time. Use `--picture` to build the silent cut or `--mux` to pair an existing cut with a revised score.
- [score.py](score.py) arranges Edvard Grieg’s *Morning Mood* for piano and synthesized strings. Two bars of 6/8 accompany each shot. Filtered noise builds from a distant rush to a wider spray as the camera approaches the basin.

## Music credits

The first score render fetches individual piano notes from the [Tone.js Salamander library](https://github.com/Tonejs/audio/tree/master/salamander) and checks them against [piano.json](piano.json). The recording uses [Salamander Grand Piano V3 by Alexander Holm](https://github.com/sfzinstruments/SalamanderGrandPiano), licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The samples are trimmed, tuned, balanced in stereo, sequenced and mixed with synthesized strings, reverb and waterfall ambience. The exported MP4 embeds the sample credit.
