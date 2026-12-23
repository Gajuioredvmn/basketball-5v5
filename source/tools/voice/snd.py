# 現場音效包：真人觀眾、木地板拍球聲、球鞋摩擦聲、終場喇叭（FSD50K 裡 CC0／CC BY 的錄音）→ assets/snd.bin
# 檔案格式同語音包。做完會列出每段長度；觀眾齊喊「防守」「加油」用主播錄的素材疊幾十層做成
import os, sys, json, struct, subprocess, glob, numpy as np, soundfile as sf; from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
R = '/home/claude/ext/snd/raw/'; OUT = '/home/claude/work/game/assets/snd.bin'; SR = 44100; rng = np.random.default_rng(7)
def rd(n, a=0, b=None, sr0=None):
    x, sr = sf.read(n if n.endswith('.wav') else f'{R}{n}.wav'); x = x if x.ndim == 1 else x.mean(1); x = x[int(a * sr):int(b * sr) if b else None]
    return x if sr == SR else resample_poly(x, SR // np.gcd(SR, sr), sr // np.gcd(SR, sr))
def bp(x, lo=None, hi=None, o=2):
    if lo: x = sosfilt(butter(o, lo, 'hp', fs=SR, output='sos'), x)
    if hi: x = sosfilt(butter(o, hi, 'lp', fs=SR, output='sos'), x)
    return x
def fade(x, i=.01, o=.2): x = x.copy(); n = int(i * SR); x[:n] *= np.linspace(0, 1, n) ** 1.5 if n else 1; m = min(len(x), int(o * SR)); x[-m:] *= np.linspace(1, 0, m) ** 1.6; return x
def norm(x, pk=.8): return x / max(1e-9, np.abs(x).max()) * pk
def lev(x, db): r = np.sqrt(np.mean(x[np.abs(x) > np.abs(x).max() * .05] ** 2)); y = x * 10 ** (db / 20) / r; return np.tanh(y * 1.05) / 1.05
def pitch(x, r): n = int(len(x) / r); return np.interp(np.arange(n) * r, np.arange(len(x)), x)
def room(x, t=1.1, mix=.35):   # 體育館殘響
    n = int(t * SR); ir = rng.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n); ir = bp(ir, 250, 5200); ir /= np.sqrt((ir ** 2).sum()); y = fftconvolve(np.concatenate([x, np.zeros(n)]), ir)[:len(x) + n]; z = np.concatenate([x, np.zeros(n)]); return z * (1 - mix) + y * mix * np.sqrt((x ** 2).mean() / max(1e-12, (y ** 2).mean())) * 1.4
def thick(xs, n=24, sp=.09, dl=.11, wet=.45):   # 把幾個人的聲音疊成一大群人：每層音高、時間、大小都不同
    L = max(len(x) for x in xs) + int((dl + .4) * SR); o = np.zeros(L)
    for i in range(n): x = pitch(xs[i % len(xs)], np.exp(rng.uniform(-sp, sp))); x = bp(x, 180, rng.uniform(2600, 7000)); d = int(abs(rng.normal(0, dl / 2)) * SR); m = min(len(x), L - d); o[d:d + m] += x[:m] * rng.uniform(.35, 1)
    return room(norm(o), 1.2, wet)
def loop(xs, T=12.0, cf=1.2):   # 幾段環境聲交疊成 T 秒、頭尾相接的循環
    n = int(T * SR); o = np.zeros(n); w = np.zeros(n)
    for x in xs:
        t0 = 0
        while t0 < n:
            m = len(x); c = int(cf * SR); e = np.ones(m); e[:c] = np.sin(np.linspace(0, np.pi / 2, c)) ** 2; e[-c:] = np.cos(np.linspace(0, np.pi / 2, c)) ** 2; k = (np.arange(m) + t0 + rng.integers(0, 2000)) % n; s = x[::1]; np.add.at(o, k, s * e); np.add.at(w, k, e); t0 += m - c
    return o / np.sqrt(np.maximum(w, .25))
def mp3(x, br='64k', sr=SR): return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', br, '-ar', str(sr), '-id3v2_version', '0', '-write_id3v1', '0', '-f', 'mp3', '-'], input=x.astype('<f4').tobytes(), capture_output=True, check=True).stdout
S = {}
def put(k, x, br='64k', sr=SR): S[k] = (x, br, sr)
# 滿場嗡嗡聲（循環）：前後各多接 0.3 秒，遊戲裡取中間 T 秒循環，接點聽不出來
A = [bp(norm(rd('360702')), 110, 9000), bp(norm(rd('354058', .7, 10.4)), 160, 7000) * .5]; T = 12.0; y = loop(A, T); c = int(.3 * SR); put('amb', lev(np.concatenate([y[-c:], y, y[:c]]), -21))
# 歡呼：小（普通進球）、中、大（三分、灌籃、勝利）
put('ch1', lev(fade(rd('412162', 3.0, 9.0), .25, 2.2), -17)); put('ch2', lev(fade(rd('221568', .85, 7.4), .12, 2.6), -17)); put('ch3', lev(fade(bp(rd('397434', 1.0, 8.2), 90), .15, 3), -14)); put('ch4', lev(fade(bp(rd('237684', 5.1, 13.4), 90), .15, 3), -14)); put('ch5', lev(fade(np.concatenate([rd('113698')]), .1, 2.4), -15))
# 驚呼、嘆氣
put('oo1', lev(fade(rd('237683', .05, 3.2), .05, .9), -16)); put('oo2', lev(fade(thick([rd('324890', .8, 4.3), rd('324890', 6.25, 9.4)], 10, .07, .07, .4), .02, .8), -16)); put('oo3', lev(fade(rd('237684', 1.4, 5.0), .1, 1.0), -16)); put('aw1', lev(fade(thick([rd('124996')], 12, .1, .09, .45), .02, .7), -17))
# 終場喇叭（冰球館實錄，含觀眾）
put('bz', lev(fade(rd('361537', .6, 5.9), .01, 1.6), -14))
# 球：木地板拍球、接球拍手聲
put('b1', norm(bp(rd('13959'), 45), .9), '64k'); put('b2', norm(bp(rd('13957'), 45), .8), '64k')
for i, a in enumerate((3.235, 8.905, 10.805, 12.975, 14.935)): put(f't{i + 1}', norm(fade(bp(rd('88499', a, a + .26), 70), .002, .12), .7), '56k')
# 球鞋摩擦木地板
for i, (n, a, d) in enumerate((('71224', 3.58, .19), ('71224', 4.60, .15), ('71224', 5.67, .17), ('218537', 5.29, .16), ('218537', 6.12, .16), ('218537', 19.03, .2), ('218537', 4.53, .16))): put(f'q{i + 1}', norm(fade(bp(rd(n, a, a + d), 1100, 9000), .004, .05), .6), '56k')
# 全場齊喊
def raw(p): L = []; [L.append(rd(f, 0)) for v in 'ACD' for f in sorted(glob.glob(f'/home/claude/ext/tts/out{v}/{p}.wav'))]; return [norm(trim(x)) for x in L]
def trim(x): w = 441; n = len(x) // w; e = np.sqrt((x[:n * w].reshape(n, w) ** 2).mean(1)); on = np.where(e > e.max() * .04)[0]; return x[max(0, on[0] - 1) * w:(on[-1] + 2) * w]
for k, p, n in (('def', 'zdef.[01]', 40), ('go', 'zgo.0', 40), ('tpe', 'zgo.1', 40), ('woo', 'zwoo.0', 30)):
    X = raw(p)
    if X: put(k, lev(fade(thick(X, n, .11, .07, .42), .005, .5), -16))
ix, B, o = {}, [], 0
for k, (x, br, sr) in S.items(): b = mp3(x, br, sr); ix[k] = [o, len(b), round(len(x) / SR * 1000)]; B.append(b); o += len(b)
j = json.dumps(ix, separators=(',', ':')).encode(); open(OUT, 'wb').write(struct.pack('<I', len(j)) + j + b''.join(B)); print({k: (v[2], round(v[1] / 1024)) for k, v in ix.items()}); print('snd.bin', round((o + len(j)) / 1024), 'KB')
if len(sys.argv) > 1:
    os.makedirs(sys.argv[1], exist_ok=True)
    for k, (x, *_) in S.items(): sf.write(f'{sys.argv[1]}/{k}.wav', x, SR)
