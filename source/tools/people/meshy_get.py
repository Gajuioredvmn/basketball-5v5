import subprocess, json, sys, os, threading
M='/home/claude/work/meshy.sh'
def one(res,key,out):
    t=json.load(open('ids.json'))[key]; os.makedirs(out,exist_ok=True); r=subprocess.run([M,'tasks','wait',t,'--timeout','900','-o',out,'--format','json','--no-update-check'],capture_output=True,text=True); 
    try: j=json.loads(r.stdout); print(key,j.get('ok'),((j.get('result') or {}).get('task') or j.get('result') or {}).get('status'),str(j.get('error'))[:200],sorted(os.listdir(out)),flush=True)
    except Exception: print(key,r.stdout[:300],r.stderr[:300],flush=True)
if __name__=='__main__':
    T=[threading.Thread(target=one,args=('',k,'dl/'+k)) for k in sys.argv[1:]]; [t.start() for t in T]; [t.join() for t in T]
