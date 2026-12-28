# 檢查實況短句：辨識拼音、長度、語速、中間有沒有怪停頓 → bad_live.json（給 gen3.py 重錄）   python qa_live.py [--del] 會把壞的刪掉
import sys, os, json, re, difflib, numpy as np, soundfile as sf; sys.path.insert(0, '/home/claude/work/voice')
from live import live_lines; from talk import talk_lines; from opencc import OpenCC; from pypinyin import lazy_pinyin; from chk import asr
cc = OpenCC('t2s'); C = 'live_qa.json'; old = json.load(open(C)) if os.path.exists(C) else {}; bad = []; n = tot = 0
NUM = '零一二三四五六七八九'
def cn(m):
    k = int(m.group()); 
    if k < 10: return NUM[k]
    if k < 20: return '十' + (NUM[k - 10] if k > 10 else '')
    if k < 100: return NUM[k // 10] + '十' + (NUM[k % 10] if k % 10 else '')
    if k < 1000: r = k % 100; return NUM[k // 100] + '百' + ('' if not r else '零' + NUM[r] if r < 10 else '一' + ('十' + (NUM[r - 10] if r > 10 else '')) if r < 20 else NUM[r // 10] + '十' + (NUM[r % 10] if r % 10 else ''))
    return m.group()
def norm(t):
    t = re.sub(r'\d+', cn, t); t = re.sub(r'[^\u4e00-\u9fff]', '', cc.convert(t)); t = re.sub(r'[啊啦耶喔哦哈嗯唉哎欸诶呀嘛呢吧哇]', '', t) or t
    return [re.sub('g$', '', p).replace('zh', 'z').replace('ch', 'c').replace('sh', 's').replace('l', 'n').replace('hu', 'fu') for p in lazy_pinyin(t)]
def trim(x, sr):
    w = int(.01 * sr); m = len(x) // w; e = 20 * np.log10(np.sqrt((x[:m * w].reshape(m, w) ** 2).mean(1)) + 1e-6); on = np.where(e > max(e.max() - 36, -48))[0]; return (max(0, on[0] - 3) * w, min(len(x), (on[-1] + 8) * w)) if len(on) else (0, len(x))
for v in 'ACD':
    for k, m, t in live_lines(v) + [x for P_ in talk_lines(v) for x in P_ if x[0].startswith('Tx')]:
        f = f'out{v}/{k.replace(":", "-")}.wav'; key = f'{v}|{k}'
        if not os.path.exists(f): continue
        mt = os.path.getmtime(f); r = old.get(key)
        if not r or r['mt'] != mt or r['t'] != t:
            x, sr = sf.read(f); a, b = trim(x, sr); y = x[a:b]; h = asr(np.concatenate([np.zeros(4800), y, np.zeros(6000)]), sr)[0]; A, B = norm(t), norm(h); w = int(.02 * sr); q = 20 * np.log10(np.sqrt((y[:len(y) // w * w].reshape(-1, w) ** 2).mean(1)) + 1e-6) if len(y) > w else np.zeros(1); s = gap = 0
            for z in q < q.max() - 38: s = s + 1 if z else 0; gap = max(gap, s)
            L = len(re.sub(r'\W', '', t)); r = dict(mt=mt, t=t, d=round((b - a) / sr, 2), hear=h, sim=round(difflib.SequenceMatcher(None, A, B).ratio(), 2), cps=round(L / ((b - a) / sr), 1), gap=round(gap * .02, 2), n=L); old[key] = r
        n += 1; tot += r['d']; L = r['n']; lo = .5 if L <= 2 else .6 if L <= 4 else .72
        if r['sim'] < lo or r['cps'] < (1.4 if L <= 3 else 2.2) or r['cps'] > 10 or r['gap'] > .7 or r['d'] > .9 + L * .42: bad.append(key); print('BAD', key, t, '｜', r['hear'], r['sim'], r['d'], r['cps'], r['gap'])
json.dump(old, open(C, 'w'), ensure_ascii=False); json.dump(bad, open('bad_live.json', 'w')); print('檢查', n, '句', round(tot), '秒　要重錄', len(bad))
if '--del' in sys.argv:
    for key in bad: v, k = key.split('|'); os.remove(f'out{v}/{k.replace(":", "-")}.wav')
