# 把錄好的台詞打包成遊戲用的語音包：python pack.py A,C,D [只做預覽用的 key...]
# 處理：修掉頭尾空白 → 轉播室音色（切低頻、提亮、壓縮）→ 音量依情緒統一 → MP3（24 kHz 單聲道 32 kbps）
# 檔案格式：4 bytes 索引長度＋JSON {key:[位移,長度,毫秒]}＋全部 MP3 接在一起
import sys, os, json, struct, subprocess, numpy as np, soundfile as sf; from scipy.signal import lfilter; from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from script import lines, NAMED, TEAM, G, K
SRC = '/home/claude/ext/tts/out'; OUT = '/home/claude/work/game/assets/'; SR = 24000
SIDE = set(K) | {'wow', 'tie', 'close', 'back', 'fill', 'swing', 'lead', 'run', 'ten', 'hot'}   # 接話、比數變化
LV = {'c': -20.0, 'm': -18.0, 'x': -15.5}
def part(k):
    b = k.split(':')[0].split('.')[0].rsplit('_t', 1)[0]; return 't' if k.startswith('tut') else 's' if b in SIDE else 'n' if ':' in k else 'g'
def trim(x, th=-40):
    w = 240; n = len(x) // w; e = 20 * np.log10(np.sqrt((x[:n * w].reshape(n, w) ** 2).mean(1)) + 1e-7); on = np.where(e > e.max() + th)[0]; a, b = max(0, on[0] * w - 360), min(len(x), (on[-1] + 1) * w + 1400); y = x[a:b].copy(); f = 120; y[:f] *= np.linspace(0, 1, f); f = min(900, len(y)); y[-f:] *= np.linspace(1, 0, f) ** 1.5; return y
def loud(x):   # 近似 LUFS：K 加權＋去掉安靜的部分
    y = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], x); y = lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], y); w = int(.1 * SR); n = max(1, len(y) // w); p = np.array([np.mean(y[i * w:(i + 1) * w] ** 2) for i in range(n)]) + 1e-12; g = p > p.max() * 10 ** -1.5; return -.691 + 10 * np.log10(p[g].mean())
FX = 'highpass=f=95,equalizer=f=240:t=q:w=1:g=-2,equalizer=f=3100:t=q:w=1.1:g=2.5,acompressor=threshold=0.1:ratio=3:attack=5:release=90:makeup=1.6'
def ff(x, args, out='f32le'): return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', *args, '-f', out, '-'], input=x.astype('<f4').tobytes(), capture_output=True, check=True).stdout
def one(v, k, s):
    x, sr = sf.read(f'{SRC}{v}/{k.replace(":", "-")}.wav'); assert sr == SR; x = trim(x.astype('f8')); y = np.frombuffer(ff(x / max(1e-6, np.abs(x).max()) * .6, ['-af', FX]), '<f4').astype('f8'); y = y * 10 ** ((LV[s] - loud(y)) / 20); m = .89; y = np.where(np.abs(y) > .7, np.sign(y) * (.7 + (m - .7) * np.tanh((np.abs(y) - .7) / (m - .7))), y); return y, ff(y, ['-c:a', 'libmp3lame', '-b:a', '32k', '-id3v2_version', '0', '-write_id3v1', '0'], 'mp3')
def pack(v):
    L = [(k, s) for k, s, _ in lines() if not k.startswith('z') and os.path.exists(f'{SRC}{v}/{k.replace(":", "-")}.wav')]
    with ThreadPoolExecutor(2) as ex: R = list(ex.map(lambda a: one(v, *a), L))
    tot = 0
    for p in 'sgnt':
        ix, B, o = {}, [], 0
        for (k, s), (y, b) in zip(L, R):
            if part(k) == p: ix[k] = [o, len(b), round(len(y) / SR * 1000)]; B.append(b); o += len(b)
        if not ix: continue
        j = json.dumps(ix, separators=(',', ':')).encode(); open(f'{OUT}vo{v}_{p}.bin', 'wb').write(struct.pack('<I', len(j)) + j + b''.join(B)); tot += o; print(v, p, len(ix), '句', round((o + len(j)) / 1024), 'KB', round(sum(x[2] for x in ix.values()) / 1000), '秒')
    print(v, '共', len(L), '句', round(tot / 1048576, 2), 'MB')
def ready():   # 哪些人錄好了：v＝可以當主播、sv＝可以在旁邊接話；寫進字幕表給遊戲用
    from script import table; all_ = [(k, part(k)) for k, _, _ in lines() if k[0] != 'z' and not k.startswith('tut')]; has = lambda v, p: np.mean([os.path.exists(f'{SRC}{v}/{k.replace(":", "-")}.wav') for k, q in all_ if q in p])
    T = table(); T['v'] = [v for v in 'ACD' if has(v, 'sgn') > .97]; T['sv'] = [v for v in 'ACD' if has(v, 's') > .97]; json.dump(T, open('/home/claude/work/game/src/voice.json', 'w'), ensure_ascii=False, separators=(',', ':')); print('主播', T['v'], '接話', T['sv'])
if __name__ == '__main__':
    os.environ['VOX'] = 'A'
    for v in sys.argv[1].split(','):
        if v != '-': pack(v)
    ready()
