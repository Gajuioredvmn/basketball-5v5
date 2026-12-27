"""Exercise the actual presenter materials, eyelids and jaw at portrait distance."""
import asyncio
import base64
import os
from pathlib import Path

from play import G


CHECK = r"""save=>{
  const g=__g, T=g.THREE, R=g.renderer, gl=R.getContext();
  g.newGame();
  g.S.introT=99;
  g.tick(38);
  const scene=new T.Scene(), cam=g.camera.clone(), W=464, H=512;
  scene.background=new T.Color(0x253748);
  scene.environment=g.scene.environment;
  for(const light of g.scene.children)if(light.isLight){
    const l=light.clone();
    l.castShadow=false;
    scene.add(l);
    if(l.target)scene.add(l.target);
  }
  R.setPixelRatio(1);R.setSize(W,H);R.setRenderTarget(null);
  R.autoClear=true;R.shadowMap.enabled=false;
  cam.near=.04;cam.aspect=W/H;cam.fov=24;cam.updateProjectionMatrix();
  const images={}, stats=[];
  function render(name){
    R.clear();R.render(scene,cam);
    const raw=new Uint8Array(W*H*4);
    gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,raw);
    if(save && name)images[name]=R.domElement.toDataURL('image/jpeg',.962).split(',')[1];
    return raw;
  }
  // Restrict the counts to the upper and lower face respectively. Speech
  // can also move the neck, which alone should not pass the mouth check.
  function changed(a,b,from,to){
    let n=0;
    for(let y=from;y<to;y++)for(let x=91;x<336;x++){
      const i=((H-1-y)*W+x)*4;
      if(Math.abs(a[i+1]-b[i+1])>12)n++;
    }
    return n;
  }
  const players=save?g.roster[0].filter(p=>p.num===7||p.num===34):[];
  for(const p of [...g.crew,...players]){
    const b=p.A.body, u=b.mat.userData.u, f=p.face;
    scene.add(b.group);
    b.group.visible=true;b.lod(0);
    for(let k=0;k<22;k++)b.L.set([0,0,0,1],4*k);
    b.root.set([0,b.c.jp[1],0]);
    b.fk();b.skin();
    f.ev=null;f.base='calm';f.on=false;f.amt=1;f.v.fill(0);f.bk=40;f.bt=4;
    f.update(1/60,b,null,true);
    const c=new T.Vector3().fromArray(b.P,15).add(new T.Vector3(0,.082,.025));
    const d=.39/(2*Math.tan(Math.PI/15));
    cam.position.copy(c).add(new T.Vector3(d*Math.sin(.285),.015,d*Math.cos(.285)));
    cam.lookAt(c);cam.updateMatrixWorld();
    const e=u.uE.value;
    e[2].x=0;
    if(g.crew.includes(p)){
      if(!b.mat.defines.PRESENTER || u.uSweat.value!==0 || e[5].w<.5)
        throw Error('Expected dry expressive presenter '+p.model);
      const neutral=render(p.model);
      const x=e[0].x,y=e[0].y;
      e[0].x=e[0].y=1;
      const blink=render();
      e[0].x=x;e[0].y=y;e[2].x=.27;
      const speech=render(p.model==='ca3'?'talk':null);
      stats.push({model:p.model,eyes:changed(neutral,blink,135,258),
                  mouth:changed(neutral,speech,263,352)});
    }else{
      u.uSweat.value=0;
      render(p.model);
      u.uSweat.value=.91;u.uSweatTime.value=24.69;
      render(p.model+'-wet');
    }
    b.group.visible=false;
  }
  return {images,stats};
}"""


async def main():
    out = os.environ.get('PORTRAIT_SHEETS')
    async with G(port=8962, q='manual&fast&norender&pr=1&seed=7', size=(850, 426)) as game:
        errors = []
        game.pg.on('console', lambda m: errors.append(m.text) if
                   m.type == 'error' and 'Shader Error' in m.text else None)
        result = await game.ev(CHECK, bool(out))
        assert not game.err and not errors, (game.err, errors)
    if out:
        path = Path(out)
        path.mkdir(parents=True, exist_ok=True)
        for key, data in result['images'].items():
            (path / f'{key}.jpg').write_bytes(base64.b64decode(data))
    print(result['stats'])
    assert {r['model'] for r in result['stats']} == {'ca1', 'ca2', 'ca3'}
    assert all(r['eyes'] > 120 and r['mouth'] > 250 for r in result['stats'])


if __name__ == '__main__':
    asyncio.run(main())
