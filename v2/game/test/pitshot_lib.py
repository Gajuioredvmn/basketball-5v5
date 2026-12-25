# pitshot.py 用的佈置與取景程式（其他檢查工具也可以匯入）
SETUP = r'''(idx)=>{const g=__g,S=g.S,I=g.inp,b=g.ball;if(idx>=0)g.ctrl=g.players[idx];const p=g.ctrl;window.PV=p;
  for(const o of g.players)if(o!==p&&o.onCourt)g.setPos(o,o.pos.x,o.pos.z>0?o.pos.z+4:o.pos.z-4,0);
  g.setPos(p,(S.attack[p.team])*6.2,0,Math.atan2(S.attack[p.team],0));b.state='held';b.holder=p;b.pass=null;b.shot=null;p.A.take(p.pos.x+.3,1.1,p.pos.z,'hold');p.drib=false;p.usedDrib=false;p.action=null;if(p.A.an.act)p.A.an.endAct();S.phase='live';S.poss=p.team;S.shotClock=24;
  I.x=0;I.z=0;I.mag=0;for(let i=0;i<40;i++)g.tick(1);I.b1Down=true;I.b1=true;let n=0;
  for(;n<200;n++){g.tick(1);I.b1Down=false;S.shotClock=24;const a=p.A.an.act;if(n===26){I.b1=false;I.b1Up=true;}else I.b1Up=false;if(p.action==='shoot'&&a&&a.ev.rel!=null&&p.A.an.f>=a.ev.rel-1.5)break;}
  return [p.name,p.action,n,p.A.an.act?p.A.an.act.name:''];}'''
SHOT = r'''([view,fov])=>{const g=__g,p=window.PV,c=g.camera,q=p.A.body.P,y=p.A.an.root.yaw;g.render(1/60);for(const o of g.players){o.A.body.lod(0);o.A.body.group.visible=o===p;}
  const L=view%2===0,j=(L?7:11)*3,back=view<2,a=y+(back?Math.PI:0)+(L?1:-1)*(back?-.75:.85),d=2.6;c.position.set(q[j]+Math.sin(a)*d,q[j+1]+(back?.15:-.45),q[j+2]+Math.cos(a)*d);c.fov=fov;c.aspect=1;c.updateProjectionMatrix();c.lookAt(q[j],q[j+1]-.07,q[j+2]);c.updateMatrixWorld();g.stage.render(c);return 1;}'''
