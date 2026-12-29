"""刺青貼圖：左半邊左手、右半邊右手；橫向繞手臂一圈（0＝內側、.25＝前、.5＝外側、.75＝後），直向從肩膀到手腕。圖案都是自己畫的。"""
import cairocffi as C, numpy as np, math, random, sys; from PIL import Image, ImageFilter
W,H=1024,1024; OUT='/home/claude/work/game/assets/'
class Ink:
    def __init__(s): s.sf=C.ImageSurface(C.FORMAT_ARGB32,W,H); s.c=C.Context(s.sf); s.c.set_line_cap(C.LINE_CAP_ROUND); s.c.set_line_join(C.LINE_JOIN_ROUND)
    def arm(s,side,f):   # 座標：x 毫米（0～460 一圈）、y 毫米（0～640 肩到手腕）；左右各畫三次讓圖案可以繞過接縫
        c=s.c; c.save(); c.rectangle(side*512,0,512,1024); c.clip()
        for k in (-1,0,1): c.save(); c.translate(side*512+k*512,0); c.scale(512/460,1024/640); f(s); c.restore()
        c.restore()
    def col(s,a=1,rgb=(.05,.06,.08)): s.c.set_source_rgba(*rgb,a)
    def line(s,pts,w,a=1,close=False,fill=None,rgb=(.05,.06,.08)):
        c=s.c; c.new_path(); n=len(pts); c.move_to(*pts[0])
        for i in range(n-1 if not close else n):
            p0,p1,p2,p3=[pts[(i+j)%n] if close else pts[min(n-1,max(0,i+j))] for j in (-1,0,1,2)]; c.curve_to(p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6,p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6,*p2)
        if close: c.close_path()
        if fill is not None: s.col(fill,rgb); (c.fill_preserve() if w else c.fill())
        if w: c.set_line_width(w); s.col(a,rgb); c.stroke()
    def taper(s,pts,w0,w1=0,a=1,rgb=(.05,.06,.08)):   # 毛筆一樣有粗有細的線
        p=np.array(pts,float); t=np.linspace(0,1,len(p)); d=np.gradient(p,axis=0); n=np.c_[-d[:,1],d[:,0]]; n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9; w=(w0+(w1-w0)*t)*np.sin(np.pi*np.clip(t*.9+.08,0,1))**.6/2; q=np.r_[p+n*w[:,None],(p-n*w[:,None])[::-1]]; s.c.new_path(); s.c.move_to(*q[0]); [s.c.line_to(*x) for x in q[1:]]; s.c.close_path(); s.col(a,rgb); s.c.fill()
    def spiral(s,x,y,r,turn=1.8,dirn=1,ph=0,w=3.4,a=1,tail=0):
        th=np.linspace(0,turn*2*math.pi,60); rr=r*(1-th/th[-1]*.93); p=np.c_[x+np.cos(ph+dirn*th)*rr,y+np.sin(ph+dirn*th)*rr]
        if tail: t0=p[0]; dv=np.array([math.sin(ph),-math.cos(ph)])*dirn; e=[t0+dv*tail*(1-k)+np.array([0,1])*math.sin(k*3.14)*-tail*.10 for k in np.linspace(0,1,14)[:-1]]; p=np.r_[e,p]
        s.taper(p,w*1.25,w*.5,a)
    def shade(s,x,y,r,a):
        g=C.RadialGradient(x,y,0,x,y,r); g.add_color_stop_rgba(0,.06,.07,.09,a); g.add_color_stop_rgba(1,.06,.07,.09,0); s.c.set_source(g); s.c.arc(x,y,r,0,7); s.c.fill()
    def save(s,n):
        a=np.frombuffer(bytes(s.sf.get_data()),np.uint8).reshape(H,W,4).astype(np.float32); al=a[...,3:4]; rgb=np.where(al>0,a[...,:3]*255/np.maximum(al,1),12)[...,::-1]; im=Image.fromarray(np.concatenate([np.clip(rgb,0,255),al],-1).astype(np.uint8),'RGBA').filter(ImageFilter.GaussianBlur(.7)); im.save(f'{OUT}tat_{n}.webp',quality=78,method=6,exact=True); bg=Image.new('RGB',(W,H),(190,150,128)); bg.paste(im,(0,0),im); bg.resize((512,512)).save(f'/tmp/cty/tat_{n}.jpg'); import os; print(n,os.path.getsize(f'{OUT}tat_{n}.webp')//1024,'KB')
def crane(s,x,y,k,fl=1):   # 展翅的鶴
    P=lambda L:[(x+fl*a*k,y+b*k) for a,b in L]; s.line(P([(0,0),(-14,-6),(-34,-4),(-60,-22),(-46,-2),(-30,8),(-12,10)]),1.1,1,True,.0); s.line(P([(0,0),(10,-16),(30,-34),(58,-46),(40,-22),(24,-4),(10,8)]),1.1,1,True,0)
    for i in range(6): t=i/5; s.taper(P([(-16-t*30,-2-t*8),(-20-t*34,4-t*4),(-22-t*40,12-t*14)]),2.6,.6); s.taper(P([(12+t*32,-10-t*24),(18+t*34,-4-t*22),(22+t*38,6-t*28)]),2.6,.6)
    s.line(P([(-6,2),(4,-3),(14,2),(30,18),(18,16),(4,12),(-6,8)]),1.2,1,True,.10); s.taper(P([(-4,4),(-14,14),(-18,26),(-28,32),(-37,31)]),4,2.4); s.line(P([(-36,31),(-50,34),(-37,33.5)]),.8,1,True,1); s.taper(P([(26,17),(40,30),(54,38)]),1.6,.8); s.taper(P([(23,17),(34,33),(46,44)]),1.6,.8)
def h2():
    s=Ink(); rnd=random.Random(4)
    def f(s):
        rnd.seed(4)
        for i in range(26): x,y=rnd.uniform(0,460),rnd.uniform(0,600); s.shade(x,y,rnd.uniform(30,62),rnd.uniform(.20,.46))
        crane(s,232,140,1.28,1); crane(s,70,410,.95,-1)
        L=[(120,58,30,1,0),(338,64,34,-1,2),(400,190,30,1,1),(96,226,36,-1,2.5),(330,280,34,1,0),(206,318,30,-1,2),(420,360,30,-1,1.4),(300,430,32,1,.4),(180,480,26,-1,2),(388,500,28,1,0),(70,540,24,1,2.4),(280,566,24,-1,1),(20,120,28,1,2),(20,300,28,-1,0)]
        for x,y,r,d,p in L:
            for j in range(3): s.spiral(x,y,r-j*7.4,1.5,d,p,3.6-.7*j,1,tail=(34 if j==0 else 0))
            for q in range(3): s.line([(x+r*1.1*math.cos(p+q*1.0+d*2+u)*1.05,y+r*1.1*math.sin(p+q*1.0+d*2+u)) for u in np.linspace(0,.9,7)],1.5,.8)
        for i in range(30): x,y=rnd.uniform(0,460),rnd.uniform(20,610); l=rnd.uniform(36,90); s.taper([(x+l*t,y+7*math.sin(t*5+x)-6*t) for t in np.linspace(0,1,14)],rnd.uniform(1.4,3),.5,.85)
        for i in range(60): x,y=rnd.uniform(0,460),rnd.uniform(0,620); s.col(.7); s.c.arc(x,y,rnd.uniform(.6,1.5),0,7); s.c.fill()
        for y in (612,622): s.line([(x,y+2*math.sin(x/12)) for x in range(-10,480,14)],2.6 if y<620 else 1.3)
    s.arm(0,f); s.save('h2')
def bolt(s,x,y,h,w): P=[(x,y),(x+w*.55,y+h*.36),(x+w*.12,y+h*.36),(x+w*.62,y+h*.70),(x+w*.22,y+h*.70),(x+w*.42,y+h),(x-w*.28,y+h*.60),(x+w*.02,y+h*.60),(x-w*.42,y+h*.28),(x-w*.06,y+h*.28)]; s.c.new_path(); s.c.move_to(*P[0]); [s.c.line_to(*p) for p in P[1:]]; s.c.close_path(); s.col(.94); s.c.fill()
def flame(s,x,y,h,w,a=1): s.line([(x,y),(x-w*.5,y-h*.25),(x-w*.28,y-h*.55),(x-w*.40,y-h*.8),(x+w*.02,y-h),(x+w*.08,y-h*.72),(x+w*.34,y-h*.60),(x+w*.5,y-h*.28)],2.2,a,True,.30); s.taper([(x,y-h*.10),(x-w*.16,y-h*.34),(x,y-h*.52),(x+w*.10,y-h*.74)],4.5,.8,a); s.taper([(x+w*.2,y-h*.08),(x+w*.26,y-h*.28),(x+w*.16,y-h*.42)],3,.6,a)
def h8():
    s=Ink()
    def left(s):
        for i in range(8): bolt(s,20+i*58,392+(i%2)*26,150-(i%2)*28,40)
        for y,w in ((372,7),(384,2.4),(586,2.4),(598,8)): s.line([(x,y) for x in (-10,120,240,360,480)],w)
        for i in range(24): s.col(.95); s.c.arc(10+i*19.2,609,2.4,0,7); s.c.fill()
        for i in range(8): s.shade(48+i*58,470,32,.30)
    def right(s):
        for i in range(9): flame(s,18+i*51,600-(i%2)*8,150+44*((i*5)%3)/2,52)
        for i in range(9): flame(s,44+i*51,602,84+22*((i*7)%3)/2,34,.9)
        for i in range(12): s.shade(18+i*39,580,34,.42)
        for y,w in ((606,8),(617,2.4)): s.line([(x,y) for x in (-10,120,240,360,480)],w)
        rn=random.Random(2)
        for i in range(26): x,y=rn.uniform(0,460),rn.uniform(372,470); s.col(.85); s.c.arc(x,y,rn.uniform(.9,2.2),0,7); s.c.fill()
    s.arm(0,left); s.arm(1,right); s.save('h8')
def h5():
    s=Ink()
    def f(s):
        rn=random.Random(7); B=lambda y0,amp,sd:[(x,y0-amp*(abs(math.sin(x/460*math.pi*3+sd))**1.5*.8+.25*abs(math.sin(x/460*math.pi*8+sd*2)))) for x in np.linspace(-20,480,90)]
        for y0,amp,sd,a in ((176,56,.3,.34),(186,40,1.3,.60),(196,26,2.2,.95)): p=B(y0,amp,sd); s.c.new_path(); s.c.move_to(-20,214); [s.c.line_to(*q) for q in p]; s.c.line_to(480,214); s.c.close_path(); s.col(a); s.c.fill()
        s.col(1); s.c.set_line_width(2); s.c.arc(236,104,19,0,7); s.c.stroke(); s.c.arc(236,104,19,0,7); s.c.arc_negative(228,100,16.5,7,0); s.c.set_fill_rule(C.FILL_RULE_EVEN_ODD); s.c.fill(); s.c.set_fill_rule(C.FILL_RULE_WINDING)
        for i in range(34): x,y=rn.uniform(0,460),rn.uniform(76,146); r=rn.uniform(.8,1.9); s.col(.9); s.c.arc(x,y,r,0,7); s.c.fill()
        for y,w in ((66,3),(60,1.4),(219,6),(228,1.6)): s.line([(x,y) for x in (-10,120,240,360,480)],w)
    s.arm(0,f); s.save('h5')
def h10():
    s=Ink()
    def f(s):
        x,y=232,150; c=s.c; s.line([(x-44,y),(x-38,y+26),(x-20,y+44),(x,y+47),(x+20,y+44),(x+38,y+26),(x+44,y)],3,1); s.line([(x-47,y),(x,y+3),(x+47,y)],4,1); s.line([(x-16,y+50),(x,y+53),(x+16,y+50)],3.6,1)
        for i in range(5): s.spiral(x-28+i*14,y+20,5.4,1.2,1 if i%2 else -1,0,1.8)
        s.line([(x-42,y-2),(x-34,y-20),(x-18,y-32),(x,y-37),(x+20,y-32),(x+35,y-19),(x+42,y-2)],2.6,1)
        rn=random.Random(3)
        for i in range(30): a=rn.uniform(.15,2.99); r=rn.uniform(4,32); px,py=x+math.cos(a)*r*1.12,y-3-math.sin(a)*r; s.line([(px-2.2,py),(px+2.2,py-1)],1.5,.7)
        s.taper([(x+4,y-20),(x+44,y-56),(x+78,y-84)],4,2.6); s.taper([(x+14,y-16),(x+54,y-48),(x+88,y-74)],4,2.6)
        for q,d in ((-22,1),(-2,-1),(16,1)): s.taper([(x+q+5*d*math.sin(t*5.5),y-46-t*26) for t in np.linspace(0,1,16)],2.6,.8,.85)
        s.shade(x,y+24,44,.36); s.shade(x-20,y-10,24,.16)
        s.line([(x-10,y+68),(x,y+74),(x+10,y+68)],2.4); s.line([(x-60,y+66),(x-24,y+68)],2); s.line([(x+24,y+68),(x+60,y+66)],2)
    s.arm(1,f); s.save('h10')
SRC='/home/claude/ext/meshywork/hs/dl/'
def art(f,box=None,lo=.10,hi=.90):   # 白紙黑墨 → 透明度
    g=np.asarray(Image.open(SRC+f).convert('L')).astype(np.float32)/255; h,w=g.shape
    if box: g=g[int(box[1]*h):int(box[3]*h),int(box[0]*w):int(box[2]*w)]
    return np.clip((hi-g)/(hi-lo),0,1)
def put(A,side,a,y0,y1,x0=0,x1=512,feather=14):
    a=np.asarray(Image.fromarray((a*255).astype(np.uint8)).resize((x1-x0,y1-y0),Image.LANCZOS)).astype(np.float32)/255; X=np.arange(x1-x0); f=np.minimum(1,np.minimum(X,X[::-1])/feather)[None]; Y=np.arange(y1-y0); fy=np.minimum(1,np.minimum(Y,Y[::-1])/6)[:,None]; A[y0:y1,side*512+x0:side*512+x1]=np.maximum(A[y0:y1,side*512+x0:side*512+x1],a*f*fy)
def merge(s,A,n):
    a=np.frombuffer(bytes(s.sf.get_data()),np.uint8).reshape(H,W,4).astype(np.float32)[...,3]/255; al=np.maximum(a,A)*255; im=Image.fromarray(np.dstack([np.full((H,W),13),np.full((H,W),15),np.full((H,W),20),al]).astype(np.uint8),'RGBA').filter(ImageFilter.GaussianBlur(.5)); im.save(f'{OUT}tat_{n}.webp',quality=80,method=6,exact=True); bg=Image.new('RGB',(W,H),(190,150,128)); bg.paste(im,(0,0),im); bg.resize((512,512)).save(f'/tmp/cty/tat_{n}.jpg'); import os; print(n,os.path.getsize(f'{OUT}tat_{n}.webp')//1024,'KB')
def h2(): A=np.zeros((H,W),np.float32); put(A,0,art('tat_h2/image_0.png',(.075,.02,.945,.972)),24,985,feather=26); merge(Ink(),A,'h2')
_h8=h8
def h8():
    s=Ink(); keep=Ink.save; Ink.save=lambda self,n:setattr(Ink,'_last',self); 
    try: _h8()
    finally: Ink.save=keep
    s=Ink._last; a=np.frombuffer(s.sf.get_data(),np.uint8).reshape(H,W,4); a[:,512:]=0; A=np.zeros((H,W),np.float32); put(A,1,art('tat_h8/image_0.png',(.105,.205,.895,.735)),706,962,feather=3); A[964:974,512:]=.95; A[980:984,512:]=.95; merge(s,A,'h8')
# ---- 台中隊：圖在 tc/dl/tat_*（白底黑墨），貼到手臂的位置（px：x 0～512 一圈，y 0～1024 肩到手腕）
def tc(n,side,box,y0,y1,x0,x1,hi=.80,feather=4,src='tc'):
    global SRC; keep=SRC; SRC=f'/home/claude/ext/meshywork/{src}/dl/'; A=np.zeros((H,W),np.float32); put(A,side,art(f'tat_{n}/image_0.png',box,.12,hi),y0,y1,x0,x1,feather); SRC=keep; D=np.asarray(Image.fromarray((A*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))).astype(np.float32)/255; return np.maximum(A,D*.72)   # 線條加粗一點，深膚色、遠一點也看得到
def j3(): merge(Ink(),tc('j3',1,(.205,.150,.795,.868),70,424,150,362),'j3')
def j7(): merge(Ink(),tc('j7',0,(.205,.115,.80,.868),580,956,156,356),'j7')
def j8(): merge(Ink(),tc('j8',1,(.1425,.310,.8545,.688),206,392,0,512,.74,1),'j8')
def j10(): merge(Ink(),tc('j10',0,(.19,.172,.81,.815),96,376,164,348),'j10')
# ---- 台南（n）、花蓮（y）：圖在 t2/dl/tat_*
def t2(n,side,box,y0,y1,w,**k): merge(Ink(),tc(n,side,box,y0,y1,256-w//2,256+w//2,src='t2',**k),n)
def n2(): t2('n2',0,(.300,.088,.700,.905),562,962,204)             # 蕭亦辰：左前臂一條五線譜
def n5(): t2('n5',1,(.170,.112,.834,.884),62,424,236)               # 潘岳霖：右上臂兩條金魚
def n6(): t2('n6',0,(.205,.215,.832,.825),98,378,220)               # 柯旻佑：左上臂骰子和牌
def n9(): t2('n9',1,(.285,.165,.712,.840),560,958,194)              # 翁嘉澤：右前臂齒輪和扳手
def y3():                                                           # 傅立洋：左上臂一圈山和鷹
    A=tc('y3',0,(.0,.262,1.,.682),204,356,0,512,hi=.76,feather=1,src='t2'); A[362:369,:512]=.95; A[375:378,:512]=.95; merge(Ink(),A,'y3')
def y7(): t2('y7',1,(.250,.157,.769,.863),564,956,214)              # 康樂：右前臂海龜和浪
def y8(): t2('y8',0,(.262,.108,.728,.796),560,956,204)              # 韓海生：左前臂船錨和羅盤
def y10(): t2('y10',1,(.155,.204,.846,.821),84,384,254)             # 孔鐵男：右上臂黑熊和斧頭
for n in sys.argv[1:] or ('h2','h5','h8','h10'): globals()[n]()
