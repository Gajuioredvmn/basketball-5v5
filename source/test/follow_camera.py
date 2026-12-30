"""Exercise the persisted follow view, local input mapping and the in-game view switch."""
from play import G
from receive_low import SEED
from shot_camera import INIT, SHOT
from aishot import RESET
import asyncio,os

CHECK=r"""([lefty,side,hz])=>{
 __g.S.attack=[-side,side];
""" + RESET + """
 const C=g.camera,p=off[0];
 off.forEach((q,i)=>at(q,4,-5+2*i));
 def.forEach((q,i)=>at(q,12,-5+2*i));
 at(p,7,1.4);
 g.ctrl=p;g.giveBall(p,'pass');
 const x=lefty?innerWidth-110:110,y=innerHeight-100;
 const joy=document.querySelector('#pad');
 const fire=(name,u,v)=>joy.dispatchEvent(new PointerEvent(name,{pointerId:32,clientX:x+u,clientY:y+v,bubbles:true,button:0}));
 let min=1,err=0;
 for(const [dx,dy] of [[0,-1],[.6,.8],[-1,0],[0,1],[1,0]]){
   const dt=1/hz;
   g.CAM.cut=true;g.camStep(dt);
   const m=C.matrixWorld.elements;
   const cs=m[0],sn=m[2];
   fire('pointerdown',0,0);fire('pointermove',dx*55,dy*55);
   g.tick(1,dt);
   min=Math.min(min,g.inp.mag);
   err=Math.max(err,Math.hypot(g.inp.x-(cs*dx-sn*dy),g.inp.z-(sn*dx+cs*dy)));
   fire('pointerup',dx*55,dy*55);
   g.tick(1,dt);
 }
 const m=C.matrixWorld.elements;
 dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));g.tick(1,1/hz);
 err=Math.max(err,Math.hypot(g.inp.x-m[2],g.inp.z+m[0]));
 dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));g.tick(1,1/hz);
 return [S.phase,min,err,g.inp.mag,m[2],C.position.y];
}"""

async def main():
 os.environ['INIT']=SEED
 async with G(port=int(os.getenv('PORT','8974')),q='manual&fast&norender&pr=.75',size=(844,390)) as game:
  async def ck(css):
   await game.ev('s=>document.querySelector(s).click()',css)
  async def choose(view):
   await ck('[data-s="view"] [data-v="'+view+'"]')
   saved=await game.ev("JSON.parse(localStorage['bb5v5.settings']).view")
   assert saved==view,saved
  await ck('#setBtn')
  await choose('follow')
  for w,h in [(844,390),(740,360),(568,320),(915,412)]:
   await game.pg.set_viewport_size(dict(width=w,height=h))
   dims=await game.ev("""()=>{
    const p=document.querySelector('#setp');
    const box=x=>p.querySelector(x).getBoundingClientRect();
    return [innerWidth,innerHeight,p.clientWidth,p.scrollWidth,p.scrollHeight,box('h2').top,box('#setClose').bottom,box('[data-s=view]').y];
   }""")
   print('settings',dims)
   assert dims[2]>=dims[3] and dims[5]>=-1 and dims[6]<=h and 0<dims[7]<h,dims
  await ck('#setClose')
  await game.ev("""()=>{document.querySelector('#start').click();__g.S.introT=99}""")
  assert await game.ev(INIT)=='live'
  assert await game.ev("""()=>{const g=__g;for(let i=0;i<720&&!g.ball.holder;i++)g.tick(1);return !!g.ball.holder}""")
  for k,lefty in enumerate([0,1]):
   await ck('#pbtn')
   await ck('#setBtn2')
   await ck('[data-s="lefty"] [data-v="'+str(lefty)+'"]')
   await ck('#setClose')
   await ck('#resume')
   for side in (1,-1):
    for hz in (30,60,144,240):
     r=await game.ev(CHECK,[lefty,side,hz])
     print('joy',lefty,side,hz,r,flush=True)
     assert r[0]=='live' and r[1]>.999 and r[2]<.00001 and r[3]==0 and r[4]*side>.52,r
  await ck('#pbtn');await ck('#setBtn2');await choose('broadcast')
  await ck('#setClose');await ck('#resume')
  standard=await game.ev("""()=>{const g=__g;g.camStep();const c=g.camera;dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));g.tick(1);return [c.position.y,g.inp.x,g.inp.z]}""")
  print('restored',standard)
  assert standard[0]>5 and standard[1:]==[0,-1]
  assert not game.err,game.err

 # Boot a fresh game with the saved setting. Use the same shot fixture
 # as the broadcast camera, plus deep threes and quick corner releases.
 os.environ['INIT']=SEED+""";localStorage.setItem('bb5v5.settings',JSON.stringify({view:'follow'}));"""
 cases=[
    (7.4,2,False,True,60), (5,-2,True,True,30), (4,.6,False,True,60),
    (1,6.95,False,True,144), (1,-6.95,False,True,60), (7.5,0,False,False,60),
    (3.2,1.25,False,True,60,'hook'), (3.2,-1.25,False,True,60,'layup'),
    (10.7,-3.3,False,True,240), (7,4.1,False,True,120)
 ]
 async with G(port=int(os.getenv('PORT','8974')),q='auto&manual&fast&pr=.45&botinput&norender&seed=7&q=300',size=(844,390)) as game:
  assert await game.ev(INIT)=='live'
  assert await game.ev("()=>{__g.camStep();return __g.camera.position.y<6}")
  for side in (1,-1):
   for case in cases:
    result=await game.ev(SHOT,[side,*case])
    print('shot',side,case,result,flush=True)
    assert result['flight']>0 and result['arc']<.95 and result['edge']<.96,result
    if case[3]:
     assert result['net'] and result['post']>.6 and result['finish']<.51,result
     assert result['points']==(2 if case[0] in (3.2,4,5) else 3),result
    else:
     assert not result['points'],result
  assert not game.err,game.err

if __name__=='__main__':
 asyncio.run(main())
