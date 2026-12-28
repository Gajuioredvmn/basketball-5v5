"""模擬一個有固定習慣的玩家（用真的按鍵輸入），看電腦的防守擋不擋得住、記不記得他的習慣。
用法：user_habit.py <每種習慣幾回合> <亂數> [習慣,…] [選項 JSON]。習慣：right／left＝永遠往同一側切、both＝左右隨機、three＝固定走到同一個點投三分、mix＝什麼都來
每種習慣前三分之一是「剛開打」，後三分之二是「打久了」；記得住的防守，後面的期望得分要比較低，沒有習慣的人（both、mix）不該被多扣"""
import asyncio,json,sys,statistics as st
from play import G
JS='''([N,seed,habit,opt])=>{const g=__g,S=g.S,b=g.ball,I=g.inp;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};Object.assign(globalThis,opt.globals||{});if(opt.scw)Object.assign(g.SCW,opt.scw);const RS=()=>{if(!opt.rand)return null;const o={};for(const k in opt.rand){const a=opt.rand[k];o[k]=a[Math.floor(rnd()*a.length)]}Object.assign(g.SCW,o);return o};
 const out=[];let own=seed*7+3;const rnd=()=>{own=(own*16807)%2147483647;return own/2147483647};S.diff=opt.diff??1;
 for(let n=0;n<N;n++){const sw=RS();g.resetPossession(0,opt.df||'man',null);const p=g.teams[0][0];
  g.setCtrl(p);S.shotClock=20;S.next=null;const s=S.attack[0],bx=s*12.725,mode=habit==='mix'?['right','left','three','three2','pass'][Math.floor(rnd()*5)]:habit,side=mode==='right'?1:mode==='left'?-1:rnd()<.5?1:-1;
  const rec={n,sw,mode,side,ev:0,k:null,d:null,cd:null,to:0};let nS=(window.__shots||[]).length,sr=null,t=0,st0=0,fired=0,s0=S.score[0],wait=.5+rnd()*.7,press=0;const spot={x:bx-s*5.2,z:side*0+(-s)*5.9};if(mode==='three2')spot.z*=-1;
  I.x=I.z=I.mag=0;I.b1=I.b2=false;I.sprintHeld=false;
  for(let f=0;f<60*16;f++){t+=1/60;I.b1Down=I.b1Up=I.b2Down=false;const mine=b.holder===p;I.x=I.z=I.mag=0;I.sprintHeld=false;
   if(mine){const D=Math.hypot(p.pos.x-bx,p.pos.z);let tx=bx-s*1.1,tz=0,go=t>wait;
    if(mode.startsWith('three')){tx=spot.x;tz=spot.z;const cd=Math.min(...g.teams[1].map(q=>Math.hypot(q.pos.x-p.pos.x,q.pos.z-p.pos.z)));if(!fired&&go&&Math.hypot(tx-p.pos.x,tz-p.pos.z)<.7&&(cd>1.7||t>5)||t>9&&!fired){fired=1;I.b1Down=true;I.b1=true;press=t}}
    else if(mode==='pass'){if(go&&!fired&&t>wait+.6){fired=1;I.b2Down=true}}
    else{/* 先往旁邊一步，再直直往籃下 */const lat=-s*side;if(D>6.2){tx=p.pos.x+s*2.2;tz=p.pos.z+lat*2.4*(Math.sign(-p.pos.z*lat)>0?1.2:1);if(Math.abs(tz)>5.5)tz=Math.sign(tz)*3}else{tz=lat*Math.max(0,(D-2)*.45)}I.sprintHeld=go;if(!fired&&(D<3||t>8)){fired=1;I.b1Down=true;I.b1=true;press=t}}
    const dx=tx-p.pos.x,dz=tz-p.pos.z,l=Math.hypot(dx,dz)||1;if(go&&l>.35&&!fired){I.x=dx/l;I.z=dz/l;I.mag=1}else if(go&&fired&&!mode.startsWith('three')&&l>.35){I.x=dx/l;I.z=dz/l;I.mag=1}}
   if(I.b1&&p.sh&&p.sh.R>0&&p.sh.t>=p.sh.T+(((n*37)%11)-5)*.018){I.b1=false;I.b1Up=true}else if(I.b1&&t-press>1.6){I.b1=false;I.b1Up=true}
   g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
   const W=window.__shots||[];if(W.length>nS){nS=W.length;const w=W[nS-1];if(w.team===0&&!sr){sr=w;rec.ev=w.p*(w.three?3:2);rec.k=w.k;const q=b.shot&&b.shot.shooter||p;rec.d=+Math.hypot(q.pos.x-bx,q.pos.z).toFixed(1);rec.cd=+Math.min(...g.teams[1].map(o=>Math.hypot(o.pos.x-q.pos.x,o.pos.z-q.pos.z))).toFixed(2);rec.me=q===p?1:0;rec.sec=+t.toFixed(1)}}
   const F=S.pendingFT||S.ft;if(F&&F.shooter&&F.shooter.team===0){const pm=sr?sr.p:0;rec.ev=pm*((sr&&sr.three?3:2)+.75)+(1-pm)*F.n*.75;rec.ft=1;break}
   if(S.score[0]>s0||S.phase!=='live')break;if(b.holder&&b.holder.team===1){rec.to=sr?0:1;break}if(mode==='pass'&&fired&&!sr&&t>9)break}
  if(sr&&/bl/i.test(sr.res||'')){rec.ev=0;rec.bl=1}I.b1=false;out.push(rec)}
 return out}'''
def line(L):
    e=[x['ev'] for x in L]; sh=[x for x in L if x['d'] is not None]
    return f"{len(L):4d} 回合 期望 {st.mean(e):.3f} ±{st.pstdev(e)/len(e)**.5:.3f}｜失誤 {100*sum(x['to'] for x in L)/len(L):.0f}% 犯規 {100*sum(x.get('ft',0) for x in L)/len(L):.0f}% 被蓋 {100*sum(x.get('bl',0) for x in L)/len(L):.0f}%｜籃下 {100*sum(x['d']<2.6 for x in sh)/max(1,len(sh)):.0f}%｜出手時防守 {st.mean(x['cd'] for x in sh) if sh else 0:.2f} 公尺"
async def main():
    N,seed=int(sys.argv[1]),int(sys.argv[2]); H=(sys.argv[3] if len(sys.argv)>3 and sys.argv[3] else 'right,both,three,mix').split(','); opt=json.loads(sys.argv[4]) if len(sys.argv)>4 else {}; out=sys.argv[5] if len(sys.argv)>5 else None
    async with G(9170+seed%30,(520,300),'manual&botinput&fast&pr=.3&norender&q=900') as g:
        await g.ev("()=>{__g.tick(60,1/60)}")
        await g.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=60000)
        for h in H:
            await g.ev("()=>{const g=__g;g.scoutReset&&g.scoutReset()}"); L=[]
            for i in range(0,N,30):
                L+=[dict(x,n=x['n']+i,h=h) for x in await g.ev(JS,[min(30,N-i),seed*1000+i,h,opt])]; assert not g.err,g.err[:2]
            c=N//3; print(h.ljust(6),'剛開打',line([x for x in L if x['n']<c]),'\n      ','打久了',line([x for x in L if x['n']>=c]),flush=True)
            print('       記住的習慣',await g.ev("()=>{const R=__g.scoutRead&&__g.scoutRead(__g.ctrl2());return R&&JSON.stringify(R,(k,v)=>typeof v==='number'?+v.toFixed(2):v)}"))
            if out: open(out,'a').write('\n'.join(map(json.dumps,L))+'\n')
if __name__=='__main__': asyncio.run(main())
