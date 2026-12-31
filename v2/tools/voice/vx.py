import sys, os, time, torch, numpy as np, soundfile as sf
sys.path.insert(0, '/home/claude/ext/tw/src/voxpkg'); torch.set_num_threads(2)
if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f=None, *a, **k: f if f is not None else (lambda g: g)
import voxcpm.model.voxcpm2 as V2; V2.tqdm = lambda x, *a, **k: x
torch.backends.quantized.engine = 'x86'
DONE = set(); _L = torch.nn.Linear; BIG = ('base_lm', 'residual_lm', 'feat_encoder', 'feat_decoder')
class MetaLinear(_L):
    def __init__(s, i, o, bias=True, device=None, dtype=None): super().__init__(i, o, bias, device='meta', dtype=dtype)
def lin(m, big=True): return [(n, c) for n, c in m.named_modules() if isinstance(c, _L) and c.weight.is_meta and n.startswith(BIG) == big]
def build(d):
    cfg = V2.VoxCPMConfig.model_validate_json(open(d + '/config.json').read()); tok = V2.LlamaTokenizerFast.from_pretrained(d); ac = getattr(cfg, 'audio_vae_config', None); vae = V2.AudioVAEV2(config=ac) if ac else V2.AudioVAEV2(); v = torch.load(d + '/audiovae.pth', map_location='cpu', weights_only=True); vae.load_state_dict(v.get('state_dict', v)); del v
    cfg.dtype = 'float32'; cfg.max_length = 1200; torch.nn.Linear = MetaLinear; m = V2.VoxCPM2Model(cfg, tok, vae, None, device='cpu'); torch.nn.Linear = _L; return m
def prep(d='/home/claude/ext/tw/vox', o='/home/claude/ext/tw/voxq'):   # 只做一次：每一層轉成 int8（每個通道各自縮放）存檔
    from safetensors import safe_open; m = build(d); Q = {}
    with safe_open(d + '/model.safetensors', 'pt') as h:
        for n, c in lin(m):
            w = h.get_tensor(n + '.weight').float(); sc = (w.abs().amax(1) / 127.5).clamp_min(1e-9).double(); Q[n] = torch.quantize_per_channel(w, sc, torch.zeros(len(sc), dtype=torch.long), 0, torch.qint8)
        torch.save(Q, o + '/q.pt'); torch.save({k: h.get_tensor(k) for k in h.keys() if k[:-7] not in Q}, o + '/rest.pt')
class QL(torch.nn.Module):   # 權重留在硬碟對映（不佔記憶體），只有打包過的那份在記憶體。每一列先除以自己的最大值再量化：有的列數值大上百倍，一起縮放會把其他列壓成零
    def __init__(s, q, b): super().__init__(); s.p = torch.ops.quantized.linear_prepack(q, None); s.b = b
    def forward(s, x): a = x.abs().amax(-1, keepdim=True).clamp_min(1e-6); y = torch.ops.quantized.linear_dynamic(x / a, s.p, reduce_range=False) * a; return y if s.b is None else y + s.b
class Emb(torch.nn.Module):
    def __init__(s, w): super().__init__(); s.w = w
    def forward(s, i): return s.w[i].float()
def load(d='/home/claude/ext/tw/vox', o='/home/claude/ext/tw/voxq'):
    import gc; m = build(d); mods = dict(m.named_modules()); Q = torch.load(o + '/q.pt', mmap=True, weights_only=False); R = torch.load(o + '/rest.pt', mmap=True)
    def put(n, x): p, _, k = n.rpartition('.'); setattr(mods[p] if p else m, k, x)
    for n, c in lin(m): b = R.get(n + '.bias'); put(n, QL(Q[n], b.float() if b is not None else None)); DONE.update({n + '.weight', n + '.bias'})
    for n, c in lin(m, False): put(n, _L(c.in_features, c.out_features, bias=c.bias is not None))
    k = 'base_lm.embed_tokens'; put(k, Emb(R[k + '.weight'])); DONE.add(k + '.weight'); sd = m.state_dict()
    for k in R:
        if k in DONE: continue
        if k in sd: sd[k].copy_(R[k]); DONE.add(k)
        else: print('多出', k)
    print('缺', [k for k in sd if k not in DONE and not k.startswith('audio_vae.')][:9]); gc.collect(); return m.eval()
def say(m, text, seed=1, steps=10, cfg=2.0, **k):
    torch.manual_seed(seed); np.random.seed(seed); t = time.time(); y = m.generate(target_text=text, inference_timesteps=steps, cfg_value=cfg, max_len=400, **k).detach().float().cpu().numpy().squeeze(); say.t = time.time() - t; return y
SR = 48000
