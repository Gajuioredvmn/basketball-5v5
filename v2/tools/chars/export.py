# 輸出遊戲用的球員檔：網格（兩種精細度）、骨架、貼圖
from repack import *; import subprocess, tempfile
def export(n, out, uniform=True, l0=14000, l1=4500, S=1024, face=2.3, q=82, nofing=False):
    c = full(n, S, uniform, face, nofing); P = c['pos']; H = P[:, 1].max(); XW = c['XW']; g = lambda *b: XW[:, [XI[x] for x in b]].sum(1); d = tempfile.mkdtemp()
    # 減面時把臉、手放大（誤差權重加大）
    nk = c['J'][BI['Neck']] + [0, .03, 0]; k = 1 + 1.6 * g('Head'); SP = np.where((g('Head') > 0)[:, None], nk + (P - nk) * k[:, None], P)
    for s in 'LR': w = g(s + 'Hand') + XW[:, [XI[s + f + str(i)] for f in FING for i in (1, 2)]].sum(1); wr = c['J'][BI[s + 'Hand']]; SP = np.where((w > 0)[:, None], wr + (SP - wr) * (1 + .7 * w)[:, None], SP)
    att = np.column_stack([c['nor'], c['uv'] * 4, g('LForeArm', 'RForeArm', 'LLeg', 'RLeg'), g('LArm', 'RArm', 'LUpLeg', 'RUpLeg'), g('Head'), np.zeros(len(P))]); w = [.35, .35, .35, .6, .6, .35, .35, .2, 0]
    SP.astype(np.float32).tofile(d + '/spos.bin'); att.astype(np.float32).tofile(d + '/satt.bin'); c['idx'].astype(np.uint32).tofile(d + '/sidx.bin'); (c['lock'] if 'lock' in c else np.zeros(len(P), bool)).astype(np.uint8).tofile(d + '/slock.bin'); json.dump(dict(k=att.shape[1], w=w, lods=[['l0', l0], ['l1', l1]]), open(d + '/s.json', 'w'))
    r = subprocess.run(['node', 'simplify.mjs', d], capture_output=True, text=True); print(r.stdout.strip(), r.stderr[-300:]); I0, I1 = np.fromfile(d + '/l0.bin', np.uint32), np.fromfile(d + '/l1.bin', np.uint32)
    # 遠距離用的低面數版是「不管貼圖接縫」硬減出來的，會有三角形的三個角落在貼圖上不同的區塊，貼出來是一條亂色。這裡把這種三角形修掉：
    # 少數的那個角換成同一個位置、屬於多數那塊貼圖的頂點；沒有這種頂點就複製一個，貼圖座標借用三角形裡多數那塊的角
    _el = lambda T_: float(np.max([np.linalg.norm(P[T_[:, i]] - P[T_[:, (i + 1) % 3]], axis=1).max() for i in range(3)])); print('  減面後最長的邊（公尺）：精細', round(_el(I0.reshape(-1, 3)), 3), '低面數', round(_el(I1.reshape(-1, 3)), 3))
    I1_0 = I1.reshape(-1, 3).copy()
    lab, _ = charts(c); _, grp = np.unique(np.round(P * 20000).astype(np.int64), axis=0, return_inverse=True); grp = grp.ravel(); T1 = I1.reshape(-1, 3).copy(); L1 = lab[T1]; bad = np.where((L1[:, 0] != L1[:, 1]) | (L1[:, 1] != L1[:, 2]))[0]
    order = np.argsort(grp, kind='stable'); gs = grp[order]; st_ = np.searchsorted(gs, np.arange(grp.max() + 2)); extra = {k_: [] for k_ in ('pos', 'nor', 'uv', 'jn4', 'wt4')}; nx_ = len(P); made = {}
    for ti in bad:
        tr = T1[ti]; lb = lab[tr]; L = lb[1] if lb[1] == lb[2] else lb[0]; keep = [k_ for k_ in range(3) if lb[k_] == L]
        for k_ in range(3):
            v = tr[k_]
            if lab[v] == L: continue
            tw = [w for w in order[st_[grp[v]]:st_[grp[v] + 1]] if lab[w] == L]
            if tw: T1[ti, k_] = tw[0]; continue
            d_ = [np.linalg.norm(P[tr[q]] - P[v]) for q in keep]; src = tr[keep[int(np.argmin(d_))]]; key = (int(v), int(src))
            if key not in made:
                made[key] = nx_ + len(extra['pos']); extra['pos'].append(P[v]); extra['nor'].append(c['nor'][v]); extra['uv'].append(c['uv'][src]); extra['jn4'].append(c['jn4'][v]); extra['wt4'].append(c['wt4'][v])
            T1[ti, k_] = made[key]
    if extra['pos']: P = np.vstack([P, extra['pos']]); c['nor'] = np.vstack([c['nor'], extra['nor']]); c['uv'] = np.vstack([c['uv'], extra['uv']]); c['jn4'] = np.vstack([c['jn4'], extra['jn4']]); c['wt4'] = np.vstack([c['wt4'], extra['wt4']])
    I1 = T1.ravel(); print('  低面數版修掉跨貼圖區塊的三角形', len(bad), '個，新增頂點', len(extra['pos'])); print('  修完後低面數版最長的邊', round(_el(T1), 3)); _xb = lambda T_: int(((P[T_][:, :, 0].max(1) > .15) & (P[T_][:, :, 0].min(1) < -.15) & (P[T_][:, :, 1].min(1) > 1.2)).sum()); print('  橫跨左右兩邊的三角形（肩膀高度）：精細', _xb(I0.reshape(-1, 3)), '低面數 修前', _xb(I1_0), '修後', _xb(T1))
    use = np.unique(np.r_[I0, I1]); mp = np.full(len(P), -1); mp[use] = np.arange(len(use)); I0, I1 = mp[I0], mp[I1]; assert (I1 >= 0).all()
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
        if n in ('rf', 'co1', 'co2', 'ch1', 'ch2', 'ms'): export(n, f'/home/claude/work/game/raw/{n}', uniform=False, l0=9000, l1=3000, S=768 if n != 'ms' else 512, face=1.9 if n != 'ms' else 1.0, nofing=True, q=80)
        else: export(n, f'/home/claude/work/game/raw/{n}')
