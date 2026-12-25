// Offline check on the exported (visible) triangle mesh, including cloth deformation.
// Build with g++ -std=c++17 -O3 -march=native tools/athletes/contact.cpp -o contact
#include <cstdio>
#include <vector>
#include <algorithm>
#include <cmath>
#include <cassert>
#include <filesystem>
#include <string>
using namespace std;
namespace fs=std::filesystem;
struct V {
    float x,y,z;
    V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
    V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
    V operator*(float s)const{return {x*s,y*s,z*s};}
    float dot(V b)const{return x*b.x+y*b.y+z*b.z;}
    V cross(V b)const{return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
    float at(int c)const{return c==0?x:c==1?y:z;}
};
struct Vert{V p;float j[4],w[4],sw[3];};
struct Tri{int i,j,k,g;};
struct Box{
    V a,b;
    void init(V p){a=b=p;}
    void add(V p){a={min(a.x,p.x),min(a.y,p.y),min(a.z,p.z)};b={max(b.x,p.x),max(b.y,p.y),max(b.z,p.z)};}
    bool touches(const Box& v)const{
       return b.x>=v.a.x && b.y>=v.a.y && b.z>=v.a.z && a.x<=v.b.x && a.y<=v.b.y && a.z<=v.b.z;
    }
};
vector<V> points;
vector<Tri> tri;
vector<Vert> vert;
struct Node {Box box;int left=-1,right=-1,face=-1;};
vector<Node> tree;
V centroid(int t){
    auto f=tri[t];return vert[f.i].p+vert[f.j].p+vert[f.k].p;
}
int build(vector<int>& faces,int start,int end){
    int n=tree.size();tree.emplace_back();
    if(start+1==end){tree[n].face=faces[start];return n;}
    Box box;box.init(centroid(faces[start]));
    for(int i=start+1;i<end;i++)box.add(centroid(faces[i]));
    V size=box.b-box.a;
    int axis=size.x>size.y?0:1;if(size.z>size.at(axis))axis=2;
    int m=(start+end)/2;
    nth_element(faces.begin()+start,faces.begin()+m,faces.begin()+end,[axis](int a,int b){return centroid(a).at(axis)<centroid(b).at(axis);});
    int x=build(faces,start,m),y=build(faces,m,end);
    tree[n].left=x;tree[n].right=y;return n;
}
void refit(){
    for(int i=int(tree.size())-1;i>=0;i--){
        auto &n=tree[i];
        if(n.face>=0){
            const auto&t=tri[n.face];n.box.init(points[t.i]);n.box.add(points[t.j]);n.box.add(points[t.k]);
        }else{
            n.box=tree[n.left].box;n.box.add(tree[n.right].box.a);n.box.add(tree[n.right].box.b);
        }
    }
}
bool pierce(V a,V b,V u,V v,V w){
    V d=b-a,e=v-u,f=w-u,h=d.cross(f);
    float det=e.dot(h);if(fabsf(det)<1e-12f)return false;
    V s=a-u;float x=h.dot(s)/det;if(x<0||x>1)return false;
    V q=s.cross(e);float y=d.dot(q)/det;if(y<0||x+y>1)return false;
    float t=f.dot(q)/det;return t>1e-5f&&t<.99999f;
}
bool hit(const Tri&f,const Tri&g){
    V a=points[f.i],b=points[f.j],c=points[f.k],u=points[g.i],v=points[g.j],w=points[g.k];
    return pierce(a,b,u,v,w)||pierce(b,c,u,v,w)||pierce(c,a,u,v,w)
        ||pierce(u,v,a,b,c)||pierce(v,w,a,b,c)||pierce(w,u,a,b,c);
}
int overlap(int a,int b){
    const auto&A=tree[a];const auto&B=tree[b];if(!A.box.touches(B.box))return 0;
    if(A.face>=0&&B.face>=0)return int(hit(tri[A.face],tri[B.face]));
    if(B.face>=0 || (A.face<0&& A.right-A.left>B.right-B.left))return overlap(A.left,b)+overlap(A.right,b);
    return overlap(a,B.left)+overlap(a,B.right);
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
template<class T> void deform(float*M,int first,const T*c){
    const float*l=M+832;
    float lift[2]={shrug(M,0),shrug(M,1)};
    float bend[2]={flex(M+14*16),flex(M+18*16)};
    for(int i=0;i<int(vert.size());i++){
        const Vert &v=vert[i];V p=v.p,pt={};
        if(i>=first){
            float h=v.sw[1]/255, s=v.sw[0]/255, amp=s+.65f*h;
            int side=p.x>0?0:1;float fall=v.sw[2]/255*bend[side];
            p.x+=l[0]*amp;p.y+=l[1]*s+fabs(l[3+side])*h*.55f+.108f*fall;
            p.z+=l[2]*amp+l[3+side]*h+.012f*fall;
        }
        for(int j=0;j<4&&v.w[j];j++){
            const float*t=M+16*int(v.j[j]);
            float w=v.w[j]/255;
            pt.x+=w*(t[0]*p.x+t[4]*p.y+t[8]*p.z+t[12]);
            pt.y+=w*(t[1]*p.x+t[5]*p.y+t[9]*p.z+t[13]);
            pt.z+=w*(t[2]*p.x+t[6]*p.y+t[10]*p.z+t[14]);
        }
        if(c&&i>=first){
            auto o=c+(i-first)*3;
            pt=pt+V{float(o[0]),float(o[1]),float(o[2])}*(sizeof(T)==1?.0005f:1.f/32767);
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
        points[i]=pt;
    }
}
#ifndef VIEW_ONLY
int main(int argc,char**argv){
    fs::path p(argv[1]);int n,t,first;FILE*f=fopen((p/"surface.bin").c_str(),"rb");assert(f);
    assert(fread(&n,4,1,f)&&fread(&t,4,1,f)&&fread(&first,4,1,f));
    points.resize(n);vert.resize(n);tri.resize(t);
    assert(fread(vert.data(),sizeof(Vert),n,f)==size_t(n));
    assert(fread(tri.data(),sizeof(Tri),t,f)==size_t(t));
    // Legacy captures stop at the end of the triangles.
    if(fread(&playerScale,4,1,f)!=1)playerScale=0;
    fclose(f);
    vector<int> by[8];int root[8]={};
    for(int i=0;i<t;i++)if(tri[i].g>0&&tri[i].g<=5)by[tri[i].g].push_back(i);
    for(int i=1;i<=5;i++){assert(!by[i].empty());root[i]=build(by[i],0,by[i].size());}
    vector<signed char> cloth(3*(n-first));float frame[841];
    for(const auto& entry:fs::directory_iterator(p)){
        auto name=entry.path();if(name.extension()!=".f32")continue;
        if(argc>2&&name.stem()!=argv[2])continue;
        auto base=name.stem().string();
        FILE *m=fopen(name.c_str(),"rb"),*c=fopen((p/(base+".cloth")).c_str(),"rb");
        assert(m&&c);
        int k=0;
        while(fread(frame,sizeof(float),841,m)==841){
            assert(fread(cloth.data(),1,cloth.size(),c)==cloth.size());
            deform(frame,first,cloth.data());refit();
            printf("%s,%d,%d,%d,%d,%d,%d\n",base.c_str(),k++,overlap(root[1],root[2]),overlap(root[3],root[4]),overlap(root[5],root[2]),overlap(root[5],root[4]),overlap(root[1],root[4]));
        }
        fclose(m);fclose(c);fflush(stdout);
    }
}
#endif
