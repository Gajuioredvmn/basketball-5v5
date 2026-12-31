#ifdef __wasm_simd128__
#include <wasm_simd128.h>
#endif

// World-space PBD and lining projection, one instance per uniform.
// The buffers mirror the JS solver: double arithmetic, round to float at
// each write, never fuse a multiply-add or reorder constraints at a vertex.
using byte=unsigned char;
using u16=unsigned short;
constexpr int N=6000, A=12000, C=1450, E=6000;
struct Skin {byte joint[4],weight[4];};
static double factor[256];
struct Sphere {float x,y,z,r;};
static double M[1024],bones[132];
static float hang[9],neckline[4],load[4];
static double kit[5],ball[3];
static float p[3*N],drape[3*N],pleat[3*N],slack[N],yoke[4*N],cuff[N],gusset[N],underarm[N];
static byte sw[4*N],regions[N],fresh[N];
static Skin cloth[N],skin[A];
static Sphere base[A];
static u16 mix[4*N],ids[C],few[N],pins[N];
static float fac[4*N];
// The loader supplies four floats. bind() converts the two position
// offsets in place, once per uniform. Rest length and weight stay put.
struct Edge {
  union { float first; int a; };
  union { float second; int b; };
  float rest,weight;
};
static_assert(sizeof(Edge)==4*sizeof(float));
static Edge edges[E];
static double mobility[C],reference[E],radius[C];
static float hips[2*N],dryDrape[3*N],grip[4*C];
static double dryMobility[C],lastMoisture[4];
static float x[3*C],prev[3*C],target[3*C],delta[3*C];
static float centres[3*N],offset[3*N],liningPrev[3*N];
static short packed[3*N];
static int vertices,anchors,nodes,links;
static double k,scale,collarEase;
extern "C" void *ptr(int i){
  static void *const arrays[]={M,bones,hang,neckline,load,kit,ball,p,drape,pleat,slack,
    yoke,cuff,gusset,underarm,sw,regions,fresh,cloth,skin,base,mix,ids,few,pins,fac,
    edges,mobility,x,prev,target,delta,centres,offset,liningPrev,packed,hips,dryDrape,grip,dryMobility};
  return arrays[i];
}
extern "C" bool init(int n,int a,int c,int e,double size,double ease){
  if(n>N || a>A || c>C || e>E)return false;
  for(int i=0;i<256;i++)factor[i]=i/255.;
  vertices=n;anchors=a;nodes=c;links=e;k=size;scale=1/(.0701*k);collarEase=ease;
  return true;
}
static inline double min(double a,double b){return a<b?a:b;}
static inline double max(double a,double b){return a>b?a:b;}
static inline double sat(double x){return max(0,min(1,x));}
static inline double smooth(double a,double b,double x){
  double t=sat((x-a)/(b-a));return t*t*(3-2*t);
}
static inline double sq(double x){return x*x;}
static inline double sqrt(double x){return __builtin_sqrt(x);}
static inline double abs(double x){return __builtin_fabs(x);}
static inline double diff(double a,double b){return a-b;}
static inline void pose(const Skin &s,double x,double y,double z,double &u,double &v,double &w){
  u=v=w=0;
  for(int b=0;b<4 && s.weight[b];b++){
    const double *m=M+16*s.joint[b];
    double q=factor[s.weight[b]];
    u+=q*(m[0]*x+m[4]*y+m[8]*z+m[12]);
    v+=q*(m[1]*x+m[5]*y+m[9]*z+m[13]);
    w+=q*(m[2]*x+m[6]*y+m[10]*z+m[14]);
  }
}
// Bucket the posed anchors in contiguous runs. The reverse insertion order
// preserves the old linked-list accumulation order, including wrapped cells.
static Sphere posed[A];
#ifdef __wasm_simd128__
// Unaligned loads at the tail of a bucket can read up to three extra
// lanes. Storage includes these lanes, and the mask excludes them.
static float px[A+3],py[A+3],pz[A+3],pr[A+3];
#else
static Sphere sorted[A];
#endif
struct Bucket {u16 first,end;};
static Bucket bins[32768];
static u16 keys[A],occupied[A];
static int used;
// A vertex tests the eight cells around it. Mark the populated neighbours
// once per occupied cell. Bit order is the original xyz traversal order,
// including wraps on any of the three five-bit coordinates.
static byte neighbours[32768];
static inline int origin(int h,int j){
  return ((h-(j&1))&31) | ((h-((j&2)<<4))&992) | ((h-((j&4)<<8))&31744);
}
static inline int around(int h,int j){
  return ((h+(j&1))&31) | ((h+((j&2)<<4))&992) | ((h+((j&4)<<8))&31744);
}
static inline int cell(double v){return int(__builtin_floor(v))&31;}
static void grid(){
  // Sparse reset and prefix sum: only visit cells occupied by this player.
  for(int n=0;n<used;n++)bins[occupied[n]]={0,0};
  for(int n=0;n<used;n++)for(int j=0;j<8;j++)neighbours[origin(occupied[n],j)]=0;
  used=0;
  for(int n=0;n<anchors;n++){
    const Sphere &s=base[n];
    double u,v,w;pose(skin[n],s.x,s.y,s.z,u,v,w);
    posed[n]={float(u),float(v),float(w),s.r};
    int h=cell(u*scale)+32*cell(v*scale)+1024*cell(w*scale);
    keys[n]=h;
    if(!bins[h].end++)occupied[used++]=h;
  }
  int end=0;
  for(int n=0;n<used;n++){
    int h=occupied[n];
    for(int j=0;j<8;j++)neighbours[origin(h,j)]|=1<<j;
    Bucket &b=bins[h];
    end+=b.end;b.first=b.end=end;
  }
  for(int n=0;n<anchors;n++){
    const int i=--bins[keys[n]].first;
#ifdef __wasm_simd128__
    const Sphere &s=posed[n];
    px[i]=s.x;py[i]=s.y;pz[i]=s.z;pr[i]=s.r;
#else
    sorted[i]=posed[n];
#endif
  }
}
static inline void accumulate(double dx,double dy,double dz,double r,
                              double &rx,double &ry,double &rz,double &sum){
  double d2=dx*dx+dy*dy+dz*dz;
  if(d2>=r*r || d2<1e-12)return;
  double d=sqrt(d2),depth=r-d,weight=depth*depth,q=weight*depth/d;
  rx+=dx*q;ry+=dy*q;rz+=dz*q;sum+=weight;
}
static inline bool project(float *v,int i){
  double x=v[i],y=v[i+1],z=v[i+2];
  int a=cell(x*scale-.5),b=cell(y*scale-.5),c=cell(z*scale-.5);
  double rx=0,ry=0,rz=0,sum=0;
  int id=a+32*b+1024*c;
  for(unsigned mask=neighbours[id];mask;mask&=mask-1){
    int j=__builtin_ctz(mask);
    int h=around(id,j);
    const Bucket bin=bins[h];
#ifdef __wasm_simd128__
    // Only reject clearly separated anchors in float32. The inputs are
    // already floats. The 1e-5 guard exceeds rounding in the differences,
    // products and two sums. Recheck all candidates in the original order
    // in double, including near tangencies and coincident points.
    for(int start=bin.first;start<bin.end;start+=4){
      const v128_t dx4=wasm_f32x4_sub(wasm_f32x4_splat(x),wasm_v128_load(px+start));
      const v128_t dy4=wasm_f32x4_sub(wasm_f32x4_splat(y),wasm_v128_load(py+start));
      const v128_t dz4=wasm_f32x4_sub(wasm_f32x4_splat(z),wasm_v128_load(pz+start));
      const v128_t r4=wasm_v128_load(pr+start);
      v128_t d4=wasm_f32x4_add(wasm_f32x4_mul(dx4,dx4),wasm_f32x4_mul(dy4,dy4));
      d4=wasm_f32x4_add(d4,wasm_f32x4_mul(dz4,dz4));
      const v128_t limit=wasm_f32x4_mul(wasm_f32x4_mul(r4,r4),wasm_f32x4_splat(1.00001f));
      unsigned hits=wasm_i32x4_bitmask(wasm_f32x4_le(d4,limit));
      for(;hits;hits&=hits-1){
        const int n=start+__builtin_ctz(hits);
        if(n>=bin.end)break;
        accumulate(x-px[n],y-py[n],z-pz[n],pr[n],rx,ry,rz,sum);
      }
    }
#else
    for(int n=bin.first;n<bin.end;n++){
      const Sphere &s=sorted[n];
      accumulate(x-s.x,y-s.y,z-s.z,s.r,rx,ry,rz,sum);
    }
#endif
  }
  if(sum>0){
    double gain=1.22/sum;
    v[i]+=rx*gain;v[i+1]+=ry*gain;v[i+2]+=rz*gain;
    return true;
  }
  return false;
}
// Rest-pose weights do not change with the player pose or level of
// detail. Compute them once when the JS loader has copied the mesh.
struct Cut { double belly,strap,nape,push; };
static Cut cuts[N];
static void orderLinks(){
  // Reuse the empty anchor grid buffers while binding the garment.
  // Each link must follow every previous link incident to either end.
  // Within a level all writes are disjoint. Preserve the exact order of
  // operations at each vertex while spacing out dependent loads.
  static_assert(E+C<=A);
  u16 *depth=keys,*next=keys+E,*counts=occupied;
  for(int i=0;i<nodes;i++)next[i]=0;
  for(int i=0;i<links;i++)counts[i]=0;
  for(int i=0;i<links;i++){
    int a=int(edges[i].first)/3,b=int(edges[i].second)/3;
    int t=next[a]>next[b]?next[a]:next[b];
    next[a]=next[b]=t+1;
    depth[i]=t;
    counts[t]++;
  }
  for(int i=0,at=0;i<links;i++){
    int size=counts[i];
    counts[i]=at;
    at+=size;
  }
  // Stable counting sort, followed by an in-place permutation.
  for(int i=0;i<links;i++)depth[i]=counts[depth[i]]++;
  for(int i=0;i<links;i++)while(depth[i]!=i){
    int j=depth[i];
    Edge link=edges[i];
    edges[i]=edges[j];
    edges[j]=link;
    depth[i]=depth[j];depth[j]=j;
  }
}
extern "C" void bind(){
  orderLinks();
  // Endpoints are integer position offsets shipped alongside float weights.
  // Convert once instead of twice for each link on every solver sweep.
  for(int n=0;n<links;n++){
    edges[n].a=int(edges[n].first);
    edges[n].b=int(edges[n].second);
  }
  for(int n=0;n<vertices;n++){
    if(regions[n])continue;
    int i=n*3;
    double y=p[i+1]/k,px=abs(p[i]/k),side=p[i+2]/k+.043;
    Cut &c=cuts[n];
    c.belly=.016*k*slack[n]*smooth(1.148,1.194,y)*smooth(1.35,1.205,y);
    c.strap=.002+.006*smooth(.103,.166,px);
    c.nape=collarEase*k*smooth(1.675,1.776,y)*smooth(.012,-.048,side);
    c.push=.014*k*smooth(1.53,1.655,y)*max(-1,min(1,side/.047))*
      smooth(.106,.183,abs(p[i])/k)*smooth(1.77,1.635,y);
  }
}
static void pattern(bool close,int size,double left,double right){
  for(int q=0;q<size;q++){
    int n=close?q:pins[q],i=n*3,b=n*4;
    double shirt=factor[sw[b]],hem=factor[sw[b+1]],amt=shirt+.65*hem;
    double lag=p[i]>0?kit[3]:kit[4],kick=factor[sw[b+2]]*(p[i]>0?left:right);
    double u,v,w;
    pose(cloth[n],p[i]+kit[0]*amt,p[i+1]+kit[1]*shirt+abs(lag)*hem*.55+.108*kick,
         p[i+2]+kit[2]*amt+lag*hem+.012*kick,u,v,w);
    centres[i]=u;centres[i+1]=v;centres[i+2]=w;
  }
  for(int n=0;n<nodes;n++){
    for(int j=0;j<3;j++)target[n*3+j]=centres[ids[n]*3+j];
  }
}
// End points, axes and conservative boxes are common to all vertices and
// all three sweeps. Each axis is indexed by the first joint's xyz offset.
struct Segment {
  double x,y,z,dx,dy,dz,D,cx,cy,cz,hx,hy,hz;
  void set(int a,int b){
    x=bones[a];y=bones[a+1];z=bones[a+2];
    dx=bones[b]-x;dy=bones[b+1]-y;dz=bones[b+2]-z;
    D=dx*dx+dy*dy+dz*dz+1e-10;
    cx=x+dx*.5;cy=y+dy*.5;cz=z+dz*.5;
    hx=abs(dx)*.5;hy=abs(dy)*.5;hz=abs(dz)*.5;
  }
};
static Segment axis[132];
__attribute__((always_inline)) static inline void repel(int i,int a,double r,double R,double limit,float *v=x){
  const Segment &s=axis[a];
  const double px=v[i],py=v[i+1],pz=v[i+2],outer=max(r,R)*k;
  if(abs(py-s.cy)>s.hy+outer || abs(px-s.cx)>s.hx+outer || abs(pz-s.cz)>s.hz+outer)return;
  double ax=px-s.x,ay=py-s.y,az=pz-s.z;
  double f=sat((ax*s.dx+ay*s.dy+az*s.dz)/s.D);
  double nx=ax-f*s.dx,ny=ay-f*s.dy,nz=az-f*s.dz;
  double d=nx*nx+ny*ny+nz*nz,rr=(r+(R-r)*f)*k;
  if(d>=rr*rr || d<1e-9)return;
  double l=sqrt(d),push=min(limit,rr-l)/l;
  v[i]=px+nx*push;v[i+1]=py+ny*push;v[i+2]=pz+nz*push;
}
static void solve(double h,double drag,double gravity,bool reset,bool hasBall,double blend,double lim){
  for(int a=0;a<nodes;a++){
    double f=mobility[a],response=1/(1+h*h*(365+4600*(1-f)));
    radius[a]=(regions[ids[a]]?.048:.041)*k*sqrt(f);
    for(int i=a*3;i<a*3+3;i++){
      double now=reset?target[i]:x[i];
      double predict=now+(reset?0:(now-prev[i])*drag)-(i==a*3+1?gravity*f:0);
      prev[i]=now;x[i]=target[i]+(predict-target[i])*response;
    }
  }
  for(int n=0;n<links;n++){
    int a=edges[n].a,b=edges[n].b;
    double rest=edges[n].rest,at=sqrt(sq(diff(target[a],target[b]))+
      sq(diff(target[a+1],target[b+1]))+sq(diff(target[a+2],target[b+2])));
    reference[n]=rest+.74*(at-rest);
  }
  for(int iter=0;iter<3;iter++){
    for(int n=0;n<links;n++){
      int a=edges[n].a,b=edges[n].b;
      double dx=diff(x[a],x[b]),dy=diff(x[a+1],x[b+1]),dz=diff(x[a+2],x[b+2]);
      double l=sqrt(dx*dx+dy*dy+dz*dz+1e-12),v=(1-reference[n]/l)*edges[n].weight;
      x[a]-=dx*v;x[a+1]-=dy*v;x[a+2]-=dz*v;
      x[b]+=dx*v;x[b+1]+=dy*v;x[b+2]+=dz*v;
    }
    for(int a=0;a<nodes;a++){
      int i=a*3,zone=regions[ids[a]];
      double f=mobility[a];
      if(zone){
        int hip=zone==1?42:54;
        repel(i,hip,.122,.088,.013*f);
        repel(i,hip+3,.087,.062,.014*f);
        repel(i,96-hip,.106,.078,.008*f);
      }else{
        repel(i,0,.136,.135,.009*f);
        repel(i,21,.087,.056,.01*f);
        repel(i,33,.087,.056,.01*f);
      }
      repel(i,24,.058,.046,.009*f);
      repel(i,36,.058,.046,.009*f);
      if(hasBall){
        double ax=x[i]-ball[0],ay=x[i+1]-ball[1],az=x[i+2]-ball[2];
        double d=ax*ax+ay*ay+az*az;
        if(d<.015625 && d>1e-9){
          double l=sqrt(d),s=min(.014*f,.125-l)/l;
          x[i]+=ax*s;x[i+1]+=ay*s;x[i+2]+=az*s;
        }
      }
      double dx=diff(x[i],target[i]),dy=diff(x[i+1],target[i+1]),dz=diff(x[i+2],target[i+2]);
      double m=radius[a],d=dx*dx+dy*dy+dz*dz;
      if(d>m*m){
        double w=m/sqrt(d);
        x[i]=target[i]+dx*w;x[i+1]=target[i+1]+dy*w;x[i+2]=target[i+2]+dz*w;
      }
    }
  }
  for(int n=0;n<3*nodes;n++){
    double change=(diff(x[n],target[n])-delta[n])*blend;
    delta[n]+=reset?change:max(-lim,min(lim,change));
  }
}

// Re-evaluate from the dry garment, never from the previous wet result.
// The belt updates all LODs together. A paused replay can reuse both maps.
static void absorb(double collar,double pits,double torso,double belt,int hipSize){
  double *last=lastMoisture;
  if(last[3]!=belt){
    for(int j=0;j<hipSize;j+=2){
      const int i=hips[j];
      const double weight=belt*hips[j+1],air=1-.63*weight;
      drape[i]=dryDrape[i]*air;
      drape[i+1]=dryDrape[i+1]-.0048*k*weight;
      drape[i+2]=dryDrape[i+2]*air;
    }
  }else if(last[0]==collar && last[1]==pits && last[2]==torso)return;
  last[0]=collar;last[1]=pits;last[2]=torso;last[3]=belt;
  for(int a=0;a<nodes;a++){
    const float *q=grip+4*a;
    const double m=max(max(collar*q[0],pits*q[1]),max(torso*q[2],belt*q[3]));
    mobility[a]=dryMobility[a]*(1-.42*m);
  }
}
extern "C" void step(int size,int npose,int close,int reset,int catchUp,int hasBall,
  double h,double drag,double gravity,double blend,double lim,double flexL,double flexR,
  double left,double right,double roll,double tilt,double bendL,double bendR,
  double collar,double pits,double torso,double belt,int hipSize){
  absorb(collar,pits,torso,belt,hipSize);
  pattern(close,npose,flexL,flexR);
  grid();
  axis[0].set(0,9);
  axis[9].set(9,12);axis[12].set(12,15);
  for(int a=21;a<=33;a+=12){
    int finger=a==21?87:117;
    axis[a].set(a,a+3);axis[a+3].set(a+3,a+6);
    axis[a+6].set(a+6,finger);
    axis[finger-12].set(finger-12,finger);
    axis[finger].set(finger,finger+6);
  }
  for(int a=42;a<=54;a+=12){
    axis[a].set(a,a+3);axis[a+3].set(a+3,a+6);
  }
  solve(h,drag,gravity,reset,hasBall,blend,lim);
  const double fullness[]={1+min(.56,abs(kit[0]+kit[2])*32),
    1+min(.56,abs(kit[3])*32),1+min(.56,abs(kit[4])*32)};
  float *v=centres;
  for(int q=0;q<size;q++){
    int n=close?q:few[q],i=n*3,r=regions[n],m=n*4;
    int a0=mix[m],a1=mix[m+1],a2=mix[m+2],a3=mix[m+3];
    for(int j=0;j<3;j++)
      offset[i+j]=double(delta[a0+j])*fac[m]+double(delta[a1+j])*fac[m+1]+
        double(delta[a2+j])*fac[m+2]+double(delta[a3+j])*fac[m+3];
    double y=p[i+1]/k;
    const double x=v[i],h=v[i+1],z=v[i+2];
    v[i]+=offset[i];v[i+1]+=offset[i+1];v[i+2]+=offset[i+2];
    if(drape[i+1]){
      int b=r ? (r==1?14:18)*16 : 32;
      const double billow=fullness[r];
      const double w=load[r ? r+1 : p[i]>0?0:1];
      const double dx=billow*drape[i]+w*pleat[i];
      const double dy=billow*drape[i+1]+w*pleat[i+1];
      const double dz=billow*drape[i+2]+w*pleat[i+2];
      for(int j=0;j<3;j++)v[i+j]+=M[b+j]*dx+M[b+4+j]*dy+M[b+8+j]*dz;
    }
    const double dropWeight=slack[n];
    if(dropWeight){
      int t=r*3;
      v[i]+=dropWeight*hang[t];
      v[i+1]+=dropWeight*(hang[t+1]-.006*k);
      v[i+2]+=dropWeight*hang[t+2];
      if(!r && y<1.35){
        // Gather the slack out over the waistband instead of pushing
        // the front panel flat against the stomach as it drops.
        const double m=cuts[n].belly;
        const double side=p[i]/k,front=p[i+2]/k+.037;
        for(int j=0;j<3;j++)v[i+j]+=m*(M[32+j]*side/.215+M[40+j]*front/.155);
      }
    }
    if(r){
      if(y<1.084){
        int hip=r==1?42:54,other=96-hip;
        // Flexion draws the back of the cuff up the thigh. Do this
        // before projecting against both shins on a crossover step.
        if(cuff[n]){
          int bone=(r==1?14:18)*16;
          const double lift=cuff[n]*(r==1?bendL:bendR);
          for(int j=0;j<3;j++)v[i+j]+=lift*(M[bone+4+j]+.24*M[bone+8+j]);
        }
        repel(i,hip,.143,.094,.058*k,v);
        repel(i,hip+3,.096,.090,.056*k,v);
        repel(i,other+3,.095,.094,.042*k,v);
        repel(i,other,.126,.089,.045*k,v);
        repel(i,hip,.117,.083,.048*k,v);
        repel(i,hip+3,.085,.093,.048*k,v);
      }
    }else{
      if(y>1.38){
        int a=4*n; const double front=yoke[a],strap=yoke[a+1],back=yoke[a+2];
        const float *drop=neckline; const double px=p[i]/k,pz=p[i+2]/k+.043;
        const double side=max(-1,min(1,px/.091));
        // The sides of the scoop draw in as its centre falls forward.
        // Let the outer edges roll down over the clavicle. The skin
        // projections below provide the support for each player's build.
        const double dx=front*(drop[0]-side*(.004+.24*drop[2]));
        const double dy=front*(drop[1]+side*drop[3])-
          strap*cuts[n].strap+back*(.34*side*drop[3]-.006+.005*side*side);
        const double dz=front*(drop[2]-.34*side*drop[3])+
          back*(.002-.008*collarEase)-strap*.035*pz+
          yoke[a+3]*(.63+load[px>0?0:1]);
        for(int j=0;j<3;j++)v[i+j]+=M[48+j]*dx+M[52+j]*dy+M[56+j]*dz;
      }
      if(y>1.53){
        const double side=p[i+2]/k+.043;
        const double nape=cuts[n].nape;
        const double sx=p[i]<0?-1:1;
        const double ease=roll*k*smooth(1.696,1.772,y)*smooth(.056,.106,abs(p[i])/k)*
          smooth(.07,.015,side)*(tilt*sx>0?1:0);
        const double lift=-.018*nape-.008*ease;
        if(ease>0)for(int j=0;j<3;j++)v[i+j]+=M[48+j]*sx*.021*ease;
        if(nape>0){
          const double width=.013*nape*(p[i]<0?-1:1)*smooth(.02,.083,abs(p[i]/k));
          for(int j=0;j<3;j++)v[i+j]+=M[48+j]*width-M[56+j]*.011*nape;
        }
        const double push=cuts[n].push;
        v[i]+=M[52]*lift+M[56]*push;
        v[i+1]+=M[53]*lift+M[57]*push;
        v[i+2]+=M[54]*lift+M[58]*push;
        repel(i,9,.112,.105,.022*k,v);
        repel(i,12,.109,.099,.031*k,v);
        if(y>1.66){
          const double ax=v[i]-bones[15],ay=v[i+1]-bones[16],az=v[i+2]-bones[17];
          const double dy=(ax*M[84]+ay*M[85]+az*M[86])/k;
          const double amount=smooth(-.04,.02,dy)*smooth(1.66,1.78,y);
          const double u=ax*M[48]+ay*M[49]+az*M[50],w=ax*M[56]+ay*M[57]+az*M[58];
          const double radius=(u || w)?sqrt(u*u+w*w):1;
          const double spread=amount*max(0,(.13+.022*collarEase)*k-radius)/radius;
          for(int j=0;j<3;j++)v[i+j]+=spread*(u*M[48+j]+w*M[56+j])+.006*k*amount*M[52+j];
        }

      }
      if(gusset[n] || underarm[n]){
        const double drop=(.79+.51*(p[i]<0?right:left))*underarm[n];
        for(int j=0;j<3;j++)v[i+j]+=M[56+j]*gusset[n]-M[52+j]*drop;
      }
      repel(i,21,.106,.070,.041*k,v);
      repel(i,33,.106,.070,.041*k,v);
    }
    for(int a=24;a<=36;a+=12){
      int finger=a==24?87:117;
      const double dx=v[i]-bones[finger],dy=v[i+1]-bones[finger+1],dz=v[i+2]-bones[finger+2];
      const double d=dx*dx+dy*dy+dz*dz;
      if(d<.047){
        if(r){
          // The hand passes outside the leg. Press the loose fabric
          // towards its own thigh before the fingertips reach the hem.
          int hip=r==1?42:54;
          const double ax=bones[hip],ay=bones[hip+1],az=bones[hip+2];
          const double ex=bones[hip+3]-ax,ey=bones[hip+4]-ay,ez=bones[hip+5]-az;
          // Continuous position along the thigh. Truncating to an int
          // pulled the whole inner panel toward the hip up to the knee.
          const double t=sat(((v[i]-ax)*ex+(v[i+1]-ay)*ey+(v[i+2]-az)*ez)/(ex*ex+ey*ey+ez*ez+1e-9));
          const double ux=v[i]-ax-ex*t,uy=v[i+1]-ay-ey*t,uz=v[i+2]-az-ez*t;
          const double l=sqrt(ux*ux+uy*uy+uz*uz);
          const double spare=max(0,l-k*(.126-.045*t));
          const double w=(1-smooth(.005,.032,d))*min(.041*k,spare)/(l?l:1);
          v[i]-=ux*w;v[i+1]-=uy*w;v[i+2]-=uz*w;
        }
        repel(i,a+3,.064,.062,.024*k,v);
        repel(i,finger-12,.042,.059,.025*k,v);
        repel(i,finger,.065,.058,.024*k,v);
      }
      repel(i,a,.078,.061,.035*k,v);
    }
    // A second projection at a point with no overlap is an exact no-op.
    if(project(v,i) && close && !r && y>1.35)project(v,i);
    bool jump=reset || (catchUp && !fresh[n]);
    for(int j=0;j<3;j++){
      const double goal=max(-.062,min(.062,v[i+j]-(j==0?x:j==1?h:z)));
      const double last=liningPrev[i+j];
      liningPrev[i+j]=offset[i+j]=jump?goal:last+max(-lim,min(lim,goal-last));
      packed[i+j]=short(__builtin_floor(double(offset[i+j])*32767+.5));
    }
    // Keep the undamped skinned point for the court binding pass.
    if(r){v[i]=x;v[i+1]=h;v[i+2]=z;}
  }
}
