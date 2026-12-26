// The seam pass runs after skinning, cloth, shoulder shaping and ball contact.
// Freestanding C++ so the court and the offline audit use the same equations.
// Distances are in metres. Indices are 16-bit on all current player rigs.
namespace seams {
using Byte = unsigned char;
using Index = unsigned short;
inline float min(float x,float y){return x<y?x:y;}
inline float max(float x,float y){return x>y?x:y;}
inline float abs(float x){return __builtin_fabsf(x);}
inline float clamp(float x,float a,float b){return min(b,max(a,x));}
constexpr int N=27000, F=46000;
struct V {
    float x,y,z;
    V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
    V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
    V operator*(float s)const{return {x*s,y*s,z*s};}
    float dot(V b)const{return x*b.x+y*b.y+z*b.z;}
    V cross(V b)const{return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
    float at(int c)const{return c==0?x:c==1?y:z;}
};
struct Vert{V p;Byte j[4],w[4],sw[4];};
struct Tri{Index i,j,k,g;};
struct Box{
    V a,b;
    void init(V p){a=b=p;}
    void add(V p){a={min(a.x,p.x),min(a.y,p.y),min(a.z,p.z)};b={max(b.x,p.x),max(b.y,p.y),max(b.z,p.z)};}
    bool touches(const Box& v)const{
       return b.x>=v.a.x && b.y>=v.a.y && b.z>=v.a.z && a.x<=v.b.x && a.y<=v.b.y && a.z<=v.b.z;
    }
};

static Vert vert[N];
static Tri tri[F];
static V points[N],base[N];
static short output[3*N];
static float frame[841];
static int size,split,root[6],nodeCount;
struct Node {Box box; int l,r;};
static Node tree[F];
static Box bounds[F];
static V centre(int i){
 const Tri &a=tri[i];return vert[a.i].p+vert[a.j].p+vert[a.k].p;
}
// Split in rest space once. Refitting a short strip costs less than a
// deep one-triangle tree on mobile CPUs. A negative child encodes a leaf.
int build(int a,int b,int depth){
 const int index=nodeCount++;
 Node &node=tree[index];
 if(b-a<=6||depth>25){node.l=~a;node.r=b;return index;}
 Box box;box.init(centre(a));
 for(int i=a+1;i<b;i++)box.add(centre(i));
 V size=box.b-box.a;int k=size.y>size.x?1:0;
 if(size.z>size.at(k))k=2;
 const float mid=.5f*(box.a.at(k)+box.b.at(k));
 int split=a;
 for(int i=a;i<b;i++)if(centre(i).at(k)<mid){
    const Tri swap=tri[split];tri[split++]=tri[i];tri[i]=swap;
 }
 if(split==a||split==b)split=(a+b)/2;
 node.l=build(a,split,depth+1);node.r=build(split,b,depth+1);
 return index;
}
void refit(){
 for(int i=nodeCount-1;i>=0;--i){
   Node &n=tree[i];
   if(n.l<0){
     for(int j=~n.l;j<n.r;++j){
       const Tri &f=tri[j];Box &b=bounds[j];
       b.init(points[f.i]);b.add(points[f.j]);b.add(points[f.k]);
       if(j==~n.l)n.box=b;else{n.box.add(b.a);n.box.add(b.b);}
     }
   }else{
     n.box=tree[n.l].box;
     n.box.add(tree[n.r].box.a);n.box.add(tree[n.r].box.b);
   }
 }
}
bool pierce(V a,V b,V u,V v,V w){
    V d=b-a,e=v-u,f=w-u,h=d.cross(f);
    float det=e.dot(h);if(abs(det)<1e-12f)return false;
    V s=a-u;float x=h.dot(s)/det;if(x<0||x>1)return false;
    V q=s.cross(e);float y=d.dot(q)/det;if(y<0||x+y>1)return false;
    float t=f.dot(q)/det;return t>1e-5f&&t<.99999f;
}
bool hit(const Tri&f,const Tri&g){
    V a=points[f.i],b=points[f.j],c=points[f.k],u=points[g.i],v=points[g.j],w=points[g.k];
    return pierce(a,b,u,v,w)||pierce(b,c,u,v,w)||pierce(c,a,u,v,w)
        ||pierce(u,v,a,b,c)||pierce(v,w,a,b,c)||pierce(w,u,a,b,c);
}
float flex(const float*M){
    float u=clamp((M[4]*M[20]+M[5]*M[21]+M[6]*M[22]+.19f)/.99f,0.f,1.f);
    return 1-u*u*(3-2*u);
}
float playerScale=0;
float smooth(float a,float b,float x){
    float u=clamp((x-a)/(b-a),0.f,1.f);
    return u*u*(3-2*u);
}
float shrug(const float* M,int side){
    auto c=M+3*16,b=M+(side?10:6)*16;
    float dot=0;
    for(int j=0;j<3;j++)dot+=c[j+4]*(b[j]*(side?-.998f:.998f)-b[j+8]*.065f);
    float u=clamp((dot-.025f)/.405f,0.f,1.f);
    return u*u*(3-2*u);
}
void deform(float*M,int first,const short*c){
    const float*l=M+832;
    float lift[2]={shrug(M,0),shrug(M,1)};
    float bend[2]={flex(M+14*16),flex(M+18*16)};
    for(int i=0;i<size;i++){
        const Vert &v=vert[i];V p=v.p,pt={};
        if(i>=first){
            float h=v.sw[1]/255.f, s=v.sw[0]/255.f, amp=s+.65f*h;
            int side=p.x>0?0:1;float fall=v.sw[2]/255.f*bend[side];
            p.x+=l[0]*amp;p.y+=l[1]*s+abs(l[3+side])*h*.55f+.108f*fall;
            p.z+=l[2]*amp+l[3+side]*h+.012f*fall;
        }
        for(int j=0;j<4&&v.w[j];j++){
            const float*t=M+16*int(v.j[j]);
            float w=v.w[j]/255.f;
            pt.x+=w*(t[0]*p.x+t[4]*p.y+t[8]*p.z+t[12]);
            pt.y+=w*(t[1]*p.x+t[5]*p.y+t[9]*p.z+t[13]);
            pt.z+=w*(t[2]*p.x+t[6]*p.y+t[10]*p.z+t[14]);
        }
        if(c&&i>=first){
            auto o=c+(i-first)*3;
            pt=pt+V{float(o[0]),float(o[1]),float(o[2])}*(1.f/32767);
        }
        if(playerScale && v.p.y>1.3054f*playerScale && abs(v.p.x)<.4708f*playerScale){
            auto m=M+48;
            V q=(pt-V{m[12],m[13],m[14]})*(1/playerScale);
            V up={m[4],m[5],m[6]};
            float y=q.dot(up),a=q.dot({m[0],m[1],m[2]}),x=abs(a);
            if(x>.065f && x<.34f && y>1.65f && y<1.97f){
                float h=lift[a<0],z=q.dot({m[8],m[9],m[10]});
                if(i>=first){
                    float ease=.011f*smooth(1.716f,1.782f,v.p.y/playerScale)*
                        smooth(.077f,.126f,abs(v.p.x)/playerScale)*smooth(.33f,.64f,h);
                    pt=pt+up*(playerScale*ease);
                    y+=ease;
                }
                float w=(1-smooth(1.79f,1.843f,v.p.y/playerScale))*
                    smooth(.065f,.125f,x)*(1-smooth(.188f,.303f,x))*
                    smooth(1.689f+.016f*h,1.768f+.018f*h,y)*
                    (1-smooth(1.878f,1.958f,y))*(1-smooth(.087f,.165f,abs(z+.045f)));
                float d=.71f*(1.815f+.046f*h-.012f*smooth(.16f,.264f,x)-y);
                pt=pt+up*(playerScale*w*d);
            }
        }
        if(abs(v.p.x)>.42f && M[838]>-1){
          V d=pt-V{M[837],M[838],M[839]};
          float dist=__builtin_sqrtf(d.dot(d));
          pt=pt+d*(clamp(.12f-dist,0.f,.018f)*smooth(.035f,.085f,dist)/max(.001f,dist));
        }
        base[i]=points[i]=pt;
    }
}
V jp[22],B[22];
void setup(const float*M){
 for(int j=0;j<22;j++){
  V a=jp[j];auto r=M+16*j;
  B[j]=V{r[12],r[13],r[14]}+V{r[0],r[1],r[2]}*a.x+V{r[4],r[5],r[6]}*a.y+V{r[8],r[9],r[10]}*a.z;
 }
}
V away(V p,int i){
 V a=p-B[i],b=B[i+1]-B[i];
 return a-b*clamp(a.dot(b)/(1e-8f+b.dot(b)),0.f,1.f);
}
int arm(int j){
 if(j==8||j==9||j==22||j==50|| (j>=24&&j<34))return 1;
 if(j==12||j==13||j==23||j==51||(j>=34&&j<44))return 2;
 return 0;
}
// Cluster seam contacts before projection. Adjacent triangles on the same
// muscle share the response, including the reverse side of a folded cuff.
struct Patch {V p,normal; float weight; int side;};
Patch list[48];int patches;
V unit(V v){return v*(1.f/__builtin_sqrtf(v.dot(v)+1.e-16f));}
void addPair(Tri a, Tri b){
   V x=points[a.i],y=points[a.j],z=points[a.k];
   V u=points[b.i],v=points[b.j],w=points[b.k];
   V p=(x+y+z+u+v+w)*(1.f/6),d=(y-x).cross(z-x);
   int part=a.g*10+b.g;
   int jnt=vert[a.i].j[0];
   int h=arm(jnt);
   if(h)part=70+h;
   else if(jnt==5)part=60;
   else if(a.g==3)part=vert[a.i].p.x>0?31:32;
   // Keep a cuff hitting the opposite thigh separate from contacts
   // with its own thigh. The two panels need different release directions.
   if((part==31 && vert[b.i].j[0]==18)||(part==32 && vert[b.i].j[0]==14))part+=10;
   V no=unit(d);
   if(no.dot(no)<.01f)return;
   // A lifted clavicle can fold the skin back under the top binding.
   // Normals then point at each other. Use the chest's up direction at
   // this narrow band so both sides of the fold give way together.
   if(part==12 && (jnt==4||jnt==6||jnt==10) &&
      vert[b.i].p.y>1.766f*playerScale && abs(vert[b.i].p.z/playerScale+.045f)<.060f){
      const float *m=frame+48;
      no=unit(V{m[4],m[5],m[6]}+no*.08f);
   }
   if(h){
      V wrist=B[h==1?9:13];
      V d=away(wrist,0);
      const int axes[]={1,2,14,18};for(int k:axes){
        V dd=away(wrist,k); if(dd.dot(dd)<d.dot(d))d=dd;
      }
      no=unit(d)*-1.f;
   }
   if(part==60)no=unit(no+unit(p-B[5])*.5f);
   int j=0;
   for(;j<patches;j++){
     Patch &m=list[j];V r=p-m.p;
     if(m.side==part && (h || (r.dot(r)<.0072f && no.dot(m.normal)>-.4f*m.weight))){
        m.weight+=1;m.p=m.p+r*(1/m.weight);m.normal=m.normal+no;
        return;
     }
   }
   if(patches<48)list[patches++]={p,no,1,part};
}

void collect(int a,int b){
 const auto &x=tree[a], &y=tree[b];
 if(!x.box.touches(y.box))return;
 if(x.l<0&&y.l<0){
   for(int i=~x.l;i<x.r;i++){
     if(!bounds[i].touches(y.box))continue;
     for(int j=~y.l;j<y.r;j++)
        if(bounds[i].touches(bounds[j]) && hit(tri[i],tri[j]))addPair(tri[i],tri[j]);
   }
 }else if(y.l<0 || (x.l>=0 && x.r-x.l>=y.r-y.l)){
   collect(x.l,b);collect(x.r,b);
 }else{collect(a,y.l);collect(a,y.r);}
}
static bool pivot[3];
void relax(int n,int first,int iter){
    for(int j=0;j<patches;j++){
      Patch &m=list[j];V norm=unit(m.normal);
      if(m.side>70){
        int side=m.side-70;
        float l=.009f+min(1.f,m.weight/30.f)*.018f;
        // A folded arm can bring the fingertips back inside the binding
        // even at the projection limit. Roll the whole forearm out about
        // the elbow. Use one rotation for the palm and all five fingers.
        if(iter>=4){
          V elbow=B[side==1?8:12],r=m.p-elbow;
          V axis=unit(norm.cross(r));
          float sn=min(.024f,l/(__builtin_sqrtf(r.dot(r))+.001f));
          float cs=__builtin_sqrtf(1-sn*sn);
          for(int i=0;i<first;i++){
            if(arm(vert[i].j[0])!=side)continue;
            V d=points[i]-elbow;
            float w=smooth(.0004f,.0081f,d.dot(d));
            V delta=axis.cross(d)*sn+(axis*axis.dot(d)-d)*(1-cs);
            points[i]=points[i]+delta*w;
          }
          pivot[side]=true;
          continue;
        }
        for(int i=0;i<first;i++){
          int joint=vert[i].j[0];
          if(arm(joint)!=side)continue;
          V d=points[i]-B[side==1?8:12]; float w=smooth(.001f,.090f,d.dot(d));
          points[i]=points[i]-norm*(l*w);
        }
        continue;
      }
      const bool other=m.side==41||m.side==42;
      const int side=other?m.side-10:m.side;
      bool leg=side==31||side==32;
      // Creases between the thighs can give neighbouring triangles
      // opposing normals. After three unsuccessful local corrections,
      // push out from the nearest thigh axis, leaving shin contacts alone.
      if(leg && (other || iter>=3)){
        const int hip=side==31?14:18;
        const V radial=away(m.p,hip),shin=away(m.p,hip+1);
        const float d2=radial.dot(radial);
        if(d2>.0004f && d2<shin.dot(shin)){
          // A trapped panel must slide back towards its own leg. The
          // difference of radial offsets joins the closest axis points.
          V direction=other?radial-away(m.p,hip==14?18:14):radial;
          if(direction.dot(direction)>1.e-8f)norm=unit(direction);
        }
      }
      bool collar=m.side==60;
      float r=collar?.108f:leg?.118f:.108f;
      float l=.002f+.00031f*min(22.f,m.weight);
      float share=collar?.49f:leg?.36f:.51f;
      for(int i=0;i<n;i++){
        V d=points[i]-m.p;
        float w=1-d.dot(d)/(r*r);
        if(w<=0)continue;
        int joint=vert[i].j[0];
        if(i<first){
          if(collar && joint!=5)continue;
          if(leg && ((vert[i].p.x>0?31:32)!=side||joint<14||joint>=22))continue;
          if(!leg && !collar && joint==5)continue;
        }
        points[i]=points[i]+norm*((i<first?-share:1-share)*l*w*w);
      }
    }
}

// Correct coordinates are expressed relative to the *posed* surface.
// Keep the correction separate from the spring state to avoid feedback.
static short cloth[N*3];
extern "C" {
void* ptr(int i){
  switch(i){
    case 0:return vert;case 1:return tri;case 2:return jp;
    case 3:return frame;case 4:return cloth;default:return output;
  }
}
int prepare(int n,int first,int faces,float scale){
 if(n>N||faces>F||first>=n||first<1)return 0;
 size=n;split=first;nodeCount=0;playerScale=scale;
 int begin=0;
 for(int g=1;g<=5;g++){
   int end=begin;
   while(end<faces && tri[end].g==g)end++;
   if(end==begin)return 0;
   root[g]=build(begin,end,0);begin=end;
 }
 return begin==faces;
}
int solve(){
 setup(frame);
 deform(frame,split,cloth);
 int step=0;
 pivot[1]=pivot[2]=false;
 for(;;){
   refit();patches=0;
   collect(root[1],root[2]);collect(root[3],root[4]);
   collect(root[5],root[2]);collect(root[5],root[4]);collect(root[1],root[4]);
   if(!patches||step==26)break;
   relax(size,split,step++);
   // Test the exact normalised short values in the next iteration. A
   // rounded contact near the hem can re-enter a neighbouring triangle.
   for(int i=0;i<size;i++){
    V d=points[i]-base[i];float len=__builtin_sqrtf(d.dot(d));
    float limit=(i<split && pivot[arm(vert[i].j[0])])?.087f:.041f;
    // At full overhead extension the deltoid can still press through
    // the strap. Let the knit yield further locally without compressing
    // the shoulder joint or changing the limits at the waist and cuffs.
    if(step>10 && i>=split)
      limit+=.013f*smooth(1.69f,1.79f,vert[i].p.y/playerScale)*smooth(10,15,step);
    float gain=32767*min(1.f,limit/(len+1e-9f));
    for(int k=0;k<3;k++)output[i*3+k]=short(__builtin_nearbyintf(d.at(k)*gain));
    const short* q=output+3*i;
    points[i]=base[i]+V{float(q[0]),float(q[1]),float(q[2])}*(1.f/32767);
   }
 }
 return patches?-step:step;
}
}
}
