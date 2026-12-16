"""Build the 20-second cut from deterministic, twice-sampled camera takes."""
from __future__ import annotations

import argparse
import json
import subprocess as sp
from pathlib import Path
import numpy as np


HERE = Path(__file__).resolve().parent
OUTPUT = HERE / "output"
MOVIE = HERE.parent / "Staubbach Falls.mp4"
SHOTS = json.loads((HERE / "shots.json").read_text())
FPS, HANDLE = 60, 12
W, H = 1920, 1080
FRAME_BYTES = W * H * 3 // 2  # 8-bit planar YUV 4:2:0
FRAME_COUNT = 20 * FPS
FFMPEG = ["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-y"]


def crossfade(previous: bytes, current: bytes, fraction: float) -> bytes:
    """Smoothstep in display space, including both chroma planes."""
    if fraction <= 0:
        return previous
    if fraction >= 1:
        return current
    weight = round(256 * fraction**2 * (3 - 2 * fraction))
    result = np.frombuffer(previous, np.uint8).astype(np.uint16) * (256 - weight)
    result += np.frombuffer(current, np.uint8).astype(np.uint16) * weight
    return ((result + 128) >> 8).astype(np.uint8).tobytes()


def decode(shot):
    # Annex B has no reliable clock here. Pair the two shutter samples, then
    # set the time from the sequential frame number, independent of GPU speed.
    filters = (
        "tmix=frames=2:weights=1 1,select='mod(n,2)',settb=1/60,setpts=N,"
        "scale=1920:1080:flags=lanczos,setsar=1"
    )
    source = OUTPUT / "takes" / (shot["name"] + ".h264")
    command = FFMPEG + [
        "-threads", "3", "-filter_threads", "2", "-r", "120", "-i", str(source),
        "-vf", filters, "-fps_mode", "passthrough", "-pix_fmt", "yuv420p",
        "-f", "rawvideo", "pipe:1",
    ]
    with sp.Popen(command, stdout=sp.PIPE) as process:
        while True:
            frame = process.stdout.read(FRAME_BYTES)
            if not frame:
                break
            if len(frame) != FRAME_BYTES:
                raise RuntimeError(f"Incomplete frame in {source}")
            yield frame
        if process.wait():
            raise RuntimeError(f"Decoding failed for {source}")


def sequence():
    # Keep only the overlap in memory. Each transition is centred on a downbeat.
    tail = []
    for index, shot in enumerate(SHOTS):
        print("Cutting", shot["name"], flush=True)
        previous, tail = tail, []
        last = index == len(SHOTS) - 1
        length = shot.get("frames", 200)
        mix_frames = [0, 20, 22, 18, 24, 24][index]
        count = 0
        for j, frame in enumerate(decode(shot)):
            count += 1
            if (not index and j < HANDLE) or (last and j >= length + HANDLE):
                continue
            if index and j < 2 * HANDLE:
                fraction = .5 + (j - HANDLE + .5) / mix_frames
                frame = crossfade(previous[j], frame, fraction)
            if not last and j >= length:
                tail.append(frame)
            else:
                yield frame
        if count != length + 2 * HANDLE:
            raise RuntimeError(f"Unexpected frame count {count} in {shot['name']}")


def picture():
    # Slightly lift the timber in shade and retain the bright spray.
    grade = (
        "eq=contrast=1.037:brightness=0.007:saturation=1.105:gamma=1.048:gamma_weight=0.86,"
        "fade=t=out:s=1160:n=39,setsar=1"
    )
    work = OUTPUT / "picture.tmp.mp4"
    command = FFMPEG + [
        "-filter_threads", "2", "-f", "rawvideo", "-pixel_format", "yuv420p",
        "-video_size", f"{W}x{H}", "-framerate", str(FPS), "-i", "pipe:0",
        "-vf", grade, "-an", "-c:v", "libx264", "-threads", "5", "-preset", "fast",
        "-crf", "16", "-maxrate", "44M", "-bufsize", "75M", "-g", "120",
        "-color_primaries", "bt709", "-color_trc", "iec61966-2-1",
        "-colorspace", "bt709", "-pix_fmt", "yuv420p", str(work),
    ]
    with sp.Popen(command, stdin=sp.PIPE) as encoder:
        count = 0
        for frame in sequence():
            encoder.stdin.write(frame)
            count += 1
        encoder.stdin.close()
        if encoder.wait() or count != FRAME_COUNT:
            raise RuntimeError(f"Export stopped after {count} frames")
    work.replace(OUTPUT / "picture.mp4")
    print("Completed", count, "frames", flush=True)


def mux():
    work = OUTPUT / "film.tmp.mp4"
    score = OUTPUT / "score.wav"
    credit = (
        "Piano notes sampled from Salamander Grand Piano V3 by Alexander Holm "
        "via https://github.com/Tonejs/audio/tree/master/salamander "
        "(CC BY 3.0, https://creativecommons.org/licenses/by/3.0/). "
        "Trimmed, tuned and arranged with synthesized instruments and waterfall ambience."
    )
    sp.run(FFMPEG + [
        "-i", str(OUTPUT / "picture.mp4"), "-i", str(score),
        "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac",
        "-b:a", "256k", "-af", "volume=-1dB", "-ar", "48000", "-t", "20",
        "-movflags", "+faststart", "-metadata", "title=Staubbach Falls",
        "-metadata", "composer=Edvard Grieg",
        "-metadata", "description=Morning Mood arranged for piano and strings, Lauterbrunnen Valley.",
        "-metadata", "comment=" + credit,
        str(work),
    ], check=True)
    probe = sp.check_output([
        "ffprobe", "-v", "error", "-show_streams", "-of", "json", str(work)
    ])
    video, audio = json.loads(probe)["streams"]
    if (int(video["nb_frames"]) != FRAME_COUNT or video["avg_frame_rate"] != "60/1"
            or any(abs(float(s["duration"]) - 20) > .001 for s in (video, audio))):
        raise RuntimeError("Picture or score has unexpected length")
    work.replace(MOVIE)
    print(MOVIE)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--picture", action="store_true", help="Only assemble the picture")
    group.add_argument("--mux", action="store_true", help="Use existing picture and score")
    args = parser.parse_args()
    if not args.mux:
        picture()
    if not args.picture:
        mux()
