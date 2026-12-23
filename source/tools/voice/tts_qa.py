# 檢查每一句：辨識出來的字跟台詞的拼音是否一致、長度、音高、音量；輸出 qa.json
import sys, os, json, glob, numpy as np, soundfile as sf, librosa; sys.path.insert(0, '/home/claude/work/voice')
from script import lines; from opencc import OpenCC; from pypinyin import lazy_pinyin; from chk import asr; import re, difflib
cc = OpenCC('t2s'); D = sys.argv[1]; out = {}
def norm(t): t = re.sub(r'[^\u4e00-\u9fff0-9a-zA-Z]', '', cc.convert(t)); t = t.replace('360', '三百六十').replace('60', '六十').replace('24', '二十四'); return [re.sub('g$', '', p).replace('zh', 'z').replace('ch', 'c').replace('sh', 's') for p in lazy_pinyin(t)]
def trim(x, sr, th=-42):
    w = int(.01 * sr); n = len(x) // w; e = 20 * np.log10(np.sqrt((x[:n * w].reshape(n, w) ** 2).mean(1)) + 1e-6); on = np.where(e > max(e.max() + th + 6, -48))[0]; return (max(0, on[0] - 3) * w, min(len(x), (on[-1] + 8) * w)) if len(on) else (0, len(x))
bad = []; old = json.load(open(f'{D}/qa.json')) if os.path.exists(f'{D}/qa.json') else {}
for k, s, t in lines():
    p = f'{D}/{k.replace(":", "-")}.wav'
    if not os.path.exists(p): continue
    mt = os.path.getmtime(p)
    if k in old and old[k].get('mt') == mt: r = old[k]
    else:
        x, sr = sf.read(p); a, b = trim(x, sr); y = x[a:b]; h = asr(np.concatenate([np.zeros(2400), y, np.zeros(4800)]), sr)[0]; f = librosa.pyin(y.astype('f4'), fmin=70, fmax=700, sr=sr, frame_length=1024, hop_length=480)[0]; A, B = norm(t), norm(h); r = dict(mt=mt, d=round((b - a) / sr, 2), hear=h, sim=round(difflib.SequenceMatcher(None, A, B).ratio(), 2), f0=int(np.nanmedian(f)) if np.isfinite(f).any() else 0, top=int(np.nanpercentile(f, 90)) if np.isfinite(f).any() else 0, rms=round(float(20 * np.log10(np.sqrt((y ** 2).mean()) + 1e-6)), 1), cps=round(len(A) / ((b - a) / sr), 1))
    out[k] = r
    if r['sim'] < .75 or r['cps'] < 1.6 or r['cps'] > 9: bad.append(k); print('BAD', k, s, t, '｜', r['hear'], r['sim'], r['d'], r['cps'])
json.dump(out, open(f'{D}/qa.json', 'w'), ensure_ascii=False); json.dump(bad, open(f'{D}/bad.json', 'w'))
S = {k: s for k, s, _ in lines()}
for s in 'cmx':
    v = [r for k, r in out.items() if S[k] == s]
    if v: print(s, len(v), '句 平均長', round(np.mean([r['d'] for r in v]), 2), '音高', int(np.median([r['f0'] for r in v])), '最高', int(np.median([r['top'] for r in v])), '語速', round(np.median([r['cps'] for r in v]), 1), '總長', round(sum(r['d'] for r in v)))
print('bad', len(bad), '/', len(out))
