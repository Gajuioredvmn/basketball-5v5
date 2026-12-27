import encoded,{vector} from './fabric-kernel.js';
import {SkinContact} from './skin-contact.js';

let kernel;
function compileFabric(){
  const unpack=text=>Uint8Array.from(atob(text),s=>s.charCodeAt(0));
  try{
    return new WebAssembly.Module(unpack(vector));
  }catch(error){
    // The baseline kernel supports browsers without WebAssembly SIMD.
    if(!(error instanceof WebAssembly.CompileError))throw error;
    return new WebAssembly.Module(unpack(encoded));
  }
}
// Position-based cloth on the moving player. Geometry and distances are in metres.
// The solver's nodes are welded by panel, never across opposing trouser legs.
// Rest seams, ribbing and small folds stay on the high resolution render mesh.
const sat=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{x=sat((x-a)/(b-a));return x*x*(3-2*x)};
const sq=x=>x*x;
function point(out,o,M,i,x,y,z) {
  out[o]=M[i]*x+M[i+4]*y+M[i+8]*z+M[i+12];
  out[o+1]=M[i+1]*x+M[i+5]*y+M[i+9]*z+M[i+13];
  out[o+2]=M[i+2]*x+M[i+6]*y+M[i+10]*z+M[i+14];
}
export class Fabric {
  constructor(attr,index,jp,height) {
    const p=attr.position.array,mask=attr.aCl.array,sw=attr.aDrape.array;
    this.p=p;this.jp=jp;this.j=attr.skinIndex.array;this.w=attr.skinWeight.array;
    this.k=height/2.14;
    const k=this.k, map=new Map(), groups=[], nodes=[], links=new Set();
    let first=0;
    while(first<mask.length/4 && mask[first*4]!==192)first++;
    const N=this.count=p.length/3-first;
    this.first=first;
    this.skinContact=new SkinContact(attr,first,k);
    const ids=new Int32Array(N), regions=new Int8Array(N);
    const free=this.free=new Float32Array(N);
    // Meshy hair can extend behind the ears. The back binding needs
    // extra clearance only on a wide, low hairline.
    let nape=0;
    for(let i=0;i<first;i++){
      if(this.j[i*4]===5 && p[3*i+1]<1.90*k && p[3*i+2]<-.07*k)
        nape=Math.max(nape,Math.abs(p[3*i])/k);
    }
    this.collarEase=smooth(.100,.116,nape);
    // Pattern-space measurements are fixed, even while the player turns.
    // Store them once, so only the bend and arm swing need work each tick.
    this.drape=new Float32Array(3*N);
    this.pleat=new Float32Array(3*N);
    this.slack=new Float32Array(N);
    this.hang=new Float32Array(9);
    this.swing=new Float32Array(9);
    this.strain=new Float32Array(4);
    // The collar hangs between the two straps. Its binding and turned-in
    // edge share the motion of the yoke, independent of the waist cage.
    this.yoke=new Float32Array(4*N);
    this.neckline=new Float32Array(4);
    this.neckVelocity=new Float32Array(4);
    this.cuff=new Float32Array(N);
    const hips=[];
    this.gusset=new Float32Array(N);
    this.underarm=new Float32Array(N);
    for(let n=0;n<N;n++){
      const i=n+first,x=p[3*i]/k,y=p[3*i+1]/k,z=p[3*i+2]/k;
      const top=this.j[i*4]<14 && sw[4*i+1]===0 && (y>1.22 || sw[i*4]>0);
      const part=regions[n]=top?0:x>=0?1:2;
      const u=Math.abs(x);
      if(top && y>1.38){
        const panel=smooth(1.38,1.615,y)*smooth(.203,.128,u);
        // Transfer the load along the grain. Keep the print away from the
        // steepest part of the falloff and fade out over the shoulder seam.
        const front=smooth(-.04,.061,z),width=smooth(.172,.055,u);
        const loose=panel*smooth(1.807,1.682,y);
        this.yoke[4*n]=k*front*loose*width;
        this.yoke[4*n+1]=k*panel*smooth(1.637,1.77,y);
        this.yoke[4*n+2]=k*(1-front)*panel*smooth(1.49,1.724,y);
        const crease=88*(u-.34*(y-1.56))+(x<0?.6:0);
        this.yoke[4*n+3]=k*loose*smooth(.011,.074,u)*
          (.0056*Math.sin(crease)+.0021*Math.sin(1.63*crease+.9))*(2*front-1);
      }
      if(top && u>.105 && y>1.43 && y<1.699){
        const edge=z+.041;
        const f=smooth(.105,.191,u)*smooth(1.43,1.565,y)*smooth(1.75,1.635,y);
        this.gusset[n]=smooth(1.699,1.59,y)*.033*k*f*Math.max(-.28,Math.min(1,edge/.061));
        this.underarm[n]=smooth(-.048,.015,edge)*.058*k*smooth(.149,.201,u)*
          smooth(1.405,1.55,y)*smooth(1.68,1.55,y)*(1-smooth(.01,.096,Math.abs(edge)));
      }else if(!top){
        this.cuff[n]=.058*k*(sw[i*4+2]/255)*smooth(.046,.135,u);
      }
      // Pin the straps, waistband and stitched returns, release both panels
      // below the chest and each leg progressively towards the hem.
      const hem=sw[i*4+1]/255;
      const f=free[n]=top?(.46+.54*smooth(1.145,1.202,y))*(1-smooth(1.36,1.68,y)) :
        Math.max(hem,.49*smooth(1.142,.87,y));
      // Blouse the jersey just above the waistband, with less spare
      // fabric along the centre of the tucked edge. The return of each
      // shorts leg should follow its own cuff, even on a one-foot plant.
      this.slack[n]=top ? (1-smooth(1.23,1.53,y))*
        (.33+.67*smooth(1.143,1.193,y)+.15*smooth(.09,.19,u)) :
        (.32*smooth(1.086,.78,y)+.68*hem)*smooth(.002,.048,u);
      // Long folds follow the grain from the waistband. Both sides of
      // a stitched return use the same profile, including during a stride.
      if(f>.002){
        // Only the mobile panel below the band takes the extra weight.
        // Keep the sewn waist and the dry double hem on the original cut.
        if(!top && y>.85 && y<1.13)
          hips.push(3*n,smooth(.85,.998,y)*smooth(1.13,1.006,y)*smooth(.026,.159,u));
        const dx=top?x:x-(x>0?.122:-.122),dz=z+(top?.037:.015);
        const phi=Math.atan2(dx,dz), len=Math.hypot(dx,dz)||1;
        const fold=top?Math.sin(8*phi+3.6*y)+.53*Math.sin(13*phi-6*y):
          Math.sin(6*phi-3*y)+.43*Math.sin(9*phi+5.4*y);
        const width=k*f*((top ? .0038 : .0052)+.0034*fold)/len;
        this.drape[n*3]=dx*width;
        this.drape[n*3+1]=-k*f*((top ? .004 : .001)+.001*fold);
        this.drape[n*3+2]=dz*width;
        // A side seam takes load from the near shoulder. The folds on
        // either leg soften to zero at the waistband and double hem.
        const rise=top?y-1.14:y-.69;
        const phase=top?54*rise-24*u+9*z:48*rise+20*(u-.12)-14*z;
        const edge=top?smooth(1.153,1.22,y)*smooth(1.48,1.27,y)*smooth(.03,.17,u):
          smooth(.72,.82,y)*smooth(1.11,.96,y)*smooth(.013,.071,u);
        const wave=.0046*k*edge*(Math.sin(phase)+.32*Math.sin(phase*1.89+.6));
        this.pleat[n*3]=dx*wave/len;
        this.pleat[n*3+1]=wave*-.22;
        this.pleat[n*3+2]=dz*wave/len;
      }
      if(f<=.002){ids[n]=-1;continue}
      const h=top?.038:.042;
      const key=part+':'+Math.round(x/h)+':'+Math.round(y/h)+':'+Math.round(z/h);
      let g=map.get(key);
      if(g===undefined){
        g=nodes.length;map.set(key,g);groups.push([]);nodes.push({id:n,mob:f,region:part,d:Infinity});
      }
      groups[g].push(n);ids[n]=g;
      const d=sq(x/h-Math.round(x/h))+sq(y/h-Math.round(y/h))+sq(z/h-Math.round(z/h));
      if(d<nodes[g].d)Object.assign(nodes[g],{d,id:n,mob:f});
    }
    const adj=nodes.map(()=>new Set());
    for(let i=0;i<index.length;i+=3)for(let j=0;j<3;j++){
      const a=ids[index[i+j]-first],b=ids[index[i+(j+1)%3]-first];
      if(a>=0 && b>=0 && a!==b && nodes[a].region===nodes[b].region){
        adj[a].add(b);adj[b].add(a);
        links.add(Math.min(a,b)*65536+Math.max(a,b));
      }
    }
    const dist=(n,m)=>{let l=3*(first+n),r=3*(first+m);
      return Math.sqrt(sq(p[l]-p[r])+sq(p[l+1]-p[r+1])+sq(p[l+2]-p[r+2]))};
    const E=[];
    for(const key of links) {
      const a=key>>>16,b=key&65535,l=dist(nodes[a].id,nodes[b].id);
      if(l>.004*k)E.push(3*a,3*b,l,.38);
    }
    // Long diagonals resist a crease folding all the way back on itself.
    for(let a=0;a<nodes.length;a++){
      let b=-1,d=0;
      for(const m of adj[a])for(const j of adj[m])if(j>a && !adj[a].has(j)){
        const l=dist(nodes[a].id,nodes[j].id);
        if(l>d && l<.115*k){d=l;b=j}
      }
      if(b>=0)E.push(3*a,3*b,d,.085);
    }
    this.edges=new Float32Array(E);
    this.nodes=nodes;
    this.hips=new Float32Array(hips);
    // Moisture follows the pattern even on a spinning player. Store only
    // weights for the simulation cage. Leave the loose pants cuffs dry.
    this.wet=null;
    this.grip=new Float32Array(nodes.length*4);
    for(let a=0;a<nodes.length;a++){
      const i=(nodes[a].id+first)*3;
      const x=Math.abs(p[i]/k),y=p[i+1]/k;
      if(nodes[a].region){
        this.grip[a*4+3]=smooth(.85,1.09,y)*(.38+.62*smooth(.06,.17,x));
      }else{
        this.grip[a*4]=smooth(1.47,1.65,y)*smooth(.17,.05,x);
        this.grip[a*4+1]=smooth(1.23,1.56,y)*smooth(.105,.197,x);
        this.grip[a*4+2]=smooth(1.19,1.405,y)*smooth(.19,.05,x);
      }
    }
    this.mix=new Uint16Array(N*4);this.fac=new Float32Array(N*4);
    for(let g=0;g<nodes.length;g++)for(const n of groups[g]){
      const table=[g,...adj[g]].map(t=>[t,dist(nodes[t].id,n)]).sort((a,b)=>a[1]-b[1]).slice(0,4);
      let sum=0;
      for(let i=0;i<table.length;i++){
        const [t,d]=table[i];
        this.mix[4*n+i]=3*t;
        sum+=(this.fac[4*n+i]=1/(.00018*k*k+d*d));
      }
      for(let i=0;i<4;i++)this.fac[4*n+i]*=free[n]/sum;
    }
    this.regions=regions;this.sw=sw;
    this.active=false;this.lastRoot=new Float32Array(3);this.bones=new Float32Array(44*3);
    this.list=this.all=Int32Array.from({length:N},(_,n)=>n);
    this.fresh=new Uint8Array(N);
  }
  // Vertices of the court model (the lower level of detail), plus the ones
  // that carry the cage. A distant jersey only needs these.
  court(index){
    const use=new Uint8Array(this.count);
    for(const i of index)if(i>=this.first)use[i-this.first]=1;
    this.few=this.all.filter(n=>use[n]);
    // Add the simulation nodes after taking the display subset. One
    // bitmap pass preserves vertex order even for shared bindings.
    for(const node of this.nodes)use[node.id]=1;
    this.pins=this.all.filter(n=>use[n]);
    if(this.solve){this.fewFrame.set(this.few);this.pinFrame.set(this.pins)}
  }
  // Switch between the court and the close-up set of vertices. Those that
  // were not simulated take their pose directly, without a lag from old data.
  detail(coarse){
    const list=coarse && this.few || this.all;
    if(list===this.list)return;
    this.fresh.fill(0);
    if(list===this.all)for(const n of this.few)this.fresh[n]=1;
    this.catchUp=list===this.all;
    this.list=list;
  }
  reset(){this.active=false}
  // One private solver instance per active garment, one shared compiled module.
  // The rest mesh, skin influences and constraint graph cross the boundary once.
  prepare(program=kernel ??= compileFabric()){
    const e=new WebAssembly.Instance(program).exports, {base}=this.skinContact;
    const {count:n,first,nodes}=this, a=base.length/5;
    if(!e.init(n,a,nodes.length,this.edges.length/4,this.k,this.collarEase))
      throw Error('Unsupported uniform size');
    const view=(i,T,len)=>new T(e.memory.buffer,e.ptr(i),len);
    const put=(i,values,T=values.constructor)=>{
      const v=view(i,T,values.length);v.set(values);return v;
    };
    this.matrices=view(0,Float64Array,1024);
    this.boneFrame=view(1,Float64Array,132);
    this.hang=put(2,this.hang);this.neckline=put(3,this.neckline);
    this.strain=put(4,this.strain);
    this.kit=view(5,Float64Array,5);this.ball=view(6,Float64Array,3);
    put(7,this.p.subarray(first*3));
    this.panelDrape=put(8,this.drape);
    this.belt=0;this.damp=false;
    put(9,this.pleat);put(10,this.slack);put(11,this.yoke);
    put(12,this.cuff);put(13,this.gusset);put(14,this.underarm);
    put(15,this.sw.subarray(first*4));put(16,this.regions);
    this.fresh=put(17,this.fresh);
    const pack=(data,i,j)=>{
      const t=j*4;
      for(let d=0;d<4;d++){
        data[i*8+d]=this.j[t+d];
        data[i*8+4+d]=this.w[t+d];
      }
    };
    const cloth=view(18,Uint8Array,n*8),skin=view(19,Uint8Array,a*8),spheres=view(20,Float32Array,a*4);
    for(let i=0;i<n;i++)pack(cloth,i,first+i);
    for(let i=0;i<a;i++){
      pack(skin,i,base[i*5]);
      for(let d=0;d<4;d++)spheres[i*4+d]=base[i*5+1+d];
    }
    put(21,this.mix);put(22,nodes.map(x=>x.id),Uint16Array);
    this.fewFrame=view(23,Uint16Array,n);this.pinFrame=view(24,Uint16Array,n);
    if(this.few){this.fewFrame.set(this.few);this.pinFrame.set(this.pins)}
    put(25,this.fac);put(26,this.edges);
    this.mobility=put(27,nodes.map(x=>x.mob),Float64Array);
    this.dryMobility=this.mobility.slice();
    this.offset=view(33,Float32Array,n*3);
    this.packed=view(35,Int16Array,n*3);
    e.bind();
    this.solve=e.step;
  }
  // A wet patch moves with the underlying player sooner and has less
  // room to billow. Recompute from the dry pattern, never compound the
  // grip across steps. The existing contact/clearance passes run last.
  absorb(){
    const w=this.wet,belt=w?.w||0;
    if(belt!==this.belt){
      this.belt=belt;
      const panel=this.panelDrape,cut=this.drape,hips=this.hips;
      for(let j=0;j<hips.length;j+=2){
        const i=hips[j],weight=belt*hips[j+1],air=1-.63*weight;
        panel[i]=cut[i]*air;
        panel[i+1]=cut[i+1]-.0048*this.k*weight;
        panel[i+2]=cut[i+2]*air;
      }
    }
    const active=w && (w.x||w.y||w.z||w.w);
    if(!active){
      if(this.damp)this.mobility.set(this.dryMobility);
      this.damp=false;
      return;
    }
    this.damp=true;
    const q=this.grip;
    for(let a=0,j=0;a<this.mobility.length;a++,j+=4){
      const m=Math.max(w.x*q[j],w.y*q[j+1],w.z*q[j+2],w.w*q[j+3]);
      this.mobility[a]=this.dryMobility[a]*(1-.42*m);
    }
  }
  // Project world gravity across each panel, orthogonal to its support.
  // A bent chest releases the front of the jersey. Raised legs release
  // the underside of the cuffs. A damped response keeps some momentum
  // after a stop. The subsequent contact pass still has the last word.
  suspend(M,dt,reset){
    const x=this.hang,v=this.swing;
    for(let panel=0;panel<3;panel++){
      const m=(panel===0?2:panel===1?14:18)*16+4;
      const lean=M[m+1],length=this.k*(panel===0?.062:.049);
      // Water adds weight just above the tuck. The waistband grips
      // the upper shorts separately, leaving each leg's swing intact.
      const damp=panel===0 && this.wet ? this.wet.z : 0;
      const rate=panel===0?18-5*damp:22;
      const fade=Math.exp(-rate*dt);
      for(let i=0;i<3;i++){
        const n=panel*3+i;
        const goal=length*(lean*M[m+i]-(i===1?1:0))*(1-.38*damp)-
          (i===1 ? .009*this.k*damp : 0);
        const gap=x[n]-goal,vel=v[n]+rate*gap;
        x[n]=reset?goal:goal+fade*(gap+dt*vel);
        v[n]=reset?0:fade*(v[n]-rate*dt*vel);
      }
    }
  }
  // Damped modes of the neck opening in chest space. Gravity pulls the
  // band off the sternum on a deep lean. Each reaching arm draws its own
  // strap taut. Keep the lag in the cloth, never in the player's joints.
  suspendCollar(M,dt,reset){
    const b=this.bones,x=this.neckline,v=this.neckVelocity;
    const pull=a=>{
      const dx=b[a+3]-b[a],dy=b[a+4]-b[a+1],dz=b[a+5]-b[a+2];
      const up=(dx*M[52]+dy*M[53]+dz*M[54])/this.k;
      const reach=(dx*M[56]+dy*M[57]+dz*M[58])/this.k;
      return .72*smooth(-.31,.255,up)+.28*smooth(-.17,.29,reach);
    };
    const l=pull(21),r=pull(33),tension=(l+r)*.5;
    const open=sat(-M[57]),side=-M[49];
    const follow=(i,goal,rate)=>{
      // Analytic critically damped step, also for the reduced court LOD.
      const d=x[i]-goal,w=v[i]+rate*d,decay=Math.exp(-rate*dt);
      x[i]=reset?goal:goal+decay*(d+w*dt);
      v[i]=reset?0:decay*(v[i]-rate*dt*w);
    };
    const collar=this.wet?.x||0,pits=this.wet?.y||0;
    // The damp binding hangs lower, closer to the sternum. Preserve
    // independent strap pulls and the hairline and arm clearance.
    follow(0,(.057*side+.021*(l-r))*(1-.29*collar),18-3*collar);
    follow(1,.006+.038*tension-.024*open-.0075*collar,22-4*collar);
    follow(2,-.006+.042*open*(1-.34*collar)-.013*smooth(.56,.90,open)*(1-.32*tension),15-3*collar);
    follow(3,(.034*(l-r)-.016*side)*(1-.19*pits),26-4*pits);
  }
  step(M,kit,ball,dt=1/60) {
    if(!this.solve)this.prepare();
    this.matrices.set(M);this.kit.set(kit);if(ball)this.ball.set(ball);
    const {bones,jp,lastRoot,k,list}=this;
    for(let i=0;i<44;i++)point(bones,3*i,M,16*i,jp[3*i],jp[3*i+1],jp[3*i+2]);
    const flex=i=>1-smooth(-.19,.8,M[i+4]*M[i+20]+M[i+5]*M[i+21]+M[i+6]*M[i+22]);
    const flexL=flex(14*16),flexR=flex(18*16);
    this.boneFrame.set(bones);
    const reset=!this.active || dt>.12 || sq(bones[0]-lastRoot[0])+sq(bones[1]-lastRoot[1])+sq(bones[2]-lastRoot[2])>.64;
    lastRoot[0]=bones[0];lastRoot[1]=bones[1];lastRoot[2]=bones[2];
    const h=Math.max(.001,Math.min(dt,1/30));
    if(reset){this.active=true;this.h=h}
    const drag=Math.exp(-h*14)*Math.min(2,h/this.h),gravity=h*h*9.81;
    this.h=h;
    // Bound a single tick's deformation, including direction reversals when
    // contact switches legs. The corrections are relative to the moving skin.
    const blend=reset?1:1-Math.exp(-h*53),lim=1.05*h;
    this.absorb();
    this.suspend(M,h,reset);
    this.suspendCollar(M,Math.min(.12,Math.max(.001,dt)),reset);
    // Measure each arm against the player's chest, not the floor. Keep
    // the rear binding in place as the front yields to an adducted arm.
    const closure=a=>{
      const dx=bones[a]-bones[a+3],dy=bones[a+1]-bones[a+4],dz=bones[a+2]-bones[a+5];
      return smooth(-.12,.22,(dx*M[52]+dy*M[53]+dz*M[54])/k);
    };
    const left=closure(21),right=closure(33);
    // The edge of a wide hairline can meet the rear strap in a post pivot.
    // Ease just the loaded side as the head tilts toward that shoulder.
    const tilt=M[48]*M[84]+M[49]*M[85]+M[50]*M[86];
    const roll=this.collarEase*smooth(.055,.225,Math.abs(tilt));

    const knee=b=>1-smooth(.05,.6,M[b+4]*M[b+20]+M[b+5]*M[b+21]+M[b+6]*M[b+22]);
    const bendL=knee(14*16),bendR=knee(18*16);
    // Relative chest/pelvis rotation is invariant under a court turn.
    const twist=M[0]*M[56]+M[1]*M[57]+M[2]*M[58];
    const lean=1-smooth(.68,1,M[4]*M[52]+M[5]*M[53]+M[6]*M[54]);
    const load=this.strain;
    load[0]=sat(.14+.49*left+.34*lean+.43*twist);
    load[1]=sat(.14+.49*right+.34*lean-.43*twist);
    load[2]=.18+.82*bendL;load[3]=.18+.82*bendR;
    const close=list===this.all;
    this.solve(list.length,close?list.length:this.pins.length,close,reset,!!this.catchUp,!!ball,
      h,drag,gravity,blend,lim,flexL,flexR,left,right,roll,tilt,bendL,bendR);
    this.catchUp=false;
    return this.offset;
  }
}
