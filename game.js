const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');
const statsPanel = document.getElementById('statsPanel');
const envPanel = document.getElementById('envPanel');
const logPanel = document.getElementById('logPanel');
const travelControls = document.getElementById('travelControls');
const combatControls = document.getElementById('combatControls');

const state = {
  dist: 0,
  goal: 2000,
  speed: 0,
  time: 7.0,           // 0..24 horas
  rain: 0.25,          // 0..1
  mud: 0.2,            // 0..1
  cargoWeight: 65,     // kg
  wheelWear: 0,        // 0..100
  stamina: 100,        // 0..100
  hp: 100,             // 0..100
  hunger: 10,          // 0..100
  hygiene: 90,         // 0..100 (baja con barro/sangre)
  blade: 85,           // 0..100 (filo)
  bleeding: false,
  limp: false,
  visorClosed: false,
  inCombat: false,
  enemy: null,
  keys: {},
  gameOver: false,
  victory: false,
  logs: ['Partes al amanecer rumbo al molino de Valdoria. Mantén el eje y el filo listos.']
};

function addLog(msg) {
  state.logs.unshift(msg);
  if (state.logs.length > 3) state.logs.pop();
  logPanel.innerHTML = state.logs.map((l, i) => i === 0 ? `<b style="color:#e3dbc8">${l}</b>` : l).join('<br>');
}

function toggleCombat(active, enemy = null) {
  state.inCombat = active;
  state.enemy = enemy;
  travelControls.classList.toggle('hidden', active);
  combatControls.classList.toggle('hidden', !active);
}

// Eventos de teclado
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  state.keys[k] = true;
  if (k === 'v') {
    state.visorClosed = !state.visorClosed;
    addLog(state.visorClosed ? 'Bajas la celada del yelmo: menos visión, mejor protección.' : 'Abres la celada: recuperas visión periférica.');
  }
  if (state.inCombat) {
    if (k === '1') combatAction('up');
    if (k === '2') combatAction('left');
    if (k === '3') combatAction('right');
    if (k === '4') combatAction('thrust');
    if (k === '5') combatAction('parry');
    if (k === 'f') combatAction('flee');
  }
});
addEventListener('keyup', (e) => state.keys[e.key.toLowerCase()] = false);

// Botones de viaje
let holdAdvance = false;
let holdBrake = false;
const btnAdv = document.getElementById('btnAdvance');
btnAdv.addEventListener('mousedown', () => holdAdvance = true);
btnAdv.addEventListener('mouseup', () => holdAdvance = false);
btnAdv.addEventListener('mouseleave', () => holdAdvance = false);
btnAdv.addEventListener('touchstart', (e) => { e.preventDefault(); holdAdvance = true; });
btnAdv.addEventListener('touchend', () => holdAdvance = false);

const btnBrk = document.getElementById('btnBrake');
btnBrk.addEventListener('mousedown', () => holdBrake = true);
btnBrk.addEventListener('mouseup', () => holdBrake = false);
btnBrk.addEventListener('mouseleave', () => holdBrake = false);

document.getElementById('btnVisor').onclick = () => {
  state.visorClosed = !state.visorClosed;
  addLog(state.visorClosed ? 'Celada cerrada.' : 'Celada abierta.');
};

document.getElementById('btnSharpen').onclick = () => {
  if (state.inCombat || state.gameOver) return;
  state.blade = Math.min(100, state.blade + 25);
  state.stamina = Math.max(0, state.stamina - 8);
  state.time = (state.time + 0.25) % 24;
  addLog('Afilas la hoja con piedra húmeda (+25% filo).');
};

document.getElementById('btnRepair').onclick = () => {
  if (state.inCombat || state.gameOver) return;
  state.wheelWear = Math.max(0, state.wheelWear - 35);
  state.stamina = Math.max(0, state.stamina - 15);
  state.hygiene = Math.max(0, state.hygiene - 10);
  state.time = (state.time + 0.4) % 24;
  addLog('Refuerzas la llanta y engrasas el eje del carro.');
};

document.getElementById('btnBandage').onclick = () => {
  if (!state.bleeding) { addLog('No tienes hemorragias activas.'); return; }
  state.bleeding = false;
  state.hp = Math.min(100, state.hp + 10);
  addLog('Limpia y vendas la herida. El sangrado se detiene.');
};

document.getElementById('btnRest').onclick = () => {
  if (state.inCombat || state.gameOver) return;
  state.stamina = 100;
  state.hunger = Math.max(0, state.hunger - 12);
  state.time = (state.time + 2.0) % 24;
  state.hp = Math.min(100, state.hp + 8);
  addLog('Descansas junto al carro. Recuperas vigor y el día avanza.');
};

// Botones de combate
combatControls.querySelectorAll('button').forEach((btn) => {
  btn.onclick = () => combatAction(btn.dataset.act);
});

function spawnAmbush() {
  const dirs = ['up', 'left', 'right', 'thrust'];
  toggleCombat(true, {
    name: 'Desertor hambriento',
    hp: 60 + Math.floor(Math.random() * 25),
    intent: dirs[Math.floor(Math.random() * dirs.length)]
  });
  addLog(`¡Emboscada! Un ${state.enemy.name} bloquea el camino. Prepara tu ángulo.`);
}

function dirLabel(d) {
  return { up: 'Arriba', left: 'Izquierda', right: 'Derecha', thrust: 'Estocada' }[d] || d;
}

function combatAction(act) {
  if (!state.inCombat || !state.enemy) return;
  const dirs = ['up', 'left', 'right', 'thrust'];

  if (act === 'flee') {
    if (state.limp) {
      addLog('Tu cojera te impide huir. Debes pelear.');
      return;
    }
    state.stamina = Math.max(0, state.stamina - 30);
    state.cargoWeight = Math.max(30, state.cargoWeight - 10);
    toggleCombat(false);
    addLog('Cortas carga y escapas por el lodo (-10 kg de mercancía).');
    return;
  }

  if (state.stamina < 10) {
    addLog('Estás sin aliento: tu golpe es débil.');
  }

  const sharpness = 0.55 + (state.blade / 200);
  const dmgPlayer = Math.round((14 + Math.random() * 10) * sharpness * (state.visorClosed ? 0.92 : 1));
  const enemyDmg = Math.round((10 + Math.random() * 12) * (state.visorClosed ? 0.65 : 1));

  if (act === 'parry') {
    state.stamina = Math.max(0, state.stamina - 10);
    addLog(`Parada firme contra ${dirLabel(state.enemy.intent)}. Desvías el acero y recuperas iniciativa.`);
  } else {
    state.stamina = Math.max(0, state.stamina - 16);
    state.blade = Math.max(10, state.blade - 4);
    state.hygiene = Math.max(0, state.hygiene - 4);
    const hitBonus = act === state.enemy.intent ? 0.7 : 1.15; // Choque si coincide
    const dealt = Math.round(dmgPlayer * hitBonus);
    state.enemy.hp -= dealt;

    if (state.enemy.hp <= 0) {
      addLog(`Abates al ${state.enemy.name} con un golpe de ${dirLabel(act)}. El camino queda libre.`);
      toggleCombat(false);
      return;
    }

    // Contraataque enemigo
    state.hp = Math.max(0, state.hp - enemyDmg);
    if (Math.random() < 0.25) state.bleeding = true;
    if (Math.random() < 0.12) state.limp = true;
    addLog(`Haces ${dealt} de daño. Él responde por ${dirLabel(state.enemy.intent)} (-${enemyDmg} PV).`);
  }

  state.enemy.intent = dirs[Math.floor(Math.random() * dirs.length)];
  if (state.hp <= 0) {
    state.gameOver = true;
    toggleCombat(false);
    addLog('Has caído en el camino de Valdoria. Recarga para intentarlo de nuevo.');
  }
}

let ambushCooldown = 380;

function update(dt) {
  if (state.gameOver || state.victory) return;

  // Ciclo día/noche y clima
  state.time = (state.time + dt * 0.08) % 24;
  state.rain = 0.2 + 0.35 * Math.sin(state.dist * 0.004 + state.time * 0.4);
  state.rain = Math.max(0, Math.min(1, state.rain));
  state.mud = Math.max(0.1, Math.min(1, 0.2 + state.rain * 0.75));

  if (state.bleeding) {
    state.hp = Math.max(0, state.hp - 1.1 * dt);
    if (state.hp <= 0) {
      state.gameOver = true;
      addLog('Te desangraste junto al carro.');
    }
  }

  if (state.inCombat) {
    state.stamina = Math.min(100, state.stamina + 4 * dt);
    return;
  }

  const accel = state.keys['w'] || state.keys['arrowup'] || holdAdvance;
  const brake = state.keys['s'] || state.keys['arrowdown'] || holdBrake;

  const weightPenalty = 1 - state.cargoWeight / 240;
  const wearPenalty = 1 - state.wheelWear / 150;
  const limpPenalty = state.limp ? 0.7 : 1;

  if (accel && state.stamina > 3) {
    state.speed += 95 * weightPenalty * wearPenalty * limpPenalty * dt;
    state.stamina = Math.max(0, state.stamina - (10 + state.mud * 14) * dt);
    state.hunger = Math.min(100, state.hunger + 0.6 * dt);
    state.hygiene = Math.max(0, state.hygiene - (0.3 + state.mud * 0.6) * dt);
  } else {
    state.stamina = Math.min(100, state.stamina + 11 * dt);
  }

  if (brake) state.speed = Math.max(0, state.speed - 170 * dt);

  state.speed *= Math.pow(0.32 + state.mud * 0.35, dt);
  const moved = state.speed * dt;
  state.dist += moved;
  state.wheelWear = Math.min(100, state.wheelWear + moved * (0.015 + state.mud * 0.032));

  ambushCooldown -= moved;
  if (ambushCooldown <= 0 && state.dist > 150 && state.dist < state.goal - 120) {
    ambushCooldown = 420 + Math.random() * 320;
    state.speed = 0;
    spawnAmbush();
  }

  if (state.wheelWear >= 100) {
    state.gameOver = true;
    addLog('El eje del carro se ha partido. Quedas varado en el barro.');
  }

  if (state.dist >= state.goal) {
    state.victory = true;
    addLog('¡Has llegado al molino de Valdoria! Entregas la carga con vida.');
  }
}

function draw() {
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Luz según hora del día
  const daylight = Math.max(0.18, Math.sin(((state.time - 6) / 12) * Math.PI));
  const skyR = Math.round(28 + 38 * daylight);
  const skyG = Math.round(28 + 36 * daylight);
  const skyB = Math.round(30 + 30 * daylight);
  ctx.fillStyle = `rgb(${skyR},${skyG},${skyB})`;
  ctx.fillRect(0, 0, w, h * 0.45);

  // Bosque lejano en silueta
  ctx.fillStyle = '#181915';
  for (let i = 0; i < 18; i++) {
    const x = i * 58 - ((state.dist * 0.25) % 58);
    const treeH = 55 + ((i * 29) % 45);
    ctx.beginPath();
    ctx.moveTo(x, h * 0.45);
    ctx.lineTo(x + 28, h * 0.45 - treeH);
    ctx.lineTo(x + 56, h * 0.45);
    ctx.closePath();
    ctx.fill();
  }

  // Camino de tierra/barro
  ctx.fillStyle = state.mud > 0.55 ? '#2f2318' : '#403427';
  ctx.fillRect(0, h * 0.45, w, h * 0.55);

  // Surcos de carreta en perspectiva
  ctx.strokeStyle = '#1c140e';
  ctx.lineWidth = 3;
  for (let i = -3; i <= 3; i++) {
    const offset = (state.dist * 2.2) % 60;
    ctx.beginPath();
    ctx.moveTo(w / 2 + i * 28, h * 0.45);
    ctx.lineTo(w / 2 + i * 210 - (i === 0 ? 0 : offset * 0.2), h);
    ctx.stroke();
  }

  // Lluvia
  if (state.rain > 0.15) {
    ctx.strokeStyle = `rgba(200,205,210,${0.12 + state.rain * 0.22})`;
    ctx.lineWidth = 1;
    const count = Math.floor(40 + state.rain * 90);
    for (let i = 0; i < count; i++) {
      const rx = ((i * 73 + performance.now() * 0.2) % w);
      const ry = ((i * 41 + performance.now() * 0.85) % h);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 5, ry + 14);
      ctx.stroke();
    }
  }

  // Enemigo en pantalla (si hay combate)
  if (state.inCombat && state.enemy) {
    ctx.fillStyle = '#120f0c';
    ctx.fillRect(w / 2 - 42, h * 0.32, 84, 150);
    ctx.fillStyle = '#4a3228';
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.30, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e3dbc8';
    ctx.font = '15px Georgia';
    ctx.textAlign = 'center';
    ctx.fillText(`${state.enemy.name} (${state.enemy.hp} PV) — Ataca: ${dirLabel(state.enemy.intent)}`, w / 2, h * 0.22);
    ctx.textAlign = 'left';
  }

  // Borde del carro / riendas en 1ª persona
  ctx.fillStyle = '#241a12';
  ctx.fillRect(0, h - 42, w, 42);
  ctx.strokeStyle = '#3d2c1e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w * 0.25, h - 42);
  ctx.lineTo(w * 0.42, h * 0.62);
  ctx.moveTo(w * 0.75, h - 42);
  ctx.lineTo(w * 0.58, h * 0.62);
  ctx.stroke();

  // Visión limitada del yelmo
  if (state.visorClosed) {
    ctx.fillStyle = 'rgba(8,7,6,0.9)';
    ctx.fillRect(0, 0, w, 130);
    ctx.fillRect(0, h - 130, w, 130);
    ctx.fillRect(0, 0, 145, h);
    ctx.fillRect(w - 145, 0, 145, h);
  }

  // HUD
  const status = state.victory ? 'VICTORIA' : state.gameOver ? 'FIN' : state.inCombat ? 'COMBATE' : 'EN RUTA';
  statsPanel.innerHTML = `
    <b>${status}</b> | PV: ${Math.floor(state.hp)}% ${state.bleeding ? '(SANGRADO)' : ''} ${state.limp ? '(COJERA)' : ''}<br>
    Stamina: ${Math.floor(state.stamina)}% | Filo: ${Math.floor(state.blade)}% | Higiene: ${Math.floor(state.hygiene)}%<br>
    Hambre: ${Math.floor(state.hunger)}% | Yelmo: ${state.visorClosed ? 'Cerrado' : 'Abierto'}
  `;

  const hh = String(Math.floor(state.time)).padStart(2, '0');
  const mm = String(Math.floor((state.time % 1) * 60)).padStart(2, '0');
  envPanel.innerHTML = `
    Distancia: ${Math.floor(state.dist)} / ${state.goal} m | Vel: ${state.speed.toFixed(1)}<br>
    Hora: ${hh}:${mm} | Barro: ${Math.floor(state.mud * 100)}% | Lluvia: ${Math.floor(state.rain * 100)}%<br>
    Desgaste eje: ${Math.floor(state.wheelWear)}% | Carga: ${state.cargoWeight} kg
  `;
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}
addLog('Usa W/S o los botones para avanzar. Pulsa V para bajar/subir la celada.');
requestAnimationFrame(loop);
