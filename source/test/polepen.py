# 手肘轉速上限有沒有把手臂轉進身體裡：每格在它前後各量一次手臂插進身體的深度   python3 polepen.py 秒數 種子
import sys, os, json, collections
from play import *
JS = r'''([T,seed])=>{const g=__g,S=g.S;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const pr=Object.getPrototypeOf(g.players[0].A),pl0=pr.poleLimit,ac0=pr.armClear,pts=[[0,0,.043],[1,.28,.040],[1,.55,.036],[1,.82,.030],[2,.72,.047]];
 const dep=(A,h)=>{const b=A.body,P=b.P,k=A.k,w=h?13:9,e=w-1,s2=w-2;let worst=0;for(const [m,t,r] of pts){let x,y,z;if(m===0){x=P[e*3];y=P[e*3+1];z=P[e*3+2];}else if(m===1){x=P[e*3]+(P[w*3]-P[e*3])*t;y=P[e*3+1]+(P[w*3+1]-P[e*3+1])*t;z=P[e*3+2]+(P[w*3+2]-P[e*3+2])*t;}else{x=P[s2*3]+(P[e*3]-P[s2*3])*t;y=P[s2*3+1]+(P[e*3+1]-P[s2*3+1])*t;z=P[s2*3+2]+(P[e*3+2]-P[s2*3+2])*t;}const d=g.depth(A.S,b,x,y,z,r*k,m===2?[0,1,2]:[0,1,2,3,4,5,6,7,10,11]);if(d>worst)worst=d;}return worst;};
 pr.poleLimit=function(dt,fr){const b=[dep(this,0),dep(this,1)],e0=[this.body.P[24],this.body.P[25],this.body.P[26],this.body.P[36],this.body.P[37],this.body.P[38]];pl0.call(this,dt,fr);const P=this.body.P;this._plD=[dep(this,0)-b[0],dep(this,1)-b[1]];this._plB=b;this._plM=[Math.hypot(P[24]-e0[0],P[25]-e0[1],P[26]-e0[2]),Math.hypot(P[36]-e0[3],P[37]-e0[4],P[38]-e0[5])];};
 pr.armClear=function(dt){ac0.call(this,dt);this._acD=[dep(this,0),dep(this,1)];};
 const C={},EX=[];let n=0;
 for(let i=0;i<T*60;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(S.phase==='break'){const b=document.getElementById('brkBtn');b&&b.click();}
  for(const p of g.players){const A=p.A;if(!A._plD)continue;for(let h=0;h<2;h++){n++;const moved=A._plM[h]>.004;const nm=(A.an.ov&&A.an.ov.w>.4?'ov':A.an.act?'act':'~'+A.mode)+(A.bl.on?'*':'');const k=nm+'|'+(moved?'有修':'沒修');const c=C[k]||(C[k]={n:0,worse:0,endbad:0,sum:0});c.n++;if(A._plD[h]>.01)c.worse++;if(A._acD&&A._acD[h]>.02){c.endbad++;}c.sum+=A._plD[h];
    if(moved&&A._plD[h]>.03&&EX.length<30)EX.push([nm,p.name,h,+A._plB[h].toFixed(3),+A._plD[h].toFixed(3),+(A._acD?A._acD[h]:0).toFixed(3),+A._plM[h].toFixed(3),A.reach[h]?1:0,+A.rw[h].toFixed(2),+Math.hypot(A.hv[h][0],A.hv[h][1],A.hv[h][2]).toFixed(3),A.av?+Math.hypot(A.av[h][0],A.av[h][1],A.av[h][2]).toFixed(3):0,+(A.fw||0).toFixed(2),A.ac?+A.ac[h].a.toFixed(2):0,A.an.ov?A.an.ov.name:'',A.an.act?A.an.act.name:'',g.db.clips[g.db.cid[A.an.f|0]].n,S.phase]);}}}
 return {C,EX,n};}'''
async def main():
    async with G(port=int(os.environ.get('PORT', 8298)), q='auto&manual&fast&pr=.5&norender&q=300', size=(400, 240)) as g:
        R = await g.ev(JS, [int(sys.argv[1]), int(sys.argv[2])])
        print('狀態|上限有沒有修  格數  修完更深(>1cm)  最後仍插進>2cm  平均變化mm')
        for k, c in sorted(R['C'].items(), key=lambda x: -x[1]['n'])[:30]: print('%-18s %7d %6d %6d  %+.2f' % (k, c['n'], c['worse'], c['endbad'], c['sum'] / c['n'] * 1000))
        print('例子：狀態 人 手 修前深度 上限造成的變化 最後深度 手肘被移動 伸手 rw 避身體 避人 抱胸 armClear角 ov act 片段 階段')
        for x in R['EX']: print('  ', x)
asyncio.run(main())
