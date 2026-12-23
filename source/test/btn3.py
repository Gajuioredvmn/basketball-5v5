# 三顆鍵實測（真的觸控事件）：快點球鞋＝招式、按住＝衝刺、滑到籃球＝灌籃、空中按球鞋＝拉桿、防守快點＝換人、按住＝貼防
from play import *
async def main():
    async with G(q='manual&fast&pr=.5', size=(844, 390)) as g:
        await g.ev('''()=>{window.FP={};const E=(t,id,x,y,el)=>(el||document.elementFromPoint(x,y)||document.body).dispatchEvent(new PointerEvent(t,{pointerId:id,clientX:x,clientY:y,bubbles:true,cancelable:true,pointerType:"touch",isPrimary:id===1}));window.touch=(list)=>{const now={};for(const [i,x,y] of list)now[i]=[x,y];for(const i in FP)if(!now[i]){E("pointerup",+i,FP[i][0],FP[i][1]);delete FP[i];}for(const i in now){const o=FP[i];if(!o)E("pointerdown",+i,...now[i]);else if(o[0]!==now[i][0]||o[1]!==now[i][1])E("pointermove",+i,...now[i]);FP[i]=now[i];}};}''')
        T = lambda k, p: g.ev('(p)=>touch(p)', [list(x) for x in p])
        pos = lambda i: g.ev('(i)=>{const r=document.getElementById(i).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}', i); tick = lambda n: g.ev(f'__g.tick({n})')
        st = lambda: g.ev('()=>{const p=__g.ctrl;return {a:p.action,k:p.mv?p.mv.kind:null,act:p.A.an.act?p.A.an.act.name:null,v:+Math.hypot(p.vel.x,p.vel.z).toFixed(1),spr:__g.inp.sprintHeld,cl:!!p.clutched,sty:p.dunk?p.dunk.style:null,x:+p.pos.x.toFixed(1),z:+p.pos.z.toFixed(1),n:p.num}}')
        await g.ev('__g.startPractice(false)'); await tick(60); b1, b2, b3 = await pos('b1'), None, await pos('b3'); joy = (150, 300)
        async def reset(x, z): await g.ev('([x,z])=>{const g=__g,p=g.ctrl;if(p.A.an.act)p.A.an.endAct();p.action=null;p.mv=null;g.setPos(p,x,z,Math.PI/2);g.ball.state="held";g.ball.holder=p;g.ball.shot=null;p.A.take(p.pos.x+.3,1.1,p.pos.z,"hold");p.drib=false;p.usedDrib=false}', [x, z]); await tick(30)
        # 1 快點＝換手
        await reset(4, 0); await T('touchStart', [(1, *b3)]); await tick(6); await T('touchEnd', []); await tick(3); print('快點球鞋（不推）', await st())
        # 2 推搖桿快點＝往那邊切
        await reset(4, 0); await T('touchStart', [(2, *joy)]); await T('touchMove', [(2, joy[0], joy[1] + 50)]); await tick(30); await T('touchStart', [(2, joy[0], joy[1] + 50), (1, *b3)]); await tick(6); await T('touchMove', [(2, joy[0], joy[1] + 50)]); await tick(3); await tick(16); print('往下推快點球鞋', await st()); await T('touchEnd', []); await tick(60)
        # 3 連點兩下＝轉身
        await reset(4, 0); L = []
        for i in range(2):
            await T('touchStart', [(1, *b3)]); await tick(5); await T('touchEnd', []); await tick(7); L.append((await st())['k'])
        await tick(30); L.append((await st())['k']); print('連點兩下', L); await tick(60)
        # 4 按住＝衝刺，滑到籃球＝灌籃
        await reset(3, 0); J = (2, joy[0] + 50, joy[1]); await T('touchStart', [(2, *joy)]); await T('touchMove', [J]); await tick(2); await T('touchStart', [J, (1, *b3)]); 
        for i in range(200):
            await tick(1); s = await st()
            if s['x'] > 9.3: break
        print('按住衝刺', s); await T('touchMove', [J, (1, (b1[0] + b3[0]) / 2, (b1[1] + b3[1]) / 2)]); await tick(1); await T('touchMove', [J, (1, *b1)]); await tick(3); s = await st(); print('滑到籃球', s, await g.ev('[!!__g.ctrl.appr,__g.inp.b1]'))
        for i in range(80):
            await tick(1); s = await st()
            if s['a']: break
        print('  起跳', s); await T('touchEnd', []); await tick(150)
        # 5 上籃空中按球鞋＝拉桿
        await reset(5, 3); await T('touchStart', [(2, *joy)]); J = (2, joy[0] + 45, joy[1] - 20); await T('touchMove', [J])
        for i in range(200):
            await tick(1); s = await st()
            if s['x'] > 9.6: break
        await T('touchStart', [J, (1, *b1)]); await tick(4); s = await st(); print('上籃', s)
        for i in range(60):
            await tick(1)
            if await g.ev('()=>{const a=__g.ctrl.A.an;return !!(a.act&&a.act.air)}'): break
        await T('touchMove', [J]); await tick(1); await T('touchStart', [J, (1, *b3)]); await tick(2); print('空中按球鞋', await st()); await T('touchEnd', []); await tick(120)
        # 6 防守
        await g.ev('()=>{const g=__g;g.exitSolo&&g.exitSolo();g.S.mode="game";g.newGame();g.S.introT=99;g.tick(2)}'); R = []
        for k in range(6):
            q = await g.ev('''()=>{const g=__g,S=g.S;let k=0;for(;k<60*120;k++){g.tick(1);if(S.phase==='break')document.getElementById('brkBtn').click();const h=g.ball.holder;if(S.phase==='live'&&h&&h.team===1&&!h.action&&S.fc&&Math.hypot(h.pos.x-g.ctrl.pos.x,h.pos.z-g.ctrl.pos.z)<2.6&&g.ctrl===g.guardOf(h))break;}g.hud();return [k,g.ctrl.num,g.ball.holder&&g.ball.holder.num,document.getElementById('b3t').textContent,document.getElementById('b1t').textContent,document.getElementById('b2t').textContent]}''')
            await T('touchStart', [(1, *b3)]); D = []
            for i in range(24):
                await tick(5); r = await g.ev('''()=>{const g=__g,p=g.ctrl,h=g.ball.holder;if(!h||h.team!==1||g.S.phase!=="live")return null;const bx=g.basketX(1),d=Math.hypot(h.pos.x-p.pos.x,h.pos.z-p.pos.z),dh=Math.hypot(h.pos.x-bx,h.pos.z),dp=Math.hypot(p.pos.x-bx,p.pos.z);return [+d.toFixed(2),dp<dh?1:0,p.A.mode,p.guard?1:0,+Math.hypot(p.vel.x,p.vel.z).toFixed(1)]}''')
                if not r: break
                D.append(r)
            await T('touchEnd', []); await tick(20); print('貼防', q, '格數', len(D), '平均距離', round(sum(x[0] for x in D) / max(1, len(D)), 2), '在籃框這側', sum(x[1] for x in D), [x[2:] for x in D][::4])
        for k in range(3):   # 快點換人：先把控制的人換成離球遠的
            q = await g.ev('''()=>{const g=__g,S=g.S;let k=0;for(;k<60*120;k++){g.tick(1);if(S.phase==='break')document.getElementById('brkBtn').click();const h=g.ball.holder;if(S.phase==='live'&&h&&h.team===1&&!h.action&&S.fc)break;}const d=p=>Math.hypot(p.pos.x-g.ball.pos.x,p.pos.z-g.ball.pos.z),L=g.teams[0].slice().sort((a,b)=>d(b)-d(a));g.ctrl=L[0];g.hud();return [g.ctrl.num,L[4].num,document.getElementById('b3t').textContent]}''')
            await T('touchStart', [(1, *b3)]); await tick(5); await T('touchEnd', []); await tick(2); print('快點換人', q, '→', await g.ev('__g.ctrl.num')); await tick(100)
        print(g.err[:3])
asyncio.run(main())
