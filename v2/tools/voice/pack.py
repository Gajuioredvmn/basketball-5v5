# 把錄好的台詞打包成遊戲用的語音包：python pack.py A,C,D [只做預覽用的 key...]
# 處理：修掉頭尾空白 → 轉播室音色（切低頻、提亮、壓縮）→ 音量依情緒統一 → MP3（24 kHz 單聲道 32 kbps）
# 檔案格式：4 bytes 索引長度＋JSON {key:[位移,長度,毫秒]}＋全部 MP3 接在一起
import sys, os, json, struct, subprocess, numpy as np, soundfile as sf; from scipy.signal import lfilter; from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from script import lines as base_lines, NAMED, TEAM, G, K
from talk import talk_lines, talk_table, WHO, TALK, D_CTX
SRC = '/home/claude/ext/tts/n'; OUT = '/home/claude/work/game/assets/'; SR = 24000
SIDE = set(K) | {'wow', 'tie', 'close', 'back', 'fill', 'swing', 'lead', 'run', 'ten', 'hot'}   # 接話、比數變化
LV = {'c': -18.8, 't': -18.8, 'm': -17.6, 'x': -16.0}   # 聊天的口氣：大喊和平常講話不要差太多
CTX = {k: c for k, c, _ in TALK}
CLUB_TALK = {'preh': 2, 'prej': 3, 'pren': 4, 'prey': 5}   # 只有某一隊在場才會講的對話：開頭 → 第幾隊
NUMK = {'hi', 'lo', 'pt', 'rb', 'as', 'to', 'tt', 'tm', 'rn', 'sa', 'fa', 'sb', 'pc'}   # 冒號後面是數字、不是第幾個人
def club(k):   # 這一句屬於第幾隊：0、1（台北、高雄）和共用的跟主要語音包放一起；2 以後每隊自己一包，那一隊上場才下載
    import re; b = k.split('.')[0]
    if k[0] == 'T' and k[1] not in 'byk':
        m = re.match(r'Tpl(\d+)$', b); return int(m[1]) // 10 if m else next((c for p, c in CLUB_TALK.items() if b[1:].startswith(p)), 0)
    m = re.search(r'_t(\d+)$', k); c = int(m[1]) if m else 0
    m = re.match(r'(\w+):(\d+)$', k); return int(m[2]) // 10 if m and m[1] not in NUMK else c
def lines(v): return list({x[0]: x for x in base_lines() + [x for p in talk_lines(v) for x in p]}.values())   # 只包有錄到的
def part(k):
    if k[0] == 'T': return 'd' if k[1] in 'byk' else 'd' if CTX[k[1:].split('.')[0]] in D_CTX else 'e'
    if k.split(':')[0] in WHO or k.startswith('up') and k[2].isdigit(): return 'w'
    b = k.split(':')[0].split('.')[0].rsplit('_t', 1)[0]; return 't' if k.startswith('tut') else 's' if b in SIDE else 'n' if ':' in k else 'g'
def trim(x, th=-40):
    w = 240; n = len(x) // w; e = 20 * np.log10(np.sqrt((x[:n * w].reshape(n, w) ** 2).mean(1)) + 1e-7); on = np.where(e > e.max() + th)[0]; a, b = max(0, on[0] * w - 360), min(len(x), (on[-1] + 1) * w + 1400); y = x[a:b].copy(); f = 120; y[:f] *= np.linspace(0, 1, f); f = min(900, len(y)); y[-f:] *= np.linspace(1, 0, f) ** 1.5; return y
def loud(x):   # 近似 LUFS：K 加權＋去掉安靜的部分
    y = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], x); y = lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], y); w = int(.1 * SR); n = max(1, len(y) // w); p = np.array([np.mean(y[i * w:(i + 1) * w] ** 2) for i in range(n)]) + 1e-12; g = p > p.max() * 10 ** -1.5; return -.691 + 10 * np.log10(p[g].mean())
FX = 'highpass=f=95,equalizer=f=240:t=q:w=1:g=-2,equalizer=f=3100:t=q:w=1.1:g=2.5,acompressor=threshold=0.1:ratio=3:attack=5:release=90:makeup=1.6'
def ff(x, args, out='f32le'): return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', *args, '-f', out, '-'], input=x.astype('<f4').tobytes(), capture_output=True, check=True).stdout
def one(v, k, s):
    x, sr = sf.read(f'{SRC}{v}/{k.replace(":", "-")}.wav'); assert sr == SR; x = trim(x.astype('f8')); y = np.frombuffer(ff(x / max(1e-6, np.abs(x).max()) * .6, ['-af', FX]), '<f4').astype('f8'); y = y * 10 ** ((LV[s] - loud(y)) / 20); m = .89; y = np.where(np.abs(y) > .7, np.sign(y) * (.7 + (m - .7) * np.tanh((np.abs(y) - .7) / (m - .7))), y); return y, ff(y, ['-c:a', 'libmp3lame', '-b:a', '32k', '-id3v2_version', '0', '-write_id3v1', '0'], 'mp3')
def pack(v, PARTS='sgntdew'):
    L = [(k, s) for k, s, _ in lines(v) if not k.startswith('z') and club(k) < 2 and os.path.exists(f'{SRC}{v}/{k.replace(":", "-")}.wav')]
    with ThreadPoolExecutor(2) as ex: R = list(ex.map(lambda a: one(v, *a), L))
    tot = 0
    for p in PARTS:
        ix, B, o = {}, [], 0
        for (k, s), (y, b) in zip(L, R):
            if part(k) == p: ix[k] = [o, len(b), round(len(y) / SR * 1000)]; B.append(b); o += len(b)
        if not ix: continue
        j = json.dumps(ix, separators=(',', ':')).encode(); open(f'{OUT}vo{v}_{p}.bin', 'wb').write(struct.pack('<I', len(j)) + j + b''.join(B)); tot += o; print(v, p, len(ix), '句', round((o + len(j)) / 1024), 'KB', round(sum(x[2] for x in ix.values()) / 1000), '秒')
    print(v, '共', len(L), '句', round(tot / 1048576, 2), 'MB')
def pack_live(v):   # 實況短句：l＝先載（名字、動作、進球、來賓短評），u＝晚一點載（數字、名字的另一種講法）
    from live import live_lines; L = [(k, s) for k, s, _ in live_lines(v) if club(k) < 2 and os.path.exists(f'{SRC}{v}/{k.replace(":", "-")}.wav')]
    with ThreadPoolExecutor(2) as ex: R = list(ex.map(lambda a: one(v, *a), L))
    for p in 'lu':
        ix, B, o = {}, [], 0
        for (k, s), (y, b) in zip(L, R):
            if ('u' if k.split(':')[0] in NUMK else 'l') == p: ix[k] = [o, len(b), round(len(y) / SR * 1000)]; B.append(b); o += len(b)
        if not ix: continue
        j = json.dumps(ix, separators=(',', ':')).encode(); open(f'{OUT}vo{v}_{p}.bin', 'wb').write(struct.pack('<I', len(j)) + j + b''.join(B)); print(v, p, len(ix), '句', round((o + len(j)) / 1024), 'KB', round(sum(x[2] for x in ix.values()) / 1000), '秒')
def pack_clubs(v):   # 台北、高雄以外的球隊：喊名字、隊名、介紹球員的對話，一隊一包（X_c2＝新竹…）
    from live import live_lines; A = {k: s for k, s, _ in [*lines(v), *live_lines(v)] if club(k) >= 2 and os.path.exists(f'{SRC}{v}/{k.replace(":", "-")}.wav')}; L = list(A.items())
    with ThreadPoolExecutor(2) as ex: R = list(ex.map(lambda a: one(v, *a), L))
    for c in sorted({club(k) for k in A}):
        ix, B, o = {}, [], 0
        for (k, s), (y, b) in zip(L, R):
            if club(k) == c: ix[k] = [o, len(b), round(len(y) / SR * 1000)]; B.append(b); o += len(b)
        j = json.dumps(ix, separators=(',', ':')).encode(); open(f'{OUT}vo{v}_c{c}.bin', 'wb').write(struct.pack('<I', len(j)) + j + b''.join(B)); print(v, f'c{c}', len(ix), '句', round((o + len(j)) / 1024), 'KB', round(sum(x[2] for x in ix.values()) / 1000), '秒')
def ready():   # 寫進字幕表給遊戲用：三人對話、台詞、有哪些語音包
    from script import table; T = table(); T['talk'] = talk_table(); from live import live_table; T['live'] = live_table(); T['f'] = sorted(f[2:-4] for f in os.listdir(OUT) if f.startswith('vo') and f.endswith('.bin')); T.pop('v', None); T.pop('sv', None)
    json.dump(T, open('/home/claude/work/game/src/voice.json', 'w'), ensure_ascii=False, separators=(',', ':')); print('語音包', T['f'], '對話', len(T['talk']['D']), '段')
if __name__ == '__main__':
    os.environ['VOX'] = 'A'
    for v in sys.argv[1].split(','):
        if v[0] == '+': pack_live(v[1])
        elif v[0] == '=': pack_clubs(v[1])
        elif v != '-': pack(v[0], v[1:] or 'sgntdew')
    ready()
