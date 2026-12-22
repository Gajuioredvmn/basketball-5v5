# 輸出遊戲用的球員檔：網格（兩種精細度）、骨架、貼圖
from repack import *; import subprocess, tempfile
def export(n, out, uniform=True, l0=14000, l1=4500, S=1024, face=2.3, q=82, nofing=False):
    c = full(n, S, uniform, face, nofing); P = c['pos']; H = P[:, 1].max(); XW = c['XW']; g = lambda *b: XW[:, [XI[x] for x in b]].sum(1); d = tempfile.mkdtemp()
    # 減面時把臉、手放大（誤差權重加大）
    nk = c['J'][BI['Neck']] + [0, .03, 0]; k = 1 + 1.6 * g('Head'); SP = np.where((g('Head') > 0)[:, None], nk + (P - nk) * k[:, None], P)
    for s in 'LR': w = g(s + 'Hand') + XW[:, [XI[s + f + str(i)] for f in FING for i in (1, 2)]].sum(1); wr = c['J'][BI[s + 'Hand']]; SP = np.where((w > 0)[:, None], wr + (SP - wr) * (1 + .7 * w)[:, None], SP)
    att = np.column_stack([c['nor'], c['uv'] * 4, g('LForeArm', 'RForeArm', 'LLeg', 'RLeg'), g('LArm', 'RArm', 'LUpLeg', 'RUpLeg'), g('Head'), np.zeros(len(P))]); w = [.35, .35, .35, .6, .6, .35, .35, .2, 0]
    SP.astype(np.float32).tofile(d + '/spos.bin'); att.astype(np.float32).tofile(d + '/satt.bin'); c['idx'].astype(np.uint32).tofile(d + '/sidx.bin'); json.dump(dict(k=att.shape[1], w=w, lods=[['l0', l0], ['l1', l1]]), open(d + '/s.json', 'w'))
    r = subprocess.run(['node', 'simplify.mjs', d], capture_output=True, text=True); print(r.stdout.strip(), r.stderr[-300:]); I0, I1 = np.fromfile(d + '/l0.bin', np.uint32), np.fromfile(d + '/l1.bin', np.uint32)
    use = np.unique(I0); mp = np.full(len(P), -1); mp[use] = np.arange(len(use)); I0, I1 = mp[I0], mp[I1]; assert (I1 >= 0).all()
    nr = c['nor'][use]; nr /= np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-9)
    wt = np.round(c['wt4'][use] * 255).astype(int); wt[:, 0] += 255 - wt.sum(1)
    buf = dict(pos=np.column_stack([np.round(P[use] * 14000), np.zeros(len(use))]).astype(np.int16), nor=np.column_stack([np.round(nr * 127), np.zeros(len(use))]).astype(np.int8), uv=np.round(np.clip(c['uv'][use], 0, 1) * 65535).astype(np.uint16), jnt=c['jn4'][use].astype(np.uint8), wgt=wt.astype(np.uint8), i0=I0.astype(np.uint32), i1=I1.astype(np.uint32))
    os.makedirs(d + '/b', exist_ok=True)
    for k_, v in buf.items(): v.tofile(f'{d}/b/{k_}.bin')
    meta = dict(name=n, n=len(use), t0=len(I0), t1=len(I1), H=round(float(H), 4), off=np.round(c['off'], 5).tolist(), bind=np.round(c['A'], 6).tolist(), jp=np.round(c['XJ'], 5).tolist(), hemY=round(c.get('hemY', 0), 3)); json.dump(meta, open(d + '/meta.json', 'w'))
    r = subprocess.run(['node', 'encode.mjs', d, out + '.bin'], capture_output=True, text=True); print(r.stdout.strip(), r.stderr[-300:])
    cv2.imwrite(out + '_b.webp', c['tbase'], [cv2.IMWRITE_WEBP_QUALITY, q]); cv2.imwrite(out + '_n.webp', c['tnorm'], [cv2.IMWRITE_WEBP_QUALITY, 72]); cv2.imwrite(out + '_m.webp', c['torm'], [cv2.IMWRITE_WEBP_QUALITY, 80])
    print(n, 'verts', len(use), 'tris', len(I0) // 3, len(I1) // 3, 'KB', [os.path.getsize(out + s) // 1024 for s in ('.bin', '_b.webp', '_n.webp', '_m.webp')])
if __name__ == '__main__':
    for n in sys.argv[1:]:
        if n in ('rf', 'co1', 'co2', 'ch1', 'ch2', 'ms'): export(n, f'/home/claude/work/game/assets/{n}', uniform=False, l0=9000, l1=3000, S=768 if n != 'ms' else 512, face=1.9 if n != 'ms' else 1.0, nofing=True, q=80)
        else: export(n, f'/home/claude/work/game/assets/{n}')
