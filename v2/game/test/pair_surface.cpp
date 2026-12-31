// Recreate the two displayed poses with their actual fabric and contact attributes.
// No iteration/relaxation: this probes the *residual* geometry, even on frames
// where the GPU was sent new bones with a previous frame's cloth buffer.
#include "../tools/athletes/seams.cpp"
using namespace seams;
struct Peer {
    int roots[6];
    Tri faces[F];
    Node nodes[F];
    V xyz[N];
};
static Peer other;
bool intersect(int a,int b){
    const Node &x=tree[a],&y=other.nodes[b];
    if(!x.box.touches(y.box))return false;
    if(x.l>=0 && (y.l<0 || x.r-x.l>=y.r-y.l))
        return intersect(x.l,b)||intersect(x.r,b);
    if(y.l>=0)return intersect(a,y.l)||intersect(a,y.r);
    for(int i=~x.l;i<x.r;i++){
        if(!bounds[i].touches(y.box))continue;
        auto t=tri[i];
        V a=points[t.i],b=points[t.j],c=points[t.k];
        for(int j=~y.l;j<y.r;j++){
            auto s=other.faces[j];
            V u=other.xyz[s.i],v=other.xyz[s.j],w=other.xyz[s.k];
            if(pierce(a,b,u,v,w)||pierce(b,c,u,v,w)||pierce(c,a,u,v,w)
                ||pierce(u,v,a,b,c)||pierce(v,w,a,b,c)||pierce(w,u,a,b,c))return true;
        }
    }
    return false;
}
// Opposite arms of the same athlete. Ignore the seam connecting a hand
// to its own wrist, but do not exempt a hand running through the far cuff.
static bool across(int a,int b,bool otherArm){
    const Node &x=tree[a],&y=tree[b];
    if(!x.box.touches(y.box))return false;
    if(x.l>=0 && (y.l<0 || x.r-x.l>=y.r-y.l))
        return across(x.l,b,otherArm)||across(x.r,b,otherArm);
    if(y.l>=0)return across(a,y.l,otherArm)||across(a,y.r,otherArm);
    for(int i=~x.l;i<x.r;i++){
        if(!bounds[i].touches(y.box))continue;
        for(int j=~y.l;j<y.r;j++){
            if(!bounds[i].touches(bounds[j]))continue;
            // The upper-body partition also contains the head. A
            // finger can clip the cheek on either side of the face.
            if(otherArm && vert[tri[j].i].j[0]!=5 &&
               (vert[tri[i].i].p.x>0)==(vert[tri[j].i].p.x>0))continue;
            if(hit(tri[i],tri[j]))return true;
        }
    }
    return false;
}
extern "C" {
// In the footwork drill the sample uses group 3 for the left leg
// and shoe and group 5 for the right, at the LOD drawn by the camera.
int crossedFeet(){
    return across(root[3],root[5],false);
}
int screenHands(){
    return across(root[5],root[5],true) | (across(root[5],root[1],true)<<1)
        | (across(root[5],root[2],false)<<2) | (across(root[5],root[4],false)<<3);
}
void* buffer(int i){
    if(i==0)return root;
    if(i==1)return tree;
    if(i==2)return points;
    if(i==3)return other.roots;
    if(i==4)return other.nodes;
    if(i==5)return other.xyz;
    return other.faces;
}
// Report calf / thigh and shorts patches separately from upper-body ones.
// Part IDs 41 and 42 refer to the opposite leg crossing an inside cuff.
int legPatches(){
    int total=0;
    for(int i=0;i<patches;i++){
        int side=list[i].side;
        total+=side==31||side==32||side==41||side==42;
    }
    return total;
}
int pose(){
    setup(frame);deform(frame,split,cloth);
    for(int i=0;i<size;i++){
        auto q=output+3*i;
        points[i]=points[i]+V{float(q[0]),float(q[1]),float(q[2])}*(1.f/32767);
    }
    refit();
    patches=0;
    const int groups[]={12,34,52,54,14};for(auto pair:groups)collect(root[pair/10],root[pair%10]);
    return patches;
}
int countNodes(){return nodeCount;}
int contacts(){
    int flags=0;
    for(int i=1;i<=5;i++)for(int j=1;j<=5;j++){
        if(i!=2 && i!=4 && j!=2 && j!=4)continue;
        if(intersect(root[i],other.roots[j]))flags|=1<<((i-1)*5+j-1);
    }
    return flags;
}
}
