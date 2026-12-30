import {flight,step,pulse,sectors,stages,clamp} from './flight.js'
import {render,radar,objective} from './art.js'

const byId=id=>document.getElementById(id)
const scene=byId('scene')
let game=flight(), mode='menu', sound, clock=0
let prefs={best:0,audio:true,auto:false,reduce:matchMedia('(prefers-reduced-motion: reduce)').matches}
function loadPreferences(key) {
  try { return JSON.parse(localStorage.getItem(key)) } catch { return null }
}
// Legacy data must never interfere with an existing v2 score.
const saved=loadPreferences('storm-relay-v2')
const settings=saved ?? loadPreferences('storm-relay-v1')
for(const key of ['audio','auto','reduce']) {
  if(typeof settings?.[key]==='boolean') prefs[key]=settings[key]
}
if(Number.isSafeInteger(saved?.best) && saved.best>0) prefs.best=saved.best
const digits=n=>String(n).padStart(6,'0')
function refreshPreferences() {
  byId('best').textContent='BEST '+digits(prefs.best)
  byId('audio').setAttribute('aria-pressed',prefs.audio)
}
function save() {
  refreshPreferences()
  try { localStorage.setItem('storm-relay-v2',JSON.stringify(prefs)) } catch {}
}
refreshPreferences()
for(const key of ['auto','reduce']) {
  byId(key).checked=prefs[key]
  byId(key).onchange=e=>{prefs[key]=e.target.checked; save()}
}

function unlock() {
  if (!prefs.audio || !window.AudioContext) return
  sound??=new AudioContext()
  if(sound.state==='suspended') sound.resume()
}
function play(name) {
  if (!sound || !prefs.audio) return
  const tones={bonus:[640,2400,.32],splash:[340,95,.26],critical:[780,390,.18],fire:[530,135,.07],pop:[145,50,.14],drop:[450,850,.22],
    catch:[580,1140,.15],safe:[410,1640,.37],life:[510,2040,.53],
    hit:[190,30,.46],pulse:[900,45,.42],warn:[720,190,.6]}
  const [from,to,length]=tones[name]
  const osc=sound.createOscillator(), volume=sound.createGain(), now=sound.currentTime
  osc.type=name==='hit'?'sawtooth':'triangle'
  osc.frequency.setValueAtTime(from,now)
  osc.frequency.exponentialRampToValueAtTime(to,now+length)
  volume.gain.setValueAtTime(name==='fire'?.04:.16,now)
  volume.gain.exponentialRampToValueAtTime(.001,now+length)
  osc.connect(volume).connect(sound.destination)
  osc.start()
  osc.stop(now+length)
}
byId('audio').onclick=e=>{
  prefs.audio=!prefs.audio
  save()
  unlock()
  play('catch')
  if(mode==='play' && e.detail) e.currentTarget.blur()
}

// Fullscreen the entire page so the HUD and touch controls stay with the canvas.
const fullscreen=byId('fullscreen')
const root=document.documentElement
const webkit=typeof root.requestFullscreen!=='function'
const enterFull=webkit?root.webkitRequestFullscreen:root.requestFullscreen
const exitFull=webkit?document.webkitExitFullscreen:document.exitFullscreen
function inFullscreen() {
  return (webkit?document.webkitFullscreenElement:document.fullscreenElement)===root
}
function syncFullscreen() {
  const active=inFullscreen()
  const allowed=webkit?document.webkitFullscreenEnabled:document.fullscreenEnabled
  fullscreen.hidden=!active && !allowed
  fullscreen.classList.toggle('active',active)
  fullscreen.title=active?'Exit fullscreen':'Enter fullscreen'
  fullscreen.setAttribute('aria-label',fullscreen.title)
}
if(typeof enterFull==='function' && typeof exitFull==='function') {
  syncFullscreen()
  document.addEventListener(webkit?'webkitfullscreenchange':'fullscreenchange',syncFullscreen)
  fullscreen.onclick=async e=>{
    if(e.detail) fullscreen.blur()
    try {
      if(inFullscreen()) await exitFull.call(document)
      else await enterFull.call(root)
    } catch {
      // A browser can deny the request even after reporting support.
      syncFullscreen()
    }
  }
}

// Each thumb owns a distinct pointer so shooting never cancels steering.
const keys=new Set(), pad=byId('pad'), stick=byId('stick'), fire=byId('fire')
let origin=null, fireId=null, dx=0, dy=0
function neutral() {
  origin=null
  dx=dy=0
  stick.removeAttribute('style')
  stick.firstElementChild.removeAttribute('style')
}
function releaseFire() {
  fireId=null
  fire.classList.remove('pressed')
}
function clear() {
  keys.clear()
  neutral()
  releaseFire()
}
pad.onpointerdown=e=>{
  if(origin || mode!=='play') return
  const r=pad.getBoundingClientRect()
  origin={id:e.pointerId,x:e.clientX,y:e.clientY}
  pad.setPointerCapture(e.pointerId)
  stick.style.left=e.clientX-r.left+'px'
  stick.style.top=e.clientY-r.top+'px'
}
pad.onpointermove=e=>{
  if(origin?.id!==e.pointerId) return
  const axis=v=>Math.abs(v)<5?0:clamp(v/32,-1,1)
  dx=axis(e.clientX-origin.x)
  dy=axis(e.clientY-origin.y)
  stick.firstElementChild.style.transform='translate('+dx*30+'px,'+dy*30+'px)'
}
fire.onpointerdown=e=>{
  if(mode!=='play' || fireId!==null) return
  fireId=e.pointerId
  fire.setPointerCapture(fireId)
  fire.classList.add('pressed')
}
for(const event of ['pointerup','pointercancel','lostpointercapture']) {
  pad.addEventListener(event,e=>{if(origin?.id===e.pointerId) neutral()})
  fire.addEventListener(event,e=>{if(fireId===e.pointerId) releaseFire()})
}
byId('controls').oncontextmenu=e=>e.preventDefault()
byId('pulse').onclick=e=>{
  if(mode==='play') pulse(game)
  if(e.detail) e.currentTarget.blur()
}
fire.onclick=e=>{if(e.detail) e.currentTarget.blur()}
function input() {
  const held=(a,b)=>Number(keys.has(a)||keys.has(b))
  return {x:dx || held('ArrowRight','KeyD')-held('ArrowLeft','KeyA'),
    y:dy || held('ArrowDown','KeyS')-held('ArrowUp','KeyW'),
    fire:prefs.auto || fireId!==null || keys.has('Space')}
}
window.addEventListener('keydown',e=>{
  if(e.code==='Escape' && inFullscreen()) return
  if(mode==='paused' && ['Escape','KeyP'].includes(e.code)) {
    if(!e.repeat) resume()
    return
  }
  if(mode!=='play' || e.ctrlKey || e.metaKey || e.altKey) return
  if(e.code==='Space' && e.target.matches('button:focus-visible')) return
  if(['ArrowLeft','ArrowUp','ArrowDown','ArrowRight','Space'].includes(e.code)) e.preventDefault()
  if(e.repeat) return
  keys.add(e.code)
  // Wait for release so keyboard navigation with Shift+Tab never spends a pulse.
  if(e.key==='Tab') {
    keys.delete('ShiftLeft')
    keys.delete('ShiftRight')
  }
  if(e.key==='Escape' || e.code==='KeyP') pause()
})
window.addEventListener('keyup',e=>{
  if(keys.delete(e.code) && e.key==='Shift' && mode==='play') pulse(game)
})

const portrait=matchMedia('(orientation:portrait)')
function fitCamera() {
  // Keep the entire altitude range visible. Only the horizontal field of view changes.
  const screen=byId('screen')
  const inFlight=document.body.classList.contains('playing')
  const view=portrait.matches && inFlight
    ? 2*Math.round(160*screen.clientWidth/Math.max(1,screen.clientHeight))
    : portrait.matches && innerWidth<=900?clamp(Math.round(320*innerWidth/(innerHeight-248)),280,640):640
  if(scene.width!==view) scene.width=view
}
new ResizeObserver(()=>{
  fitCamera()
  render(scene,game,clock,!document.body.classList.contains('playing'),prefs.reduce)
  if(document.body.classList.contains('playing')) radar(byId('radar'),game,scene.width,prefs.reduce)
}).observe(byId('screen'))
function show(next) {
  clear()
  mode=next
  const menu=['menu','guide','options'].includes(mode)
  document.body.classList.toggle('playing',!menu)
  updateBoost()
  byId('title').hidden=mode!=='menu'
  byId('settings').hidden=mode!=='menu'
  byId('pause').hidden=mode!=='play'
  byId('overlay').hidden=['menu','play'].includes(mode)
  for(const id of ['hud','status']) byId(id).hidden=menu
  byId('controls').hidden=menu
  byId('controls').style.visibility=mode==='play'?'visible':'hidden'
  for(const id of ['guide','options']) byId(id).hidden=mode!==id && !(id==='options' && mode==='paused')
  byId('quit').hidden=mode!=='paused'
  fitCamera()
  render(scene,game,clock,menu,prefs.reduce)
  if(mode==='play') document.activeElement.blur()
}
function panel(next,title,text,action) {
  show(next)
  byId('heading').textContent=title
  byId('details').textContent=text
  byId('resume').textContent=action
  byId('briefing').hidden=next!=='result' || game.result!=='Sector clear'
  byId('resume').focus({preventScroll:true})
  byId('resume').parentElement.scrollTop=0
}
function start(level=0) {
  unlock()
  game=flight(level,level?game:{})
  show('play')
  play('drop')
  if(!level) {
    game.message='GOLD POD → TEAL DOCK'
    game.notice=3
  }
}
function pause() {
  if(mode==='play') panel('paused','Flight paused',sectors[game.level],'Resume')
}
function resume() {
  unlock()
  if(mode==='paused') show('play')
  else if(mode==='result') start(game.result==='Sector clear'?game.level+1:0)
  else { show('menu'); byId('start').focus({preventScroll:true}) }
}
function finish() {
  const next=game.result==='Sector clear'
  const text=[game.safe+'/'+game.count+' safe · '+game.pilot.hp+'/5 HP · '+game.lives+' aircraft',
    ...game.bonuses,'Sector '+(game.score-game.startScore)+' · Total '+game.score,
    game.total+' rescued · Best '+digits(prefs.best)]
  if(next) {
    const incoming=stages[game.level+1]
    byId('nextName').textContent='Sector '+(game.level+2)+' · '+sectors[game.level+1]
    byId('nextRule').textContent=incoming.brief
    byId('nextGoal').textContent='Rescue '+(incoming.times.length-2)+' of '+incoming.times.length+' crew'
  }
  panel('result',game.result,text.join('\n'),next?'Begin sector':'Fly again')
}
byId('start').onclick=()=>start()
byId('settings').onclick=()=>panel('options','Settings','','Done')
byId('help').onclick=()=>panel('guide','How to play','','Back')
byId('pause').onclick=pause
byId('resume').onclick=resume
byId('quit').onclick=()=>show('menu')
window.addEventListener('blur',pause)
window.addEventListener('pagehide',pause)
document.addEventListener('visibilitychange',()=>{if(document.hidden) pause()})
portrait.addEventListener('change',()=>{
  pause()
  show(mode)
})
function updateBoost() {
  const active=game.boost>0 && (mode==='play' || mode==='paused')
  byId('best').hidden=active
  byId('boost').hidden=!active
  if(active) {
    byId('boost').textContent=game.weapon+' '+Math.ceil(game.boost)+'s'
    byId('boost').classList.toggle('triple',game.weapon==='Triple shot')
  }
}
function hud() {
  updateBoost()
  radar(byId('radar'),game,scene.width,prefs.reduce)
  byId('score').textContent=digits(game.score)
  byId('lives').textContent='LIVES '+game.lives
  const hp=game.pilot.hp
  byId('health').textContent='HP '+'▰'.repeat(hp)+'▱'.repeat(5-hp)
  byId('health').setAttribute('aria-label',hp+' of 5 health')
  byId('health').classList.toggle('critical',hp===1)
  byId('health').classList.toggle('flash',hp===1 && !prefs.reduce)
  byId('crew').textContent=game.safe+'/'+game.count+' SAFE'
  byId('cargo').textContent=game.pilot.cargo?'ON BOARD':game.lost+' LOST'
  byId('sector').textContent=(game.level+1)+' · '+sectors[game.level]
  byId('charges').textContent='PULSE '+game.pulses
  const target=objective(game)
  const delay=Math.ceil((game.schedule[0]?.at??game.time)-game.time)
  let hint='Drop in '+delay+'s'
  if(game.pilot.cargo) hint='Fly to ring'
  else if(target?.water) hint=(target.winch?'Winching ':'Hover low ')+Math.ceil(target.left)+'s'
  else if(target) hint=target.claw?'Shoot claw':target.plunging?'Pod falling':'Catch capsule'
  byId('hint').textContent=game.result?'':hint
}

// A slanted bitmap wordmark keeps the title crisp without a font download.
function logo() {
  const c=byId('logo').getContext('2d')
  const rows={S:[15,16,16,14,1,1,30],T:[31,4,4,4,4,4,4],O:[14,17,17,17,17,17,14],
    R:[30,17,17,30,20,18,17],M:[17,27,21,21,17,17,17],E:[31,16,16,30,16,16,31],
    L:[16,16,16,16,16,16,31],A:[14,17,17,31,17,17,17],Y:[17,17,10,4,4,4,4]}
  for(const lift of [11,6,0]) {
    ;[...'STORMRELAY'].forEach((ch,n)=>{
      rows[ch].forEach((bits,y)=>{
        c.fillStyle=lift===11?'#080d30':lift?'#31639d':n<5?(y<4?'#fffbea':'#b9e5ff'):(y<4?'#83ffe7':'#23e8d4')
        for(let x=0;x<5;x++) if(bits & (16>>x)) c.fillRect(18+n*44+(n>=5?24:0)+x*7-y*2,8+y*9+lift,9,9)
      })
    })
  }
  c.fillStyle='#ffcc57'
  c.fill(new Path2D('M245 1H265L245 32H258L222 86L234 47H221Z'))
}
logo()
let last=0, accumulator=0
function frame(now) {
  // Limit catch-up after a long browser stall. Every physics step lasts 1/60 s.
  const dt=Math.min(.1,(now-last)/1000)
  last=now
  if(mode==='menu' || mode==='play') {
    clock+=dt
    if(mode==='play') {
      accumulator+=dt
      while(accumulator>=1/60) {
        step(game,input(),1/60)
        accumulator-=1/60
      }
      for(const cue of game.sounds.splice(0)) play(cue)
      if(game.score>prefs.best) { prefs.best=game.score; save() }
      hud()
      if(game.result) finish()
    }
    render(scene,game,clock,mode==='menu',prefs.reduce)
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
