'use strict';
const canvas=document.querySelector('#game'),ctx=canvas.getContext('2d'),screen=document.querySelector('#screen'),hud=document.querySelector('#hud'),touch=document.querySelector('#touch'),stats=document.querySelector('#stats');
const heroes=[['Shadow Ninja','','#9d7aff',5,2,'Swift blade and shadow strike'],['Fire Knight','','#ff774e',4,3,'Flame burst and explosive attacks'],['Thunder','','#ffe06c',4.5,2.5,'Lightning shockwave'],['Frost','','#78e9ff',3.8,3.2,'Freezing ice magic'],['Titan','','#83dca0',3,4.5,'Heavy earth-shattering blows'],['Phantom','','#e59bff',4.2,2.7,'Arcane teleport strike']];
const levels=[['The Forgotten Forest','#153f39','#7acb8d','Forest Warden'],['The Burning Kingdom','#622e34','#ff9c56','Ember Lord'],['The Frozen Mountains','#234766','#a7eaff','Glacier Giant'],['The Dark Fortress','#28213e','#ae87db','Iron Sentinel'],["The Shadow King's Castle",'#22152d','#f17ab2','Shadow King']];
let slot=1;try{slot=+localStorage.getItem('sw-slot')||1}catch{}
const fresh=()=>({unlocked:1,coins:0,xp:0,score:0});let save;
function load(){try{save=JSON.parse(localStorage.getItem('sw-save'+(slot>1?slot:'')))||fresh()}catch{save=fresh()}}load();
let chosen=0,level=0,mode='menu',player,enemies=[],drops=[],particles=[],camera=0,elapsed=0,spawned=0,bossSpawned=false,checkpoint=0,shake=0,muted=false,music=true,audio=null,last=0,keys={},press={},attackId=0;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),rnd=(a,b)=>a+Math.random()*(b-a);
function persist(){try{localStorage.setItem('sw-save'+(slot>1?slot:''),JSON.stringify(save))}catch{}}
function sound(freq=200,dur=.1,type='sine',v=.06){if(muted||vol.sfx<=0)return;try{audio=audio||new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();let o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(freq,audio.currentTime);o.frequency.exponentialRampToValueAtTime(Math.max(35,freq*.55),audio.currentTime+dur);g.gain.setValueAtTime(v*vol.sfx,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+dur);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+dur)}catch{}}
function panel(html){screen.innerHTML=`<div class="panel">${html}</div>`}function btn(label,fn,cls=''){return `<button class="${cls}" data-action="${fn}">${label}</button>`}function showMenu(){gm='story';mode='menu';hud.classList.add('hidden');touch.classList.add('hidden');panel(`<h1>⚔ Nemisis</h1><p>Six heroes. Six realms. One final showdown.</p><div class="row">${btn('▶ PLAY GAME','select','primary')}${btn('🗺 LEVELS','levels')}${btn('⚔ MODES','modes')}${btn('⛺ CAMP','camp')}${btn('⚙ SETTINGS','settings')}</div><p>🏆 Total score ${save.score} &nbsp; 🪙 ${save.coins} &nbsp; ✨ XP ${save.xp}</p><small>${hint()}</small>`);screen.firstElementChild.classList.add('title')}
function select(){mode='select';panel(`<h1>CHOOSE YOUR LEGEND</h1><div class="cards">${heroes.map((h,i)=>`<div class="card ${chosen===i?'selected':''}" data-hero="${i}"><img class="avatar" src="${portrait(i)}" alt=""><strong>${h[0]}</strong><small>Speed ${h[3]}, Power ${h[4]}</small><p>${h[5]}</p></div>`).join('')}</div><div class="row">${btn('BACK','menu')}${btn('CHOOSE LEVEL','levels','primary')}</div>`)}
function chooseLevel(){gamepadLevel=0;mode='levels';panel(`<h1>SELECT A REALM</h1><div class="row">${levels.map((l,i)=>`<button data-level="${i}" ${i>=save.unlocked?'disabled':''}>${i+1}. ${l[0]} ${i>=save.unlocked?'(locked)':''}</button>`).join('')}</div><p>Hero: ${heroes[chosen][0]}, Unlocked ${save.unlocked}/6</p><div class="row">${btn('CHARACTERS','select')}${btn('MENU','menu')}</div>`)}
function begin(i){streak=0;streakClock=0;combatHits=0;combatKills=0;combatDamage=0;announcement=null;run={wave:0,start:i};level=i;mode='play';screen.innerHTML='';hud.classList.remove('hidden');touch.classList.remove('hidden');let h=heroes[chosen],boost=Math.floor(save.xp/350);player={x:75,y:410,vx:0,vy:0,hp:110+boost*8,max:110+boost*8,en:100,face:1,jumps:0,inv:0,cd:0,special:0,combo:0,comboTime:0,blocking:false,dodge:0,colour:h[2],step:0,chain:0,hold:0,buf:0,blockT:0,air:false,trail:[],form:0,formT:0,rage:0,speed:h[3]*53,power:h[4]+boost*.3};enemies=[];drops=[];particles=[];newWorld();buildStage();fx=[];slow=0;shots=[];talk=null;flash=0;camera=0;elapsed=0;spawned=0;bossSpawned=false;checkpoint=0;shake=0;attackId=0;keys={};press={};sound(440,.2)}
function finish(win){if(gm!=='story'){modeEnd(win);return}if(win)jingle();mode=win?'win':'lose';touch.classList.add('hidden');if(win){let reward=100*(level+1)+Math.round(player.hp)*3+combatKills*15,coins=20+level*15+Math.floor(combatKills/5)*5,xp=80+level*45+combatHits;persist();if(questDone()){coins+=60;xp+=120}save.score+=reward;save.coins+=coins;save.xp+=xp;save.unlocked=Math.max(save.unlocked,Math.min(6,level+2));persist();sound(760,.5);panel(`<h1>VICTORY</h1><h2>${levels[level][0]} CLEARED</h2><p class="rank-result">COMBAT RANK ${combatRank()} · ${combatKills} KOs · ${combatHits} HITS</p><p>+${reward} points &nbsp; +${coins} coins &nbsp; +${xp} XP</p><div class="row">${level<5?btn('NEXT STAGE','next','primary'):btn('PLAY AGAIN','restart','primary')}${btn('LEVEL SELECT','levels')}${btn('MAIN MENU','menu')}</div>`)}else{sound(100,.5,'sawtooth');panel(`<h1>GAME OVER</h1><p>The legend has fallen. Rise and fight again.</p><div class="row">${btn('RETRY','restart','primary')}${btn('MAIN MENU','menu')}</div>`)}}
const actions={menu:showMenu,select,levels:chooseLevel,settings,resume:()=>{mode='play';screen.innerHTML=''},restart:()=>begin(run.start),next:()=>begin(Math.min(5,level+1)),sound:()=>{muted=!muted;settings()},music:()=>{music=!music;settings()}};
screen.addEventListener('click',e=>{let h=e.target.closest('[data-hero]'),l=e.target.closest('[data-level]'),a=e.target.closest('[data-action]');if(h){chosen=+h.dataset.hero;select()}else if(l)begin(+l.dataset.level);else if(a)actions[a.dataset.action]?.()});document.querySelector('#pause').onclick=pause;
const DEF={up:'KeyW',down:'KeyS',left:'KeyA',right:'KeyD',jump:'Space',sprint:'ShiftLeft',attack:'',block:'',special:'KeyE',kick:'KeyQ',dodge:'KeyR',transform:'KeyT'};
const NAMES={up:'Forward',down:'Backward',left:'Left',right:'Right',jump:'Jump',sprint:'Sprint',attack:'Attack key (or left click)',block:'Block key (or right click)',special:'Power (special)',kick:'Kick (secondary)',dodge:'Dodge',transform:'Transform'};
let binds={...DEF},waiting=null,fromPause=false;try{Object.assign(binds,JSON.parse(localStorage.getItem('sw-keys')))}catch{}
const keyName=c=>c?c.replace(/^Key|^Digit/,'').replace('ShiftLeft','Shift'):'-';
function action(code){for(let a in binds)if(binds[a]===code)return a==='up'?'right':a==='down'?'left':a;return{ArrowLeft:'left',ArrowRight:'right',ArrowUp:'jump',ShiftRight:'sprint'}[code]}
function setKey(k,on){if(on&&!keys[k])press[k]=true;keys[k]=on}
let gpPrev={},gamepadLevel=0;
function gpButton(gp,i){return !!(gp&&gp.buttons[i]&&gp.buttons[i].pressed)}
function gpEdge(gp,key,i){let on=gpButton(gp,i),was=!!gpPrev[key];gpPrev[key]=on;return on&&!was}
function pollGamepad(){
 if(!navigator.getGamepads)return;
 let gp;
 try{gp=[...navigator.getGamepads()].find(p=>p&&p.connected)}catch{return}
 if(!gp)return;
 let a=gp.axes||[],x=a[0]||0,y=a[1]||0,d=(gp.buttons||[]).map(b=>!!b.pressed);
 let left=x<-0.35||d[14],right=x>0.35||d[15];
 let axisLeftEdge=!gpPrev._left&&left,axisRightEdge=!gpPrev._right&&right;
 if(mode==='play'){
  setKey('left',left);setKey('right',right);setKey('jump',d[0]);setKey('attack',d[2]);
  setKey('block',d[4]);setKey('kick',d[3]);setKey('dodge',d[1]);setKey('special',d[5]);
  setKey('transform',d[6]);setKey('sprint',d[7]||d[10]);
  if(gpEdge(gp,'start',9))pause();
 }else{
  setKey('left',false);setKey('right',false);setKey('jump',false);setKey('attack',false);
  setKey('block',false);setKey('kick',false);setKey('dodge',false);setKey('special',false);
  setKey('transform',false);setKey('sprint',false);
  if(gpEdge(gp,'start',9)){if(mode==='pause')actions.resume();else if(mode==='play')pause()}
  if(gpEdge(gp,'select',8)&&mode!=='menu')actions.menu();
  if(mode==='select'&&(gpEdge(gp,'left',14)||gpEdge(gp,'right',15)||axisLeftEdge||axisRightEdge)){
   chosen=(chosen+(right||axisRightEdge?1:-1)+heroes.length)%heroes.length;select();
  }
  if(mode==='levels'&&(gpEdge(gp,'left',14)||gpEdge(gp,'right',15)||axisLeftEdge||axisRightEdge)){
   gamepadLevel=(gamepadLevel+(right||axisRightEdge?1:-1)+save.unlocked)%save.unlocked;
  }
  if(gpEdge(gp,'jump',0)){
   if(mode==='levels'){if(gamepadLevel<save.unlocked)begin(gamepadLevel)}
   else if(mode==='menu')actions.select();
   else if(mode==='select')actions.levels();
   else if(mode==='pause')actions.resume();
   else if(mode==='win'||mode==='lose')actions.restart();
   else{let primary=screen.querySelector('.panel .primary');(primary||screen.querySelector('.panel button'))?.click()}
  }
 }
 gpPrev._left=left;gpPrev._right=right;
}
function hint(){return 'Tap attack 3 times for a finisher, hold and release to charge. Dodge or block just as ! appears to counter. '+(mobile?'Drag the stick to move (push fully to sprint), Tap buttons to fight':`Move ${keyName(binds.left)}/${keyName(binds.right)}, Jump ${keyName(binds.jump)}, Sprint ${keyName(binds.sprint)}, Left click attack, Right click block, Power ${keyName(binds.special)}, Kick ${keyName(binds.kick)}, Dodge ${keyName(binds.dodge)}, Transform ${keyName(binds.transform)}, Pause P. Ucom/controller: left stick/D-pad move, A jump, B dodge, X attack, Y kick, LB block, RB power, LT transform, RT sprint, Start pause.`)}
function settings(){if(mode==='pause')fromPause=true;else if(mode!=='settings')fromPause=false;mode='settings';panel(`<h1>SETTINGS</h1><div class="row">${btn('Sound: '+(muted?'OFF':'ON'),'sound')}${btn('Music: '+(music?'ON':'OFF'),'music')}</div><div class="row">${[['mus','Music'],['sfx','Effects']].map(([k,n])=>`<label>${n} <input type="range" min="0" max="1" step="0.1" value="${vol[k]}" data-vol="${k}"></label>`).join('')}</div>${mobile?`<p>${hint()}</p>`:`<p>${hint()}</p><div class="binds">${Object.keys(DEF).map(a=>`<button data-bind="${a}">${NAMES[a]}: ${waiting===a?'press a key':keyName(binds[a])}</button>`).join('')}</div><div class="row">${btn('Reset keys','reset')}</div>`}${btn('BACK','back','primary')}`)}
function showPause(){mode='pause';keys={};press={};resetStick();panel(`<h1>PAUSED</h1><div class="row">${btn('RESUME','resume','primary')}${btn('SETTINGS','settings')}${btn('RESTART','restart')}${btn('MAIN MENU','menu')}</div>`)}
function pause(){if(mode==='play')showPause()}
function saveKeys(){try{localStorage.setItem('sw-keys',JSON.stringify(binds))}catch{}}
actions.back=()=>{waiting=null;fromPause?showPause():showMenu()};actions.reset=()=>{binds={...DEF};saveKeys();settings()};
screen.addEventListener('click',e=>{let b=e.target.closest('[data-bind]');if(b){waiting=b.dataset.bind;settings()}});
window.addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;setDevice(false);if(waiting){e.preventDefault();if(e.code!=='Escape'&&e.code!=='KeyP'){for(let a in binds)if(binds[a]===e.code)binds[a]=binds[waiting];binds[waiting]=e.code;saveKeys()}waiting=null;settings();return}let a=action(e.code);if(a&&mode==='play'){e.preventDefault();setKey(a,true)}if(e.code==='KeyP'||e.code==='Escape'){if(mode==='play')pause();else if(mode==='pause')actions.resume()}});
window.addEventListener('keyup',e=>{let a=action(e.code);if(a)keys[a]=false});
window.addEventListener('blur',()=>{keys={};resetStick();pause()});
function mouse(e){if(e.pointerType!=='mouse')return;setDevice(false);if(mode!=='play')return;setKey('attack',!!(e.buttons&1));setKey('block',!!(e.buttons&2))}
['pointerdown','pointermove','pointerup'].forEach(n=>canvas.addEventListener(n,mouse));
window.addEventListener('pointerup',e=>{if(e.pointerType==='mouse'){keys.attack=keys.block=false}});
const stick=document.querySelector('#stick'),knob=stick.firstElementChild;let stickId=null;
function resetStick(){stickId=null;knob.style.transform='';keys.left=keys.right=keys.sprint=false}
function moveStick(e){if(e.pointerId!==stickId)return;e.preventDefault();let r=stick.getBoundingClientRect(),m=r.width*.38,x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,d=Math.hypot(x,y),k=d>m?m/d:1;knob.style.transform=`translate(${x*k}px,${y*k}px)`;keys.left=x<-m*.25;keys.right=x>m*.25;keys.sprint=Math.abs(x)>m*.92}
stick.addEventListener('pointerdown',e=>{e.preventDefault();if(stickId!==null)return;stickId=e.pointerId;stick.setPointerCapture(e.pointerId);moveStick(e)});
stick.addEventListener('pointermove',moveStick);['pointerup','pointercancel','lostpointercapture'].forEach(n=>stick.addEventListener(n,e=>{if(e.pointerId===stickId)resetStick()}));
let mobile=null;
function setDevice(m){if(m===mobile)return;mobile=m;document.body.classList.toggle('mobile',m);let q=1;canvas.width=960*q;canvas.height=540*q;ctx.setTransform(q,0,0,q,0,0);ctx.imageSmoothingEnabled=false;for(let k in cache)delete cache[k];checkTurn()}
function checkTurn(){if(mobile&&innerHeight>innerWidth)pause()}
window.addEventListener('resize',checkTurn);window.addEventListener('touchstart',()=>setDevice(true),{passive:true});
['contextmenu','selectstart','gesturestart','dblclick'].forEach(n=>document.addEventListener(n,e=>e.preventDefault()));
document.addEventListener('touchmove',e=>{if(!e.target.closest('.panel'))e.preventDefault()},{passive:false});
screen.addEventListener('click',e=>{if(mobile&&e.target.closest('[data-level],[data-action="next"],[data-action="restart"]'))document.documentElement.requestFullscreen?.().then(()=>window.screen.orientation?.lock?.('landscape')).catch(()=>{})});
document.querySelectorAll('[data-key]').forEach(b=>{const k=b.dataset.key;function down(e){e.preventDefault();b.setPointerCapture?.(e.pointerId);if(!keys[k])press[k]=true;keys[k]=true;b.classList.add('pressed')}function up(e){e.preventDefault();keys[k]=false;b.classList.remove('pressed')}b.addEventListener('pointerdown',down);b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up);b.addEventListener('lostpointercapture',up)});
function burst(x,y,color,n=10){for(let i=0;i<n;i++)particles.push({x,y,vx:rnd(-160,160),vy:rnd(-200,30),life:rnd(.2,.65),color})}function enemy(boss=false){let x=boss?2250:Math.max(player.x+400,450)+rnd(0,230),hp=boss?210+level*95:35+level*14;enemies.push({x,y:410,vx:0,hp,max:hp,boss,face:-1,cd:rnd(.5,1.4),hit:0,inv:0,colour:boss?'#ffcf7b':levels[level][2],lastHit:-1})}
let fx=[],slow=0,mult=1;
  let streak=0,streakClock=0,combatHits=0,combatKills=0,combatDamage=0,announcement=null;
  function announce(text,color='#ffd45c'){announcement={text,color,time:2.2};}
  function combatRank(){let points=combatHits+combatKills*4+streak*2;return points>=75?'S':points>=45?'A':points>=20?'B':'C';}

function ring(x,y,color,r=20){fx.push({x,y,color,r,life:.35})}
function word(x,y,text,color){particles.push({x,y,vx:0,vy:-200,life:.9,color,text})}
function combat(p,dt){p.chain-=dt;p.buf=press.attack?.18:p.buf-dt;p.blockT=p.blocking?p.blockT+dt:0;
if(p.y<408)p.air=true;else if(p.air){p.air=false;burst(p.x,405,'#c9bda8',8)}
if(p.buf>0&&p.cd<=0){p.buf=0;p.step=p.chain>0?(p.step+1)%3:0;p.chain=.75;let fin=p.step===2;mult=fin?1.8:1;strike(3.7,fin?120:88);p.kick=p.step===1;if(fin){p.cd=.36;ring(p.x+p.face*55,p.y-40,HERO[chosen][4]);shake=.16;word(p.x,p.y-110,'FINISHER',HERO[chosen][4])}if(p.y<408)p.vy=Math.min(p.vy,-110)}
if(keys.attack)p.hold+=dt;else{if(p.hold>.55){p.cd=0;mult=2.8;strike(3.7,165);p.cd=.45;ring(p.x+p.face*60,p.y-40,'#ffffff');ring(p.x+p.face*60,p.y-40,HERO[chosen][4],5);shake=.25;word(p.x,p.y-110,'CHARGED!','#ffffff')}p.hold=0}mult=1}
function perfect(p){slow=.6;p.en=clamp(p.en+25,0,100);ring(p.x,p.y-40,'#7edcff');word(p.x,p.y-110,'PERFECT DODGE','#7edcff');sound(900,.25)}
function counter(p,e){slow=.3;e.cd=1.6;e.hit=.3;e.hp=Math.max(1,e.hp-p.power*7);e.x-=e.face*70;p.inv=.35;shake=.18;ring(p.x+p.face*30,p.y-45,'#ffe45c');word(p.x,p.y-110,'COUNTER!','#ffe45c');sound(1100,.18,'square')}
function drawFx(){for(let f of fx){let r=f.r+(.35-f.life)*260;ctx.fillStyle=f.color;ctx.globalAlpha=clamp(f.life*3,0,1);for(let i=0;i<40;i++){let a=i/40*TAU;ctx.fillRect(Math.round(f.x+Math.cos(a)*r),Math.round(f.y+Math.sin(a)*r*.6),5,5)}}if(player&&player.hold>.15){let k=Math.min(1,player.hold/.55);ctx.globalAlpha=1;ctx.fillStyle=k<1?HERO[chosen][4]:'#fff';for(let i=0;i<16;i++){let a=i/16*TAU+elapsed*5,r=70-((elapsed*90+i*13)%45);ctx.fillRect(player.x+Math.cos(a)*r,player.y-45+Math.sin(a)*r,3+k*4,3+k*4)}}ctx.globalAlpha=1}
let shots=[],talk=null,flash=0;
const FORM=['Normal','Awakened','Legendary'],AURA=['','#8fe8ff','#ffd84a'];
const BOSS=[['The forest belongs to rot now.','Roots, rise!','I am the forest!'],['Kneel before the flame.','Burn brighter!','Ashes! All ashes!'],['Small warm things... freeze.','The ice cracks!','Eternal winter!'],['Intruder detected.','Armor breached.','Overdrive engaged.'],['My king has gone below. You will not follow.','Clones, to me!','I fall for the throne!'],['Your light will feed my crystals.','Shatter!','I am the mountain heart!']];
function say(name,text){talk={name,text,t:3}}
function look(f,hero){if(f.king)return Object.assign(['helm','#171022','#ffd45c','#2a0a3a','#ff1f4a','fire'],{form:2,foe:true,blade:'#a32cff',key:'king'});if(hero){let d=[...HERO[chosen]],form=f.form||0;if(form){d[2]=form>1?'#ffd84a':'#8fe8ff';d[4]=AURA[form];d[1]=shade(d[1],form>1?.28:.12)}let g=G(),m=g.look,a=ARMS[g.arm];if(m.style)d[0]=m.style;if(m.suit)d[1]=m.suit;if(m.trim&&!form)d[2]=m.trim;if(m.hair)d[3]=m.hair;if(m.aura&&!form)d[4]=m.aura;if(a[5])d[5]=a[5];return Object.assign(d,{form,blade:a[4],key:'h'+chosen+form+JSON.stringify(m)+g.arm})}let d=[...FOE[level]],t=f.type||'';if(t==='mage'){d[0]='hat';d[5]='staff';d[1]=shade(d[1],.2)}if(t==='elite'){d[2]='#ffd45c';d[5]='hammer'}return Object.assign(d,{foe:true,key:'e'+level+t})}
function transform(p){let next=p.form+1,need=next===1?50:100,unlock=next===1?2:4;if(next>2)return;if(save.unlocked<unlock){word(p.x,p.y-110,'Clear stage '+(unlock-1)+' to unlock','#ffffff');return}if(p.rage<need){word(p.x,p.y-110,'Need '+need+' spirit','#ffffff');return}p.rage-=need;p.form=next;p.formT=next===1?20:15;p.en=100;p.inv=1.4;slow=1.1;flash=.5;shake=.3;for(let r of[5,40,80])ring(p.x,p.y-45,AURA[next],r);burst(p.x,p.y-45,AURA[next],50);say(heroes[chosen][0],FORM[next]+' form!');sound(180,.7,'sawtooth');sound(720,.9,'triangle')}
function powers(p,dt){flash-=dt;if(talk&&(talk.t-=dt)<=0)talk=null;if(press.transform)transform(p);if(p.form){p.formT-=dt;p.en=clamp(p.en+dt*4*p.form,0,100);if(p.formT<=0){p.form=0;word(p.x,p.y-110,'Form faded','#cccccc')}}
if(press.special&&p.special<=0&&p.en>=35&&p.form){if(p.form===2){flash=.45;slow=.9;shake=.4;word(p.x,p.y-130,'ULTIMATE!',AURA[2]);for(let e of enemies)if(Math.abs(e.x-p.x)<520){let d=p.power*(e.boss?16:30);e.hp-=d;e.hit=.4;ring(e.x,e.y-40,AURA[2]);word(e.x,e.y-90,Math.round(d),AURA[2])}}else shots.push({x:p.x,y:p.y-40,vx:p.face*520,life:1,mine:true,color:HERO[chosen][4],dmg:p.power*9,done:[]})}}
function hurt(p,e,amount){if(p.dodge>0){perfect(p);return}if(e&&p.blocking&&p.face===-e.face&&p.blockT<.22){counter(p,e);return}if(p.inv>0)return;if(p.blocking&&(!e||p.face===-e.face))amount*=.2;p.hp-=amount*(1-p.form*.2);combatDamage+=amount;streak=0;streakClock=0;p.rage=clamp(p.rage+8,0,100);p.inv=.45;shake=.14;burst(p.x,p.y-40,'#ff6b82');sound(100,.16,'sawtooth')}
function react(e,dmg,energy){e.alert=true;let p=player;p.rage=clamp(p.rage+(p.form?2:6),0,100);dmg*=1+p.form*.4;if(!energy&&!e.boss&&e.type!=='mage'&&Math.random()<(e.type==='elite'?.3:.12)){if(e.type==='elite'){e.guard=.4;word(e.x,e.y-110,'BLOCK','#aaccff');return dmg*.2}e.x+=p.face*90;return 0}return dmg}
function bolt(e,dir,y){shots.push({x:e.x,y,vx:dir*260,life:2.5,color:FOE[level][4],dmg:8+level*2})}
function enemyAI(p,dt){for(let e of enemies){e.cd-=dt;e.hit=Math.max(0,e.hit-dt);e.inv=Math.max(0,e.inv-dt);e.guard=Math.max(0,(e.guard||0)-dt);let dist=p.x-e.x,away=Math.abs(dist),dir=Math.sign(dist)||1;e.face=dir;
if(e.hp<=0){if(e.boss){if(e.dying===undefined){e.dying=1.6;slow=1.6;p.inv=9;shots=[];if(!e.king)say(bname(e),'Impossible...')}e.dying-=dt;e.hit=.1;shake=.1;if(Math.random()<.4){burst(e.x+rnd(-40,40),e.y-rnd(0,140),'#ffdf83',14);ring(e.x+rnd(-30,30),e.y-rnd(20,100),'#ffffff')}if(e.dying<=0){if(e.mini||!e.king&&st&&(gm==='story'||gm==='time')){e.gone=true;p.inv=1;save.coins+=40;word(p.x,p.y-120,bname(e)+' down! +40 coins','#ffd45c')}else if(gm==='story'||gm==='time'){enemies=[];finish(true);return true}e.gone=true;p.inv=1}continue}combatKills++;streak++;streakClock=8;if(streak>1&&streak%5===0){save.coins+=5;word(e.x,e.y-130,streak+' STREAK +5 COINS','#ffd45c');announce(streak+' KO STREAK!','#ff9a5c')}burst(e.x,e.y-40,'#ffdf83',24);p.rage=clamp(p.rage+10,0,100);world.kills++;petKill();drops.push({x:e.x,y:380,type:e.type==='elite'||Math.random()<.45?'health':Math.random()<.55?'energy':'coin'});continue}
if(e.boss){let ph=e.hp<e.max*.3?2:e.hp<e.max*(e.king?.65:.6)?1:0;if(ph>(e.phase||0)){e.phase=ph;e.spell=1.5;say(bname(e),e.king?KING[ph]:BOSS[level][ph]);flash=.3;shake=.4;ring(e.x,e.y-70,'#ff4d6d');if(ph===2)for(let s of[-1,1])enemies.push({x:clamp(e.x+s*150,40,W),y:410,hp:30,max:30,face:1,cd:1,hit:0,inv:0,colour:levels[level][2],alert:true,type:''})}
if(e.phase){e.spell=(e.spell??3)-dt;if(e.spell<=0){e.spell=4-e.phase;bolt(e,dir,392);if(e.phase>1){bolt(e,-dir,392);bolt(e,dir,330)}ring(e.x,400,'#ff9c56')}}}
if(e.inv>0||e.type==='dummy')continue;
if(!e.alert){if(away<440)e.alert=true;else{e.home??=e.x;e.x=e.home+Math.sin(elapsed+e.home)*60;continue}}
let speed=e.boss?66+level*8+(e.phase||0)*22:85+level*10;
if(!e.boss&&e.hp<e.max*.25&&!e.fled){e.fled=elapsed+1}
if(e.fled>elapsed){e.x=clamp(e.x-dir*speed*dt,24,W);continue}
if(e.type==='mage'){if(away<170)e.x=clamp(e.x-dir*speed*.6*dt,24,W);else if(away>300)e.x+=dir*speed*dt;if(e.cd<=0&&away<420){e.cd=2.2;bolt(e,dir,370)}continue}
let crowd=!e.boss&&enemies.some(z=>z!==e&&!z.boss&&z.type!=='mage'&&Math.sign(p.x-z.x)===dir&&Math.abs(p.x-z.x)<away-8&&Math.abs(p.x-z.x)<75);
if(away>(crowd?120:55)){e.cd=Math.max(e.cd,.45);e.x+=dir*speed*dt}else if(!crowd&&e.cd<=0){e.cd=e.boss?.8-(e.phase||0)*.12:1.1;hurt(p,e,(e.boss?18:e.type==='elite'?14:9)+level*2)}}
enemies=enemies.filter(e=>(e.hp>0||e.boss)&&!e.gone);
for(let s of shots){s.x+=s.vx*dt;s.life-=dt;if(s.mine){for(let e of enemies)if(!s.done.includes(e)&&Math.abs(e.x-s.x)<40){s.done.push(e);e.hp-=s.dmg;e.hit=.2;e.alert=true;word(e.x,e.y-90,Math.round(s.dmg),s.color)}}else if(Math.abs(p.x-s.x)<22&&Math.abs(p.y-40-s.y)<40){hurt(p,null,s.dmg);s.life=0}}shots=shots.filter(s=>s.life>0);
if(p.hp<=0&&st&&st.lives>0){respawn();return true}if(p.hp<=0){p.hp=0;finish(false);return true}return false}
function drawPowers(){for(let s of shots){glow(ctx,s.x,s.y,s.mine?48:20,s.color+'cc');ctx.fillStyle='#fff';ctx.fillRect(s.x-6,s.y-(s.mine?22:6),12,s.mine?44:12)}let p=player;if(p&&p.form){glow(ctx,p.x,p.y-45,90,AURA[p.form]+'55');ctx.fillStyle=AURA[p.form];for(let i=0;i<14;i++){let y=(elapsed*70+i*23)%110;ctx.fillRect(p.x+Math.sin(i*2.4+elapsed*2)*34,p.y-y,4,8)}if(p.form>1){ctx.font='22px serif';ctx.textAlign='center';for(let i=0;i<5;i++){let a=elapsed*1.8+i*TAU/5;{let x=p.x+Math.cos(a)*62,y=p.y-55+Math.sin(a)*26;poly(ctx,AURA[2],[[x,y-9],[x+6,y],[x,y+9],[x-6,y]])}}}}}
function drawTalk(){if(flash>0){ctx.fillStyle=`rgba(255,255,255,${flash})`;ctx.fillRect(0,0,960,540)}bossBar();if(talk){frame(220,120,520,72);ctx.textAlign='center';ctx.font=FONT(24);ctx.fillStyle='#ffd45c';ctx.fillText(talk.name,480,148);ctx.font=FONT(23);ctx.fillStyle='#fff';ctx.fillText(talk.text.slice(0,Math.ceil((3-talk.t)*45)),480,176)}}
levels.push(['The Crystal Caves','#0f3f55','#7cf3ff','Crystal Colossus']);
let world={props:[],plats:[],rocks:[],kills:0,chests:0,relic:false,met:false,t:2};
const GIVER=['Elder Moss','Smith Brann','Traveler Yuki','Old Guard Pell','Seer Nyx','Miner Tock'];
function newWorld(){let P=(type,x,y=410,hp=1)=>({type,x,y,hp});world={kills:0,chests:0,relic:false,met:false,t:2,rocks:[],plats:[{x:760,y:300,w:130,base:760,amp:0},{x:1650,y:290,w:130,base:1650,amp:140}],props:[P('crate',520),P('crate',950),P('crate',1320),P('crate',2050),P('chest',760,300),P('chest',1980),P('wall',1500,410,3)]}}
const questDone=()=>world.kills>=6&&world.chests>=2&&world.relic;
function loot(o,type){drops.push({x:o.x,y:o.y-30,type})}
function hitProps(range){let p=player;for(let o of world.props){let dx=o.x-p.x;if(o.hp<=0||Math.abs(dx)>range||Math.abs(o.y-p.y)>80||(Math.abs(dx)>20&&Math.sign(dx)!==p.face))continue;o.hp--;burst(o.x,o.y-30,o.type==='wall'?'#b9a4ea':'#d8a860',12);if(o.hp>0){word(o.x,o.y-90,'Crack!','#ffffff');continue}sound(300,.2,'square');
if(o.type==='chest'){world.chests++;G().chests++;save.coins+=25;word(o.x,o.y-90,'+25 coins','#ffd45c');loot(o,'energy');persist()}else if(o.type==='wall'){world.relic=true;save.relics=save.relics||{};let first=!save.relics[level];save.relics[level]=true;if(first){save.coins+=50;save.xp+=150}persist();p.rage=100;say('Secret found!',first?'Ancient relic: +50 coins, +150 XP, full Spirit':'The relic fills your Spirit.');flash=.4;ring(o.x,o.y-50,'#ffd84a');loot(o,'health')}else loot(o,Math.random()<.3?'health':'coin')}}
function updateWorld(p,dt,oldY){for(let m of world.plats){let nx=m.base+Math.sin(elapsed*.9+m.base)*m.amp,dx=nx-m.x;m.x=nx;if(p.vy>=0&&oldY<=m.y+1&&p.y>=m.y&&Math.abs(p.x-nx+dx)<m.w/2){p.y=m.y;p.vy=0;p.jumps=0;p.x+=dx}}
if(!world.met&&Math.abs(p.x-190)<60){world.met=true;say(GIVER[level],'Slay 6 foes, open 2 chests, find the cracked wall!')}
if(level===5){world.t-=dt;if(world.t<=0){world.t=2.4;world.rocks.push({x:p.x+rnd(-90,160),y:40,wait:.8,v:0})}for(let r of world.rocks){if((r.wait-=dt)>0)continue;r.v+=900*dt;r.y+=r.v*dt;if(Math.abs(r.x-p.x)<24&&Math.abs(r.y-(p.y-50))<40){hurt(p,null,12);r.y=999}if(r.y>405){burst(r.x,405,'#8ff6ff',10);r.y=999}}world.rocks=world.rocks.filter(r=>r.y<900)}}
function box(x,y,w,h,c){ctx.fillStyle=INK;ctx.fillRect(x-2,y-2,w+4,h+4);ctx.fillStyle=c;ctx.fillRect(x,y,w,h);ctx.fillStyle='#ffffff33';ctx.fillRect(x,y,w,3);ctx.fillStyle='#00000055';ctx.fillRect(x,y+h-5,w,5)}
function crystal(x,y,h,c){glow(ctx,x,y-h/2,h,c+'55');poly(ctx,c,[[x-h*.18,y],[x-h*.2,y-h*.7],[x,y-h],[x+h*.2,y-h*.65],[x+h*.16,y]]);poly(ctx,'#ffffff66',[[x-h*.2,y-h*.7],[x,y-h],[x-h*.02,y]])}
function drawWorld(){if(level===5){for(let x of[420,1180,2180]){ctx.fillStyle='#4fd8ff44';ctx.fillRect(x,0,46,408);ctx.fillStyle='#d8fbffaa';for(let i=0;i<22;i++)ctx.fillRect(x+(i*17)%42,(i*53+elapsed*260)%400,3,18);glow(ctx,x+23,405,50,'#d8fbff66')}for(let i=0;i<24;i++)crystal(i*113+40,410,26+i*37%50,i%3?'#3fdce8':'#d46bff')}
for(let m of world.plats){box(m.x-m.w/2,m.y,m.w,14,'#6a5a78');ctx.fillStyle=levels[level][2];for(let i=0;i<m.w;i+=10)ctx.fillRect(m.x-m.w/2+i,m.y,6,4)}
for(let o of world.props){let{x,y}=o;if(o.type==='crate'&&o.hp>0){box(x-18,y-36,36,36,'#9a6a3a');box(x-18,y-21,36,6,'#c89455')}if(o.type==='chest'){box(x-22,y-24,44,24,'#8a4a24');box(x-22,o.hp>0?y-36:y-52,44,11,'#a65c2c');box(x-4,y-26,8,10,'#ffd45c');if(o.hp>0)glow(ctx,x,y-22,34,'#ffd45c44')}if(o.type==='wall'&&o.hp>0){box(x-26,y-90,52,90,'#4a4460');for(let i=0;i<8;i++){ctx.fillStyle=i%2?'#1b1530':'#ffd84a';ctx.fillRect(x-8+(i%3)*6,y-84+i*10,5,11)}}}
let g=sprite('npc',['hat','#6b4a2b','#e8c56a','#eeeeee','#7a5230','staff'],'idle',Math.floor(elapsed*2)&1,false);ctx.drawImage(g,138,306,112,112);if(!world.met){ctx.fillStyle='#ffd45c';ctx.fillRect(186,292,8,16);ctx.fillRect(186,312,8,8)}
for(let r of world.rocks){if(r.wait>0){ctx.fillStyle='#ff5366aa';ctx.fillRect(r.x-14,404,28,6)}crystal(r.x,r.y+30,34,'#8ff6ff')}}
function drawQuest(){let story=gm==='story',rows=story?[`Foes  ${Math.min(6,world.kills)}/6`,`Chests  ${world.chests}/2`,`Secret  ${world.relic?1:0}/1`]:[gm==='time'?Math.max(0,Math.ceil(limit()-elapsed))+' seconds':gm==='train'?'Practice freely':'Round  '+run.wave];frame(748,72,194,44+rows.length*24);ctx.textAlign='center';ctx.font=FONT(24);ctx.fillStyle='#ffd45c';ctx.fillText(story?(questDone()?'Quest complete':'Quest'):MODES[gm][0],845,98);ctx.font=FONT(22);ctx.fillStyle='#fff';rows.forEach((s,i)=>ctx.fillText(s,845,124+i*24));ctx.textAlign='left'}
const PETS=[['Baby Fire Dragon','#ff6a35','wing','dmg',0],['Shadow Wolf','#6b4ab0','ear','dmg',150],['Moonlight Fox','#cfd8ff','ear','energy',150],['Electric Bunny','#ffe45c','long','energy',200],['Ice Phoenix','#7de7ff','wing','heal',300],['Magic Cat','#ff9ad5','ear','coins',200],['Tiny Ghost','#eef4ff','none','spirit',150],['Crystal Fairy','#7dffc8','wing','heal',250]];
const PERK={dmg:'hits harder',energy:'restores energy',heal:'heals you',coins:'finds coins',spirit:'fills Spirit'};
const ARMS=[['Starter Weapon','Common',0,1,null,null],['Phantom Daggers','Rare',150,1.12,'#c58bff','daggers'],['Frostbite Staff','Rare',200,1.15,'#8fe8ff','staff'],['Thunderstrike Hammer','Epic',350,1.25,'#ffe45c','hammer'],['Dragonfire Sword','Epic',400,1.28,'#ff6a24','fire'],['Moonlight Scythe','Legendary',650,1.4,'#e8ecff','spear'],['Shadowfang Katana','Legendary',700,1.42,'#9d5cff','daggers'],['Celestial Blade','Mythic',1200,1.65,'#fff2a0','fire']];
const WEAR=[['Vampire Hunter',200,'hat','#3a2230','#c02b45','#d9d2c8'],['Royal Knight',300,'helm','#2d4ea8','#ffd45c','#caa15a'],['Shadow Assassin',300,'hood','#1c1a2e','#ff3b6b','#2a2140'],['Celestial Guardian',500,'long','#e8ecff','#ffd45c','#fff6c8'],['Magical Student',200,'hat','#2f3f7a','#ff9ad5','#7a4a2a'],['Dragon Warrior',450,'horn','#8d2b22','#ffb02e','#2b1a16']];
const DYE=[null,'#d8415a','#3f7fd8','#48a860','#8a4fd0','#e0a020','#e8e8f0','#2a2638'],STYLES=[null,'hood','plume','spiky','long','helm','hat','horn'],PARTS=[['style','Hair / hat'],['hair','Hair color'],['suit','Outfit'],['trim','Armor and cape'],['aura','Aura']];
const TROPHY=[['Monster Hunter','Defeat 100 monsters',300,()=>G().kills>=100],['Treasure Master','Open 50 chests',400,()=>G().chests>=50],['Legendary Warrior','Reach Legendary form',200,()=>G().legend],['Shadow Champion','Beat the Shadow King',500,()=>G().kingSlain],['Best Friend','Raise a companion to level 5',200,()=>Object.values(G().pets).some(p=>petLevel(p)>=5)]];
let tab='pets',sure=0,pet={x:40,y:330,t:1,h:0};
function G(){return save.g=Object.assign({pets:{},pet:-1,arms:{0:1},arm:0,look:{},own:{},kills:0,chests:0,done:{},legend:false},save.g)}
const petLevel=p=>Math.min(10,1+Math.floor(p.xp/10)),gear=()=>{let g=G();return ARMS[g.arm][3]*(1+((g.arms[g.arm]||1)-1)*.06)};
function award(){let g=G();TROPHY.forEach((t,i)=>{if(!g.done[i]&&t[3]()){g.done[i]=1;save.coins+=t[2];say('Trophy: '+t[0],'+'+t[2]+' coins');persist()}})}
function pay(n){if(save.coins<n)return false;save.coins-=n;sound(700,.15);return true}
function petImg(i){let k='pet'+i;if(SPR[k])return SPR[k];let[,col,kind]=PETS[i],e=document.createElement('canvas');e.width=e.height=32;let c=e.getContext('2d'),R=(x,y,w,h,f)=>{c.fillStyle=f;c.fillRect(x,y,w,h)},d=shade(col,-.3);
if(kind==='wing'){R(2,10,8,9,d);R(22,10,8,9,d);R(1,8,4,4,col);R(27,8,4,4,col)}if(kind==='ear'){R(8,4,5,7,col);R(19,4,5,7,col);R(9,6,3,4,'#ffc0d0');R(20,6,3,4,'#ffc0d0')}if(kind==='long'){R(10,0,4,12,col);R(18,0,4,12,col)}
R(8,9,16,13,col);R(7,11,18,9,col);R(10,21,12,7,d);R(10,27,4,3,col);R(18,27,4,3,col);R(23,21,7,3,col);for(let x of[11,18]){R(x,13,3,5,INK);R(x,13,2,2,'#fff')}R(14,19,4,1,INK);R(10,9,9,2,shade(col,.5));
let o=document.createElement('canvas');o.width=o.height=32;let q=o.getContext('2d');for(let[x,y]of[[-1,0],[1,0],[0,-1],[0,1]])q.drawImage(e,x,y);q.globalCompositeOperation='source-in';q.fillStyle=INK;q.fillRect(0,0,32,32);q.globalCompositeOperation='source-over';q.drawImage(e,0,0);return SPR[k]=o}
function petUpdate(p,dt){let g=G(),me=g.pets[g.pet];award();if(p.form===2&&!g.legend){g.legend=true;persist()}let k=Math.min(1,dt*4);pet.x+=(p.x-p.face*55-pet.x)*k;pet.y+=(p.y-85+Math.sin(elapsed*3)*8-pet.y)*k;if(!me)return;let lv=petLevel(me),[,col,,perk]=PETS[g.pet];
for(let d of drops)if(Math.abs(d.x-p.x)<120+lv*15)d.x+=Math.sign(p.x-d.x)*260*dt;
if((pet.t-=dt)<=0){let e=enemies.find(e=>Math.abs(e.x-p.x)<320);if(e){pet.t=2.4-lv*.12;shots.push({x:pet.x,y:e.y-40,vx:Math.sign(e.x-pet.x||1)*430,life:.8,mine:true,color:col,dmg:(perk==='dmg'?9:4)+lv*2,done:[]})}}
if((pet.h-=dt)<=0){pet.h=6;if(perk==='heal')p.hp=Math.min(p.max,p.hp+3+lv);if(perk==='energy')p.en=Math.min(100,p.en+8+lv);if(perk==='spirit')p.rage=Math.min(100,p.rage+4+lv);if(perk==='coins'){save.coins+=1+(lv>>1)}}}
function petKill(){let g=G();g.kills++;if(g.pets[g.pet])g.pets[g.pet].xp++}
function drawPet(){let g=G(),me=g.pets[g.pet];if(!me||!player)return;glow(ctx,pet.x,pet.y,34,PETS[g.pet][1]+'55');ctx.drawImage(petImg(g.pet),pet.x-32,pet.y-32,64,64);ctx.textAlign='center';ctx.font='16px "Pixelify Sans",monospace';ctx.fillStyle='#fff';ctx.fillText(me.name,pet.x,pet.y-36)}
function camp(){mode='camp';let g=G(),B=(label,cmd,off)=>`<button data-c="${cmd}" ${off?'disabled':''}>${label}</button>`,body='';
if(tab==='pets')body=PETS.map((p,i)=>{let me=g.pets[i];return `<div class="card ${g.pet===i?'selected':''}"><img class="avatar" src="${petImg(i).toDataURL()}" alt=""><strong>${p[0]}</strong><small>${PERK[p[3]]}${me?', Lv '+petLevel(me):''}</small>${me?`<input data-name="${i}" maxlength="12" value="${me.name}" aria-label="Companion name">`:''}${B(me?(g.pet===i?'With you':'Take along'):p[4]?p[4]+' coins':'Free',`pet|${i}`,!me&&save.coins<p[4])}</div>`}).join('');
if(tab==='arms')body=ARMS.map((a,i)=>{let lv=g.arms[i],cost=lv*80;return `<div class="card ${g.arm===i?'selected':''}"><strong style="color:${a[4]||'#fff'}">${a[0]}</strong><small>${a[1]}, +${Math.round((a[3]*(1+((lv||1)-1)*.06)-1)*100)}% damage${lv?', Lv '+lv:''}</small>${B(lv?(g.arm===i?'Equipped':'Equip'):a[2]+' coins',`arm|${i}`,!lv&&save.coins<a[2])}${lv&&lv<5?B('Upgrade '+cost,`up|${i}`,save.coins<cost):''}</div>`}).join('');
if(tab==='wear')body=`<div class="card"><img class="avatar" src="${sprite(look({},true).key,look({},true),'idle',0,false).toDataURL()}" alt=""><strong>${heroes[chosen][0]}</strong>${PARTS.map((p,i)=>B(p[1]+'',`dye|${p[0]}`)).join('')}${B('Default look','plain')}</div>`+WEAR.map((w,i)=>`<div class="card"><strong>${w[0]}</strong>${B(g.own[i]?'Wear':w[1]+' coins',`wear|${i}`,!g.own[i]&&save.coins<w[1])}</div>`).join('');
if(tab==='trophy')body=TROPHY.map((t,i)=>`<div class="card ${g.done[i]?'selected':''}"><strong>${t[0]}</strong><small>${t[1]}, ${t[2]} coins</small></div>`).join('');
if(tab==='slots')body=[1,2,3].map(n=>{let s=null;try{s=JSON.parse(localStorage.getItem('sw-save'+(n>1?n:'')))}catch{}return `<div class="card ${slot===n?'selected':''}"><strong>Slot ${n}</strong><small>${s?`Stage ${s.unlocked}, ${s.coins} coins`:'Empty'}</small>${B(slot===n?'Playing':s?'Continue':'New game',`slot|${n}`,slot===n)}${slot===n?B(sure?'Tap again to erase':'Reset progress','wipe'):''}</div>`}).join('');
panel(`<h1>CAMP</h1><p><i class="coin"></i>${save.coins}</p><div class="row">${[['pets','Companions'],['arms','Weapons'],['wear','Wardrobe'],['trophy','Trophies'],['slots','Saves']].map(t=>B(t[1],'tab|'+t[0],tab===t[0])).join('')}</div><div class="cards">${body}</div><div class="row">${btn('BACK','menu','primary')}</div>`)}
actions.camp=()=>{sure=0;award();camp()};
screen.addEventListener('click',ev=>{let b=ev.target.closest('[data-c]');if(!b)return;let[c,v]=b.dataset.c.split('|'),g=G(),i=+v;if(c!=='wipe')sure=0;
if(c==='tab')tab=v;if(c==='pet'){if(!g.pets[i]&&pay(PETS[i][4]))g.pets[i]={name:PETS[i][0].split(' ').pop(),xp:0};if(g.pets[i])g.pet=i}
if(c==='arm'){if(!g.arms[i]&&pay(ARMS[i][2]))g.arms[i]=1;if(g.arms[i])g.arm=i}if(c==='up'&&pay(g.arms[i]*80))g.arms[i]++;
if(c==='dye'){let list=v==='style'?STYLES:DYE;g.look[v]=list[(list.indexOf(g.look[v]??null)+1)%list.length]}if(c==='plain')g.look={};
if(c==='wear'&&(g.own[i]||pay(WEAR[i][1]))){g.own[i]=1;let[,,style,suit,trim,hair]=WEAR[i];g.look={style,suit,trim,hair}}
if(c==='slot'){persist();slot=i;try{localStorage.setItem('sw-slot',slot)}catch{}load();player=null}
if(c==='wipe'){if(sure){save=fresh();sure=0;player=null}else sure=1}
persist();camp()});
screen.addEventListener('input',e=>{let i=e.target.dataset.name;if(i!==undefined){G().pets[i].name=e.target.value.replace(/[<>&"]/g,'');persist()}});
let gm='story',run={wave:0,start:0},beat=0,step=0,vol={mus:.6,sfx:.8};try{Object.assign(vol,JSON.parse(localStorage.getItem('sw-vol')))}catch{}
const MODES={survival:['Survival','Endless waves. A boss every fifth wave.'],rush:['Boss Rush','All six bosses, one after another.'],time:['Time Challenge','Clear a stage before the clock runs out.'],train:['Training','Practice combos and forms on dummies.'],dungeon:['Endless Dungeon','Random rooms that keep getting harder.']};
const limit=()=>420+level*40,dice=n=>Math.floor(Math.random()*n);
function foe(boss,scale,type){enemy(boss);let e=enemies[enemies.length-1];e.alert=true;e.type=type||'';e.hp=e.max=e.max*scale*(type==='elite'?1.8:1);if(boss){e.x=player.x>1900?player.x-450:player.x+450;say(levels[level][3],BOSS[level][0])}else e.x=clamp(e.x+dice(120),40,W)}
function modeSpawn(p){if(gm==='train'){p.hp=p.max;p.en=100;p.rage=100;while(enemies.length<2){foe(false,6,'dummy');enemies[enemies.length-1].x=p.x+130+enemies.length*90}return}
if(enemies.length)return;
if(gm==='rush'){if(run.wave>=levels.length){finish(true);return}level=run.wave++;p.hp=Math.min(p.max,p.hp+p.max*.4);foe(true,1);return}
let w=++run.wave,scale=1+w*.12;
if(gm==='dungeon'){level=dice(levels.length);newWorld();world.props.forEach(o=>{if(o.type!=='chest')o.x+=dice(240)-120});p.x=75;p.y=410;camera=0;shots=[];drops=[];flash=.5;word(p.x+200,250,'Room '+w,'#ffffff')}
p.hp=Math.min(p.max,p.hp+15);if(w%(gm==='dungeon'?6:5)===0){foe(true,scale);return}
for(let i=0;i<Math.min(8,2+w);i++){foe(false,scale,w>2&&i%4===3?'elite':w>1&&i%3===2?'mage':'');enemies[enemies.length-1].x+=i*55}}
function modeEnd(win){mode=win?'win':'lose';touch.classList.add('hidden');let cleared=gm==='rush'?(win?levels.length:run.wave-1):gm==='time'?0:run.wave-1,secs=Math.round(elapsed),coins=gm==='time'?(win?40+level*10:0):Math.max(0,cleared)*12;
save.coins+=coins;save.best=save.best||{};let k=gm==='time'?'time'+level:gm,v=gm==='time'?secs:cleared,old=save.best[k];if(gm!=='time'||win)save.best[k]=old===undefined?v:gm==='time'?Math.min(old,v):Math.max(old,v);persist();if(win)jingle();
panel(`<h1>${win?'VICTORY!':'RUN OVER'}</h1><h2>${MODES[gm][0]}</h2><p>${gm==='time'?(win?'Cleared in '+secs+'s':'Not cleared'):'Cleared: '+cleared}, Best: ${save.best[k]??'-'}${gm==='time'&&save.best[k]?'s':''}, +${coins} coins</p><div class="row">${btn('RETRY','restart','primary')}${btn('MODES','modes')}${btn('MAIN MENU','menu')}</div>`)}
function showModes(){mode='modes';gm='story';let b=save.best||{};panel(`<h1>GAME MODES</h1><div class="cards">${Object.entries(MODES).map(([k,m])=>`<div class="card"><strong>${m[0]}</strong><small>${m[1]}${b[k]!==undefined?' Best: '+b[k]:''}</small>${btn('PLAY',k)}</div>`).join('')}</div><div class="row">${btn('BACK','menu','primary')}</div>`)}
function note(f,d,type,v){if(muted||!audio||v<=0)return;let o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type=type;o.frequency.value=f;g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(v,t+.03);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+d)}
function jingle(){[523,659,784,1047].forEach((f,i)=>setTimeout(()=>note(f,.5,'square',.05*vol.sfx),i*140))}
const SONGS=[[220,[0,3,7,10,7,3,5,3]],[196,[0,1,7,5,8,7,1,0]],[262,[0,7,12,14,12,7,4,7]],[165,[0,0,3,0,6,5,3,1]],[147,[0,3,6,9,8,6,3,2]],[247,[0,4,11,7,14,11,7,4]]];
// "Rise of Legends": original title theme, 160 BPM
let th=0,noise=null;
const bars=s=>s.split('|').map(b=>b.trim().split(' '));
const VERSE=bars('7 - 7 10 12 - 10 7|8 - - 7 5 - 3 .|3 - 5 7 10 - 7 -|5 - - - 2 3 5 .|7 - 7 10 12 - 10 7|8 - - 10 12 - 14 .|15 - 14 12 10 - 7 -|10 - 12 14 15 - 14 12');
const HOOK=bars('15 - 14 12 - 12 14 15|17 - 15 14 - - 10 12|14 - 12 10 - 7 10 12|12 - - - . 7 10 12|15 - 14 12 - 12 15 19|17 - 15 14 - 15 17 -|19 - - 17 15 - 14 15|12 - - - - - . .');
const SONG=[...Array(4).fill(null),...VERSE,...HOOK,...HOOK];
const CHORDS=[0,8,3,10,0,8,3,10,0,8,3,10,8,10,7,0,8,10,0,0,8,10,7,0,8,10,0,0];
function hiss(d,v,hp){if(!noise){noise=audio.createBuffer(1,audio.sampleRate*.3,audio.sampleRate);let a=noise.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1}let s=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain(),t=audio.currentTime;s.buffer=noise;f.type='highpass';f.frequency.value=hp;g.gain.setValueAtTime(Math.max(.001,v),t);g.gain.exponentialRampToValueAtTime(.001,t+d);s.connect(f);f.connect(g);g.connect(audio.destination);s.start(t);s.stop(t+d)}
function kick(v){let o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.frequency.setValueAtTime(150,t);o.frequency.exponentialRampToValueAtTime(42,t+.14);g.gain.setValueAtTime(Math.max(.001,v),t);g.gain.exponentialRampToValueAtTime(.001,t+.16);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+.18)}
function theme(){const E=.1875,m=vol.mus;beat+=E;if(beat<0)beat=E;let n=th++%(SONG.length*8),bar=n>>3,i=n%8,c=CHORDS[bar],intro=bar<4,hook=bar>=12,hz=(s,base=329.63)=>base*2**(s/12),third=[0,10,8,3].includes(c)&&c!==0?4:c===7?3:3;
note(hz(c+[0,third,7,12,7,third,7,12][i]),E*.9,'triangle',(intro?.07:.035)*m);
if(!intro||bar>1)note(hz(c>6?c-12:c,82.41),E*.85,'sawtooth',.06*m);
if(!intro){if(i===0||i===4||hook&&i===3)kick(.3*m);if(i===2||i===6)hiss(.16,.12*m,1500);hiss(.04,(i%2?.05:.025)*m,7000)}else if(bar===3)hiss(.1,(.03+i*.012)*m,1800);
if(hook&&i===0&&bar%8===4)hiss(.3,.1*m,4000);
let line=SONG[bar];if(!line||line[i]==='-'||line[i]==='.')return;let len=1;while(line[i+len]==='-')len++;let f=hz(+line[i]),d=E*len*1.1;
note(f,d,'square',.05*m);note(f*1.004,d,'sawtooth',.03*m);if(hook)note(f/2,d,'triangle',.05*m)}
function tune(dt){if(!music||muted||!audio||(beat-=dt)>0)return;if(mode!=='play'&&mode!=='pause'){theme();return}th=0;let playing=mode==='play',boss=playing&&enemies.some(e=>e.boss),[root,notes]=playing?SONGS[level]:[262,[0,4,7,11,12,11,7,4]];beat=boss?.19:playing?.34:.46;let i=step++%16,f=root*2**(notes[i%8]/12);note(f*(i>7&&i%4===3?2:1),beat*1.6,'triangle',.07*vol.mus);if(i%4===0)note(root/2*2**(notes[(i/4)%8]/12),beat*3.5,boss?'sawtooth':'sine',(boss?.05:.09)*vol.mus)}
function wake(){try{audio=audio||new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume()}catch{}}
['pointerdown','keydown'].forEach(n=>window.addEventListener(n,wake));
actions.modes=showModes;for(let k in MODES)actions[k]=()=>{gm=k;if(k==='time')chooseLevel();else begin(0)};
screen.addEventListener('click',e=>{if(e.target.closest('button'))sound(520,.05)});
screen.addEventListener('input',e=>{let k=e.target.dataset.vol;if(k){vol[k]=+e.target.value;try{localStorage.setItem('sw-vol',JSON.stringify(vol))}catch{}}});
const rawText=ctx.fillText.bind(ctx);ctx.fillText=(t,x,y)=>{ctx.save();ctx.lineJoin='round';ctx.lineWidth=5;ctx.strokeStyle='#120a22';ctx.strokeText(t,x,y);ctx.restore();rawText(t,x,y)};
const FONT=s=>s+'px "Jersey 10","Pixelify Sans",monospace';
function frame(x,y,w,h){ctx.fillStyle='#120a22e6';ctx.fillRect(x,y,w,h);ctx.strokeStyle='#e9b85a';ctx.lineWidth=3;ctx.strokeRect(x+2,y+2,w-4,h-4);ctx.strokeStyle='#6b4a8f';ctx.lineWidth=1;ctx.strokeRect(x+7,y+7,w-14,h-14);ctx.fillStyle='#fff0b8';for(let[a,b]of[[x,y],[x+w,y],[x,y+h],[x+w,y+h]])ctx.fillRect(a-4,b-4,8,8)}
let hudEl=null,face='';
function hudUpdate(p){if(!hudEl){stats.innerHTML=`<div class="hud-card"><img alt=""><div><b></b>${['hp','en','sp'].map(k=>`<div class="bar ${k}"><u></u><i></i><span></span></div>`).join('')}<small></small></div></div>`;hudEl={img:stats.querySelector('img'),name:stats.querySelector('b'),info:stats.querySelector('small'),bars:stats.querySelectorAll('.bar')}}
let d=look(p,true);if(face!==d.key){face=d.key;hudEl.img.src=sprite(d.key,d,'idle',0,false).toDataURL()}
hudEl.name.textContent=heroes[chosen][0]+(p.form?', '+FORM[p.form]+' '+Math.ceil(p.formT)+'s':'');
[[p.hp,p.max,'HP'],[p.en,100,'EN'],[p.rage,100,'SPIRIT']].forEach(([v,m,n],i)=>{let b=hudEl.bars[i],w=clamp(v/m*100,0,100)+'%';b.children[0].style.width=b.children[1].style.width=w;b.children[2].textContent=n+' '+Math.ceil(v)+'/'+m;b.classList.toggle('low',i===0&&v/m<.3);b.classList.toggle('full',i===2&&v>=50)});
hudEl.info.textContent=`Stage ${level+1}    Coins ${save.coins}${p.combo>1?'  '+p.combo+' HIT':''}${checkpoint?'  Checkpoint':''}`}
function bossBar(){let e=enemies.find(e=>e.boss);if(!e)return;let x=300,w=360,k=clamp(e.hp/e.max,0,1);frame(x-14,40,w+28,58);ctx.textAlign='center';ctx.font=FONT(26);ctx.fillStyle='#ffd45c';ctx.fillText(bname(e),480,66);ctx.fillStyle='#3a1020';ctx.fillRect(x,74,w,14);let g=ctx.createLinearGradient(0,74,0,88);g.addColorStop(0,'#ff8a7a');g.addColorStop(1,'#a3123a');ctx.fillStyle=g;ctx.fillRect(x,74,w*k,14);ctx.fillStyle='#120a22';for(let m of[.3,.6])ctx.fillRect(x+w*m,74,3,14)}
const AL=1400;let W=2600,st=null,strikes=[];
const AREAS=[['Forest Gate','Root Swamp','Lost Village','Warden Grove','Old Temple'],['Burning Gate','Lava Road','Ruined Market','Ember Court','Fire Peaks'],['Snow Pass','Frozen Lake','Ice Village','Giant Cliffs','Frost Temple'],['Outer Wall','Blade Halls','Old Laboratory','Sentinel Arena','Watchtower'],['Courtyard','Cursed Crypt','Shadow Camp','Commander Hall','Throne Ruins'],['Crystal Mouth','Deep River','Sunken City','Colossus Chamber','Crystal Bridge','Throne of Shadow']];
const STORY=['Something has poisoned these woods.','The kingdom burned in a single night.','Even the villagers froze where they stood.','An army gathers behind these walls.','The King was here. Find him.','The Shadow King waits far below.'];
const KING=['At last. Kneel before your king.','Now you face the shadow itself!','All light ends here!'];
const bname=e=>e.king?'Shadow King':levels[level][3];
levels[4][3]='Shadow Commander';
function buildStage(){strikes=[];st=null;W=2600;if(gm!=='story'&&gm!=='time')return;let n=level===5?6:5;W=n*AL;st={n,area:0,done:0,live:false,lives:3,t:3,dark:0,fall:[],pits:[]};
let P=(type,x,y=410,hp=1)=>world.props.push({type,x,y,hp}),L=(x,y,w=130,o={})=>world.plats.push({x,y,w,base:x,amp:0,...o});
for(let i=1;i<n;i++){let a=i*AL;if(i===5)break;L(a+260,320);L(a+430,230,110);L(a+900,300,130,{amp:i%2?130:0});P('crate',a+330);P('crate',a+1150);
if(i===1||i===4){for(let x of[a+600,a+1080]){st.pits.push({x,w:150});L(x,330,90,{crumble:true})}}
if(i===2){P('lever',a+430,230);P('lever',a+1200);P('crate',a+700);P('crate',a+750)}
if(i===1)P('chest',a+430,230);if(i===4)P('wall',a+800,410,3)}}
function spawn(x,type,hp=1){enemy(false);let e=enemies[enemies.length-1];e.x=x;e.alert=false;e.type=type;e.hp=e.max=e.max*hp*(type==='elite'?1.8:1);return e}
function boss(x,king){enemy(true);let e=enemies[enemies.length-1];e.x=x;e.alert=true;e.king=king;e.mini=!king&&level===5;e.hp=e.max=king?1500:e.max*1.7;say(bname(e),king?KING[0]:BOSS[level][0]);shake=.6;return e}
function openArea(p){let i=st.area,a=i*AL;st.live=true;say(AREAS[level][i],i===0?STORY[level]:i===2?'Clear the camp and pull both levers.':i===3?'The way is sealed. Win to pass.':'Defeat every enemy to open the gate.');
if(level===5&&i===5){boss(a+950,true);st.dark=2.5;slow=1.5;sound(70,1.4,'sawtooth',.1)}else if(i===3){boss(a+900,false);st.dark=1}else{let c=3+Math.min(i,4)+(level>>1);for(let k=0;k<c;k++)spawn(a+520+k*((AL-640)/c),i>0&&k%4===3?'elite':(i>0||level>1)&&k%3===2?'mage':'',1+i*.1)}}
function respawn(){let p=player;st.lives--;st.live=false;enemies=[];shots=[];strikes=[];p.hp=p.max;p.en=100;p.x=st.area*AL+75;p.y=410;p.vy=0;p.inv=2;flash=.5;say('Checkpoint',st.lives+' retries left')}
function stage(p,dt){let i=st.area,a=i*AL,gate=a+AL;st.dark-=dt;
if(!st.live&&i<st.n&&p.x>a+(i?90:0))openArea(p);
let levers=world.props.some(o=>o.type==='lever'&&o.hp>0&&o.x>a&&o.x<gate);
if(st.live&&!enemies.length&&!levers){if(i===st.n-1){finish(true);return}st.area++;st.live=false;checkpoint=1;p.hp=Math.min(p.max,p.hp+p.max*.35);save.coins+=15;word(p.x,p.y-120,'Gate open! +15 coins','#ffd45c');sound(600,.3);persist()}
else if(!enemies.length&&levers&&(st.t-=dt)<0){st.t=6;word(p.x,p.y-120,'A lever is still up','#ffffff')}
p.x=Math.min(p.x,st.area*AL+AL-24);if(st.live&&(i===3||i===5))p.x=Math.max(p.x,a+30);
for(let h of st.pits)if(p.y>=408&&Math.abs(p.x-h.x)<h.w/2){hurt(p,null,14);p.vy=-430;p.jumps=1}
for(let m of world.plats){if(!m.crumble)continue;if(m.gone){if((m.gone-=dt)<=0){m.gone=0;m.y=330;m.t=0}}else if(Math.abs(p.y-m.y)<2&&Math.abs(p.x-m.x)<m.w/2){m.t=(m.t||0)+dt;if(m.t>.7){m.gone=3;m.y=999;burst(m.x,335,'#bbaa88',16)}}}
for(let e of enemies){if(!e.boss)continue;let ph=e.phase||0;
if(e.king){if(!e.done&&e.hp<e.max*.08){if(!e.last){e.last=true;say('Last Stand','Hold POWER to strike the final blow!');slow=1.5;flash=.4}e.hp=1;e.inv=.2;e.cd=1;if(keys.special){e.done=true;e.hp=0;flash=.9;shake=.8;for(let r of[10,60,120,180])ring(e.x,e.y-90,'#ffd84a',r);burst(e.x,e.y-90,'#d58bff',90);say('Shadow King','The light... it was never gone...');sound(60,1.6,'sawtooth',.12);G().kingSlain=true}continue}
if(ph&&(e.warp=(e.warp??3)-dt)<=0){e.warp=5-ph;burst(e.x,e.y-80,'#d58bff',30);e.x=clamp(p.x+(Math.random()<.5?-110:110),a+60,gate-60);e.cd=.6;if(enemies.length<3){let c=spawn(e.x+160,'',.6);c.alert=true;c.colour='#b04dff'}}
if(ph>1)shake=Math.max(shake,.04)}
if((e.cast=(e.cast??4)-dt)<=0){e.cast=(e.king?4:5)-ph;if(level===3&&!e.king){e.charge=.8;word(e.x,e.y-190,'CHARGE!','#ff6c86')}else if(level===4&&!e.king){burst(e.x,e.y-60,'#d58bff',24);e.x=clamp(p.x-p.face*90,a+60,gate-60);e.cd=.5}else for(let k=-1;k<=1+(e.king&&ph>1?2:0);k++)strikes.push({x:p.x+k*(e.king&&ph>1?130:90),t:.9})}
if(e.charge>0){e.charge-=dt;e.x=clamp(e.x+Math.sign(p.x-e.x)*380*dt,a+60,gate-60)}}
for(let s of strikes){s.t-=dt;if(s.t<=0&&!s.hit){s.hit=true;if(Math.abs(p.x-s.x)<38&&p.y>300)hurt(p,null,14+level*2);burst(s.x,390,levels[level][2],18);sound(140,.15,'square')}}strikes=strikes.filter(s=>s.t>-.35)}
function drawStage(){if(!st)return;let c=levels[level][2];
for(let i=0;i<st.n;i++){let x=i*AL+700;if(x<camera-250||x>camera+1200)continue;if(level===5||level===2){for(let k=0;k<4;k++)crystal(x-120+k*75,410,90+k*31%70,level===5?(k%2?'#d46bff':'#3fdce8'):'#bfeaff')}else{box(x-80,300,160,110,['#5a3d28','#4a2a2a','','#3a3552','#2e1838'][level]);poly(ctx,['#2f6b3a','#8d2b22','','#6b628f','#6a1f4f'][level],[[x-105,300],[x,230],[x+105,300]]);ctx.fillStyle='#ffcf6a';ctx.fillRect(x-48,330,20,26);ctx.fillRect(x+28,330,20,26)}ctx.textAlign='center';ctx.font=FONT(26);ctx.fillStyle='#fff';ctx.fillText(AREAS[level][i],x,200)}
for(let h of st.pits){let col=['#4f7a35','#ff6a24','#4fb8ff','#aab3c5','#8a2fd0','#3fdce8'][level];glow(ctx,h.x,410,h.w*.7,col+'66');ctx.fillStyle=col;ctx.fillRect(h.x-h.w/2,405,h.w,16);for(let k=0;k<h.w;k+=20)ctx.fillRect(h.x-h.w/2+k,398+Math.sin(elapsed*6+k)*4,9,9)}
for(let o of world.props)if(o.type==='lever'){box(o.x-10,o.y-10,20,10,'#777');box(o.x+(o.hp>0?-13:7),o.y-34,7,26,o.hp>0?'#ff5366':'#5dff8a')}
let g=st.area*AL+AL;if(st.area<st.n-1){box(g-8,110,16,300,'#2a1f3d');for(let y=125;y<400;y+=34)crystal(g,y+20,26,c)}
for(let s of strikes){ctx.fillStyle=s.hit?c:'#ff536699';if(s.hit)crystal(s.x,410,110,c);else ctx.fillRect(s.x-34,402,68,8)}}
function drawStageUI(){if(!st)return;let k=enemies.find(e=>e.king);if(k&&(k.phase>1)){ctx.fillStyle='rgba(12,0,24,.28)';ctx.fillRect(0,0,960,540)}if(st.dark>0){ctx.fillStyle=`rgba(0,0,0,${Math.min(.6,st.dark*.4)})`;ctx.fillRect(0,0,960,540)}
let x=330,w=300;ctx.fillStyle='#120a22cc';ctx.fillRect(x-6,8,w+12,22);for(let i=0;i<st.n;i++){ctx.fillStyle=i<st.area?'#5dff8a':i===st.area?'#ffd45c':'#4a3a66';ctx.fillRect(x+i*w/st.n+2,15,w/st.n-4,8)}ctx.fillStyle='#fff';ctx.fillRect(x+w*player.x/W-3,10,6,18);ctx.textAlign='center';ctx.font=FONT(20);ctx.fillText(AREAS[level][Math.min(st.area,st.n-1)]+'  ('+st.lives+' retries)',480,w/7)}
function strike(power,range,energy=0){if(player.cd>0||player.en<energy)return;player.en-=energy;player.cd=energy?.52:.22;attackId++;player.kick=power===5;let dmg=mult*gear()*power*player.power*(1+Math.min(player.combo,5)*.08);sound(energy?650:210,.11,energy?'sawtooth':'triangle');burst(player.x+player.face*30,player.y-35,energy?heroes[chosen][2]:'#fff1ac',energy?25:7);hitProps(range);for(let e of enemies){let dx=e.x-player.x;if(Math.abs(dx)<range&&Math.sign(dx)===player.face&&Math.abs(e.y-player.y)<80){const dmg2=react(e,dmg,energy);e.hp-=dmg2;particles.push({x:e.x,y:e.y-90,vx:rnd(-20,20),vy:-190,life:.7,color:'#fff4a8',text:dmg2?Math.round(dmg2):'DODGE'});shake=Math.max(shake,.07);e.hit=.22;e.x+=player.face*(energy?85:20*mult*mult);burst(e.x,e.y-40,e.colour,12);player.en=clamp(player.en+3,0,100);player.combo++;combatHits++;player.comboTime=2;if(energy&&chosen===3)e.inv=1.5}}}
function update(dt){elapsed+=dt;if(streakClock>0){streakClock-=dt;if(streakClock<=0)streak=0}if(announcement){announcement.time-=dt;if(announcement.time<=0)announcement=null}let p=player;p.cd=Math.max(0,p.cd-dt);p.inv=Math.max(0,p.inv-dt);p.dodge=Math.max(0,p.dodge-dt);p.special=Math.max(0,p.special-dt);p.comboTime-=dt;if(p.comboTime<=0)p.combo=0;p.en=clamp(p.en+dt*4,0,100);p.blocking=!!keys.block;p.vx=((keys.right?1:0)-(keys.left?1:0))*p.speed*(p.dodge?2.4:keys.sprint?1.45:1);if(p.vx)p.face=Math.sign(p.vx);if(press.jump&&p.jumps<2){p.vy=-410;p.jumps++;sound(370,.1)}if(press.dodge&&p.en>=12){p.dodge=.25;p.inv=.3;p.en-=12;sound(420,.08)}combat(p,dt);powers(p,dt);petUpdate(p,dt);if(press.kick)strike(5,104);if(press.special&&p.special<=0&&p.en>=35){p.special=1;strike(13,chosen===5?290:205,35);if(chosen===5)p.x=clamp(p.x+p.face*95,30,W)}press={};p.vy+=980*dt;p.x=clamp(p.x+p.vx*dt,24,W);const oldY=p.y;p.y+=p.vy*dt;if(p.y>=410){p.y=410;p.vy=0;p.jumps=0}updateWorld(p,dt,oldY);if(p.x>1100&&checkpoint===0){checkpoint=1;drops.push({x:1140,y:380,type:'health'})}if(p.x>1800&&checkpoint===1){checkpoint=2;drops.push({x:1850,y:380,type:'energy'})}if(gm==='story'||gm==='time'){stage(p,dt);if(mode!=='play')return}else{modeSpawn(p);if(mode!=='play')return}if(enemyAI(p,dt))return;for(let d of drops){if(Math.abs(p.x-d.x)<35){if(d.type==='health')p.hp=clamp(p.hp+28,0,p.max);else if(d.type==='energy')p.en=clamp(p.en+40,0,100);else save.coins+=3;d.taken=true;sound(750,.1)}}drops=drops.filter(d=>!d.taken);particles.forEach(a=>{a.x+=a.vx*dt;a.y+=a.vy*dt;a.vy+=350*dt;a.life-=dt});particles=particles.filter(a=>a.life>0);fx.forEach(f=>f.life-=dt);fx=fx.filter(f=>f.life>0);camera=clamp(p.x-280,0,W-900);shake=Math.max(0,shake-dt);hudUpdate(p)}
canvas.width=1920;canvas.height=1080;ctx.setTransform(2,0,0,2,0,0);
const TAU=Math.PI*2,cache={};
function shade(hex,k){let n=parseInt(hex.slice(1),16);return '#'+[n>>16,n>>8&255,n&255].map(v=>Math.round(k<0?v*(1+k):v+(255-v)*k).toString(16).padStart(2,'0')).join('')}
function grad(c,x0,y0,x1,y1,...s){let g=c.createLinearGradient(x0,y0,x1,y1);s.forEach((v,i)=>g.addColorStop(i/(s.length-1),v));return g}
function poly(c,fill,pts){c.fillStyle=fill;c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.closePath();c.fill()}
function dot(c,x,y,r,fill){c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,TAU);c.fill()}
function glow(c,x,y,r,color){let g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');dot(c,x,y,r,g)}
function layer(draw){let e=document.createElement('canvas');let q=canvas.width/960;e.width=canvas.width;e.height=canvas.height;let c=e.getContext('2d');c.scale(q,q);draw(c);return e}
function scenery(n){if(cache[n])return cache[n];for(let k in cache)delete cache[k];let s=n*97+13,r=()=>(s=(s*16807)%2147483647)/2147483647;
let [sky,low,sun,far,near]=[['#07182a','#4f8c7a','#e8f6d0','#2d5a5c','#0c2a24'],['#1c0a18','#d8602f','#ffd08a','#6b2c35','#220d14'],['#0a1b38','#8fc4e0','#f4fbff','#56789c','#1d3450'],['#0d0a1c','#5c4a82','#d9cdf5','#372c55','#120d21'],['#11040f','#8c2f62','#ffb3d6','#451a43','#160716'],['#04101c','#1c6f86','#9ff8ff','#174a63','#07202e']][n];
const wrap=f=>{for(let o of[-960,0,960])f(o)};
const ridge=(c,y,a,fill,snow)=>{let p=r()*6,pts=[[0,540]];for(let x=0;x<=960;x+=12)pts.push([x,y+Math.sin(x/960*TAU*2+p)*a+Math.sin(x/960*TAU*7+p*2)*a*.4+r()*7]);pts.push([960,540]);poly(c,fill,pts);if(snow){c.strokeStyle='#eaf7ffaa';c.lineWidth=5;c.beginPath();pts.slice(1,-1).forEach(q=>c.lineTo(q[0],q[1]+2));c.stroke()}};
let back=layer(c=>{c.fillStyle=grad(c,0,0,0,420,sky,low);c.fillRect(0,0,960,540);for(let i=0;i<160;i++)dot(c,r()*960,r()*220,r()*1.1,'#ffffff77');glow(c,730,105,190,sun+'66');dot(c,730,105,38,sun);for(let i=0;i<7;i++)dot(c,710+r()*40,85+r()*40,3+r()*6,'#0000000d');for(let i=0;i<45;i++){let x=r()*960,y=60+r()*200;c.save();c.translate(x,y);c.scale(4,.6);glow(c,0,0,20+r()*18,low+'30');c.restore()}});
let mount=layer(c=>{ridge(c,270,55,grad(c,0,200,0,410,far,low),n==2);ridge(c,325,35,grad(c,0,280,0,430,far,near),n==2);c.fillStyle=grad(c,0,270,0,420,low+'00',low+'99');c.fillRect(0,270,960,170)});
let mid=layer(c=>{const col=shade(far,-.3);for(let i=0;i<(n==0?16:n==2?22:7);i++){let x=i*(n==0?60:n==2?44:137)+r()*40,h=110+r()*130;wrap(o=>{let X=x+o;if(n==0){poly(c,col,[[X-9,420],[X-4,420-h],[X+4,420-h],[X+11,420]]);for(let k=0;k<26;k++)dot(c,X+Math.sin(k*2.4)*k*2,420-h+Math.cos(k*1.7)*28,14+k%5*3,k%3?col:shade(col,.08))}else if(n==2){for(let k=0;k<4;k++){let y=420-h+k*h*.2,w=12+k*9;poly(c,col,[[X,y-22],[X+w,y+24],[X-w,y+24]]);poly(c,'#d8eeffbb',[[X,y-22],[X+w*.45,y+2],[X-w*.4,y]])}}else{let w=44+i%3*12,T=420-h-30;c.fillStyle=grad(c,X,0,X+w,0,shade(col,.12),shade(col,-.4));c.fillRect(X,T,w,h+40);for(let k=0;k<w;k+=16)c.fillRect(X+k,T-10,9,11);if(n==4)poly(c,col,[[X,T],[X+w/2,T-70],[X+w,T]]);for(let y=T+20;y<380;y+=34){c.fillStyle=n==1?'#ffb04c':n==3?'#9fd8ff':'#ff6fb5';c.fillRect(X+w/2-3,y,6,13)}}})}c.fillStyle=grad(c,0,340,0,425,low+'00',low+'77');c.fillRect(0,340,960,85)});
let ground=layer(c=>{c.fillStyle=grad(c,0,404,0,540,shade(far,-.15),shade(near,-.5));c.fillRect(0,404,960,136);for(let i=0;i<150;i++){let x=r()*960,y=414+r()*122,w=4+(y-400)*.18*r();wrap(o=>{c.fillStyle='#00000066';c.beginPath();c.ellipse(x+o+2,y+3,w,w*.38,0,0,TAU);c.fill();c.fillStyle=shade(far,r()*.0-.1);c.beginPath();c.ellipse(x+o,y,w,w*.34,0,0,TAU);c.fill()})}for(let x=0;x<960;x+=3){c.strokeStyle=n==0?shade('#5fae6a',-r()*.5):n==2?'#e4f5ff':shade(far,r()*.3);c.lineWidth=n==2?4:1.5;c.beginPath();c.moveTo(x,412);c.lineTo(x+r()*8-4,412-r()*(n==0?15:6));c.stroke()}c.fillStyle=levels[n][2]+'55';c.fillRect(0,410,960,2)});
let front=layer(c=>{for(let i=0;i<9;i++){let x=i*107+r()*50;wrap(o=>{if(n==0){for(let k=0;k<14;k++){c.strokeStyle='#04130f';c.lineWidth=4;c.beginPath();c.moveTo(x+o,550);c.quadraticCurveTo(x+o+k*5-35,505,x+o+k*11-72,500+r()*30);c.stroke()}}else poly(c,shade(near,-.55),[[x+o-35,545],[x+o-12,510+r()*18],[x+o+9,505+r()*20],[x+o+40,545]])})}});
return cache[n]={back,mount,mid,ground,front,low,sun}}
function limb(a,j,b,w,color){ctx.lineCap='round';ctx.lineJoin='round';for(let [c,k,dx] of[['#080a12',w+3,0],[color,w,0],[shade(color,.3),w*.25,w*.22]]){ctx.strokeStyle=c;ctx.lineWidth=k;ctx.beginPath();ctx.moveTo(a[0]+dx,a[1]);ctx.lineTo(j[0]+dx,j[1]);ctx.lineTo(b[0]+dx,b[1]);ctx.stroke()}}
const SPR={},INK='#140c22';
// hair/hat style, outfit, trim, hair, eyes, weapon
const HERO=[['hood','#3b2463','#9d5cff','#241640','#d58bff','daggers'],['plume','#c7342f','#ffcc48','#ff7a2a','#ffb02e','fire'],['spiky','#2f4f9e','#ffe45c','#ffe45c','#4fd8ff','spear'],['long','#3f86b8','#d9fbff','#eefaff','#38b6ff','staff'],['helm','#4d8a62','#e8c56a','#8b5a2b','#7dffa0','hammer'],['hat','#7a2f8f','#ffb3f4','#f08cff','#ff5fd2','staff']];
const FOE=[['horn','#4f7a35','#c9e265','#7fb04a','#fff15a','claw'],['horn','#8d2b22','#ff9c38','#e0562c','#ffe45c','claw'],['long','#5a86b0','#e8fbff','#bfe6ff','#2ff0ff','claw'],['helm','#4b4768','#b9a4ea','#77739a','#ff4d6d','hammer'],['hood','#3a1538','#ff5fae','#1d0a22','#ff2f7a','daggers'],['spiky','#1f7f8f','#8ff6ff','#6ff0ff','#ff5fe0','claw']];
function makeSprite(d,pose,n,blink){let[style,suit,trim,hair,eye,wpn]=d,e=document.createElement('canvas');e.width=e.height=56;let c=e.getContext('2d');
const R=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x+4,y+8,w,h)};
let run=pose==='run',hit=pose==='attack',b=run?n%2:pose==='idle'?n:0,step=run?[4,0,-4,0][n]:0,lit=shade(suit,.3),dk=shade(suit,-.35),skin=d.foe?shade(hair,.25):'#ffd5b0';
R(9-(run?3:0),26+b,9,12,shade(trim,-.45));R(7-(run?4:0),32+b,5,8,shade(trim,-.55));
let leg=(x,y,col)=>{R(x,35,4,y-35,col);R(x,y,6,3,'#4a2c24');R(x+1,y,4,1,'#8a5a40')};
leg(17-step,pose==='jump'?38:41,dk);if(pose==='kick'){R(22,35,13,4,suit);R(33,34,5,6,'#4a2c24')}else leg(23+step,pose==='jump'?39:41,suit);
R(15,27+b,15,10,suit);R(15,27+b,4,10,dk);R(27,28+b,3,8,lit);R(15,34+b,15,2,trim);R(21,28+b,4,5,trim);R(22,29+b,2,2,'#fff');
let y=7+b;R(12,y+3,21,17,INK);R(13,y+4,19,16,skin);R(13,y+17,19,3,shade(skin,-.15));
for(let x of[18,26]){if(blink)R(x,y+14,4,1,INK);else{R(x,y+10,4,7,INK);R(x+1,y+12,3,4,eye);R(x+1,y+11,2,2,'#fff')}}
R(16,y+17,2,1,'#ff8f8f');R(30,y+17,2,1,'#ff8f8f');R(23,y+18,3,1,'#8c3b46');
R(11,y+2,23,7,hair);R(13,y,19,3,hair);R(11,y+9,4,8,hair);R(15,y+9,5,2,hair);R(27,y+9,3,1,hair);R(17,y+1,9,2,shade(hair,.35));
if(style==='hood'){R(11,y+2,23,6,suit);R(14,y-1,17,4,suit);R(9,y+6,5,14,suit);R(13,y+17,20,4,dk);R(12,y+7,21,2,trim)}
if(style==='spiky')for(let x of[11,17,23,29]){R(x,y-3,4,5,hair);R(x+1,y-6,2,3,hair)}
if(style==='long'){R(8,y+6,6,22,hair);R(10,y+26,5,4,shade(hair,-.2));R(14,y+6,18,2,trim)}
if(style==='plume'||style==='helm'){R(11,y+1,23,7,suit);R(14,y-1,17,3,lit);R(11,y+7,23,2,trim);R(11,y+9,4,9,suit);if(style==='plume'){R(15,y-6,9,6,hair);R(9,y-4,8,6,hair);R(12,y-3,5,3,'#ffd25a')}else{R(9,y-3,4,7,trim);R(32,y-3,4,7,trim)}}
if(style==='hat'){R(6,y+4,33,4,suit);R(13,y-2,19,6,suit);R(12,y-6,12,5,suit);R(8,y-8,7,4,suit);R(13,y+2,19,2,trim)}
if(style==='horn')for(let[x,s]of[[10,-1],[31,1]]){R(x,y-2,4,6,'#f3e2b0');R(x+s*2,y-6,2,5,'#f3e2b0')}
let hx=hit?36:pose==='block'?31:30,hy=(hit?29:pose==='block'?26:33)+b;
R(12,28+b,4,7,dk);R(12,34+b,4,3,skin);R(27,28+b,hx-27,4,lit);R(hx-1,hy-2,5,5,skin);
let blade=(col,len,wide)=>{col=d.blade||col;if(hit&&n){R(hx+3,hy-1,len,wide,col);R(hx+4,hy,len-2,1,'#fff')}else{R(hx+1,hy-len,wide,len,col);R(hx+2,hy-len,1,len-2,'#fff')}R(hx,hy-2,5,2,'#e8b84a')};
if(wpn==='daggers'){blade('#b56bff',12,3);R(6,33+b,8,3,'#b56bff');R(7,34+b,6,1,'#fff')}
if(wpn==='fire'){blade('#ff8a24',18,4);for(let i=0;i<5;i++)R(hit&&n?hx+4+i*3:hx+(n+i)%2*5,hit&&n?hy-4-(i+n)%3:hy-5-i*3,2,3,'#ffd93d')}
if(wpn==='spear'){blade('#c9d3e8',20,2);R(hit&&n?46:hx,hit&&n?hy-3:hy-24,4,6,'#ffe45c')}
if(wpn==='staff'){R(hx+2,hy-17,2,24,'#8a5a3a');R(hx,hy-22,6,6,eye);R(hx+1,hy-21,2,2,'#fff')}
if(wpn==='hammer'){R(hx+2,hy-13,2,18,'#8a5a3a');R(hx-2,hy-19,11,8,'#aab3c5');R(hx-2,hy-19,11,2,'#eef2ff')}
if(wpn==='claw')for(let i=0;i<3;i++)R(hx+4,hy-2+i*3,hit?7:3,1,'#fff');
if(d.form){for(let x of[9,29]){R(x,26+b,8,5,trim);R(x+2,24+b,4,3,'#fff')}R(17,y-3,11,2,trim);for(let x of[17,22,26])R(x,y-6,2,4,trim)}
if(d.form>1)for(let i=0;i<5;i++){R(8-i*2,18+i*4+b,4,9,i%2?'#fff3b0':trim);R(33+i*2,18+i*4+b,4,9,i%2?'#fff3b0':trim)}
return refine(e,{eye,hair,trim,style,y:7+b,blink})}
function refine(src,o){let W=112,a=src.getContext('2d').getImageData(0,0,56,56).data,A=new Uint32Array(a.buffer),P=(x,y)=>x<0||y<0||x>55||y>55?0:A[y*56+x];
let big=document.createElement('canvas');big.width=big.height=W;let g=big.getContext('2d'),img=g.createImageData(W,W),B=new Uint32Array(img.data.buffer);
for(let y=0;y<56;y++)for(let x=0;x<56;x++){let p=P(x,y),u=P(x,y-1),d=P(x,y+1),l=P(x-1,y),r=P(x+1,y),q=[p,p,p,p];
if(u!==d&&l!==r){if(l===u)q[0]=l;if(u===r)q[1]=r;if(l===d)q[2]=l;if(d===r)q[3]=r}
q.forEach((v,i)=>B[(y*2+(i>>1))*W+x*2+(i&1)]=v)}
const D=img.data,copy=D.slice(),on=(x,y)=>x>=0&&y>=0&&x<W&&y<W&&copy[(y*W+x)*4+3]>0;
for(let y=0;y<W;y++)for(let x=0;x<W;x++){if(!on(x,y))continue;let i=(y*W+x)*4,k=1.06-y/W*.16;if(!on(x,y-2)||!on(x-2,y))k+=.3;else if(!on(x,y+2)||!on(x+2,y))k-=.28;else if((x+y)%4==0&&y>60)k-=.07;for(let j=0;j<3;j++)D[i+j]=Math.min(255,copy[i+j]*k)}
g.putImageData(img,0,0);
const R=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)},Y=(o.y+8)*2;
if(!o.blink)for(let x of[44,60]){R(x,Y+20,8,14,INK);R(x+1,Y+23,6,10,o.eye);R(x+2,Y+28,4,4,shade(o.eye,.5));R(x+2,Y+23,3,4,'#fff');R(x+5,Y+30,1,2,'#fff');R(x-1,Y+19,10,1,INK)}
R(40,Y+34,5,2,'#ff9a9a');R(68,Y+34,5,2,'#ff9a9a');
if(o.style!=='helm'&&o.style!=='hat')for(let i=0;i<7;i++)R(36+i*5,Y+6+(i%3)*2,1,7,shade(o.hair,.45));
for(let x of[42,50,58,66])R(x,Y+53,2,2,shade(o.trim,.4));
let out=document.createElement('canvas');out.width=out.height=W;let c=out.getContext('2d');for(let[x,y]of[[-1,0],[1,0],[0,-1],[0,1]])c.drawImage(big,x,y);c.globalCompositeOperation='source-in';c.fillStyle=INK;c.fillRect(0,0,W,W);c.globalCompositeOperation='source-over';c.drawImage(big,0,0);return out}
function sprite(key,d,pose,n,blink){let k=[key,pose,n,blink].join();return SPR[k]||(SPR[k]=makeSprite(d,pose,n,blink))}
function figure(f,color,boss,hero){let moving=Math.abs(f.x-(f.px??f.x))>.4;f.px=f.x;let act=hero?f.cd>0:f.cd>(boss?.4:.85);
let pose=act?(hero&&f.kick?'kick':'attack'):hero&&f.blocking?'block':f.y<408&&f.vy!==0?'jump':moving?'run':'idle';
let n=pose==='run'?Math.floor(f.x/18)&3:pose==='attack'?(f.cd<(hero?.17:1)?1:0):pose==='idle'?Math.floor(elapsed*2.5)&1:0,blink=pose==='idle'&&elapsed%3<.12;
let d=look(f,hero),img=sprite(d.key,d,pose,n,blink),s=f.king?5:boss?4:2,x=Math.round(f.x/2)*2,y=Math.round(f.y/2)*2;
ctx.save();ctx.fillStyle='#0008';ctx.fillRect(x-11*s,408,22*s,3*s);glow(ctx,x,y-22*s,(boss?40:28)*s,d[4]+'38');
if(boss&&!f.king){ctx.fillStyle='#ffd45c';for(let i=0;i<3;i++)ctx.fillRect(x-24+i*20,y-184+(i==1?-8:0),8,16);ctx.fillRect(x-24,y-172,48,8)}
if(hero){f.trail=(f.dodge>0||keys.sprint&&moving)?[...f.trail,[x,y]].slice(-6):f.trail.slice(1);f.trail.forEach(([a,b],i)=>{ctx.globalAlpha=.07*(i+1);ctx.drawImage(img,a-26*s,b-52*s,56*s,56*s)});ctx.globalAlpha=1}ctx.translate(x,y);ctx.scale(f.face||1,1);if(f.hit)ctx.filter='brightness(2.4)';ctx.imageSmoothingEnabled=false;ctx.drawImage(img,-26*s,-52*s,56*s,56*s);ctx.filter='none';
if(hero&&act){ctx.globalCompositeOperation='lighter';for(let i=0;i<14;i++){let a=-1.2+i*.17,r=f.cd>.25?90:52;ctx.fillStyle=d[4]+(i>9?'ee':'77');ctx.fillRect(Math.cos(a)*r,-36+Math.sin(a)*r*.8,8,8)}if(f.cd>.25)glow(ctx,50,-36,90,d[4]+'aa')}
ctx.restore()}
function portrait(i){return sprite('h'+i,HERO[i],'idle',0,false).toDataURL()}
function scroll(img,par){let x=-((camera*par)%960);ctx.drawImage(img,x,0,960,540);ctx.drawImage(img,x+960,0,960,540)}
function render(){let s=scenery(level),n=level,t=elapsed;ctx.save();ctx.drawImage(s.back,0,0,960,540);if(shake)ctx.translate(rnd(-5,5),rnd(-3,3));scroll(s.mount,.12);scroll(s.mid,.38);
ctx.globalCompositeOperation='lighter';for(let i=0;i<5;i++){let x=420+i*130-camera*.08%130;poly(ctx,s.sun+'09',[[730,100],[x-260,430],[x-200,430]])}ctx.globalCompositeOperation='source-over';
scroll(s.ground,1);ctx.save();ctx.translate(-camera,0);drawWorld();drawStage();
for(let d of drops){let c=d.type==='health'?'#ff6780':d.type==='energy'?'#79e7ff':'#ffd36b',y=d.y+Math.sin(t*5)*6;glow(ctx,d.x,y,28,c+'99');poly(ctx,c,[[d.x,y-13],[d.x+9,y],[d.x,y+13],[d.x-9,y]]);poly(ctx,'#ffffffaa',[[d.x,y-13],[d.x,y],[d.x-9,y]])}
for(let e of enemies){figure(e,e.colour,e.boss,false);if(e.cd<.4&&player&&Math.abs(player.x-e.x)<75){ctx.fillStyle='#ffe45c';let q=e.y-(e.boss?225:145);ctx.fillRect(e.x-4,q,8,14);ctx.fillRect(e.x-4,q+18,8,7)}let w=e.boss?96:44,y=e.y-(e.boss?196:122);if(!e.boss){ctx.fillStyle='#120a22';ctx.fillRect(e.x-w/2-3,y-3,w+6,12);ctx.fillStyle=e.type==='elite'?'#ffd45c':'#ff4d6d';ctx.fillRect(e.x-w/2,y,w*clamp(e.hp/e.max,0,1),6);ctx.fillStyle='#fff6';ctx.fillRect(e.x-w/2,y,w*clamp(e.hp/e.max,0,1),2)}if(0){ctx.fillStyle='#fff';ctx.textAlign='center';ctx.font='bold 24px "Pixelify Sans",monospace';ctx.fillText(levels[n][3],e.x,y-9)}}
if(player){figure(player,player.colour,false,true);if(player.blocking){ctx.strokeStyle='#a5e8ffbb';ctx.lineWidth=4;ctx.beginPath();ctx.arc(player.x,player.y-50,54,0,TAU);ctx.stroke()}}
ctx.globalCompositeOperation='lighter';for(let a of particles){ctx.globalAlpha=clamp(a.life*2,0,1);if(a.text){ctx.font=FONT(Math.round(32+Math.max(0,a.life-.5)*70));ctx.fillStyle=a.color;ctx.fillText(a.text,a.x,a.y);continue}glow(ctx,a.x,a.y,8,a.color.slice(0,7)+'cc')}ctx.globalAlpha=1;drawFx();drawPowers();drawPet();ctx.restore();
for(let i=0;i<60;i++){let v=n==2?45:n==1?-35:n==3?260:-8,x=((i*173+Math.sin(t+i)*30-camera*.5)%960+960)%960,y=((i*97+t*v*(1+i%3*.3))%540+540)%540;if(n==3){ctx.fillStyle='#bcd0ff44';ctx.fillRect(x,y,1,14)}else glow(ctx,x,y,n==2?3:5,['#d8ff7ecc','#ff8a30dd','#ffffffee','','#ff6ac0cc','#8ff6ffcc'][n])}
ctx.globalCompositeOperation='source-over';scroll(s.front,1.25);let v=ctx.createRadialGradient(480,270,220,480,270,600);v.addColorStop(0,'#0000');v.addColorStop(1,'#000b');ctx.fillStyle=v;ctx.fillRect(-8,-8,976,556);ctx.fillStyle='#ffffffcc';ctx.font=FONT(30);ctx.textAlign='left';ctx.fillText(levels[n][0],20,520);drawQuest();drawTalk();drawStageUI();drawArcadeOverlay();ctx.restore()}
function titleArt(t){let s=scenery(4);ctx.drawImage(s.back,0,0,960,540);ctx.drawImage(s.mount,0,0,960,540);
glow(ctx,730,200,260,'#ff5fae44');const dark='#1a0a26',B=(x,y,w,h)=>{ctx.fillStyle=dark;ctx.fillRect(x,y,w,h)};
B(620,230,220,180);for(let[x,y,w]of[[590,190,50],[695,135,70],[820,175,54]]){B(x,y,w,410-y);poly(ctx,'#32123f',[[x-9,y],[x+w/2,y-72],[x+w+9,y]]);for(let k=0;k<3;k++){ctx.fillStyle=Math.sin(t*3+x+k)>-.6?'#ffcf6a':'#b0703a';ctx.fillRect(x+w/2-4,y+22+k*44,8,16)}}
for(let x=620;x<840;x+=24)B(x,218,14,14);ctx.drawImage(s.ground,0,0,960,540);
[[4,590,398],[5,860,398],[2,725,388],[3,515,462],[1,875,462],[0,695,476]].forEach(([i,x,y],n)=>{let size=n>2?224:168,k=size/112,bob=Math.floor(t*2.5+n)&1;ctx.fillStyle='#0008';ctx.fillRect(x-22*k,y-3,44*k,6);glow(ctx,x,y-40*k,48*k,HERO[i][4]+'55');ctx.save();ctx.translate(x,y);if(i===1||i===5)ctx.scale(-1,1);ctx.drawImage(sprite('h'+i,HERO[i],'idle',bob,false),-52*k,-104*k,size,size);ctx.restore()});
for(let i=0;i<50;i++){ctx.fillStyle=i%2?'#ffb45c':'#d58bff';ctx.fillRect((i*193+Math.sin(t+i)*24)%960,540-(i*71+t*(18+i%5*9))%540,4,4)}
ctx.drawImage(s.front,0,0,960,540)}
function loop(t){let dt=Math.min(.033,(t-last)/1000||0);last=t;tune(dt);pollGamepad();if(mode==='play'){update(slow>0?dt*.35:dt);slow-=dt}if(mode==='play'||mode==='pause'||mode==='win'||mode==='lose')render();else if(mode==='menu')titleArt(t/1000);else{ctx.fillStyle='#10152d';ctx.fillRect(0,0,960,540);for(let i=0;i<70;i++){ctx.fillStyle=`rgba(180,160,255,${.1+(i%5)*.07})`;ctx.fillRect((i*137)%960,(i*89)%540,3,3)}}requestAnimationFrame(loop)}setDevice(matchMedia('(pointer: coarse)').matches);showMenu();requestAnimationFrame(loop);

function drawArcadeOverlay(){if(!announcement)return;ctx.save();ctx.textAlign='center';ctx.globalAlpha=clamp(announcement.time*2,0,1);ctx.font=FONT(38);ctx.fillStyle=announcement.color;ctx.fillText(announcement.text,480,222);ctx.restore()}
