# 貼防畫面：控制的人按住球鞋，看有沒有擋在前面   python3 hug.py out.jpg [種子] [搖桿也推]
from play import *
async def main():
    ims = []; out = sys.argv[1]; sd = sys.argv[2] if len(sys.argv) > 2 else '4'
    async with G(q='manual&fast&pr=1.5&botinput&seed=' + sd, size=(844, 390)) as g:
        await g.ev('()=>{const g=__g;g.newGame();g.S.introT=99;g.tick(2)}'); I = []
        for k in range(3):
            await g.ev('''()=>{const g=__g,S=g.S;g.inp.sprintHeld=false;let k=0;for(;k<60*120;k++){g.tick(1);if(S.phase==='break')document.getElementById('brkBtn').click();const h=g.ball.holder;if(S.phase==='live'&&h&&h.team===1&&!h.action&&S.fc&&g.ctrl===g.guardOf(h)&&Math.hypot(h.pos.x-g.ctrl.pos.x,h.pos.z-g.ctrl.pos.z)<2.4)break;}for(let i=0;i<40;i++){g.updateCamera(1/60);}g.inp.sprintHeld=true;}''')
            for i in range(10):
                r = await g.ev('''()=>{const g=__g;for(let i=0;i<9;i++){g.tick(1);g.updateCamera(1/60);}g.render(1/60);const p=g.ctrl,h=g.ball.holder||p,v=new g.THREE.Vector3((p.pos.x+h.pos.x)/2,.9,(p.pos.z+h.pos.z)/2).project(g.camera);return [(v.x+1)/2*844,(1-v.y)/2*390,p.A.mode,+Math.hypot(p.vel.x,p.vel.z).toFixed(1),+Math.hypot(h.pos.x-p.pos.x,h.pos.z-p.pos.z).toFixed(2)]}'''); im = await g.shot(q=92); s = im.size[0] / 844; x, y = r[0] * s, r[1] * s; ims.append(im.crop((int(x - 95 * s), int(y - 80 * s), int(x + 95 * s), int(y + 80 * s))).resize((285, 240), Image.LANCZOS)); I.append(r[2:])
            print(I[-10:])
        grid(ims, 10, out, 90)
asyncio.run(main())
