"""Measure the leather and line colour under the real court lights.
Each of 18 spins at 1x is compared to a reference at 8x the linear resolution; ignore
silhouette pixels where MSAA varies with the GPU and browser.
"""
import asyncio
import json
from play import G

CHECK=r"""([size,side])=>{
 const {THREE:T,scene,renderer:R,ballMesh:M}=__g;
 const sc=new T.Scene();
 for(const l of scene.children)if(l.isLight){
   const o=l.clone();o.castShadow=false;sc.add(o);
   if(o.target)sc.add(o.target);
 }
 sc.environment=scene.environment;sc.environmentIntensity=scene.environmentIntensity;
 const pad=2,nx=6,ny=3,k=8,S=size+2*pad,w=S*nx,h=S*ny;
 const step=2*M.geometry.parameters.radius/size;
 const camera=new T.OrthographicCamera(-w*step/2,w*step/2,h*step/2,-h*step/2,.5,20);
 camera.position.set(4*side,2.3,4);
 camera.lookAt(0,0,0);
 for(let j=0;j<nx*ny;j++){
   const m=new T.Mesh(M.geometry,M.material);
   m.position.set(((j%nx)+.5-nx/2)*S*step,(Math.floor(j/nx)+.5-ny/2)*S*step,0).applyQuaternion(camera.quaternion);
   m.rotation.set(j*.171,j*.348,.45-j*.197);sc.add(m);
 }
 const prev=R.getRenderTarget();
 const run=n=>{
   const t=new T.WebGLRenderTarget(w*n,h*n,{colorSpace:T.SRGBColorSpace});
   R.setRenderTarget(t);R.render(sc,camera);
   const a=new Uint8Array(w*h*n*n*4);
   R.readRenderTargetPixels(t,0,0,w*n,h*n,a);
   R.setRenderTarget(prev);t.dispose();return a;
 };
 const a=run(1),b=run(k),err=[],energy=[],target=[],rel=[];
 let cnt=0;
 for(let j=0;j<nx*ny;j++){
   let color=0,ref=0,diff=0,n=0;
   const x0=j%nx*S,y0=Math.floor(j/nx)*S;
   for(let iy=0;iy<S;iy++)for(let ix=0;ix<S;ix++){
     const x=x0+ix,y=y0+iy,i=4*(x+y*w);
     if(Math.hypot(ix+.5-.5*S,iy+.5-.5*S)>size*.5-.9)continue;
     for(let c=0;c<3;c++){
       let v=0;
       for(let u=0;u<k;u++)for(let z=0;z<k;z++)v+=b[4*((x*k+u)+(y*k+z)*w*k)+c];
       v/=k*k;
       ref+=v;color+=a[i+c];diff+=Math.abs(a[i+c]-v);n++;
     }
   }
   cnt+=n;energy.push(color/n);target.push(ref/n);rel.push((color-ref)/n);err.push(diff/n);
 }
 const avg=t=>t.reduce((v,x)=>v+x,0)/t.length,std=t=>Math.sqrt(avg(t.map(x=>(x-avg(t))**2))),r=v=>+v.toFixed(3);
 return {size,side,samples:cnt/3,shade:r(avg(energy)),ref:r(avg(target)),bias:r(avg(rel)),error:r(avg(err)),flicker:r(std(rel)),variation:r(std(energy)),maxerr:r(Math.max(...err))};
}"""
async def main():
    # Cloned court lights, original ball material, deterministic spin and
    # no post effects. Compare to the area average in the same colour space.
    async with G(port=8992, size=(844,390), q="manual&fast&seed=7&norender&pr=1") as g:
        for size in (10,16,24,36,60):
            for side in (-1,1):
                r=await g.ev(CHECK,[size,side])
                print(json.dumps(r),flush=True)
                assert r['samples']>900 and 55<r['ref']<170, r
                assert abs(r['bias'])<2 and r['flicker']<.55, r
                assert r['error']<4.3, r
        assert not g.err,g.err


if __name__=='__main__':
    asyncio.run(main())
