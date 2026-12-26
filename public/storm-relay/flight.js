export const width = 1536, sea = 294
export const wrap = x => (x % width + width) % width
// Choose the nearest copy of a target on the repeating coastline.
export const distance = (x, target) => wrap(target - x + width/2) - width/2
export const clamp = (v, low, high) => Math.max(low, Math.min(v, high))
const near = (a,b,w,h) => Math.abs(distance(a.x,b.x)) < w && Math.abs(a.y-b.y) < h
export const sectors = ['First Light','Crosswind','Blackout','Breakwater','Eye Wall']
const solo = [3,19,35,51,67,83]
const pairs = [3,18,24,47,54,78]
const storm = [3,8,36,41,71,76]

export function flight(level=0, previous={}) {
  const times = [solo,solo,solo,pairs,storm][level]
  return {
    level, time:0, score:previous.score ?? 0, lives:previous.lives ?? 3,
    total:previous.total ?? 0, safe:0, lost:0, pulses:2, result:'',
    pilot:{x:0,y:145,vx:0,vy:0,dir:1,shield:0,dead:0,reload:0},
    stations:[192,960].map(x=>({x,y:247,field:0})),
    schedule:times.map((at,i)=>({at,x:wrap([148,655,1310,420,1100,40][i]+level*155),i})),
    pods:[], enemies:[], shots:[], effects:[], sounds:[], message:'', notice:0
  }
}

export function award(g,points) {
  if (g.score < 10000 && g.score+points >= 10000) {
    g.lives++
    tell(g,'EXTRA AIRCRAFT', 'life')
  }
  g.score += points
}
function tell(g,text,sound) {
  g.message=text
  g.notice=1.8
  g.sounds.push(sound)
}
function effect(g,obj,type) {
  g.effects.push({x:obj.x,y:obj.y,type,age:0})
}
export function pulse(g) {
  if (!g.pulses || g.pilot.dead || g.result) return
  g.pulses--
  const close = obj=>Math.hypot(distance(g.pilot.x,obj.x),obj.y-g.pilot.y)<205
  g.shots=g.shots.filter(s=>s.friendly || !close(s))
  for (const e of g.enemies) if (close(e)) e.stun=2
  effect(g,g.pilot,'pulse')
  g.sounds.push('pulse')
}
function release(e) {
  if (e.target?.claw===e) {
    e.target.claw=null
    e.target.chute=4
  }
}
function damage(g) {
  const p=g.pilot
  if (p.shield || p.dead) return
  if (p.cargo) {
    p.cargo.chute=4
    p.cargo=null
  }
  effect(g,p,'blast')
  p.dead=1
  p.vx=p.vy=0
  tell(g,'AIRCRAFT LOST','hit')
  if (--g.lives===0) g.result='Fleet lost'
}
function steer(g,input,dt) {
  const p=g.pilot
  if (p.dead) {
    p.dead=Math.max(0,p.dead-dt)
    if (!p.dead) p.shield=2
    return
  }
  p.shield=Math.max(0,p.shield-dt)
  if (input.x) p.dir=Math.sign(input.x)
  p.vx+=(input.x*230-p.vx)*dt*12
  p.vy+=(input.y*155-p.vy)*dt*13
  p.x=wrap(p.x+p.vx*dt)
  p.y=clamp(p.y+p.vy*dt,22,267)
  p.reload-=dt
  if (input.fire && p.reload<=0) {
    g.shots.push({x:p.x,y:p.y+3,vx:p.dir*490,life:0.86,friendly:true})
    p.reload=0.15
    g.sounds.push('fire')
  }
}
function rescue(g,dt) {
  const p=g.pilot
  for (const pod of g.pods) {
    if (pod===p.cargo) {
      pod.x=p.x
      pod.y=p.y+15
      const station=g.stations.find(s=>!s.off && near(p,s,44,29))
      if (!station || p.dead) continue
      station.field=8
      g.safe++
      g.total++
      // Keep paired drops together, but spare quick pilots an empty sky.
      if (g.pods.length===1 && g.schedule.length && !g.enemies.length) {
        const skip=Math.max(0,g.schedule[0].at-g.time-4)
        for (const drop of g.schedule) drop.at-=skip
      }
      pod.done=true
      p.cargo=null
      const fast=g.time-pod.caught<=6
      tell(g,fast?'FAST RESCUE +750':'CREW SAFE +500','safe')
      award(g,fast?750:500)
    } else if (pod.claw) {
      pod.y=pod.claw.y+17
    } else {
      pod.chute=Math.max(0,pod.chute-dt)
      pod.y+=dt*(pod.chute?0:10)
      if (!p.dead && !p.cargo && near(p,pod,26,22)) {
        p.cargo=pod
        if (pod.caught===undefined) {
          pod.caught=g.time
          award(g,200)
        }
        g.sounds.push('catch')
      }
    }
    if (pod.y>sea || pod.y<0) {
      pod.done=true
      g.lost++
      tell(g,'CAPSULE LOST','hit')
      if (g.lost>=3) g.result='Three crew lost'
    }
  }
  g.pods=g.pods.filter(c=>!c.done)
  if (g.safe+g.lost===6 && !g.result) {
    if (g.safe===6) award(g,1500)
    g.result=g.level===4?'Storm cleared':'Sector clear'
    g.sounds.push('life')
  }
}
function launch(g) {
  const next=g.schedule[0]
  if (!next || next.at>g.time) return
  g.schedule.shift()
  const {x,i}=next
  const target={x,y:57,chute:0}
  g.pods.push(target)
  g.sounds.push('drop')
  if (!i && !g.level) return
  const spawn=(type,offset,y)=>g.enemies.push({
    type,x:wrap(x+offset),y,target,stun:0,delay:3,life:20
  })
  spawn('claw',i%2?340:-340,45)
  if (g.level>=1 && (i%2 || g.level>=2)) spawn('jet',-230,115+i*17)
  if (g.level>=3 && !(i%2)) spawn('layer',210,195)
}
function drones(g,dt) {
  for (const e of g.enemies) {
    if (e.stun>0) { e.stun=Math.max(0,e.stun-dt); continue }
    const c=e.target
    e.life-=dt
    if (e.type==='claw') {
      if (c.done || g.pilot.cargo===c) {
        e.y-=45*dt
        if (e.y < -24) e.gone=true
      } else if (c.claw===e) {
        e.y-=dt*(16+g.level)
      } else {
        const speed=dt*(33+g.level*4)
        e.x=wrap(e.x+clamp(distance(e.x,c.x),-speed,speed))
        e.y+=clamp(c.y-17-e.y,-speed,speed)
        if (near(e,c,5,21)) c.claw=e
      }
    } else {
      e.x=wrap(e.x+dt*(e.type==='jet'?64:-44))
      e.delay-=dt
      if (e.delay<1 && !e.aim) e.aim=Math.sign(distance(e.x,g.pilot.x))||1
      if (e.delay<=0) {
        const mine=e.type==='layer'
        g.shots.push({x:e.x,y:e.y,vx:mine?0:150*e.aim,mine,life:mine?7:3})
        e.aim=0
        e.delay=4
      }
      if (e.life<=0) e.gone=true
    }
    if (!e.gone && near(e,g.pilot,17,12)) damage(g)
  }
}
function projectiles(g,dt) {
  for (const s of g.shots) {
    s.x=wrap(s.x+s.vx*dt)
    s.life-=dt
    if (s.friendly) {
      const e=g.enemies.find(e=>!e.gone && near(e,s,18,11))
      if (!e) continue
      e.gone=true
      release(e)
      s.life=0
      effect(g,e,'blast')
      award(g,{claw:100,jet:150,layer:250}[e.type])
      g.sounds.push('pop')
    } else if (g.stations.some(t=>t.field && near(t,s,72,56))) {
      s.life=0
    } else if (near(g.pilot,s,15,11)) {
      damage(g)
      s.life=0
    }
  }
  g.shots=g.shots.filter(s=>s.life>0)
  g.enemies=g.enemies.filter(e=>!e.gone)
}
export function step(g,input,dt) {
  if (g.result) return
  g.time+=dt
  g.notice-=dt
  g.effects=g.effects.filter(f=>(f.age+=dt)<0.55)
  g.stations.forEach((s,i)=>{
    s.field=Math.max(0,s.field-dt)
    // Only one half of the cycle can disable a station at a time.
    const period=g.level===4?11:16
    const phase=(g.time+i*period)%(period*2)
    const warn=g.level>=2 && phase>=period-3 && phase<period
    if (warn && !s.warn) g.sounds.push('warn')
    s.warn=warn
    s.off=g.level>=2 && phase>=period && phase<period+7
  })
  launch(g)
  steer(g,input,dt)
  drones(g,dt)
  projectiles(g,dt)
  rescue(g,dt)
}
