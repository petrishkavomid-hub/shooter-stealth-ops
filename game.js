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
const tracers = [], nades = [];
function showDmg(val, head) {
  const p = document.getElementById('dmg-popup'); p.textContent = `-${val}${head ? ' CRIT!' : ''}`; p.style.color = head ? '#ef4444' : '#fff'; p.style.opacity = '1';
  setTimeout(() => p.style.opacity = '0', 260);
}
function destroyProp(prop) {
  const idx = destructibles.indexOf(prop); if (idx === -1) return;
  destructibles.splice(idx, 1); scene.remove(prop.mesh);
  const mIdx = mapObjects.indexOf(prop.mesh); if (mIdx !== -1) mapObjects.splice(mIdx, 1);
  if (gfxHigh) shatter(prop.mesh.position, prop.type === 'barrel' ? 0xdc2626 : 0x92400e, 14);
  if (prop.type === 'barrel') {
    sfx.boom();
    bots.forEach(b => { if (b.md.root.position.distanceTo(prop.mesh.position) < 9) { onKill(b.name, 'БОЧКА'); const sp = getSpawn(); b.md.root.position.set(sp.x, 0, sp.z); } });
  }
  setTimeout(() => spawnProp(prop.type, prop.x, prop.z), 8000);
}
function shoot() {
  if (player.rel) return;
  const s = player.slots[player.slot], w = WEAPONS[s.key], now = performance.now() / 1000;
  if (now - player.lastShot < w.rate) return;
  if (s.ammo <= 0) { reload(); return; }
  player.lastShot = now; s.ammo--; updateHUD(); sfx.shot(s.key);
  if (wMesh) wMesh.position.z += 0.06;
  if (flash) { flash.visible = true; setTimeout(() => flash.visible = false, 45); }
  camera.rotation.x += w.rec * (player.ads ? 0.5 : 1);
  const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(0, 0), camera);
  const targets = [...mapObjects];
  bots.forEach(b => targets.push(b.md.torso, b.md.head));
  remote.forEach(r => targets.push(r.md.torso, r.md.head));
  rangeTargets.forEach(t => targets.push(t.torso, t.head));
  const hits = ray.intersectObjects(targets, false), start = new THREE.Vector3();
  if (flash) flash.getWorldPosition(start); else start.copy(camera.position);
  let end = ray.ray.origin.clone().addScaledVector(ray.ray.direction, 100);
  if (hits.length > 0) {
    end = hits[0].point; const obj = hits[0].object, head = obj.userData.part === 'head', dmg = Math.round(w.dmg * (head ? w.head : 1));
    if (obj.userData.destructible) { const p = destructibles.find(d => d.mesh === obj); if (p) { p.hp -= dmg; showHit(p.hp <= 0); if (p.hp <= 0) destroyProp(p); } }
    if (obj.userData.isTarget) { showHit(head); showDmg(dmg, head); sfx.hit(head); }
    const bot = bots.find(b => b.md.torso === obj || b.md.head === obj);
    if (bot) {
      bot.hp -= dmg; const dead = bot.hp <= 0; showHit(dead); showDmg(dmg, head); sfx.hit(dead);
      if (dead) { onKill(bot.name, w.name, head); bot.hp = 100; const sp = getSpawn(); bot.md.root.position.set(sp.x, 0, sp.z); }
    }
    remote.forEach((r, id) => { if (r.md.torso === obj || r.md.head === obj) { showHit(false); showDmg(dmg, head); sfx.hit(false); net.broadcast({ type: 'hit', to: id, dmg, from: player.name }); } });
  }
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([start, end]), new THREE.LineBasicMaterial({ color: 0xfef08a }));
  scene.add(line); tracers.push({ line, life: 0.07 });
}
function onKill(v, wn, head = false) { player.kills++; player.streak++; addFeed(`${player.name} [${wn}] ${v}${head ? ' (HEADSHOT)' : ''}`); updateHUD(); }
function useUAV() { if (player.streak >= 3) { player.uav = 15; banner('БПЛА АКТИВИРОВАН'); document.getElementById('btn-uav').disabled = true; } }
function useAir() { if (player.streak >= 5) { player.streak = 0; sfx.boom(); banner('АВИАУДАР ВЫЗВАН!'); bots.forEach(b => { onKill(b.name, 'АВИАУДАР'); const sp = getSpawn(); b.md.root.position.set(sp.x, 0, sp.z); }); updateHUD(); } }
function banner(t) { const b = document.getElementById('streak-banner'); b.textContent = t; b.style.display = 'block'; setTimeout(() => b.style.display = 'none', 2400); }
function throwNade() {
  if (player.nades <= 0) return;
  if (mode !== 'range') player.nades--;
  updateHUD();
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshStandardMaterial({ color: 0x15803d })), d = new THREE.Vector3();
  camera.getWorldDirection(d); m.position.copy(camera.position).addScaledVector(d, 0.8); scene.add(m);
  nades.push({ m, vel: d.multiplyScalar(22).add(new THREE.Vector3(0, 6, 0)), t: 2.2 });
}
function takeDmg(dmg, from) {
  player.hp = Math.max(0, player.hp - dmg);
  const f = document.getElementById('damage-flash'); f.style.boxShadow = 'inset 0 0 90px rgba(239,68,68,0.65)';
  setTimeout(() => f.style.boxShadow = 'inset 0 0 80px rgba(239,68,68,0)', 180);
  if (player.hp <= 0) { player.deaths++; player.streak = 0; addFeed(`${from} уничтожил ${player.name}`); net.broadcast({ type: 'kill', k: from, v: player.name }); respawn(); }
  updateHUD();
}
function respawn() { player.hp = 100; camera.position.copy(getSpawn()); player.vel.set(0, 0, 0); setupLoadout(); }
function showHit(k) { const h = document.getElementById('hitmarker'); h.classList.toggle('kill', k); h.style.opacity = '1'; setTimeout(() => h.style.opacity = '0', 110); }
function addFeed(t) { const e = document.createElement('div'); e.className = 'killfeed-item'; e.textContent = t; document.getElementById('killfeed').prepend(e); setTimeout(() => e.remove(), 4000); }
function updateHUD() {
  const s = player.slots[player.slot], w = WEAPONS[s.key];
  document.getElementById('hp-text').textContent = `${player.hp} HP`; document.getElementById('hp-bar').style.width = `${player.hp}%`;
  document.getElementById('weapon-name').textContent = w.name; document.getElementById('ammo-count').innerHTML = `${s.ammo} <span>/ ${s.res}</span>`;
  document.getElementById('grenade-info').textContent = `[G] Граната: ${mode === 'range' ? '∞' : player.nades}`;
  document.getElementById('score-info').textContent = `K: ${player.kills} | D: ${player.deaths}`;
  const ub = document.getElementById('btn-uav'), ab = document.getElementById('btn-airstrike');
  ub.textContent = `[3] БПЛА (${Math.min(player.streak, 3)}/3)`; ub.disabled = player.streak < 3;
  ab.textContent = `[5] УДАР (${Math.min(player.streak, 5)}/5)`; ab.disabled = player.streak < 5;
}
const rCtx = document.getElementById('radar').getContext('2d');
function drawRadar() {
  rCtx.clearRect(0, 0, 110, 110); rCtx.fillStyle = '#fff'; rCtx.beginPath(); rCtx.arc(55, 55, 3.5, 0, Math.PI * 2); rCtx.fill();
  const d = new THREE.Vector3(); camera.getWorldDirection(d); const ang = Math.atan2(d.x, d.z);
  const dot = pos => {
    const dx = pos.x - camera.position.x, dz = pos.z - camera.position.z;
    if (Math.hypot(dx, dz) > 55 && player.uav <= 0) return;
    rCtx.fillStyle = '#ef4444'; rCtx.beginPath(); rCtx.arc(55 - (dx * Math.cos(ang) - dz * Math.sin(ang)), 55 - (dx * Math.sin(ang) + dz * Math.cos(ang)), 3.5, 0, Math.PI * 2); rCtx.fill();
  };
  bots.forEach(b => dot(b.md.root.position)); remote.forEach(r => dot(r.md.root.position)); rangeTargets.forEach(t => dot(t.group.position));
}
const checkCol = p => colliders.some(c => new THREE.Box3(new THREE.Vector3(p.x - 0.4, p.y - 1.6, p.z - 0.4), new THREE.Vector3(p.x + 0.4, p.y + 0.2, p.z + 0.4)).intersectsBox(c));
const clock = new THREE.Clock(); let nTimer = 0;
function animate() {
  requestAnimationFrame(animate); const dt = Math.min(clock.getDelta(), 0.05);
  if (running) {
    if (player.uav > 0) player.uav -= dt;
    const cw = WEAPONS[player.slots[player.slot].key];
    if (firing && cw.auto && (controls.isLocked || isMobile)) shoot();
    if (controls.isLocked || isMobile) {
      let sp = (keys['ShiftLeft'] ? 13 : 9.5) * (loadout === 'smg' ? 1.15 : 1);
      const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize(), mv = new THREE.Vector3();
      if (player.slideTimer > 0) { player.slideTimer -= dt; mv.copy(player.slideDir); sp = 16.5; }
      else {
        if (keys['KeyW'] || joy.y < -0.2) mv.addScaledVector(fwd, isMobile ? -joy.y : 1);
        if (keys['KeyS'] || joy.y > 0.2) mv.addScaledVector(fwd, isMobile ? -joy.y : -1);
        if (keys['KeyD'] || joy.x > 0.2) mv.addScaledVector(right, isMobile ? joy.x : 1);
        if (keys['KeyA'] || joy.x < -0.2) mv.addScaledVector(right, isMobile ? joy.x : -1);
        if (mv.lengthSq() > 1) mv.normalize();
      }
      const nx = camera.position.clone(); nx.x += mv.x * sp * dt; if (!checkCol(nx)) camera.position.x = nx.x;
      const nz = camera.position.clone(); nz.z += mv.z * sp * dt; if (!checkCol(nz)) camera.position.z = nz.z;
      if (keys['Space'] && player.jump) { player.vel.y = 8.2; player.jump = false; }
      const targetEye = player.slideTimer > 0 ? 0.95 : 1.7;
      player.vel.y -= 22 * dt; camera.position.y += player.vel.y * dt;
      if (camera.position.y <= targetEye) { camera.position.y = targetEye; player.vel.y = 0; player.jump = true; }
      if (mv.lengthSq() > 0.05 && player.slideTimer <= 0) player.bob += dt * 11;
    }
    camera.fov += ((player.ads ? cw.fov : baseFov) - camera.fov) * 14 * dt; camera.updateProjectionMatrix();
    if (wMesh) {
      const bobY = Math.sin(player.bob) * 0.012;
      wMesh.position.x += ((player.ads ? 0 : 0.26) - wMesh.position.x) * 15 * dt;
      wMesh.position.y += (((player.ads ? -0.14 : -0.22) + bobY) - wMesh.position.y) * 15 * dt;
      wMesh.position.z += (-0.45 - wMesh.position.z) * 12 * dt;
      wMesh.rotation.z += ((player.slideTimer > 0 ? 0.25 : 0) - wMesh.rotation.z) * 12 * dt;
    }
    for (let i = tracers.length - 1; i >= 0; i--) if ((tracers[i].life -= dt) <= 0) { scene.remove(tracers[i].line); tracers.splice(i, 1); }
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i]; d.vel.y -= 20 * dt; d.mesh.position.addScaledVector(d.vel, dt); d.mesh.rotation.x += 6 * dt;
      if ((d.life -= dt) <= 0) { scene.remove(d.mesh); debris.splice(i, 1); }
    }
    for (let i = nades.length - 1; i >= 0; i--) {
      const g = nades[i]; g.vel.y -= 18 * dt; g.m.position.addScaledVector(g.vel, dt);
      if (g.m.position.y < 0.15) { g.m.position.y = 0.15; g.vel.y *= -0.4; }
      if ((g.t -= dt) <= 0) { sfx.boom(); bots.forEach(b => { if (b.md.root.position.distanceTo(g.m.position) < 9) { onKill(b.name, 'ГРАНАТА'); const sp = getSpawn(); b.md.root.position.set(sp.x, 0, sp.z); } }); scene.remove(g.m); nades.splice(i, 1); }
    }
    rangeTargets.forEach(t => { if (t.moving) { t.group.position.x += t.speed * t.dir * dt; if (Math.abs(t.group.position.x - t.baseX) > 6) t.dir *= -1; } });
    bots.forEach(b => {
      const bp = b.md.root.position, toP = new THREE.Vector3().subVectors(camera.position, bp); toP.y = 0;
      if (toP.length() < 35) { b.md.root.lookAt(camera.position.x, 0, camera.position.z); if (toP.length() > 10) bp.addScaledVector(toP.normalize(), 4 * dt); if ((b.cd -= dt) <= 0) { b.cd = 1.2 + Math.random(); sfx.shot('m4'); if (Math.random() < 0.4) takeDmg(10, b.name); } }
      else { const toT = new THREE.Vector3().subVectors(b.target, bp); toT.y = 0; if (toT.length() < 2) b.target = getSpawn(); else { b.md.root.lookAt(b.target.x, 0, b.target.z); bp.addScaledVector(toT.normalize(), 3.6 * dt); } }
    });
    if (mode === 'online' && (nTimer += dt) >= 0.05) { nTimer = 0; const eu = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'); net.broadcast({ type: 'state', x: camera.position.x, y: camera.position.y, z: camera.position.z, ry: eu.y + Math.PI }); }
    drawRadar();
  }
  renderer.render(scene, camera);
}
window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });
animate();
