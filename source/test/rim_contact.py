"""Exercise the Hu 50 two-hand finish at different frame rates and angles.
The Blender audit separately tests triangle intersections in the exported clip.
"""
import asyncio
from play import G
from dunk_frame import RUN

PROBE=r"""
 const mesh=p.A.body.c.geo0.attributes;
 const pos=mesh.position.array,J=mesh.skinIndex.array,W=mesh.skinWeight.array;
 const arm=[];
 for(let i=0;i<mesh.position.count;i++){
   const j=J[i*4];
   if((j>=7&&j<=9)||(j>=11&&j<=13)||(j>=22&&j<44)) arm.push(i);
 }
 const stats={arm:1,ball:1,grip:0,gap:0,near:0};
 function sample(){
    if(b.y<2.3 && !hang)return;
    const dk=p.dunk, k=Math.sign(rim.x)*(dk?.tilt||0), c=Math.cos(k),n=Math.sin(k);
    const hinge=Math.sign(rim.x)*(13.106-.02);
    const gap=(x,y,z)=>{
       const a=x-hinge, h=y-rim.y;
       const r=Math.hypot(a*c+h*n+hinge-rim.x,z);
       return Math.hypot(r-.2376,h*c-a*n)-.0095;
    };
    stats.ball=Math.min(stats.ball,gap(b.x,b.y,b.z)-.12);
    const M=p.A.body.sk.data;
    let d=[1,1];
    for(const i of arm){
       let x=0,y=0,z=0;
       for(let j=i*4;j<i*4+4;j++){
          const m=J[j]*16,q=W[j]/255;
          if(!q)continue;
          for(let o=0;o<4;o++){
             const r=q*(o===3?1:pos[i*3+o]);
             x+=M[m+o*4]*r;y+=M[m+o*4+1]*r;z+=M[m+o*4+2]*r;
          }
       }
       const side=pos[3*i]>0?0:1;
       d[side]=Math.min(d[side],gap(x,y,z));
    }
    const t=dk?.t;
    if(Math.min(...d)<stats.arm){stats.at=[p.action,t,p.unhook?.t,dk?.hk];stats.arm=Math.min(...d)}
    if(dk?.g && p.action==='hang' && t>.18 && t<dk.T-.09){
       stats.grip++;
       stats.gap=Math.max(stats.gap,...d);
    }
    if(Math.min(...d)<.01)stats.near++;
 }
"""
SCRIPT = (RUN.replace('n => {', '([hz,angle,style]) => { const n=150;')
             .replace('i<400','i<850')
             .replace('dt=1/60', 'dt=1/hz')
             .replace('p.forceMake=true;', 'p.forceHang=style;p.forceMake=true;')
             .replace('z=p.lefty?-2.4:2.4', 'z=angle')
             .replace('let frame=null', PROBE+'let frame=null')
             .replace('C.p || !through','C.p || !through || p.action==="hang" || p.unhook')
             .replace('if(d)g.tick(1,d);','if(d){g.tick(1,d);sample();}')
             .replace('return {name:who.name','return {stats,name:who.name'))

async def main():
    async with G(q='manual&fast&pr=.45&botinput&norender&seed=7',size=(640,320)) as g:
        failures=[]
        for case in [(60,2.4,'swing2'),(30,2.4,'swing2'),(120,2.4,'swing2'),
                     (60,-2.4,'tuck2'),(60,0,'pull2'),(60,3.6,'dangle2'),(60,-3.6,'quick2')]:
            result=await g.ev(SCRIPT,case)
            s=result['stats']
            print(case, s, result['frame'],flush=True)
            if not (result['through'] and result['hang'] and not result['nan'] and
                    s['arm']>=0 and s['ball']>0 and s['grip'] and s['gap']<.006):
                failures.append(case)
        assert not failures,failures
        assert not g.err

if __name__=='__main__':
    asyncio.run(main())
