"""玩家拿球時，身邊 3 公尺內有幾個防守者：區域聯防站著拿球、人盯人帶球過半場都不能一群人圍上來"""
import asyncio,json,sys,os
from play import G
JS='''async([mode,seed,diff,dfn])=>{const g=__g,S=g.S,I=g.inp;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 S.diff=diff;const D=(a,b)=>Math.hypot(a.pos.x-b.pos.x,a.pos.z-b.pos.z);let tmA=0,tm3=0,xs=0,xf=0,x2=0,far=0,f3=0,n=0,k2=0,k3=0,three=0,aban=0,maxc=0,t=0,tl=[];const sum=[0,0,0,0,0],why={};
 for(let f=0;f<60*260&&n<60*26;f++){
  const h=g.ball.holder,me=g.ctrl||g.getCtrl?.();const mine=S.phase==='live'&&h&&h.team===0&&S.fc;
  I.x=I.z=0;I.mag=0;I.sprintHeld=false;
  if(S.phase==='live'&&h&&h.team===0){const s=S.attack[0],bx=s*12.725;
    if(!S.fc){I.x=s;I.mag=1}
    else{t++;const px=h.pos.x,pz=h.pos.z;let tx=bx-s*8.2,tz=0;
      if(mode==='side')tz=4.2*Math.sin(t/55);if(mode==='circle'){tx=bx-s*(6.5+2*Math.cos(t/70));tz=4.5*Math.sin(t/70)}
      if(mode==='drive'){if(t%260<110){tx=bx-s*3.2;tz=0}}
      const dx=tx-px,dz=tz-pz,l=Math.hypot(dx,dz);if(l>.35){I.x=dx/l;I.z=dz/l;I.mag=mode==='stand'?.6:1}}
  }
  if(S.phase==='live')S.shotClock=Math.max(S.shotClock,14);
  S.defense[1]=dfn;g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
  if(!mine||!g.ball.holder||g.ball.holder.team!==0){continue}
  const H=g.ball.holder,hr=Math.hypot(H.pos.x-S.attack[0]*12.725,H.pos.z);if(hr>4.2){far++;}const L=g.teams[1].map(q=>D(q,H)).sort((a,b)=>a-b);n++;L.forEach((d,i)=>sum[i]+=d);const c=L.filter(d=>d<3).length;if(c>=2)k2++;const tm=g.teams[0].filter(q=>q!==H&&D(q,H)<3.4).length;tmA+=tm;if(c>=3){tm3+=tm;k3++;if(hr>4.2)f3++}maxc=Math.max(maxc,c);
  for(const q of g.teams[1]){const m=g.teams[0][(S.dmapB||[0,1,2,3,4])[q.idx]];if(m!==H&&D(q,H)<3&&D(m,H)>3.6){xs++;if(hr>4.2)xf++}if(m!==H&&D(q,m)>D(q,H)+.5&&D(q,H)<3.2){aban++;if(hr>4.2){const hs=S.helpRot?.[1],why2=q.closeT>0?'撲防':q.rimT>0?'籃下封阻':hs?.helper===q?'指派協防':hs?.rot===q?'輪轉':S.lowMan?.p===q?'弱側低位':S.soleH?.p===q?'唯一協防':S.back?'回防中':q.action?('動作'+q.action):q.dkeyT>1.4?'躲三秒':'一般站位';why[why2]=(why[why2]||0)+1}}}
 }
 return {mode,n,avg:sum.map(x=>+(x/Math.max(1,n)).toFixed(1)),two:+(100*k2/n).toFixed(0),three:+(100*k3/n).toFixed(0),maxc,aban:+(aban/n).toFixed(2),tmA:+(tmA/n).toFixed(2),tm3:+(tm3/Math.max(1,k3)).toFixed(2),xs:+(xs/n).toFixed(2),xf:+(xf/Math.max(1,far)).toFixed(2),out3:+(100*f3/Math.max(1,far)).toFixed(0),why,def:S.defense.slice()}}'''
async def main():
    import statistics as st
    for dfn in (sys.argv[1] if len(sys.argv)>1 else 'zone').split(','):
        for m in (sys.argv[2] if len(sys.argv)>2 else 'stand').split(','):
            R=[]
            for sd in range(int(sys.argv[3]) if len(sys.argv)>3 else 3):
                async with G(9010,(520,300),'manual&fast&pr=.3&norender&q=600&botinput') as g:
                    await g.ev("()=>{const a=__g;(a.newGame||a.start||(()=>{}))()}"); R.append(await g.ev(JS,[m,78+sd*41,1,dfn])); assert not g.err,g.err[:1]
            f=lambda k:round(st.mean(float(r[k]) for r in R),2); w={}
            for r in R:
                for k,v in r['why'].items(): w[k]=w.get(k,0)+v
            print('列',os.environ['ROOT'].split('/')[-1],dfn,m,'兩人+ %s%% 三人+ %s%%｜框遠時三人+ %s%%｜丟下遠處的人來圍 %s｜隊友在 3.4 公尺內 平均 %s、三人圍時 %s'%(f('two'),f('three'),f('out3'),f('xs'),f('tmA'),f('tm3')),dict(sorted(w.items(),key=lambda t:-t[1])[:4]),flush=True)
            if dfn=='zone' and m=='stand': assert f('two')<45 and f('three')<25,(f('two'),f('three'))
asyncio.run(main())
