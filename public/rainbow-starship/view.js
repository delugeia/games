import { gate, drone, finish, project } from './flight.js';

const colors = ['#ff527b','#ff984c','#ffe969','#4dffc0','#54cffb','#b481ff'];
const tau = Math.PI*2;
let ctx;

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
  ctx.fillText(text,x,y);
}
function scenery(ship) {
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
  for(let z=0;z<360;z+=6) {
    if(z<ship.z-6) continue;
    const row = project(ship,{x:0,y:-4,z});
    line('#8577ff80',Math.min(2,row.scale*.1),[0,row.y],[400,row.y]);
  }
  for(const x of [-13,8]) {
    const edge = project(ship,{x,y:-4,z:ship.z-7});
    line('#62d8ff',2,[200,230],[edge.x,edge.y]);
  }
}

function ring(ship) {
  if(ship.z>=gate.z) return;
  const {x,y,scale} = project(ship,gate);
  const radius = gate.radius*scale;
  ctx.shadowColor = '#59ffff';
  ctx.shadowBlur = 13;
  circle(x,y,radius,'#fff',4);
  ctx.shadowBlur = 0;
  for(let i=0;i<24;i++) circle(x,y,radius+5,colors[i%6],4,i*tau/24,(i+.72)*tau/24);
  // The triangle stays on the ship's line. It turns green inside the opening.
  const safe = Math.abs(ship.x-gate.x)<=gate.radius-1.7;
  const bottom = y+radius+12;
  line('#ffffff99',2,[x-radius,bottom],[x+radius,bottom]);
  polygon(safe?'#55ffb4':'white',[200,bottom],[192,bottom+11],[208,bottom+11]);
  if(x+radius<0 || x-radius>400) label(x<0?'◀':'▶',x<0?16:384,y,24);
}

function enemy(ship) {
  const {x,y,scale} = project(ship,drone);
  if(ship.destroyed) {
    if(ship.flash) circle(x,y,42-ship.flash*80,'#ffe692',ship.flash*10);
    return;
  }
  ctx.save();
  ctx.translate(x,y);
  const size = Math.max(1,scale*2.6/15);
  ctx.scale(size,size);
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
  if(ship.shot>.065) line('#fff59a',2,[200,376],[ship.tracer.x,ship.tracer.y]);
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

export function draw(canvas,ship,input,active) {
  const width = Math.round(canvas.clientWidth*Math.min(2,devicePixelRatio));
  if(canvas.width!==width) {
    canvas.width = width;
    canvas.height = Math.round(width*1.7);
  }
  ctx = canvas.getContext('2d');
  ctx.setTransform(width/400,0,0,width/400,0,0);
  scenery(ship);
  enemy(ship);
  ring(ship);
  starship(ship);
  if(active) sight(ship,input);
  ctx.fillStyle = '#08092399';
  ctx.fillRect(0,474,400,206);
  line('#8273df66',1,[0,474],[400,474]);
  line('#8273df66',1,[200,500],[200,650]);
  label('SCORE',16,19,13,'#c9bcff','left');
  label(String((ship.passed?100:0)+(ship.destroyed?150:0)).padStart(4,'0'),16,43,22,'white','left');
  label('FIRST LIGHT',200,25,16);
  line('#56457c',5,[122,40],[278,40]);
  line('#62ffdc',5,[122,40],[122+156*ship.z/finish,40]);
  label('SPEED',384,19,13,'#c9bcff','right');
  label(ship.speed.toFixed(2)+'×',384,43,22,'#72faff','right');
  if(active && ship.passed!==null) label(ship.passed?'RING +100':'MISSED',200,90,18);
  if(ship.flash) label('DRONE +150',200,116,18,'#ffec86');
}
