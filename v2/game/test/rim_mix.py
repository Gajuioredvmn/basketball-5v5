"""Render hoop contacts in the production mixer, including the sample-free path."""
import asyncio
import base64
import subprocess

from arena_mix import PACK, ROOT
from lib import async_playwright, browser


CHECK = r"""async bank=>{
 const rate=32000,ac=new OfflineAudioContext(2,rate*6,rate);
 const decodes=[],starts=[],clips=[];
 let t=0,running=true;
 window.AudioContext=class {
   constructor(){
     this.sampleRate=rate;this.destination=ac.destination;
     for(const name of ['createBuffer','createGain','createOscillator','createStereoPanner',
       'createBiquadFilter','createDynamicsCompressor','createConvolver'])
       this[name]=ac[name].bind(ac);
   }
   get currentTime(){return t}
   get state(){return running?'running':'suspended'}
   decodeAudioData(data,ok){decodes.push(ac.decodeAudioData(data).then(ok))}
   createBufferSource(){
     const a=ac.createBufferSource(),start=a.start.bind(a);
     a.start=(when,offset=0)=>{
       if(!a.loop){
         starts.push(when);
         if(a.buffer.duration<2){
           const i=a.buffer.getChannelData(0).findIndex(x=>Math.abs(x)>.045);
           clips.push([when,i/a.buffer.sampleRate-offset]);
         }
       }
       start(when,offset);
     };
     return a;
   }
 };
 const {sfx,initAudio,setMuted,loadSounds}=mixer;
 initAudio();
 if(bank){
   loadSounds(Uint8Array.from(atob(bank),v=>v.charCodeAt(0)).buffer);
   await Promise.all(decodes);
 }
 const camera={matrixWorldInverse:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,-4,1]},
               projectionMatrix:{elements:[1]}};
 const right={x:4,z:0},left={x:-4,z:0};
 const net=(pos,finish,y)=>{
   const k=finish==='bank'?'clean':finish==='rattle'?'rim':finish;
   sfx.swish(k,{pos,vel:{y},shot:{finish,get make(){throw Error('prediction')}}},camera);
 };
 const contact=()=>{
   sfx.rim(.65,left,camera);sfx.board(.7,left,camera);
   sfx.slam(1,right,camera);net(right,'clean',-6);
 };
 setMuted(true);contact();setMuted(false);
 running=false;contact();running=true;
 if(starts.length)throw Error('muted hoop sounds queued');

 t=.23;net(left,'clean',-7);
 t=1.05;sfx.board(.85,right,camera);
 t=1.21;net(right,'bank',-4.4);
 t=2.08;sfx.rim(.84,left,camera);
 t=2.16;sfx.rim(.34,left,camera,true);
 t=2.17;sfx.rim(.34,left,camera,true);
 t=2.39;net(left,'rattle',-1.7);
 t=3.26;sfx.slam(1,right,camera);
 t=3.31;net(right,'dunk',-7);
 t=4.66;sfx.rim(1,left,camera);
 const buf=await ac.startRendering();
 const out=[buf.getChannelData(0),buf.getChannelData(1)];
 const power=t=>out.map(ch=>{
   let sum=0;
   const start=Math.round(t*rate),n=.08*rate;
   for(let i=start;i<start+n;i++)sum+=ch[i]**2;
   return Math.sqrt(sum/n);
 });
 let peak=0;
 for(const ch of out)for(const x of ch)peak=Math.max(peak,Math.abs(x));
 return {peak,clips,starts,clean:power(.23),board:power(1.05),bank:power(1.21),
         rim:power(2.08),roll:power(2.39),slam:power(3.26),miss:power(4.66)};
}"""


async def main():
    bundle = subprocess.check_output([
        'node_modules/.bin/esbuild', 'src/audio.js', '--bundle', '--global-name=mixer'
    ], cwd=ROOT, text=True)
    async with async_playwright() as pw:
        b = await browser(pw)
        try:
            for bank in ('', base64.b64encode(PACK.read_bytes()).decode('ascii')):
                page = await b.new_page()
                await page.evaluate('''()=>{
                    let x=137;
                    Math.random=()=>((x=Math.imul(1664525,x)+1013904223>>>0)/2**32);
                }''')
                await page.add_script_tag(content=bundle)
                r = await page.evaluate(CHECK, bank)
                await page.close()
                print('recordings' if bank else 'fallback', r)
                assert 0 < r['peak'] < .98, r
                assert r['starts'].count(2.16) == 1 and 2.17 not in r['starts'], r
                for name in ('clean', 'rim', 'roll', 'miss'):
                    assert r[name][0] > r[name][1]*1.15, (name, r)
                for name in ('board', 'bank', 'slam'):
                    assert r[name][1] > r[name][0]*1.15, (name, r)
                assert r['clean'][0] > r['roll'][0]*1.25, r
                if bank:
                    assert [t for t, _ in r['clips']] == [.23, 1.21, 2.08, 2.39, 3.26, 3.31, 4.66], r
                    assert all(0 <= gap <= .0051 for _, gap in r['clips']), r
        finally:
            await b.close()


if __name__ == '__main__':
    asyncio.run(main())
