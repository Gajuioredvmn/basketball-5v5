// Refit the independent triangle audit on the quantised corrections sent
// to the GPU. Usage: verify_seams /path/to/clips/k2 [only-moving-contacts.csv]
#define VIEW_ONLY
#include "contact.cpp"
#include "seams.cpp"
#include <set>
int main(int argc,char**argv){
    assert(argc>=2);
    fs::path p(argv[1]);int n,t,first;FILE*f=fopen((p/"packed.bin").c_str(),"rb");assert(f);
    assert(fread(&n,4,1,f)&&fread(&t,4,1,f)&&fread(&first,4,1,f));
    points.resize(n);vert.resize(n);tri.resize(t);
    assert(fread(vert.data(),sizeof(Vert),n,f)==size_t(n));
    assert(fread(tri.data(),sizeof(Tri),t,f)==size_t(t));
    assert(fread(&playerScale,4,1,f));fclose(f);
    assert(n<=seams::N && t<=seams::F);
    for(int i=0;i<n;i++){
        auto &a=seams::vert[i];auto &v=vert[i];a.p={v.p.x,v.p.y,v.p.z};
        for(int j=0;j<4;j++){
            a.w[j]=v.w[j];a.j[j]=v.j[j];if(j<3)a.sw[j]=v.sw[j];
        }
    }
    auto jp=fopen((p/"joints.bin").c_str(),"rb");assert(jp);
    assert(fread(seams::jp,sizeof(V),22,jp)==22);fclose(jp);
    vector<int> by[8];int root[8]={};
    for(int i=0;i<t;i++)if(tri[i].g>0&&tri[i].g<=5)by[tri[i].g].push_back(i);
    int faces=0;
    for(int i=1;i<=5;i++){
        for(int a:by[i]){
            using U=seams::Index;
            auto s=tri[a];seams::tri[faces++]={U(s.i),U(s.j),U(s.k),U(i)};
        }
        root[i]=build(by[i],0,by[i].size());
    }
    assert(seams::prepare(n,first,faces,playerScale));
    set<pair<string,int>> subset;
    if(argc>2){
        FILE *in=fopen(argv[2],"r");assert(in);
        char buf[256],name[120];int id,a,b,c,d,e;
        while(fgets(buf,255,in)){
            if(sscanf(buf,"%[^,],%d,%d,%d,%d,%d,%d",name,&id,&a,&b,&c,&d,&e)==7 && a+b+c+d+e>0)subset.emplace(name,id);
        }
        fclose(in);
    }
    vector<short> cloth(3*(n-first));float frame[841];
    for(auto row:fs::directory_iterator(p)){
        auto path=row.path();if(path.extension()!=".f32")continue;
        auto code=path.stem().string();
        auto m=fopen(path.c_str(),"rb"),c=fopen((p/(code+".i16")).c_str(),"rb");assert(m&&c);
        for(int k=0;fread(frame,4,841,m)==841;k++){
            assert(fread(cloth.data(),sizeof(short),cloth.size(),c)==cloth.size());
            if(argc>2&&!subset.count({code,k}))continue;
            copy(frame,frame+841,seams::frame);
            for(int i=0;i<int(cloth.size());i++)seams::cloth[i]=cloth[i];
            int step=seams::solve();
            deform(frame,first,cloth.data());
            float a=0,b=0;
            for(int i=0;i<n;i++){
                if(fabs(vert[i].p.x)>.42 && frame[838]>-1){
                    V d=points[i]-V{frame[837],frame[838],frame[839]};float len=sqrtf(d.dot(d));
                    points[i]=points[i]+d*(clamp(.12f-len,0.f,.018f)*smooth(.035f,.085f,len)/max(.001f,len));
                }
                if(!step)continue;
                auto v=seams::output+3*i;
                V move=V{float(v[0]),float(v[1]),float(v[2])}*(1.f/32767);
                points[i]=points[i]+move;
                float &d=i<first?a:b;d=max(d,move.dot(move));
            }
            refit();
            printf("%s,%d,%d,%d,%d,%d,%d,%d,%.2f,%.2f\n",code.c_str(),k,
              overlap(root[1],root[2]),overlap(root[3],root[4]),overlap(root[5],root[2]),
              overlap(root[5],root[4]),overlap(root[1],root[4]),step,sqrt(a)*1000,sqrt(b)*1000);
        }
        fclose(m);fclose(c);fflush(stdout);
    }
}
