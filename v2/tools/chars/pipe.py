# 全自動：等 3D 完成 → 簡化 → 綁骨架 → 下載
import subprocess, json, sys, os, time, threading
lock = threading.Lock()
def call(*a):
    out = subprocess.run(['./m.sh', *a], capture_output=True, text=True).stdout
    try: return json.loads(out)
    except Exception: return {'ok': False, 'error': out[:300]}
def ids(): 
    with lock: return json.load(open('ids.json'))
def put(k, v):
    with lock: d = json.load(open('ids.json')); d[k] = v; json.dump(d, open('ids.json', 'w'), indent=1)
def wait(res, tid, f):
    for _ in range(12):
        if os.path.exists(f): os.remove(f)
        j = call(res, 'wait', tid, '--timeout', '300', '--save-json', f); t = (j.get('result') or {}).get('task') or j.get('result') or {}
        if j.get('ok') and t.get('status') == 'SUCCEEDED': return True
        if t.get('status') in ('FAILED', 'CANCELED'): print(res, tid, t.get('status'), t.get('task_error')); return False
        time.sleep(5)
    return False
def create(res, *a):
    for _ in range(4):
        j = call(res, 'create', *a, '--async')
        if j.get('ok'): return j['result']['submission']['task_id']
        print(res, 'retry', str(j.get('error'))[:200]); time.sleep(15)
def run(n, h, poly='30000'):
    d = ids()
    if n + '_3d' not in d:
        if not wait('text-to-image', d[n + '_img'], n + '_img.json'): return print(n, 'img fail')
        t = create('image-to-3d', '--input-task-id', d[n + '_img'], '--model-type', 'standard', '--should-texture', 'true', '--enable-pbr', 'true', '--texture-resolution', '4k', '--pose-mode', 'a-pose', '--target-formats', 'glb'); put(n + '_3d', t); d = ids()
    if not wait('image-to-3d', d[n + '_3d'], n + '_3d.json'): return print(n, '3d fail')
    if n + '_rm' not in d: t = create('remesh', '--input-task-id', d[n + '_3d'], '--topology', 'triangle', '--target-polycount', poly, '--target-formats', 'glb'); put(n + '_rm', t); d = ids()
    if not wait('remesh', d[n + '_rm'], n + '_rm.json'): return print(n, 'rm fail')
    if h and n + '_rig' not in d: t = create('rigging', '--input-task-id', d[n + '_rm'], '--height-meters', str(h)); put(n + '_rig', t); d = ids()
    if h:
        if not wait('rigging', d[n + '_rig'], n + '_rig.json'): return print(n, 'rig fail')
        call('download', '--task-json', n + '_rig.json', '--asset', 'result.rigged_character_glb_url', '--output', f'glb/{n}_rig.glb')
    else: call('download', '--task-json', n + '_rm.json', '--model-format', 'glb', '--output', f'glb/{n}_rm.glb')
    print(n, 'done', flush=True)
if __name__ == '__main__':
    T = []
    for a in sys.argv[1:]:
        n, h = a.split(':'); t = threading.Thread(target=run, args=(n, float(h) if float(h) else None)); t.start(); T.append(t); time.sleep(1.5)
    for t in T: t.join()
