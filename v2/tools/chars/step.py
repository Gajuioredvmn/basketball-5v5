# 送出 Meshy 後續步驟：image-to-3d、rigging…，並把任務編號記在 ids.json
import subprocess, json, sys, os
def call(*a):
    out = subprocess.run(['./m.sh', *a], capture_output=True, text=True).stdout
    try: return json.loads(out)
    except Exception: return {'ok': False, 'error': out[:500]}
ids = json.load(open('ids.json'))
def save(): json.dump(ids, open('ids.json', 'w'), indent=1)
cmd, name = sys.argv[1], sys.argv[2]
if cmd == '3d':
    j = call('image-to-3d', 'create', '--input-task-id', ids[name + '_img'], '--model-type', 'standard', '--should-texture', 'true', '--enable-pbr', 'true', '--texture-resolution', '4k', '--pose-mode', 'a-pose', '--target-formats', 'glb', '--async', *sys.argv[3:])
    key = name + '_3d'
elif cmd == 'rig':
    j = call('rigging', 'create', '--input-task-id', ids.get(name + '_rm', ids[name + '_3d']), '--height-meters', sys.argv[3], '--async'); key = name + '_rig'
elif cmd == 'remesh':
    j = call('remesh', 'create', '--input-task-id', ids[name + '_3d'], '--topology', 'triangle', '--target-polycount', sys.argv[3], '--target-formats', 'glb', '--async'); key = name + '_rm'
print(name, cmd, j.get('ok'), (j.get('result') or {}).get('submission', {}).get('task_id') if j.get('ok') else j.get('error'))
if j.get('ok'): ids[key] = j['result']['submission']['task_id']; save()
