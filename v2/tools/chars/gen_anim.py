# 從 Meshy 動作庫取板凳、慶祝、教練、啦啦隊、吉祥物的動作（每個 3 點）
import sys, threading, time, json, os; from pipe import *
L = dict(sitA=33, sitB=354, sitC=364, sitD=304, sitE=300, sitF=299, sitG=305, sitH=358, chA=298, chB=303, chC=306, chD=59, chE=49, chF=403, chG=412, chH=35, chI=388, shrug=317, head=391, dumb=333, hip=315, breath=31, coA=308, coB=309, coC=313, coD=311, coE=56, idA=11, idB=243, idC=248, dnA=68, dnB=71, dnC=76, dnD=83, dnE=70, dnF=82, jazz=408, flip=452, fun=22, wave=28, hang=478, jhang=485, sway=415)
FEM = {'dnA', 'dnB', 'dnC', 'dnD', 'dnE', 'dnF', 'jazz', 'sway'}
def go(k, a):
    d = ids(); rig = d['ch1_rig' if k in FEM else 'p3_rig']; key = 'an_' + k
    if key not in d: t = create('animate', '--rig-task-id', rig, '--action-id', str(a)); put(key, t); d = ids()
    if not d.get(key): return print(k, 'create fail')
    f = f'anim/{k}.json'
    if not wait('animate', d[key], f): return print(k, 'fail')
    r = call('download', '--task-json', f, '--asset', 'result.animation_glb_url', '--output', f'anim/{k}.glb'); print(k, os.path.exists(f'anim/{k}.glb') and os.path.getsize(f'anim/{k}.glb'), '' if r.get('ok') else str(r)[:200], flush=True)
T = []; sem = threading.Semaphore(6)
def w(k, a):
    with sem: go(k, a)
for k, a in L.items(): t = threading.Thread(target=w, args=(k, a)); t.start(); T.append(t); time.sleep(.4)
for t in T: t.join()
