import { orbit, platform, field, fragments } from './orbital.js';
import { hullRadius, missilePoint, charge, gateAt, clearance, project, visible, score, lerp } from './flight.js';

const colors = ['#ff527b','#ff984c','#ffe969','#4dffc0','#54cffb','#b481ff'];
const tau = Math.PI*2;
let ctx;
let solarLabels;

function line(color,width,...points) {
  ctx.beginPath();
  for (const [x,y] of points) ctx.lineTo(x,y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
function polygon(color,...points) {
  ctx.beginPath();
  for (const [x,y] of points) ctx.lineTo(x,y);
  ctx.fillStyle = color;
  ctx.fill();
}
function circle(x,y,r,color,width=0,start=0,end=tau) {
  ctx.beginPath();
  ctx.arc(x,y,r,start,end);
  if (width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.fill();
  }
}
function label(text,x,y,size,color='white',align='center') {
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.font = 'bold '+size+'px monospace';
  if (solarLabels && ctx.shadowBlur===0) {
    ctx.strokeStyle = '#09051aab';
    ctx.lineWidth = 3;
    ctx.strokeText(text,x,y);
  }
  ctx.fillText(text,x,y);
}
// Paint distant details once. Only the near stars need perspective every frame.
function makeSky() {
  const sky = document.createElement('canvas');
  sky.width = 900;
  sky.height = 1360;
  const brush = sky.getContext('2d');
  brush.scale(2,2);
  brush.fillStyle = '#050720';
  brush.fillRect(0,0,450,680);
  let seed = 42;
  function random() {
    seed = (seed*16807)%2147483647;
    return seed/2147483647;
  }
  function glow(x,y,r,color) {
    const cloud = brush.createRadialGradient(x,y,0,x,y,r);
    cloud.addColorStop(0,color);
    cloud.addColorStop(1,'transparent');
    brush.fillStyle = cloud;
    brush.fillRect(x-r,y-r,r*2,r*2);
  }
  brush.globalCompositeOperation = 'lighter';
  for (let i=0;i<850;i++) {
    const x = random()*500-25;
    const y = 465-x*.8+Math.sin(x/45)*24+(random()+random()-1)*160;
    const tint = x<140 ? '#2254cd14' : x<320 ? '#6938cb10' : '#ca397a16';
    glow(x,y,4+random()*52,tint);
  }
  brush.globalCompositeOperation = 'source-over';
  glow(225,270,175,'#040523ea');
  for (let i=0;i<1200;i++) {
    const x = random()*450;
    const y = random()*680;
    const r = .25+random()**6;
    brush.fillStyle = i%3 ? '#d5e6ff97' : '#ffaafc91';
    brush.fillRect(x,y,r,r);
    if (i%67===0) {
      glow(x,y,7,'#72cfff99');
      brush.fillStyle = 'white';
      brush.fillRect(x-.35,y-3,.7,6);
      brush.fillRect(x-2,y-.35,4,.7);
    }
  }
  // Draw the back half of the rings before the planet and the front half after.
  function planet(x,y,r,ringed) {
    brush.save();
    brush.translate(x,y);
    brush.rotate(-.32);
    glow(0,0,r*1.45,'#579affbd');
    function arc(start) {
      for (const band of [1.35,1.5,1.58,1.8]) {
        brush.beginPath();
        brush.ellipse(0,0,r*band,r*band*.21,0,start,start+Math.PI);
        brush.strokeStyle = '#a5c9ff8a';
        brush.lineWidth = band===1.5 ? 4 : 1;
        brush.stroke();
      }
    }
    if (ringed) arc(Math.PI);
    const shade = brush.createRadialGradient(-r*.33,r*.18,r*.48,0,0,r);
    shade.addColorStop(0,'#0b0b30');
    shade.addColorStop(.65,'#322574');
    shade.addColorStop(.94,ringed?'#5b90f9':'#ff829f');
    shade.addColorStop(1,'#d5faff');
    brush.fillStyle = shade;
    brush.beginPath();
    brush.arc(0,0,r,0,tau);
    brush.fill();
    if (ringed) arc(0);
    brush.restore();
  }
  planet(88,159,39,true);
  planet(376,355,15,false);
  return sky;
}

let sky;
// Cache the granular photosphere. Two rotating layers give the surface
// motion without generating noise on every frame.
let surface;
function photosphere() {
  const disc = document.createElement('canvas');
  disc.width = disc.height = 400;
  const brush = disc.getContext('2d');
  brush.translate(200,200);
  brush.beginPath();
  brush.arc(0,0,199,0,tau);
  brush.clip();
  brush.fillStyle = '#f55310';
  brush.fillRect(-200,-200,400,400);
  for(let i=1;i<=3600;i++) {
    const angle = i*2.39996;
    const r = Math.sqrt(i/3600)*199;
    const x = r*Math.cos(angle);
    const y = r*Math.sin(angle);
    const heat = Math.sin(x/21+Math.cos(y/12))+Math.cos(y/19+Math.sin(x/15));
    brush.fillStyle = heat>.35 ? '#ffda467d' : heat<-.5 ? '#a11c095a' : '#ff922480';
    brush.beginPath();
    brush.ellipse(x,y,3+i%10,1+i%4,angle+heat,0,tau);
    brush.fill();
  }
  return disc;
}

function solarSky(ship) {
  const time = ship.time;
  const r = 52+94*ship.z/ship.finish;
  const x = 200-ship.x*.8;
  const y = 196;
  const corona = ctx.createRadialGradient(x,y,r*.7,x,y,r+155);
  corona.addColorStop(0,'#ffbe38');
  corona.addColorStop(.27,'#d54311');
  corona.addColorStop(.65,'#521332');
  corona.addColorStop(1,'#0c061e');
  ctx.fillStyle = corona;
  ctx.fillRect(0,0,400,680);
  ctx.save();
  ctx.translate(x,y);
  for(let i=0;i<12;i++) {
    ctx.rotate(tau/12+.17*Math.sin(i*7));
    const height = 6+(12+10*Math.sin(i*5+time*1.3))*(i%3 ? .7 : 1.75);
    ctx.beginPath();
    ctx.moveTo(r-3,-14);
    ctx.bezierCurveTo(r+height,-20-height,r+height*1.6,8+height,r-2,11);
    ctx.strokeStyle = '#ff722ea8';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = '#ffdb6f';
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
  surface ??= photosphere();
  ctx.rotate(time*.05);
  ctx.drawImage(surface,-r,-r,r*2,r*2);
  ctx.rotate(-time*.11);
  ctx.globalAlpha = .45;
  ctx.drawImage(surface,-r,-r,r*2,r*2);
  ctx.restore();
  circle(x,y,r,'#ffdc65',2);
  for(let i=0;i<7;i++) {
    const cx = 200+185*Math.cos(i*2+time*.22);
    const cy = 100+i*56+30*Math.sin(time*.38+i);
    const glow = ctx.createRadialGradient(cx,cy,0,cx,cy,82);
    glow.addColorStop(0,'#ff602b61');
    glow.addColorStop(1,'#ff672000');
    circle(cx,cy,82,glow);
  }
  for(let i=0;i<30;i++) {
    const t = ((ship.z+i*53)%168)/168;
    const a = i*2.4+time*.024;
    const dx = 200+Math.cos(a)*(55+300*t)-ship.x;
    const dy = 220+Math.sin(a)*(55+300*t);
    const size = 1+5*t;
    polygon('#572136',[dx-size,dy],[dx,dy-size],[dx+size*1.5,dy],[dx+size,dy+size]);
    line('#ef8245',1,[dx-size,dy],[dx,dy-size],[dx+size*1.5,dy]);
  }
  ctx.fillStyle = '#14052841';
  ctx.fillRect(0,0,400,680);
}

function glare(ship) {
  if (!ship.flare) return;
  ctx.save();
  ctx.globalAlpha = Math.sin(ship.flare*Math.PI/1.5)*.68;
  const flash = ctx.createRadialGradient(200,210,25,200,210,290);
  flash.addColorStop(0,'#fff2ae');
  flash.addColorStop(.6,'#ff9c3c');
  flash.addColorStop(1,'#ffa22e00');
  ctx.fillStyle = flash;
  ctx.fillRect(0,0,400,500);
  ctx.restore();
}

function space(ship) {
  if (ship.course.platform) orbit(ctx,ship);
  else if (ship.course.solar) solarSky(ship);
  else {
    sky ??= makeSky();
    ctx.drawImage(sky,-25-ship.x*.6,0,450,680);
  }
  // Cycle stars from the vanishing point to the edges as distance advances.
  for (let i=1;i<=155;i++) {
    const depth = 1+(i*31.35+1280-ship.z)%64;
    const angle = i*2.4;
    const radius = 6+i%19;
    const dx = (radius*Math.cos(angle)-ship.x*.6)*320/depth;
    const dy = radius*Math.sin(angle)*320/depth;
    if (Math.abs(dx)>205 || dy < -235 || dy>460) continue;
    const tail = 1-.95*ship.speed/depth;
    line(i%4 ? '#c8dbffb0' : '#93faffcc',Math.min(2,24/depth),
      [200+dx*tail,230+dy*tail],[200+dx,230+dy]);
  }
}

function upcomingRings(ship) {
  for (let offset=2;offset>=1;offset--) {
    const gate = gateAt(ship.gates[ship.next+offset],ship.time);
    if (!gate) continue;
    const {x,y,scale} = project(ship,gate);
    ctx.globalAlpha = offset===1 ? .68 : .4;
    const rim = {standard:'#e2e9ff',shield:'#53ffff',power:'#ffcb54',plasma:'#cb77ff'}[gate.type];
    circle(x,y,gate.radius*scale,rim,2);
    ctx.globalAlpha = 1;
  }
}

function gridScene(ship) {
  const sky = ctx.createLinearGradient(0,0,0,540);
  sky.addColorStop(0,'#060924');
  sky.addColorStop(.28,'#30196b');
  sky.addColorStop(.43,'#dd588c');
  sky.addColorStop(.52,'#30165c');
  sky.addColorStop(1,'#080820');
  ctx.fillStyle = sky;
  ctx.fillRect(0,0,400,680);
  for(let i=1;i<145;i++) {
    const x = (i*137.4-ship.x*.4+400)%400;
    const y = (i*i*1.73)%224;
    circle(x,y,i%11 ? .65 : 1.35,'#eadeffbc');
    if (!(i%19)) line('#ffffff99',1,[x,y-4],[x,y+4]);
  }
  const sun = ctx.createLinearGradient(0,80,0,185);
  sun.addColorStop(0,'#fff4b3');
  sun.addColorStop(1,'#ff478b');
  ctx.shadowColor = '#ff639b';
  ctx.shadowBlur = 26;
  circle(90,140,53,sun);
  ctx.shadowBlur = 0;
  ctx.save();
  ctx.clip();
  for(let y=135;y<200;y+=8) line('#612578',(y-122)/11,[30,y],[150,y]);
  ctx.restore();
  for(let i=-2;i<12;i++) {
    const x = i*45-ship.x;
    const h = 218-38*Math.cos(i*2.7)**2;
    polygon('#23123e',[x-60,240],[x,h],[x+56,240]);
    polygon('#763076',[x-60,240],[x,h],[x-15,h+22]);
  }
  line('#ff98ed',2,[0,240],[400,240]);
  // Rows approach at the same rate as the gate. The glowing rails mark the lane.
  for(let x=-42;x<=42;x+=3) {
    const edge = project(ship,{x,y:-4,z:ship.z-7});
    line('#776bff6e',1,[200,230],[edge.x,edge.y]);
  }
  for(let z=Math.floor(ship.z/6)*6;z<ship.z+360;z+=6) {
    if(z<ship.z-6) continue;
    const row = project(ship,{x:0,y:-4,z});
    line('#8577ff80',Math.min(2,row.scale*.1),[0,row.y],[400,row.y]);
  }
  for(const x of [-13,8]) {
    const edge = project(ship,{x,y:-4,z:ship.z-7});
    line('#62d8ff',2,[200,230],[edge.x,edge.y]);
  }
}

function pickup(ship,gate,x,y,radius) {
  const shield = gate.type==='shield';
  const tint = shield ? '#63ffff' : '#ffe665';
  ctx.save();
  ctx.translate(x,y);
  // Spin like a coin, retaining enough width to recognize the emblem edge-on.
  ctx.scale(.32+.68*Math.abs(Math.cos(ship.time*3.5)),1);
  if (gate.type==='plasma') {
    polygon('#fff',[0,-13],[10,0],[0,13],[-10,0]);
    circle(0,0,5,'#9814ff');
  } else if (shield) {
    polygon(tint,[-10,-9],[10,-9],[8,4],[0,12],[-8,4]);
    line('#153769',3,[-5,0],[5,0]);
    line('#153769',3,[0,-5],[0,5]);
  } else {
    polygon(tint,[2,-12],[-9,2],[0,2],[-3,13],[10,-3],[3,-3]);
  }
  ctx.restore();
  for (let i=0;i<6;i++) {
    const angle = ship.time*1.6+i*tau/6;
    const reach = radius+9+4*Math.cos(angle*3);
    const sx = x+reach*Math.cos(angle);
    const sy = y+reach*Math.sin(angle);
    const length = 3+3*Math.sin(ship.time*9+i*5);
    polygon('white',[sx,sy-length*1.6],[sx+1.5,sy-1],[sx+length,sy],
      [sx+1,sy+1],[sx,sy+length*1.6],[sx-1,sy+1],[sx-length,sy],[sx-1.5,sy-1]);
  }
}

// One short animation per crossing. Each shard starts on its own rim tick.
function scatterRing(burst) {
  if (!burst) return;
  const t = burst.age/.65;
  ctx.save();
  ctx.translate(burst.x,burst.y);
  for (let i=0;i<24;i++) {
    const angle = (i+.36)*tau/24;
    const variation = (i*17%23)/23;
    const burn = Math.min(1,t*(2+variation*3));
    ctx.save();
    ctx.rotate(angle);
    if (burn<1) {
      const span = (1-burn)*tau/48;
      const flicker = Math.sin(t*93+i*12);
      const r = burst.radius+flicker*3*burn;
      circle(0,0,r,'#ffffff',3+flicker,-span,span);
      line('#c4ffff',1.5,[r,-span*r],[r+6*burn,0],[r,span*r]);
      circle(r+9*burn,span*r,2*(1-burn),'white');
    }
    ctx.globalAlpha = 1-t*t;
    ctx.translate(burst.radius+5+(120+variation*105)*t,(variation-.5)*60*t);
    ctx.rotate(t*(i%2 ? 8 : -8));
    ctx.scale(1-t*.65,1-t*.45);
    ctx.fillStyle = colors[i%6];
    ctx.fillRect(-3,-9,6,18);
    ctx.restore();
  }
  ctx.restore();
}

function splash(burst) {
  const t = 1-burst.life/.6;
  const paint = burst.launcher ? '#ce8aff' : '#ff4168';
  ctx.save();
  ctx.translate(burst.x,burst.y);
  ctx.globalAlpha = 1-t;
  circle(0,0,6+t*49,'#ffebb1',4*(1-t));
  for (let i=0;i<18;i++) {
    const a = i*tau/18;
    const distance = (1-(1-t)**3)*(34+(i*31)%45);
    ctx.save();
    ctx.translate(Math.cos(a)*distance,Math.sin(a)*distance*.8+26*t*t);
    if (i%3===0) {
      ctx.rotate(a+t*(i%2 ? 10 : -10));
      polygon(i%2 ? paint : '#ffe792',[-8,-4],[7,-2],[-3,7]);
      line('#fff',1.5,[-8,-4],[7,-2]);
    } else {
      ctx.rotate(a);
      line(paint,2,[-10*(1-t),0],[0,0]);
      circle(0,0,2.5*(1-t),'#fff7d4');
    }
    ctx.restore();
  }
  ctx.restore();
}

function ring(ship) {
  const gate = gateAt(ship.gates[ship.next],ship.time);
  if (!gate) return;
  const {x,y,scale} = project(ship,gate);
  const radius = gate.radius*scale;
  ctx.shadowColor = '#59ffff';
  ctx.shadowBlur = 13;
  if (gate.type==='plasma') {
    circle(x,y,radius,'#bd49ff',7);
    circle(x,y,radius,'#f3caff',2);
  } else if (gate.type==='shield') {
    for(let i=0;i<12;i++) circle(x,y,radius,'#55ffff',6,i*tau/12,(i+.82)*tau/12);
  } else if (gate.type==='power') {
    circle(x,y,radius,'#ffb634',4);
    circle(x,y,radius+7,'#ffe997',2);
  } else circle(x,y,radius,'#fff',4);
  ctx.shadowBlur = 0;
  if (gate.field) field(ctx,x,y,radius,gate.field);
  if (gate.type!=="standard") pickup(ship,gate,x,y,radius);
  if(gate.type==="standard") for(let i=0;i<24;i++) circle(x,y,radius+5,colors[i%6],4,i*tau/24,(i+.72)*tau/24);
  // The triangle stays on the ship's line. It turns green inside the opening.
  const safe = !gate.field && Math.abs(ship.x-gate.x)<=clearance(gate);
  const bottom = y+radius+12;
  line('#ffffff99',2,[x-radius,bottom],[x+radius,bottom]);
  if (ship.course.solar) {
    const tolerance = clearance(gate)*scale;
    line('#72ffcd',4,[x-tolerance,bottom],[x+tolerance,bottom]);
    if (gate.drift) label(Math.cos(gate.phase+ship.time*1.12)>0?'→':'←',x,y-radius-11,23);
  }
  polygon(safe?'#55ffb4':'white',[200,bottom],[192,bottom+11],[208,bottom+11]);
  if(x+radius<0 || x-radius>400) label(x<0?'◀':'▶',x<0?16:384,y,24);
}

function enemy(ship,drone) {
  const {x,y,scale} = project(ship,drone);
  const progress = charge(ship,drone);
  if (drone.sniper && progress>0) {
    const lane = drone.lane ?? ship.x;
    line('#ff263e',1.5,[x,y],[200+(lane-ship.x)*20,400]);
  }
  if (progress>0) {
    circle(x,y,29,'#ffbb62',3,-Math.PI/2,tau*progress-Math.PI/2);
    label('!',x,y<182 ? y+47 : y-34,24,'#fff264');
  }
  ctx.save();
  ctx.translate(x,y);
  const size = hullRadius(scale)/15;
  ctx.scale(size,size);
  if (drone.sniper) {
    polygon('#ffa5a8',[-14,-8],[0,-3],[14,-8],[0,12]);
    polygon('#fd193e',[-4,-10],[4,-10],[2,13],[-2,13]);
    circle(0,-1,3,'white');
    ctx.restore();
    return;
  }
  if (drone.armored) {
    polygon(drone.hitUntil>ship.time?'white':'#bfe5ff',[-22,-10],[0,-18],[22,-10],[17,9],[0,18],[-17,9]);
    for (let i=0;i<3;i++) line(i<drone.hp?'#78ffff':'#452659',4,[i*9-12,20],[i*9-5,20]);
  }
  if (drone.launcher) {
    // Twin vertical launch pods and a gold nose distinguish the missile carrier.
    ctx.shadowColor = '#bd4bff';
    ctx.shadowBlur = 8;
    polygon('#bc87ff',[-20,-12],[0,-5],[20,-12],[0,17]);
    polygon('#462377',[-15,-6],[0,0],[15,-6],[0,12]);
    for (const side of [-1,1]) {
      const pod = side*16;
      line('#f7dfff',7,[pod,-14],[pod,9]);
      line('#6b35c7',4,[pod,-11],[pod,5]);
      circle(pod,8,3,'#ff8b32');
    }
    polygon('#ffcf54',[0,-11],[6,3],[0,13],[-6,3]);
    ctx.restore();
    return;
  }
  ctx.shadowColor = '#ff2454';
  ctx.shadowBlur = 9;
  polygon('#ff4168',[-19,-10],[0,-5],[19,-10],[12,5],[0,12],[-12,5]);
  ctx.shadowBlur = 0;
  polygon('#280e3a',[-15,-6],[0,-2],[15,-6],[0,9]);
  circle(0,1,4,'#fff199');
  for (const side of [-1,1]) line('#ffac96',2,[side*15,-15],[side*23,-15],[side*23,9],[side*15,9]);
  ctx.restore();
}

function starship(ship) {
  ctx.save();
  ctx.translate(200,400);
  ctx.rotate(ship.bank*.43);
  if (ship.protection) circle(0,0,64,'#ff6695',4);
  for(const side of [-1,1]) {
    ctx.save();
    ctx.scale(side,1);
    const length = 80+ship.speed*90;
    for(let i=0;i<6;i++) {
      const x = 14+i*3;
      const trail = ctx.createLinearGradient(0,18,0,length);
      trail.addColorStop(0,colors[i]);
      trail.addColorStop(1,colors[i]+'00');
      polygon(trail,[x,17],[x+3.2,17],[x*2+6,length],[x*2,length]);
    }
    polygon('#22174c',[0,-43],[43,3],[56,-9],[62,26],[28,19],[0,29]);
    polygon('#effbff',[0,-43],[35,-1],[57,15],[18,8],[0,20]);
    polygon('#9497f3',[0,-34],[20,9],[0,24]);
    polygon('#fa498e',[53,-11],[60,21],[47,13]);
    polygon('#5645ba',[9,20],[14,-10],[31,8],[34,22]);
    ctx.shadowColor = '#5ffaff';
    ctx.shadowBlur = 10;
    line('#ecffff',5,[14,18],[32,18]);
    ctx.restore();
  }
  polygon('#162249',[0,-28],[10,-3],[0,9],[-10,-3]);
  polygon('#4cfbff',[0,-24],[6,-4],[-6,-4]);
  ctx.restore();
}

function sight(ship,input) {
  if(ship.shot>.065) for (const beam of ship.tracers) {
    if (beam.plasma) line('#c149ff',9,[200,376],[beam.x,beam.y]);
    line(beam.offset ? '#ffbf46':'#fff59a',2,[200+beam.offset,376],[beam.x,beam.y]);
  }
  if(ship.plasma>0) label('PLASMA '+Math.ceil(ship.plasma)+'s',Math.min(342,Math.max(58,input.x)),input.y+35,16,'#edbfff');
  if(ship.twin>0) label('TWIN '+Math.ceil(ship.twin)+'s',Math.min(357,Math.max(43,input.x)),input.y+35,15,'#ffe489');
  const {x,y} = input;
  ctx.shadowColor = '#1a0321';
  ctx.shadowBlur = 4;
  circle(x,y,11,'#ffea6c',2);
  circle(x,y,2,'white');
  for(const s of [-1,1]) {
    line('#ffea6c',2,[x+6*s,y],[x+16*s,y]);
    line('#ffea6c',2,[x,y+6*s],[x,y+16*s]);
  }
  ctx.shadowBlur = 0;
}

function guidedMissile(ship,missile) {
  const {x,y,radius} = missilePoint(ship,missile);
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(radius/24,radius/24);
  ctx.shadowColor = '#ff501e';
  ctx.shadowBlur = 12;
  circle(0,0,23,'#4d102bec');
  circle(0,0,23,'#ffb535',2);
  polygon('#ff7e26',[-6,-9],[0,-32-4*Math.sin(ship.time*36)],[6,-9]);
  polygon('#ff5830',[-13,-12],[0,-6],[13,-12],[8,6],[0,18],[-8,6]);
  ctx.shadowBlur = 0;
  polygon('white',[-5,-10],[5,-10],[5,6],[0,14],[-5,6]);
  line('#ff4823',4,[-5,1],[5,1]);
  ctx.restore();
}

function combat(ship) {
  for (const burst of ship.bursts) {
    if (burst.intercept) circle(burst.x,burst.y,45-burst.life*82,'#ffe692',burst.life*10);
    else splash(burst);
    label(burst.intercept ? 'INTERCEPT' : '+150',burst.x,burst.y-26,15);
  }
  for (const target of ship.targets) {
    if (!visible(ship,target)) continue;
    const distant = target.z-ship.z>52 && !target.launcher;
    if (distant && ship.flare) ctx.globalAlpha = .16;
    enemy(ship,target);
    ctx.globalAlpha = 1;
  }
  for (const bolt of ship.bolts) {
    const t = bolt.age/bolt.duration;
    const impact = project(ship,{x:bolt.lane,y:0,z:ship.z});
    const x = lerp(bolt.from.x,impact.x,t);
    const y = lerp(bolt.from.y,impact.y,t);
    ctx.shadowColor = '#ff233b';
    ctx.shadowBlur = 16;
    if (bolt.sniper) line('#ff284a',4,[bolt.from.x,bolt.from.y],[x,y]);
    polygon('#ff2048',[x,y-20],[x+10,y],[x,y+15],[x-10,y]);
    circle(x,y,5,'white');
    ctx.shadowBlur = 0;
    line('#ff5c7b',4,[impact.x-34,440],[impact.x+34,440]);
  }
  for (const missile of ship.missiles) guidedMissile(ship,missile);
}

function signals(ship) {
  if (!ship.bolts.length) label(ship.time.toFixed(1)+' s',200,65,15);
  for (let i=0;i<ship.rules.shields;i++) {
    const x = 16+i*25;
    polygon(i<ship.shields?'#50ffe0':'#553756',[x,55],[x+21,55],[x+18,65],[x-3,65]);
  }
  const locking = ship.targets.some(t => t.launcher && charge(ship,t)>0);
  const charging = ship.targets.some(t => charge(ship,t)>0);
  const incoming = ship.missiles[0];
  const sniper = ship.course.platform && ship.targets.some(t=>t.sniper && charge(ship,t)>0);
  const warning = sniper ? 'SNIPER · MOVE' : incoming ? 'SHOOT MISSILE  '+(ship.missileTime-incoming.age).toFixed(1)+'s'
    : locking ? 'GUIDED MISSILE LOCK' : charging && !ship.bolts.length ? 'ENEMY LOCKING' :
    ship.protection ? 'SHIELD HIT' : ship.next===ship.gates.length ? 'FINISH AHEAD' : '';
  if (!ship.shields) label('NO SHIELD',55,87,15,'#ff8e9a');
  if (ship.queued || ship.missiles.length>1) label('PAIR',352,82,15,'#ffd994');
  if (warning) label(warning,200,102,19,'#ffb58f');
  if (ship.bolts.length) label('DODGE!',200,75,17,'#ffad94');
  if (ship.warning || ship.beam) {
    label(ship.beam ? 'BEAM · STAY CLEAR' : 'CLEAR CENTER  '+ship.warning.toFixed(1)+'s',200,132,17,'#ffb8bc');
  } else if (ship.flareWarning || ship.flare) {
    label(ship.flare ? 'SOLAR FLARE' : 'FLARE IN '+ship.flareWarning.toFixed(1)+'s',200,132,17,'#fff7a3');
  } else if (ship.pulse) {
    ctx.globalAlpha = Math.min(1,ship.pulse*3);
    label(ship.notice,200,132,17,ship.notice==='MISSED'?'#ccc4de':'#76ffdf');
    ctx.globalAlpha = 1;
  }
  if (ship.countdown) label(Math.ceil(ship.countdown),200,175,62);
}

export function draw(canvas,ship,input,active,grid) {
  solarLabels = ship.course.solar || ship.course.platform;
  const width = Math.round(canvas.clientWidth*Math.min(2,devicePixelRatio));
  if(canvas.width!==width) {
    canvas.width = width;
    canvas.height = Math.round(width*1.7);
  }
  ctx = canvas.getContext('2d');
  ctx.setTransform(width/400,0,0,width/400,0,0);
  if (grid) gridScene(ship);
  else space(ship);
  if (ship.course.solar) {
    glare(ship);
    const shade = ctx.createLinearGradient(0,0,0,180);
    shade.addColorStop(0,'#090321f5');
    shade.addColorStop(.68,'#0903219c');
    shade.addColorStop(1,'#09032100');
    ctx.fillStyle = shade;
    ctx.fillRect(0,0,400,180);
  }
  if (ship.course.platform) {
    platform(ctx,ship,grid);
    fragments(ctx,ship.shards);
  }
  scatterRing(ship.ringBurst);
  upcomingRings(ship);
  ring(ship);
  combat(ship);
  starship(ship);
  if(active) sight(ship,input);
  ctx.fillStyle = '#08092399';
  ctx.fillRect(0,474,400,206);
  line('#8273df66',1,[0,474],[400,474]);
  line('#8273df66',1,[200,500],[200,650]);
  label('SCORE',16,19,13,'#c9bcff','left');
  label(String(ship.carry+score(ship).total).padStart(4,'0'),16,43,22,'white','left');
  label(ship.course.name.toUpperCase(),200,25,16);
  line('#56457c',5,[122,40],[278,40]);
  line('#62ffdc',5,[122,40],[122+156*ship.z/ship.finish,40]);
  label('SPEED',384,19,13,'#c9bcff','right');
  label(ship.speed.toFixed(2)+'×',384,43,22,'#72faff','right');
  if(active) signals(ship);
}
