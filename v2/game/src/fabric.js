import {SkinContact} from './skin-contact.js';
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
    const buf=()=>new Float32Array(3*nodes.length);
    this.x=buf();this.prev=buf();this.target=buf();this.delta=buf();
    this.lastRoot=new Float32Array(3);this.bones=new Float32Array(44*3);
    this.offset=new Float32Array(N*3);this.active=false;
    this.liningPrev=new Float32Array(3*N); this.centres=new Float32Array(3*N);
    this.list=this.all=Int32Array.from({length:N},(_,n)=>n);
    this.fresh=new Uint8Array(N);
  }
  // Vertices of the court model (the lower level of detail), plus the ones
  // that carry the cage. A distant jersey only needs these.
  court(index){
    const use=new Uint8Array(this.count);
    for(const i of index)if(i>=this.first)use[i-this.first]=1;
    this.few=this.all.filter(n=>use[n]);
    this.pins=this.all.filter(n=>use[n] || this.nodes.some(a=>a.id===n));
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
  // Keep the animated cut of each garment as a moving reference. This is
  // also the pre-simulation surface in Blender and in the vertex shader.
  pose(M,kit) {
    const {p,j,w,sw,first,target,nodes,jp,bones}=this;
    for(let i=0;i<44;i++)point(bones,3*i,M,16*i,jp[3*i],jp[3*i+1],jp[3*i+2]);
    const flex=i=>1-smooth(-.19,.8,M[i+4]*M[i+20]+M[i+5]*M[i+21]+M[i+6]*M[i+22]);
    const left=flex(14*16),right=flex(18*16);
    const out=this.centres,list=this.list===this.all?this.all:this.pins;
    for(let q=0;q<list.length;q++){
      const a=list[q],i=first+a,b=i*4;
      const shirt=sw[b]/255, hem=sw[b+1]/255, amt=shirt+.65*hem;
      const lag=p[3*i]>0?kit[3]:kit[4];
      const kick=sw[b+2]/255*(p[3*i]>0?left:right);
      const x=p[3*i]+kit[0]*amt;
      const y=p[3*i+1]+kit[1]*shirt+Math.abs(lag)*hem*.55+.108*kick;
      const z=p[3*i+2]+kit[2]*amt+lag*hem+.012*kick;
      let xx=0,yy=0,zz=0;
      for(let ii=b;ii<b+4;ii++){
        const W=w[ii]/255;if(!W)break;
        const t=j[ii]*16;
        xx+=W*(M[t]*x+M[t+4]*y+M[t+8]*z+M[t+12]);
        yy+=W*(M[t+1]*x+M[t+5]*y+M[t+9]*z+M[t+13]);
        zz+=W*(M[t+2]*x+M[t+6]*y+M[t+10]*z+M[t+14]);
      }
      out[a*3]=xx;out[a*3+1]=yy;out[a*3+2]=zz;
    }
    for(let a=0;a<nodes.length;a++){
      const i=3*nodes[a].id;
      target[3*a]=out[i];target[3*a+1]=out[i+1];target[3*a+2]=out[i+2];
    }
    return target;
  }
  repel(i,a,b,r,R,limit,x=this.x){
    const p=this.bones;
    const ax=x[i]-p[a],ay=x[i+1]-p[a+1],az=x[i+2]-p[a+2];
    const dx=p[b]-p[a],dy=p[b+1]-p[a+1],dz=p[b+2]-p[a+2];
    const f=sat((ax*dx+ay*dy+az*dz)/(dx*dx+dy*dy+dz*dz+1e-10));
    const nx=ax-f*dx,ny=ay-f*dy,nz=az-f*dz;
    const d=nx*nx+ny*ny+nz*nz,rr=(r+(R-r)*f)*this.k;
    if(d>=rr*rr || d<1e-9)return;
    const l=Math.sqrt(d),push=Math.min(limit,rr-l)/l;
    x[i]+=nx*push;x[i+1]+=ny*push;x[i+2]+=nz*push;
  }
  resolve(ball) {
    const {x,target:t,k,nodes}=this;
    for(let a=0;a<nodes.length;a++){
      const i=a*3,f=nodes[a].mob,zone=nodes[a].region;
      if(zone){
        const hip=zone===1?42:54;
        this.repel(i,hip,hip+3,.122,.088,.013*f);
        this.repel(i,hip+3,hip+6,.087,.062,.014*f);
        this.repel(i,96-hip,99-hip,.106,.078,.008*f);
      }else{
        this.repel(i,0,9,.136,.135,.009*f);
        this.repel(i,21,24,.087,.056,.01*f);
        this.repel(i,33,36,.087,.056,.01*f);
      }
      this.repel(i,24,27,.058,.046,.009*f);
      this.repel(i,36,39,.058,.046,.009*f);
      if(ball){
        const ax=x[i]-ball[0],ay=x[i+1]-ball[1],az=x[i+2]-ball[2];
        const d=ax*ax+ay*ay+az*az;
        if(d<.015625 && d>1e-9){
          const l=Math.sqrt(d),s=Math.min(.014*f,.125-l)/l;
          x[i]+=ax*s;x[i+1]+=ay*s;x[i+2]+=az*s;
        }
      }
      // Limit the distance from the sewn pattern. The yoke is solved separately.
      const dx=x[i]-t[i],dy=x[i+1]-t[i+1],dz=x[i+2]-t[i+2];
      const m=(zone?.048:.041)*k*Math.sqrt(f);
      const d=dx*dx+dy*dy+dz*dz;
      if(d>m*m){
        const w=m/Math.sqrt(d);
        x[i]=t[i]+dx*w;x[i+1]=t[i+1]+dy*w;x[i+2]=t[i+2]+dz*w;
      }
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
      const rate=panel===0?18:22;
      const fade=Math.exp(-rate*dt);
      for(let i=0;i<3;i++){
        const n=panel*3+i;
        const goal=length*(lean*M[m+i]-(i===1?1:0));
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
    follow(0,.057*side+.021*(l-r),18);
    follow(1,.006+.038*tension-.024*open,22);
    follow(2,-.006+.042*open-.013*smooth(.56,.90,open)*(1-.32*tension),15);
    follow(3,.034*(l-r)-.016*side,26);
  }
  // Project the binding and hem after interpolation. Their small folds can
  // lie inside a limb even if all the surrounding cage nodes are clear.
  lining(M,reset,lim,kit) {
    const {k,list,regions,p,first,offset,liningPrev,bones}=this;
    const v=this.centres,close=list===this.all;
    this.skinContact.update(M,this.j,this.w);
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
    for(let q=0;q<list.length;q++){
      const n=list[q],i=n*3, r=regions[n], y=p[first*3+i+1]/k;
      const x=v[i],h=v[i+1],z=v[i+2];
      v[i]+=offset[i];v[i+1]+=offset[i+1];v[i+2]+=offset[i+2];
      if(this.drape[i+1]){
        const b=r ? (r===1?14:18)*16 : 32;
        const lag=r ? kit[2+r] : kit[0]+kit[2];
        const billow=1+Math.min(.56,Math.abs(lag)*32);
        const w=load[r ? r+1 : p[first*3+i]>0?0:1];
        const dx=billow*this.drape[i]+w*this.pleat[i];
        const dy=billow*this.drape[i+1]+w*this.pleat[i+1];
        const dz=billow*this.drape[i+2]+w*this.pleat[i+2];
        for(let j=0;j<3;j++)v[i+j]+=M[b+j]*dx+M[b+4+j]*dy+M[b+8+j]*dz;
      }
      const slack=this.slack[n];
      if(slack){
        const t=r*3;
        v[i]+=slack*this.hang[t];
        v[i+1]+=slack*(this.hang[t+1]-.006*k);
        v[i+2]+=slack*this.hang[t+2];
        if(!r && y<1.35){
          // Gather the slack out over the waistband instead of pushing
          // the front panel flat against the stomach as it drops.
          const m=.016*k*slack*smooth(1.148,1.194,y)*smooth(1.35,1.205,y);
          const side=p[first*3+i]/k,front=p[first*3+i+2]/k+.037;
          for(let j=0;j<3;j++)v[i+j]+=m*(M[32+j]*side/.215+M[40+j]*front/.155);
        }
      }
      if(r){
        if(y<1.084){
          const hip=r===1?42:54,other=96-hip;
          // Flexion draws the back of the cuff up the thigh. Do this
          // before projecting against both shins on a crossover step.
          if(this.cuff[n]){
            const bone=(r===1?14:18)*16;
            const lift=this.cuff[n]*(r===1?bendL:bendR);
            for(let j=0;j<3;j++)v[i+j]+=lift*(M[bone+4+j]+.24*M[bone+8+j]);
          }
          this.repel(i,hip,hip+3,.143,.094,.058*k,v);
          this.repel(i,hip+3,hip+6,.096,.090,.056*k,v);
          this.repel(i,other+3,other+6,.095,.094,.042*k,v);
          this.repel(i,other,other+3,.126,.089,.045*k,v);
          this.repel(i,hip,hip+3,.117,.083,.048*k,v);
          this.repel(i,hip+3,hip+6,.085,.093,.048*k,v);
        }
      }else{
        if(y>1.38){
          const a=4*n,front=this.yoke[a],strap=this.yoke[a+1],back=this.yoke[a+2];
          const drop=this.neckline,px=p[first*3+i]/k,pz=p[first*3+i+2]/k+.043;
          const side=Math.max(-1,Math.min(1,px/.091));
          // The sides of the scoop draw in as its centre falls forward.
          // Let the outer edges roll down over the clavicle. The skin
          // projections below provide the support for each player's build.
          const dx=front*(drop[0]-side*(.004+.24*drop[2]));
          const dy=front*(drop[1]+side*drop[3])-
            strap*(.002+.006*smooth(.103,.166,Math.abs(px)))+back*(.34*side*drop[3]-.006+.005*side*side);
          const dz=front*(drop[2]-.34*side*drop[3])+
            back*(.002-.008*this.collarEase)-strap*.035*pz+
            this.yoke[a+3]*(.63+load[px>0?0:1]);
          for(let j=0;j<3;j++)v[i+j]+=M[48+j]*dx+M[52+j]*dy+M[56+j]*dz;
        }
        if(y>1.53){
          const g=smooth(1.53,1.655,y);
          const side=p[first*3+i+2]/k+.043;
          const nape=this.collarEase*k*smooth(1.675,1.776,y)*smooth(.012,-.048,side);
          const sx=p[first*3+i]<0?-1:1;
          const ease=roll*k*smooth(1.696,1.772,y)*smooth(.056,.106,Math.abs(p[first*3+i])/k)*
            smooth(.07,.015,side)*(tilt*sx>0?1:0);
          const lift=-.018*nape-.008*ease;
          if(ease>0)for(let j=0;j<3;j++)v[i+j]+=M[48+j]*sx*.021*ease;
          if(nape>0){
            const width=.013*nape*(p[first*3+i]<0?-1:1)*smooth(.02,.083,Math.abs(p[first*3+i]/k));
            for(let j=0;j<3;j++)v[i+j]+=M[48+j]*width-M[56+j]*.011*nape;
          }
          const push=.014*k*g*Math.max(-1,Math.min(1,side/.047))*
            smooth(.106,.183,Math.abs(p[first*3+i])/k)*smooth(1.77,1.635,y);
          v[i]+=M[52]*lift+M[56]*push;
          v[i+1]+=M[53]*lift+M[57]*push;
          v[i+2]+=M[54]*lift+M[58]*push;
          this.repel(i,9,12,.112,.105,.022*k,v);
          this.repel(i,12,15,.109,.099,.031*k,v);
          if(y>1.66){
            const ax=v[i]-bones[15],ay=v[i+1]-bones[16],az=v[i+2]-bones[17];
            const dy=(ax*M[84]+ay*M[85]+az*M[86])/k;
            const amount=smooth(-.04,.02,dy)*smooth(1.66,1.78,y);
            const u=ax*M[48]+ay*M[49]+az*M[50],w=ax*M[56]+ay*M[57]+az*M[58];
            const radius=Math.hypot(u,w)||1;
            const spread=amount*Math.max(0,(.13+.022*this.collarEase)*k-radius)/radius;
            for(let j=0;j<3;j++)v[i+j]+=spread*(u*M[48+j]+w*M[56+j])+.006*k*amount*M[52+j];
          }

        }
        if(this.gusset[n] || this.underarm[n]){
          const drop=(.79+.51*(p[first*3+i]<0?right:left))*this.underarm[n];
          for(let j=0;j<3;j++)v[i+j]+=M[56+j]*this.gusset[n]-M[52+j]*drop;
        }
        this.repel(i,21,24,.106,.070,.041*k,v);
        this.repel(i,33,36,.106,.070,.041*k,v);
      }
      for(let a=24;a<=36;a+=12){
        const finger=a===24?87:117;
        const dx=v[i]-bones[finger],dy=v[i+1]-bones[finger+1],dz=v[i+2]-bones[finger+2];
        const d=dx*dx+dy*dy+dz*dz;
        if(d<.047){
          if(r){
            // The hand passes outside the leg. Press the loose fabric
            // towards its own thigh before the fingertips reach the hem.
            const hip=r===1?42:54;
            const ax=bones[hip],ay=bones[hip+1],az=bones[hip+2];
            const ex=bones[hip+3]-ax,ey=bones[hip+4]-ay,ez=bones[hip+5]-az;
            const t=sat(((v[i]-ax)*ex+(v[i+1]-ay)*ey+(v[i+2]-az)*ez)/(ex*ex+ey*ey+ez*ez+1e-9));
            const ux=v[i]-ax-ex*t,uy=v[i+1]-ay-ey*t,uz=v[i+2]-az-ez*t;
            const l=Math.sqrt(ux*ux+uy*uy+uz*uz);
            const spare=Math.max(0,l-k*(.126-.045*t));
            const w=(1-smooth(.005,.032,d))*Math.min(.041*k,spare)/(l||1);
            v[i]-=ux*w;v[i+1]-=uy*w;v[i+2]-=uz*w;
          }
          this.repel(i,a+3,finger,.064,.062,.024*k,v);
          this.repel(i,finger-12,finger,.042,.059,.025*k,v);
          this.repel(i,finger,finger+6,.065,.058,.024*k,v);
        }
        this.repel(i,a,a+3,.078,.061,.035*k,v);
      }
      this.skinContact.project(v,i);
      if(close && !r && y>1.35)this.skinContact.project(v,i);
      const jump=reset || this.catchUp && !this.fresh[n];
      for(let j=0;j<3;j++){
        const goal=Math.max(-.062,Math.min(.062,v[i+j]-(j===0?x:j===1?h:z)));
        const prev=liningPrev[i+j];
        liningPrev[i+j]=offset[i+j]=jump?goal:prev+Math.max(-lim,Math.min(lim,goal-prev));
      }
    }
  }
  step(M,kit,ball,dt=1/60) {
    const {nodes,prev,x,edges,bones,lastRoot,delta,fac,mix,offset}=this;
    const target=this.pose(M,kit);
    const reset=!this.active || dt>.12 || sq(bones[0]-lastRoot[0])+sq(bones[1]-lastRoot[1])+sq(bones[2]-lastRoot[2])>.64;
    lastRoot.set(bones.subarray(0,3));
    const h=Math.max(.001,Math.min(dt,1/30));
    if(reset){x.set(target);prev.set(target);this.active=true;this.h=h}
    const drag=Math.exp(-h*14)*Math.min(2,h/this.h),gravity=h*h*9.81;
    this.h=h;
    for(let i=0;i<x.length;i+=3){
      const mob=nodes[i/3].mob, response=1/(1+h*h*(365+4600*(1-mob)));
      for(let n=i;n<i+3;n++){
        const now=x[n],predict=now+(now-prev[n])*drag-(n===i+1?gravity*mob:0);
        prev[n]=now;x[n]=target[n]+(predict-target[n])*response;
      }
    }
    for(let iter=0;iter<3;iter++){
      for(let n=0;n<edges.length;n+=4){
        const a=edges[n],b=edges[n+1];
        const dx=x[a]-x[b],dy=x[a+1]-x[b+1],dz=x[a+2]-x[b+2];
        const l=Math.sqrt(dx*dx+dy*dy+dz*dz+1e-12);
        const rest=edges[n+2], at=Math.sqrt(sq(target[a]-target[b])+sq(target[a+1]-target[b+1])+sq(target[a+2]-target[b+2]));
        const ref=rest+.74*(at-rest),v=(1-ref/l)*edges[n+3];
        x[a]-=dx*v;x[a+1]-=dy*v;x[a+2]-=dz*v;
        x[b]+=dx*v;x[b+1]+=dy*v;x[b+2]+=dz*v;
      }
      this.resolve(ball);
    }
    // Bound a single tick's deformation, including direction reversals when
    // contact switches legs. The corrections are relative to the moving skin.
    const blend=reset?1:1-Math.exp(-h*53),lim=1.05*h;
    for(let n=0;n<x.length;n++){
      const diff=(x[n]-target[n]-delta[n])*blend;
      delta[n]+=reset?diff:Math.max(-lim,Math.min(lim,diff));
    }
    const list=this.list;
    for(let q=0;q<list.length;q++){
      const i=list[q],n=i*4,a=mix[n],b=mix[n+1],c=mix[n+2],d=mix[n+3];
      for(let j=0;j<3;j++)offset[i*3+j]=delta[a+j]*fac[n]+delta[b+j]*fac[n+1]+delta[c+j]*fac[n+2]+delta[d+j]*fac[n+3];
    }
    this.suspend(M,h,reset);
    this.suspendCollar(M,Math.min(.12,Math.max(.001,dt)),reset);
    this.lining(M,reset,lim,kit);
    this.catchUp=false;
    return offset;
  }
}
