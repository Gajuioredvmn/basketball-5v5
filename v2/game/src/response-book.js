// The identity is the permanent roster number, including the team offset.
// Preferences apply to storytelling only. Nothing here changes play outcomes.
const people=[
  // id, response, first choice, intensity, composure, empathy
  [3,'沉穩指揮','gCalm',.23,.92,.88],
  [11,'愛開玩笑','gWhisper',.46,.69,.61],
  [7,'火爆好勝','gKong',.96,.32,.40],
  [23,'直率護短','aInsist',.86,.47,.85],
  [34,'冷面支柱','gTellD',.32,.94,.77],
  [0,'喜歡逗隊友','gSleep',.51,.52,.78],
  [8,'少話務實','hWrist',.33,.86,.50],
  [15,'熱情鼓舞','gClap2',.58,.71,.97],
  [20,'冷靜觀察','hChin',.15,.89,.68],
  [42,'重情外放','gFistB',.72,.59,.92],
  [101,'調皮挑戰','gBrush',.66,.56,.57],
  [105,'自律內斂','hBehind',.27,.95,.62],
  [109,'急躁敢言','gMadClap',.94,.27,.54],
  [121,'沉著策應','gPass',.25,.84,.91],
  [133,'強勢對抗','gClean',.90,.44,.65],
  [102,'新秀衝勁','gPump',.61,.38,.71],
  [110,'俏皮帶氣氛','gMoney',.49,.66,.80],
  [114,'熱心調停','gThumb',.41,.82,1],
  [125,'害羞敏感','gMyBad',.36,.42,.72],
  [150,'嚴肅領袖','dStop',.43,.97,.94],
  // 新竹
  [204,'溫和指揮','tFlow',.28,.90,.93],
  [230,'酷帥耍帥','gSleep',.62,.78,.46],
  [206,'沉默苦幹','gFistB',.37,.93,.74],
  [212,'憨厚搞笑','gClap2',.44,.73,.90],
  [255,'慢半拍巨人','hNape',.19,.80,.72],
  [213,'活力弟弟','gPump2',.79,.34,.83],
  [217,'安靜認真','hShorts',.22,.55,.79],
  [224,'火爆表演家','gKong',.98,.25,.42],
  [231,'老大哥','gThumb',.52,.96,.98],
  [244,'開心果','gHouse',.69,.66,.95],
  // 台中
  [302,'冷靜算計','tSide',.20,.94,.58],
  [322,'大嗓門','dRaise',.88,.50,.86],
  [316,'嚴格隊長','dStop',.74,.90,.76],
  [332,'溫柔大塊頭','wClasp',.24,.75,.99],
  [345,'面無表情','hBehind',.11,.99,.45],
  [301,'調皮搗蛋','gYap',.71,.30,.60],
  [319,'老江湖','gCalm',.31,.91,.82],
  [327,'熱血戰士','gFistB',.93,.61,.87],
  [335,'愛碎念','tTell',.55,.48,.66],
  [352,'兇臉愛撒嬌','aBig',.84,.37,.89],
  // 台南
  [412,'貼心助手','gThumb',.26,.87,.96],
  [477,'天生主角','gThree2',.83,.79,.47],
  [433,'捧場王','aClap1',.67,.57,.89],
  [440,'慢條斯理','hFront',.13,.93,.70],
  [499,'沉默保鑣','hCross',.16,.98,.53],
  [403,'鬼靈精','gSmall',.64,.41,.63],
  [428,'書呆子','gSpot',.30,.72,.69],
  [421,'不服輸','gPump',.91,.39,.64],
  [441,'硬漢','gNo',.57,.88,.55],
  [466,'老闆','dUp',.48,.83,.93],
  // 花蓮
  [505,'陽光隊長','wBig',.63,.85,.97],
  [511,'愛睏的天才','hHip1',.12,.70,.59],
  [525,'鷹眼專注','dThere',.59,.87,.48],
  [544,'熱心肚腸','wHi',.50,.76,.99],
  [588,'害羞巨人','hHem',.18,.46,.85],
  [507,'停不下來','dGo',.86,.28,.67],
  [520,'樂天派','gBye',.54,.64,.91],
  [529,'老船長','tHigh',.35,.92,.80],
  [536,'暖心大男孩','wChest',.47,.67,.98],
  [554,'鐵血老將','gRaise',.77,.81,.65]
];
export const profiles=people.map(([id,nature,favorite,fire,poise,empathy],actor)=>
  ({id,nature,favorite,fire,poise,empathy,actor,style:actor}));
const byId=new Map(profiles.map(p=>[p.id,p]));
export const profileOf=id=>byId.get(id);
export const contexts=[
  ['finish','自己得分','gPump gPump2 gKong gMoney gBrush gSleep gHouse gThree2 gAnd1 gFistB',
    'roar scream fierce tease smirk tongueWink proud wink holler grin'],
  ['assist','配合成功','gPass gThumb gClap gClap2 wHi wChest dUp dHail gWhisper wClasp',
    'joy smile laugh beam nod relief soft winkL giggle content'],
  ['rally','帶動氣勢','dRaise dWide wBig wUp wLift aClap1 gRaise gBye gSmall gYap',
    'shout awe wow chant surprise moved heaven smug tongueOut cackle'],
  ['stop','防守提醒','dStop dGo dSweep dCome dWaveL dSignal dThere gRotate gTellD kHelp',
    'resolve focus aim2 call stern stare squint glare grit cold'],
  ['mistake','失誤懊惱','gHead gPalm gDang gDrop gMyBad wHead wFace wDrop eShrug eShrug2',
    'frust regret sigh sad oops worry disbelief panic awkward pout'],
  ['whistle','被吹犯規','aWide aPoint aSelf aEars aSky aThrow gMe gClean gNo gReplay',
    'protest angry doubt eyeRoll shock disgust huh suspect snarl tsk'],
  ['contact','被犯規與回應','aOpen aOpen2 aHands aInsist aBoth aBig gBeg gMadClap wShrug wOpen',
    'ouch wince pain yell grimace rage plead strain winceL holdIn'],
  ['talk','溝通與勸架','tTell tSpread tFlow tHigh tSide tSmall tLeft gCalm gSpot gAsk',
    'mutter browUp hmm hush sideEye think sideL calm chinUp ooh'],
  ['pause','死球等待','hWrist hChin hNape hCross hHips hHip1 hBehind hBack hWaist hFront',
    'cool meh sideR bored halfL shy humble bite press aim'],
  ['rest','喘息整理','hSweat hBrow hShorts hHem hAir hTuck hNose hShoulder hShake hWipe',
    'tired blow pant inhale puff exhale sniff gulp tongueBite lick']
].map(([key,label,c,f])=>({key,label,clips:c.split(' '),faces:f.split(' ')}));

const titles=[
 '單臂振拳 連續握拳 捶胸鼓舞 搓指慶祝 撣肩慶祝 晚安手勢 雙手搭屋 三分手勢 進算加罰 握拳帶勁',
 '指向助攻者 豎起拇指 拍手鼓勵 連拍致意 揚手致意 輕拍胸前 舉臂呼應 高舉招呼 掩口交流 合掌致謝',
 '抬臂催聲 張臂帶動 大幅揮手 抬手呼喊 雙手上提 用力拍掌 高舉雙手 揮手示意 比出高度 連續開合手掌',
 '伸掌示停 示意快上 揮手掃向側邊 招手靠近 左手揮動 換位手勢 指向防區 示意輪轉 招呼回防 舉手協防',
 '抱頭懊惱 掩面嘆氣 懊惱甩手 雙臂垂落 拍胸致歉 扶額 摀臉 垂肩 攤手聳肩 雙掌向外',
 '張臂理論 指向事發處 指向自己 側耳聽哨 仰天攤手 甩臂抗議 指胸反問 示意先碰球 雙手否認 要求重看',
 '攤掌回應 翻掌解釋 亮出雙掌 堅持說明 雙臂反問 大幅攤手 合掌申訴 激動拍手 側身聳肩 打開雙掌',
 '抬手解說 雙手比劃 手勢帶節奏 高位指引 側向示意 低位示意 左手交代 壓手勸冷靜 指出站位 抬手詢問',
 '轉動手腕 托腮思考 按後頸 抱臂等候 雙手叉腰 單側叉腰 雙手背後 手搭腰背 扶腰 身前交手',
 '前臂擦額 手抹眉汗 整理球褲 拉球衣下擺 拉衣透氣 整理衣角 抹鼻尖 活動肩膀 甩手放鬆 擦手掌'
].map(s=>s.split(' '));
// The second beat is an acting choice (e.g. grin into relief), not a
// fractional adjustment to the same expression. Keep each pair unique.
const positive='joy proud fierce roar grin tease smile wink smirk relief nod cool awe wow resolve laugh beam content tongueWink shout chinUp soft surprise'.split(' ');
const tense='disbelief doubt frust angry protest stern glare grit shock fierce tsk worry sideEye resolve wince sneer mutter sigh press ouch huh grimace holdIn'.split(' ');
const quiet='think cool sideEye calm focus inhale exhale soft nod tired press browUp hmm blink2 aim bite stern squint sniff resolve relief suspect puff'.split(' ');
// Live play visits one situation at a time. Keep the same frozen cards as
// the film room, but only allocate a card when it is actually inspected.
const cardsByActor=profiles.map(()=>new Array(contexts.length*10));
// 第二十一位以後每十位（一隊）換一組神情：得分、緊張、平靜各十種，跟別隊的組合不會重複。
// 挑的時候避開那一類動作本來就會用到的神情，否則會出現兩拍一樣的臉
const EXTRA=['evil tongueBite kiss halfL lick stare yell cry browUp sideR|gasp quiver cry exhale gulp dizzy stare seal blink2 meh|yawn seal chew doze content smirk smile giggle sigh quiver',
  'tongue call aim2 focus calm gasp bite gulp ooh hush|scream pant blow puff bite squint evil cold browUp chew|proud awe tongue strain wink moved worry grin smug dizzy',
  'aim grit strain pant blow puff press shy humble hmm|calm focus tongue think bored tired lick smirk cool laugh|fierce joy laugh shock doubt pout beam evil tsk tease',
  'exhale blink2 oops sigh squint mutter chew yawn huh sideEye|soft humble hush chinUp yawn sniff inhale heaven relief nod|surprise wow regret kiss sneer grimace winkL eyeRoll whistle heaven'].map(t=>t.split('|').map(s=>s.split(' ')));
const contextIndex=new Map(contexts.map((c,i)=>[c.key,i]));
function cardFor(p,i,j){
  const list=cardsByActor[p.actor],slot=10*i+j;
  if(list[slot])return list[slot];
  const group=contexts[i],clip=group.clips[j],face=group.faces[j];
  const moods=i<3?positive:i>=4&&i<=6?tense:quiet;
  // Skip the primary expression without creating a filtered array.
  const at=(p.actor+7*j+3*i)%20,skip=moods.indexOf(face);
  let accent=moods[skip>=0 && skip<=at ? at+1 : at];
  if(p.actor>=20){accent=EXTRA[Math.floor(p.actor/10)-2][i<3?0:i>=4&&i<=6?1:2][(p.actor+7*j+3*i)%10]}
  const {id,nature,favorite,fire,poise,empathy,actor,style}=p;
  return list[slot]=Object.freeze({id,nature,favorite,fire,poise,empathy,actor,style,
    slot,context:group.key,label:group.label,title:titles[i][j],clip,face,accent});
}
export function book(id){
  const p=profileOf(id);
  if(!p)return [];
  const list=cardsByActor[p.actor];
  if(!Object.isFrozen(list)){
    for(let i=0;i<contexts.length;i++)for(let j=0;j<10;j++)cardFor(p,i,j);
    Object.freeze(list);
  }
  return list;
}
export const responseCards=p=>book(p.uid);

// A player's rotation belongs to that player across substitutions. Do not
// repeat an eligible performance until its context has been exhausted.
export class Responses {
  constructor(id){
    this.profile=profileOf(id);
    this.used=new Uint16Array(contexts.length);
    this.last=new Int16Array(contexts.length);
    this.reset();
  }
  reset(){
    this.used.fill(0);this.last.fill(-1);
    this.pending=null;this.signatureNext=false;
    this.heat=0;this.lastFoul=-1e5;this.other=-1;
    this.disputeUntil=-1;this.lastCue=-1e5;this.wipeLeft=this.wipeRight=0;
  }
  cool(dt){
    if(this.heat>0)this.heat=Math.max(0,this.heat-dt*(.008+.015*(this.profile?.poise??.5)));
    if(!this.wipeLeft && !this.wipeRight)return;
    this.wipeLeft=Math.max(0,this.wipeLeft-dt*.091);
    this.wipeRight=Math.max(0,this.wipeRight-dt*.091);
  }
  contact(other,now,severity){
    const p=this.profile;
    if(!p)return false;
    const repeat=other===this.other && now-this.lastFoul<48;
    this.heat=Math.min(1,this.heat+.21+.29*p.fire+.24*severity+(repeat?.24:0));
    this.other=other;this.lastFoul=now;
    return this.heat+.24*p.fire-.16*p.poise>.88 && now>=this.disputeUntil;
  }
  choose(context,allowed,recent){
    const p=this.profile,k=contextIndex.get(context);
    if(!p||k===undefined)return;
    let set=allowed?0:0x3ff;
    if(allowed)for(let i=0;i<10;i++)if(allowed(cardFor(p,k,i)))set|=1<<i;
    if(!set)return;
    if(!(set&~this.used[k]))this.used[k]&=~set;
    let choices=set&~this.used[k];
    if(this.last[k]>=0 && (choices&(choices-1)))choices&=~(1<<this.last[k]);
    const fav=contexts[k].clips.indexOf(p.favorite);
    const first=fav>=0 && choices&(1<<fav)?fav:
      (p.actor*7+k*3+Math.round(p.fire*6)+Math.round(this.heat*4))%10;
    // Players on opposite teams can share a first choice. Prefer a take
    // the audience hasn't just seen, without changing either eligibility
    // or personal rotation. Small reply pools fall back to the oldest.
    let oldest=Infinity,fallback;
    for(let i=0;i<10;i++){
      const at=(first+i*(p.actor%2?3:7))%10;
      if(!(choices&(1<<at)))continue;
      const rank=recent?.lastIndexOf(k*10+at)??-1;
      if(rank<0)return cardFor(p,k,at);
      if(rank<oldest){oldest=rank;fallback=at}
    }
    return cardFor(p,k,fallback);
  }
  played(card,now){
    const k=Math.floor(card.slot/10),j=card.slot%10;
    this.used[k]|=1<<j;this.last[k]=j;this.lastCue=now;
    this.pending=null;
  }
  // Wiping uses the authored hand-contact interval, not the end of the clip.
  wipe(clip,f,mir){
    if(clip!=='hSweat'&&clip!=='hBrow')return;
    const end=clip==='hSweat'?34:24;
    if(f<11||f>end+2)return;
    const x=Math.min(1,(f-11)/(end-11));
    const a=Math.min(1,x*3.1),b=Math.min(1,Math.max(0,(x-.32)*1.7));
    this.wipeLeft=Math.max(this.wipeLeft,mir?b:a);
    this.wipeRight=Math.max(this.wipeRight,mir?a:b);
  }
}

// Track confirmed points (including free throws) independently of the
// coach's tactical timeout counter. Breaking a run clears the old banner.
export class Rally {
  constructor(){this.replies=[];this.reset()}
  reset(){this.replies.length=0;this.team=-1;this.points=0;this.at=-1e5;this.quarter=0;this.until=0;this.lastDispute=-1e5;this.moment=null}
  score(team,points,quarter,now,match,shot){
    // Both field goals and free throws are credited before this event.
    // Keep the broadcast cue separate from the camera and possession clocks.
    const after=match?match.score[team]-match.score[1-team]:Infinity;
    const before=after-points;
    const late=match && quarter>=4 && match.clock<=match.qlen/4;
    const change=late && before<=0 && after>=0 ?
      (after===0?'追平':before<0?'反超':'取得領先'):'';
    const close=shot && ['dunk','layup','tip','hook'].includes(shot.kind);
    const horn=shot?.buzzer && match?.pendingEnd && match.clock===0 && shot.kind!=='ft';
    const label=horn ? '壓哨'+(change||'命中') : change || (close?{dunk:'灌籃',layup:'上籃',tip:'補籃',hook:'勾射'}[shot.kind]:'');
    this.moment=label?{team,points,label,clutch:!!(change||horn),until:now+(change||horn?2.15:1.1)}:null;
    this.points=(team===this.team&&quarter===this.quarter?this.points:0)+points;
    this.team=team;this.quarter=quarter;this.at=now;
    this.until=now+(this.points>=5?4.3:0);
    return this.level(team,now);
  }
  level(team,now){
    if(this.team!==team)return 0;
    if(this.moment?.clutch && now<this.moment.until)return 1;
    return Math.min(1,Math.max(0,(this.points-2)/7))*Math.max(0,1-Math.max(0,now-this.at-6)/26);
  }
}
