# Meshy 文字生成動作：每行 名稱|秒數|模式|描述；已生成的不重做（只用現有點數）
import subprocess, json, os, sys, threading, time
def m(*a, t=900):
    r = subprocess.run(['npm', 'exec', '--yes', '--package=meshy-cli@0.4.0', '--', 'meshy', *a, '--output-schema', 'v1', '--format', 'json', '--no-update-check'], capture_output=True, text=True, timeout=t)
    try: return json.loads(r.stdout)
    except Exception: return dict(ok=False, raw=(r.stdout + r.stderr)[-600:])
IDS = 'ids.json'; lock = threading.Lock()
def ids(): return json.load(open(IDS)) if os.path.exists(IDS) else {}
def put(k, v):
    with lock: d = ids(); d[k] = v; json.dump(d, open(IDS, 'w'), indent=1)
def find(o, k):
    if isinstance(o, dict):
        if k in o and o[k]: return o[k]
        for v in o.values():
            r = find(v, k)
            if r: return r
    if isinstance(o, list):
        for v in o:
            r = find(v, k)
            if r: return r
def go(name, dur, mode, prompt):
    if any(os.path.exists(f'{name}.{e}') for e in ('bvh', 'fbx')): return
    d = ids()
    if name not in d:
        r = m('text-to-motion', 'create', '--prompt', prompt, '--mode', mode, '--duration', str(dur), '--async'); i = find(r, 'task_id') or find(r, 'id')
        if not i: print(name, 'FAIL', str(r)[:400], flush=True); return
        put(name, i); put(name + '_p', f'{dur}|{mode}|{prompt}'); d = ids()
    r = m('text-to-motion', 'wait', d[name], '--include-raw'); u = find(r, 'motion_url')
    if not u: print(name, 'no url', str(r)[:600], flush=True); return
    ext = find(r, 'motion_format') or ('bvh' if mode == 'swift' else 'fbx'); c = subprocess.run(['curl', '-sSL', '--fail', '-o', f'{name}.{ext}', u], capture_output=True, text=True); print(name, ext, os.path.getsize(f'{name}.{ext}') if os.path.exists(f'{name}.{ext}') else c.stderr[-300:], find(r, 'consumed_credits'), flush=True)
if __name__ == '__main__':
    L = [l.strip().split('|', 3) for l in open(sys.argv[1]) if l.strip() and l[0] != '#']; sem = threading.Semaphore(int(sys.argv[2]) if len(sys.argv) > 2 else 5); T = []
    def w(a):
        with sem:
            try: go(a[0], float(a[1]), a[2], a[3])
            except Exception as e: print(a[0], 'ERR', str(e)[:300], flush=True)
    for a in L: t = threading.Thread(target=w, args=(a,)); t.start(); T.append(t); time.sleep(.5)
    for t in T: t.join()
