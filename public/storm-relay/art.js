import {distance, width, clamp} from './flight.js'

const cyan='#4affdf', gold='#ffd458', red='#ff536a', white='#fff4dd', ink='#101332'
let ctx
function box(x,y,w,h,color) {
  ctx.fillStyle=color
  ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))
}
function disk(x,y,r,color) {
  for (let i=-r;i<=r;i++) {
    const half=Math.round(Math.sqrt(r*r-i*i))
    box(x-half,y+i,half*2+1,1,color)
  }
}
function label(text,x,y,color=white,size=10) {
  ctx.font='bold '+size+'px monospace'
  ctx.textAlign='center'
  ctx.fillStyle=ink
  ctx.fillText(text,x+1,y+1)
  ctx.fillStyle=color
  ctx.fillText(text,x,y)
}
function gradient(y,h,colors) {
  const fill=ctx.createLinearGradient(0,y,0,y+h)
  colors.forEach((c,i)=>fill.addColorStop(i/(colors.length-1),c))
  box(0,y,ctx.canvas.width,h,fill)
}
function layer(w,h) {
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  ctx=canvas.getContext('2d')
  return canvas
}
// Paint the expensive scenery once. Each cloud bank repeats at both edges.
function landscape() {
  const sky=layer(800,320)
  let seed=243
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  gradient(0,295,['#060d2c','#152263','#433c93','#a161b0','#ff956c'])
  for(let i=0;i<440;i++) {
    const x=random()*800,y=random()*212
    box(x,y,1,1,i%3?'#aaa6d3':'#ffffff')
    if(i%21===0) {
      box(x-1,y,3,1,'#c2cbff')
      box(x,y-1,1,3,'#fff')
    }
  }
  const glow=ctx.createRadialGradient(570,213,26,570,213,125)
  glow.addColorStop(0,'#ffad80aa')
  glow.addColorStop(1,'#ef689000')
  box(440,85,260,210,glow)
  disk(570,213,34,'#ffe6aa')
  for(let i=0;i<19;i++) box(513+random()*63,214+random()*33,24+random()*58,1,'#ffb585')
  gradient(294,26,['#ef749b','#593c8d','#142253','#070f30'])
  for(let i=0;i<1700;i++) {
    const x=random()*800
    box(x,294+random()*26,random()*12+1,1,Math.abs(x-570)<random()*80?'#ffbb83aa':'#9181ff66')
  }
  const banks=['#8754ae','#473890','#242666','#121a48'].map((shade,k)=>{
    const bank=layer(800,294)
    const rim=['#ed92aa','#aa66bb','#6553b0','#394394'][k]
    for(let i=0;i<170;i++) {
      const x=random()*800
      const height=24+Math.pow(Math.cos((x+30*k)*Math.PI/400),4)*(84-14*k)+random()*30
      const y=292-height+9*k,r=Math.floor(5+random()*21)
      for(const offset of [-800,0,800]) {
        const center=x+offset
        if(center<-r || center>800+r) continue
        disk(center,y,r,rim)
        disk(center,y+2,r,shade)
        box(center-r,y+3,r*2+1,120,shade)
      }
    }
    for(let i=0;i<120;i++) box(random()*800,276+random()*18,random()*27,1,rim)
    return bank
  })
  return {sky,banks}
}
const {sky,banks}=landscape()
const colors={k:ink,w:'#f5f7ff',s:'#a1bdd6',b:'#57719c',t:'#03949e',c:cyan,o:'#ff783f',y:gold,r:red,d:'#971955',p:'#ffc3ab',v:'#734fae'}
function sprite(rows) {
  const canvas=layer(Math.max(...rows.map(r=>r.length)),rows.length)
  rows.forEach((row,y)=>[...row].forEach((ch,x)=>{
    if(colors[ch]) box(x,y,1,1,colors[ch])
  }))
  return canvas
}
const craft=sprite([
'        kkkkk         kkkkk',
'        cwwwt         cwwwt',
'        tbbbk         tbbbk',
' kkkkk   ksk           ksk',
' kccctk  kbk  kkkkkkkkkkbkk',
'  ktttkkkkkkkwwwwwwwwwwwwwkk',
'  ktwtkwwwssssssswkcccckwwwwk',
'  kwwwtcccttttttswktbbtkssswwk',
'kkktwtttttttttttswkkkkkkssswwwkk',
'ccksstbbbbsssssswwwwwwwwwwwwwwwk',
'  kkkkkkkbbbbbbbbsswwwwwwsssssok',
'        ksssssbbbboooooobbbkkkk',
'        ktttttk kkkkkkkkkkk',
'         kkkkk   kbk   kbk',
'               kkkkkkkkkkkk'
])
const claw=sprite([
'      pppppp','    prrrrrrrrk','  krrrddddddrrrk',' krrdkkkyykkkdrrk',
' krdk  koook  kdrk','krdk   kdddk   kdr','krk     kkk     kr',
' krk            rk','  rd           dr','   r          r'
])
const jet=sprite(['     rr     rr','    drd    drd','   drrdkkkrrd','  prrryyrrrrdk','prrrrrrrrrrrrrrrrk','  dddkkookkkddd','   rr       rr'])
const layerShip=sprite(['   y     y','  rrrrrrrrr',' prrdkkkdrro','orrdkkykkdrro',' drddkkkddrd','  ddddddddd','   k  o  k'])
const capsule=sprite(['  wwyy',' yyyyyy','kykkkkok','kykcckok','kykkkkok','kyyyyyok','kyyoyyok','kyyyyyok',' koooook','  kkkk'])
function draw(image,x,y,scale=1,dir=1) {
  ctx.save()
  ctx.translate(Math.round(x),Math.round(y))
  ctx.scale(scale*dir,scale)
  ctx.drawImage(image,-Math.floor(image.width/2),-Math.floor(image.height/2))
  ctx.restore()
}
function aircraft(x,y,t,scale,dir) {
  ctx.save()
  ctx.translate(Math.round(x),Math.round(y))
  ctx.scale(scale*dir,scale)
  for(let i=0;i<3;i++) box(-33+(i*6+t*49)%12,i*2,18,1,i===1?cyan:'#47fce577')
  draw(craft,0,0)
  for(const dx of [-6,8]) {
    const r=3+Math.round(5*Math.abs(Math.sin(t*24)))
    box(dx-r,-8,r*2,1,cyan)
    box(dx-1,-9,2,2,white)
  }
  ctx.restore()
}
function station(x,s,t) {
  const color=s.off?red:s.warn?gold:cyan
  for (const dx of [-24,18]) {
    box(x+dx,265,6,32,ink)
    box(x+dx,269,2,27,'#526294')
    for(let i=0;i<23;i++) box(x+dx-10+i,272+i,2,2,ink)
  }
  box(x-40,260,80,10,ink)
  box(x-40,260,80,2,'#8999c2')
  box(x-37,243,12,17,ink)
  box(x-33,223,2,25,ink)
  box(x-34,222,4,3,Math.sin(t*5)>0?red:white)
  for(let i=0;i<7;i++) box(x-35+i*10,264,4,2,s.warn?gold:'#ff9966')
  box(x-35,247,8,4,gold)
  for(let i=0;i<4;i++) box(x-25+i*2,249-i*3,50-i*4,11+i*3,color+'18')
  box(x-22,254,44,2,color)
  box(x-19,257,38,1,color)
  for(const dx of [-23,21]) box(x+dx,252,2,5,white)
  if(s.field) {
    ctx.strokeStyle=cyan
    ctx.beginPath()
    ctx.ellipse(x,247,72,56,0,0,Math.PI*2)
    ctx.stroke()
  }
  if(s.off || s.warn) label(s.off?'OFFLINE':'! ! !',x,240,color)
}
export function render(canvas,g,t,menu,reduced) {
  ctx=canvas.getContext('2d')
  ctx.imageSmoothingEnabled=false
  const w=canvas.width, p=g.pilot
  const sx=x=>Math.round(w/2+distance(p.x,x))
  if(reduced) t=0
  ctx.drawImage(sky,Math.round((w-800)/2),0)
  banks.forEach((bank,i)=>{
    const x=-Math.floor((menu?t*(i+1)*1.7:reduced?0:p.x*800/width*(i<2?1:2))%800)
    ctx.drawImage(bank,x,0)
    ctx.drawImage(bank,x+800,0)
  })
  for(let i=0;i<32;i++) box((i*91+t*13)%w,295+i*7%24,8,1,'#ffc8b899')
  if(menu) {
    station(53,{},t)
    station(w-54,{},t)
    aircraft(w/2,161+Math.sin(t*3)*3,t,3,1)
    return
  }
  for(const s of g.stations) station(sx(s.x),s,t)
  for(const e of g.enemies) {
    const x=sx(e.x)
    if(e.type==='jet' && e.aim && !e.stun) {
      for(let i=12;i<440;i+=9) box(x+i*e.aim,e.y,4,1,red)
    }
    draw({jet,claw,layer:layerShip}[e.type],x,e.y)
    if(e.stun>0) label('✦',x,e.y-8,cyan)
  }
  for(const c of g.pods) {
    const x=sx(c.x)
    if(c!==p.cargo) {
      disk(x,c.y,10,gold+'38')
      if(!c.claw) label(c.chute?'⌒':'◆',x,c.y-11,gold,12)
    }
    draw(capsule,x,c.y,c===p.cargo?1:1.5)
  }
  for(const s of g.shots) {
    const x=sx(s.x)
    if(s.friendly) box(x-6,s.y,12,2,cyan)
    else {
      disk(x,s.y,s.mine?6:3,red)
      disk(x,s.y,2,white)
      if(s.mine) label('×',x,s.y+4,ink,13)
    }
  }
  if(!p.dead) {
    aircraft(w/2,p.y,t,1,p.dir)
    if(p.shield) disk(w/2,p.y,21,'#5bffef55')
  }
  for(const f of g.effects) {
    if(f.type==='pulse') {
      ctx.strokeStyle=cyan
      ctx.beginPath()
      ctx.arc(sx(f.x),f.y,reduced?205:380*f.age,0,7)
      ctx.stroke()
    } else {
      for(let i=0;i<15;i++) {
        const r=reduced?10:f.age*(30+i*5)
        box(sx(f.x)+r*Math.sin(i*13),f.y+r*Math.cos(i*13),3,3,i%2?gold:red)
      }
    }
  }
  const target=objective(g)
  if(target) {
    const x=sx(target.x), y=target.y
    const color=p.cargo?cyan:gold
    if(x<17 || x>w-17) label(x<17?'◀':'▶',clamp(x,12,w-12),y,color,17)
    else if(!p.dead) label(p.cargo?'DOCK':target.claw?'FIRE':'CATCH',x,Math.max(11,y-24),color,9)
  }
  if(g.notice>0) label(g.message,w/2,312,gold,12)
  else if(!g.level && g.time<3) label('FLY TO THE GOLD CAPSULE',w/2,312,gold,11)
}
export function objective(g) {
  const p=g.pilot
  const choices=p.cargo?g.stations.filter(s=>!s.off):g.pods
  return choices.slice().sort((a,b)=>Math.abs(distance(p.x,a.x))-Math.abs(distance(p.x,b.x)))[0]
}
export function radar(canvas,g,view,reduced) {
  ctx=canvas.getContext('2d')
  const w=canvas.width
  const xOf=x=>w/2+distance(g.pilot.x,x)*w/width
  ctx.clearRect(0,0,w,36)
  box(w/2-view*w/width/2,0,view*w/width,36,'#72eaff25')
  for(const s of g.stations) box(xOf(s.x)-5,30,10,4,s.off?red:s.warn?gold:cyan)
  for(const e of g.enemies) box(xOf(e.x)-2,e.y/10,5,5,red)
  const next=g.schedule[0]
  if(next && next.at-g.time<3) {
    const radius=reduced?5:5+Math.round(2*Math.sin(g.time*9))
    box(xOf(next.x)-radius,1,2*radius,radius,gold)
  }
  for(const c of g.pods) if(c!==g.pilot.cargo) label('◆',xOf(c.x),c.y/10+4,gold,13)
  box(w/2-4,g.pilot.y/10,8,4,white)
}
