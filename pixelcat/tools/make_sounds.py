"""Synthesises the sound effects (no third-party audio, nothing to license).
python3 tools/make_sounds.py  ->  assets/sounds/*.wav"""
import os, wave
import numpy as np
from scipy import signal

SR = 22050
D = os.path.join(os.path.dirname(__file__), '..', 'assets', 'sounds'); os.makedirs(D, exist_ok=True)
rng = np.random.default_rng(7)

def save(name, x, gain=0.8):
    x = x / (np.max(np.abs(x)) + 1e-9) * gain
    with wave.open(os.path.join(D, name + '.wav'), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype('<i2').tobytes())

def env(n, a=0.02, r=0.1):
    e = np.ones(n); na, nr = int(a * SR), int(r * SR)
    e[:na] = np.linspace(0, 1, na); e[-nr:] = np.linspace(1, 0, nr); return e

def formant(x, f, bw):
    b, a = signal.iirpeak(f / (SR / 2), f / bw); return signal.lfilter(b, a, x)

def meow(dur, f0a, f0b, peak):
    n = int(dur * SR); t = np.linspace(0, 1, n)
    f0 = f0a + (peak - f0a) * np.sin(np.pi * np.clip(t * 1.1, 0, 1) ** 0.8) + (f0b - f0a) * t
    ph = np.cumsum(f0) / SR * 2 * np.pi
    src = signal.sawtooth(ph) + 0.15 * rng.standard_normal(n)
    vowel = 700 + 900 * np.sin(np.pi * t) ** 1.5      # "m-e-ow" formant sweep
    out = np.zeros(n); k = 600
    for i in range(0, n - k, k):
        seg = src[i:i + k]
        out[i:i + k] += formant(formant(seg, vowel[i], 160), 2400, 400) * np.hanning(k) * 1.0
    out = signal.lfilter(*signal.butter(2, 4500 / (SR / 2)), out)
    return out * env(n, 0.04, 0.12)

save('meow1', meow(0.55, 520, 380, 760))
save('meow2', meow(0.38, 600, 520, 820))
save('meow3', meow(0.8, 450, 300, 700))

# purr: ~26 Hz amplitude-modulated low noise/saw
n = int(1.6 * SR); t = np.arange(n) / SR
carrier = signal.lfilter(*signal.butter(2, [70 / (SR / 2), 380 / (SR / 2)], 'band'), rng.standard_normal(n))
mod = (0.55 + 0.45 * np.sign(np.sin(2 * np.pi * 26 * t)) * 0.5 + 0.45 * np.sin(2 * np.pi * 26 * t) * 0.5)
p = carrier * np.clip(mod, 0, 1)
p *= np.minimum(1, np.minimum(t / 0.1, (t[-1] - t) / 0.1))
save('purr', p, 0.7)

# footstep (soft pad)
n = int(0.07 * SR); s = rng.standard_normal(n) * np.exp(-np.linspace(0, 1, n) * 9)
save('step', signal.lfilter(*signal.butter(2, 900 / (SR / 2)), s), 0.45)
# bell (collar)
n = int(0.5 * SR); t = np.arange(n) / SR
bell = sum(np.sin(2 * np.pi * f * t) * a for f, a in [(2637, 1), (3951, .6), (5274, .35)]) * np.exp(-t * 11)
save('bell', bell, 0.35)
# munch
n = int(0.12 * SR); m = rng.standard_normal(n) * np.exp(-np.linspace(0, 1, n) * 14)
save('munch', signal.lfilter(*signal.butter(2, [300 / (SR / 2), 2500 / (SR / 2)], 'band'), m), 0.6)
# pop (toy / ball bounce)
n = int(0.12 * SR); t = np.arange(n) / SR
save('pop', np.sin(2 * np.pi * (500 - 2500 * t) * t) * np.exp(-t * 28), 0.6)
# happy chirp
n = int(0.22 * SR); t = np.arange(n) / SR
save('chirp', np.sin(2 * np.pi * (900 + 1800 * t) * t) * np.exp(-t * 9), 0.5)
print(sorted(os.listdir(D)))
