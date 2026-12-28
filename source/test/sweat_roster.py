"""Render all starters and reserves in one browser. SWEAT_SHEETS saves JPEGs."""
import asyncio
import base64
import os
from pathlib import Path

from play import G


# Render the same roster under the actual court lights for both studio
# and match material tests. Each pass differs only in the chosen uniforms.
ROSTER = r"""
  const g=__g, T=g.THREE, R=g.renderer, gl=R.getContext();
  g.newGame();
  g.S.introT=99;
  g.tick(40);
  const roster=g.roster.flat(), scene=new T.Scene(), cam=g.camera.clone();
  if(g.roster.length!==2 || g.roster.some(team=>team.length!==10))
    throw Error('Expected two ten-player teams');
  scene.background=new T.Color(0x22354c);
  scene.environment=g.scene.environment;
  for(const light of g.scene.children)if(light.isLight){
    const copy=light.clone();
    scene.add(copy);
    if(copy.target)scene.add(copy.target);
  }

  // Each row is one lineup. Keep the same expression, pose and lighting
  // across all three passes so a darkened arm cannot satisfy the cloth test.
  const W=w*5, H=h*4;
  R.setPixelRatio(1);R.setSize(W,H);R.setRenderTarget(null);
  R.shadowMap.enabled=false;
  R.setScissorTest(true);
  cam.aspect=w/h;cam.fov=24;cam.near=.05;cam.updateProjectionMatrix();
  const tiles=roster.map((p,i)=>{
    const b=p.A.body, u=b.mat.userData.u;
    scene.add(b.group);
    b.group.visible=false;
    b.lod(lod);
    for(let k=0;k<22;k++)b.L.set([0,0,0,1],4*k);
    b.root.set([0,b.c.jp[1],0]);
    b.fk();b.skin();
    p.face.update(1/60,b,null,true);
    const aim=new T.Vector3().fromArray(b.P,15).add(new T.Vector3(0,dy,.032));
    return {b,u,aim,x:i%5*w,y:H-h*(1+Math.floor(i/5))};
  });
  for(const key of ['uSweat','uSweatTime','uClothWet']){
    if(new Set(tiles.map(t=>t.u[key])).size!==roster.length)
      throw Error('Missing or shared uniform: '+key);
  }
  const images={};
  function read(skin,cloth,name){
    for(const {b,u,aim,x,y} of tiles){
      u.uSweat.value=skin;
      u.uSweatTime.value=2.5;
      u.uClothWet.value.set(cloth,cloth,cloth,cloth);
      R.setViewport(x,y,w,h);R.setScissor(x,y,w,h);
      cam.position.copy(aim).add(new T.Vector3(...view));
      cam.lookAt(aim);cam.updateMatrixWorld();
      b.group.visible=true;
      R.clear();R.render(scene,cam);
      b.group.visible=false;
    }
    const rgba=new Uint8Array(W*H*4);
    gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    if(save && name)images[name]=R.domElement.toDataURL('image/jpeg',.96).split(',')[1];
    return rgba;
  }
"""


CHECK = r"""save=>{
  const w=176, h=240, lod=0, dy=-.098, view=[.32,.015,1.48];
""" + ROSTER + r"""
  const dry=read(0,0,'dry'), skin=read(.92,0), wet=read(.92,.92,'wet');
  const rows=tiles.map(({x,y},i)=>{
    let face=0, jersey=0;
    // WebGL row zero is the bottom. Count brightening above the neck and
    // use the strongest channel drop for either red or blue fabric.
    for(let row=0;row<h;row++)for(let col=0;col<w;col++){
      const k=((y+row)*W+x+col)*4;
      if(row>=.69*h && skin[k+1]-dry[k+1]>14)face++;
      if(row<.37*h && Math.max(skin[k]-wet[k],skin[k+1]-wet[k+1],skin[k+2]-wet[k+2])>14)jersey++;
    }
    const p=roster[i];
    return {team:p.team,num:p.num,model:p.model,face,jersey};
  });
  return {rows,images};
}"""


async def main():
    sheets = os.environ.get('SWEAT_SHEETS')
    async with G(port=8920, q='manual&fast&norender&pr=1&seed=7', size=(640, 360)) as game:
        shaders = []
        game.pg.on('console', lambda m: shaders.append(m.text) if
                   m.type == 'error' and 'Shader Error' in m.text else None)
        result = await game.ev(CHECK, bool(sheets))
        assert not game.err and not shaders, (game.err, shaders)
    if sheets:
        folder = Path(sheets)
        folder.mkdir(parents=True, exist_ok=True)
        for name, data in result['images'].items():
            (folder / f'roster-{name}.jpg').write_bytes(base64.b64decode(data))
    rows = result['rows']
    for row in rows:
        print(row)
    for team in (0, 1):
        assert len({r['num'] for r in rows if r['team'] == team}) == 10
    missing = [r for r in rows if r['face'] < 30 or r['jersey'] < 100]
    assert not missing, missing
    print('20 players passed face and jersey sweat rendering')


if __name__ == '__main__':
    asyncio.run(main())
