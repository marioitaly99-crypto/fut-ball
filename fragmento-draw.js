let renderer3D=null,r3dKey='',r3dBox=null,r3dFail=false;
const aidXY=(x,y)=>renderer3D.worldToScreen(x,y);
const aidArc=(cx,cy,r,a0=0,a1=Math.PI*2)=>Array.from({length:49},(_,i)=>{const a=a0+(a1-a0)*i/48;return[cx+Math.cos(a)*r,cy+Math.sin(a)*r]});
function aidLine(pts,color,width,dash=[]){ctx.save();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.lineCap=ctx.lineJoin='round';
  ctx.beginPath();pts.forEach(([x,y],i)=>{const s=aidXY(x,y);ctx[i?'lineTo':'moveTo'](s.sx,s.sy)});ctx.stroke();ctx.restore()}

function drawAids(mine,zoom){
  const S=G.sp,k=G.k;
  if(mine)aidLine(aidArc(mine.x,mine.y,mine.r+7),'rgba(255,255,255,.75)',3); /* aro de mi jugador */
  if(G.ko){const c='rgba(250,204,21,.75)';aidLine([[G.w/2,0],[G.w/2,G.h]],c,3,[8,10]);aidLine(aidArc(G.w/2,G.h/2,G.h*.14),c,3,[8,10])}
  if(S&&!G.pen){ /* círculos de pelota parada */
    aidLine(aidArc(S.x,S.y,SPF),S.team==='red'?'rgba(255,93,93,.8)':'rgba(59,156,255,.85)',3,[8,10]);
    aidLine(aidArc(S.x,S.y,S.rad||SPR),'rgba(235,240,250,.55)',3,[8,10]);
  }
  if(S&&!G.pen&&S.aimAng!=null&&!S.botTake&&mine&&mine.team===S.team&&SP_AIM_T.includes(S.type)){ /* flecha de tiro */
    const a=S.aimAng,at=(d,o=0)=>[S.x+Math.cos(a+o)*d,S.y+Math.sin(a+o)*d],end=at(150*k),col='rgba(250,204,21,.95)',h=14*k;
    aidLine([at(G.ball.r+4),end],col,4,[10,8]);
    aidLine([-.45,.45].flatMap((o,i)=>{const p=[end[0]-Math.cos(a+o)*h,end[1]-Math.sin(a+o)*h];return i?[p]:[p,end]}),col,4);
  }
  if(S&&S.type==='libre'&&RL()&&!G.pen){ /* mira de tiro libre */
    const R=88*k,c=fkAngles(S),tm=c[1],rel=a=>Math.atan2(Math.sin(a-tm),Math.cos(a-tm)),
      spread=Math.max(.3,Math.abs(rel(c[0])),Math.abs(rel(c[2]))),
      disp=[tm+Math.sign(rel(c[0])||-1)*spread,tm,tm+Math.sign(rel(c[2])||1)*spread],sel=(S.aim|0)+1,own=!!mine&&mine.team===S.team;
    aidLine(aidArc(S.x,S.y,R,tm-spread-.16,tm+spread+.16),'rgba(255,255,255,.9)',4);
    if(own)aidLine([[S.x,S.y],[S.x+Math.cos(c[sel])*260,S.y+Math.sin(c[sel])*260]],'rgba(250,204,21,.85)',2.5,[9,8]);
    disp.forEach((a,i)=>{const p=aidXY(S.x+Math.cos(a)*R,S.y+Math.sin(a)*R),on=own&&i===sel;
      ctx.beginPath();ctx.arc(p.sx,p.sy,on?10:6.5,0,7);ctx.fillStyle=on?'#facc15':'#fff';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#0b0f1a';ctx.stroke()});
    if(own){const p=aidXY(S.x+Math.cos(disp[sel])*(R+28*k),S.y+Math.sin(disp[sel])*(R+28*k)),txt=['ARRIBA','MEDIO','ABAJO'][sel]+' · ↑/↓';
      ctx.save();ctx.font=`800 13px ${RF}`;ctx.textAlign='center';ctx.lineWidth=4;ctx.strokeStyle='#0b0f1a';ctx.strokeText(txt,p.sx,p.sy);ctx.fillStyle='#fde68a';ctx.fillText(txt,p.sx,p.sy);ctx.restore()}
  }
  G.players.forEach(p=>{if(p.team==='spec')return; /* barra de potencia: reutiliza tu chgBar() */
    const s=aidXY(p.x,p.y);ctx.save();ctx.translate(s.sx,s.sy);ctx.scale(zoom,zoom);ctx.translate(-p.x,-p.y);chgBar(p);ctx.restore()});
}

function draw(){
  if(!window.Renderer3D||r3dFail||window.use3D===false){if(r3dBox)r3dBox.style.display='none';draw2D();return}
  try{
    if(VW!==Math.floor(window.innerWidth)||VH!==Math.floor(window.innerHeight)||DPR!==Math.min(window.devicePixelRatio||1,2.5))resizeCanvas();
    if(!r3dBox){r3dBox=document.createElement('div');r3dBox.style.cssText='position:fixed;inset:0';cv.before(r3dBox)}
    r3dBox.style.display='block';
    const giant=G.activePowerEvent==='goals',key=[G.w,G.h,giant].join(),teams=G.uni||defUni();
    const stadium={enabled:stOn(),seats:splitOn()?stTeamCfg(teams.red).seats:STAD.seats,sign:stSignText(),night:!!G.night};
    if(key!==r3dKey){
      if(renderer3D){renderer3D.dispose();renderer3D.renderer.forceContextLoss();renderer3D=null}
      renderer3D=new window.Renderer3D(r3dBox,G.w,G.h,{goalWidth:GHT[G.size]*(giant?2:1),velocityScale:60,redTeam:'red',teams,stadium});
      r3dKey=key;
    }
    const still=G.paused||G.cd>0||!!G.vote;
    const vel=o=>{const net=NET.role==='client'&&o!==me;
      return{vx:still?0:(net?o.avx:o.vx)||0,vy:still?0:(net?o.avy:o.vy)||0}};
    const b=G.ball,mine=me&&me.team!=='spec'?me:null;
    const zoom=IS_TOUCH?MOBILE_ZOOM*1.25:1.15; /* px por unidad de cancha: subilo para acercar */
    renderer3D.update({
      ball:{x:b.x,y:b.y,radius:b.r,...vel(b)},
      players:G.players.filter(p=>p.team!=='spec').map(p=>({
        id:p.id,x:p.x,y:p.y,radius:p.r,team:p.team,number:p.num,name:p.name,
        isKicking:p.flash>0,...vel(p)})),
      controlledId:mine?.id,
      focusPoint:G.pen?{x:G.pen.gx+G.pen.din*G.w*.22,y:G.h/2}:undefined,
      cameraZoom:zoom,teams,stadium
    });
    r3dBox.style.filter=(G.paused||G.cd>0)?'grayscale(100%)':'none';
    ctx.filter='none';ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);
    ctx.setTransform(DPR,0,0,DPR,0,0);
    drawAids(mine,zoom);
    spHudUpdate();
  }catch(e){console.error('3D',e);r3dFail=true}
}
