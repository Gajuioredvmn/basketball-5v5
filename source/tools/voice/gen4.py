# 錄整套台詞（第三版：台灣口音、場邊閒聊）。VoxCPM2（Apache-2.0）接著參考音往下講，參考音是用藍鵲 V1（台灣口音，Apache-2.0）唸的合成聲音，沒有模仿真人
# 兩個行程共用同一份模型（fork），每句錄完用語音辨識對一次字，對不上就換種子重錄；短句幾句一起錄再切開，語氣比較連貫也比較快
# 用法：python gen4.py [A|C|D 只錄誰] [只錄哪些開頭,逗號]　已經有檔案的會跳過
import os; os.environ.update(OMP_NUM_THREADS='1', MALLOC_ARENA_MAX='1', VOX='A', LRU_CACHE_CAPACITY='16', ONEDNN_PRIMITIVE_CACHE_CAPACITY='16')
import sys, re, json, time, difflib; sys.path[:0] = ['/home/claude/work/voice', '/home/claude/ext/tw']
from vx import *; torch.set_num_threads(1); import librosa; from opencc import OpenCC; from pypinyin import lazy_pinyin; from cnt import allof
T = '/home/claude/ext/tw/'; OUT = '/home/claude/ext/tts/n'
REF = {'Ab': ('md5/A001.wav', '過半場之後把球交到弧頂，隊友上來做掩護，往右邊帶一步，切進去，兩分！'), 'An': ('md5/A102.wav', '籃板球保護下來，馬上往前推進，把球分到底角，三分出手，進了！'), 'At': ('twr/A3.wav', '欸你看喔，他每次都從右邊切，人家早就知道了啦，結果還是守不住，我真的覺得很好笑耶。'), 'Ct': ('twr/C2.wav', '沒有啦，我跟你講，我以前打球也是這樣啊，跑兩趟就喘到不行，然後教練就一直罵一直罵。'), 'Dt': ('twr/D2.wav', '不是啊，他旁邊明明就有人，傳一下會怎樣？每次都要自己來，自己來又不會進，我真的服了他。'),
 'Am': ('md3/A13.wav', '來了來了，他要投了喔，欸，進了耶，好準喔！'), 'Cm': ('md3/C12.wav', '哇，他直接過掉兩個人耶，也太快了吧！'), 'Dm': ('md3/D03.wav', '欸不是，後面有人啦，小心小心，球要掉了！'),
 'Ax': ('md4/A102.wav', '哇！灌下去了！天啊，他直接灌下去了啦！'), 'Cx': ('md4/C001.wav', '喔喔喔！直接灌下去！天啊，也太狠了吧！'), 'Dx': ('md4/D001.wav', '哇！不會吧！這樣也可以喔！太誇張了吧！')}
cc = OpenCC('t2s'); HZ = lambda t: re.sub(r'[^\u4e00-\u9fff]', '', t); NUM = '零一二三四五六七八九'
def cn(m):
    k = int(m.group())
    if k < 10: return NUM[k]
    if k < 20: return '十' + (NUM[k - 10] if k > 10 else '')
    if k < 100: return NUM[k // 10] + '十' + (NUM[k % 10] if k % 10 else '')
    r = k % 100; return NUM[k // 100] + '百' + ('' if not r else '零' + NUM[r] if r < 10 else '一' + ('十' + (NUM[r - 10] if r > 10 else '')) if r < 20 else NUM[r // 10] + '十' + (NUM[r % 10] if r % 10 else ''))
def py(t):   # 拿來對的拼音：台灣口音不分的先合併（捲舌、前後鼻音、ㄋㄌ、ㄈㄏ）
    t = HZ(cc.convert(re.sub(r'\d+', cn, t)).replace('分之', '')); u = re.sub(r'[啊啦耶喔哦哈嗯唉哎欸诶呀嘛呢吧哇咧勒齁蛤了的]', '', t) or t
    return [re.sub('g$', '', p).replace('zh', 'z').replace('ch', 'c').replace('sh', 's').replace('l', 'n').replace('hu', 'fu').replace('r', 'n') for p in lazy_pinyin(u)]
sim = lambda a, b: difflib.SequenceMatcher(None, py(a), py(b)).ratio()
R = None
def asr(x):   # x：16 kHz
    global R
    if R is None: import sherpa_onnx; R = sherpa_onnx.OfflineRecognizer.from_sense_voice(model='/home/claude/ext/tts/sv/model.int8.onnx', tokens='/home/claude/ext/tts/sv/tokens.txt', num_threads=1, use_itn=False, language='zh')
    s = R.create_stream(); s.accept_waveform(16000, np.concatenate([np.zeros(4800), x, np.zeros(6400)]).astype('f4')); R.decode_stream(s); r = s.result; return r.text, r.tokens, [t - .3 for t in r.timestamps]
def env(x, sr, w=.01): n = int(w * sr); k = len(x) // n; return 20 * np.log10(np.sqrt((x[:k * n].reshape(k, n) ** 2).mean(1)) + 1e-6)
def trim(x, sr=SR):
    e = env(x, sr); on = np.where(e > max(e.max() - 38, -52))[0]
    if not len(on): return x[:0]
    n = int(.01 * sr); return x[max(0, on[0] - 3) * n:min(len(x), (on[-1] + 10) * n)]
def check(t, y):   # 回傳 0～1 的分數；聽寫、語速、中間有沒有怪停頓
    d = len(y) / SR; L = max(1, len(HZ(re.sub(r'\d+', cn, t))))
    if d < .16: return 0, ''
    h = asr(librosa.resample(y, orig_sr=SR, target_sr=16000))[0]; s = sim(t, h); q = env(y, SR, .02); g = b = 0
    for z in q < q.max() - 38: g = g + 1 if z else 0; b = max(b, g)
    c = L / d; s -= max(0, 2.2 - c) * .3 + max(0, c - 9.5) * .12 + max(0, b * .02 - .75) * .5 + (max(0, d - .9 - L * .42)) * .3
    if L <= 2 and .22 < d < 1.3: s = max(s, .5 if h.strip('。，！？ ') else .3)
    return s, h
need = lambda t: (lambda L: .45 if L <= 2 else .6 if L <= 4 else .74 if L <= 8 else .8)(len(HZ(t)))
def run(m, mood, text, seed, steps=6):
    f, rt = REF[mood]; n = len(HZ(re.sub(r'\d+', cn, text))); torch.manual_seed(seed); np.random.seed(seed)
    return m.generate(target_text=text, prompt_wav_path=T + f, prompt_text=rt, inference_timesteps=steps, cfg_value=2.0, max_len=int(n * 2.1 + 14)).detach().float().numpy().squeeze()
def split(y, ts):   # 幾句一起錄的，照辨識出來的字的時間切開
    x = librosa.resample(y, orig_sr=SR, target_sr=16000); _, tk, tm = asr(x); H = [(p, t) for k, t in zip(tk, tm) for p in (lazy_pinyin(cc.convert(HZ(k))) if HZ(k) else [])]; E = [(p, i) for i, t in enumerate(ts) for p in lazy_pinyin(cc.convert(HZ(t)))]
    if not H: return None
    N = lambda p: re.sub('g$', '', p).replace('zh', 'z').replace('ch', 'c').replace('sh', 's').replace('l', 'n'); first, last = {}, {}
    for a, b, n in difflib.SequenceMatcher(None, [N(p) for p, _ in E], [N(p) for p, _ in H], autojunk=False).get_matching_blocks():
        for k in range(n): i = E[a + k][1]; first.setdefault(i, H[b + k][1]); last[i] = H[b + k][1]
    if len(first) < len(ts): return None
    e = np.convolve(env(x, 16000), np.ones(5) / 5, 'same'); C = [0]
    for i in range(len(ts) - 1):
        a, b = int(last[i] * 100) + 7, int(first[i + 1] * 100) + 1
        if b - a < 3 or b > len(e): return None
        k = a + int(np.argmin(e[a:b]))
        if e[k] > e.max() - 13: return None   # 兩句黏在一起，切不乾淨
        C.append(int(k * .01 * SR))
    C.append(len(y)); return [y[a:b] for a, b in zip(C, C[1:])]
def save(v, k, y): y = trim(y); sf.write(f'{OUT}{v}/{k.replace(":", "-")}.wav', librosa.resample(y, orig_sr=SR, target_sr=24000), 24000)
def jobs(who, pre):
    from pro import PRO; NEW = {t for L in PRO.values() for t in L}
    G, S1 = [], []; MD = {'c': 't', 't': 't', 'm': 'm', 'x': 'x'}
    for v in who:
        cur = {}
        for k, s, t in allof(v).values():
            if k[0] == 'z' or os.path.exists(f'{OUT}{v}/{k.replace(":", "-")}.wav') or pre and not k.startswith(tuple(pre)): continue
            s = {'c': 'b', 't': 'b', 'm': 'n', 'x': 'x'}[s] if v == 'A' and t in NEW else MD[s]; core = t.rstrip('。！？，'); L = len(HZ(core))
            if re.search('[，！？。]', core) or not 2 <= L <= 8 or k.startswith(('T', 'tut')): S1.append((v + s, [(k, t)])); continue
            c = cur.setdefault((s, k.split(':')[0] if ':' in k else ''), []); c.append((k, t))
            if len(c) >= (4 if s == 'x' else 6) or sum(len(HZ(b)) for _, b in c) >= 24: G.append((v + s, c[:])); c.clear()
        for (s, _), c in cur.items():
            if c: G.append((v + s, c))
    return G + S1
def work(m, J, me):
    T0 = time.time(); tot = bad = 0; ST = [0, 0, 0, 0]; Q = list(J); i = 0; B = {}
    trimmem = __import__('ctypes').CDLL('libc.so.6').malloc_trim
    while i < len(Q):
        trimmem(0); md, L, *tr = Q[i]; i += 1; v = md[0]; n = tr[0] if tr else 0
        try: y = run(m, md, ''.join(t for _, t in L), 101 + n * 37 + i % 7)
        except Exception as e: print('ERR', L[0], e, flush=True); continue
        P = [y] if len(L) == 1 else split(y, [t for _, t in L])
        if P is None: ST[1] += 1
        elif len(L) > 1: ST[0] += 1
        if P is None: Q += [(md, [x]) for x in L] if n or len(L) < 3 else [(md, L[:len(L) // 2], 1), (md, L[len(L) // 2:], 1)]; continue
        for (k, t), z in zip(L, P):
            z = trim(z); s, h = check(t, z)
            if len(L) > 1:
                if s >= need(t): save(v, k, z); tot += len(z) / SR
                else: Q.append((md, [(k, t)])); ST[2] += 1; print('組', k, t, '｜', h, round(s, 2), flush=True)
                continue
            if s > B.get((v, k), (-9,))[0]: B[v, k] = (s, z, h)
            if s >= need(t) or n >= 3:
                s, z, h = B.pop((v, k)); save(v, k, z); tot += len(z) / SR
                if s < need(t): bad += 1; print('BAD', v, k, t, '｜', h, round(s, 2), flush=True)
            else: Q.append((md, L, n + 1)); ST[3] += 1; print('重', k, t, '｜', h, round(s, 2), flush=True)
        if i % 20 == 0: print(me, i, '/', len(Q), round(tot), '秒音檔', round(time.time() - T0), '秒 壞', bad, '組好/切不開/組裡壞/單句重', ST, flush=True)
    print(me, '完成', round(tot), round(time.time() - T0), bad, flush=True)
if __name__ == '__main__':
    who = sys.argv[1] if len(sys.argv) > 1 else 'ACD'; J = jobs(who, [x for x in (sys.argv[2] if len(sys.argv) > 2 else '').split(',') if x]); print(len(J), '次', sum(len(j[1]) for j in J), '句', flush=True); J or sys.exit(7)
    if 'n' in sys.argv[3:]: sys.exit()
    m = load(); _e = m._encode_wav; C = {}
    def enc(p, *a, **k):
        q = (p, str(a), str(sorted(k.items())))
        if q not in C: C[q] = _e(p, *a, **k)
        return C[q]
    m._encode_wav = enc; __import__('random').Random(3).shuffle(J)
    with torch.inference_mode(): [m._encode_wav(T + f, padding_mode='left', trim_silence_vad=False) for f, _ in REF.values()]
    c = os.fork() == 0; work(m, J[c::2], int(c))
    if c: os._exit(0)
    os.wait()
