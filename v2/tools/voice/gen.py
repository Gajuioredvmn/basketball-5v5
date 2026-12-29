# 用選定的主播音色（三種情緒的參考音）錄整套台詞：python gen.py <參考組> <輸出夾> [只錄哪些 key 前綴,逗號] [批次]
import torch, time, soundfile as sf, sys, json, os, numpy as np; sys.path.insert(0, '/home/claude/work/voice')
from qwen_tts import Qwen3TTSModel; from script import lines; from opencc import OpenCC
cc = OpenCC('t2s'); FIX = {'接牢':'接勞','黄柏勋': '黄伯勋', '柯旻佑': '柯民佑', '翁嘉泽': '翁家泽', '潘岳霖': '潘越霖', '卓达勇': '卓达永', '孔铁男': '孔铁南', '傅立洋': '付立阳', '魏广仁': '魏广人', '杜万全': '杜万泉', '邓力行': '邓力形'}   # 台灣唸法
def say(t):
    t = cc.convert(t)
    for a, b in FIX.items(): t = t.replace(a, b)
    return t
if __name__ == '__main__':
    ref, out = sys.argv[1:3]; pre = [x for x in (sys.argv[3] if len(sys.argv) > 3 else '').split(',') if x]; B = int(sys.argv[4]) if len(sys.argv) > 4 else 10; seed = int(sys.argv[5]) if len(sys.argv) > 5 else 1; LIM = int(os.environ.get('LIM', 560))
    os.makedirs(out, exist_ok=True); torch.set_num_threads(2); m = Qwen3TTSModel.from_pretrained('base', device_map='cpu', dtype=torch.bfloat16); R = json.load(open(f'{ref}/ref.json')); P = {k: m.create_voice_clone_prompt(ref_audio=f'{ref}/{k}.wav', ref_text=v)[0] for k, v in R.items()}
    L = [x for x in lines() if (not pre or any(x[0] == p or x[0].split(':')[0].split('.')[0].split('_')[0] == p for p in pre)) and not os.path.exists(f'{out}/{x[0].replace(":", "-")}.wav')]; L.sort(key=lambda x: (x[1], len(x[2]))); print(len(L), 'lines', flush=True); T0 = time.time(); tot = 0
    i = 0; NT = lambda t: int(len(t) * 4 + 26)
    while i < len(L):   # 一批的大小看台詞長度決定，免得記憶體爆掉
        n = 1
        while n < B and i + n < len(L) and L[i + n][1] == L[i][1] and (n + 1) * max(NT(x[2]) for x in L[i:i + n + 1]) <= LIM: n += 1
        Q = L[i:i + n]; torch.manual_seed(seed * 1000 + i); w, sr = m.generate_voice_clone(text=[say(t) for _, _, t in Q], language=['Chinese'] * len(Q), voice_clone_prompt=[P[s] for _, s, _ in Q], max_new_tokens=max(NT(t) for _, _, t in Q))
        for (k, s, t), x in zip(Q, w): sf.write(f'{out}/{k.replace(":", "-")}.wav', x, sr); tot += len(x) / sr
        i += n; print(i, '/', len(L), n, round(tot, 1), 's audio', round(time.time() - T0), 's', round(__import__('resource').getrusage(0).ru_maxrss / 1e6, 1), 'GB', flush=True)
