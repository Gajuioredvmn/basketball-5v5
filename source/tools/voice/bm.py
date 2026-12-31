import sys, os, glob, json, time, torch, numpy as np, soundfile as sf
sys.path[:0] = ['/home/claude/ext/tw/src/v1/src', '/home/claude/ext/tw/src/barbet/src']
torch.set_num_threads(2)
if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f=None, *a, **k: f if f is not None else (lambda g: g)
from bluemagpie import BlueMagpieModel; from bluemagpie.model import *; import bluemagpie.model as M
from safetensors import safe_open
def load(path='/home/claude/ext/tw/bm'):
    from bluemagpie._vendor.voxcpm.modules.audiovae import AudioVAEV2; from transformers import PreTrainedTokenizerFast
    cfg = M.BlueMagpieConfig.model_validate_json(open(path + '/config.json').read()); tok = PreTrainedTokenizerFast(tokenizer_file=path + '/tokenizer.json')
    vae = AudioVAEV2(config=cfg.audio_vae_config) if cfg.audio_vae_config else AudioVAEV2(); s = torch.load(path + '/audiovae.pth', map_location='cpu', weights_only=True); vae.load_state_dict(s.get('state_dict', s))
    old = torch.get_default_dtype(); torch.set_default_dtype(torch.bfloat16); m = M.BlueMagpieModel(cfg, tok, vae, device='cpu'); torch.set_default_dtype(old); m = m.to(torch.bfloat16)
    n = 0; sd = m.state_dict(); seen = set()
    for f in sorted(glob.glob(path + '/m*.safetensors')):
        with safe_open(f, 'pt') as h:
            for k in h.keys():
                if k in sd: sd[k].copy_(h.get_tensor(k)); seen.add(k)
                else: print('多出', k)
    print('缺', [k for k in sd if k not in seen and not k.startswith('audio_vae.')][:12]); m.audio_vae = m.audio_vae.to(torch.float32); return m.eval()
def spk(*wavs):
    from speechbrain.inference.speaker import EncoderClassifier; import librosa
    c = EncoderClassifier.from_hparams(source='/home/claude/ext/tw/ecapa', savedir='/home/claude/ext/tw/ecapa', run_opts={'device': 'cpu'}); E = []
    for w in wavs:
        x, _ = librosa.load(w, sr=16000); W, H = 48000, 24000
        for i in range(0, max(1, len(x) - W + 1), H): e = c.encode_batch(torch.tensor(x[i:i + W])[None]).squeeze(); E.append(torch.nn.functional.normalize(e, dim=0))
    return torch.nn.functional.normalize(torch.stack(E).mean(0), dim=0)
def q8(mod, skip=()):   # Linear → int8（VNNI），一個一個換，記憶體不會一次爆開
    import torch.ao.nn.quantized.dynamic as nnqd
    for n, c in list(mod.named_children()):
        if type(c) is torch.nn.Linear and n not in skip:
            c = c.float(); c.qconfig = torch.ao.quantization.default_dynamic_qconfig; setattr(mod, n, nnqd.Linear.from_float(c))
        else: q8(c, skip)
def fast(m, dit8=False):   # 語言模型 int8、擴散部分 fp32：這台機器沒有 bf16 指令，原本是用模擬的，很慢
    for n in ('base_lm', 'residual_lm', 'feat_encoder') + (('feat_decoder',) if dit8 else ()): q8(getattr(m, n))
    m.float(); m.config.dtype = 'float32'
    from bluemagpie._vendor.voxcpm.modules.minicpm4 import model as mm
    for s in m.modules():
        if getattr(s, 'kv_cache', None) is not None and hasattr(s.kv_cache, 'kv_cache'): s.kv_cache.kv_cache = s.kv_cache.kv_cache.float()
    return m
