# 手臂單格突跳（上臂、前臂指的方向一格突然轉很多、前後幾格都平順）有幾次、是哪一個步驟造成的：每個步驟對手臂方向的「貢獻」這一格跟上一格差多少
#   python3 armpop.py 秒數 種子 [門檻度=14]   環境變數：PORT、FLAGS（例如 NOCS,NOPL：關掉握法平滑／手肘轉速上限來對照）、OUT（明細 json）、SHOW、WANT
import sys, os, json, collections
from play import *
JS = r'''([T,TH,seed,FL])=>{const g=__g,S=g.S;for(const f of FL)window[f]=1;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const pr0=Object.getPrototypeOf(g.players[0].A),BN=[[7,8,'左上臂'],[8,9,'左前臂'],[11,12,'右上臂'],[12,13,'右前臂']],D2=180/Math.PI;
 const dirs=A=>{const P=A.body.P,y=A.an.root.yaw,cs=Math.cos(y),sn=Math.sin(y),o=[];for(const [i,j] of BN){const dx=P[j*3]-P[i*3],dy=P[j*3+1]-P[i*3+1],dz=P[j*3+2]-P[i*3+2],l=Math.hypot(dx,dy,dz)||1;o.push((cs*dx-sn*dz)/l,dy/l,(sn*dx+cs*dz)/l);}return o;};
 const ST=['carry','relFade','reachArms','foldArms','avoidArms','selfClear','armClear','armBack','limitArms','poleLimit','rimClear','ballFollow','ballClear'];
 const up0=pr0.update;pr0.update=function(dt){this._c={};this._cur=null;up0.call(this,dt);};
 const pr1=pr0.poleRaw;pr0.poleRaw=function(){pr1.call(this);this._cur=dirs(this);this._rawd=this._cur;};
 for(const n of ST){const f0=pr0[n];if(!f0)continue;pr0[n]=function(...a){const r=f0.apply(this,a);if(this._cur){const d=dirs(this),c=this._c[n]||(this._c[n]=new Array(12).fill(0));for(let i=0;i<12;i++)c[i]+=d[i]-this._cur[i];this._cur=d;}return r;};}
 const ang=(a,b,k)=>+(Math.acos(Math.max(-1,Math.min(1,a[k*3]*b[k*3]+a[k*3+1]*b[k*3+1]+a[k*3+2]*b[k*3+2])))*D2).toFixed(1);
 const H=new Map(),out=[];let frames=0;
 for(let i=0;i<T*60;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(S.phase==='replay'&&S.replay)S.replay.t=99;if(S.phase==='break'){const b=document.getElementById('brkBtn');b&&b.click();}if(!['live','inbound','dead','ft'].includes(S.phase)){H.clear();continue;}
  for(const p of g.players){const A=p.A,a=A.an,c=g.db.clips[a.db.cid[a.f|0]];let h=H.get(p);frames++;const dir=dirs(A),raw=A._rawd||dir;
   const st={t:+S.gameT.toFixed(2),cl:c.n,f:+(a.f-c.s).toFixed(1),m:A.mode,act:p.action||'',ov:a.ov&&a.ov.c?a.ov.c.n:'',hold:g.ball.holder===p?1:0,fly:A.bl.fly?1:0,n:p.name,an:[0,0,0,0],rw:[0,0,0,0],c:A._c||{},bm:A.bl.on?A.bl.m:'',rr:[A.reach[0]?1:0,A.reach[1]?1:0],rwt:[+A.rw[0].toFixed(2),+A.rw[1].toFixed(2)],fw:+(A.fw||0).toFixed(2),l6:[+A.last[0][6].toFixed(2),+A.last[1][6].toFixed(2)],gw:[+A.gw[0].toFixed(2),+A.gw[1].toFixed(2)],R:[0,1].map(h=>A.reach[h]?[A.reach[h].x,A.reach[h].y,A.reach[h].z,A.reach[h].w,A.reach[h].hl||0]:null),rp:[0,1].map(h=>[A.rp[h][0],A.rp[h][1],A.rp[h][2]]),bs:g.ball.state,hu:p.handsUp>0?1:0,scr:p.screening?1:0,ln:p.lane?1:0,xr:p.xreach?1:0,pr:p.pairR?1:0,bd:+Math.hypot(g.ball.pos.x-p.pos.x,g.ball.pos.z-p.pos.z).toFixed(1),jp:(()=>{const P=A.body.P,y=a.root.yaw,cs=Math.cos(y),sn=Math.sin(y),o=[];for(const j of [8,9,12,13]){const dx=P[j*3]-P[0],dy=P[j*3+1]-P[1],dz=P[j*3+2]-P[2];o.push(cs*dx-sn*dz,dy,sn*dx+cs*dz);}return o;})(),ho:[0,1].map(h=>+Math.hypot(A.ho[h][0],A.ho[h][1],A.ho[h][2]).toFixed(3)),ro:[0,1].map(h=>+Math.hypot(A.ro[h][0],A.ro[h][1],A.ro[h][2]).toFixed(3)),sid:A.sid,hw:+A.holdW.toFixed(2),blp:[A.bl.x-A.body.P[0],A.bl.y,A.bl.z-A.body.P[2]]};
   if(h&&h.ph===S.phase){for(let k=0;k<4;k++){st.an[k]=ang(dir,h.d,k);st.rw[k]=ang(raw,h.r,k);}h.L.push(st);if(h.L.length>7)h.L.shift();
    if(h.L.length===7){const m=h.L[3],pv=h.L[2];for(let k=0;k<4;k++)if(m.an[k]>TH&&Math.max(h.L[1].an[k],h.L[2].an[k],h.L[4].an[k],h.L[5].an[k])<m.an[k]*.42){const cs={};for(const n of ST){const a=m.c[n],b=pv.c[n];if(!a&&!b)continue;const x=(a?a[k*3]:0)-(b?b[k*3]:0),y=(a?a[k*3+1]:0)-(b?b[k*3+1]:0),z=(a?a[k*3+2]:0)-(b?b[k*3+2]:0);cs[n]=+(Math.hypot(x,y,z)*D2).toFixed(1);}
      out.push({b:BN[k][2],k,cs,L:h.L.map(x=>({f:x.f,cl:x.cl,m:x.m,act:x.act,ov:x.ov,hold:x.hold,fly:x.fly,an:x.an[k],rw:x.rw[k],bm:x.bm,n:x.n,t:x.t,rr:x.rr[k>>1],rwt:x.rwt[k>>1],fw:x.fw,l6:x.l6[k>>1],gw:x.gw[k>>1],R:x.R[k>>1],rp:x.rp[k>>1],bs:x.bs,hu:x.hu,scr:x.scr,ln:x.ln,xr:x.xr,pr:x.pr,bd:x.bd,el:x.jp.slice((k>>1)*6,(k>>1)*6+3),wr:x.jp.slice((k>>1)*6+3,(k>>1)*6+6),ho:x.ho[k>>1],ro:x.ro[k>>1],sid:x.sid,hw:x.hw,blp:x.blp}))});}}}
   else{h={L:[]};H.set(p,h);}h.d=dir;h.r=raw;h.ph=S.phase;}}
 return {out,frames};}'''
async def main():
    T = int(sys.argv[1]) if len(sys.argv) > 1 else 240; sd = int(sys.argv[2]) if len(sys.argv) > 2 else 22; TH = float(sys.argv[3]) if len(sys.argv) > 3 else 14
    async with G(port=int(os.environ.get('PORT', 8263)), q='auto&manual&fast&pr=.5&norender&q=300' + os.environ.get('Q', ''), size=(400, 240)) as g:
        r = await g.ev(JS, [T, TH, sd, [f for f in os.environ.get('FLAGS', '').split(',') if f]]); R = r['out']; json.dump(R, open(os.environ.get('OUT', '/tmp/swing3.json'), 'w'), ensure_ascii=False)
        print('手臂方向單格突跳 %d 次（每人每分鐘 %.2f）' % (len(R), len(R) / (r['frames'] / 3600)))
        def cause(x):
            if x['L'][3]['rw'] > x['L'][3]['an'] * .7: return '原始動作'
            if not x['cs']: return '?'
            n = max(x['cs'], key=lambda n: x['cs'][n]); return n if x['cs'][n] > x['L'][3]['an'] * .35 else '分散'
        C = collections.Counter(cause(x) for x in R); print(C.most_common())
        def kind(x):
            L = x['L']; m = L[3]; p = L[2]; fl = ''.join(str(l['fly']) for l in L)
            if m['bm'] == 'drib' and not m['act']:
                if fl[3] != fl[2] or fl[4] != fl[3]: return '運球：接球／離手那一格'
                if '1' in fl[1:4]: return '運球：球快到手'
                return '運球：球在手上'
            if m['hold'] and not L[1]['hold']: return '剛接到球'
            return m['m'] + ' ' + m['act'] + ' ' + m['bm']
        C = collections.Counter((cause(x), kind(x)) for x in R); print(C.most_common(24))
        n = int(os.environ.get('SHOW', 0)); want = os.environ.get('WANT', '')
        for x in [x for x in R if want in cause(x) + '|' + kind(x)][:n]:
            print(' ', x['b'], x['L'][3]['n'], kind(x), '| 最後', [l['an'] for l in x['L']], '| 原始', [l['rw'] for l in x['L']], '| 格', [l['cl'][:10] + ':' + str(l['f']) for l in x['L'][2:5]], '| 各步驟', x['cs'], '| reach', [l['rr'] for l in x['L'][1:5]], [l['rwt'] for l in x['L'][1:5]], 'fold', x['L'][3]['fw'], '| 握', [l['gw'] for l in x['L'][1:5]], [l['l6'] for l in x['L'][1:5]])
asyncio.run(main())
