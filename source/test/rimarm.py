# 灌籃時手臂、手、頭有沒有穿過籃框鐵管：整段灌籃逐格量   rimarm.py 代號 背號,…
from play import *
JS = r'''([n,tag])=>{const g=__g,I=g.inp;g.startPractice(false);const p=window.P=g.ctrl;p.sid=n;p.lefty=[0,109,125].includes(n);p.A.hand=p.lefty?0:1;p.jmp=1.05;p.canDunk=tag[0]==='d';p.sta=1;const s=g.S.attack[0];const st=tag==='dS';g.setPos(p,s*(st?11.1:4.6),st?.7:2.2,0);const yaw=Math.atan2(s*12.6-p.pos.x,-p.pos.z);g.setPos(p,p.pos.x,p.pos.z,yaw);p.forceMake=true;if(tag[0]==='d')p.forceDK=tag;else p.forceLU=tag;I.mag=st?0:1;const go=()=>{const dx=s*12.6-p.pos.x,dz=-p.pos.z,l=Math.hypot(dx,dz);I.x=dx/l;I.z=dz/l;};go();I.sprintHeld=tag[0]==='d'&&!st;for(let i=0;i<(st?30:200)&&(st||Math.hypot(s*12.6-p.pos.x,p.pos.z)>4.8);i++){go();g.tick(1);}I.b1=true;I.b1Down=true;for(let k=0;k<90&&!p.action;k++){go();g.tick(1);if(p.queue||p.appr||p.action)I.b1Down=false;}I.b1=I.b1Down=false;
 const NM=['骨盆','腰','胸','上胸','脖子','頭','左肩','左上臂','左前臂','左手','右肩','右上臂','右前臂','右手'];
 const ge=p.A.body.m0.geometry,Q=ge.attributes.position.array,J=ge.attributes.skinIndex.array,W=ge.attributes.skinWeight.array,N=ge.attributes.position.count;const dom=[];for(let i=0;i<N;i++){let m=0,b=0;for(let j=0;j<4;j++)if(W[i*4+j]>m){m=W[i*4+j];b=J[i*4+j];}if(b<14||(b>=22&&b<54))dom.push([i,b]);}
 const R=.2286+.009,dist=(x,y,z)=>Math.hypot(Math.hypot(x-s*12.725,z)-R,y-3.048)-.0095;const out={};let T=0;
 for(let t=0;t<170;t++){g.tick(1);if(g.S.phase==='replay')g.S.replay.t=99;if(!p.action)break;T++;if(p.action==='hang')p._h=1;const hang=p.action==='hang',M=p.A.body.sk.data;const mx={};for(const [i,b] of dom){let x=0,y=0,z=0,w=0;for(let j=0;j<4;j++){const q=W[i*4+j];if(!q)continue;const m=J[i*4+j]*16;x+=q*(M[m]*Q[i*3]+M[m+4]*Q[i*3+1]+M[m+8]*Q[i*3+2]+M[m+12]);y+=q*(M[m+1]*Q[i*3]+M[m+5]*Q[i*3+1]+M[m+9]*Q[i*3+2]+M[m+13]);z+=q*(M[m+2]*Q[i*3]+M[m+6]*Q[i*3+1]+M[m+10]*Q[i*3+2]+M[m+14]);w+=q;}const r=hang&&p.dunk&&p.dunk.rd?p.dunk.rd(x/w,y/w,z/w):dist(x/w,y/w,z/w);const k=(b<14?NM[b]:b===22?'左前臂':b===23?'右前臂':b<34?'左手指':'右手指')+(hang?(p.dunk.t<.14?'(剛抓)':'(吊)'):p._h?'(放開後)':'');if(r<(mx[k]??0))mx[k]=r;}for(const k in mx){const o=out[k]=out[k]||[0,0];o[0]++;o[1]=Math.max(o[1],+(-mx[k]*100).toFixed(1));}}
 return [T,p.act&&p.act.name,out];}'''
async def main():
    async with G(q='manual&fast&pr=.3&botinput&norender', size=(300, 200)) as g:
        for tag in sys.argv[1].split(','):
            for n in [int(x) for x in sys.argv[2].split(',')]: r = await g.ev(JS, [n, tag]); print(tag, n, r[0], '格', {k: f'{v[0]}格 最深{v[1]}' for k, v in r[2].items()})
asyncio.run(main())
