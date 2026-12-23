# 錄三人對話：一次載入模型，照重要性輪流錄 A、C、D（先湊齊可以用的整段對話）   python gen2.py [只錄第幾組,逗號]
import torch, time, soundfile as sf, sys, json, os, numpy as np; sys.path.insert(0, '/home/claude/work/voice')
from qwen_tts import Qwen3TTSModel; from talk import talk_lines; from gen import say
GR = [int(x) for x in sys.argv[1].split(',')] if len(sys.argv) > 1 and sys.argv[1] else [0, 1, 2, 3, 4]; LIM = int(os.environ.get('LIM', 560)); B = 9; seed = int(os.environ.get('SEED', 5)); only = set(json.load(open(sys.argv[2]))) if len(sys.argv) > 2 else None
torch.set_num_threads(2); m = Qwen3TTSModel.from_pretrained('base', device_map='cpu', dtype=torch.bfloat16); P = {}
for v in 'ACD':
    R = json.load(open(f'ref{v}/ref.json')); P[v] = {k: m.create_voice_clone_prompt(ref_audio=f'ref{v}/{k}.wav', ref_text=t)[0] for k, t in R.items()}
NT = lambda t: int(len(t) * 4 + 30); T0 = time.time(); tot = 0
for g in GR:
    for v in 'CDA':
        out = f'out{v}'; os.makedirs(out, exist_ok=True); fn = lambda k: f'{out}/{k.replace(":", "-")}.wav'
        L = [x for x in talk_lines(v)[g] if not os.path.exists(fn(x[0])) and (only is None or f'{v}|{x[0]}' in only)]; L.sort(key=lambda x: (x[1], len(x[2]))); print('group', g, v, len(L), flush=True); i = 0
        while i < len(L):
            n = 1
            while n < B and i + n < len(L) and L[i + n][1] == L[i][1] and (n + 1) * max(NT(x[2]) for x in L[i:i + n + 1]) <= LIM: n += 1
            Q = L[i:i + n]; torch.manual_seed(seed * 1000 + i + g * 7); w, sr = m.generate_voice_clone(text=[say(t) for _, _, t in Q], language=['Chinese'] * len(Q), voice_clone_prompt=[P[v].get(s, P[v]['c']) for _, s, _ in Q], max_new_tokens=max(NT(t) for _, _, t in Q))
            for (k, s, t), x in zip(Q, w): sf.write(fn(k), x, sr); tot += len(x) / sr
            i += n; print(g, v, i, '/', len(L), n, round(tot, 1), 's audio', round(time.time() - T0), 's', flush=True)
print('TALKDONE', flush=True)
