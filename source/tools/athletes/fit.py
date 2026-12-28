"""Grade the Blender pattern to individual heights and shoulder widths.
Use one pair of articulated hands in metres so the ball and rail have
the same relation to the distal phalanges across the entire roster.
"""
from mathutils import Vector as V, Quaternion
import json

class Grade:
    def __init__(self,root,player,source):
        self.root=root
        self.player=player
        master=root.parent/'k2'
        self.ref=json.loads((master/'rig.json').read_text())
        self.original=json.loads((master/'donor.json').read_text())
        self.H=H=player['H']
        self.scale=k=H/self.ref['H']
        self.J=J=list(map(V,self.ref['jp']))
        T=list(map(V,player['jp']))
        width=(T[7].x-T[11].x)/(J[7].x-J[11].x)
        self.sx=max(.945*k,min(1.04*k,width))
        self.sz=k*(.957+.05*(H-1.8)/.34)
        # A separate sleeve of influence follows each humerus. Keep the
        # shoulder pivot on the clavicle even for the widest centre.
        self.arm={}
        for shoulder in (7,11):
            length=lambda a:sum((a[i+1]-a[i]).length for i in (shoulder,shoulder+1))
            self.arm[shoulder]=max(k,length(T)/length(J))
        self.jp=[self.map(p) for p in J[:24]]
        for i in range(24,44):
            hand=9 if i<34 else 13
            self.jp.append(J[i]-J[hand]+self.jp[hand])
        # Work in pattern space while welding the neck. Keep the individual's
        # facial landmarks / atlas coordinates for the expression shader.
        for i,point in enumerate(source['p']):
            p=V(point)
            if p.y>H*.82:
                p.x=(p.x-T[5].x)/k
                p.z=(p.z-T[5].z)/k+J[5].z
                p.y/=k
            elif p.y<.35:
                ankle=16 if p.x>0 else 20
                p.x=(p.x-T[ankle].x)/k+J[ankle].x
                p.z=(p.z-T[ankle].z)/k+J[ankle].z
                p.y/=k
            else:
                # Other triangles do not belong to either graft.
                p.y=1.
            source['p'][i]=list(p)
        self.head=source
        self.ref['tint']=player['tint']
        self.ref['id']=player['id']
        rig=dict(self.ref,H=H,base=player['base'],headScale=player['headScale'],jp=list(map(list,self.jp)))
        rig['off']=[list(self.jp[0])]
        for i,p in enumerate(self.jp[1:],1):
            parent=rig['parents'][i]
            x,y,z,w=rig['bind'][parent]
            q=Quaternion((w,x,y,z))
            d=(p-self.jp[parent])-(J[i]-J[parent])
            rig['off'].append(list(V(self.ref['off'][i])+q.inverted()@d))
        (root/'fitted.json').write_text(json.dumps(rig))
    def map(self,p,hand=False,leg=False):
        J=self.J;k=self.scale
        def ease(a,b,t):
            t=max(0,min(1,(t-a)/(b-a)))
            return t*t*(3-2*t)
        s=7 if p.x>0 else 11
        trunk=lambda p:V((self.sx*p.x,k*p.y,self.sz*p.z))
        if p.y>1.78:return trunk(p).lerp(p*k,ease(1.78,1.83,p.y))
        if p.y<.35:return trunk(p).lerp(p*k,ease(.35,.275,p.y))
        # Wide calves can cross the inner edge of the arm influence.
        if leg:return trunk(p)
        w=J[s+2]
        r=self.arm[s]
        if hand:return trunk(J[s])+(w-J[s])*r+p-w
        reach=ease(.218,.305,abs(p.x))*ease(1.82,1.63,p.y)
        if not reach:return trunk(p)
        arm=trunk(J[s])+(p-J[s])*r
        axis=(w-J[s+1]).normalized()
        arm+=(p-w)*(1-r)*ease(-.14,-.018,(p-w).dot(axis))
        return trunk(p).lerp(arm,reach)
    def fit(self,part):
        hands=part.name.startswith('Hands')
        leg=part.name.endswith(('quadriceps + calf','ribbed sock'))
        feet=part.name.startswith('Shoes')
        for rec in part.v:
            p=self.map(V(rec['p']),hands,leg)
            rec['p']=list(p)
            if hands:
                j=9 if p.x>0 else 13
                ref=p-self.jp[j]+V(self.player['base'][j])
                rec['orig']=[round(a*14000) for a in ref]+[0]
                rec.pop('uv',None)
                rec['mat']=[64,0,253,0]
            if feet:
                rec['orig']=[round(a*14000) for a in p]+[0]
        if hands:part.mat=1
