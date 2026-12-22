# 極簡 FBX 二進位讀取：只取骨架與關節動畫
import struct, zlib, numpy as np
from mo import *
def parse(path):
    b = open(path, 'rb').read(); ver = struct.unpack('<I', b[23:27])[0]; w = 8 if ver >= 7500 else 4; H = '<QQQB' if w == 8 else '<IIIB'; hl = 25 if w == 8 else 13
    def prop(o):
        t = chr(b[o]); o += 1
        if t in 'YCIFDL': f, n = dict(Y=('h', 2), C=('?', 1), I=('i', 4), F=('f', 4), D=('d', 8), L=('q', 8))[t]; return struct.unpack('<' + f, b[o:o + n])[0], o + n
        if t in 'SR': n = struct.unpack('<I', b[o:o + 4])[0]; v = b[o + 4:o + 4 + n]; return (v.decode('utf8', 'replace') if t == 'S' else v), o + 4 + n
        n, enc, cl = struct.unpack('<III', b[o:o + 12]); o += 12; raw = b[o:o + cl]; raw = zlib.decompress(raw) if enc else raw; return np.frombuffer(raw, dict(f='<f4', d='<f8', l='<i8', i='<i4', b='u1')[t], n), o + cl
    def node(o):
        end, np_, pl, nl = struct.unpack(H, b[o:o + hl]); 
        if end == 0: return None, o + hl
        name = b[o + hl:o + hl + nl].decode(); o += hl + nl; P = []; pe = o + pl
        for _ in range(np_): v, o = prop(o); P.append(v)
        o = pe; C = []
        while o < end:
            c, o = node(o)
            if c is None: break
            C.append(c)
        return (name, P, C), end
    o = 27; R = []
    while o < len(b) - 200:
        n, o = node(o)
        if n is None: break
        R.append(n)
    return R
def child(n, k): return [c for c in n[2] if c[0] == k]
def load(path):
    R = {n[0]: n for n in parse(path)}; ob = R['Objects']; M, CN, CU = {}, {}, {}
    for n in ob[2]:
        if n[0] == 'Model': M[n[1][0]] = dict(name=n[1][1].split('\0')[0].split('::')[-1], type=n[1][2], p={x[1][0]: x[1][4:] for q in child(n, 'Properties70') for x in q[2]})
        elif n[0] == 'AnimationCurveNode': CN[n[1][0]] = dict(name=n[1][1].split('\0')[0], c={}, d={x[1][0]: x[1][4:] for q in child(n, 'Properties70') for x in q[2]})
        elif n[0] == 'AnimationCurve': CU[n[1][0]] = (child(n, 'KeyTime')[0][1][0] / 46186158000.0, child(n, 'KeyValueFloat')[0][1][0].astype(float))
    par, an = {}, {}
    for c in R['Connections'][2]:
        t, a, b_ = c[1][0], c[1][1], c[1][2]
        if a in M and b_ in M: par[a] = b_
        elif a in CU and b_ in CN: CN[b_]['c'][c[1][3][-1]] = CU[a]
        elif a in CN and b_ in M and t == 'OP': an.setdefault(b_, {})[c[1][3]] = CN[a]
    return M, par, an, R
if __name__ == '__main__':
    import sys; M, par, an, R = load(sys.argv[1]); print(len(M))
    for i, m in M.items(): print(m['name'], m['type'], '<-', M[par[i]]['name'] if i in par else None, {k: v for k, v in m['p'].items() if k in ('Lcl Translation', 'Lcl Rotation', 'PreRotation', 'RotationOrder', 'Lcl Scaling')}, {k: [(q, len(c[0]), round(float(c[0][-1]), 2)) for q, c in v['c'].items()] for k, v in an.get(i, {}).items()})
    g = [n for n in R['GlobalSettings'][2] if n[0] == 'Properties70'][0]; print([(x[1][0], x[1][4:]) for x in g[2]][:14])
