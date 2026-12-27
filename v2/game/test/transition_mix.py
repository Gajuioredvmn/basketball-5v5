"""Ball release, floor, steal and actual recovery, through Chromium Web Audio."""
import asyncio
import base64
import subprocess

from arena_mix import PACK, ROOT
from lib import async_playwright, browser


CHECK = r"""async bank=>{
 const rate=32000,ac=new OfflineAudioContext(2,rate*6,rate);
 const gains=[],decodes=[],starts=[],clips=[];
 let t=0,running=true;
 window.AudioContext=class {
   constructor(){
     this.sampleRate=rate;this.destination=ac.destination;
     for(const name of ['createBuffer','createOscillator','createStereoPanner',
       'createBiquadFilter','createDynamicsCompressor','createConvolver'])
       this[name]=ac[name].bind(ac);
   }
   get currentTime(){return t}
   get state(){return running?'running':'suspended'}
   createGain(){
     const g=ac.createGain(),track=g.gain.setTargetAtTime.bind(g.gain);
     g.events=[];gains.push(g);
     g.gain.setTargetAtTime=(v,time,d)=>{g.events.push(v);return track(v,time,d)};
     return g;
   }
   decodeAudioData(data,ok){decodes.push(ac.decodeAudioData(data).then(ok))}
   createBufferSource(){
     const a=ac.createBufferSource(),start=a.start.bind(a);
     a.start=(when,offset=0)=>{
       starts.push(when);
       if(a.buffer.duration<.5){
         const i=a.buffer.getChannelData(0).findIndex(x=>Math.abs(x)>.045);
         clips.push([when,i/a.buffer.sampleRate-offset]);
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
 const right={x:4,z:0},left={x:-4,z:0},center={x:0,z:0};
 const ball={pos:left,vel:{x:13,y:-1,z:0},state:'pass'};
 const state={phase:'live',quarter:1,clock:120,shotClock:21,attack:[1,-1],poss:0,trans:{team:0}};
 const runner={vel:{x:4,z:0}};
 const receive=(pos,k)=>{
   ball.pos=pos;
   sfx.receive(ball,runner,camera,k,true);
 };
 const contact=()=>{
   sfx.pass(left,ball.vel,camera);sfx.bounce(.7,center,camera);
   sfx.poke(left,camera);sfx.oh();receive(right,'steal');sfx.dribble(.8,left,camera);
 };
 const count=starts.length;
 setMuted(true);contact();setMuted(false);
 running=false;contact();running=true;
 if(starts.length!==count)throw Error('muted contacts queued');

 t=.22;sfx.pass(left,ball.vel,camera);
 t=.56;sfx.bounce(.73,center,camera);
 t=.89;receive(right,'pass');
 t=1.34;sfx.poke(right,camera);
 t=1.71;receive(left,'loose');
 t=2.12;sfx.dribble(.76,left,camera);
 ball.state='held';ball.holder=runner;
 for(const speed of [4,3.3,3.5,3.2,2.8,1.1]){
   runner.vel.x=speed;
   sfx.pressure(state,ball);
 }
 t=2.57;ball.state='pass';ball.vel.x=-13;
 sfx.pressure(state,ball);
 ball.vel.x=15;sfx.pressure(state,ball);
 sfx.pass(left,ball.vel,camera);
 t=3.18;receive(right,'steal');
 state.poss=1;ball.state='held';sfx.pressure(state,ball);
 t=3.61;camera.matrixWorldInverse.elements[0]=-1;
 sfx.dribble(.76,right,camera);
 t=4.07;runner.vel.x=9;ball.vel.x=11;receive(center,'pass');
 t=4.55;runner.vel.x=-6;receive(center,'pass');
 state.trans.team=1;sfx.pressure(state,ball);
 t=5.09;state.phase='replay';sfx.pressure(state,ball);
 const buf=await ac.startRendering();
 const out=[buf.getChannelData(0),buf.getChannelData(1)];
 const power=begin=>out.map(ch=>{
   const start=Math.round(begin*rate),n=Math.round(.075*rate);
   let sum=0;
   for(let i=start;i<start+n;i++)sum+=ch[i]**2;
   return Math.sqrt(sum/n);
 });
 let peak=0;
 for(const ch of out)for(const x of ch)peak=Math.max(peak,Math.abs(x));
 return {peak,clips,automation:gains.map(g=>g.events).filter(e=>e.length),
         send:power(.22),floor:power(.56),catch:power(.89),poke:power(1.34),
         loose:power(1.71),dribble:power(2.12),steal:power(3.18),reverse:power(3.61),
         soft:power(4.07),hard:power(4.55)};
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
                assert [1.16, 1, 1.16, 1, 1.16, 1] in r['automation'], r
                for name in ('send', 'loose', 'dribble', 'reverse'):
                    assert r[name][0] > r[name][1]*1.15, (name, r)
                for name in ('catch', 'poke', 'steal'):
                    assert r[name][1] > r[name][0]*1.15, (name, r)
                assert min(r['hard']) > max(r['soft'])*1.25, r
                assert min(r['floor']) > .008, r
                if bank:
                    assert [t for t, _ in r['clips']] == [.56, .89, 1.71, 2.12, 3.18, 3.61, 4.07, 4.55], r
                    assert all(0 <= gap <= .0051 for _, gap in r['clips']), r
        finally:
            await b.close()


if __name__ == '__main__':
    asyncio.run(main())
