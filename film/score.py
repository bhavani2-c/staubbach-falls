"""Morning Mood for the Staubbach short. Render a 20-second stereo mix locally.

Piano samples by Alexander Holm, Salamander Grand Piano V3, CC BY 3.0.
The first run downloads the required MP3s from the Tone.js sample library.
"""
from functools import lru_cache
import hashlib
import json
from pathlib import Path
import subprocess
import urllib.request

import numpy as np
from scipy import signal
from scipy.io import wavfile


HERE = Path(__file__).resolve().parent
CACHE = HERE / "cache" / "piano"
OUTPUT = HERE / "output"
SAMPLE_ORIGIN = "https://tonejs.github.io/audio/salamander/"
CHECKSUMS = json.loads((HERE / "piano.json").read_text())
PITCH = {"Ds": 3, "Fs": 6, "A": 9, "C": 0}
SOURCES = {
    12 * (int(key[-1]) + 1) + PITCH[key[:-1]]: key for key in CHECKSUMS
}
RATE = 48000
LENGTH = 20 * RATE
TAU = 2 * np.pi
RNG = np.random.default_rng(41771)
PIANO = np.zeros((LENGTH, 2), dtype="f")
STRINGS = np.zeros_like(PIANO)
# Six shots, two 6/8 bars per shot, dotted quarter = 72.
EIGHTH = 60 / (72 * 3)
BAR = 6 * EIGHTH


def index(s):
    return int(round(s * RATE))


def clock(n):
    return np.arange(n, dtype="f") / RATE


def rms(x):
    return float(np.sqrt(np.mean(x * x)))


def noise(n):
    return RNG.standard_normal(n, dtype="f")


def smooth(t):
    x = np.clip(t, 0, 1)
    return x * x * (3 - 2*x)


def filtered(x, f, kind="lowpass"):
    sos = signal.butter(2, f, kind, fs=RATE, output="sos")
    return signal.sosfilt(sos, x, axis=0).astype("f")


def add(target, start, data):
    start = index(start)
    lo = max(0, -start)
    hi = min(len(data), LENGTH - start)
    if hi > lo:
        target[start + lo:start + hi] += data[lo:hi]


@lru_cache(None)
def sample(key):
    # Verify the source before decoding, including on a cache hit.
    path = CACHE / (key + ".mp3")
    if path.exists():
        data = path.read_bytes()
    else:
        with urllib.request.urlopen(SAMPLE_ORIGIN + path.name, timeout=30) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != CHECKSUMS[key]:
        raise ValueError("Unexpected piano sample: " + path.name)
    if not path.exists():
        path.write_bytes(data)
    decoded = subprocess.check_output([
        "ffmpeg", "-v", "error", "-threads", "1", "-i", str(path),
        "-ar", str(RATE), "-ac", "2", "-t", "4.5", "-f", "f32le", "-"
    ])
    x = np.frombuffer(decoded, "f").reshape(-1, 2)
    attack = np.argmax(abs(x).max(axis=1) > .05 * abs(x).max())
    x = x[max(0, attack - 120):].copy()
    x[:140] *= smooth(clock(140) * RATE / 140)[:, None]
    x /= .90 * rms(x[:19200]) + .10 * abs(x[:19200]).max() / 3.7
    # Narrow the wide microphone pair to keep the melody clear in mono.
    left, right = x.T
    mid = left * .42 + right * .58 if key[-1] >= "4" else left * .56 + right * .44
    side = .208 * (left - right)
    level = rms(mid[:19200])
    side *= min(1., .64 * level / rms(side[:19200]))
    return np.column_stack((mid + side, mid - side)) * (.79 / max(level, .41))**.8


@lru_cache(None)
def pitched(key):
    source = min(SOURCES, key=lambda k: abs(k - key))
    x = sample(SOURCES[source])
    if source == key:
        return x
    ratio = 2**((key - source) / 12)
    return signal.resample_poly(x, 1000, round(1000 * ratio), axis=0).astype("f")


def piano_note(start, key, strength, hold, release=.32):
    if key is None:
        return
    x = pitched(key)
    n = min(len(x), index(hold + release))
    env = 1 - smooth((clock(n) - hold) / release)
    x = x[:n] * env[:, None] * strength * RNG.uniform(.965, 1.035)
    # Keep the arpeggios a little darker than the treble line.
    x = filtered(x, 2200 + 4850 * strength)
    add(PIANO, start + RNG.normal(0, .004), x)


def bow(start, end, key, gain, pan):
    """A section of five players with individual drift, bowing and vibrato."""
    start -= RNG.uniform(.115, .19)
    t = clock(index(end + .56 - start))
    envelope = smooth(t / RNG.uniform(.39, .57))
    envelope *= 1 - smooth((t - (end - start - .10)) / .61)
    hz = 440 * 2**((key - 69) / 12)
    section = np.zeros((len(t), 2), dtype="f")
    for player in range(5):
        spread = pan * .47 + (player - 2) * .23
        swell = 1 + .105 * np.sin(t * RNG.uniform(4., 7.) + RNG.uniform(0, TAU))
        vibrato_rate = TAU * RNG.uniform(4.3, 5.6)
        initial = RNG.uniform(0, TAU)
        vibrato = np.sin(t * vibrato_rate + .31*np.sin(t*6) + initial)
        detune = (player - 2) * .0019 + RNG.normal(0, .0008)
        pitch = hz * (1 + detune + vibrato * .005 * smooth(t / .36)
                      + .0016 * np.sin(t * 4.1 + initial))
        phase = (np.cumsum(pitch, dtype="d") * (TAU/RATE) + initial).astype("f")
        waveform = np.zeros_like(t)
        for k in range(1, 13):
            color = 1 / (k**1.16 * (1 + (k * hz / 2350)**2))
            waveform += np.sin(phase*k + RNG.uniform(-.2, .2)) * color
        section[:, 0] += waveform * swell * np.sqrt(1 - spread)
        section[:, 1] += waveform * swell * np.sqrt(1 + spread)
    add(STRINGS, start, section * (envelope * gain / rms(section))[:, None])


def perform():
    # Free variation on Edvard Grieg's Morning Mood, transposed to D.
    # Each pair is (eighth-note offset, MIDI pitch). None releases the phrase.
    motif = [(0,81), (1,78), (2,76), (3,74), (4,76), (5,78)]
    turn = [(0,81), (1,78), (2,76), (3,74), (4,76), (4.5,78), (5,76), (5.5,78)]
    lift = [(0,81), (1,78), (2,81), (3,83), (4,78), (5,83)]
    answer = [(0,81), (1,78), (2,76), (3,74), (5.4,None)]
    melody = [
        motif, turn, lift, answer,
        [(0,78), (1,74), (2,73), (3,71), (4,73), (5,74)],
        [(0,79), (1,76), (2,74), (3,71), (4,74), (5,76)],
        [(0,81), (1,78), (2,81), (3,83), (4,81), (5,78)],
        [(0,76), (1.5,81), (2.5,83), (3,85), (4,81), (5,76)],
        [(0,86), (1,81), (2,78), (3,74), (4,78), (5,81)],
        [(0,83), (1,79), (2,76), (3,74), (4,76), (5,79)],
        [(0,81), (1,78), (2,76), (3,73), (4.05,76), (5.1,81)],
        [(0,74)],
    ]
    # Bass, inner parts and high strings. Nearby notes sustain across barlines.
    chords = [
        (38,57,62,66), (42,57,62,69), (47,54,62,71), (38,57,62,66),
        (35,54,62,66), (43,55,59,67), (42,57,62,69), (45,57,61,64),
        (38,57,62,66), (43,55,62,71), (45,57,61,76), (38,57,62,78),
    ]
    volume = [.84,.81,.9,.84,.72,.85,1.,.89,.92,.82,.91,.82]
    for bar, notes in enumerate(melody):
        base = bar * BAR + .049
        bass, low, mid, high = chords[bar]
        weight = volume[bar]
        if bar == 11:
            for i, (note, level) in enumerate([(38,.57),(45,.21),(50,.34),
                                                (57,.35),(62,.41),(66,.34),(74,.85)]):
                piano_note(base + .018*i, note, level, 1.95)
            piano_note(base + .26, 81, .28, 1.59)
            break
        for i, (beat, key) in enumerate(notes):
            if key is None:
                continue
            length = (notes[i+1][0] if i+1 < len(notes) else 6.) - beat
            accent = 1 if beat == 0 else .93 if beat == 3 else .81 if beat % 1 == 0 else .62
            delay = .014 + (.007 if beat in [1,4] else 0.)
            hold = EIGHTH * length * .94 + .055
            piano_note(base + beat*EIGHTH + delay, key, accent*weight, hold, .24)
            if bar in [2,6,8,10] and beat in [0,3]:
                piano_note(base + beat*EIGHTH, key-12, .23, hold+.36, .44)
        piano_note(base, bass, .55*weight, 1.55, .51)
        first = 50 if bar in [1, 6] else bass + 7
        for i, key in enumerate([first, low, mid, high if high < 72 else 64, low]):
            level = [.24,.27,.34,.23,.2][i] * weight
            piano_note(base + (i+1)*EIGHTH, key, level, max(.24, 1.59 - (i+1)*EIGHTH), .41)
    for voice, pitches in enumerate(zip(*chords)):
        i = 0
        while i < len(pitches):
            j = i+1
            while j < len(pitches) and pitches[j] == pitches[i]:
                j += 1
            bow(i*BAR+.03, min(19.46, j*BAR+.03), pitches[i],
                [.215, .138, .162, .147][voice], [.5, -.27, .17, -.6][voice])
            i = j
    rise = np.interp(clock(LENGTH),
                     [0,.7,3.32,5.2,6.56,8.4,10.3,12.76,13.8,15.7,16.9,18.42,19.7],
                     [0,.2,.65,.71,.49,.67,1.,1.18,.67,.8,1.,1.07,.05])
    STRINGS[:] *= rise[:, None]


def hall(x):
    """Direct sound, early reflections, then a gradually darkening stereo tail."""
    out = np.zeros_like(x)
    t = clock(index(3.55))
    center = x.mean(axis=1)
    for c in (0, 1):
        tail = noise(len(t)) * smooth((t-.022)/.092)
        reflections = filtered(tail, [140, 6200], "bandpass") * np.exp(-t/.39)
        reflections += filtered(tail, [160, 1650], "bandpass") * np.exp(-t/.61)
        reflections /= np.sqrt(np.sum(reflections**2))
        for at, strength in zip([.021,.037,.059,.079,.124], [.35,.28,-.23,.20,-.15]):
            reflections[index(at + RNG.uniform(-.004, .004))] += strength
        out[:, c] = signal.oaconvolve(.72*center + .28*x[:,1-c], reflections)[:LENGTH]
    return out


def ambience():
    # The low rumble arrives before the brighter, wider spray at the basin.
    t = clock(LENGTH)
    water = np.zeros_like(PIANO)
    gain = np.interp(t, [0,3,7,9.85,12.6,13.6,15,16.35,17.9,20],
                     [.009,.012,.018,.03,.052,.105,.118,.102,.068,.04])
    near = smooth((t-10.5)/3) * (1-smooth((t-16.1)/3))
    shared = filtered(noise(LENGTH), [90, 750], "bandpass")
    for c in range(2):
        rumble = filtered(noise(LENGTH), [82, 625], "bandpass") + .6*shared
        rush = filtered(noise(LENGTH), [495, 1940], "bandpass")
        spray = filtered(noise(LENGTH), [1400, 6950], "bandpass")
        breeze = 1 + .11*np.sin(2.1*t+c*.35) + .054*np.cos(4.4*t-c)
        water[:,c] = gain * breeze * (
            .81*rumble/rms(rumble) + .46*rush/rms(rush) + (.08 + .27*near)*spray/rms(spray)
        )
    return water


def mix():
    dry = PIANO + STRINGS
    wet = hall(.82*PIANO + 1.14*STRINGS)
    wet *= .315 * rms(dry) / rms(wet)
    sound = filtered(dry + wet + ambience(), 36, "highpass")
    t = clock(LENGTH)
    sound *= (smooth(t/.048) * (1-smooth((t-18.87)/1.11)))[:,None]
    sound = np.tanh(sound / 5.4)
    sound *= .79 / np.max(abs(sound))
    wavfile.write(OUTPUT / "score.wav", RATE, sound.astype("f"))


if __name__ == "__main__":
    CACHE.mkdir(parents=True, exist_ok=True)
    OUTPUT.mkdir(exist_ok=True)
    perform()
    mix()
    print(OUTPUT / "score.wav")
