"""Exercise the production mixer in Web Audio without running a match."""
import asyncio
import base64
from pathlib import Path
import subprocess

from lib import async_playwright, browser


ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT.parent / 'assets' / 'snd.bin'

# Schedule at deterministic event times while rendering with Chromium's real
# audio graph and compressor. OfflineAudioContext is suspended until render.
CHECK = r"""async bank=>{
 const rate=32000, ac=new OfflineAudioContext(2,rate*8,rate);
 const gains=[],decodes=[],starts=[];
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
     g.gain.setTargetAtTime=(v,time,d)=>{g.events.push([v,time]);return track(v,time,d)};
     return g;
   }
   decodeAudioData(data,ok){decodes.push(ac.decodeAudioData(data).then(ok))}
   createBufferSource(){
     const a=ac.createBufferSource(),start=a.start.bind(a);
     a.start=(...args)=>{starts.push(t);start(...args)};
     return a;
   }
 };
 const {sfx,initAudio,setMuted,loadSounds,voice}=mixer;
 initAudio();
 const state={phase:'live',quarter:4,score:[97,98],clock:10,shotClock:7};
 const ball={state:'held'};
 const camera={matrixWorldInverse:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,-4,1]},
               projectionMatrix:{elements:[1]}};
 const right={x:4,z:0},left={x:-4,z:0};
 const contact=()=>{
   sfx.bump(.6);
   sfx.rebound(left,camera,false);
   sfx.block(right,camera);
 };
 const count=starts.length;
 setMuted(true);contact();setMuted(false);
 running=false;contact();running=true;
 if(starts.length!==count)throw Error('muted contacts queued');
 if(bank){
   loadSounds(Uint8Array.from(atob(bank),v=>v.charCodeAt(0)).buffer);
   await Promise.all(decodes);
 }
 t=.15;sfx.block(right,camera);
 t=.18;sfx.block(right,camera);
 t=1.08;sfx.rebound(left,camera,true);sfx.catch(1.2);
 t=1.1;sfx.rebound(left,camera,false);
 t=1.64;sfx.bump(.57);
 t=1.7;sfx.bump(.63);
 t=2.1;
 for(let k=0;k<240;k++)sfx.pressure(state,ball);
 t=2.3;sfx.dribble(.8);
 t=2.84;sfx.dribble(.65);
 t=3.37;ball.state='shot';
 ball.shot={get make(){throw Error('predicted result read')}};
 sfx.pressure(state,ball);
 t=3.79;sfx.buzzer();
 t=3.86;sfx.buzzer();
 t=4.1;state.phase='dead';sfx.pressure(state,ball);
 sfx.swish();sfx.cheer(1);
 t=4.18;sfx.cheer(.8);
 t=4.8;voice.duck(true);
 t=5.1;sfx.hush(.75);
 t=5.37;sfx.hush(0);
 t=5.8;voice.duck(false);
 t=6.1;state.phase='live';state.clock=22;state.shotClock=4;
 ball.state='held';sfx.pressure(state,ball);
 t=6.52;ball.state='shot';sfx.pressure(state,ball);
 t=6.94;ball.missed=true;sfx.pressure(state,ball);
 sfx.rim(.7);
 t=7.3;sfx.rebound(left,camera,false);sfx.catch(1.2);
 t=7.5;ball.missed=false;ball.state='held';sfx.pressure(state,ball);
 t=7.6;state.paused=true;sfx.pressure(state,ball);
 t=7.7;state.paused=false;state.phase='replay';sfx.pressure(state,ball);
 const buf=await ac.startRendering();
 const out=[buf.getChannelData(0),buf.getChannelData(1)];
 const power=(begin,end)=>out.map(ch=>{
   let sum=0;
   for(let i=begin*rate;i<end*rate;i++)sum+=ch[i]**2;
   return Math.sqrt(sum/((end-begin)*rate));
 });
 let peak=0;
 for(const ch of out)for(const x of ch)peak=Math.max(peak,Math.abs(x));
 return {peak,starts,automation:gains.map(g=>g.events).filter(e=>e.length),
         swat:power(.15,.23),board:power(1.08,1.16),bump:power(1.64,1.73)};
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
                print('recordings' if bank else 'fallback', r['peak'], r['swat'], r['board'], r['bump'])
                assert 0 < r['peak'] < .98, r
                assert r['swat'][1] > r['swat'][0] and r['board'][0] > r['board'][1], r
                assert min(r['bump']) > .001, r
                assert {.15, 1.08, 1.64} <= set(r['starts']), r
                assert not set(r['starts']).intersection([.18, 1.1, 1.7]), r
                if bank:
                    assert 4.18 not in r['starts'] and 3.86 not in r['starts'] and 3.79 in r['starts'], r
                targets = [[round(e[0], 3) for e in events] for events in r['automation']]
                assert [1.23, .52, 1, 1.12, .79, 1, 1.12, 1] in targets, targets
                assert [.55, 1] in targets and [.25, 1] in targets, targets
                assert [.42, 0, 0] in targets, targets
        finally:
            await b.close()


if __name__ == '__main__':
    asyncio.run(main())
