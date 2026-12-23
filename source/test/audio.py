# 錄下遊戲實際發出的聲音（電腦對打、即時速度）：python3 audio.py <秒數> <輸出.webm> [每節秒數]
from play import *; import base64
async def main():
    sec, out, q = int(sys.argv[1]), sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 60
    async with G(q=f'auto&fast&pr=.3&norender&vo&q={q}', size=(600, 300)) as g:
        await g.ev('''async()=>{const A=window.AudioContext;window.__AC=[];window.AudioContext=function(){const c=new A();window.__AC.push(c);return c;};window.AudioContext.prototype=A.prototype;}''')
        await g.ev('()=>{window.__cast=[];const g=__g;document.getElementById("start").click();}'); await asyncio.sleep(1)
        print(await g.ev('''()=>{const c=window.__AC[0];if(!c)return 'no ctx';const d=c.createMediaStreamDestination();const con=AudioNode.prototype.connect;window.__dst=d;
          // 把送到喇叭的訊號也接一份到錄音
          return [c.state,c.sampleRate];}'''))
        await g.ev('''()=>{const c=window.__AC[0];window.__chunks=[];const m=new MediaRecorder(window.__dst.stream,{audioBitsPerSecond:128000});m.ondataavailable=e=>window.__chunks.push(e.data);m.start(1000);window.__mr=m;}''')
        await g.ev('()=>{window.__tapOut&&window.__tapOut(window.__dst)}'); await asyncio.sleep(sec)
        b = await g.ev('''async()=>{window.__mr.stop();await new Promise(r=>setTimeout(r,500));const b=new Blob(window.__chunks),a=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<a.length;i+=32768)s+=String.fromCharCode.apply(null,a.subarray(i,i+32768));return btoa(s);}''')
        open(out, 'wb').write(base64.b64decode(b)); L = await g.ev('window.__cast'); print(len(L), L[-6:]); print(await g.ev('[__g.S.phase,__g.S.gameT,Object.keys(__g.VO.P)]'))
asyncio.run(main())
