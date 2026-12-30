"""按鍵測試（真的觸控事件）：手指不放開，從每一顆鍵滑到每一顆鍵，看有沒有動作、動作對不對；也測兩根手指同時按。
slidekeys.py [種子] [JSON globals]。環境變數 TOUCH=1：走 iPhone 用的觸控事件。「路徑」：straight 直線、fast 三格就到、arc 往籃球鍵那邊彎（拇指自然的弧線，會擦過中間的鍵）、short 只滑到目標邊緣外 8 像素就停"""
import json,os
from play import *
JS=r'''()=>{window.FP={};const TG={},ET=(t,id,x,y)=>{const k={pointerdown:"touchstart",pointermove:"touchmove",pointerup:"touchend"}[t];if(k==="touchstart")TG[id]=document.elementFromPoint(x,y)||document.body;const mk=(i,q)=>new Touch({identifier:+i,target:TG[i],clientX:q[0],clientY:q[1]}),me=mk(id,[x,y]),L=Object.keys(FP).filter(i=>+i!==id).map(i=>mk(i,FP[i]));if(k!=="touchend")L.push(me);TG[id].dispatchEvent(new TouchEvent(k,{bubbles:true,cancelable:true,touches:L,targetTouches:L,changedTouches:[me]}))};const E=window.TOUCHKIND?ET:(t,id,x,y)=>(document.elementFromPoint(x,y)||document.body).dispatchEvent(new PointerEvent(t,{pointerId:id,clientX:x,clientY:y,bubbles:true,cancelable:true,pointerType:"touch",isPrimary:id===1}));
window.touch=(list)=>{const now={};for(const [i,x,y] of list)now[i]=[x,y];for(const i in FP)if(!now[i]){E("pointerup",+i,FP[i][0],FP[i][1]);delete FP[i];}for(const i in now){const o=FP[i];if(!o)E("pointerdown",+i,...now[i]);else if(o[0]!==now[i][0]||o[1]!==now[i][1])E("pointermove",+i,...now[i]);FP[i]=now[i];}};
window.C=i=>{const r=document.getElementById(i).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.width/2]};
window.setup=(sit,seed)=>{const g=__g,S=g.S;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};touch([]);g.tick(2);const D=sit[0]==='D';g.resetPossession(D?1:0,'man');if(D)S.defense[0]='man';S.offCD=[99,99];S.screenCD=[99,99];const h=g.ball.holder,p=D?g.guardOf(h):h;g.setCtrl(p);S.shotClock=20;
 const n=D?30:sit==='O1'?1:35;for(let i=0;i<n;i++){S.shotClock=20;if(sit==='O2'||sit==='O3'){g.setPos;p.vel.x+=0}g.tick(1);if(D){const q=g.ball.holder;if(q&&q.team===1&&g.ctrl2()!==g.guardOf(q)&&n-i>5)g.setCtrl(g.guardOf(q))}}return D?!!(g.ball.holder&&g.ball.holder.team===1):g.ball.holder===g.ctrl2()};
window.run=(plan)=>{const W=window;/* plan: [[frame,[[id,x,y]..]]..]：每一格要放的手指；回傳發生過的動作 */const g=__g,S=g.S,p=g.ctrl2();for(const q of g.players)q.__la='';const out={acts:[],jump:0,b:[],reach:0,h0:g.ball.holder===p};let last='';const P=new Map(plan);let L=0;for(const [f] of plan)L=Math.max(L,f);const I=g.inp;
 for(let f=0;f<L+70;f++){W.__fclk=(W.__fclk||1e4)+1000/60;if(P.has(f))touch(P.get(f));const pre=[I.b1Down,I.b2Down];if(I.b1Down)out.b.push('球'+f);if(I.b2Down)out.b.push('手'+f);if(I.dashD)out.b.push('鞋'+f);if(S.phase!=='live'&&f<L-9)out.dead=1;g.tick(1);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}for(const q of new Set([p,g.ctrl2()])){const a=q.action||'';if(a!==(q.__la||'')){if(a)out.acts.push(a+'@'+f+(q===p?'':'*'));q.__la=a}}if((p.jy||0)>.12&&!out.jump)out.jump=f+1;if(g.ball.state==='pass'&&g.ball.pass&&g.ball.pass.from===p&&!out.ps){out.ps=1;out.acts.push('pass球出去@'+f)}if(p.A.an.ov&&/gst/.test(p.A.an.ov.name||p.A.an.ov.c&&p.A.an.ov.c.n||''))out.reach=1;if(f>L&&S.phase!=='live')break}touch([]);g.tick(1);return out}}'''
NM={'b1':'籃球','b2':'手掌','b3':'球鞋'}
def path(a,b,kind,c1):
    ax,ay,_=a; bx,by,br=b
    if kind=='fast': return [((ax+(bx-ax)*k),(ay+(by-ay)*k)) for k in (.4,.8,1)]
    n=9; P=[]
    if kind=='short':
        l=((ax-bx)**2+(ay-by)**2)**.5; ex,ey=bx+(ax-bx)/l*(br+8),by+(ay-by)/l*(br+8); return [(ax+(ex-ax)*i/n,ay+(ey-ay)*i/n) for i in range(1,n+1)]
    for i in range(1,n+1):
        u=i/n; x,y=ax+(bx-ax)*u,ay+(by-ay)*u
        if kind=='arc': mx,my=(ax+bx)/2,(ay+by)/2; dx,dy=c1[0]-mx,c1[1]-my; l=(dx*dx+dy*dy)**.5 or 1; w=4*u*(1-u)*45; x+=dx/l*w; y+=dy/l*w
        P.append((x,y))
    return P
async def main():
    seed=int(sys.argv[1]) if len(sys.argv)>1 else 1; NN=int(os.environ.get('N','3')); ONLY=os.environ.get('SIT','OD'); gl=json.loads(sys.argv[2]) if len(sys.argv)>2 else {}
    async with G(q='manual&fast&pr=.3&norender&clubs=0,1'+('&touchin' if os.environ.get('TOUCH') else ''),size=(844,390)) as g:
        if os.environ.get('TOUCH'): await g.ev('window.TOUCHKIND=1')
        await g.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=90000); await g.ev(JS); await g.ev('(o)=>{document.getElementById("start").click();__g.S.phase="live";Object.assign(globalThis,o)}',gl); await g.ev('__g.tick(5)')
        c={i:await g.ev('(i)=>C(i)',i) for i in NM}; bad=0
        want={'D':{'b1':lambda r:any(a.split('@')[0] in('block','rebound') for a in r['acts']) or r['jump'],'b2':lambda r:any(a.startswith(('steal','dive')) for a in r['acts'])},'O':{'b1':lambda r:any(a.split('@')[0] in('shoot','layup','dunk') for a in r['acts']),'b2':lambda r:any(a.startswith('pass') for a in r['acts'])}}
        for sit,nm in [x for x in (('O1','進攻'),('D1','防守')) if x[0][0] in ONLY]:
            for a,b in (('b1','b2'),('b2','b1'),('b3','b1'),('b3','b2'),('b1','b3'),('b2','b3')):
                for kind in ('straight','fast','arc','short'):
                    ok=0; n=NN; ex=[]
                    for k in range(NN):
                        if not await g.ev('([s,k])=>setup(s,k)',[sit,seed*50+k]): n-=1; continue
                        hold=14; P=[(0,[[1,c[a][0],c[a][1]]])]; Q=path(c[a],c[b],kind,c['b1'])
                        for i,(x,y) in enumerate(Q): P.append((hold+i,[[1,x,y]]))
                        P.append((hold+len(Q)+10,[]))
                        r=await g.ev('(p)=>run(p)',P); f0=hold; acts=[x for x in r['acts'] if int(x.split('@')[1].strip('*'))>=hold-1]
                        if b=='b3': good=any(x.startswith('鞋') and int(x[1:])>=hold for x in r['b'])
                        else: good=want[sit[0]][b]({**r,'acts':acts,'jump':r['jump'] if a!='b1' else 0})
                        if r.get('dead'): n-=1; continue   # 抄球抄到犯規，比賽停了：不算
                        wrong=(sit[0]=='D' and a=='b3' and b=='b2' and r['jump'])
                        ok+=good and not wrong
                        if not good or wrong: ex.append((r['b'],r['acts'],'跳' if r['jump'] else ''))
                    if ok<n: bad+=1
                    print(f"{nm} {NM[a]}→{NM[b]} {kind:8s} {ok}/{n}",ex[:2] if ex else '')
        for sit,nm,b in (('D1','防守 按住球鞋再用另一指按手掌','b2'),('D1','防守 按住球鞋再用另一指按籃球','b1'),('O1','進攻 按住球鞋再用另一指按手掌','b2'),('O1','進攻 按住球鞋再用另一指按籃球','b1')):
            if sit[0] not in ONLY: continue
            ok=0; n=NN; ex=[]
            for k in range(NN):
                if not await g.ev('([s,k])=>setup(s,k)',[sit,seed*50+20+k]): n-=1; continue
                s3=[1,c['b3'][0],c['b3'][1]]; r=await g.ev('(p)=>run(p)',[(0,[s3]),(20,[s3,[2,c[b][0],c[b][1]]]),(28,[s3]),(40,[])]); good=want[sit[0]][b](r); wrong=sit=='D1' and b=='b2' and r['jump']; ok+=good and not wrong
                if not good or wrong: ex.append((r['b'],r['acts'],r['jump']))
            if ok<n: bad+=1
            print(nm,f'{ok}/{n}',ex[:2] if ex else '')
        print('不合格的組合',bad,'錯誤',g.err[:2])
if __name__=='__main__': asyncio.run(main())
