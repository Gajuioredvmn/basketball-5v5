# 藍鵲 V1（台灣口音）int8 版，做法同 vx.py
import sys, os, glob, time, torch, numpy as np, soundfile as sf
sys.path[:0] = ['/home/claude/ext/tw/src/v1/src', '/home/claude/ext/tw/src/barbet/src']; torch.set_num_threads(2)
if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f=None, *a, **k: f if f is not None else (lambda g: g)
torch.backends.quantized.engine = 'x86'
import bluemagpie.model as M; from vx import QL, Emb, MetaLinear; from bm import spk
_L = torch.nn.Linear; BIG = ('base_lm', 'residual_lm', 'feat_encoder', 'feat_decoder'); D = '/home/claude/ext/tw/bm'; O = '/home/claude/ext/tw/bmq'
def build():
    from bluemagpie._vendor.voxcpm.modules.audiovae import AudioVAEV2; from transformers import PreTrainedTokenizerFast
    cfg = M.BlueMagpieConfig.model_validate_json(open(D + '/config.json').read()); cfg.dtype = 'float32'; cfg.max_length = 1200; tok = PreTrainedTokenizerFast(tokenizer_file=D + '/tokenizer.json')
    vae = AudioVAEV2(config=cfg.audio_vae_config) if cfg.audio_vae_config else AudioVAEV2(); s = torch.load(D + '/audiovae.pth', map_location='cpu', weights_only=True); vae.load_state_dict(s.get('state_dict', s)); del s
    torch.nn.Linear = MetaLinear
    try: m = M.BlueMagpieModel(cfg, tok, vae, device='cpu')
    finally: torch.nn.Linear = _L
    return m
def lin(m, big=True): return [(n, c) for n, c in m.named_modules() if isinstance(c, _L) and c.weight.is_meta and n.startswith(BIG) == big]
def prep():
    from safetensors import safe_open; m = build(); Q = {}; R = {}; H = {}
    for f in sorted(glob.glob(D + '/m*.safetensors')):
        h = safe_open(f, 'pt')
        for k in h.keys(): H[k] = h
    for n, c in lin(m): w = H[n + '.weight'].get_tensor(n + '.weight').float(); sc = (w.abs().amax(1) / 127.5).clamp_min(1e-9).double(); Q[n] = torch.quantize_per_channel(w, sc, torch.zeros(len(sc), dtype=torch.long), 0, torch.qint8)
    os.makedirs(O, exist_ok=True); torch.save(Q, O + '/q.pt'); torch.save({k: h.get_tensor(k) for k, h in H.items() if k[:-7] not in Q}, O + '/rest.pt')
def load():
    import gc; m = build(); mods = dict(m.named_modules()); Q = torch.load(O + '/q.pt', mmap=True, weights_only=False); R = torch.load(O + '/rest.pt', mmap=True); DONE = set()
    def put(n, x): p, _, k = n.rpartition('.'); setattr(mods[p] if p else m, k, x)
    for n, c in lin(m): b = R.get(n + '.bias'); put(n, QL(Q[n], b.float() if b is not None else None)); DONE.update({n + '.weight', n + '.bias'})
    Z = []
    for n, c in lin(m, False):
        l = _L(c.in_features, c.out_features, bias=c.bias is not None)
        if n + '.weight' not in R: [torch.nn.init.zeros_(p) for p in l.parameters()]; Z.append(n)
        put(n, l)
    sd = m.state_dict()
    for k in R:
        if k in DONE: continue
        if k in sd: sd[k].copy_(R[k]); DONE.add(k)
        else: print('多出', k)
    print('缺', [k for k in sd if k not in DONE and not k.startswith('audio_vae.')]); gc.collect(); return m.eval()
def say(m, text, c=None, seed=1, steps=10, cfg=2.0, st=.5, **k):
    t = time.time()
    with torch.inference_mode(): y = m.generate(target_text=text, speaker_centroid=c, cfg_value=cfg, inference_timesteps=steps, generation_seed=seed, stop_threshold=st, stop_consecutive=1, max_len=300, **k)
    say.t = time.time() - t; return y.detach().float().cpu().numpy().squeeze()
import tqdm; M.tqdm = getattr(tqdm, 'tqdm', None) and (lambda x, *a, **k: x)
SR = 48000
