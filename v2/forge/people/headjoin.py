"""把做好的光頭接到球員來源檔：球鞋、骨架、身材沿用底子（donor），頭換成新的；輸出跟原本球員來源檔同一種格式。
python3 headjoin.py 特徵點.json 名字 頭資料夾 底子資料夾 身高 輸出資料夾 [鞋底色 rrggbb]"""
import sys,json,numpy as np,cv2; from pathlib import Path
lmf,name,hd,dn,H,out=sys.argv[1:7]; H=float(H); hd,dn,out=Path(hd),Path(dn),Path(out); out.mkdir(parents=True,exist_ok=True); sole=sys.argv[7] if len(sys.argv)>7 else None
m=json.loads((dn/'meta.json').read_text()); q=H/m['H']; k=H/2.14; rd=lambda n,t,c:np.fromfile(dn/f'{n}.bin',t).reshape(-1,c)
pos,nor,uv,jnt,wgt=rd('pos',np.int16,4),rd('nor',np.int8,4),rd('uv',np.uint16,2),rd('jnt',np.uint8,4),rd('wgt',np.uint8,4); i0,i1=rd('i0',np.uint32,3),rd('i1',np.uint32,3)
P=pos[:,:3]/14000*q; jp=np.array(m['jp'])*q; k2=json.load(open('/tmp/cty/out/k2/rig.json')); J5=np.array(k2['jp'][5])
L=np.load(hd/'low.npz'); lm=json.load(open(lmf))[name]; V=L['P']; V=np.c_[V[:,0],V[:,2],-V[:,1]]   # 遊戲座標：x、y（下巴＝0）、z（往前）
cut=1.843*k; crown=H-.012; hh=(lm['top']-lm['chin'][1])*float(L['s']); chin=crown-hh; V[:,1]+=chin; print(name,'身高',H,'頭高',round(hh,3),'下巴',round(chin,3),'脖子接縫',round(cut,3))
# 脖子的中心對到素體脖子的中心；粗細在接縫附近慢慢收成素體脖子的橢圓
b=np.abs(V[:,1]-(cut-.014))<.009; z0=(V[b,2].max()+V[b,2].min())/2; tz=(-.046-J5[2])*k+jp[5,2]; off=np.array([jp[5,0],0,tz-z0]); V+=off; c=np.array([jp[5,0],tz]); rx,rz=.074*k,.078*k
d=V[:,[0,2]]-c; th=np.arctan2(d[:,0],d[:,1]); r=np.hypot(*d.T); re=1/np.hypot(np.sin(th)/rx,np.cos(th)/rz); bi=np.where(b)[0]; bins=np.linspace(-np.pi,np.pi,37); rc=np.array([np.median(r[bi][np.abs((th[bi]-x+np.pi)%(2*np.pi)-np.pi)<.22]) if (np.abs((th[bi]-x+np.pi)%(2*np.pi)-np.pi)<.22).any() else np.nan for x in bins]); rc[np.isnan(rc)]=np.nanmedian(rc); f=re/np.interp(th,bins,rc); print('脖子半徑 左右',round(float(np.interp(np.pi/2,bins,rc)),3),'→',round(rx,3),'後',round(float(np.interp(np.pi,bins,rc)),3),'→',round(rz,3))
front=np.clip(np.cos(th),0,1); y1=cut+.014*k+(1-front)*.060*k; t=np.clip((y1-V[:,1])/(y1-cut),0,1); t=t*t*(3-2*t); g=1+(f-1)*t; V[:,0]=c[0]+d[:,0]*g; V[:,2]=c[1]+d[:,1]*g
# 頂點：貼圖接縫的地方拆開
Lv,U,Nn=L['L'],L['U'],L['N']; key=np.c_[Lv,np.round(U*65535).astype(int)]; uq,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); nv=len(uq); T=inv.reshape(-1,3); HP=V[uq[:,0]]; nn=np.zeros((nv,3)); np.add.at(nn,inv,np.c_[Nn[:,0],Nn[:,2],-Nn[:,1]]); nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9
W,HT=1024,736; hu=np.c_[U[ix][:,0],(1-U[ix][:,1])*HT/1024]
# 球鞋：把底子貼圖裡鞋子用到的色塊搬到下面的空位
tri=i0[(P[i0][:,:,1]<.40*k).all(1)]; use=np.unique(tri); par=np.arange(len(P))
def find(x):
    while par[x]!=x: par[x]=par[par[x]]; x=par[x]
    return x
for a,b_,c_ in tri: par[find(a)]=find(b_); par[find(b_)]=find(c_)
rt=np.array([find(x) for x in use]); suv=uv[use]/65535*1024; R=[]
for g_ in np.unique(rt): s_=suv[rt==g_]; mn=np.floor(s_.min(0))-3; mx=np.ceil(s_.max(0))+3; R.append([g_,*mn,*mx])
sys.path.insert(0,'/home/claude/work/chars')
def pack(sc):
    B=sorted(range(len(R)),key=lambda i:-(R[i][4]-R[i][2])); x=y=h=0; pl={}
    for i in B:
        w_,h_=int(np.ceil((R[i][3]-R[i][1])*sc)),int(np.ceil((R[i][4]-R[i][2])*sc))
        if x+w_>W: x=0; y+=h; h=0
        pl[i]=(x,y); x+=w_; h=max(h,h_)
    return pl,y+h
sc=1.
while pack(sc)[1]>1024-HT-2: sc*=.97
pl,_=pack(sc); print('鞋子色塊',len(R),'縮放',round(sc,2))
IM={n:cv2.imread(str(dn/f'{n}.webp')) for n in 'bnm'}; hb,hn,hr=[cv2.resize(cv2.imread(str(hd/f'{n}.png')),(W,HT),interpolation=cv2.INTER_AREA) for n in 'bnr']; O={n:np.zeros((1024,1024,3),np.uint8) for n in 'bnm'}
skin=np.median(hb[int(HT*.45):int(HT*.55),int(W*.33):int(W*.36)].reshape(-1,3),0); blank=(cv2.resize(cv2.imread(str(hd/'b.png')),(W,HT),interpolation=cv2.INTER_NEAREST).max(2)<3); hb[cv2.dilate(blank.astype(np.uint8),np.ones((5,5)))>0]=skin; hn[blank]=(255,128,128)
O['b'][:]=skin; O['n'][:]=(255,128,128); O['b'][:HT]=hb; O['n'][:HT]=hn; g_=np.clip(hr[...,1].astype(float),.42*255,.78*255); O['m'][:HT,:,1]=g_; O['m'][HT:,:,1]=140
nu=np.zeros((len(P),2))
for i,(g_,x0,y0,x1,y1_) in enumerate(R):
    px,py=pl[i]; py+=HT+1; w_,h_=int(np.ceil((x1-x0)*sc)),int(np.ceil((y1_-y0)*sc))
    for n in 'bnm':
        A=cv2.copyMakeBorder(IM[n],8,8,8,8,cv2.BORDER_REPLICATE)[int(y0)+8:int(y1_)+8,int(x0)+8:int(x1)+8]; A=cv2.resize(A,(w_,h_),interpolation=cv2.INTER_AREA if sc<1 else cv2.INTER_LINEAR); O[n][py:py+h_,px:px+w_]=A[:1024-py,:1024-px]
    s_=use[rt==g_]; nu[s_]=((uv[s_]/65535*1024-[x0,y0])*sc+[px,py])/1024
for n,qv in (('b',88),('n',80),('m',84)): cv2.imwrite(str(out/f'{n}.webp'),O[n],[cv2.IMWRITE_WEBP_QUALITY,qv])
# 合併：底子去掉頭（下巴以上），加上新的頭；底子其他地方的貼圖座標用不到，指到一塊皮膚色
body=P[:,1]<cut-.03*k; keep=lambda I:I[body[I].all(1)]; a0,a1=keep(i0),keep(i1); ub=np.unique(np.r_[a0.ravel(),a1.ravel()]); mp=np.full(len(P),-1); mp[ub]=np.arange(len(ub)); n0=len(ub); uvo=np.where(np.isin(ub,use)[:,None],nu[ub],[.35,.36])
W5=np.zeros((nv,4),np.uint8); W5[:,0]=255; J=np.zeros((nv,4),np.uint8); J[:,0]=5
wr=lambda n,x,t:np.ascontiguousarray(x.astype(t)).tofile(out/f'{n}.bin')
wr('pos',np.r_[np.c_[np.round(P[ub]*14000),pos[ub,3]],np.c_[np.round(HP*14000),np.zeros(nv)]],np.int16); wr('nor',np.r_[nor[ub],np.c_[np.round(nn*127),np.zeros(nv)]],np.int8); wr('uv',np.round(np.clip(np.r_[uvo,hu],0,1)*65535),np.uint16); wr('jnt',np.r_[jnt[ub],J],np.uint8); wr('wgt',np.r_[wgt[ub],W5],np.uint8); wr('i0',np.r_[mp[a0],T+n0],np.uint32); wr('i1',np.r_[mp[a1],T[:300]+n0],np.uint32)
m.update(name=name,n=int(n0+nv),H=H,off=(np.array(m['off'])*q).tolist(),jp=jp.tolist(),hemY=m['hemY']*q); (out/'meta.json').write_text(json.dumps(m))
d={}
for kk,v in lm.items():
    if kk in('lid','cheek'): d[kk]=v
    elif isinstance(v,list): d[kk]=[(v[0]-float(L['cx']))*float(L['s'])+off[0],(v[1]-float(L['chin']))*float(L['s'])+chin,v[2]*float(L['s'])+off[2]]
d['k']=H/1.8; (out/'lm.json').write_text(json.dumps({name:d})); nk=(np.abs(th)>1.9)&(V[:,1]<chin+.03)&(V[:,1]>cut-.005)
# 身體的膚色：臉頰、下巴兩側、脖子後面取中間值（避開鬍子、頭皮）
Y,X=np.mgrid[0:HT,0:W]; ss=[]
for s_,w_ in ((np.where(nk)[0],1),):
    u_=hu[np.isin(uq[:,0],s_)]; px=np.clip((u_*[W,1024]).astype(int),0,[W-1,HT-1]); ss.append(hb[px[:,1],px[:,0]])
ck=np.array(lm['cheek'],float); nc=np.median(np.concatenate(ss),0)[::-1]; tint=[int(round(x)) for x in ck*.45+nc*.55]; (out/'tint.json').write_text(json.dumps(tint)); print('膚色 臉頰',ck,'脖子',nc.round(),'→',tint)
