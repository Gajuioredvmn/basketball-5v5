# 20 人 × 每種上籃 × 不同角度距離：出手後球路乾不乾淨、有沒有真的進   laygrid.py [代號,…=lA,lB,lC,lR,lP] [make=1]
from play import *; import collections
JS = r'''([sid,tag,PD,LAT,MK,SP])=>{const g=__g,I=g.inp;g.startPractice(false);const p=g.ctrl;p.sid=sid;p.lefty=[0,109,125].includes(sid);p.A.hand=p.lefty?0:1;p.canDunk=false;p.sta=1;const s=g.S.attack[0],bx=s*12.725,rv=tag==='lR',st=tag==='lP',D=()=>Math.hypot(bx-p.pos.x,p.pos.z);window.__lay=[];window.__shots=[];
 const x0=st?bx-s*1.5:rv?bx-s*2.2:bx-s*8,z0=st?LAT*.45:rv?LAT*3+Math.sign(LAT)*2.5:LAT*2;g.setPos(p,x0,z0,0);g.setPos(p,x0,z0,Math.atan2(bx-p.pos.x,-p.pos.z));p.forceMake=!!MK;if(!st)p.forceLU=tag;I.mag=st?0:1;I.sprintHeld=!!SP;I.b1=I.b1Down=I.b1Up=false;const go=()=>{const dx=bx-(rv?s*.4:0)-p.pos.x,dz=(rv?-Math.sign(LAT)*.6:0)-p.pos.z,l=Math.hypot(dx,dz)||1;if(!st){I.x=dx/l;I.z=dz/l;}};
 for(let i=0;i<300&&(st?i<25:D()>PD);i++){go();g.tick(1);}I.b1=I.b1Down=true;for(let k=0;k<120&&!['layup','dunk','shoot'].includes(p.action);k++){go();g.tick(1);if(p.queue||p.appr||p.action)I.b1Down=false;}I.b1=I.b1Down=false;const act=p.A.an.act&&p.A.an.act.name;let hit=null,inn=0,py=0;const B=g.ball;
 for(let t=0;t<260;t++){g.tick(1);if(g.S.phase==='replay')g.S.replay.t=99;if(__shots.length&&B.rimTouched&&!hit&&__shots[0].res!=='in')hit=[+B.pos.y.toFixed(2),+B.vel.y.toFixed(1)];if(__shots.length&&py>=3.048&&B.pos.y<3.048&&Math.hypot(B.pos.x-bx,B.pos.z)<.2)inn=1;py=B.pos.y;if(__shots.length&&(inn||B.pos.y<1.6&&t>20))break;}const x=__shots[0];if(!x)return {sid,tag,act,none:1};return {sid,tag,PD,LAT,act,h:x.h,y:x.y,ok:__lay.length?__lay[0][0]:null,cl:__lay.length?__lay[0][1]:null,hit,res:inn?'in':null};}'''
async def main():
    tags = (sys.argv[1] if len(sys.argv) > 1 else 'lA,lB,lC,lR,lP').split(','); mk = int(sys.argv[2]) if len(sys.argv) > 2 else 1; ids = [3, 11, 7, 23, 34, 0, 8, 15, 20, 42, 101, 105, 109, 121, 133, 102, 110, 114, 125, 150]
    async with G(q='manual&fast&pr=.3&botinput&norender', size=(200, 150)) as g:
        for t in tags:
            R = []
            for n in ids:
                for lat in (-2.2, -.7, .7, 2.2):
                    for pd, sp in ((3.0, 0), (4.4, 1)):
                        if t == 'lP' and pd > 3: continue
                        R.append(await g.ev(JS, [n, t, pd, lat, mk, sp]))
            S = [r for r in R if not r.get('none')]; bad = [r for r in S if r['ok'] is False]; ms = [r for r in S if (r['res'] == 'in') != bool(mk)]; ys = sorted(r['y'] for r in S); hs = sorted(r['h'] for r in S)
            print(t, '次', len(S), '沒出手', len(R) - len(S), '沒有乾淨球路', len(bad), '結果不符', len(ms), '出手高 中位', ys[len(ys) // 2], '最低', ys[0], '離框 中位', hs[len(hs) // 2], '最近', hs[0], '實際片段', dict(collections.Counter((r['act'] or '')[:2] for r in S)), flush=True)
            print('   沒路', [(r['act'], r['PD'], r['LAT'], r['h'], r['y'], r['cl'], r['res']) for r in bad][:14]); print('   太近(<33cm)', [(r['act'], r['PD'], r['LAT'], r['h'], r['y'], r['cl'], r['res']) for r in S if r['h'] < .33][:16]); print('   不符', [(r['act'], r['PD'], r['LAT'], r['h'], r['y'], r['cl'], r['hit'], r['res']) for r in ms][:14])
        print(g.err[:2])
asyncio.run(main())
