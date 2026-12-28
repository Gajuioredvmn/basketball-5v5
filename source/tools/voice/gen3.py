# 錄實況台詞（live.py）：照重要性分組，隨時中斷都可以接著錄   python gen3.py [只錄清單.json]
import torch, time, soundfile as sf, sys, json, os; sys.path.insert(0, '/home/claude/work/voice')
from qwen_tts import Qwen3TTSModel; from live import live_lines; from talk import talk_lines; from gen import say; from fastdec import patch
LIM = int(os.environ.get('LIM', 2300)); BM = int(os.environ.get('B', 44)); seed = int(os.environ.get('SEED', 9)); only = set(json.load(open(sys.argv[1]))) if len(sys.argv) > 1 else None
torch.set_num_threads(int(os.environ.get('TH', 2))); m = Qwen3TTSModel.from_pretrained('b06', device_map='cpu', dtype=torch.float32); P = {}
for v in 'ACD':
    R = json.load(open(f'ref{v}/ref.json')); P[v] = {k: m.create_voice_clone_prompt(ref_audio=f'ref{v}/{k}.wav', ref_text=t)[0] for k, t in R.items()}
patch(m, [p.ref_code for d in P.values() for p in d.values()], f32=False)
NT = lambda t: int(len(t) * 4 + 24); T0 = time.time(); tot = 0; import ctypes; trim = ctypes.CDLL('libc.so.6').malloc_trim
HOT = ('n:', 'nm:', 'nx:', 'qin', 'qclean', 'qrim', 'qbank', 'qlay', 'qshort', 'qlong', 'qside', 'qinout', 'qup', 'qdrive', 'qbeat', 'qreb', 'qoreb', 'qdunk', 'qblk', 'qpoke', 'qcut', 'qfloat', 'qput', 'qfb')
def grp(v, k): return 0 if v == 'A' and k.startswith(HOT) else 1 if v == 'A' and not k.startswith(('d:', 'nb:')) else 2 if v == 'D' else 3 if v == 'C' else 4 if k.startswith('nb:') else 5
A = [(grp(v, k), v, k, s, t) for v in 'ACD' for k, s, t in live_lines(v) if (only is None or f'{v}|{k}' in only) and not os.path.exists(f'out{v}/{k.replace(":", "-")}.wav')]; A += [(3, v, k, s, t) for v in 'ACD' for P_ in talk_lines(v) for k, s, t in P_ if not os.path.exists(f'out{v}/{k.replace(":", "-")}.wav')]; from script import lines as base_lines; A += [(0 if k.endswith('_t2') else 1, 'A', k, s, t) for k, s, t in base_lines() if not os.path.exists(f'outA/{k.replace(":", "-")}.wav')]; A.sort(key=lambda x: (x[0], x[1], len(x[4]), x[3])); print(len(A), '句', flush=True); i = 0
while i < len(A):
    n = 1
    while n < BM and i + n < len(A) and A[i + n][:2] == A[i][:2] and (n + 1) * max(NT(x[4]) for x in A[i:i + n + 1]) <= LIM: n += 1
    Q = A[i:i + n]; v = Q[0][1]; torch.manual_seed(seed * 1000 + i); w, sr = m.generate_voice_clone(text=[say(x[4]) for x in Q], language=['Chinese'] * n, voice_clone_prompt=[P[v].get(x[3], P[v]['c']) for x in Q], max_new_tokens=max(NT(x[4]) for x in Q))
    for x, y in zip(Q, w): sf.write(f'out{v}/{x[2].replace(":", "-")}.wav', y, sr); tot += len(y) / sr
    del w; trim(0); i += n; print(i, '/', len(A), 'g', Q[0][0], v, n, round(tot, 1), 's audio', round(time.time() - T0), 's', flush=True)
print('LIVEDONE', flush=True)
