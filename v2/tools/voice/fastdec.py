# 短句錄音時，原本會把參考音整段重新解碼一次（佔掉大部分時間）。只留參考音最後一秒當前後文，其他補零
import numpy as np, torch, types
HOP = 1920
def patch(m, refs, K=14, f32=True):
    T = m.model.speech_tokenizer; old = T.decode; lens = {}
    if f32: 
        for x in (getattr(T, 'model', None),):
            if x is not None: x.float()
    def dec(L):
        out = []; J = []
        for d in L:
            c = d['audio_codes']; n = 0
            for r in refs:
                if c.shape[0] > r.shape[0] and torch.equal(c[:r.shape[0]].cpu(), r.cpu()): n = r.shape[0]; break
            k = max(0, n - K); J.append(k); out.append({'audio_codes': c[k:]})
        w = []
        for q in range(0, len(out), 6): a, sr = old(out[q:q + 6]); w += list(a)
        return [np.concatenate([np.zeros(k * HOP, dtype=x.dtype), x]) for k, x in zip(J, w)], sr
    T.decode = dec
