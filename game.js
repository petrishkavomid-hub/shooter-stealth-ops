import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { buildArena, buildShootingRange } from './map.js';
import { SoundFX, NetManager } from './audio_net.js';
const WEAPONS = {
  m4: { name: 'M4A1 CARBINE', dmg: 26, head: 1.8, rate: 0.11, auto: true, mag: 30, res: 150, rel: 1.6, fov: 52, rec: 0.018, col: 0x2b303a, len: 0.65 },
  qq9: { name: 'QQ9 SMG', dmg: 21, head: 1.6, rate: 0.075, auto: true, mag: 35, res: 175, rel: 1.35, fov: 58, rec: 0.014, col: 0x1e2229, len: 0.45 },
  dlq: { name: 'DL Q33 SNIPER', dmg: 85, head: 2.5, rate: 0.95, auto: false, mag: 5, res: 30, rel: 2.1, fov: 24, rec: 0.06, col: 0x3b4238, len: 0.95 },
  pistol: { name: 'MW11 PISTOL', dmg: 24, head: 1.7, rate: 0.22, auto: false, mag: 12, res: 60, rel: 1.1, fov: 62, rec: 0.02, col: 0x475569, len: 0.28 }
};
const SKINS = { specops: { body: 0x1d4ed8, head: 0xf1c27d }, merc: { body: 0xb45309, head: 0xe0ac69 }, ghost: { body: 0x18181b, head: 0xe2e8f0 } };
const sfx = new SoundFX(), isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
let skin = 'specops', loadout = 'assault', mode = 'bots', running = false, sens = 1.0, baseFov = 75, gfxHigh = true;
const player = { name: '', hp: 100, kills: 0, deaths: 0, streak: 0, uav: 0, nades: 1, ads: false, rel: false, slot: 0, slots: [], vel: new THREE.Vector3(), jump: false, lastShot: 0, yaw: 0, pitch: 0, slideTimer: 0, slideDir: new THREE.Vector3(), bob: 0 };
let pct = 0;
const lTimer = setInterval(() => {
  pct = Math.min(100, pct + 15); document.getElementById('loader-fill').style.width = pct + '%';
  document.getElementById('loader-txt').textContent = `Загрузка 3D-арены... ${pct}%`;
  if (pct >= 100) { clearInterval(lTimer); document.getElementById('btn-enter').classList.add('ready'); }
}, 130);
document.getElementById('btn-enter').onclick = () => {
  sfx.init(); const sp = document.getElementById('splash'), lb = document.getElementById('lobby');
  sp.style.opacity = '0'; lb.style.display = 'flex';
  setTimeout(() => { sp.style.display = 'none'; lb.classList.add('visible'); }, 400);
};
document.getElementById('btn-settings').onclick = () => { const m = document.getElementById('settings-modal'); m.style.display = m.style.display === 'none' ? 'block' : 'none'; };
document.getElementById('opt-sens').oninput = e => { sens = parseFloat(e.target.value); document.getElementById('val-sens').textContent = sens.toFixed(1); };
document.getElementById('opt-fov').oninput = e => { baseFov = parseInt(e.target.value); document.getElementById('val-fov').textContent = baseFov; };
document.getElementById('opt-gfx').onchange = e => { gfxHigh = e.target.value === 'high'; renderer.shadowMap.enabled = gfxHigh; sun.castShadow = gfxHigh; };
document.querySelectorAll('[data-skin]').forEach(b => b.onclick = () => { document.querySelectorAll('[data-skin]').forEach(x => x.classList.remove('active')); b.classList.add('active'); skin = b.dataset.skin; });
document.querySelectorAll('[data-loadout]').forEach(b => b.onclick = () => { document.querySelectorAll('[data-loadout]').forEach(x => x.classList.remove('active')); b.classList.add('active'); loadout = b.dataset.loadout; });
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 250);
camera.rotation.order = 'YXZ';
const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setSize(window.innerWidth, window.innerHeight); renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);
const controls = new PointerLockControls(camera, document.body);
const { colliders, mapObjects, destructibles, debris, shatter, spawnProp, sun } = buildArena(scene);
let rangeTargets = [];
const wHolder = new THREE.Group(); camera.add(wHolder); scene.add(camera);
let wMesh = null, flash = null;
function buildWeapon(key) {
  if (wMesh) wHolder.remove(wMesh);
  const w = WEAPONS[key], g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.42), new THREE.MeshStandardMaterial({ color: w.col, metalness: 0.6 }));
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, w.len, 8), new THREE.MeshStandardMaterial({ color: 0x111827 }));
  barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.02, -0.2 - w.len / 2);
  flash = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
  flash.position.set(0, 0.02, -0.25 - w.len); flash.visible = false;
  g.add(body, barrel, flash); g.position.set(0.26, -0.22, -0.45); wHolder.add(g); wMesh = g;
}
function createSoldier(sk, label) {
  const s = SKINS[sk] || SKINS.merc, root = new THREE.Group();
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.85, 0.35), new THREE.MeshStandardMaterial({ color: 0x1e293b })); legs.position.y = 0.425;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 0.4), new THREE.MeshStandardMaterial({ color: s.body })); torso.position.y = 1.25; torso.userData = { part: 'body' };
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), new THREE.MeshStandardMaterial({ color: s.head })); head.position.y = 1.9; head.userData = { part: 'head' };
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 10, 256, 44); ctx.font = 'bold 26px Arial'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(label, 128, 40);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) })); sp.position.y = 2.45; sp.scale.set(1.8, 0.45, 1);
  root.add(legs, torso, head, sp); scene.add(root); return { root, torso, head };
}
const bots = [], remote = new Map(), SPAWNS = [new THREE.Vector3(-42, 1.7, -42), new THREE.Vector3(42, 1.7, 42), new THREE.Vector3(-42, 1.7, 42), new THREE.Vector3(42, 1.7, -42)];
const getSpawn = () => SPAWNS[Math.floor(Math.random() * SPAWNS.length)].clone();
function spawnBots(n = 5) {
  const names = ['Alpha_AI', 'Viper_AI', 'Reaper_AI', 'Nomad_AI', 'Shadow_AI'], skins = ['merc', 'ghost', 'specops'];
  for (let i = 0; i < n; i++) { const md = createSoldier(skins[i % 3], names[i % 5]), sp = getSpawn(); md.root.position.set(sp.x, 0, sp.z); bots.push({ name: names[i % 5], hp: 100, md, target: getSpawn(), cd: 1 + Math.random() * 2 }); }
}
const net = new NetManager({
  onHostReady: id => { document.getElementById('room-info').textContent = `ID: ${id}`; startGame('online'); },
  onConnected: (cnt, c) => { if (!running) { document.getElementById('room-info').textContent = `Онлайн (${cnt})`; startGame('online'); } c.send({ type: 'hello', name: player.name, skin }); },
  onData: (pid, d, c) => {
    if (d.type === 'hello' && !remote.has(pid)) { remote.set(pid, { md: createSoldier(d.skin, d.name), name: d.name }); addFeed(`${d.name} в бою`); c.send({ type: 'hello', name: player.name, skin }); }
    else if (d.type === 'state' && remote.has(pid)) { const r = remote.get(pid); r.md.root.position.set(d.x, d.y - 1.7, d.z); r.md.root.rotation.y = d.ry; }
    else if (d.type === 'hit' && d.to === net.peer.id) takeDmg(d.dmg, d.from);
    else if (d.type === 'kill') addFeed(`${d.k} ликвидировал ${d.v}`);
  }
});
function setupLoadout() {
  const pk = loadout === 'sniper' ? 'dlq' : loadout === 'smg' ? 'qq9' : 'm4';
  player.slots = [{ key: pk, ammo: WEAPONS[pk].mag, res: WEAPONS[pk].res }, { key: 'pistol', ammo: WEAPONS.pistol.mag, res: WEAPONS.pistol.res }];
  player.slot = 0; player.nades = 1; buildWeapon(pk); updateHUD();
}
function startGame(m) {
  sfx.init(); mode = m;
  const raw = document.getElementById('player-name').value.trim(), rnd = ['Ghost', 'Viper', 'Nomad', 'Spectre', 'Falcon'];
  player.name = raw || `${rnd[Math.floor(Math.random() * rnd.length)]}_${Math.floor(100 + Math.random() * 899)}`;
  document.getElementById('lobby').style.display = 'none'; document.getElementById('hud').style.display = 'block';
  setupLoadout();
  if (m === 'range') { document.getElementById('room-info').textContent = 'Тренировка / Тир'; camera.position.set(0, 1.7, -2); rangeTargets = buildShootingRange(scene); }
  else { if (m === 'bots') { document.getElementById('room-info').textContent = 'Полигон (Боты)'; spawnBots(5); } respawn(); }
  running = true; if (!isMobile) controls.lock();
}
document.getElementById('btn-range').onclick = () => startGame('range');
document.getElementById('btn-bots').onclick = () => startGame('bots');
document.getElementById('btn-host').onclick = () => net.init(true);
document.getElementById('btn-join').onclick = () => { const c = document.getElementById('join-code').value; if (c) net.init(false, c); };
controls.addEventListener('lock', () => document.getElementById('pause-banner').style.display = 'none');
controls.addEventListener('unlock', () => { if (running && !isMobile) document.getElementById('pause-banner').style.display = 'flex'; });
document.getElementById('pause-banner').onclick = () => controls.lock();

const keys = {}; let firing = false, joy = { x: 0, y: 0 }, lTouch = null;
function triggerSlide() {
  if (player.slideTimer > 0 || !player.jump) return;
  const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  player.slideDir.copy(fwd); player.slideTimer = 0.55;
}
window.addEventListener('keydown', e => {
  keys[e.code] = true; if (!running) return;
  if (e.code === 'KeyR') reload(); if (e.code === 'KeyC') triggerSlide();
  if (e.code === 'Digit1') swSlot(0); if (e.code === 'Digit2') swSlot(1);
  if (e.code === 'KeyG') throwNade(); if (e.code === 'Digit3') useUAV(); if (e.code === 'Digit5') useAir();
});
window.addEventListener('keyup', e => keys[e.code] = false);
window.addEventListener('mousedown', e => { if (!controls.isLocked && !isMobile) return; if (e.button === 0) { firing = true; shoot(); } if (e.button === 2) setADS(true); });
window.addEventListener('mouseup', e => { if (e.button === 0) firing = false; if (e.button === 2) setADS(false); });
window.addEventListener('contextmenu', e => e.preventDefault());
const jz = document.getElementById('joy-zone'), js = document.getElementById('joy-stick');
jz.addEventListener('touchmove', e => { e.preventDefault(); const t = e.touches[0], r = jz.getBoundingClientRect(), dx = Math.max(-40, Math.min(40, t.clientX - (r.left + 60))), dy = Math.max(-40, Math.min(40, t.clientY - (r.top + 60))); js.style.transform = `translate(${dx}px,${dy}px)`; joy = { x: dx / 40, y: dy / 40 }; }, { passive: false });
jz.addEventListener('touchend', () => { js.style.transform = 'translate(0,0)'; joy = { x: 0, y: 0 }; });
const lz = document.getElementById('look-zone');
lz.addEventListener('touchstart', e => lTouch = e.touches[0]);
lz.addEventListener('touchmove', e => { e.preventDefault(); if (!lTouch) return; const t = e.touches[0]; player.yaw -= (t.clientX - lTouch.clientX) * 0.005 * sens; player.pitch = Math.max(-1.4, Math.min(1.4, player.pitch - (t.clientY - lTouch.clientY) * 0.005 * sens)); camera.rotation.y = player.yaw; camera.rotation.x = player.pitch; lTouch = t; }, { passive: false });
lz.addEventListener('touchend', () => lTouch = null);
document.getElementById('mob-fire').addEventListener('touchstart', e => { e.preventDefault(); firing = true; shoot(); });
document.getElementById('mob-fire').addEventListener('touchend', () => firing = false);
document.getElementById('mob-ads').onclick = () => setADS(!player.ads);
document.getElementById('mob-reload').onclick = () => reload();
document.getElementById('mob-jump').onclick = () => { if (player.jump) { player.vel.y = 8.2; player.jump = false; } };
document.getElementById('mob-slide').onclick = () => triggerSlide();
document.getElementById('mob-grenade').onclick = () => throwNade();
document.getElementById('btn-uav').onclick = () => useUAV();
document.getElementById('btn-airstrike').onclick = () => useAir();
const setADS = s => { player.ads = s; document.getElementById('crosshair').classList.toggle('ads', s); };
function swSlot(i) { if (!player.rel && player.slot !== i) { player.slot = i; buildWeapon(player.slots[i].key); updateHUD(); } }
function reload() {
  const s = player.slots[player.slot], w = WEAPONS[s.key];
  if (player.rel || s.ammo === w.mag || s.res <= 0) return;
  player.rel = true; sfx.reload(); document.getElementById('reload-msg').style.display = 'block';
  setTimeout(() => { const tk = Math.min(w.mag - s.ammo, s.res); s.ammo += tk; s.res -= tk; player.rel = false; document.getElementById('reload-msg').style.display = 'none'; updateHUD(); }, w.rel * 1000);
}
function createSoldier(sk, label) {
  const s = SKINS[sk] || SKINS.merc, root = new THREE.Group();
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.85, 0.35), new THREE.MeshStandardMaterial({ color: 0x1e293b })); legs.position.y = 0.425;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 0.4), new THREE.MeshStandardMaterial({ color: s.body })); torso.position.y = 1.25; torso.userData = { part: 'body' };
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), new THREE.MeshStandardMaterial({ color: s.head })); head.position.y = 1.9; head.userData = { part: 'head' };
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 10, 256, 44); ctx.font = 'bold 26px Arial'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(label, 128, 40);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) })); sp.position.y = 2.45; sp.scale.set(1.8, 0.45, 1);
  root.add(legs, torso, head, sp); scene.add(root); return { root, torso, head };
}
const bots = [], remote = new Map(), SPAWNS = [new THREE.Vector3(-42, 1.7, -42), new THREE.Vector3(42, 1.7, 42), new THREE.Vector3(-42, 1.7, 42), new THREE.Vector3(42, 1.7, -42)];
const getSpawn = () => SPAWNS[Math.floor(Math.random() * SPAWNS.length)].clone();
function spawnBots(n = 5) {
  const names = ['Alpha_AI', 'Viper_AI', 'Reaper_AI', 'Nomad_AI', 'Shadow_AI'], skins = ['merc', 'ghost', 'specops'];
  for (let i = 0; i < n; i++) { const md = createSoldier(skins[i % 3], names[i % 5]), sp = getSpawn(); md.root.position.set(sp.x, 0, sp.z); bots.push({ name: names[i % 5], hp: 100, md, target: getSpawn(), cd: 1 + Math.random() * 2 }); }
}
const net = new NetManager({
  onHostReady: id => { document.getElementById('room-info').textContent = `ID: ${id}`; startGame('online'); },
  onConnected: (cnt, c) => { if (!running) { document.getElementById('room-info').textContent = `Онлайн (${cnt})`; startGame('online'); } c.send({ type: 'hello', name: player.name, skin }); },
  onData: (pid, d, c) => {
    if (d.type === 'hello' && !remote.has(pid)) { remote.set(pid, { md: createSoldier(d.skin, d.name), name: d.name }); addFeed(`${d.name} в бою`); c.send({ type: 'hello', name: player.name, skin }); }
    else if (d.type === 'state' && remote.has(pid)) { const r = remote.get(pid); r.md.root.position.set(d.x, d.y - 1.7, d.z); r.md.root.rotation.y = d.ry; }
    else if (d.type === 'hit' && d.to === net.peer.id) takeDmg(d.dmg, d.from);
    else if (d.type === 'kill') addFeed(`${d.k} ликвидировал ${d.v}`);
  }
});
function setupLoadout() {
  const pk = loadout === 'sniper' ? 'dlq' : loadout === 'smg' ? 'qq9' : 'm4';
  player.slots = [{ key: pk, ammo: WEAPONS[pk].mag, res: WEAPONS[pk].res }, { key: 'pistol', ammo: WEAPONS.pistol.mag, res: WEAPONS.pistol.res }];
  player.slot = 0; player.nades = 1; buildWeapon(pk); updateHUD();
}
function startGame(m) {
  sfx.init(); mode = m;
  const raw = document.getElementById('player-name').value.trim(), rnd = ['Ghost', 'Viper', 'Nomad', 'Spectre', 'Falcon'];
  player.name = raw || `${rnd[Math.floor(Math.random() * rnd.length)]}_${Math.floor(100 + Math.random() * 899)}`;
  document.getElementById('lobby').style.display = 'none'; document.getElementById('hud').style.display = 'block';
  setupLoadout();
  if (m === 'range') { document.getElementById('room-info').textContent = 'Тренировка / Тир'; camera.position.set(0, 1.7, -2); rangeTargets = buildShootingRange(scene); }
  else { if (m === 'bots') { document.getElementById('room-info').textContent = 'Полигон (Боты)'; spawnBots(5); } respawn(); }
  running = true; if (!isMobile) controls.lock();
}
document.getElementById('btn-range').onclick = () => startGame('range');
document.getElementById('btn-bots').onclick = () => startGame('bots');
document.getElementById('btn-host').onclick = () => net.init(true);
document.getElementById('btn-join').onclick = () => { const c = document.getElementById('join-code').value; if (c) net.init(false, c); };
controls.addEventListener('lock', () => document.getElementById('pause-banner').style.display = 'none');
controls.addEventListener('unlock', () => { if (running && !isMobile) document.getElementById('pause-banner').style.display = 'flex'; });
document.getElementById('pause-banner').onclick = () => controls.lock();
