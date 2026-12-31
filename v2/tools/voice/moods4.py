import sys; sys.argv=['x','ACD']; sys.path[:0]=['/home/claude/work/voice','/home/claude/ext/tw']
from gen4 import *; from vx import say; m=load(); os.makedirs('md4',exist_ok=True)
M={'A':('md3/A13.wav','來了來了，他要投了喔，欸，進了耶，好準喔！'),'C':('md3/C12.wav','哇，他直接過掉兩個人耶，也太快了吧！'),'D':('md3/D03.wav','欸不是，後面有人啦，小心小心，球要掉了！')}
XT={'A':['進了進了！哇，這樣也可以喔！太扯了吧！','哇！灌下去了！天啊，他直接灌下去了啦！'],'C':['喔喔喔！直接灌下去！天啊，也太狠了吧！','哇！進了啦！我就說會進吧！太準了啦！'],'D':['哇！不會吧！這樣也可以喔！太誇張了吧！','天啊！進了進了！好厲害喔！']}
# 0＝接著往下講；1＝同一個聲音，另外用一句話描述口氣
J=[(v,i,s,k) for v in 'ACD' for i in (0,1) for k in (0,1) for s in (1,2)]; me=1 if os.fork()==0 else 0
for v,i,s,k in J[me::2]:
    f,rt=M[v]; torch.manual_seed(s*13+i); np.random.seed(s)
    kw=dict(prompt_wav_path=T+f,prompt_text=rt) if k==0 else dict(reference_wav_path=T+f); y=m.generate(target_text=('' if k==0 else '(很興奮，大聲歡呼)')+XT[v][i],inference_timesteps=10,cfg_value=2.0,max_len=60,**kw).detach().float().numpy().squeeze(); y=trim(y); sf.write(f'md4/{v}{i}{k}{s}.wav',y,SR)
if me: os._exit(0)
os.wait()
for v,i,s,k in J: y,_=sf.read(f'md4/{v}{i}{k}{s}.wav'); print(v,i,k,s,round(len(y)/SR,1),[round(a,2) if not isinstance(a,str) else a for a in check(XT[v][i],y)],flush=True)
