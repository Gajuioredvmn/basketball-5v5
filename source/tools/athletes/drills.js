// The inspector records actual 60 Hz controller input. Store only one take at
// a time, so a new selection has the same cost on mobile as on desktop.
const drills={
 set:'定點投籃',free:'罰球',pull:'急停跳投',fade:'後仰跳投',xover:'交叉運球',ankle:'晃倒防守者',behind:'背後運球',
 spin:'轉身上籃',post:'背打',float:'中距離高拋',reverse:'反手上籃',clutch:'拉桿上籃',tom:'飛身戰斧扣籃',two:'雙手爆扣',
 lay:'切入上籃',euro:'歐洲步',hesi:'遲疑步',cross:'換手變向',stepback:'後撤步',retreat:'退運護球'
};
function drill(g,sid,kind,emit){
 const I=g.inp,S=g.S,t=+(sid>=100),team=g.roster[t],j=team.findIndex(q=>q.num===sid%100);
 const old=g.roster[0][2],p=team[j],orig=Math.random;
 const mark={clip:'',release:-1,hang:-1,finish:-1,drop:-1,fall:-1,spin:false,clutch:false};
 const guard=kind==='ankle'?g.roster[1-t][p.role]:null;
 let rnd=4093+sid*71;
 Math.random=()=>((rnd=Math.imul(rnd,1664525)+1013904223>>>0)/4294967296);
 try{
   if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
   g.roster[0][2]=p;team[j]=old;p.team=0;p.sid=sid;p.forceMake=true;p.A.hand=p.lefty?0:1;
   p.forceStyle=p.forceHang=p.forceDK=p.forceJS=p.forceLU=null;
   g.startPractice(false);
   Object.assign(I,{x:0,z:0,mag:0,sprintHeld:false,b1:false,b1Up:false,b1Down:false,b4Down:false});
   const drive=['pull','float','lay','tom','two','spin','reverse','clutch','euro'].includes(kind);
   const side=kind==='reverse',bx=12.725,dist=()=>Math.hypot(bx-p.pos.x,p.pos.z);
   g.setPos(p,kind==='free'?8.185:bx-(side?1.7:drive?9:kind==='post'?3.3:6.3),side?5:0,side?Math.PI-.28:Math.PI/2);
   p.clutched=p.released=false;
   if(guard){
     guard.action=null;guard.jy=0;guard.fallen=false;guard.breakT=0;
     Object.assign(guard.A.an.goal,{vx:0,vz:0,tx:null,tz:null,yaw:-Math.PI/2});
     guard.A.an.air=guard.A.an.airH=0;
     guard.A.setMode('def');
     g.setPos(guard,p.pos.x+1.38,0,-Math.PI/2);
   }
   let k=-30;
   function step(){
     g.tick(1);
     if(guard){
       // The match decides a fall from how far his planted weight went.
       // The drill shows that outcome every time: he takes the fake,
       // slides with it, and is beaten by the counter.
       const r=guard.A.an.cutRead;
       if(r && mark.fall<0){
         const hidden=guard.hidden,on=guard.onCourt;
         guard.hidden=false;guard.onCourt=true;
         r.bites=true;r.risk=-1;
         if(guard.biteT>0 && guard.biteDir){
           guard.biteT-=1/60;
           g.setPos(guard,guard.pos.x+guard.biteDir.x*.030,guard.pos.z+guard.biteDir.z*.030,-Math.PI/2);
           guard.A.an.cutRead=r;
         }
         const result=g.cutStep(r,guard,g.ball.holder,1/60,false);
         guard.hidden=hidden;guard.onCourt=on;
         if(result)guard.A.an.cutRead=null;
         // On the spot the dribbler hardly travels, so the match's test for
         // separation cannot pass. Judge the drill by the slide alone.
         const slid=(guard.pos.x-r.x)*r.fake.x+(guard.pos.z-r.z)*r.fake.z;
         if(result==='fall' || !result && r.crossed>.2 && slid>.34){
           guard.A.an.cutRead=null;guard.biteT=0;
           g.fallDown(guard,-Math.PI/2);mark.fall=k;
         }
       }
       g.updateFallen(guard);g.stepActor(guard,1/60);
     }
     if(k>=0){
       if(!p.A.body.P.every(Number.isFinite))throw Error('Invalid joints');
       if(p.action==='move')mark.clip=p.lastMove;
       if(p.lastMove==='spin')mark.spin=true;
       if(['layup','dunk','shoot','ftshoot'].includes(p.action)||p.A.an.act?.post)mark.clip=p.A.an.act?.name;
       if(p.clutched)mark.clutch=true;
       if(p.released && mark.release<0)mark.release=k;
       if(p.action==='hang'&&mark.hang<0)mark.hang=k;
       if(p.action==='hang'&&p.dunk?.t>.19&&mark.finish<0)mark.finish=k;
       if(p.unhook&&mark.drop<0)mark.drop=k;
       if(emit)emit(p,guard,k);
     }
     k++;
   }
   for(let i=0;i<40;i++)step();
   if(drive){
     Object.assign(I,{mag:1,x:side?.3:1,z:side?-.954:0,sprintHeld:['tom','two'].includes(kind)});
     const target={pull:5.8,two:3.40,float:5.6,reverse:3.9,spin:5.1}[kind]||4.8;
     for(let i=0;i<165 && dist()>target;i++)step();
   }
   const stick={behind:[0,1],xover:[1,0],hesi:[0,-1],cross:[.71,.71],stepback:[.71,-.71],spin:[1,0],ankle:[1,0]};
   if(kind==='retreat'){
     const start=p.pos.x;
     let loaded=0;
     for(let i=0;i<112;i++){
       I.mag=i<72?.48:i<96?.56:0;
       I.x=i<72?-I.mag:I.mag;
       step();
       if(i<72 && p.A.an.stepLayer?.clip && p.drib && Math.sin(p.facing)>.5)loaded++;
       if(i===71)mark.distance=start-p.pos.x;
     }
     if(loaded>8 && mark.distance>.65)mark.clip='retreat';
     return {...mark,loaded,count:k};
   }
   if(kind==='still'){
     for(let i=0;i<96;i++){
       I.b4Down=i===0 || i===15;
       step();
       if(mark.bounce==null && p.A.bl.fly && p.A.bl.up)mark.bounce=k-1;
     }
     return {...mark,count:k};
   }
   if(stick[kind]||kind==='post'){
     if(stick[kind]){[I.x,I.z]=stick[kind];I.mag=1}
     if(kind==='post') I.footHold=true;else I.b4Down=true;
     step();I.b4Down=false;
     if(kind==='spin'){for(let i=0;i<6;i++)step();I.b4Down=true;step();I.b4Down=false}
     for(let i=0;i<(guard?172:115);i++){
       if(kind==='post'&&i===5)I.x=I.mag=1;
       if(guard && guard.breakT<=0 && mark.fall<0 && i<44 && Math.hypot(p.vel.x,p.vel.z)>1.06){
         // Demonstrate the committed defender outcome of the live balance check.
         const sign=p.A.hand?1:-1;
         const fake=new g.THREE.Vector3(0,0,sign);
         guard.vel.copy(fake).multiplyScalar(2.55);
         guard.A.an.sim.vz=guard.vel.z;
         g.teams[1][p.idx]=guard;
         const random=Math.random;Math.random=()=>0;
         try{g.biteCheck(p,'xover',fake)}finally{Math.random=random;g.teams[1].length=0}
       }
       step();
       if(kind==='spin'&&p.lastMove==='spin'&&!p.action)break;
       if(kind!=='spin'&&kind!=='post'&&i===42)I.x=I.z=I.mag=0;
     }
     if(kind!=='spin')return {...mark,count:k};
   }
   if(kind==='fade'){I.mag=1;I.x=-1}
   if(kind==='pull')I.mag=I.x=0;
   if(kind==='float')I.mag=I.x=.58;
   if(kind==='euro'){I.x=.55;I.z=.835}
   if(kind==='free'){
     S.ft={team:0,n:2,k:0,t:0,shooter:p,stage:'aim'};
     S.stats[0].fta??=0;
     g.ftShoot(p);
   }else I.b1Down=I.b1=true;
   step();I.b1Down=false;
   let landed=0;
   for(let i=0;i<325;i++){
     if(p.action==='layup'&&kind==='clutch'&&p.A.an.act.air&&!p.clutched)I.b4Down=true;
     if(I.b1 && (p.sh ? p.sh.t>=Math.max(.18,p.sh.T-.012) : i>24)){I.b1=false;I.b1Up=true}
     if(p.released)I.mag=I.x=I.z=0;
     step(); I.b1Up=I.b4Down=false;
     if(mark.release>=0 && !p.action && !p.unhook && ++landed>21)break;
   }
   return {...mark,count:k};
 }finally{
   Math.random=orig;g.roster[0][2]=old;team[j]=p;p.team=t;delete p.sid;delete p.forceMake;
 }
}

// Record one reaction in place. Reuse only the selected render rig. The
// preview has no possession, game clock, input, opponents or play callbacks.
function reactionTake(g,player,card,emit){
  const live=player.A,body=live.body,dt=1/60;
  const A=Object.create(live);
  A.an=new live.an.constructor(g.db,body,g.sets,player.num+50*player.team);
  A.bl={...live.bl,on:false,m:'none',fly:false};
  A.hands=A.hd=A.ev=A.rim=A.hook=A.fix=A.fold=A.look=A.dunkPose=A.unhookAge=null;
  A.rw=[0,0];A.gw=[0,0];A.reach=[null,null];A.fixU=0;A.lkw=1;
  const random=Math.random;
  let seed=7919+card.slot*23+player.num*47+player.team;
  Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  try{
    const face=new player.face.constructor(body.mat,player.num);
    face.reaction=A.an.reaction=new live.an.reaction.constructor(player.num+100*player.team,player.fc?.[0]);
    const p={...player,A,face,pos:player.pos.clone(),vel:player.vel.clone(),onCourt:true,hidden:false,
      sta:1,action:null,act:null,pairing:null,post:null,follow:null,dunk:null,unhook:null,fallen:false,cel:null,
      drib:false,guard:null,fabric:null,released:false,appr:null,chat:null,blOn:null,emo:null};
    g.setPos(p,6.5,0,0);A.setMode('free');
    A.look=new g.THREE.Vector3(6.5,p.H-.13,3);
    for(let i=0;i<20;i++)g.stepActor(p,dt);
    // The brow wipes need a damp starting surface. All other takes begin
    // fresh, independent of the card or drill viewed immediately before.
    if(card.clip==='hSweat' || card.clip==='hBrow')A.an.reaction.feel.wet=.88;
    if(g.performResponse(p,card)===false)throw Error('無法播放'+card.title);
    let tail=0;
    for(let i=0;i<300;i++){
      g.stepActor(p,dt);
      emit(p);
      if(!A.an.ov && !A.an.act && ++tail>=20)break;
    }
  }finally{Math.random=random}
}
