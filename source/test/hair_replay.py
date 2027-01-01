"""重播、暫停、正常比賽：有髮鏈的頭髮（馬尾、辮子、長髮）要一直跟著頭，不能留在原地拖出長線。用法：hair_replay.py [clubs] [秒數]"""
import sys,asyncio
from play import G
JS=r'''([secs,clubs])=>{const g=__g,S=g.S,out={};let r=9;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};S.qlen=180;g.newGame();
 const chk=()=>{g.scene.traverse(o=>{if(!o.isSkinnedMesh||!o.visible)return;for(let q=o;q;q=q.parent)if(!q.visible)return;const ge=o.geometry,I=ge.attributes.skinIndex,W=ge.attributes.skinWeight,P=ge.attributes.position;if(ge.__hb===undefined){const L=[];for(let i=0;i<P.count;i+=7)for(let k=0;k<4;k++)if(I.getComponent(i,k)>=56&&W.getComponent(i,k)>.3){L.push(i);break}ge.__hb=L}const L=ge.__hb;if(!L.length)return;const M=o.skeleton.boneTexture.image.data;let mx=0;const hx=M[80]*0+M[80+12],hz=M[80+14];
   for(let u=0;u<L.length;u+=5){const i=L[u];let x=0,y=0,z=0,x5=0,y5=0,z5=0;const px=P.getX(i),py=P.getY(i),pz=P.getZ(i);for(let k=0;k<4;k++){const b=I.getComponent(i,k),w=W.getComponent(i,k),m=b*16;if(!w)continue;x+=w*(M[m]*px+M[m+4]*py+M[m+8]*pz+M[m+12]);y+=w*(M[m+1]*px+M[m+5]*py+M[m+9]*pz+M[m+13]);z+=w*(M[m+2]*px+M[m+6]*py+M[m+10]*pz+M[m+14])}const m=80;x5=M[m]*px+M[m+4]*py+M[m+8]*pz+M[m+12];y5=M[m+1]*px+M[m+5]*py+M[m+9]*pz+M[m+13];z5=M[m+2]*px+M[m+6]*py+M[m+10]*pz+M[m+14];mx=Math.max(mx,Math.hypot(x-x5,y-y5,z-z5))}
   const key=S.paused?'暫停':S.phase,c=out[key]||(out[key]={n:0,max:0,bad:0});c.n++;c.max=Math.max(c.max,mx);if(mx>.6){c.bad++;c.ex=(i0/60).toFixed(1)+'秒 點'+P.count+' 距'+mx.toFixed(2)}})};let i0=0;
 const who=g.players.filter(p=>p.hair&&p.hair.chains.length).map(p=>p.name);out.who=who;
 for(let i=0;i<secs*60&&S.phase!=='over';i++){i0=i;if(S.phase==='intro')S.introT=99;g.tick(1,1/60);g.render(1/60);
  if(S.phase==='dead'&&!S.afterReplay&&!S.highlight){const p=g.players.find(q=>who.includes(q.name))||g.players[0];S.highlight={kind:'jump',side:1,who:p}}
  if(i%3===0)chk();
}
 return out}'''
async def main():
    clubs=sys.argv[1] if len(sys.argv)>1 else '2,4'; secs=int(sys.argv[2]) if len(sys.argv)>2 else 60
    async with G(port=9375,q='auto&manual&fast&q=180&pr=.3&clubs='+clubs,size=(320,180)) as g:
        r=await g.ev(JS,[secs,clubs]); r.pop('who',None); bad=0
        for k,v in r.items(): print(k,v); bad+=v['bad']
    assert r.get('replay',{}).get('n'),'沒有播到重播'
    assert not bad,f'頭髮離開頭超過 0.6 公尺 {bad} 次'
    print('頭髮沒有拖線')
asyncio.run(main())
