# 特徵點：/home/claude/ext/face/bin/python land.py 資料夾 → 資料夾/lm.json（單位跟位置圖一樣）
import mediapipe as mp, numpy as np, json, glob, os, sys; from PIL import Image, ImageDraw
D=sys.argv[1]; fm=mp.solutions.face_mesh.FaceMesh(static_image_mode=True,refine_landmarks=True,max_num_faces=1,min_detection_confidence=.2)
IX=dict(eLi=362,eLo=263,eLt=386,eLb=374,eRi=133,eRo=33,eRt=159,eRb=145,irL=473,irR=468,irLe=474,irRe=469,mL=291,mR=61,ut=0,ui=13,li=14,lb=17,uL=269,uR=39,lL=405,lR=181,mLi=308,mRi=78,uLi=311,uRi=81,lLi=402,lRi=178,bLi=285,bLm=334,bLo=300,bLi2=336,bLo2=276,bRi=55,bRi2=107,bRm=105,bRo=70,nose=1,nb=168,nL=358,nR=129,chin=152,chk=425,chkR=205,jawL=397,jawR=172,fhead=10,sideL=454,sideR=234)
out={}; T=[]
for f in sorted(glob.glob(D+'/*.png'),key=lambda f:int(''.join(c for c in os.path.basename(f) if c.isdigit()) or 0)):
    n=os.path.basename(f)[:-4]; im=Image.open(f).convert('RGB'); a=np.array(im); r=fm.process(a); Q=np.load(f'{D}/{n}.npy'); m=json.load(open(f'{D}/{n}.json')); N=a.shape[0]
    if not r.multi_face_landmarks: print('沒偵測到',n); continue
    L=np.array([[p.x*N,p.y*N] for p in r.multi_face_landmarks[0].landmark]); d={}; dr=ImageDraw.Draw(im)
    for k,i in IX.items():
        x,y=L[i]; px,py=int(np.clip(round(x),0,N-1)),int(np.clip(round(y),0,N-1)); q=Q[py,px]; z=q[2]
        if np.isnan(z): w=Q[max(0,py-12):py+12,max(0,px-12):px+12,2]; z=np.nanmin(w) if np.isfinite(w).any() else 0
        d[k]=[float(m['cx']+(x/N*2-1)*m['R']),float(m['cy']+(1-y/N*2)*m['R']),float(z)]; dr.ellipse([x-2,y-2,x+2,y+2],fill=(0,255,0) if k[0] in 'eb' else (255,0,0))
    def col(x,y,r=4): px,py=int(x),int(y); return np.median(a[py-r:py+r+1,px-r:px+r+1].reshape(-1,3),0)
    lid=np.mean([col(*(L[386]*.62+L[334]*.38)),col(*(L[159]*.62+L[105]*.38))],0); ck=np.mean([col(*L[425],8),col(*L[205],8)],0); d['lid']=[int(v) for v in lid]; d['cheek']=[int(v) for v in ck]; d['top']=m['top']; out[n]=d; T.append(im.resize((384,384)))
json.dump(out,open(D+'/lm.json','w')); W=5; g=Image.new('RGB',(W*384,-(-len(T)//W)*384)); [g.paste(t,((i%W)*384,(i//W)*384)) for i,t in enumerate(T)]; g.save(D+'/lm.jpg',quality=88)
for n,d in out.items(): h=d['top']-d['chin'][1]; print(n,'頭高',round(h,3),'瞳距/頭高',round((d['irL'][0]-d['irR'][0])/h,3),'左右對稱',round((d['irL'][0]+d['irR'][0])/2/h,3),'眼睛高低差',round((d['irL'][1]-d['irR'][1])/h,3))
