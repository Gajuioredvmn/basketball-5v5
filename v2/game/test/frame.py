# 轉播鏡頭取景：球在各處時，場地近側邊線、球員腳與頭、籃板上緣的投影位置
from play import *
async def main():
    for size in ((844, 390), (1170, 540), (740, 360)):
        async with G(port=8150+size[0]%90, q='manual&fast&pr=1&botinput', size=size) as g:
            await g.ev('__g.startPractice(false)')
            print(size, await g.ev('''()=>{const g=__g,p=g.ctrl,c=g.camera,V=(x,y,z)=>{const v=p.pos.clone().set(x,y,z).project(c);return [+v.x.toFixed(2),+v.y.toFixed(2)]};const R=[];g.S.phase='live';g.S.mode='game';g.S.fc=true;g.S.poss=0;for(const [u,v] of [[1.5,7.2],[7.8,0],[1.5,-7.2],[6,6],[4,0]]){p.pos.set(12.725-u,0,v);g.ball.state='held';g.ball.holder=p;g.CAM.cut=true;g.updateCamera(1/60);for(let i=0;i<200;i++)g.updateCamera(1/60);c.updateMatrixWorld();R.push({u,v,feet:V(p.pos.x,0,v),head:V(p.pos.x,2,v),board:V(12.8,3.95,0),nearline:V(p.pos.x,0,7.62),far:V(p.pos.x,0,-7.62)});}return R}'''))
asyncio.run(main())
