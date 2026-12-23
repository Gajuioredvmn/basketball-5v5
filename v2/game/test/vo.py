# 語音包測試：瀏覽器真的能解碼、長度對得上、播放流程不報錯
from play import *
async def main():
    async with G(q='fast&pr=.5&botinput', size=(844, 390)) as g:
        print(await g.ev('''async()=>{const o=[];const C=new (window.AudioContext||webkitAudioContext)();for(const f of ['A_g','A_n','A_s']){const b=await (await fetch('assets/vo'+f+'.bin')).arrayBuffer(),n=new DataView(b).getUint32(0,true),ix=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n)));const ks=Object.keys(ix).slice(0,4);for(const k of ks){const c=ix[k],t=performance.now(),a=await C.decodeAudioData(b.slice(4+n+c[0],4+n+c[0]+c[1]));o.push([k,c[2],Math.round(a.duration*1000),a.sampleRate,Math.round(performance.now()-t)]);}}return o;}'''))
        await g.ev('()=>{window.__cast=[];document.getElementById("start").click()}'); await asyncio.sleep(9)
        print(await g.ev('()=>[__g.S.phase,window.__cast,(window.__log||[]).slice(-4)]'))
asyncio.run(main())
