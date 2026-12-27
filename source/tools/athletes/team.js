(async function filmroom(){
 const $=s=>document.querySelector('#filmroom '+s);
 const busy=$('#filmLoading'),who=$('#filmWho'),what=$('#filmMove'),bar=$('#filmProgress'),play=$('#filmPlay');
 while (!window.__loaded){
   await new Promise(r=>setTimeout(r,180));
   const msg=document.getElementById('ldtxt')?.textContent;
   if(msg)$('#filmLoading div').textContent=msg;
   if(msg?.includes('失敗'))return;
 }
 const g=window.__g,T=g.THREE,scene=new T.Scene(),stage=$('#filmStore');
 const cam=new T.PerspectiveCamera(33,1,.045,55),renderer=g.renderer,canvas=renderer.domElement;
 const V=(x,y,z)=>new T.Vector3(x,y,z), rimX=12.725,rimY=3.048,dt=1/60;
 const people=new Map();
 g.roster.forEach((list,t)=>{
   const group=document.createElement('optgroup');group.label=['臺北','高雄'][t];who.append(group);
   for(const p of list){
     const sid=100*t+p.num;
     people.set(sid,p);group.append(new Option(group.label+'　'+p.num+' '+p.name,sid));
     const body=p.A.body;scene.add(body.group);body.lod(0);body.group.visible=false;
     body.m0.castShadow=body.m0.receiveShadow=true;
   }
 });
 const moves={...drills,still:'原地胯下換手'};
 for(const k in moves)what.add(new Option(moves[k],k));
 const query=new URLSearchParams(location.search);
 const sid=query.get('player'),move=query.get('move');
 who.value=sid && people.has(+sid)?String(+sid):'150';
 what.value=Object.hasOwn(moves,move)?move:'two';
 const reaction=$('#filmReaction'),back=$('#filmBefore'),next=$('#filmNext'),room=document.getElementById('filmroom');
 const noBall=V(0,-10,0),slot=Number(query.get('reaction'));
 let card=null,reacting=false;
 function mode(enabled){
   reacting=enabled;
   room.classList.toggle('reactions',enabled);
   $('#filmDrills').setAttribute('aria-pressed',!enabled);
   $('#filmReactions').setAttribute('aria-pressed',enabled);
   what.hidden=enabled;reaction.hidden=back.hidden=$('#filmPoint [data-c="4"]').hidden=!enabled;
   next.textContent=enabled?'→':'下一招';
   next.setAttribute('aria-label',enabled?'下一個反應':'下一招');
 }
 function listCards(){
   // Group by the game's situation labels, keeping each public number stable.
   const selected=reaction.value;
   reaction.replaceChildren();
   let group;
   for(const entry of g.responseCards(people.get(+who.value))){
     if(!group || group.label!==entry.label){
       group=document.createElement('optgroup');group.label=entry.label;reaction.append(group);
     }
     group.append(new Option(String(entry.slot+1).padStart(3,'0')+'　'+entry.title,entry.slot));
   }
   if(selected!=='')reaction.value=selected;
 }
 listCards();
 mode(Number.isInteger(slot)&&slot>=1&&slot<=reaction.options.length);
 if(reacting)reaction.value=String(slot-1);
 stage.prepend(canvas);
 const fit=()=>{
   const w=stage.clientWidth,h=stage.clientHeight;
   renderer.setPixelRatio(Math.min(1.65,devicePixelRatio));renderer.setSize(w,h,false);
   cam.aspect=w/h;cam.updateProjectionMatrix();dirty=true;
 };
 const light=(x,y,z,c,v)=>{const l=new T.DirectionalLight(c,v);l.position.set(x,y,z);scene.add(l);return l};
 const key=light(4,5,3,0xfff4e9,2.5);light(2,1,-4,0xcfe4ff,1.18);light(-3,3,-2,0xffedd0,2.64);
 scene.add(new T.HemisphereLight(0xe4ebff,0xf3c19c,1.34),key.target);
 scene.background=new T.Color(0x2b3c54);scene.fog=new T.FogExp2(0x2b3c54,.046);
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
 key.castShadow=true;key.shadow.mapSize.set(1024,1024);
 Object.assign(key.shadow.camera,{left:-2.8,right:2.8,bottom:-2.8,top:2.8,near:.1,far:17});
 key.shadow.camera.updateProjectionMatrix();key.shadow.bias=-.00025;key.shadow.normalBias=.005;
 const plane=new T.Mesh(new T.PlaneGeometry(80,80),new T.MeshStandardMaterial({color:0x25374f,roughness:.96}));
 plane.rotation.x=-Math.PI/2;plane.receiveShadow=true;scene.add(plane);
 const paint=new T.MeshBasicMaterial({color:0x64809e,transparent:true,opacity:.46});
 const line=(x,z,w,d)=>{const o=new T.Mesh(new T.PlaneGeometry(w,d),paint);o.rotation.x=-Math.PI/2;o.position.set(x,.002,z);scene.add(o)};
 for(const z of [-2.44,2.44])line(11.43,z,5.79,.035);
 line(8.535,0,.035,4.88);line(14.325,0,.04,15.24);
 for(const [x,r,a,l] of [[8.535,1.83,0,2*Math.PI],[rimX,1.22,Math.PI/2,Math.PI],[rimX,7.24,1.27,3.75]]){
   const o=new T.Mesh(new T.RingGeometry(r-.018,r+.018,140,1,a,l),paint);
   o.rotation.x=-Math.PI/2;o.position.set(x,.002,0);scene.add(o)
 }
 const rim=new T.Group(),hinge=13.086;
 scene.add(rim);rim.position.set(hinge,rimY,0);
 const orange=new T.MeshStandardMaterial({color:0xec5023});
 const hoop=new T.Mesh(new T.TorusGeometry(.2376,.0095,12,64).rotateX(Math.PI/2),orange);
 hoop.position.x=rimX-hinge;rim.add(hoop);
 const block=new T.Mesh(new T.BoxGeometry(.16,.035,.13),orange);block.position.set(-.058,-.014,0);rim.add(block);
 const board=new T.Mesh(new T.BoxGeometry(.021,1.067,1.829),new T.MeshStandardMaterial({color:0xcae3ff,transparent:true,opacity:.095,depthWrite:false}));
 board.position.set(13.124,3.429,0);scene.add(board);
 for(const [h,w,y] of [[1.067,1.829,3.429],[.46,.61,3.285]]){
   const edges=new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(.006,h,w)),new T.LineBasicMaterial({color:0xcde3ff,transparent:true,opacity:.47}));
   edges.position.set(13.109,y,0);scene.add(edges)
 }
 const net=new g.Net(1,scene),ball=g.ballMesh;scene.add(ball);ball.castShadow=true;
 let frames=[],bestView=[.58,.11,-.53,.28],mark,at=0,prev=performance.now(),running=false,dirty=true,orbit=.54,pitch=.11,scale=1,view=0;
 fit();addEventListener('resize',fit);
 const seek=n=>{at=T.MathUtils.clamp(n,0,frames.length-1);dirty=true};
 const run=v=>{running=v;play.textContent=v?'暫停':'播放'};
 function camera(c){
    view=+c;scale=1;
    orbit=[bestView[0],-.17,.15,bestView[2]][view];pitch=[bestView[1],.085,1.36,bestView[3]][view];
    if(card){
      orbit=[.23,-1.34,.12,.31,.11][view];
      pitch=[.05,.07,1.36,.16,.03][view];
    }
    for(const b of document.querySelectorAll('#filmPoint [data-c]')){
      b.classList.toggle('active',+b.dataset.c===view);
      b.setAttribute('aria-pressed',+b.dataset.c===view);
    }
    dirty=true;
 }
 // Score several key frames, then keep a single azimuth for the shot.
 // A stable camera lets the viewer see the entire gather and the landing.
 function chooseCamera(k){
    let best=-Infinity,detail=-Infinity,pair=[.69,.13],close=[-.53,.28];
    // Use the moving face, ball and wrists through gather, release and
    // follow-through. Pick one fixed direction for each field of view.
    const samples=[-24,-16,-10,-5,0,4,9].map(delta=>{
      const frame=frames[T.MathUtils.clamp(k+delta,0,frames.length-1)],a=frame.actors[0];
      const sight=g.portraitSight(a.m,j=>a.j[j],a.b.c.build?.headScale||1,frame.pos);
      return {frame,a,sight};
    });
    for(const pitch of [-.14,.08,.24,.42])for(let i=0;i<60;i++){
      const yaw=i*Math.PI/30,cs=Math.cos(yaw),sn=Math.sin(yaw);
      const ray=V(sn*Math.cos(pitch),Math.sin(pitch),cs*Math.cos(pitch));
      const right=V(cs,0,-sn),up=ray.clone().cross(right);
      let score=0,handScore=0,worst=1;
      for(const {frame,a,sight} of samples){
        const P=a.j,head=sight.center;
        const gap=sight.gap(a.detail.clone().addScaledVector(ray,mark.hang>=0?1.85:2.6));
        const facing=ray.dot(sight.forward);
        worst=Math.min(worst,gap);
        score+=2.8*facing-52*Math.max(0,.032-gap);
        const screen=p=>{const v=p.clone().sub(head);return new T.Vector2(v.dot(right),v.dot(up))};
        const lineDist=(p,q)=>{
           const u=screen(p),d=screen(q).sub(u);
           return u.addScaledVector(d,T.MathUtils.clamp(-u.dot(d)/(d.lengthSq()||1),0,1)).length()
        };
        const span=P[7].clone().sub(P[11]),front=V(-span.z,0,span.x).normalize();
        score+=1.6*ray.dot(front)+.68*sn-1.8*Math.abs(pitch);
        for(const n of [7,11]){
           const space=Math.min(lineDist(P[n],P[n+1]),lineDist(P[n+1],P[n+2]));
           score+=4*Math.min(.27,space)-15*Math.max(0,.155-space);
        }
        const apart=Math.min(.52,screen(P[9]).distanceTo(screen(P[13])));
        score+=1.3*apart;
        handScore+=2.6*facing+2.7*apart-1.25*Math.abs(pitch-.18)-72*Math.max(0,.042-gap);
        for(const n of [8,12])handScore+=2.6*screen(P[n]).distanceTo(screen(P[n+1]));
        score-=16*Math.max(0,.285-screen(frame.pos).length());
        if(mark.hang>=0){
           const netDistance=lineDist(V(rimX,rimY,0),V(rimX,2.63,0));
           score-=Math.max(0,.52-netDistance)*13+Math.max(0,.342-netDistance)*44;
           score+=.95*Math.abs(cs);
           handScore-=32*Math.max(0,.264-netDistance);
        }
        if(frame.actors[1])score+=5*Math.min(1.3,screen(frame.actors[1].hip).distanceTo(screen(a.hip)));
      }
      handScore+=.34*score-60*Math.max(0,.018-worst);
      if(handScore>detail){close=[yaw,pitch];detail=handScore}
      if(score>best){pair=[yaw,pitch];best=score}
    }
    return [...pair,...close];
 }
 function take(active){
   const id=+who.value,p=people.get(id),kind=what.value;
   const last=card;
   card=reacting?g.responseCards(p)[+reaction.value]:null;
   for(const q of people.values()){q.A.body.group.visible=false;q.A.body.cloth?.reset()}
   frames=[];ball.quaternion.identity();const sim=new g.Net(1,new T.Group());
   const capture=q=>{
     const b=q.A.body,u=b.mat.userData.u;
     if(!card)q.face.base=q.face.actionExpression(q,g.ball.holder,false)??(q.guard?'focus':'calm');
     if(!card)q.face.amt=1;
     q.face.update(dt,b,q.A.look,true);
     b.group.visible=true;b.lod(0);
     if(b.cloth)b.cloth.wet=u.uClothWet.value;
     const sweat=[u.uSweat.value,u.uSweatTime.value,u.uBrowDry.value.x,u.uBrowDry.value.y];
     return {b,sweat,wet:u.uClothWet.value.clone(),fabric:b.updateFabric(dt,card?noBall:g.ball.pos,false)?.slice(),strain:u.uStrain?.value.clone(),j:Array.from({length:14},(_,i)=>V().fromArray(b.P,i*3)),m:b.sk.data.slice(),f:q.face.E.flatMap(e=>e.toArray()),h:u.uHem.value.clone(),s:u.uSway.value.clone(),hip:V().fromArray(b.P),w:V().fromArray(b.P,27).lerp(V().fromArray(b.P,39),.5)};
   };
   if(card){
     // Store the same facial and skeletal samples as the sports drills.
     // No ball path, shot replay, net simulation or live controller ticks.
     let peak=0,best=-Infinity;
     reactionTake(g,p,card,q=>{
       const a=capture(q);
       const lift=Math.max(a.j[9].y,a.j[13].y)-a.hip.y;
       const score=lift*.5+(q.A.an.ov?.w||0)+.17*Math.max(...a.f.slice(0,12));
       if(score>best){best=score;peak=frames.length}
       frames.push({actors:[a],pivot:a.hip,tilt:0});
     });
     mark={peak,finish:-1,hang:-1,release:-1,drop:-1,fall:-1};
   }else mark=drill(g,id,kind,(a,b)=>{
      const tilt=a.dunk?.tilt||0;
      sim.step(dt,g.ball,tilt,[]);
      const actors=b?[capture(a),capture(b)]:[capture(a)];
      g.spinBall(dt);
      frames.push({actors,tilt,rotation:ball.quaternion.clone(),hit:g.bounceKey(dt),net:sim.p.slice(),pos:g.ball.pos.clone(),pivot:actors[0].hip.clone()});
   });
   for(let i=0;i<frames.length;i++){
     const f=frames[i];f.center=V();
     for(let j=-6;j<=6;j++)f.center.addScaledVector(frames[T.MathUtils.clamp(i+j,0,frames.length-1)].pivot,(7-Math.abs(j))/49);
     if(f.actors[1])f.center.lerp(f.actors[1].hip,.44);
     // Keep the hands in the crop while approaching and leaving the rail.
     const a=f.actors[0];
     a.detail=a.w.clone().lerp(a.j[5],.19);
     if(mark.hang>=0){
       const lock=T.MathUtils.smoothstep(i,mark.release-31,mark.release-3)*
         (1-T.MathUtils.smoothstep(i,mark.drop,mark.drop+27));
       a.detail.lerp(V(rimX-.13,rimY-.09,0),lock);
     }
   }
   $('#filmName strong').textContent=card?card.title:moves[kind];
   $('#filmName span').textContent=(id>=100?'高雄':'臺北')+'　'+p.name+'　#'+p.num;
   $('#filmName i').textContent=card?card.nature:p.hcm+' cm　／　'+(p.lefty?'左手':'右手')+'　／　'+p.arch;
   $('#filmGrip').hidden=mark.finish<0;
   if(card){
     bar.max=frames.length-1;camera(last?view:0);
     seek(active?0:mark.peak);run(active);
     return;
   }
   bestView=chooseCamera(mark.fall>0?mark.fall+14:mark.release>0?mark.release-3:Math.floor(frames.length*.42));
   if(kind==='still')bestView=[1.87,.09,1.97,.23];
   if(kind==='fade')bestView[0]=.36;
   bar.max=frames.length-1;camera(0);
   seek(active?0:(mark.bounce??Math.max(0,mark.release-3)));run(active);
 }
 function draw(){
    const k=Math.floor(at),f=frames[k],z=frames[Math.min(k+1,frames.length-1)],t=at-k;
    bar.value=k;$('output').textContent=(k+1)+' / '+frames.length;
    $('#filmLabel').textContent=card?card.label+'　'+String(card.slot+1).padStart(3,'0')+' / '+reaction.options.length:
     mark.drop>=0&&k>=mark.drop?'鬆手落地':
     mark.hang>=0&&k>=mark.hang?'掛框':mark.release>=0&&k>=mark.release?'出手':
     mark.fall>=0&&k>=mark.fall?'重心偏移':mark.spin?'轉身切入':'';
    rim.rotation.z=T.MathUtils.lerp(f.tilt,z.tilt,t);
    if(!card){net.p.set(f.net);net.dirty=true;net.draw(.0025)}
    ball.visible=!card;
    if(!card)g.replayPoint(ball.position,f.pos.toArray(),z.pos.toArray(),t,z.hit);
    if(!card)ball.quaternion.copy(f.rotation).slerp(z.rotation,t);
    for(let i=0;i<f.actors.length;i++){
      const {b,m,h,s,f:face}=f.actors[i],u=b.mat.userData.u,next=z.actors[i];
      for(let a=0;a<m.length;a++)b.sk.data[a]=m[a]+(next.m[a]-m[a])*t;
      if(b.cloth){
        const a=b.clothAttr.array,o=b.cloth.first*3,lo=f.actors[i].fabric,hi=next.fabric;
        for(let j=0;j<lo.length;j++)a[o+j]=lo[j]+(hi[j]-lo[j])*t;
        u.uStrain.value.copy(f.actors[i].strain).lerp(next.strain,t);
        b.uploadFabric();
      }
      b.sk.boneTexture.needsUpdate=true;u.uHem.value.copy(h).lerp(next.h,t);u.uSway.value.copy(s).lerp(next.s,t);
      // Interpolate the same two samples as the skeleton, including
      // when the inspector is paused, reversed or scrubbing in slow motion.
      for(let n=0;n<u.uE.value.length;n++){
        const a=4*n;
        u.uE.value[n].set(
          T.MathUtils.lerp(face[a],next.f[a],t),
          T.MathUtils.lerp(face[a+1],next.f[a+1],t),
          T.MathUtils.lerp(face[a+2],next.f[a+2],t),
          T.MathUtils.lerp(face[a+3],next.f[a+3],t));
      }
      const from=f.actors[i].sweat,to=next.sweat;
      u.uSweat.value=T.MathUtils.lerp(from[0],to[0],t);
      u.uSweatTime.value=T.MathUtils.lerp(from[1],to[1],t);
      u.uBrowDry.value.set(T.MathUtils.lerp(from[2],to[2],t),T.MathUtils.lerp(from[3],to[3],t));
      u.uClothWet.value.copy(f.actors[i].wet).lerp(next.wet,t);
      if(card)u.uBall.value.set(0,-10,0,0);
      else u.uBall.value.set(...ball.position.toArray(),.12);
      b.resolveSeams(card?noBall:ball.position);
    }
    const focus=f.center.clone().lerp(z.center,t),hi=mark.hang>=0;
    const rel=mark.release,near=hi?T.MathUtils.smoothstep(k,rel-53,rel-4)*(1-T.MathUtils.smoothstep(k,mark.drop,mark.drop+35)):0;
    key.target.position.copy(focus);key.position.set(4,5,3).add(focus);
    let d=5.17+.7*near;
    focus.y=Math.max(1.1,focus.y*.64+.47)+.20*near;
    if(hi)focus.lerp(V(rimX,2.67,0),.23*near);
    else if(rel>0)focus.y+=.21*T.MathUtils.smoothstep(k,rel-28,rel)*(1-T.MathUtils.smoothstep(k,rel+10,rel+36));
    else if(f.actors[1]){d=6.25;focus.y=1.05}
    else if(mark.bounce!=null){d=4.46;focus.y=.94}
    if(view===3 || view===2){
       if(view===3 && mark.bounce!=null)focus.y=.68;
       else if(view===3)focus.copy(f.actors[0].detail).lerp(z.actors[0].detail,t);
       else if(hi)focus.set(rimX-.13,rimY-.09,0);
       d=view===3?2.6-.75*near:(hi?3.5:5.1);
    }
    if(card){
      if(view===4){
        focus.copy(f.actors[0].j[5]).lerp(z.actors[0].j[5],t);
        focus.y+=.046;d=1.25;
      }else if(view===3){
        focus.copy(f.actors[0].w).lerp(z.actors[0].w,t);
        d=2.82;
      }else{
        focus.y=people.get(+who.value).H*.55;d=4.82;
      }
      if(cam.aspect<.74)d*=Math.max(1,(view===3?.94:view===4?.46:.68)/cam.aspect);
    }else if(cam.aspect<.86)d*=Math.max(1,(f.actors[1]?1.07:.69)/cam.aspect);
    cam.position.set(Math.sin(orbit)*Math.cos(pitch),Math.sin(pitch),Math.cos(orbit)*Math.cos(pitch)).multiplyScalar(d*scale).add(focus);
    cam.lookAt(focus);renderer.render(scene,cam);
 }
 let mouse;
 canvas.onpointerdown=e=>{mouse=e;canvas.setPointerCapture(e.pointerId)};
 canvas.onpointermove=e=>{if(!mouse)return;orbit-=(e.clientX-mouse.clientX)*.009;pitch=T.MathUtils.clamp(pitch+(e.clientY-mouse.clientY)*.007,-1.25,1.53);mouse=e;dirty=true};
 canvas.onlostpointercapture=()=>mouse=null;
 canvas.onwheel=e=>{e.preventDefault();scale=T.MathUtils.clamp(scale*Math.exp(e.deltaY*.001),.38,2.45);dirty=true};
 function select(){
   const url=new URL(location.href);
   url.searchParams.set('player',who.value);
   url.searchParams.delete(reacting?'move':'reaction');
   url.searchParams.set(reacting?'reaction':'move',reacting?String(+reaction.value+1):what.value);
   history.replaceState(null,'',url);
   take(true);fit();
 }
 who.onchange=()=>{listCards();select()};
 what.onchange=reaction.onchange=select;
 $('#filmReactions').onclick=()=>{if(!reacting){mode(true);select()}};
 $('#filmDrills').onclick=()=>{if(reacting){mode(false);select()}};
 const cycle=delta=>{
   const el=reacting?reaction:what,n=el.options.length;
   el.selectedIndex=(el.selectedIndex+delta+n)%n;select()
 };
 next.onclick=()=>cycle(1);back.onclick=()=>cycle(-1);
 const jump=n=>{run(false);seek(n)};
 $('#filmPeak').onclick=()=>jump(card?mark.peak:mark.bounce!=null?mark.bounce:mark.fall>0?mark.fall+15:mark.release>0?mark.release-2:frames.length*.42);
 $('#filmGrip').onclick=()=>{camera(3);jump(mark.finish)};
 for(const b of document.querySelectorAll('#filmPoint [data-c]'))b.onclick=()=>camera(b.dataset.c);
 bar.oninput=()=>jump(+bar.value);$('#filmPrev').onclick=()=>jump(Math.floor(at)-1);$('#filmAfter').onclick=()=>jump(Math.floor(at)+1);
 play.onclick=()=>{if(at>=frames.length-1)seek(0);run(!running)};
 addEventListener('keydown',e=>{
   if(['SELECT','INPUT','BUTTON'].includes(e.target.tagName))return;
   if(e.key==='ArrowRight'||e.key==='ArrowLeft')jump(Math.floor(at)+(e.key==='ArrowRight'?1:-1));
   if(e.code==='Space'){e.preventDefault();play.click()}
 });
 function animate(now){
    const elapsed=Math.min(.075,(now-prev)/1000);prev=now;
    if(running){seek(at+elapsed*60*Number($('#filmRate').value));if(at>=frames.length-1)run(false)}
    if(dirty){draw();dirty=false}
    requestAnimationFrame(animate)
 }
 take(reacting || Object.hasOwn(moves,move));draw();busy.hidden=true;requestAnimationFrame(animate);
})().catch(e=>{document.querySelector('#filmLoading div').textContent='載入失敗　'+e.message;console.error(e)});
