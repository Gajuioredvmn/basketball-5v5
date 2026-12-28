# 重錄幾句：每句錄好幾個版本，挑辨識最像、長度正常的   python redo.py A 'qbi.0,qdrive.3' [版本數]
import torch, sys, json, os, soundfile as sf, numpy as np, difflib; sys.path.insert(0, '/home/claude/work/voice')
from qwen_tts import Qwen3TTSModel; from live import live_lines; from talk import talk_lines; from gen import say; from fastdec import patch
sys.argv, args = sys.argv[:1], sys.argv[1:]
import re, importlib.util; src = open('qa_live.py').read().split("for v in 'ACD':")[0]; exec(src)
v, ks, R_ = args[0], args[1].split(','), int(args[2]) if len(args) > 2 else 6
ALT = {'qbi.0': '比，', 'qball.1': '颗。'}
m = Qwen3TTSModel.from_pretrained('b06', device_map='cpu', dtype=torch.float32); R = json.load(open(f'ref{v}/ref.json')); P = {k: m.create_voice_clone_prompt(ref_audio=f'ref{v}/{k}.wav', ref_text=t)[0] for k, t in R.items()}; patch(m, [p.ref_code for p in P.values()], f32=False)
D = {k: (s, t) for k, s, t in live_lines(v) + [x for P_ in talk_lines(v) for x in P_]}; J = [(k, *D[k]) for k in ks for _ in range(R_)]; torch.manual_seed(4242); w, sr = m.generate_voice_clone(text=[ALT.get(k, say(t)) for k, s, t in J], language=['Chinese'] * len(J), voice_clone_prompt=[P[s] for _, s, _ in J], max_new_tokens=max(len(t) for *_, t in J) * 4 + 24)
B = {}
for (k, s, t), x in zip(J, w):
    a, b = trim(x, sr); y = x[a:b]; h = asr(np.concatenate([np.zeros(4800), y, np.zeros(6000)]), sr)[0]; sim = difflib.SequenceMatcher(None, norm(t), norm(h)).ratio(); d = (b - a) / sr; n = len(re.sub(r'\W', '', t)); c = sim - max(0, d - .35 - n * .24) * .5 - max(0, .12 * n - d); print(k, h, round(sim, 2), round(d, 2), round(c, 2)); B.setdefault(k, []).append((c, x))
for k, L in B.items(): c, x = max(L, key=lambda q: q[0]); sf.write(f'out{v}/{k.replace(":", "-")}.wav', x, sr); print('→', k, round(c, 2))
