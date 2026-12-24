# 投籃關鍵瞬間對照：每位球員一列——收球最低、舉球途中、出手前（定點）、手伸直出手、出手後、跟隨定住；側面＋正面
# shotkeys.py out.jpg 招牌代號,代號…（背號；高雄隊＋100） [u=6.5] [v=1] [類型 j|p|h…＝定點/急停/罰球，只有 j 用按鍵觸發] ；DIST、LY 環境變數調鏡頭；側面鏡頭預設在投籃手那一側（左撇子自動換邊），SIDE=1/-1 可以指定
import os; from play import *
import base64
OFFS = [-12, -8, -5, -3, -1, 1, 3, 7]
async def main():
    a = sys.argv; out = a[1]; ids = [int(x) for x in a[2].split(',')]; u = float(a[3]) if len(a) > 3 else 6.5; v = float(a[4]) if len(a) > 4 else 1; ims = []
    async with G(port=8455, q='manual&fast&pr=1&botinput&noblur', size=(360, 430)) as g:
        await g.ev('__g.startPractice(false)'); await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub,#score,#chud").forEach(e=>e.style.visibility="hidden")')
        for sid in ids:
            r = await g.ev('''([u,v,sid,OFFS])=>{const g=__g,T=g.THREE,p=g.ctrl,I=g.inp;p.sid=sid;const tx=12.725-u;p.facing=Math.atan2(u,-v);g.setPos(p,tx,v,p.facing);g.ball.state='held';g.ball.holder=p;p.A.take(p.pos.x+.2,1.1,p.pos.z,'hold');p.drib=false;p.usedDrib=false;p.released=false;p.sh=null;I.mag=0;I.b1=false;for(let i=0;i<50;i++)g.tick(1);I.b1=true;I.b1Down=true;let k=0;for(;k<40&&!p.sh;k++)g.tick(1);
              const out=[],info=[p.A.an.act&&p.A.an.act.name];let pend=OFFS.slice();const c=g.camera.clone();c.fov=30;c.aspect=360/430;c.updateProjectionMatrix();
              for(let t=0;t<260&&pend.length;t++){if(p.sh&&p.sh.up==null&&p.sh.t>=p.sh.T&&I.b1){I.b1=false;I.b1Up=true;}g.tick(1);const A=p.A.an.act;if(!A||A.ev.rel==null)break;const fr=p.A.an.f-A.ev.rel;if(fr>=pend[0]){pend.shift();g.render(1/60);const f=p.facing,fx=Math.sin(f),fz=Math.cos(f);const sd=SIDE||([0,109,125].includes(sid)?1:-1);for(const d of [[fz*DIST*sd,0,-fx*DIST*sd],[fx*DIST,0,fz*DIST]]){c.position.set(p.pos.x+d[0],LY+.1,p.pos.z+d[2]);c.up.set(0,1,0);c.lookAt(p.pos.x,LY,p.pos.z);c.updateMatrixWorld();g.stage.render(c);out.push(g.renderer.domElement.toDataURL('image/jpeg',.9));}info.push(+fr.toFixed(1));}}
              for(let i=0;i<120;i++)g.tick(1);return [out,info];}'''.replace('DIST', os.environ.get('DIST', '3.0')).replace('LY', os.environ.get('LY', '1.8')).replace('SIDE', os.environ.get('SIDE', '0')), [u, v, sid, OFFS])
            print(sid, r[1]); row = [Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB') for d in r[0]]
            while len(row) < len(OFFS) * 2: row.append(Image.new('RGB', (360, 430)))
            ims += row[0::2] + row[1::2]
        if g.err: print(g.err[:3])
    grid(ims, len(OFFS), out, 88)
asyncio.run(main())
