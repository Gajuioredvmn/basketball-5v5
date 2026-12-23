# 從罰球線加速按投籃：量起跳點離籃框多遠、騰空前進多少、手臂伸直幾成、手離籃框多遠
# reach.py [背號,…|all] [按下的距離=4.3] [加速 1/0=1] [左右偏移公尺=0.8] [強制片段代號]
from play import *
REC = r'''([sid,PD,SP,LAT,TAG])=>{const g=__g,I=g.inp;g.startPractice(false);const p=window.P=g.ctrl,R=g.sigOf?g.sigOf(sid):null;p.sid=sid;p.lefty=[0,109,125].includes(sid);p.A.hand=p.lefty?0:1;const m=g.META&&g.META[sid];p.sta=1;const s=g.S.attack[0],bx=s*12.725;p.forceMake=true;if(TAG)p[/^d/.test(TAG)?'forceDK':'forceLU']=TAG;
 const D=()=>Math.hypot(bx-p.pos.x,p.pos.z);g.setPos(p,bx-s*10.5,LAT*2.0,0);g.setPos(p,bx-s*10.5,LAT*2.0,Math.atan2(bx-p.pos.x,LAT-p.pos.z));I.mag=1;I.sprintHeld=!!SP;I.b1=I.b1Down=I.b1Up=false;let i=0;const go=()=>{const tx=bx-s*PD,past=D()<PD+.05,dx=(past?bx:tx)-p.pos.x,dz=(past?0:LAT)-p.pos.z,l=Math.hypot(dx,dz)||1;I.x=dx/l;I.z=dz/l;};
 for(;i<400&&D()>PD;i++){go();g.tick(1);}const v0=Math.hypot(p.vel.x,p.vel.z);I.b1=true;I.b1Down=true;let k=0;for(;k<120&&!['layup','dunk','shoot'].includes(p.action);k++){go();g.tick(1);if(p.queue||p.appr||p.action)I.b1Down=false;}I.b1Down=false;I.b1=false;const A=p.A.an.act;if(!A)return {sid,none:1,act:p.action,k};
 const P=p.A.body.P,n={LArm:7,LHand:9,RArm:11,RHand:13},h=[0,0,0],dd=(a,b)=>Math.hypot(P[a*3]-P[b*3],P[a*3+1]-P[b*3+1],P[a*3+2]-P[b*3+2]),dr=()=>Math.hypot(P[0]-bx,P[2]),out={sid,act:A.name,kind:p.action,v0:+v0.toFixed(1),press:+PD,wait:k,mir:!!A.mir};let off=-1,rel=-1,land=-1,p0,pr,hmax=0,j=0;const F=[];
 for(let t=0;t<200;t++){g.tick(1);if(g.S.phase==='replay')g.S.replay.t=99;const an=p.A.an,ar=!!(an.act&&an.act.air)||p.dunk&&p.dunk.slam;const hd=out.kind==='dunk'?(p.dunk?p.dunk.hand:out.h):(P[n.LHand*3+1]>P[n.RHand*3+1]?0:1);if(hd!=null)out.h=hd;const S=hd?'R':'L',ex=dd(n[S+'Arm'],n[S+'Hand'])/(p.A.aA+p.A.aB),hx=P[n[S+'Hand']*3]-bx,hy=P[n[S+'Hand']*3+1],hz=P[n[S+'Hand']*3+2];
  if(off<0&&ar){off=t;p0=dr();out.off=+p0.toFixed(2);out.tOff=+((t+k)/60).toFixed(2);out.x0=P[0];out.z0=P[2];out.vh=+Math.hypot(an.vx,an.vz).toFixed(1);}
  if(off>=0)hmax=Math.max(hmax,p.jy||an.airH||0);if(rel<0&&(p.released||p.dunk&&p.dunk.slam)){rel=t;out.rel=+dr().toFixed(2);out.fly=+Math.hypot(P[0]-out.x0,P[2]-out.z0).toFixed(2);out.ext=+(ex*100).toFixed(0);out.hR=+Math.hypot(hx,hz).toFixed(2);out.hY=+(hy-3.05).toFixed(2);out.el=+((P[n[S+'Hand']*3+1]-P[n[S+'Arm']*3+1])/Math.max(.01,dd(n[S+'Arm'],n[S+'Hand']))).toFixed(2);out.airT=+((t-off)/60).toFixed(2);}
  if(rel>=0&&!ar&&land<0){land=t;out.land=+Math.hypot(P[0]-out.x0,P[2]-out.z0).toFixed(2);out.air=+((t-off)/60).toFixed(2);break;}F.push(+(ex*100).toFixed(0));}
 out.hmax=+hmax.toFixed(2);out.mx=Math.max(...F.slice(Math.max(0,off)));delete out.x0;delete out.z0;delete out.h;return out;}'''
async def main():
    a = sys.argv; ids = [3, 11, 7, 23, 34, 0, 8, 15, 20, 42, 101, 105, 109, 121, 133, 102, 110, 114, 125, 150] if len(a) < 2 or a[1] == 'all' else [int(x) for x in a[1].split(',')]; PD = float(a[2]) if len(a) > 2 else 4.3; SP = int(a[3]) if len(a) > 3 else 1; LAT = float(a[4]) if len(a) > 4 else .8; TAG = a[5] if len(a) > 5 else ''
    async with G(q='manual&fast&pr=.3&botinput', size=(500, 300)) as g:
        ks = ['sid', 'act', 'kind', 'v0', 'wait', 'tOff', 'off', 'vh', 'rel', 'fly', 'land', 'airT', 'air', 'hmax', 'ext', 'mx', 'el', 'hR', 'hY']; print(' '.join(f'{k:>6}' for k in ks)); R = []
        for n in ids: r = await g.ev(REC, [n, PD, SP, LAT, TAG]); R.append(r); print(' '.join(f'{str(r.get(k, "-")):>6}' for k in ks), flush=True)
        for k in ks[3:]:
            v = sorted(x[k] for x in R if isinstance(x.get(k), (int, float))); v and print(k, '中位', v[len(v) // 2], '最小', v[0], '最大', v[-1], end=' ; ')
        print()
asyncio.run(main())
