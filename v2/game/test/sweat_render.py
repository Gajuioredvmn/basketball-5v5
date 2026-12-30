"""Verify visible changes in the release shader on one fixed, lit pose."""
import asyncio
from play import G


CHECK = r"""()=>{
  const g=__g, T=g.THREE, R=g.renderer, gl=R.getContext();
  g.newGame();
  g.S.introT=99;
  g.tick(40);
  const p=g.roster[0].find(p=>p.num===34)??g.roster[0][4], b=p.A.body, u=b.mat.userData.u;
  const scene=new T.Scene(), cam=g.camera.clone();
  scene.background=new T.Color(0x22354c);
  scene.environment=g.scene.environment;
  for(const light of g.scene.children)if(light.isLight){
    const copy=light.clone();
    scene.add(copy);
    if(copy.target)scene.add(copy.target);
  }
  scene.add(b.group);
  b.group.visible=true;
  b.lod(0);
  for(let i=0;i<22;i++) b.L.set([0,0,0,1],4*i);
  b.root.set([0,b.c.jp[1],0]);
  b.fk();b.skin();
  const N=320;
  R.setPixelRatio(1);R.setSize(N,N);R.setRenderTarget(null);R.shadowMap.enabled=false;
  cam.aspect=1;cam.fov=24;cam.near=.05;cam.updateProjectionMatrix();
  function pose(y,d,z){
    const aim=new T.Vector3().fromArray(b.P,15).add(new T.Vector3(0,y,.032));
    cam.position.copy(aim).add(new T.Vector3(d*Math.sin(z),.016,d*Math.cos(z)));
    cam.lookAt(aim);cam.updateMatrixWorld();
  }
  function read(wet,t=0,waist=wet){
    u.uSweat.value=wet;u.uSweatTime.value=t;
    u.uClothWet.value.set(wet,wet,wet,waist);
    R.clear();R.render(scene,cam);
    const pixels=new Uint8Array(N*N*4);
    gl.readPixels(0,0,N,N,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    return pixels;
  }
  // Count distinct visible changes, excluding the jersey and chest in
  // the face comparison. The framebuffer origin is at the lower left.
  function compare(a,b,start){
    let highlights=0,damp=0,bright=0,shade=0;
    for(let i=start*N*4;i<a.length;i+=4){
      if(b[i+1]-a[i+1]>14)highlights++;
      if(a[i]-b[i]>17)damp++;
      // Keep the original red-kit channel checks. On a navy uniform
      // the red channel can already be below 17 in the dry frame.
      if(Math.max(a[i]-b[i],a[i+1]-b[i+1],a[i+2]-b[i+2])>17)shade++;
      if(Math.max(b[i]-a[i],b[i+1]-a[i+1],b[i+2]-a[i+2])>14)bright++;
    }
    return {highlights,damp,bright,shade};
  }
  pose(.065,.84,.24);
  // Exercise the expression LOD switch on the same pose and camera.
  // A flag disabling eyelid animation must not switch off the wet film.
  p.face.update(1/60,b,null,false);
  const face=compare(read(0),read(.6),N/2);
  p.face.update(1/60,b,null,true);
  const drops=compare(read(.97,1.45),read(.97,3.05),N/2);
  const before=read(.97,1.45);
  u.uBrowDry.value.set(1,1);
  const wiped=compare(read(.97,1.45),before,N/2);
  u.uBrowDry.value.set(0,0);
  pose(-.19,2.16,3.42);
  const back=compare(read(0),read(.6),0);
  pose(-.72,1.33,.23);
  // With the shirt and skin both dry, only the waist channel can tint
  // the shorts. Check the lower part of the frame, away from the top.
  const dry=read(0), belt=read(0,0,.9);
  const waist=compare(dry.subarray(0,N*N*2),belt,0);
  return {model:p.model,face,drops,wiped,back,waist};
}"""


async def main():
    async with G(port=8918, q='manual&fast&norender&pr=1&seed=7', size=(640, 360)) as game:
        result = await game.ev(CHECK)
        print('Sweat pixels', result)
        assert not game.err, game.err
        assert result['face']['highlights'] > 500
        assert result['wiped']['highlights'] > 5
        assert result['drops']['highlights'] > 5
        assert result['back']['bright'] > 500
        assert result['back']['shade'] > 2400
        assert result['waist']['shade'] > 350
        if result['model']=='p5':
            assert result['back']['highlights'] > 500
            assert result['back']['damp'] > 2400
            assert result['waist']['damp'] > 350


if __name__ == '__main__':
    asyncio.run(main())
