# 袖口附近的頂點記下「離袖口曲線多遠」＋「掛在手臂上的程度」   python3 vsd.py 輸出資料夾 名稱…   → <輸出>/<名稱>.sd（每個頂點 3 個位元組：距離、手臂權重、作主）、<名稱>.sdj（袖口內側的膚色、袖口外面那一圈球衣的底色、兩者的粗糙度）
#
# 為什麼：袖口一帶的模型被切成很多很小的貼圖島，還有幾片細長、在貼圖上只佔兩三個像素的三角形。手一舉起來這幾片被拉大十倍，
# 遮罩貼圖的解析度不夠（1 個像素＝ 3～4 公釐，島的邊緣還是補出來的值），滾邊就變成鋸齒、斷掉、在皮膚上拖出幾條白色。
# 遮罩裡的斜坡本來就是 collar.py 用 3D 位置算的同一個函數，所以改成每個頂點直接存這個函數的值，畫面上在頂點之間內插：
# 邊緣就是一條連續的線，跟貼圖解析度、貼圖島怎麼切都無關。
#
# 每個頂點存三樣（<名稱>.sd，每個頂點 3 個位元組）：
#   距離（1~255，0＝不在袖口範圍；每一階 1 公釐，128＝在曲線上）：袖口範圍裡（離肩關節 24 公分內、不在身體中線附近）的頂點一律存「離袖口曲線多遠」。
#       範圍裡每個頂點都有真正的值，三角形裡面內插出來的距離才是對的（只有部分頂點有值的話，沒值的那一角是用另外幾角的值硬推，滾邊會多出一塊尖角）
#   手臂權重（0~63）：掛在手臂上的程度。只是留著對照用——遊戲載入時重算肩膀權重會算出同一個值（/tmp/dump/<名稱>.w 就是那樣算的），畫面上用的是那個。
#       畫面上手臂那一側（過半）一律看貼圖：垂下來的手臂在幾何上是在袖口圈外面，圈內的手臂上也可能有護臂、臂環
#   作主（0/1）：這個頂點附近要不要照頂點的距離畫。只有「照貼圖畫會錯」的三角形的頂點才作主（貼圖夠細、畫得對的地方照貼圖，邊比較圓順）；另外還要：
#       ・離曲線 5 公分內（collar.py 也只重畫這個範圍；更外面的照貼圖，球衣側邊本來的條紋、滾邊才不會被蓋掉）
#       ・袖口比領口近（肩帶上領口比較近的那一半留給貼圖）
#       ・掛在身體上的頂點：附近的遮罩貼圖大致是照曲線分的（不照曲線的像素不到四分之一）；collar.py 故意不照曲線改的那幾塊照舊看貼圖
#   腋下補的面：照原本的算法（手臂上的頂點一律算皮膚、至少離曲線 12 公釐），手臂權重記 0、一律作主 → 畫面上整片都看頂點
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from collar import *
RAW = '/home/claude/work/game/raw'
def neck_z(col, P):   # 跟 Collar.apply() 裡領口那一段同一個算式（main 會驗證兩邊一致）
    if col.n is None: return np.full(len(P), 9.), np.zeros(len(P), bool)
    a, v, dom = col.neck(P); z = v - at_(col.n, a)
    if col.hb is not None: back = np.where(dom, np.clip((np.abs(a) - np.radians(133)) / np.radians(15), 0, 1), 0); z = z * (1 - back) + (col.hb - .008 * col.k * np.clip((np.abs(a) - np.radians(150)) / np.radians(30), 0, 1) - (P[:, 1] - col.C[1])) * 1.45 * back
    return z, dom & (np.abs(z) < .052 * col.k) & (np.abs(P[:, 0]) < col.sx)
def vertex_sd(n, src='texsrc'):
    V = np.fromfile(f'/tmp/dump/{n}.v', np.float32).reshape(-1, 8); I = np.fromfile(f'/tmp/dump/{n}.i', np.uint32); AW = np.fromfile(f'/tmp/dump/{n}.w', np.float32)
    m = cv2.imread(f'{src}/{n}_m.webp'); g = geom(V, I, m.shape[0], AW); Fi = g['F'][g['inn']]; mv = m[g['inn']].astype(np.float32); c0 = mv[:, 2] > 127
    hm = hem(n, Fi[:, :3], c0, cv2.resize(cv2.imread(f'{src}/{n}_b.webp'), (m.shape[1], m.shape[0]), interpolation=cv2.INTER_AREA)[g['inn']].astype(np.float32)); c0 |= hm
    col = Collar(n, np.column_stack([Fi[:, :3], g['aw'][g['inn']]]), c0); k = col.k; nv = len(V); sd = np.zeros(nv, np.uint8); awb = np.clip(np.round(AW * 63), 0, 63).astype(np.uint8); au = np.zeros(nv, np.uint8); st = dict(n=n, nv=nv, curve=col.A[1][2] is not None)
    pv = g['fixc'][g['lab']]
    if col.A[1][2] is None: return sd, awb, au, st
    # 最後的遮罩（已經重畫過領口袖口）在每個頂點附近「有沒有照曲線分」：附近 1.5 公分內、掛在身體上、歸袖口管的貼圖像素裡，類別跟曲線一致的比例
    # （用每個像素自己的位置算距離來比，不是拿頂點的距離去比附近像素的類別：細長的小貼圖島附近的像素多半在邊界另一側，那樣比會把最需要改看頂點的地方排除掉）
    mf = cv2.imread(f'{RAW}/{n}_m.webp'); gf = g if mf.shape[0] == m.shape[0] else geom(V, I, mf.shape[0], AW); qa = gf['any'] & ~gf['keep']; Pt = np.column_stack([gf['F'][qa][:, :3], np.zeros(qa.sum())]); ct = mf[qa][:, 2] > 127; awt = gf['aw'][qa]
    znt, qnt = neck_z(col, Pt); zt = np.full(len(Pt), 9.); gt = np.zeros(len(Pt), bool)
    for sg in (1, -1): a, v, dom = col.arm(Pt, sg, True); z = v - at_(col.A[sg][2], a); zt = np.where(dom, z, zt); gt |= dom
    cnt = gt & (awt <= .5) & ~(qnt & (znt <= zt)); bad = cnt & (ct != (zt > 0)) & (np.abs(zt) > .004); Tc = cKDTree(Pt[cnt][:, :3]); bc = bad[cnt]
    P0 = np.column_stack([V[:, :3], np.zeros(nv)]); zn, qn = neck_z(col, P0); zarm = np.full(nv, 9.); geo = np.zeros(nv, bool)
    for sg in (1, -1): a, v, dom = col.arm(P0, sg, True); z = v - at_(col.A[sg][2], a); zarm = np.where(dom, z, zarm); geo |= dom
    D, J = Tc.query(V[:, :3], k=16, distance_upper_bound=.015); w = np.where(np.isfinite(D), 1., 0.); frac = (w * np.append(bc, False)[np.minimum(J, len(bc))]).sum(1) / np.maximum(w.sum(1), 1e-9)   # 附近不照曲線的像素比例
    # 袖口內側皮膚的顏色（畫面上頂點說是皮膚、貼圖卻是布料的地方用它補）：曲線內側 0.5～4.5 公分的皮膚像素在底色貼圖上的中位數
    bimg = cv2.imread(f'{RAW}/{n}_b.webp'); uvq = gf['uv'][qa]; inq = gf['inn'][qa]; bc_ = bimg[np.clip((uvq[:, 1] * bimg.shape[0]).astype(int), 0, bimg.shape[0] - 1), np.clip((uvq[:, 0] * bimg.shape[1]).astype(int), 0, bimg.shape[1] - 1)][:, ::-1].astype(np.float32)
    mx_ = bc_.max(1); sat_ = (mx_ - bc_.min(1)) / np.maximum(mx_, 1); skb = gt & inq & ~ct & ~(qnt & (znt <= zt)) & (sat_ > .12) & (mx_ > 60); ask = None
    # 兩個顏色：掛在身體上的、掛在手臂上的（手臂內側通常暗一點）；哪一邊樣本太少就用兩邊合起來的
    al = skb & (zt > -.045 * k) & (zt < -.005 * k); sb_ = al & (awt <= .5); sa_ = al & (awt > .5)
    if al.sum() >= 60: mall = np.median(bc_[al], 0); ask = [int(round(x)) for x in (np.median(bc_[sb_], 0) if sb_.sum() >= 60 else mall)] + [int(round(x)) for x in (np.median(bc_[sa_], 0) if sa_.sum() >= 60 else mall)]
    st['ask'] = ask; st['askn'] = [int(sb_.sum()), int(sa_.sum())]
    # 袖口滾邊外面那一圈球衣的底色（腋下補面、還有頂點說是球衣貼圖卻是皮膚的地方用它補；用固定的淺灰會比旁邊的球衣亮一塊）：曲線外側 2.5～7 公分的布料像素的中位數
    cb_ = gt & inq & ct & (zt > .025 * k) & (zt < .07 * k) & (mf[qa][:, 0] < 64); st['acl'] = [int(round(x)) for x in np.median(bc_[cb_], 0)] if cb_.sum() >= 60 else None; st['acln'] = int(cb_.sum())
    # 粗糙度也一樣：腋下補面在貼圖上是一塊皮膚（比較亮滑），畫成球衣的那一段要用球衣的粗糙度，不然會比旁邊的球衣反光、看起來淡一塊。[球衣, 皮膚]（遮罩的綠色，0~255）
    gq = mf[qa][:, 1].astype(np.float32); st['arf'] = [int(round(float(np.median(gq[cb_])))), int(round(float(np.median(gq[al]))))] if cb_.sum() >= 60 and al.sum() >= 60 else None
    onarm = AW > .5; agree = frac < .25; has = geo & ~pv
    # 哪些三角形「照貼圖畫會錯」：在三角形裡面取很多點，用跟畫面一樣的方式（雙線性）讀遮罩的斜坡，跟真正的距離比。
    # 差到 3.5 公釐以上、或貼圖說的類別跟曲線相反（細長的小三角形在貼圖上只有兩三個像素、貼圖島邊緣的值是補出來的）就算壞的；
    # 只比掛在身體上的部分：手臂上的一律歸貼圖管（垂下來的手臂在幾何上是在袖口圈外面；手臂上圈內的布料也可能是真的護臂、臂環，不能當成畫錯）。貼圖夠細、畫得對的三角形不算（照貼圖畫的邊比較圓順）
    Sz = mf.shape[0]; mR = mf[..., 2].astype(np.float32) / 255; mB = mf[..., 0].astype(np.float32) / 255; wbm = 1.05 * W_ * k
    def tex(u, v):
        x = np.clip(u * Sz - .5, 0, Sz - 1.001); y = np.clip(v * Sz - .5, 0, Sz - 1.001); x0 = x.astype(int); y0 = y.astype(int); fx = x - x0; fy = y - y0
        f = lambda M: (M[y0, x0] * (1 - fx) + M[y0, x0 + 1] * fx) * (1 - fy) + (M[y0 + 1, x0] * (1 - fx) + M[y0 + 1, x0 + 1] * fx) * fy
        return f(mR), f(mB)
    T3 = I.reshape(-1, 3).astype(int); cand = np.where(has[T3].all(1) & (np.abs(zarm[T3]).min(1) < .04 * k) & ~(qn & (zn <= zarm))[T3].any(1))[0]; badf = np.zeros(len(T3), bool); UVp = V[:, 6:8] * Sz
    for f_ in cand:
        a, b, c = T3[f_]; L = max(np.hypot(*(UVp[a] - UVp[b])), np.hypot(*(UVp[b] - UVp[c])), np.hypot(*(UVp[c] - UVp[a])))
        if L < 2: badf[f_] = True; continue
        ns = int(min(40, max(4, np.ceil(L / 1.0)))); ii, jj = np.meshgrid(np.arange(ns + 1), np.arange(ns + 1), indexing='ij'); q_ = (ii + jj) <= ns; l1 = ii[q_] / ns; l2 = jj[q_] / ns; l0 = 1 - l1 - l2
        ip = lambda X: X[a] * l0 + X[b] * l1 + X[c] * l2; z_ = ip(zarm); aw_ = ip(AW); R_, B_ = tex(ip(V[:, 6]), ip(V[:, 7]))
        body = aw_ <= .5; nearb = body & (z_ > -.02) & (z_ < wbm + .02); er = np.maximum(np.abs(R_ - np.clip(.5 + z_ / SDW, 0, 1)), np.abs(B_ - np.clip(.5 + (wbm - z_) / SDW, 0, 1)))
        wrong = body & ((R_ > .5) != (z_ > 0)) & (np.abs(z_) > .004)
        if (nearb & (er > .035)).sum() >= max(2, .04 * nearb.sum()) or wrong.sum() >= max(2, .03 * len(z_)): badf[f_] = True
    vb = np.zeros(nv, bool); vb[T3[badf].ravel()] = True
    valid = has & vb & ~(qn & (zn <= zarm)) & (onarm | agree) & (np.abs(zarm) < .05 * k); st['badf'] = [int(badf.sum()), int(len(cand))]
    enc = lambda z: np.clip(np.round(z * 1000) + 128, 1, 255)   # 每一階 1 公釐、範圍 −12.7～+12.7 公分（128＝剛好在曲線上）。不用遮罩那種 ±5 公分的編碼：夾在 5 公分的話，一片大三角形從 1 公分跨到 9 公分，內插出來滾邊的邊緣會被拉歪
    sd[has] = enc(zarm[has]); au[valid] = 1
    # 腋下補面：原本的算法
    for sg in (1, -1):
        kk = np.where(pv & ((V[:, 0] * sg) > 0))[0]
        if not len(kk): continue
        a_, v_, _ = col.arm(np.column_stack([V[kk, :3], AW[kk]]), sg, True); z_ = v_ - at_(col.A[sg][2], a_); z_ = np.where(AW[kk] > .5, np.minimum(z_, -.012), z_); sd[kk] = enc(z_)
    awb[pv] = 0; au[pv] = 1
    st.update(has=int(has.sum()), valid=int(valid.sum()), body=int((valid & ~onarm).sum()), arm=int((valid & onarm).sum()), patch=int(pv.sum()), disagree=int((geo & ~pv & ~onarm & ~(qn & (zn <= zarm)) & ~agree).sum()), badtex=int(bad.sum()), neck=int((geo & qn & (zn <= zarm)).sum()))
    st['_dbg'] = dict(col=col, V=V, AW=AW, zarm=zarm, zn=zn, qn=qn, geo=geo, valid=valid, frac=frac, pv=pv, g=g)
    return sd, awb, au, st
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for n in sys.argv[2:]:
        sd, awb, au, st = vertex_sd(n); st.pop('_dbg', None); np.stack([sd, awb, au], 1).astype(np.uint8).tofile(f'{out}/{n}.sd'); json.dump(dict(ask=st.get('ask'), acl=st.get('acl'), arf=st.get('arf')), open(f'{out}/{n}.sdj', 'w')); print(' '.join(f'{k_}={v_}' for k_, v_ in st.items()), flush=True)
