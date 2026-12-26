import {flight,step,pulse,sectors,clamp} from './flight.js'
import {render,radar,objective} from './art.js'

const byId=id=>document.getElementById(id)
const scene=byId('scene')
let game=flight(), mode='menu', sound, clock=0
let prefs={best:0,audio:true,auto:false,reduce:matchMedia('(prefers-reduced-motion: reduce)').matches}
try { Object.assign(prefs,JSON.parse(localStorage.getItem('storm-relay-v1'))) } catch {}
const digits=n=>String(n).padStart(6,'0')
function save() {
  byId('best').textContent='BEST '+digits(prefs.best)
  byId('audio').setAttribute('aria-pressed',prefs.audio)
  try { localStorage.setItem('storm-relay-v1',JSON.stringify(prefs)) } catch {}
}
save()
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
  const tones={fire:[530,135,.07],pop:[145,50,.14],drop:[450,850,.22],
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

const narrow=matchMedia('(orientation:portrait) and (max-width:649px)')
function show(next) {
  clear()
  mode=next
  const menu=['menu','guide','options'].includes(mode)
  document.body.classList.toggle('playing',!menu)
  byId('title').hidden=mode!=='menu'
  byId('settings').hidden=mode!=='menu'
  byId('pause').hidden=mode!=='play'
  byId('overlay').hidden=['menu','play'].includes(mode)
  for(const id of ['hud','status']) byId(id).hidden=menu
  byId('controls').hidden=menu
  byId('controls').style.visibility=mode==='play'?'visible':'hidden'
  for(const id of ['guide','options']) byId(id).hidden=mode!==id && !(id==='options' && mode==='paused')
  byId('quit').hidden=mode!=='paused'
  const view=!menu && narrow.matches?400:640
  if(scene.width!==view) scene.width=view
  render(scene,game,clock,menu,prefs.reduce)
  if(mode==='play') document.activeElement.blur()
}
function panel(next,title,text,action) {
  show(next)
  byId('heading').textContent=title
  byId('details').textContent=text
  byId('resume').textContent=action
  byId('resume').focus({preventScroll:true})
  byId('resume').parentElement.scrollTop=0
}
function start(level=0) {
  unlock()
  game=flight(level,level?game:{})
  show('play')
  play('drop')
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
  const text=[game.safe+'/6 safe this sector'+(game.safe===6?' · Perfect +1500':''),
    game.total+' rescued · '+digits(game.score)+' points','Best '+digits(prefs.best)]
  panel('result',game.result,text.join('\n'),next?'Next · '+sectors[game.level+1]:'Fly again')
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
// Split-screen resizing can switch camera widths without any rotation.
function refit() {
  pause()
  show(mode)
}
matchMedia('(orientation:portrait)').addEventListener('change',refit)
narrow.addEventListener('change',refit)
function hud() {
  radar(byId('radar'),game,scene.width,prefs.reduce)
  byId('score').textContent=digits(game.score)
  byId('lives').textContent='LIVES '+game.lives
  byId('crew').textContent=game.safe+'/6 SAFE'
  byId('cargo').textContent=game.pilot.cargo?'ON BOARD':game.lost+' LOST'
  byId('sector').textContent=(game.level+1)+' · '+sectors[game.level]
  byId('charges').textContent='PULSE '+game.pulses
  const target=objective(game)
  const delay=Math.ceil((game.schedule[0]?.at??game.time)-game.time)
  byId('hint').textContent=game.pilot.cargo?'Fly to ring':target?.claw?'Shoot claw':target?'Catch capsule':'Drop in '+delay+'s'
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
