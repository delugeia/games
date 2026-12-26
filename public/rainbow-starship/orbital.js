import { beamHalfWidth } from './platform.js';

const tau = 2*Math.PI;
function stroke(ctx,color,width,...points) {
  ctx.beginPath();
  for(const [x,y] of points) ctx.lineTo(x,y);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function disc(ctx,x,y,r,fill) {
  ctx.beginPath();
  ctx.arc(x,y,r,0,tau);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function orbit(ctx,ship) {
  const t = ship.time;
  const sky = ctx.createLinearGradient(0,0,0,500);
  sky.addColorStop(0,'#04091d');
  sky.addColorStop(.43,'#25104e');
  sky.addColorStop(1,'#080919');
  ctx.fillStyle = sky;
  ctx.fillRect(0,0,400,680);
  for(let i=1;i<120;i++) {
    const x = (i*137.5+400-ship.x*.5)%400;
    disc(ctx,x,i*i*3.4%310,.6+i%11*.05,'#9bb4d5');
  }
  ctx.save();
  ctx.translate(209-ship.x*1.5,559-ship.z/80);
  const crust = ctx.createRadialGradient(0,0,110,0,0,302);
  crust.addColorStop(0,'#080a1c');
  crust.addColorStop(.82,'#14224a');
  crust.addColorStop(.97,'#3751a3');
  crust.addColorStop(1,'#9dffff');
  ctx.shadowColor = '#4ccfff';
  ctx.shadowBlur = 24;
  disc(ctx,0,0,302,crust);
  ctx.shadowBlur = 0;
  ctx.clip();
  ctx.rotate(t*.006);
  for(let i=0;i<16;i++) {
    ctx.rotate(tau/16);
    const fault = [[0,-304],[15,-273],[-8,-249],[16,-220],[-8,-175],[23,-120]];
    stroke(ctx,'#070625',12,...fault);
    stroke(ctx,'#bc3a59',4,...fault);
    stroke(ctx,'#ffb65a',1.4,...fault);
    stroke(ctx,'#e05c4d',1.5,[-8,-249],[-35,-223],[-58,-231],[-86,-201]);
  }
  ctx.restore();
  for(let i=1;i<23;i++) {
    const d = ((ship.z+43*i)%159)/159;
    const x = 200+Math.cos(i*2.4)*(45+d*285);
    const y = 223+Math.sin(i*2.4)*(40+d*184)+d*80;
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(i+t*.28);
    ctx.fillStyle = '#292146';
    ctx.fillRect(-4,-2,6+d*8,5+d*4);
    stroke(ctx,'#6865af',1,[-4,-2],[1+d*8,-2]);
    ctx.restore();
  }
}

export function platform(ctx,ship,grid) {
  const port = 200-ship.x*1.6;
  if (!grid) {
    ctx.save();
    ctx.translate(port,182);
    ctx.scale(.74+ship.z/3300,.74+ship.z/3300);
    for (const side of [-1,1]) {
      ctx.save();
      ctx.scale(side,1);
      const arm = [[0,0],[78,0],[120,-30],[185,-30],[225,2],[310,2]];
      stroke(ctx,'#020518',42,...arm);
      stroke(ctx,'#525689',34,...arm);
      stroke(ctx,'#111b42',27,...arm);
      for (const y of [-6,6]) {
        ctx.save();
        ctx.translate(0,y);
        stroke(ctx,'#22748e',4,...arm);
        stroke(ctx,'#6affee',1.4,...arm);
        ctx.restore();
      }
      for (let i=0;i<6;i++) {
        const x = 130+i*9;
        stroke(ctx,'#8192b5',3,[x,-49],[x,-13]);
      }
      ctx.translate(75,0);
      ctx.rotate(ship.time*side);
      disc(ctx,0,0,25,'#070e27');
      for(let i=0;i<10;i++) {
        ctx.rotate(tau/10);
        stroke(ctx,'#788bb1',6,[0,12],[0,23]);
      }
      disc(ctx,0,0,9,'#45dbcd');
      ctx.restore();
    }
    ctx.rotate(-ship.time*.4);
    disc(ctx,0,0,46,'#040b25');
    for(let i=0;i<12;i++) {
      ctx.rotate(tau/12);
      stroke(ctx,'#7780ad',11,[0,28],[0,42]);
      stroke(ctx,'#74ffff',3,[0,31],[0,38]);
    }
    disc(ctx,0,0,24,'#334975');
    disc(ctx,0,0,19,'#06091d');
    ctx.restore();
  }
  if (!ship.warning && !ship.beam) return;
  const center = 200-ship.x*20;
  const half = beamHalfWidth*20;
  ctx.save();
  ctx.shadowBlur = ship.beam ? 22 : 6;
  ctx.shadowColor = '#ff164a';
  disc(ctx,port,182,ship.beam?17:15-ship.warning*3,'#ff4e55');
  ctx.beginPath();
  ctx.moveTo(port-5,182);
  ctx.lineTo(center-half,400);
  ctx.lineTo(center+half,400);
  ctx.lineTo(port+5,182);
  ctx.closePath();
  ctx.fillStyle = ship.beam ? '#ff264ed9' : '#ff244a59';
  ctx.fill();
  ctx.strokeStyle = '#ff4b5b';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (ship.beam) stroke(ctx,'#fff5ba',15,[port,182],[center,400]);
  stroke(ctx,'#ff4562',5,[center-half,440],[center+half,440]);
  ctx.restore();
}

export function field(ctx,x,y,r,hp) {
  ctx.save();
  ctx.translate(x,y);
  ctx.beginPath();
  for (let i=0;i<6;i++) ctx.lineTo(r*Math.cos(i*tau/6),r*Math.sin(i*tau/6));
  ctx.closePath();
  ctx.fillStyle = '#ff287591';
  ctx.fill();
  ctx.strokeStyle = '#ff9fc1';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.clip();
  for (let i=-3;i<=3;i++) {
    stroke(ctx,'#ffc0e066',1,[i*r*.4-r*.5,-r],[i*r*.4+r*.5,r]);
  }
  for (let i=0;i<hp;i++) disc(ctx,6*(i-(hp-1)/2),0,2.3,'white');
  ctx.restore();
}

export function fragments(ctx,shards) {
  if (!shards) return;
  const t = 1-shards.life/.55;
  ctx.save();
  ctx.translate(shards.x,shards.y);
  ctx.globalAlpha = 1-t;
  ctx.shadowColor = '#ff238c';
  ctx.shadowBlur = 7;
  for (let i=0;i<12;i++) {
    ctx.rotate(tau/12);
    const x = shards.radius*.5+t*(35+(i%3)*17);
    stroke(ctx,i%2 ? '#ff8fd3' : '#fff',3,[x,0],[x+6,5],[x+4,-4],[x,0]);
  }
  ctx.restore();
}
