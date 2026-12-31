import sys; sys.argv=['x','ACD']; sys.path[:0]=['/home/claude/work/voice','/home/claude/ext/tw']
from gen4 import *; m=load(); os.makedirs('md3',exist_ok=True)
MT={'A':['欸欸欸，他切進去了，前面沒有人，快放進去啊！','來了來了，他要投了喔，欸，進了耶，好準喔！'],'C':['欸欸欸，那個沒有人顧耶，快傳給他啊，快點啦！','哇，他直接過掉兩個人耶，也太快了吧！'],'D':['欸不是，後面有人啦，小心小心，球要掉了！','欸，又是他空在那邊，你們到底有沒有要守啊！']}
J=[(v,i,s) for v in 'ACD' for i in (0,1) for s in (1,2,3,4)]; me=1 if os.fork()==0 else 0
for v,i,s in J[me::2]:
    f,rt=REF[v+'t']; torch.manual_seed(s*13+i); np.random.seed(s); y=m.generate(target_text=MT[v][i],prompt_wav_path=T+f,prompt_text=rt,inference_timesteps=10,cfg_value=2.0,max_len=70).detach().float().numpy().squeeze(); y=trim(y); sf.write(f'md3/{v}{i}{s}.wav',y,SR)
if me: os._exit(0)
os.wait()
for v,i,s in J: y,_=sf.read(f'md3/{v}{i}{s}.wav'); print(v,i,s,round(len(y)/SR,1),[round(a,2) if not isinstance(a,str) else a for a in check(MT[v][i],y)],flush=True)
