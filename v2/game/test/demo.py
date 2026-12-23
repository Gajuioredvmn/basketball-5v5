# 示範影片：遊戲畫面＋真正的遊戲聲音（用離線音訊一格一格同步算出來）
#   python3 demo.py out.mp4 [秒數=50] [主播=A] [fps=30] [從跳球開始=0] [種子]
from play import *
import base64, subprocess
JS = '''async([T,main,intro,seed])=>{const g=__g,SR=44100;const O=window.OC=new OfflineAudioContext(2,SR*T,SR);let pend=0;const dec=O.decodeAudioData.bind(O);O.decodeAudioData=(b,ok,no)=>{pend++;return dec(b).then(a=>{ok&&ok(a);pend--;return a;},e=>{pend--;no&&no(e);});};window.pend=()=>pend;window.AudioContext=function(){return O;};g.initAudio();
 let s=seed*7919+13;const R=Math.random,S_=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};window.seedOn=f=>{Math.random=S_;try{f();}finally{Math.random=R;}};
 const wait=async(f,n=400)=>{for(let i=0;i<n&&!f();i++)await new Promise(r=>setTimeout(r,100));return f();};const V=g.VO;const ok=await wait(()=>V.P[main+'_g']&&V.P[main+'_n']&&V.P[main+'_s']&&V.side.every(v=>V.P[v+'_s']));await wait(()=>pend===0);V.main=main;V.side=['A','C','D'].filter(v=>v!==main&&V.P[v+'_s']);return [ok,Object.keys(V.P),V.side];}'''
ADV = '''async([k,fps,force])=>{const g=__g,O=OC;if(k===0){await new Promise(r=>{O.suspend(0).then(r);window.REN=O.startRendering();});}const n=60/fps;seedOn(()=>{for(let i=0;i<n;i++){if(force)for(const p of g.players)if(p.action&&p.forceMake==null&&!p.fm){p.fm=1;if(['shoot','layup','dunk'].includes(p.action)&&Math.random()<force)p.forceMake=true;}else if(!p.action)p.fm=0;g.tick(1);}});g.render(1/fps);for(let i=0;i<200&&pend()>0;i++)await new Promise(r=>setTimeout(r,4));const t=(k+1)/fps;if(t<O.length/O.sampleRate-0.02){const p=O.suspend(t);O.resume();await p;}else O.resume();return g.S.phase;}'''
END = '''async()=>{const b=await REN,L=b.getChannelData(0),R=b.getChannelData(1),n=L.length,x=new Int16Array(n*2);for(let i=0;i<n;i++){x[i*2]=Math.max(-1,Math.min(1,L[i]))*32767;x[i*2+1]=Math.max(-1,Math.min(1,R[i]))*32767;}const a=new Uint8Array(x.buffer);let s='';for(let i=0;i<a.length;i+=32768)s+=String.fromCharCode.apply(null,a.subarray(i,i+32768));return btoa(s);}'''
async def main():
    a = sys.argv; out = a[1]; T = float(a[2]) if len(a) > 2 else 50; mainv = a[3] if len(a) > 3 else 'A'; fps = int(a[4]) if len(a) > 4 else 30; tip = len(a) > 5 and a[5] == '1'; seed = int(a[6]) if len(a) > 6 else 3; W, H = 844, 390
    async with G(q=f'manual&fast&vo&pr=1.5&caster={mainv}', size=(W, H)) as g:
        await g.ev("(v)=>{const s=JSON.parse(localStorage.getItem('bb5v5.settings')||'{}');s.caster=v;localStorage.setItem('bb5v5.settings',JSON.stringify(s));}", mainv)
        print(await g.ev(JS, [T, mainv, not tip, seed]))
        await g.ev('document.querySelectorAll(".btns,#joy,#pad,#tbtn,#pbtn,#fsbtn,.ib").forEach(e=>e.style.visibility="hidden")')
        await g.ev('([tip])=>{const g=__g;window.__cast=[];window.__log=[];g.S.qlen=180;g.S.mode="game";g.ctrl=null;seedOn(()=>{g.newGame();});if(tip)g.S.introT=99;}', [tip])
        ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', str(fps), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '/tmp/demo_v.mp4'], stdin=subprocess.PIPE); t0 = time.time()
        for k in range(int(T * fps)):
            ph = await g.ev(ADV, [k, fps, .55]); ff.stdin.write(await g.pg.screenshot(type='jpeg', quality=88))
            if k % 150 == 0: print(k, ph, round(time.time() - t0), 's', flush=True)
        ff.stdin.close(); ff.wait(); open('/tmp/demo.pcm', 'wb').write(base64.b64decode(await g.ev(END))); print(await g.ev('window.__log')); json.dump(await g.ev('window.__cast'), open('/tmp/demo_cast.json', 'w'))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/demo_v.mp4', '-f', 's16le', '-ar', '44100', '-ac', '2', '-i', '/tmp/demo.pcm', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', out]); print(out, os.path.getsize(out) // 1024, 'KB')
asyncio.run(main())
