export const width = 1536, sea = 294
export const wrap = x => (x % width + width) % width
// Choose the nearest copy of a target on the repeating coastline.
export const distance = (x, target) => wrap(target - x + width/2) - width/2
export const clamp = (v, low, high) => Math.max(low, Math.min(v, high))
const near = (a,b,w,h) => Math.abs(distance(a.x,b.x)) < w && Math.abs(a.y-b.y) < h
export const sectors = ['First Light','Crosswind','Blackout','Breakwater','Eye Wall']

export const stages = [
  {times:[3,16,29,42,55,68], fall:12, roster:['claw','claw','claw'],
    brief:'Catch gold pods and deliver to teal rings. Hover low for one second to winch up a sinking pod.'},
  {times:[3,14,20,34,45,51,64], fall:10, roster:['claw','jet','claw','jet','claw'],
    brief:'Interceptors fire along dashed lines. Dodge vertically. Watch for overlapping drops.'},
  {times:[3,12,17,29,35,47,52,62], fall:9, roster:['claw','jet','layer','claw','jet','claw','layer'],
    brief:'Striped stations are about to close. Use the other ring when one goes red. Mines cost 3 HP.'},
  {times:[3,8,18,23,34,39,49,54,64], fall:8, roster:['claw','jet','hunter','claw','layer','jet','claw','hunter','jet'],
    brief:'Hunters chase your aircraft. Turn and fire or stun them with Pulse. Expect frequent paired drops.'},
  {times:[3,7,17,21,31,35,45,49,59,63], fall:7, roster:['claw','heavy','hunter','claw','jet','layer','claw','hunter','heavy','jet','claw','layer'],
    brief:'Armored interceptors take three hits. Outages alternate faster. Plan a path to the next open ring.'}
]
const bounty={claw:100,jet:150,layer:250,hunter:300,heavy:500}

export function flight(level=0, previous={}) {
  const stage=stages[level]
  const score=previous.score ?? 0
  const g={
    level,stage,time:0,score,startScore:score,lives:previous.lives ?? 3,
    total:previous.total ?? 0,safe:0,lost:0,pulses:2,result:'',
    count:stage.times.length,damaged:false,bonuses:[],killsLeft:stage.roster.length*2,
    kills:0,rings:[],weapon:'',boost:0,
    pilot:{x:0,y:145,vx:0,vy:0,dir:1,shield:0,dead:0,reload:0,hp:previous.pilot?.hp || 5},
    stations:[192,960].map(x=>({x,y:247,field:0})),
    schedule:stage.times.map((at,i)=>({at,x:wrap([148,655,1310,420,1100,40,855,250,1200,580][i]+level*155)})),
    pods:[],enemies:[],shots:[],effects:[],sounds:[],message:'',notice:0
  }
  // Each patrol slot has its own replacement timer, so the cap cannot be exceeded.
  g.patrol=stage.roster.map((type,i)=>({type,i,at:i<Math.ceil(stage.roster.length*.7)?0:6+i}))
  reinforce(g)
  return g
}
function reinforce(g) {
  for(const slot of g.patrol) {
    if(slot.at>g.time) continue
    const {i,type}=slot
    const dir=i%2?1:-1
    const x=g.time===0?wrap(dir*(225+(i*149)%510)):wrap(g.pilot.x+dir*(345+i*14))
    g.enemies.push({slot,type,x,y:42+(i*67)%195,dir,stun:0,delay:3+i*.45,hp:type==='heavy'?3:1})
    slot.at=Infinity
  }
}
export function award(g,points) {
  if (g.score < 20000 && g.score+points >= 20000) {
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

function removeDrone(g,e,credit) {
  e.gone=true
  e.slot.at=g.time+10-g.level*1.5
  const pod=e.target
  if(pod?.claw===e) {
    pod.claw=null
    pod.grace=2
    pod.y=Math.max(24,pod.y)
  }
  effect(g,e,'blast')
  // Alternate pickups starting with the second shootdown. Ramming never earns one.
  if(credit && ++g.kills%4===2) {
    const weapon=g.kills%8===2?'Rapid fire':'Triple shot'
    g.rings.push({x:e.x,y:clamp(e.y,30,260),weapon,left:8})
  }
  if(credit && g.killsLeft>0) {
    g.killsLeft--
    award(g,bounty[e.type])
  }
  g.sounds.push('pop')
}
function pickups(g,dt) {
  const p=g.pilot
  g.boost=Math.max(0,g.boost-dt)
  if(!g.boost) g.weapon=''
  g.rings=g.rings.filter(ring=>{
    ring.left-=dt
    if(ring.left<=0) return false
    if(p.dead || Math.hypot(distance(p.x,ring.x),p.y-ring.y)>21) return true
    g.weapon=ring.weapon
    g.boost=10
    tell(g,g.weapon.toUpperCase()+'  +10s','bonus')
    return false
  })
}
function damage(g,amount) {
  const p=g.pilot
  if (p.shield || p.dead) return
  g.damaged=true
  p.hp=Math.max(0,p.hp-amount)
  if(p.hp) {
    p.shield=1
    tell(g,'HIT -'+amount+' HP','hit')
    if(p.hp===1) g.sounds.push('critical')
    return
  }
  if(p.cargo) {
    p.cargo.plunging=true
    p.cargo=null
  }
  effect(g,p,'blast')
  g.weapon=''
  g.boost=0
  p.dead=1
  p.vx=p.vy=0
  tell(g,'AIRCRAFT LOST','hit')
  if (--g.lives===0) g.result='Fleet lost'
}
function steer(g,input,dt) {
  const p=g.pilot
  if (p.dead) {
    p.dead=Math.max(0,p.dead-dt)
    if (!p.dead) { p.shield=2; p.hp=5 }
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
    const velocities=g.weapon==='Triple shot'?[-105,0,105]:[0]
    for(const vy of velocities) {
      g.shots.push({x:p.x,y:p.y+3,vx:p.dir*490,vy,life:0.86,friendly:true,weapon:g.weapon})
    }
    p.reload=g.weapon==='Rapid fire'?0.075:0.15
    g.sounds.push('fire')
  }
}

function deliver(g,pod,station) {
  station.field=8
  g.safe++
  g.total++
  pod.done=true
  g.pilot.cargo=null
  const heal=g.pilot.hp<5
  if(heal) g.pilot.hp++
  const fast=g.time-pod.caught<=6
  tell(g,(fast?'FAST RESCUE +750':'CREW SAFE +500')+(heal?'  +1 HP':''),'safe')
  award(g,fast?750:500)
  // Patrols now persist even between drops. Skip long waits after quick deliveries.
  if(g.pods.length===1 && g.schedule.length) {
    const skip=Math.max(0,g.schedule[0].at-g.time-6)
    for(const drop of g.schedule) drop.at-=skip
  }
}
function pickup(g,pod) {
  g.pilot.cargo=pod
  if(pod.caught===undefined) {
    pod.caught=g.time
    award(g,pod.water?100:200)
  }
  pod.water=false
  pod.winch=0
  g.sounds.push('catch')
}
function lose(g,pod) {
  pod.done=true
  g.lost++
  tell(g,'CAPSULE LOST','hit')
  if(g.lost>=3) g.result='Three crew lost'
}
function rescue(g,dt) {
  const p=g.pilot
  for(const pod of g.pods) {
    if(g.result) return
    if(pod===p.cargo) {
      pod.x=p.x
      pod.y=p.y+15
      const station=g.stations.find(s=>!s.off && near(p,s,44,29))
      if(station) deliver(g,pod,station)
    } else if(pod.claw) {
      pod.y=pod.claw.y+17
      if(pod.y<0) lose(g,pod)
    } else if(pod.water) {
      // Keep the beacon reachable while the capsule itself sinks below flight altitude.
      pod.left-=dt
      pod.y=sea+(10-pod.left)*1.7
      const above=!p.dead && !p.cargo && p.y>=251 && Math.abs(distance(p.x,pod.x))<=26
      pod.winch=above?pod.winch+dt:0
      if(pod.winch>=1-1e-8 && pod.left>=-1e-8) pickup(g,pod)
      else if(pod.left<=1e-8) lose(g,pod)
    } else {
      pod.grace=Math.max(0,pod.grace-dt)
      pod.y+=dt*(pod.plunging?420:(sea-57)/g.stage.fall)
      if(pod.y>=sea-1e-8) {
        Object.assign(pod,{water:true,plunging:false,y:sea,left:10,winch:0})
        effect(g,pod,'splash')
        g.sounds.push('splash')
      } else if(!pod.plunging && !p.dead && !p.cargo && near(p,pod,26,22)) {
        pickup(g,pod)
      }
    }
  }
  g.pods=g.pods.filter(c=>!c.done)
  if(g.safe+g.lost===g.count && !g.result) {
    // The final pod can sink while the replacement plane is still spawning.
    if(p.dead) { p.dead=0; p.hp=5 }
    if(g.safe===g.count) { award(g,1500); g.bonuses.push('Perfect +1500') }
    if(!g.damaged) { award(g,1000); g.bonuses.push('No damage +1000') }
    g.result=g.level===4?'Storm cleared':'Sector clear'
    g.sounds.push('life')
  }
}
function launch(g) {
  const next=g.schedule[0]
  if(!next || next.at>g.time) return
  g.schedule.shift()
  g.pods.push({x:next.x,y:57,grace:!g.level && !g.safe && !g.lost?7:1,winch:0})
  g.sounds.push('drop')
}
function flyTo(e,x,y,speed,dt) {
  const dx=distance(e.x,x),dy=y-e.y
  const portion=Math.min(1,speed*dt/Math.max(.01,Math.hypot(dx,dy)))
  e.x=wrap(e.x+dx*portion)
  e.y+=dy*portion
}
function seekPod(g,e,dt) {
  if(e.target?.claw===e && !e.target.done) {
    e.y-=dt*(19+g.level*3)
    return
  }
  // One claw per pod. Idle claws circle the next launch site.
  const free=c=>!c.done && !c.claw && !c.water && !c.plunging && !c.grace && c!==g.pilot.cargo
  if(!e.target || !free(e.target)) {
    e.target=g.pods.find(c=>free(c) && !g.enemies.some(other=>other.target===c))
  }
  if(e.target) {
    const c=e.target
    flyTo(e,c.x,c.y-17,72+g.level*12,dt)
    if(near(e,c,5,21)) c.claw=e
  } else {
    const angle=g.time*.8+e.slot.i*2
    const center=g.schedule[0]?.x ?? g.pilot.x
    flyTo(e,wrap(center+155*Math.cos(angle)),110+72*Math.sin(angle),95+10*g.level,dt)
  }
}
function patrol(g,e,dt) {
  const mine=e.type==='layer'
  if(mine) {
    e.x=wrap(e.x+dt*e.dir*56)
    e.y=176+65*Math.sin(g.time*.85+e.slot.i)
  } else {
    // Hold a firing lane ahead of the pilot instead of drifting away from combat.
    const offset=distance(g.pilot.x,e.x)
    const flank=Math.sign(offset)||e.dir
    e.x=wrap(e.x+dt*clamp(flank*195-offset,-108,108))
  }
  e.delay-=dt
  // Jets track altitude until the dashed warning appears, then commit to that line.
  if(!mine && !e.aim) {
    const speed=dt*(52+6*g.level)
    e.y+=clamp(g.pilot.y-e.y,-speed,speed)
    if(e.delay<=1-.075*g.level) e.aim=Math.sign(distance(e.x,g.pilot.x))||1
  }
  if(e.delay<=0) {
    g.shots.push({x:e.x,y:e.y,vx:mine?0:(180+10*g.level)*e.aim,mine,life:mine?7:3})
    e.aim=0
    e.delay=mine?4:3.5-.375*g.level
  }
}
function drones(g,dt) {
  reinforce(g)
  for(const e of g.enemies) {
    if(e.stun>0) { e.stun=Math.max(0,e.stun-dt); continue }
    if(e.type==='claw') seekPod(g,e,dt)
    else if(e.type==='hunter') flyTo(e,g.pilot.x,g.pilot.y,90+6*g.level,dt)
    else patrol(g,e,dt)
    if(!g.pilot.dead && near(e,g.pilot,17,12)) {
      removeDrone(g,e,false)
      damage(g,1)
      if(g.result) return
    }
  }
}
function projectiles(g,dt) {
  for(const s of g.shots) {
    s.x=wrap(s.x+s.vx*dt)
    s.life-=dt
    if(s.friendly) {
      s.y+=(s.vy??0)*dt
      const e=g.enemies.find(e=>!e.gone && near(e,s,18,11))
      if(!e) continue
      s.life=0
      if(--e.hp===0) removeDrone(g,e,true)
      else effect(g,e,'spark')
    } else if(g.stations.some(t=>t.field && near(t,s,72,56))) {
      s.life=0
    } else if(near(g.pilot,s,15,11)) {
      damage(g,s.mine?3:2)
      s.life=0
      if(g.result) return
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
  pickups(g,dt)
  drones(g,dt)
  if(!g.result) projectiles(g,dt)
  rescue(g,dt)
}
