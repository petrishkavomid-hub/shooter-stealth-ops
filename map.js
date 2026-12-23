import * as THREE from 'three';
function makeGridTexture(bgHex, lineHex, step = 32) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d'); ctx.fillStyle = bgHex; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = lineHex; ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += step) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; return tex;
}
function makeContainerTexture(baseHex, stripeHex) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const ctx = c.getContext('2d'); ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  for (let x = 0; x < 256; x += 16) ctx.fillRect(x, 0, 6, 128);
  ctx.fillStyle = stripeHex; ctx.fillRect(0, 14, 256, 10); ctx.fillRect(0, 104, 256, 10);
  return new THREE.CanvasTexture(c);
}
export function buildArena(scene) {
  const colliders = [], mapObjects = [], destructibles = [], debris = [];
  scene.background = new THREE.Color(0x0b0f17);
  scene.fog = new THREE.FogExp2(0x0b0f17, 0.011);
  scene.add(new THREE.HemisphereLight(0xcbd5e1, 0x1e293b, 0.9));
  const sun = new THREE.DirectionalLight(0xfff7ed, 1.4);
  sun.position.set(40, 65, 30); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const d = 60; sun.shadow.camera.left = -d; sun.shadow.camera.right = d; sun.shadow.camera.top = d; sun.shadow.camera.bottom = -d;
  scene.add(sun);
  const floorTex = makeGridTexture('#1a2029', '#28303d', 32); floorTex.repeat.set(18, 18);
  const wallTex = makeGridTexture('#232933', '#13171f', 64); wallTex.repeat.set(6, 2);
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.8, metalness: 0.15 });
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.75 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.5 });
  function addBox(w, h, d, x, y, z, mat, isSolid = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
    scene.add(mesh); mapObjects.push(mesh);
    if (isSolid) colliders.push(new THREE.Box3().setFromObject(mesh));
    return mesh;
  }
  addBox(120, 1, 120, 0, -0.5, 0, floorMat, false);
  addBox(120, 9, 2, 0, 4.5, -60, wallMat); addBox(120, 9, 2, 0, 4.5, 60, wallMat);
  addBox(2, 9, 120, -60, 4.5, 0, wallMat); addBox(2, 9, 120, 60, 4.5, 0, wallMat);
  addBox(14, 3.2, 14, 0, 1.6, 0, concreteMat);
  addBox(14.4, 0.25, 14.4, 0, 3.25, 0, accentMat, false);
  for (let i = 0; i < 6; i++) {
    const h = 0.5 + i * 0.5;
    addBox(4, h, 1.4, 0, h / 2, 7.6 + i * 1.35, concreteMat);
    addBox(4, h, 1.4, 0, h / 2, -7.6 - i * 1.35, concreteMat);
  }
  const redCont = new THREE.MeshStandardMaterial({ map: makeContainerTexture('#991b1b', '#f8fafc'), roughness: 0.6 });
  const blueCont = new THREE.MeshStandardMaterial({ map: makeContainerTexture('#1e3a8a', '#f59e0b'), roughness: 0.6 });
  const darkCont = new THREE.MeshStandardMaterial({ map: makeContainerTexture('#18181b', '#ef4444'), roughness: 0.5 });
  addBox(4.6, 4.2, 11, -22, 2.1, -16, redCont); addBox(4.6, 4.2, 11, 22, 2.1, 16, blueCont);
  addBox(11, 4.2, 4.6, -20, 2.1, 24, darkCont); addBox(11, 4.2, 4.6, 20, 2.1, -24, redCont);
  [[-11, 1.1, -7], [11, 1.1, 7], [-11, 1.1, 7], [11, 1.1, -7], [-32, 1.3, 0], [32, 1.3, 0], [0, 1.3, -34], [0, 1.3, 34]].forEach(([x, y, z]) => addBox(3.6, y * 2, 1.5, x, y, z, concreteMat));
  // Разрушаемые деревянные ящики и взрывоопасные красные бочки
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.9 });
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, metalness: 0.4 });
  function spawnProp(type, x, z) {
    const isBarrel = type === 'barrel';
    const mesh = new THREE.Mesh(isBarrel ? new THREE.CylinderGeometry(0.55, 0.55, 1.4, 12) : new THREE.BoxGeometry(1.4, 1.4, 1.4), isBarrel ? barrelMat : crateMat);
    mesh.position.set(x, 0.7, z); mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData = { destructible: true };
    scene.add(mesh); mapObjects.push(mesh);
    destructibles.push({ mesh, type, hp: isBarrel ? 35 : 50, x, z });
  }
  [[-6, -12], [6, -12], [-15, 5], [15, -5], [-8, 18], [8, 18], [0, -22]].forEach(([x, z], i) => spawnProp(i % 2 === 0 ? 'barrel' : 'crate', x, z));
  function shatter(pos, colorHex, count = 12) {
    for (let i = 0; i < count; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), new THREE.MeshStandardMaterial({ color: colorHex }));
      p.position.copy(pos); scene.add(p);
      debris.push({ mesh: p, vel: new THREE.Vector3((Math.random() - 0.5) * 14, 4 + Math.random() * 8, (Math.random() - 0.5) * 14), life: 1.4 });
    }
  }
  return { colliders, mapObjects, destructibles, debris, shatter, spawnProp, sun };
}
export function buildShootingRange(scene) {
  const targets = [];
  [-12, -22, -34, -46].forEach((z, idx) => {
    const group = new THREE.Group();
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.6, 0.2), new THREE.MeshStandardMaterial({ color: 0x334155 })); stand.position.y = 0.8;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.95, 0.25), new THREE.MeshStandardMaterial({ color: 0x262626 })); torso.position.y = 1.65; torso.userData = { part: 'body', isTarget: true };
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.28), new THREE.MeshStandardMaterial({ color: 0xef4444 })); head.position.y = 2.35; head.userData = { part: 'head', isTarget: true };
    group.add(stand, torso, head); group.position.set((idx - 1.5) * 4.5, 0, z); scene.add(group);
    targets.push({ group, torso, head, baseX: group.position.x, moving: idx >= 2, speed: 2.2 + idx * 0.6, dir: idx % 2 === 0 ? 1 : -1 });
  });
  return targets;
}
