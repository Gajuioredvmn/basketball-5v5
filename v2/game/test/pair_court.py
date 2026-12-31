"""Replay two-player collisions and 5v5 possessions with the released JS.
ZIG=zig ROOT=.. python test/pair_court.py [pairs|live] [output.json]
"""
from play import G
import asyncio,base64,os,subprocess,sys,tempfile,json
from pathlib import Path
HERE=Path(__file__).resolve().parent
def probe():
    with tempfile.TemporaryDirectory() as d:
        file=Path(d)/'probe.wasm'
        subprocess.run([os.environ.get('ZIG','zig'),'c++','-target','wasm32-freestanding','-ffreestanding','-fno-exceptions','-fno-rtti','-std=c++17','-O3','-ffp-contract=off','-fno-math-errno','-nostdlib','-Wl,--no-entry','-Wl,--strip-all',*['-Wl,--export='+k for k in ('ptr','prepare','buffer','pose','legPatches','countNodes','contacts','screenHands','crossedFeet')],str(HERE/'pair_surface.cpp'),'-o',str(file)],check=True)
        return base64.b64encode(file.read_bytes()).decode()

JS=r"""encoded=>{
const g=__g;
// The original close-up tests demand zero intersections on the studio
// surface. In court mode check the triangles actually drawn during play.
const court=!!encoded.court,screen=court&&encoded.screen,cut=court&&encoded.cut,feet=screen&&encoded.feet;
if(court)encoded=encoded.wasm;
if(g.CLOTH)g.CLOTH.full=!court;
const cache=new WeakMap(), types=['upper','shirt','legs','shorts','hands'];
const kernel=new WebAssembly.Module(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)));
function sample(p){
  const b=p.A.body;
  const drawn=screen || cut ? (b.m2?.visible?b.m2:b.m1.visible?b.m1:b.m0).geometry : null;
  let data=cache.get(drawn || b);
  if(!data){
    const {c,cloth}=b;
    // The simplified surface reuses the original vertex attributes. Its
    // triangles have different indices and are not grouped by material.
    const e=new WebAssembly.Instance(kernel).exports,mem=e.memory.buffer;
    const a=c.geo0.attributes,n=a.position.count,xyz=new Float32Array(mem,e.ptr(0),6*n);
    const bytes=new Uint8Array(mem,e.ptr(0),24*n),faces=new Uint16Array(mem,e.ptr(1),4*c.geo0.index.count/3);
    for(let j=0;j<n;j++){
      xyz.set(a.position.array.subarray(j*3,j*3+3),6*j);
      for(let i=0;i<4;i++){
        bytes[24*j+12+i]=a.skinIndex.array[4*j+i];
        bytes[24*j+16+i]=a.skinWeight.array[4*j+i];
        bytes[24*j+20+i]=a.aDrape.array[4*j+i];
      }
    }
    let z=0,t=0;
    const tags=court?new Uint8Array(n):null;
    for(const part of ['Upper body','Jersey','quadriceps','Shorts',feet?'Shoes':'Hands']){
      t++;
      for(const [name,[at,count]] of Object.entries(c.build.parts)){
        if(!name.includes(part) && !(feet && t===3 && name.includes('ribbed sock')))continue;
        for(let j=at*3;j<(at+count)*3;j+=3){
          if(court){
            for(let i=0;i<3;i++)tags[c.geo0.index.array[j+i]]=t;
          }else{
            for(let i=0;i<3;i++)faces[z++]=c.geo0.index.array[j+i];
            faces[z++]=t;
          }
        }
      }
    }
    if(court){
      if(feet){
        // Partition the shins, socks and shoes by anatomical side in
        // the bind pose, including when the feet cross in world space.
        let shoes=0;
        for(let i=0;i<n;i++)if(tags[i]===3||tags[i]===5){
          shoes+=tags[i]===5;
          tags[i]=a.position.array[i*3]>0?3:5;
        }
        if(!shoes)throw Error('missing shoes on '+p.model);
      }
      const idx=(drawn || c.geo2).index.array;
      for(let type=1;type<=types.length;type++)for(let j=0;j<idx.length;j+=3){
        const i=idx[j],k=idx[j+1],l=idx[j+2];
        if(tags[i]!==type)continue;
        if(tags[k]!==type||tags[l]!==type)throw Error('court triangle crosses surface types');
        faces[z++]=i;faces[z++]=k;faces[z++]=l;faces[z++]=type;
      }
    }
    if(!e.prepare(n,cloth.first,z/4,c.H/2.14))throw Error(c.name);
    const view=(i,n)=>new Uint8Array(mem,e.buffer(i),n);
    data={e,frame:new Float32Array(mem,e.ptr(3),841),cloth:new Int16Array(mem,e.ptr(4),3*cloth.count),
      skin:new Int16Array(mem,e.ptr(5),n*3),src:[view(0,24),view(1,32*e.countNodes()),view(2,n*12),new Uint8Array(mem,e.ptr(1),2*z)],
      dst:[view(3,24),view(4,32*46000),view(5,27000*12),view(6,8*46000)]};
    cache.set(drawn || b,data);
  }
  const {frame}=data,u=b.mat.userData.u;
  frame.set(b.sk.data.subarray(0,832));u.uSway.value.toArray(frame,832);
  frame[835]=u.uHem.value.z;frame[836]=u.uHem.value.w;g.ball.pos.toArray(frame,837);
  data.skin.set(b.contactAttr.array);
  if(court && !screen){
    if(!cut && (!b.m2?.visible || b.near) || !b.cloth.active)throw Error('not testing the match surface');
    // Same pose, spring state and simulation budget, before fitting the
    // binding. The displayed pose must run last for the pair test below.
    data.cloth.set(b.cloth.packed);
    data.raw=data.e.pose();
    data.rawLeg=data.e.legPatches();
  }
  data.cloth.set(b.clothAttr.array.subarray(3*b.cloth.first));
  data.self=data.e.pose();return data;
}
if(screen){
  g.renderer.render=()=>{};
  window.screenKit=p=>{
    if(!p.A.body.shown)throw Error('missing body on court');
    const {e,self}=sample(p);
    return [self,e.screenHands()];
  };
  window.screenSurface=p=>{
    if(!p.A.body.shown)throw Error('screener missing from the court');
    const e=sample(p).e;return feet?e.crossedFeet():e.screenHands();
  };
  return;
}
function audit(row,p,q,f,cacheFrame){
  const once=p=>{
    if(cacheFrame.has(p))return cacheFrame.get(p);
    const pose=sample(p);
    if(court){
      const m=row.fit??={poses:0,before:0,after:0,legsBefore:0,legsAfter:0};
      m.poses++;
      m.before+=pose.raw>0;m.after+=pose.self>0;
      m.legsBefore+=pose.rawLeg>0;m.legsAfter+=pose.e.legPatches()>0;
    }
    cacheFrame.set(p,pose);
    return pose;
  };
  const a=once(p),b=once(q);
  for(let i=0;i<4;i++)a.dst[i].set(b.src[i]);
  const bits=a.e.contacts();
  row.samples++;
  if(a.self||b.self)row.self++;
  if(bits)row.cross++;
  if(a.self||b.self||bits){
    const parts=[];
    for(let i=0;i<25;i++)if(bits&(1<<i))parts.push(types[Math.floor(i/5)]+'/'+types[i%5]);
    row.hits.push([f,p.num,q.num,a.self,b.self,parts,p.action,q.action]);
  }
}
const blank=()=>({samples:0,cross:0,self:0,hits:[],peak:0,near:0,jerk:0,impulse:0,min:5});
const reset=seed=>{let s=seed;Math.random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)};
g.renderer.render=()=>{};g.stage.render=()=>{};g.stage.feed=()=>{};
window.pair=([i,k])=>{
 reset(i*7+k+833);
 const row=blank(),p=g.roster[k%2][i],q=g.roster[1-k%2][(i+3*k)%10],orig=g.roster[0][2];
 const I=g.inp,side=k===0?-.1:k===1?.26:k===2?-.41:0;
 const oldTeam=p.team;
 row.p=p.num+100*oldTeam;row.q=q.num+100*q.team;
 try{
   g.roster[0][2]=p;g.roster[oldTeam][i]=orig;p.team=0;
   g.startPractice(false);
   g.players.push(q);q.hidden=false;q.onCourt=true;q.idx=0;q.team=1;
   g.setPos(p,-2.85,0,Math.PI/2);g.setPos(q,0,side,-Math.PI/2);
   q.scripted={x:k===1?-2.5:k===3?-1.15:0,z:side};
   for(const v of [p,q]){v.A.body.cloth.reset();v.A.body.fabricTime=0;v.A.near=[];v.shoveT=v.slowT=v.burstT=v.moveOn=0}
   let prev,dv;
   for(let f=0;f<94;f++){
     Object.assign(I,{x:f<69?1:0,z:0,mag:f<69?1:0,sprintHeld:k!==2&&f<69,b1Down:false,b1Up:false,b1:false,b4Down:false});
     if(k===3 && f===38)I.b4Down=true;
     g.tick(1);
     const d=p.pos.distanceTo(q.pos);
     if(d>1.62 && f<28)continue;
     g.render(1/60);
     row.min=Math.min(row.min,d);
     if(d<.78)row.near++;
     if(p.A.an.hit||q.A.an.hit)row.impulse++;
     const now=[];
     for(const v of [p,q]){
       const {P,D}=v.A.body;
       if(!P.every(Number.isFinite)||!D.every(Number.isFinite))throw Error('invalid pose');
       for(const j of [8,9,12,13])for(let l=0;l<3;l++)now.push(P[3*j+l]-P[l]);
     }
     if(prev){
       const vel=now.map((x,j)=>x-prev[j]);
       for(let j=0;j<vel.length;j+=3){
         row.peak=Math.max(row.peak,Math.hypot(...vel.slice(j,j+3)));
         if(dv&&d<1.1)row.jerk=Math.max(row.jerk,Math.hypot(vel[j]-dv[j],vel[j+1]-dv[j+1],vel[j+2]-dv[j+2]));
       }
       dv=vel;
     }
     prev=now;
     if(d<1.30)audit(row,p,q,f,new Map());
   }
   return row;
 }finally{
   q.hidden=true;q.onCourt=false;q.scripted=null;q.team=1-oldTeam;
   g.roster[0][2]=orig;g.roster[oldTeam][i]=p;p.team=oldTeam;
 }
};
window.live=N=>{
  reset(17421);g.newGame();
  const row=blank();
  for(let f=0;f<N;f++){
    if(g.S.phase==='intro')g.S.introT=99;
    g.tick(1);
    if(g.S.phase!=='live' && g.S.phase!=='tipoff')continue;
    g.render(1/60);
    const seen=new Map();
    for(let i=0;i<10;i++)for(let j=0;j<i;j++){
      const p=g.players[i],q=g.players[j],d=p.pos.distanceTo(q.pos);
      if(d>1.25)continue;
      if(d<.78)row.near++;
      row.min=Math.min(row.min,d);audit(row,p,q,f,seen);
    }
  }
  return row;
};
}"""
async def main():
    live=sys.argv[1:2]==['live']
    # Seed player setup as well as controller input. Appearance and the
    # initial animation phase are chosen before the manual tick starts.
    os.environ.setdefault('INIT', '''{let n=612;Math.random=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)}''')
    async with G(port=8777 if live else 8778,q=('auto&' if live else '')+'manual&fast&pr=1&norender&botinput&seed=7',size=(720,336)) as game:
        await game.ev(JS,probe())
        rows=[]
        for k in (range(1) if live else range(int(os.getenv('SETS','4')))):
            for i in (range(1) if live else range(10)):
                row=await game.ev('n=>live(n)',int(os.getenv('TICKS','720'))) if live else await game.ev('a=>pair(a)',[i,k])
                rows.append(row)
                if os.getenv('WHO'):
                    import collections
                    c=collections.Counter()
                    for h in row['hits']:
                        if h[3]: c[(h[1],h[6])]+=1
                        if h[4]: c[(h[2],h[7])]+=1
                    print(c.most_common(14))
                print(k,i,*[row[key] for key in ('samples','cross','self','near','impulse')],round(row['min'],3),row['hits'][:1],flush=True)
                if len(sys.argv)>2:Path(sys.argv[2]).write_text(json.dumps(rows))
        assert not game.err,game.err
        sums={k:sum(row[k] for row in rows) for k in ('samples','cross','self','near','impulse')}
        print(sums)
        if not live:assert len({r[z] for r in rows for z in ('p','q')})==20
        assert sums['near']>0 and not sums['self'] and not sums['cross'],sums
if __name__=='__main__':asyncio.run(main())
