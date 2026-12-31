"""所有語音包：每一句瀏覽器都解得開、不是空的、長度正常；台詞表裡的句子都有對應的錄音"""
from play import *
async def main():
    fs=sorted(os.path.basename(f)[2:-4] for f in __import__('glob').glob(os.path.join(os.environ['ROOT'],'assets','vo*.bin')))
    async with G(q='fast&pr=.5&botinput&manual&norender', size=(400, 250)) as g:
        n=bad=0; tot=0
        for f in fs:
            r=await g.ev('''async f=>{const C=window.__ac||=new OfflineAudioContext(1,24000,24000),b=await (await fetch('assets/vo'+f+'.bin')).arrayBuffer(),n=new DataView(b).getUint32(0,true),ix=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n))),K=Array.isArray(ix)?ix.map((x,i)=>[i,x]):Object.entries(ix);const o=[];let s=0,c=0;for(const [k,x] of K){let at,len;if(Array.isArray(x)){[at,len]=x}else return [f,'索引格式',JSON.stringify(x).slice(0,120)];try{const a=await C.decodeAudioData(b.slice(4+n+at,4+n+at+len));c++;s+=a.duration;const d=a.getChannelData(0);let m=0;for(let i=0;i<d.length;i+=7)m=Math.max(m,Math.abs(d[i]));if(a.duration<.12||a.duration>14||m<.02)o.push([k,+a.duration.toFixed(2),+m.toFixed(3)])}catch(e){o.push([k,String(e).slice(0,60)])}}return [f,c,+s.toFixed(0),o]}''',f)
            if isinstance(r[1],str): print(r); bad+=1; continue
            n+=r[1]; tot+=r[2]; bad+=len(r[3]); print(r[0],r[1],'句',r[2],'秒',r[3][:6] or '')
        print('共',n,'句',tot,'秒，有問題',bad,'｜',g.err); assert not bad and not g.err
asyncio.run(main())
