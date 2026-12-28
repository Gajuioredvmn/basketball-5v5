# 送出 Meshy 任務並記住編號（從回應裡找任務編號；找不到就停，不重送）
import subprocess, json, re, os, sys, threading
M='/home/claude/work/meshy.sh'; lk=threading.Lock()
def create(key,res,*a):
    ids=json.load(open('ids.json')) if os.path.exists('ids.json') else {}
    if key in ids: print(key,'已經送過',ids[key]); return ids[key]
    out=subprocess.run([M,res,'create',*a,'--format','json','--no-update-check'],capture_output=True,text=True).stdout; m=re.search(r'"(?:task_id|id|result)"\s*:\s*"([0-9a-f]{8}-[0-9a-f-]{27})"',out)
    if not m: print(key,'沒有編號',re.sub(r'msy_\w+','***',out)[:500]); return None
    with lk: ids=json.load(open('ids.json')); ids[key]=m[1]; json.dump(ids,open('ids.json','w'),indent=1)
    print(key,m[1],flush=True); return m[1]
