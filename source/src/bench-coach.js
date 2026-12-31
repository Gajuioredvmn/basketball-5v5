// A club keeps its coach when the venue, uniforms or starting five change.
// The two existing staff skeletons share a clip library with the table crew.
// Only the head coach gets a tailored silhouette, kit and play calls.
const profile=(id,model,features,kit,signals,tempo)=>({
  id,model,features,kit,signals,tempo
});
export const COACHES=[
  // Jaw, temple, nose, crown, shoulders, moustache and beard. Jacket, shirt, trouser,
  // club pin, hair, and skin tint. Calls for a set, a switch and a break.
  profile(0,'co1',[1.02,1.02,.003,.003,1.01,.24,0],
    [0x242e43,0xf7f0df,0x1c2638,0xd42b36,0x514940,0xfff6ec],['kMotion','gRotate','dGo'],.98),
  profile(1,'co2',[1.14,1.055,-.003,-.011,1.065,0,0],
    [0x1a3973,0xd6e7ff,0x181d27,0xffc752,0x231a17,0xfef1e6],['gSpot','dStop','dSweep'],1.07),
  profile(2,'co2',[.86,.94,.005,.012,.94,0,.18],
    [0x34333d,0xe0dbd3,0xa19a91,0xf38422,0x512e20,0xfff9f3],['kTwo','gTellD','dGo'],1.12),
  profile(3,'co1',[1.17,1.065,-.002,-.018,1.07,0,0],
    [0x414450,0x1a2431,0x20222a,0xe6d8b5,0xa9a9a7,0xfff2e8],['kFist','dSignal','gBack'],.93),
  profile(4,'co1',[.87,.935,.005,.011,.965,.95,0],
    [0x644435,0xcbd9e7,0x322f34,0xffbb38,0x231a16,0xfff5ef],['kOne','dThere','dSideL'],1.01),
  profile(5,'co2',[1.,1.035,.001,-.003,1.025,0,.42],
    [0x175541,0xededde,0x4a4239,0xece3bc,0x808688,0xfdf5ed],['gSpot','gRotate','dHail'],.96)
];

const teaching=['cTeach2','tTell','gCalm'];
const eyes=['iWatch','iStill','hChin','iHips','cArms','hHips'];
const call=(a,k)=>a[(k>>>0)%a.length];
const idle=(club,cycle)=>call(eyes,club*5+cycle);
export function readBench(c,S,b){
  const own=S.poss===c.side;
  if(S.phase!=='live')return S.phase==='inbound'?(own?'in':'cover'):'watch';
  if(b.state==='shot' || b.state==='loose')return 'glass';
  if(S.shotClock>0 && S.shotClock<5.5)return own?'hurry':'hold';
  if(S.screen?.[S.poss]?.screener)return own?'screen':'switch';
  if(S.trans && S.trans.team===S.poss && !S.fc)return own?'run':'retreat';
  return own?'set':'guard';
}
export function nextSignal(c,read){
  const {id,signals}=c.coach,k=c.cycle||0;
  const calling=read!==c.read || k%2===0;
  let name;
  if(!calling)return idle(id,k);
  switch(read){
    case 'in': name=call(teaching,id+k);break;
    case 'hurry': name='cYell';break;
    case 'hold': name='cShout';break;
    case 'cover': name='dThere';break;
    case 'switch': name=signals[1];break;
    case 'screen': name='kMotion';break;
    case 'run': name=signals[2];break;
    case 'retreat': name='gBack';break;
    case 'glass': name='iWatch';break;
    case 'set': name=signals[0];break;
    case 'guard': name=call(['gTellD','cHips','dStop','cClap'],id+k);break;
    default: name=idle(id,k);
  }
  return name===c.amb?idle(id,k+1):name;
}

export function benchFace(c){
  switch(c.amb){
    case 'cBoard':case 'cTeach2':case 'tTell': return 'mutter';
    case 'cYell':case 'cShout':case 'gTellD': return 'shout';
    case 'cFist':case 'gPump':case 'gPump2':return 'joy';
    case 'gClap2':case 'gThumb':case 'gClap':return 'smile';
    case 'cAngry':case 'aWide':case 'gReplay':case 'gMadClap':return 'glare';
    case 'gDrop':case 'wFace':case 'cHead':case 'gHead':return 'worry';
    case 'hChin':case 'cArms':return 'think';
    case 'gBack':case 'gRotate':case 'dGo':case 'dThere':return 'yell';
    case 'iWatch':return 'focus';
  }
  return c.read==='glass'?'squint':c.read==='guard'?'stern':'resolve';
}
