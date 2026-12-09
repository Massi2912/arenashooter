(() => {
'use strict';

/* ================= Einstellungen ================= */
const CFG = {
  half: 22, eye: 1.7, radius: 0.4,
  walk: 6, sprint: 9.5, jump: 7.2, gravity: 22,
  sens: 0.0022, maxHealth: 100,
};
const DIFFS = [
  { name: 'Leicht', hp: .7, dmg: .6, fire: 1.3 },
  { name: 'Normal', hp: 1, dmg: 1, fire: 1 },
  { name: 'Schwer', hp: 1.35, dmg: 1.5, fire: .8 },
];
const settings = { sens: 1, fov: 75, vol: .7, shadows: 1, diff: 1, map: 0, weapon: 0, chStyle: 0, chColor: 0, chSize: 1 };   // wird im Browser gespeichert
try { Object.assign(settings, JSON.parse(localStorage.getItem('arena_settings') || '{}')); } catch (e) {}
function saveSettings() { try { localStorage.setItem('arena_settings', JSON.stringify(settings)); } catch (e) {} }
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
settings.sens = clamp(+settings.sens || 1, .3, 2.5); settings.fov = clamp(+settings.fov || 75, 60, 110);
settings.vol = clamp(isNaN(+settings.vol) ? .7 : +settings.vol, 0, 1); settings.diff = clamp(settings.diff | 0, 0, DIFFS.length - 1);
settings.shadows = settings.shadows ? 1 : 0;
if (settings.quality === undefined) settings.quality = settings.shadows ? 2 : 0;   // Migration: früher nur Schatten an/aus
settings.quality = clamp(settings.quality | 0, 0, 2);
settings.chStyle = clamp(settings.chStyle | 0, 0, 5); settings.chColor = clamp(settings.chColor | 0, 0, 5);
settings.chSize = clamp(isNaN(+settings.chSize) ? 1 : +settings.chSize, .6, 1.8);

/* ================= Renderer / Szene ================= */
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa8c4de);
scene.fog = new THREE.Fog(0xa8c4de, 30, 90);
const camera = new THREE.PerspectiveCamera(settings.fov, innerWidth / innerHeight, 0.05, 200);
camera.rotation.order = 'YXZ';
scene.add(camera);

const hemiL = new THREE.HemisphereLight(0xcfe3ff, 0x6b5a45, 0.75);
scene.add(hemiL);
const sun = new THREE.DirectionalLight(0xfff0d6, 0.9);
sun.position.set(15, 25, 10);
sun.castShadow = settings.quality > 0;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 70 });
scene.add(sun);

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  uiScale();
});


/* ================= Texturen ================= */
function makeTex(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  draw(c.getContext('2d'), 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function speckle(g, s, n) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = Math.random() < .5 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.06)';
    g.fillRect(rand(0, s), rand(0, s), rand(1, 5), rand(1, 5));
  }
}
const hex = n => '#' + n.toString(16).padStart(6, '0');
let mapTex = [];
const track = t => { mapTex.push(t); return t; };

function texFloor(F) {
  return track(makeTex((g, s) => {
    g.fillStyle = F.base; g.fillRect(0, 0, s, s); speckle(g, s, 1400);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {          // Plattenfelder leicht unterschiedlich getönt
      g.fillStyle = Math.random() < .5 ? `rgba(255,255,255,${rand(.02, .06)})` : `rgba(0,0,0,${rand(.03, .07)})`;
      g.fillRect(x * s / 2, y * s / 2, s / 2, s / 2);
    }
    for (let i = 0; i < 5; i++) {                                       // Flecken / Abnutzung
      const cx = rand(0, s), cy = rand(0, s), gr = g.createRadialGradient(cx, cy, 2, cx, cy, rand(14, 34));
      gr.addColorStop(0, 'rgba(0,0,0,.16)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
    }
    for (let i = 0; i < 16; i++) {                                      // Kratzer
      const x = rand(40, s - 40), y = rand(40, s - 40), a = rand(0, 6.28), l = rand(10, 36);
      g.strokeStyle = Math.random() < .5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.14)'; g.lineWidth = rand(.6, 1.6);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    if (F.kind === 'sand') {
      for (let i = 0; i < 9; i++) {                                     // Wind-Rippel
        const y0 = rand(20, s - 20), amp = rand(3, 7), ph = rand(0, 6.28);
        g.strokeStyle = 'rgba(255,238,200,.11)'; g.lineWidth = rand(1.5, 3); g.beginPath();
        for (let x = 0; x <= s; x += 8) { const y = y0 + Math.sin(x / s * 6.2832 * 3 + ph) * amp; x ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      }
      for (let i = 0; i < 46; i++) {                                    // Kiesel
        g.fillStyle = Math.random() < .5 ? 'rgba(80,55,28,.28)' : 'rgba(255,240,205,.16)';
        g.beginPath(); g.ellipse(rand(6, s - 6), rand(6, s - 6), rand(1.5, 4.5), rand(1, 3), rand(0, 3), 0, 7); g.fill();
      }
      g.strokeStyle = 'rgba(70,48,22,.4)'; g.lineWidth = 1.6;           // Risse
      for (let i = 0; i < 3; i++) { let x = rand(30, s - 30), y = rand(30, s - 60); g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 5; j++) { x += rand(-18, 18); y += rand(6, 22); g.lineTo(x, y); } g.stroke(); }
    } else if (F.kind === 'lab') {
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {         // Fliesen mit Glanz und leuchtenden Feldern
        const X = x * s / 2 + 8, Y = y * s / 2 + 8, w = s / 2 - 16;
        g.strokeStyle = 'rgba(53,224,255,.10)'; g.lineWidth = 2; g.strokeRect(X, Y, w, w);
        g.fillStyle = 'rgba(255,255,255,.025)'; g.fillRect(X, Y, w, w / 2);
        if (Math.random() < .35) { g.fillStyle = 'rgba(53,224,255,.07)'; g.fillRect(X, Y, w, w); }
      }
      g.fillStyle = 'rgba(53,224,255,.55)';
      for (const px of [3, s / 2]) for (const py of [3, s / 2]) { g.beginPath(); g.arc(px, py, 3.2, 0, 7); g.fill(); }
    } else if (F.kind === 'ice') {
      for (let i = 0; i < 4; i++) {                                     // blaue Eisflächen
        const cx = rand(0, s), cy = rand(0, s), r = rand(20, 50), gr = g.createRadialGradient(cx, cy, 2, cx, cy, r);
        gr.addColorStop(0, 'rgba(140,190,235,.22)'); gr.addColorStop(1, 'rgba(140,190,235,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
      }
      g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1.2;        // Frostrisse
      for (let i = 0; i < 4; i++) {
        const x = rand(20, s - 20), y = rand(20, s - 20);
        for (let b = 0; b < 3; b++) { let px = x, py = y; g.beginPath(); g.moveTo(px, py); for (let j = 0; j < 4; j++) { px += rand(-16, 16); py += rand(-16, 16); g.lineTo(px, py); } g.stroke(); }
      }
    }
    g.strokeStyle = F.line || 'rgba(0,0,0,.25)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(s / 2, 0); g.lineTo(s / 2, s); g.moveTo(0, s / 2); g.lineTo(s, s / 2); g.stroke();
    g.strokeStyle = F.edge || 'rgba(0,0,0,.5)'; g.lineWidth = 4; g.strokeRect(2, 2, s - 4, s - 4);
    if (F.rivets !== false) {
      g.fillStyle = 'rgba(0,0,0,.35)';
      for (const px of [14, s - 14]) for (const py of [14, s - 14]) { g.beginPath(); g.arc(px, py, 3, 0, 7); g.fill(); }
    }
  }));
}
function texWall(Wl) {
  return track(makeTex((g, s) => {
    const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, Wl.a); gr.addColorStop(1, Wl.b);
    g.fillStyle = gr; g.fillRect(0, 0, s, s); speckle(g, s, 900);
    if (Wl.kind === 'steel') {                                          // Wellblech-Rillen
      for (let x = 0; x < s; x += 16) { g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(x, 0, 3, s); g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x + 3, 0, 2, s); }
    } else if (Wl.kind === 'sand') {                                    // Sandstein-Quader mit Fries
      for (let r = 0; r < 4; r++) {
        const y = r * s / 4, off = r % 2 ? s / 4 : 0;
        for (let bx0 = -off; bx0 < s; bx0 += s / 2) {
          g.fillStyle = Math.random() < .5 ? `rgba(255,235,190,${rand(.03, .09)})` : `rgba(60,35,10,${rand(.03, .09)})`;
          g.fillRect(bx0, y, s / 2, s / 4);
          g.strokeStyle = 'rgba(70,45,20,.5)'; g.lineWidth = 3; g.strokeRect(bx0, y, s / 2, s / 4);
          for (let c = 0; c < 3; c++) { g.fillStyle = 'rgba(60,40,18,.22)'; g.fillRect(bx0 + rand(4, s / 2 - 12), y + rand(4, s / 4 - 10), rand(3, 9), rand(2, 6)); }   // Abplatzer
        }
      }
      g.strokeStyle = 'rgba(70,40,15,.6)'; g.fillStyle = 'rgba(70,40,15,.6)'; g.lineWidth = 3;
      const gy = s * .375;                                              // Hieroglyphen in der zweiten Reihe
      for (let i = 0; i < 4; i++) {
        const gx = i * s / 4 + s / 8;
        if (i === 0) { g.beginPath(); g.ellipse(gx, gy, 18, 9, 0, 0, 7); g.stroke(); g.beginPath(); g.arc(gx, gy, 4, 0, 7); g.fill(); }
        else if (i === 1) { g.beginPath(); g.arc(gx, gy - 8, 7, 0, 7); g.stroke(); g.beginPath(); g.moveTo(gx, gy - 1); g.lineTo(gx, gy + 18); g.moveTo(gx - 9, gy + 6); g.lineTo(gx + 9, gy + 6); g.stroke(); }
        else if (i === 2) { for (let w = 0; w < 3; w++) { g.beginPath(); g.moveTo(gx - 18, gy - 8 + w * 8); for (let x = -18; x <= 18; x += 6) g.lineTo(gx + x, gy - 8 + w * 8 + (Math.abs(x / 6) % 2 ? 3 : -3)); g.stroke(); } }
        else { g.beginPath(); g.moveTo(gx - 14, gy + 12); g.lineTo(gx, gy - 14); g.lineTo(gx + 14, gy + 12); g.closePath(); g.stroke(); g.beginPath(); g.arc(gx, gy + 2, 3, 0, 7); g.fill(); }
      }
    } else if (Wl.kind === 'lab') {                                     // Leiterbahnen und Status-LEDs
      g.strokeStyle = 'rgba(53,224,255,.38)'; g.fillStyle = 'rgba(53,224,255,.7)'; g.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        let x = rand(20, s - 20), y = rand(20, s - 20); g.beginPath(); g.moveTo(x, y);
        for (let j = 0; j < 4; j++) { if (j % 2) y += rand(-40, 40); else x += rand(-50, 50); g.lineTo(x, y); }
        g.stroke(); g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill();
      }
      for (let i = 0; i < 6; i++) { g.fillStyle = ['#35e0ff', '#ff3df0', '#5dff9a'][i % 3]; g.beginPath(); g.arc(rand(20, s - 20), rand(20, s - 20), 2.5, 0, 7); g.fill(); }
    } else if (Wl.kind === 'ice') {                                     // Reif, Eiskanten, Risse
      const fg = g.createLinearGradient(0, s * .55, 0, s); fg.addColorStop(0, 'rgba(255,255,255,0)'); fg.addColorStop(1, 'rgba(255,255,255,.4)'); g.fillStyle = fg; g.fillRect(0, 0, s, s);
      const tg = g.createLinearGradient(0, 0, 0, s * .25); tg.addColorStop(0, 'rgba(255,255,255,.28)'); tg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = tg; g.fillRect(0, 0, s, s);
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) { let x = rand(20, s - 20), y = rand(20, s - 60); g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 4; j++) { x += rand(-14, 14); y += rand(8, 26); g.lineTo(x, y); } g.stroke(); }
    }
    for (let i = 0; i < 4; i++) {                                       // Rost-/Schmutzstreifen
      const x = rand(10, s - 10), sg = g.createLinearGradient(0, 0, 0, s * .6);
      sg.addColorStop(0, Wl.streak || 'rgba(90,60,40,.18)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sg; g.fillRect(x, 0, rand(3, 8), s * .6);
    }
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 4; g.strokeRect(2, 2, s - 4, s - 4);
    if (Wl.kind !== 'sand') { g.lineWidth = 3; g.beginPath(); g.moveTo(0, s / 2); g.lineTo(s, s / 2); g.moveTo(s / 2, 0); g.lineTo(s / 2, s); g.stroke(); }
    g.strokeStyle = Wl.edge || 'rgba(255,255,255,.12)'; g.lineWidth = 2; g.strokeRect(8, 8, s - 16, s - 16);
    if (Wl.rivets !== false) {
      g.fillStyle = 'rgba(0,0,0,.4)';                                   // Nieten
      for (const px of [16, s / 2 - 12, s / 2 + 12, s - 16]) for (const py of [16, s / 2 - 12, s / 2 + 12, s - 16]) { g.beginPath(); g.arc(px, py, 2.5, 0, 7); g.fill(); }
    }
  }));
}
function texCrate(C) {
  return track(makeTex((g, s) => {
    g.fillStyle = C.a; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 4; i++) {                                       // Bretter mit Maserung
      g.fillStyle = i % 2 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.05)'; g.fillRect(0, i * s / 4, s, s / 4);
      g.strokeStyle = 'rgba(30,20,10,.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, i * s / 4); g.lineTo(s, i * s / 4); g.stroke();
      g.strokeStyle = 'rgba(30,20,10,.22)'; g.lineWidth = 1;
      for (let k = 0; k < 5; k++) { const y = i * s / 4 + rand(6, s / 4 - 6); g.beginPath(); g.moveTo(rand(0, 40), y); g.lineTo(rand(s - 80, s), y + rand(-2, 2)); g.stroke(); }
    }
    g.lineWidth = 14; g.strokeStyle = C.f; g.strokeRect(7, 7, s - 14, s - 14);
    g.lineWidth = 10; g.strokeStyle = C.x; g.beginPath(); g.moveTo(10, 10); g.lineTo(s - 10, s - 10); g.moveTo(s - 10, 10); g.lineTo(10, s - 10); g.stroke();
    g.fillStyle = '#8b9096';                                            // Metall-Ecken mit Nieten
    for (const [px, py] of [[0, 0], [s - 44, 0], [0, s - 44], [s - 44, s - 44]]) {
      g.fillRect(px, py, 44, 44); g.fillStyle = '#4a4e54';
      g.beginPath(); g.arc(px + 12, py + 12, 3, 0, 7); g.arc(px + 32, py + 32, 3, 0, 7); g.fill(); g.fillStyle = '#8b9096';
    }
  }));
}
function texHazard() {
  return track(makeTex((g, s) => {
    g.fillStyle = '#1b1b1b'; g.fillRect(0, 0, s, s); g.fillStyle = '#e8b923';
    for (let i = -s; i < 2 * s; i += 64) { g.beginPath(); g.moveTo(i, s); g.lineTo(i + 32, s); g.lineTo(i + 32 + s, 0); g.lineTo(i + s, 0); g.fill(); }
    speckle(g, s, 300);
  }));
}
function texDrift(base) {                                               // Sand-/Schneeverwehungen
  return track(makeTex((g, s) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s); speckle(g, s, 1800);
    for (let i = 0; i < 10; i++) {
      const y0 = rand(10, s - 10), amp = rand(2, 5), ph = rand(0, 6.28);
      g.strokeStyle = Math.random() < .5 ? 'rgba(255,255,255,.18)' : 'rgba(70,60,50,.10)'; g.lineWidth = rand(1.5, 3); g.beginPath();
      for (let x = 0; x <= s; x += 8) { const y = y0 + Math.sin(x / s * 6.2832 * 2 + ph) * amp; x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
  }));
}
function makeMarks(mk) {                                                // Bodenmarkierungen (44 × 44 m)
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), k = 1024 / (CFG.half * 2);
  g.lineCap = 'butt';
  g.strokeStyle = mk[0]; g.lineWidth = .22 * k; g.setLineDash([1.2 * k, .8 * k]);
  g.strokeRect(1.4 * k, 1.4 * k, 1024 - 2.8 * k, 1024 - 2.8 * k);
  g.setLineDash([]); g.strokeStyle = mk[1]; g.lineWidth = .16 * k;
  g.beginPath(); g.arc(512, 512, 3.8 * k, 0, 7); g.stroke();
  g.beginPath(); g.arc(512, 512, 6.2 * k, 0, 7); g.stroke();
  g.setLineDash([.8 * k, .8 * k]); g.beginPath(); g.moveTo(512, 0); g.lineTo(512, 1024); g.moveTo(0, 512); g.lineTo(1024, 512); g.stroke();
  g.setLineDash([]); g.strokeStyle = mk[2]; g.lineWidth = .3 * k;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {                // Eck-Winkel
    const cx = 512 + sx * 17.5 * k, cz = 512 + sz * 17.5 * k, l = 2.2 * k;
    g.beginPath(); g.moveTo(cx - sx * l, cz); g.lineTo(cx, cz); g.lineTo(cx, cz - sz * l); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return track(t);
}

/* ================= Karten ================= */
// Jede Karte: Farben/Licht + Boxen [x, z, Breite, Tiefe, Höhe, Typ]. Spielfeld ist immer 44 × 44 m.
const MAPS = [
  { id: 'fabrik', name: 'Fabrik', desc: 'Klassische Industriehalle mit Kisten, Säulen und einer erhöhten Plattform.',
    sky: 0xa8c4de, fog: [30, 90], hemi: [0xcfe3ff, 0x6b5a45, .75], sun: [0xfff0d6, .9],
    floor: { base: '#6b6862' }, wall: { a: '#9599a1', b: '#7f838b' }, crate: { a: '#a06f38', f: '#5b3b19', x: '#6e4a22' },
    cap: 0x3b3f46, bandHi: 0x35e0ff, bandLo: 0xff8a2b, hazard: true,
    mk: ['rgba(232,185,35,.75)', 'rgba(255,255,255,.28)', 'rgba(255,138,43,.7)'], spawn: [6, 18],
    boxes: [
      [0, 0, 3, 3, 3.2, 'wall'],
      [-8, -6, 2, 2, 2, 'crate'], [8, -8, 2, 2, 2, 'crate'], [-9, 7, 2, 2, 2, 'crate'], [9, 8, 2, 2, 2, 'crate'],
      [-12, 0, 1.4, 1.4, 1, 'crate'], [-4, 5, 1.4, 1.4, 1, 'crate'],
      [0, -12, 1, 6, 2.5, 'wall'], [0, 12, 1, 6, 2.5, 'wall'],
      [-14, -15, 8, 1, 2.5, 'wall'], [14, -15, 8, 1, 2.5, 'wall'], [-14, 15, 8, 1, 2.5, 'wall'],
      [-5, -15, 1.2, 1.2, 4, 'wall'], [5, 15, 1.2, 1.2, 4, 'wall'], [-17, 5, 1.2, 1.2, 4, 'wall'],
      [11.8, 0, 2.2, 3, .8, 'crate'], [16.5, 0, 7, 8, 1.6, 'wall'],   // Stufe + Plattform
    ] },
  { id: 'wueste', name: 'Wüstenruine', desc: 'Sonnenverbrannte Tempelruine mit Säulen, Mauerresten und Dünen.',
    sky: 0xe9c99a, fog: [25, 80], hemi: [0xfff1d0, 0x9a7b4f, .85], sun: [0xffe2b0, 1.05],
    floor: { base: '#c8a468', line: 'rgba(120,85,40,.25)', edge: 'rgba(120,85,40,.35)', rivets: false },
    wall: { a: '#cdb48c', b: '#b49a74', streak: 'rgba(120,80,40,.2)', rivets: false },
    crate: { a: '#8a5f2c', f: '#4a3014', x: '#5c3d1a' },
    cap: 0x7a6440, bandHi: 0xffd27a, bandLo: 0xc4552a, hazard: false,
    mk: ['rgba(120,80,40,.5)', 'rgba(255,255,255,.2)', 'rgba(196,85,42,.7)'], spawn: [0, 18],
    boxes: [
      [0, 0, 6, 6, 1.6, 'wall'],
      [0, -4.2, 3, 2.4, .8, 'crate'], [0, 4.2, 3, 2.4, .8, 'crate'], [-4.2, 0, 2.4, 3, .8, 'crate'], [4.2, 0, 2.4, 3, .8, 'crate'],
      [-2.4, -2.4, 1, 1, 4, 'wall'], [2.4, -2.4, 1, 1, 4, 'wall'], [-2.4, 2.4, 1, 1, 4, 'wall'], [2.4, 2.4, 1, 1, 4, 'wall'],
      [-12, -10, 7, 1, 2.5, 'wall'], [12, 10, 7, 1, 2.5, 'wall'], [-12, 10, 1, 7, 2.5, 'wall'], [12, -10, 1, 7, 2.5, 'wall'],
      [-17, -17, 1.4, 1.4, 4, 'wall'], [17, -17, 1.4, 1.4, 4, 'wall'], [-17, 17, 1.4, 1.4, 4, 'wall'], [17, 17, 1.4, 1.4, 4, 'wall'],
      [-7, -15, 2, 2, 2, 'crate'], [7, -15, 2, 2, 2, 'crate'], [-18, 0, 2, 2, 2, 'crate'], [18, 0, 2, 2, 2, 'crate'], [-7, 14, 2, 2, 2, 'crate'],
      [-9, -4, 1.4, 1.4, 1, 'crate'], [9, 4, 1.4, 1.4, 1, 'crate'],
      [-20, -8, 3, 5, .8, 'crate'], [20, 8, 3, 5, .8, 'crate'],       // Dünen
    ] },
  { id: 'cyber', name: 'Neon-Labor', desc: 'Dunkle Forschungsanlage mit Neonlicht, Windmühlen-Mauern und Eckplattformen.',
    sky: 0x0b1020, fog: [18, 60], hemi: [0x7f8cff, 0x1a2036, .8], sun: [0x9fb4ff, .5],
    floor: { base: '#161b2b', line: 'rgba(53,224,255,.25)', edge: 'rgba(53,224,255,.55)', rivets: false },
    wall: { a: '#2b3350', b: '#1f2640', edge: 'rgba(53,224,255,.55)', streak: 'rgba(53,224,255,.12)', rivets: false },
    crate: { a: '#4a3a78', f: '#2a2050', x: '#38295f' },
    cap: 0x15192a, bandHi: 0x35e0ff, bandLo: 0xff3df0, hazard: false,
    mk: ['rgba(53,224,255,.8)', 'rgba(255,61,240,.4)', 'rgba(53,224,255,.8)'], spawn: [0, 18],
    boxes: [
      [-3.5, -5, 7, 1, 2.8, 'wall'], [5, -3.5, 1, 7, 2.8, 'wall'], [3.5, 5, 7, 1, 2.8, 'wall'], [-5, 3.5, 1, 7, 2.8, 'wall'],
      [-15, -15, 6, 6, 1.6, 'wall'], [15, -15, 6, 6, 1.6, 'wall'], [-15, 15, 6, 6, 1.6, 'wall'], [15, 15, 6, 6, 1.6, 'wall'],
      [-15, -11, 3, 2, .8, 'crate'], [15, -11, 3, 2, .8, 'crate'], [-15, 11, 3, 2, .8, 'crate'], [15, 11, 3, 2, .8, 'crate'],
      [-11, 0, 1.2, 1.2, 4, 'wall'], [11, 0, 1.2, 1.2, 4, 'wall'], [0, -13, 1.2, 1.2, 4, 'wall'], [0, 13, 1.2, 1.2, 4, 'wall'],
      [-8, -9, 1.6, 1.6, 1.4, 'crate'], [8, -9, 1.6, 1.6, 1.4, 'crate'], [-8, 9, 1.6, 1.6, 1.4, 'crate'], [8, 9, 1.6, 1.6, 1.4, 'crate'],
      [-20, 0, 1, 8, 2.8, 'wall'], [20, 0, 1, 8, 2.8, 'wall'],
    ] },
  { id: 'frost', name: 'Frostbasis', desc: 'Verschneite Basis mit zwei Bunkern, Schneewällen und Aussichtsplattformen.',
    sky: 0xc9dcee, fog: [22, 70], hemi: [0xeaf4ff, 0x8aa0b8, 1], sun: [0xffffff, .8],
    floor: { base: '#dbe6f1', line: 'rgba(90,120,150,.25)', edge: 'rgba(90,120,150,.4)', rivets: false },
    wall: { a: '#9fb6cc', b: '#869db5', edge: 'rgba(255,255,255,.35)', streak: 'rgba(60,90,120,.15)' },
    crate: { a: '#6f8aa6', f: '#3f566b', x: '#4d667f' },
    cap: 0xdfeaf5, bandHi: 0x4ab8ff, bandLo: 0xff5a3a, hazard: true,
    mk: ['rgba(40,90,140,.5)', 'rgba(40,90,140,.35)', 'rgba(255,90,58,.7)'], spawn: [0, 18],
    boxes: [
      [-20, 0, 1, 10, 3, 'wall'], [-17, -5, 7, 1, 3, 'wall'], [-17, 5, 7, 1, 3, 'wall'], [-17, 0, 1.6, 1.6, 1.2, 'crate'],   // Bunker West
      [20, 0, 1, 10, 3, 'wall'], [17, -5, 7, 1, 3, 'wall'], [17, 5, 7, 1, 3, 'wall'], [17, 0, 1.6, 1.6, 1.2, 'crate'],        // Bunker Ost
      [0, 0, 3, 3, 2.4, 'wall'], [0, -6, 6, 1, 1.3, 'wall'], [0, 6, 6, 1, 1.3, 'wall'],
      [-7, 0, 2, 6, .8, 'crate'], [7, 0, 2, 6, .8, 'crate'],
      [-9, -13, 2, 2, 2, 'crate'], [9, -13, 2, 2, 2, 'crate'], [-9, 13, 2, 2, 2, 'crate'], [9, 13, 2, 2, 2, 'crate'],
      [-5, -17, 1.4, 1.4, 4, 'wall'], [5, -17, 1.4, 1.4, 4, 'wall'], [-5, 17, 1.4, 1.4, 4, 'wall'], [5, 17, 1.4, 1.4, 4, 'wall'],
      [0, -11, 8, 3, 1.6, 'wall'], [0, -8.7, 3, 1.6, .8, 'crate'], [0, 11, 8, 3, 1.6, 'wall'], [0, 8.7, 3, 1.6, .8, 'crate'],   // Plattformen
    ] },
];
Object.assign(MAPS[0], { grime: { n: 34, lp: .12, dark: '20,16,10', light: '255,255,255', a: [.06, .14] }, pools: true }); MAPS[0].wall.kind = 'steel';
Object.assign(MAPS[1], { grime: { n: 30, lp: .5, dark: '120,85,40', light: '255,236,190', a: [.05, .12] }, drift: '#d3b278' }); MAPS[1].floor.kind = 'sand'; MAPS[1].wall.kind = 'sand';
Object.assign(MAPS[2], { grime: { n: 22, lp: .3, dark: '0,0,10', light: '53,224,255', a: [.03, .07] } }); MAPS[2].floor.kind = 'lab'; MAPS[2].wall.kind = 'lab';
Object.assign(MAPS[3], { grime: { n: 30, lp: .7, dark: '70,100,140', light: '255,255,255', a: [.08, .18] }, drift: '#f1f6fb' }); MAPS[3].floor.kind = 'ice'; MAPS[3].wall.kind = 'ice';
settings.map = clamp(settings.map | 0, 0, MAPS.length - 1);

const H = CFG.half;
const WALL_H = 5;    // Höhe der Aussenwände
const OUTER = [[0, -H - .5, H * 2 + 2, 1, WALL_H, 'wall'], [0, H + .5, H * 2 + 2, 1, WALL_H, 'wall'], [-H - .5, 0, 1, H * 2, WALL_H, 'wall'], [H + .5, 0, 1, H * 2, WALL_H, 'wall']];
const solids = [];        // Kollisionsboxen
const wallMeshes = [];    // Mesh-Liste für Sichtlinie
const staticMeshes = [];  // + Boden für Schüsse
let curMap = null, mapGroup = null;
const TX = {};            // Texturen/Materialien der aktuellen Karte

function addBox(x, z, w, d, h, type) {
  const tex = (type === 'crate' ? TX.crate : TX.wall).clone(); tex.needsUpdate = true;
  tex.repeat.set(Math.max(1, Math.round(Math.max(w, d) / 2)), Math.max(1, Math.round(h / 2)));
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: type === 'crate' ? .005 : .006, roughness: .9 }));
  m.position.set(x, h / 2, z); m.castShadow = m.receiveShadow = true;
  mapGroup.add(m); wallMeshes.push(m); staticMeshes.push(m);
  solids.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, top: h });
  return m;
}
function decorateBox(x, z, w, d, h, type) {                             // Deko ohne Einfluss auf Kollision & Schüsse
  const cap = new THREE.Mesh(new THREE.BoxGeometry(w + .1, .12, d + .1), TX.cap);
  cap.position.set(x, h - .05, z); cap.castShadow = true; mapGroup.add(cap);
  if (type !== 'wall') return;
  let baseMat = TX.dark;
  if (TX.hazard) {
    const ht = TX.hazard.clone(); ht.needsUpdate = true; ht.repeat.set(Math.max(1, Math.round(Math.max(w, d) / 1.5)), 1);
    baseMat = new THREE.MeshStandardMaterial({ map: ht, roughness: .8 });
  }
  const base = new THREE.Mesh(new THREE.BoxGeometry(w + .04, .35, d + .04), baseMat);
  base.position.set(x, .175, z); mapGroup.add(base);
  if (h >= 2.5) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + .05, .07, d + .05), h >= 5 ? TX.hi : TX.lo);
    band.position.set(x, h >= 5 ? 4.2 : h - .3, z); mapGroup.add(band);
  }
}
function disposeGroup(g) {
  g.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
  });
}
/* ================= Karten-Dekor (nur Optik: keine Kollision, kein Einfluss auf Schüsse) ================= */
const mapAnims = [];                                                    // Animationen der aktuellen Karte (Lüfter, Flammen, Neon …)
const glowCache = {};
const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const seeded = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const stdMat = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: .85 }, o || {}));
const wallSides = [[0, -H, 0], [0, H, Math.PI], [H, 0, -Math.PI / 2], [-H, 0, Math.PI / 2]];   // Aussenwände: Mitte + Blickrichtung nach innen
const isPillar = (w, d, h, type) => type === 'wall' && w <= 1.6 && d <= 1.6 && h >= 4;
function wallPos(wi, s, lz) {                                           // Punkt an Aussenwand wi: s entlang der Wand, lz in die Arena hinein
  const [wx, wz, ry] = wallSides[wi];
  return [wx + s * Math.cos(ry) + lz * Math.sin(ry), wz - s * Math.sin(ry) + lz * Math.cos(ry), ry];
}
function onWalls(fn) {                                                  // Gruppe pro Aussenwand: lokal +z = in die Arena, x = entlang der Wand
  wallSides.forEach(([x, z, ry], i) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; mapGroup.add(g); fn(g, i); });
}
function deco(geo, mat, x, y, z, o) {
  o = o || {};
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
  if (o.r) m.rotation.set(o.r[0], o.r[1], o.r[2]);
  m.castShadow = !!o.cast; m.receiveShadow = true;
  (o.parent || mapGroup).add(m); return m;
}
function addLight(col, intensity, dist, x, y, z) {
  const l = new THREE.PointLight(col, intensity, dist, 1.5); l.position.set(x, y, z); mapGroup.add(l); return l;
}
function glowSprite(x, y, z, size, col, op, parent) {                   // weicher Lichtschein (additiv)
  let t = glowCache[col];
  if (!t) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), r = col >> 16 & 255, gg = col >> 8 & 255, b = col & 255, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${r},${gg},${b},1)`); gr.addColorStop(.35, `rgba(${r},${gg},${b},.35)`); gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    t = glowCache[col] = track(new THREE.CanvasTexture(c));
  }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
  sp.position.set(x, y, z); sp.scale.setScalar(size); (parent || mapGroup).add(sp); return sp;
}
function dotTex() {
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.5, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return track(new THREE.CanvasTexture(c));
}
function addParticles(o) {                                              // Schwebteilchen: Schnee, Staub, Funken …
  const n = o.n, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), ph = new Float32Array(n), R = seeded(o.seed || 7), cc = new THREE.Color(), cols = [].concat(o.color);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (R() * 2 - 1) * H; pos[i * 3 + 1] = o.y0 + R() * (o.y1 - o.y0); pos[i * 3 + 2] = (R() * 2 - 1) * H;
    cc.setHex(cols[i % cols.length]); col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b; ph[i] = R() * 6.28;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size: o.size, map: dotTex(), vertexColors: true, transparent: true, opacity: o.op, depthWrite: false, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; mapGroup.add(pts);
  const QF = [.35, .7, 1];
  mapAnims.push((dt, t) => {
    geo.setDrawRange(0, Math.ceil(n * QF[settings.quality]));
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      let x = pos[j] + (o.vel[0] + Math.sin(t * .7 + ph[i]) * o.sway) * dt, y = pos[j + 1] + o.vel[1] * dt, z = pos[j + 2] + (o.vel[2] + Math.cos(t * .6 + ph[i]) * o.sway) * dt;
      if (x > H) x -= H * 2; else if (x < -H) x += H * 2;
      if (z > H) z -= H * 2; else if (z < -H) z += H * 2;
      if (y < o.y0) y = o.y1; else if (y > o.y1) y = o.y0;
      pos[j] = x; pos[j + 1] = y; pos[j + 2] = z;
    }
    geo.attributes.position.needsUpdate = true;
  });
}
function instanced(geo, mat, list, o) {                                 // viele gleiche Teile in einem Draw-Call: [x, y, z, sx, sy, sz, yaw, pitch, roll]
  if (!list.length) return null;
  o = o || {};
  const im = new THREE.InstancedMesh(geo, mat, list.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  list.forEach((a, i) => { e.set(a[7] || 0, a[6] || 0, a[8] || 0); q.setFromEuler(e); p.set(a[0], a[1], a[2]); s.set(a[3], a[4], a[5]); m4.compose(p, q, s); im.setMatrixAt(i, m4); });
  im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; im.castShadow = !!o.cast; im.receiveShadow = true; mapGroup.add(im); return im;
}
function wallDrifts(R, mat, h0, h1) {                                   // Sand-/Schneehaufen an den Aussenwänden
  const L = [], rr = (a, b) => a + R() * (b - a);
  for (let wi = 0; wi < 4; wi++) for (let s = -H + 1; s < H - 1; s += rr(2.2, 4.6)) {
    const p = wallPos(wi, s, rr(-.1, .25));
    L.push([p[0], 0, p[1], rr(1.3, 2.8), rr(h0, h1), rr(.75, 1.4), p[2]]);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) L.push([sx * (H - 1.1), 0, sz * (H - 1.1), 2.4, h1 * 1.2, 2.4, rr(0, 3)]);
  return instanced(new THREE.SphereGeometry(1, 12, 7), mat, L);
}

/* ---- Boden-Overlay: Ambient-Occlusion unter allen Blöcken, grosse Flecken, Lichtpfützen ---- */
function makeGrime(M, all) {
  const S = 1024, k = S / (H * 2), c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), R = seeded(MAPS.indexOf(M) * 977 + 13), rr = (a, b) => a + R() * (b - a);
  const G = M.grime || { n: 24, lp: .2, dark: '0,0,0', light: '255,255,255', a: [.05, .12] };
  for (let i = 0; i < G.n; i++) {                                       // grosse Flecken: Abnutzung, Schmutz, Verwehungen
    const x = rr(0, S), y = rr(0, S), r = rr(30, 120), col = R() < G.lp ? G.light : G.dark, gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${col},${rr(G.a[0], G.a[1]).toFixed(3)})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  if (M.pools) for (let wi = 0; wi < 4; wi++) for (const s of [-15, -5, 5, 15]) {   // Lichtkegel der Wandlampen
    const p = wallPos(wi, s, 4), px = S / 2 + p[0] * k, py = S / 2 + p[1] * k, r = 5.5 * k, gr = g.createRadialGradient(px, py, 0, px, py, r);
    gr.addColorStop(0, 'rgba(255,226,160,.16)'); gr.addColorStop(1, 'rgba(255,226,160,0)');
    g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2);
  }
  for (const [x, z, w, d] of all) for (let n = 0; n < 7; n++) {         // weicher Kontaktschatten rund um jeden Block
    const e = (.12 + n * .17) * k;
    g.fillStyle = `rgba(0,0,0,${(.085 * (1 - n / 7)).toFixed(3)})`;
    g.fillRect(S / 2 + (x - w / 2) * k - e, S / 2 + (z - d / 2) * k - e, w * k + e * 2, d * k + e * 2);
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return track(t);
}
function makeNeon() {                                                   // leuchtende Bodenlinien (additiv)
  const S = 1024, k = S / (H * 2), c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const poly = pts => () => { pts.forEach(([x, z], i) => { const a = S / 2 + x * k, b = S / 2 + z * k; i ? g.lineTo(a, b) : g.moveTo(a, b); }); };
  const neon = (col, w, draw) => {
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.shadowColor = col; g.shadowBlur = 16; g.strokeStyle = col; g.lineWidth = w * k; g.beginPath(); draw(); g.stroke();
    g.shadowBlur = 0; g.strokeStyle = '#fff'; g.globalAlpha = .55; g.lineWidth = w * k * .35; g.beginPath(); draw(); g.stroke(); g.globalAlpha = 1;
  };
  neon('#35e0ff', .1, poly([[-19, -19], [19, -19], [19, 19], [-19, 19], [-19, -19]]));
  neon('#ff3df0', .07, () => g.arc(S / 2, S / 2, 9 * k, 0, 6.2832));
  for (const s of [-1, 1]) {
    neon('#35e0ff', .06, poly([[0, s * 9], [0, s * 19]]));
    neon('#35e0ff', .06, poly([[s * 9, 0], [s * 19, 0]]));
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return track(t);
}
/* ---- Fabrik: Rohre, Rippen, Lampen, drehende Lüfter, Warnringe ---- */
function decoFabrik(M, all) {
  const steel = stdMat(0x6a7380, { metalness: .45, roughness: .5 }), copper = stdMat(0xb2713a, { metalness: .5, roughness: .45 });
  const dark = stdMat(0x23262b, { roughness: .8 }), rib = stdMat(0x4a4f58, { metalness: .3, roughness: .7 }), lampMat = new THREE.MeshBasicMaterial({ color: 0xfff1c9 });
  let hzMat = dark;
  if (TX.hazard) { const t = TX.hazard.clone(); t.needsUpdate = true; t.repeat.set(2, 1); hzMat = stdMat(0xffffff, { map: t, roughness: .8 }); }
  const pipeGeo = new THREE.CylinderGeometry(1, 1, H * 2, 12); pipeGeo.rotateZ(Math.PI / 2);
  const fan = (g, s) => {
    deco(new THREE.TorusGeometry(.64, .07, 8, 24), steel, s, 3.3, .12, { parent: g });
    deco(new THREE.CircleGeometry(.6, 20), dark, s, 3.3, .07, { parent: g });
    const bl = new THREE.Group(); bl.position.set(s, 3.3, .1); g.add(bl);
    for (let k = 0; k < 4; k++) { const pv = new THREE.Group(); pv.rotation.z = k * Math.PI / 2 + .3; bl.add(pv); deco(bx(.5, .14, .03), steel, .3, 0, 0, { parent: pv }); }
    deco(new THREE.CylinderGeometry(.1, .1, .06, 12), dark, 0, 0, 0, { parent: bl, r: [Math.PI / 2, 0, 0] });
    mapAnims.push(dt => { bl.rotation.z += dt * 4; });
  };
  onWalls((g, wi) => {
    for (let s = -H + 4; s < H - 3; s += 8) deco(bx(.4, 5, .2), rib, s, 2.5, .1, { parent: g });                  // Stützrippen
    const p1 = deco(pipeGeo, copper, 0, 3.55, .32, { parent: g }); p1.scale.set(1, .13, .13);                     // Rohre mit Schellen
    const p2 = deco(pipeGeo, steel, 0, 3.12, .3, { parent: g }); p2.scale.set(1, .08, .08);
    for (let s = -H + 2.5; s < H; s += 5) deco(bx(.18, .5, .14), dark, s, 3.34, .2, { parent: g });
    for (const s of [-15, -5, 5, 15]) {                                                                           // Wandlampen
      deco(bx(.8, .2, .3), dark, s, 4.5, .15, { parent: g });
      deco(bx(.64, .07, .14), lampMat, s, 4.4, .24, { parent: g });
      glowSprite(s, 4.2, .6, 3.4, 0xffd890, .5, g);
    }
    if (wi < 2) for (const s of [-14, 0, 14]) fan(g, s);
  });
  const beacons = [];
  all.forEach(([x, z, w, d, h, type], idx) => {
    if (idx < 4 || !isPillar(w, d, h, type)) return;
    [1.1, 2.0].forEach(y => deco(bx(w + .06, .28, d + .06), hzMat, x, y, z));                                     // Warnringe an den Säulen
    deco(new THREE.SphereGeometry(.11, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff6a2b }), x, h + .14, z);  // blinkende Warnlampe
    beacons.push([glowSprite(x, h + .2, z, 1.6, 0xff6a2b, .6), idx]);
  });
  mapAnims.push((dt, t) => beacons.forEach(([s, i]) => { s.material.opacity = Math.sin(t * 3.5 + i * 1.7) > 0 ? .75 : .12; }));
  addParticles({ n: 120, color: 0xfff0d0, size: .05, op: .35, vel: [0, .05, 0], sway: .15, y0: .3, y1: 5, seed: 3 });
}

/* ---- Wüstenruine: Sandstein-Zinnen, Verwehungen, Kiesel, Fackeln, Flugsand ---- */
function decoDesert(M, all, metas) {
  const R = seeded(4242), rr = (a, b) => a + R() * (b - a), sandMat = stdMat(0xffffff, { map: TX.drift, roughness: 1 });
  const bronze = stdMat(0x3a2b1d, { metalness: .5, roughness: .55 });
  wallDrifts(R, sandMat, .22, .5);
  const tops = [];                                                      // zerfallene Mauerkronen
  all.forEach(([x, z, w, d, h, type]) => {
    if (type !== 'wall' || h < 2.5 || isPillar(w, d, h, type)) return;
    const alongX = w >= d, len = alongX ? w : d, th = Math.min(w, d) - .14, n = Math.max(2, Math.round(len / 1.1)), seg = len / n;
    for (let i = 0; i < n; i++) {
      if (R() < .4) continue;
      const c = -len / 2 + seg * (i + .5), bh = rr(.14, .6), bw = seg * rr(.6, .95);
      tops.push(alongX ? [x + c, h + bh / 2 - .02, z, bw, bh, th] : [x, h + bh / 2 - .02, z + c, th, bh, bw]);
    }
  });
  instanced(bx(1, 1, 1), sandMat, tops, { cast: true });
  const rocks = [];                                                     // Kiesel und Geröll
  for (let i = 0, tries = 0; i < 40 && tries < 200; tries++) {
    const x = rr(-20, 20), z = rr(-20, 20), s = rr(.08, .22);
    if (solids.some(b => x > b.minX - .5 && x < b.maxX + .5 && z > b.minZ - .5 && z < b.maxZ + .5)) continue;
    rocks.push([x, s * .3, z, s * rr(.9, 1.5), s * rr(.5, .9), s * rr(.9, 1.5), rr(0, 6.28), rr(0, .5)]); i++;
  }
  instanced(new THREE.DodecahedronGeometry(1, 0), stdMat(0x8d7452, { flatShading: true, roughness: 1 }), rocks, { cast: true });
  const torches = [];
  all.forEach(([x, z, w, d, h, type], idx) => {                         // Säulen: Sockel, Kapitell, Feuerschale
    if (idx < 4 || !isPillar(w, d, h, type)) return;
    deco(bx(w + .5, .4, d + .5), sandMat, x, .2, z, { cast: true });
    deco(bx(w + .42, .32, d + .42), sandMat, x, h - .14, z, { cast: true });
    deco(new THREE.CylinderGeometry(.42, .24, .3, 10), bronze, x, h + .17, z, { cast: true });
    torches.push([glowSprite(x, h + .8, z, 1.7, 0xff8a2b, .85), glowSprite(x, h + .7, z, .8, 0xffe0a0, .9), Math.abs(x) > 10 ? addLight(0xff9a45, 1.15, 14, x, h + 1, z) : null, idx]);   // Licht nur an den 4 Eck-Säulen
  });
  mapAnims.push((dt, t) => torches.forEach(([f1, f2, L, i]) => {
    const fl = 1 + .1 * Math.sin(t * 13 + i * 2) + .06 * Math.sin(t * 21 + i);
    f1.scale.setScalar(1.7 * fl); f2.scale.setScalar(.8 * fl); if (L) L.intensity = 1.15 * fl;
  }));
  addParticles({ n: 260, color: 0xe9cf9a, size: .09, op: .5, vel: [2.4, .04, .7], sway: .6, y0: .1, y1: 4.5, seed: 11 });
}

/* ---- Neon-Labor: Neonleisten, Hologramm-Ringe, Farblichter, Bodenlinien ---- */
function decoCyber(M, all) {
  const cy = new THREE.MeshBasicMaterial({ color: 0x35e0ff }), mg = new THREE.MeshBasicMaterial({ color: 0xff3df0 }), dark = stdMat(0x0d1220, { roughness: .6, metalness: .3 });
  onWalls((g, wi) => {
    deco(bx(H * 2, .08, .05), cy, 0, .5, .03, { parent: g });
    deco(bx(H * 2, .08, .05), mg, 0, 4.55, .03, { parent: g });
    for (const s of [-19.5, -6.5, 6.5, 19.5]) deco(bx(.07, 5, .05), cy, s, 2.5, .03, { parent: g });
  });
  const holo = [], beamMat = new THREE.MeshBasicMaterial({ color: 0x35e0ff, transparent: true, opacity: .14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  all.forEach(([x, z, w, d, h, type], idx) => {
    if (idx < 4) return;
    if (isPillar(w, d, h, type)) {
      [1, 2.3].forEach(y => deco(bx(w + .05, .06, d + .05), cy, x, y, z));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) deco(bx(.05, h - .6, .05), cy, x + sx * (w / 2 + .01), h / 2 + .1, z + sz * (d / 2 + .01));
      deco(new THREE.CylinderGeometry(.4, .4, 1.2, 14, 1, true), beamMat, x, h + .6, z);
      holo.push([deco(new THREE.TorusGeometry(.85, .025, 6, 36), cy, x, h + 1.3, z), deco(new THREE.TorusGeometry(1.05, .02, 6, 36), mg, x, h + 1.3, z), h, idx]);
    } else if (type === 'wall' && h <= 1.8 && w >= 5) deco(bx(w + .05, .06, d + .05), mg, x, h - .35, z);   // Neon-Gürtel an den Plattformen
  });
  const neonMat = new THREE.MeshBasicMaterial({ map: makeNeon(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const neon = new THREE.Mesh(new THREE.PlaneGeometry(H * 2, H * 2), neonMat); neon.rotation.x = -Math.PI / 2; neon.position.y = .014; neon.renderOrder = 1; mapGroup.add(neon);
  [[-1, -1, 0x35e0ff], [1, -1, 0xff3df0], [-1, 1, 0xff3df0], [1, 1, 0x35e0ff]].forEach(([sx, sz, c]) => addLight(c, 1.15, 24, sx * 15, 3.4, sz * 15));
  mapAnims.push((dt, t) => {
    neonMat.opacity = .8 + .2 * Math.sin(t * 2.2);
    holo.forEach(([r1, r2, h, i]) => { r1.rotation.x = t * 1.1 + i; r2.rotation.y = t * 1.5 + i; r1.position.y = r2.position.y = h + 1.3 + Math.sin(t * 1.6 + i) * .1; });
  });
  addParticles({ n: 160, color: [0x35e0ff, 0xff3df0], size: .12, op: .8, vel: [0, .35, 0], sway: .25, y0: .2, y1: 6, add: true, seed: 5 });
}

/* ---- Frostbasis: Schneehauben, Eiszapfen, Fensterlicht, Eisflächen, Schneefall ---- */
function decoFrost(M, all) {
  const R = seeded(909), rr = (a, b) => a + R() * (b - a);
  const snow = stdMat(0xf4f9ff, { roughness: 1 }), driftMat = stdMat(0xffffff, { map: TX.drift, roughness: 1 });
  const iceMat = stdMat(0xcfeaff, { roughness: .12, transparent: true, opacity: .85, emissive: 0x1b3a55 });
  const frame = stdMat(0x2b333d, { roughness: .8 }), win = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
  const ic = [];
  all.forEach(([x, z, w, d, h, type], idx) => {
    deco(bx(w + .26, .1, d + .26), snow, x, h - .03, z, { cast: true });                     // Schneehaube mit Überhang
    if (h >= 2.4) {                                                                           // Eiszapfen unter dem Überhang
      const sides = idx < 4 ? ['S', 'N', 'E', 'W'][idx] : 'NSEW';
      for (const sd of sides) {
        const alongX = sd === 'N' || sd === 'S', len = alongX ? w : d, off = (alongX ? d : w) / 2 + .12, sgn = sd === 'S' || sd === 'E' ? 1 : -1, n = Math.max(2, Math.floor(len / .6));
        for (let i = 0; i < n; i++) {
          if (R() < .25) continue;
          const t = -len / 2 + (i + .5 + (R() - .5) * .6) * len / n, l = rr(.15, .6), r = rr(.03, .07);
          ic.push(alongX ? [x + t, h - .06, z + sgn * off, r, l, r] : [x + sgn * off, h - .06, z + t, r, l, r]);
        }
      }
    }
    if (idx >= 4 && type === 'wall' && w === 1 && d === 10) {                                 // Bunker: warm beleuchtete Fenster
      const sg = x < 0 ? 1 : -1;
      for (const zz of [-3, 0, 3]) {
        deco(bx(.06, .86, 1.26), frame, x + sg * .53, 1.7, z + zz);
        deco(bx(.04, .7, 1.1), win, x + sg * .56, 1.7, z + zz);
        glowSprite(x + sg * .9, 1.7, z + zz, 3, 0xffb86a, .4);
      }
      addLight(0xffb870, .9, 11, x + sg * 1.6, 2.1, z);
    }
  });
  const cone = new THREE.ConeGeometry(1, 1, 6, 1); cone.rotateX(Math.PI); cone.translate(0, -.5, 0);   // Spitze nach unten, Ansatz bei y = 0
  instanced(cone, iceMat, ic);
  wallDrifts(R, driftMat, .25, .6);
  const patchMat = stdMat(0xb9e1ff, { roughness: .06, metalness: .15, transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const patchGeo = new THREE.CircleGeometry(1, 28); patchGeo.rotateX(-Math.PI / 2);
  for (let i = 0, tries = 0; i < 8 && tries < 80; tries++) {                                  // spiegelnde Eisflächen
    const x = rr(-19, 19), z = rr(-19, 19), r = rr(1.1, 2.4);
    if (solids.some(b => x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r)) continue;
    const m = deco(patchGeo, patchMat, x, .014 + i * .0008, z); m.scale.set(r, 1, r * rr(.55, .9)); m.rotation.y = rr(0, 3.14); m.receiveShadow = false; i++;
  }
  addParticles({ n: 700, color: 0xffffff, size: .07, op: .8, vel: [0, -1.3, 0], sway: .5, y0: 0, y1: 14, seed: 17 });
}
const DECO = { fabrik: decoFabrik, wueste: decoDesert, cyber: decoCyber, frost: decoFrost };
function buildMap(i) {
  const M = MAPS[i];
  clearActors();
  if (mapGroup) { scene.remove(mapGroup); disposeGroup(mapGroup); }
  mapTex.forEach(t => t.dispose()); mapTex = [];
  mapGroup = new THREE.Group(); scene.add(mapGroup);
  solids.length = wallMeshes.length = staticMeshes.length = 0;
  mapAnims.length = 0; for (const k in glowCache) delete glowCache[k];
  curMap = M; settings.map = i;

  scene.background.setHex(M.sky); scene.fog.color.setHex(M.sky); scene.fog.near = M.fog[0]; scene.fog.far = M.fog[1];
  hemiL.color.setHex(M.hemi[0]); hemiL.groundColor.setHex(M.hemi[1]); hemiL.intensity = M.hemi[2];
  sun.color.setHex(M.sun[0]); sun.intensity = M.sun[1];

  TX.floor = texFloor(M.floor); TX.wall = texWall(M.wall); TX.crate = texCrate(M.crate); TX.hazard = M.hazard ? texHazard() : null;
  TX.drift = M.drift ? texDrift(M.drift) : null;
  TX.cap = new THREE.MeshStandardMaterial({ color: M.cap, metalness: .6, roughness: .4 });
  TX.dark = new THREE.MeshStandardMaterial({ color: M.cap, roughness: .8 });
  TX.hi = new THREE.MeshBasicMaterial({ color: M.bandHi }); TX.lo = new THREE.MeshBasicMaterial({ color: M.bandLo });

  TX.floor.repeat.set(H / 2, H / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(H * 2, H * 2), new THREE.MeshStandardMaterial({ map: TX.floor, bumpMap: TX.floor, bumpScale: .004, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  mapGroup.add(floor); staticMeshes.push(floor);

  const metas = [];
  OUTER.forEach(a => metas.push({ m: addBox(...a), a })); M.boxes.forEach(a => metas.push({ m: addBox(...a), a }));
  OUTER.concat(M.boxes).forEach(a => decorateBox(...a));

  const marks = new THREE.Mesh(new THREE.PlaneGeometry(H * 2, H * 2),
    new THREE.MeshStandardMaterial({ map: makeMarks(M.mk), transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  marks.rotation.x = -Math.PI / 2; marks.position.y = .01; marks.receiveShadow = true; mapGroup.add(marks);

  const all = OUTER.concat(M.boxes);                                          // Boden-Overlay (Kontaktschatten, Flecken) + kartenspezifisches Dekor
  const grime = new THREE.Mesh(new THREE.PlaneGeometry(H * 2, H * 2),
    new THREE.MeshStandardMaterial({ map: makeGrime(M, all), transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  grime.rotation.x = -Math.PI / 2; grime.position.y = .006; grime.renderOrder = -1; grime.receiveShadow = true; mapGroup.add(grime);
  if (DECO[M.id]) DECO[M.id](M, all, metas);
}

/* ================= Kollision ================= */
function collide(p, r, feetY) {
  for (const b of solids) {
    if (feetY >= b.top - 0.1) continue;
    const cx = clamp(p.x, b.minX, b.maxX), cz = clamp(p.z, b.minZ, b.maxZ);
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
    else {
      const l = p.x - b.minX, rr = b.maxX - p.x, t = p.z - b.minZ, bt = b.maxZ - p.z, m = Math.min(l, rr, t, bt);
      if (m === l) p.x = b.minX - r; else if (m === rr) p.x = b.maxX + r;
      else if (m === t) p.z = b.minZ - r; else p.z = b.maxZ + r;
    }
  }
  const lim = CFG.half - r; p.x = clamp(p.x, -lim, lim); p.z = clamp(p.z, -lim, lim);
}
function groundAt(x, z, feetY) {
  let g = 0;
  for (const b of solids)
    if (x > b.minX - .25 && x < b.maxX + .25 && z > b.minZ - .25 && z < b.maxZ + .25 && feetY >= b.top - 0.1) g = Math.max(g, b.top);
  return g;
}

/* ================= Waffe (Ego-Ansicht) ================= */
const gun = new THREE.Group();

/* ---- Reflexions-Umgebung nur für die Waffe (Karten bleiben unverändert) ---- */
const gunEnv = (() => {
  try {
    const S = 64, faces = [];
    for (let i = 0; i < 6; i++) {                                         // Reihenfolge: +x, -x, +y, -y, +z, -z
      const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
      if (i === 2) { g.fillStyle = '#dfe8f2'; g.fillRect(0, 0, S, S); g.fillStyle = '#fff'; g.fillRect(S * .2, S * .2, S * .6, S * .18); }
      else if (i === 3) { g.fillStyle = '#17120e'; g.fillRect(0, 0, S, S); }
      else {
        const gr = g.createLinearGradient(0, 0, 0, S);
        gr.addColorStop(0, '#c4d2e2'); gr.addColorStop(.48, '#58606c'); gr.addColorStop(.52, '#1c1713'); gr.addColorStop(1, '#2c2118');
        g.fillStyle = gr; g.fillRect(0, 0, S, S);
        g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(S * .12, S * .1, S * .34, S * .1);
        g.fillStyle = 'rgba(255,150,70,.8)'; g.fillRect(S * .64, S * .28, S * .1, S * .36);
      }
      faces.push(c);
    }
    const t = new THREE.CubeTexture(faces); t.needsUpdate = true; return t;
  } catch (e) { return null; }
})();
const gmat = (color, metalness, roughness, extra) =>
  new THREE.MeshStandardMaterial(Object.assign({ color, metalness, roughness, envMap: gunEnv, envMapIntensity: .9 }, extra || {}));
const mMetal = gmat(0x3d424b, .62, .4);                                // Gunmetal (heller)
const mLight = gmat(0xa3acb8, .85, .28);                               // blanker Stahl
const mAccent = gmat(0xff8a2b, .3, .45, { emissive: 0x4a2000 });       // oranger Akzent
const mGrip = gmat(0x15171b, .1, .85);                                 // Gummi
const mPoly = gmat(0x2d3139, .25, .55);                                // Polymer
const mDm = gmat(0x1f2328, .7, .4);                                    // dunkles Metall
const mWhite = gmat(0xb4bcc8, .25, .42);                                // helles Polymer
const mOD = gmat(0x5d6a42, .25, .6);                                   // Olivgrün
const mBrass = gmat(0xc9a03e, .9, .32);
const mShell = gmat(0xa8282a, .1, .6);
const mWood = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#6e4727'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 70; i++) { g.fillStyle = 'rgba(' + (i % 2 ? '40,22,8' : '150,100,55') + ',' + (.08 + Math.random() * .18).toFixed(2) + ')'; g.fillRect(0, Math.random() * 128, 128, 1 + Math.random() * 2.5); }
  return gmat(0xffffff, .05, .62, { map: new THREE.CanvasTexture(c) });
})();
const mVoid = new THREE.MeshBasicMaterial({ color: 0x050607 });        // Schlitze, Öffnungen
const mGlowC = new THREE.MeshBasicMaterial({ color: 0x35e0ff });
const mGlowO = new THREE.MeshBasicMaterial({ color: 0xffa040 });
const mRed = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
const mGlass = new THREE.MeshBasicMaterial({ color: 0x35e0ff, transparent: true, opacity: .55 });

const models = {}; let curG = null;                                   // pro Waffe ein eigenes Modell
function newModel(id) { const g = new THREE.Group(); g.userData.parts = []; g.visible = false; gun.add(g); models[id] = g; curG = g; return g; }
function markStart() { curG.userData._s = curG.userData.parts.length; }
function markEnd(key) { curG.userData[key] = curG.userData.parts.slice(curG.userData._s); }   // markierte Teile: für die Nachladeanimation
function gunPart(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); curG.add(m); curG.userData.parts.push(m); return m;
}
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), C = (r, l, n = 12) => new THREE.CylinderGeometry(r, r, l, n), PI2 = Math.PI / 2;
const CT = (rFront, rRear, l, n = 16) => new THREE.CylinderGeometry(rRear, rFront, l, n);   // konisch, Achse entlang z (mit rx = PI2): vorne = rFront
const SPH = (r, n = 12) => new THREE.SphereGeometry(r, n, Math.max(6, n - 2));
function RB(w, h, d, r = .006) {                                       // abgerundeter Quader (Extrusion mit Fase)
  r = Math.min(r, w / 2.2, h / 2.2, d / 2.2);
  const bs = r * .55, bt = r * .55, ww = w - 2 * bs, hh = h - 2 * bs, rr = Math.max(.0005, r - bs), x = -ww / 2, y = -hh / 2, depth = Math.max(.0005, d - 2 * bt);
  const s = new THREE.Shape();
  s.moveTo(x + rr, y); s.lineTo(x + ww - rr, y); s.quadraticCurveTo(x + ww, y, x + ww, y + rr);
  s.lineTo(x + ww, y + hh - rr); s.quadraticCurveTo(x + ww, y + hh, x + ww - rr, y + hh);
  s.lineTo(x + rr, y + hh); s.quadraticCurveTo(x, y + hh, x, y + hh - rr);
  s.lineTo(x, y + rr); s.quadraticCurveTo(x, y, x + rr, y);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelSegments: 2, curveSegments: 3 });
  g.translate(0, 0, -depth / 2); return g;
}
function ticks(mat, x, y, z0, z1, n, w, h, d) { const g = B(w, h, d); for (let i = 0; i < n; i++) gunPart(g, mat, x, y, z0 + (z1 - z0) * i / (n - 1)); }   // Schienen-Zähne
function vents(x, y, z0, z1, n, h, d) { const g = B(.004, h, d); for (let i = 0; i < n; i++) [-1, 1].forEach(s => gunPart(g, mVoid, s * x, y, z0 + (z1 - z0) * i / (n - 1))); }   // Lüftungsschlitze (beide Seiten)
function trigger(y, z) {                                               // Abzugsbügel + Abzug
  gunPart(RB(.01, .008, .09, .002), mMetal, 0, y - .02, z + .005);
  gunPart(RB(.01, .034, .01, .002), mMetal, 0, y, z - .037);
  gunPart(B(.008, .026, .01), mLight, 0, y + .004, z + .018, -.3);
}

// ---- Sturmgewehr ----
newModel('rifle');
gunPart(RB(.074, .058, .40, .01), mMetal, 0, .033, -.02);              // oberer Verschlusskasten
gunPart(RB(.07, .064, .30, .01), mPoly, 0, -.03, .035);                // unterer Verschlusskasten
gunPart(RB(.076, .05, .1, .008), mDm, 0, -.058, -.075);                // Magazinschacht
gunPart(B(.052, .006, .13), mAccent, 0, .064, .075);                   // Farbstreifen
[-1, 1].forEach(s => {
  gunPart(B(.004, .026, .085), mVoid, s * .038, .038, .02);            // Auswurffenster
  gunPart(RB(.006, .02, .05, .003), mLight, s * .039, .03, .09);       // Wahlhebel-Platte
  gunPart(B(.003, .006, .15), mGlowO, s * .0375, .014, .04);           // Leuchtlinie
});
gunPart(RB(.032, .02, .04, .004), mDm, 0, .068, .2);                   // Spannhebel
gunPart(B(.026, .01, .5), mMetal, 0, .069, -.1);                       // Picatinny-Schiene
ticks(mLight, 0, .0755, -.34, .14, 17, .028, .004, .01);
gunPart(RB(.082, .084, .26, .014), mPoly, 0, 0, -.295);                // Handschutz
gunPart(RB(.09, .092, .012, .004), mDm, 0, 0, -.172);
gunPart(RB(.09, .092, .012, .004), mDm, 0, 0, -.418);
vents(.0425, 0, -.375, -.215, 5, .05, .018);
[-1, 1].forEach(s => {
  gunPart(RB(.008, .016, .12, .002), mMetal, s * .045, 0, -.35);       // Seitenschienen
  ticks(mLight, s * .0485, 0, -.405, -.295, 6, .004, .012, .008);
  gunPart(B(.003, .008, .15), mGlowO, s * .0425, -.03, -.29);
});
gunPart(CT(.012, .012, .1, 16), mLight, 0, .008, -.47, PI2);           // Lauf
gunPart(RB(.036, .034, .085, .008), mDm, 0, .008, -.59);               // Kompensator
[-.575, -.6].forEach(z => {
  [-1, 1].forEach(s => gunPart(B(.004, .016, .012), mVoid, s * .0185, .008, z));
  gunPart(B(.018, .004, .012), mVoid, 0, .0255, z);
});
gunPart(CT(.017, .017, .008, 16), mLight, 0, .008, -.64, PI2);
gunPart(RB(.012, .034, .014, .002), mMetal, 0, .058, -.41);            // Korn
gunPart(RB(.03, .09, .04, .008), mGrip, 0, -.088, -.36, .12);          // Frontgriff
gunPart(RB(.04, .016, .07, .004), mDm, 0, -.046, -.36);
gunPart(RB(.046, .13, .056, .012), mGrip, 0, -.105, .115, .32);        // Pistolengriff
gunPart(RB(.044, .04, .02, .006), mGrip, 0, -.08, .145, .32);
trigger(-.07, .04);
markStart(); gunPart(RB(.046, .1, .076, .008), mMetal, 0, -.1, -.065, -.08);        // Magazin (gebogen)
gunPart(RB(.046, .09, .076, .008), mMetal, 0, -.19, -.085, -.22);
gunPart(RB(.05, .012, .082, .004), mAccent, 0, -.243, -.097, -.22);
for (let i = 0; i < 3; i++) gunPart(B(.048, .004, .005), mVoid, 0, -.075 - i * .03, -.1 - i * .006, -.08);
[-1, 1].forEach(s => gunPart(B(.003, .03, .02), mGlowO, s * .0235, -.12, -.066, -.08)); markEnd('mag');
gunPart(CT(.018, .018, .16, 16), mDm, 0, 0, .26, PI2);                 // Pufferrohr
gunPart(RB(.054, .1, .15, .012), mPoly, 0, -.012, .29);                // Schaft
gunPart(RB(.044, .03, .12, .008), mGrip, 0, .04, .295, .08);           // Wangenauflage
gunPart(RB(.06, .108, .026, .006), mGrip, 0, -.012, .372);             // Schulterpolster
gunPart(RB(.02, .03, .03, .004), mLight, 0, -.07, .27);                // Schaftverriegelung
gunPart(RB(.016, .022, .014, .003), mDm, 0, .086, .13);                // Klappkimme

// ---- Maschinenpistole ----
newModel('smg');
gunPart(RB(.07, .08, .34, .012), mWhite, 0, -.012, 0);                 // Gehäuse (hell)
gunPart(RB(.066, .03, .34, .008), mDm, 0, .046, -.01);                 // Oberteil (dunkel)
gunPart(RB(.074, .074, .03, .008), mDm, 0, -.005, .185);               // Rückplatte
gunPart(B(.016, .005, .15), mGlowC, 0, .0615, -.03);                   // Leuchtstreifen
[-1, 1].forEach(s => {
  gunPart(B(.003, .006, .2), mGlowC, s * .0355, .03, -.02);
  gunPart(RB(.005, .022, .06, .003), mDm, s * .036, .012, .115);       // Anzeige (Rahmen)
  gunPart(B(.003, .004, .045), mGlowC, s * .0385, .017, .115);
  gunPart(B(.003, .004, .03), mGlowC, s * .0385, .008, .13);
  for (let i = 0; i < 3; i++) gunPart(B(.003, .004, .08), mDm, s * .0355, -.02 - i * .012, -.1);   // Rillen
  gunPart(RB(.006, .03, .08, .004), mGrip, s * .0355, -.03, -.06);     // Griffmulde
});
gunPart(RB(.08, .08, .17, .014), mDm, 0, 0, -.255);                    // Mantel
for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) [-1, 1].forEach(s => gunPart(C(.0078, .006, 10), mVoid, s * .0405, j ? -.02 : .02, -.205 - i * .036, 0, 0, PI2));
gunPart(CT(.014, .014, .14, 14), mLight, 0, .004, -.41, PI2);          // Lauf
gunPart(CT(.032, .032, .2, 20), mPoly, 0, .004, -.54, PI2);            // Schalldämpfer
[-.46, -.54, -.62].forEach(z => gunPart(CT(.034, .034, .01, 20), mLight, 0, .004, z, PI2));
gunPart(CT(.0335, .0335, .006, 20), mGlowC, 0, .004, -.5, PI2);        // Leuchtring
gunPart(CT(.022, .022, .006, 16), mVoid, 0, .004, -.643, PI2);
gunPart(RB(.036, .11, .04, .01), mGrip, 0, -.095, -.23, .14);          // Frontgriff
gunPart(RB(.044, .02, .07, .004), mDm, 0, -.047, -.23);
gunPart(RB(.046, .125, .052, .012), mGrip, 0, -.105, .1, .25);         // Pistolengriff
trigger(-.07, .035);
markStart(); gunPart(RB(.042, .2, .064, .01), mDm, 0, -.165, -.05, -.08);           // langes Magazin
gunPart(RB(.046, .012, .072, .004), mAccent, 0, -.268, -.073, -.08);
[-1, 1].forEach(s => gunPart(B(.003, .1, .012), mGlowC, s * .0215, -.15, -.05, -.08)); markEnd('mag');
[-1, 1].forEach(s => gunPart(CT(.008, .008, .22, 8), mLight, s * .026, .012, .3, PI2));   // Schulterstütze
gunPart(CT(.006, .006, .056, 8), mLight, 0, .012, .405, 0, 0, PI2);
[-1, 1].forEach(s => gunPart(CT(.005, .005, .09, 8), mLight, s * .026, -.03, .37, .5));
gunPart(RB(.056, .1, .016, .006), mGrip, 0, 0, .415);
gunPart(RB(.044, .018, .08, .004), mGrip, 0, .075, -.06);              // Mikro-Rotpunkt
[-1, 1].forEach(s => gunPart(B(.004, .034, .05), mGrip, s * .02, .1, -.06));
gunPart(B(.044, .006, .056), mGrip, 0, .12, -.06);
gunPart(B(.036, .034, .002), mGlass, 0, .1, -.086);
gunPart(B(.004, .004, .003), mRed, 0, .1, -.078);

// ---- Schrotflinte ----
newModel('shotgun');
gunPart(RB(.082, .098, .32, .012), mDm, 0, 0, .02);                    // Gehäuse
gunPart(RB(.05, .01, .1, .004), mAccent, 0, .052, 0);
[-1, 1].forEach(s => {
  gunPart(B(.004, .03, .1, .004), mVoid, s * .041, .016, 0);           // Auswurföffnung
  gunPart(RB(.008, .02, .03, .004), mLight, s * .042, -.02, .12);      // Sicherung
});
gunPart(CT(.023, .023, .66, 18), mLight, 0, .03, -.4, PI2);            // Lauf
gunPart(B(.014, .007, .6), mMetal, 0, .0585, -.4);                     // Laufschiene
gunPart(CT(.02, .02, .46, 16), mMetal, 0, -.027, -.3, PI2);            // Röhrenmagazin
gunPart(CT(.026, .026, .016, 16), mLight, 0, -.027, -.535, PI2);
gunPart(CT(.029, .026, .05, 18), mDm, 0, .03, -.735, PI2);             // Mündungsbremse
[-1, 1].forEach(s => { gunPart(B(.004, .014, .012), mVoid, s * .0292, .03, -.725); gunPart(B(.004, .014, .012), mVoid, s * .0292, .03, -.745); });
markStart(); gunPart(RB(.074, .07, .21, .014), mWood, 0, -.03, -.3);                // Pump-Vorderschaft
gunPart(RB(.078, .012, .2, .004), mGrip, 0, -.062, -.3);
for (let i = 0; i < 6; i++) [-1, 1].forEach(s => gunPart(B(.003, .05, .006), mGrip, s * .0375, -.03, -.385 + i * .03)); markEnd('pump');
gunPart(SPH(.007), mAccent, 0, .066, -.715);                           // Korn
gunPart(SPH(.0055), mAccent, 0, .066, -.12);                           // Kimme
gunPart(B(.007, .064, .15), mGrip, -.0445, -.005, .015);               // Patronenhalter
[-.045, -.005, .035, .075].forEach(z => {
  gunPart(C(.0105, .032, 12), mShell, -.0585, -.003, z);               // Patrone
  gunPart(C(.0105, .012, 12), mBrass, -.0585, -.025, z);
});
gunPart(RB(.05, .13, .06, .012), mGrip, 0, -.1, .1, .3);               // Pistolengriff
trigger(-.07, .035);
gunPart(RB(.062, .104, .14, .012), mWood, 0, -.01, .2);                // Schaft
gunPart(RB(.062, .122, .17, .012), mWood, 0, -.045, .34, .1);
gunPart(RB(.066, .13, .026, .006), mGrip, 0, -.055, .435, .1);
gunPart(RB(.008, .05, .13, .004), mGrip, -.0335, -.036, .325, .1);                  // Patronenhalter am Schaft
for (let i = 0; i < 4; i++) { const z = .275 + i * .03, y = -.036 - i * .0032; gunPart(C(.0095, .02, 12), mShell, -.0475, y, z, 0, 0, PI2); gunPart(C(.0095, .008, 12), mBrass, -.0615, y, z, 0, 0, PI2); }

// ---- Scharfschützengewehr ----
newModel('sniper');
gunPart(RB(.07, .085, .38, .012), mOD, 0, 0, 0);                       // Gehäuse
gunPart(CT(.026, .026, .14, 20), mLight, 0, .012, .2, PI2);            // Kammer-Hülse
gunPart(B(.05, .006, .14), mAccent, 0, .0455, .06);
gunPart(RB(.082, .078, .3, .014), mPoly, 0, -.002, -.31);              // Handschutz
for (let i = 0; i < 5; i++) [-1, 1].forEach(s => gunPart(B(.004, .012, .03), mVoid, s * .041, -.002, -.4 + i * .045));
gunPart(RB(.03, .014, .24, .004), mMetal, 0, -.044, -.31);             // untere Schiene
gunPart(CT(.016, .02, .5, 20), mLight, 0, .01, -.62, PI2);             // schwerer Lauf
gunPart(RB(.04, .04, .1, .01), mDm, 0, .01, -.89);                     // Mündungsbremse
[-.865, -.89, -.915].forEach(z => {
  [-1, 1].forEach(s => gunPart(B(.004, .018, .012), mVoid, s * .0205, .01, z));
  gunPart(B(.02, .004, .012), mVoid, 0, .0305, z);
});
gunPart(CT(.019, .019, .008, 18), mLight, 0, .01, -.944, PI2);
gunPart(B(.03, .012, .5), mMetal, 0, .0485, -.05);                     // Schiene
ticks(mLight, 0, .0555, -.28, .18, 16, .032, .004, .01);
gunPart(RB(.026, .04, .032, .004), mLight, 0, .074, -.12);             // Halterungen
gunPart(RB(.026, .04, .032, .004), mLight, 0, .074, .06);
gunPart(CT(.03, .03, .3, 24), mPoly, 0, .102, -.03, PI2);              // Zielfernrohr
gunPart(CT(.05, .033, .075, 24), mPoly, 0, .102, -.215, PI2);          // Objektiv
gunPart(CT(.052, .052, .01, 24), mLight, 0, .102, -.25, PI2);
gunPart(CT(.045, .045, .004, 24), mGlass, 0, .102, -.256, PI2);        // Linse
gunPart(CT(.05, .05, .05, 24), mPoly, 0, .102, -.29, PI2);             // Sonnenblende
gunPart(CT(.033, .042, .06, 24), mPoly, 0, .102, .15, PI2);            // Okular
gunPart(CT(.044, .044, .012, 24), mDm, 0, .102, .182, PI2);
gunPart(CT(.0305, .0305, .01, 24), mAccent, 0, .102, -.11, PI2);
gunPart(C(.013, .026, 16), mLight, 0, .133, -.04);                     // Türme
gunPart(C(.016, .008, 16), mAccent, 0, .15, -.04);
gunPart(C(.012, .024, 16), mLight, .042, .102, -.04, 0, 0, PI2);
gunPart(C(.012, .024, 16), mLight, -.042, .102, -.07, 0, 0, PI2);
gunPart(C(.005, .05, 8), mLight, .06, .025, .1, 0, 0, PI2);            // Kammer-Griff
gunPart(SPH(.015, 14), mAccent, .092, .025, .1);
gunPart(RB(.05, .014, .04, .004), mMetal, 0, -.058, -.4);              // Zweibein (eingeklappt)
[-1, 1].forEach(s => gunPart(CT(.005, .005, .24, 8), mLight, s * .028, -.068, -.28, PI2));
markStart(); gunPart(RB(.04, .075, .06, .008), mDm, 0, -.082, -.035);               // Magazin
gunPart(RB(.044, .01, .064, .004), mAccent, 0, -.123, -.035); markEnd('mag');
gunPart(RB(.052, .14, .064, .014), mGrip, 0, -.1, .09, .3);            // Pistolengriff
gunPart(RB(.054, .03, .05, .008), mGrip, 0, -.045, .115, .3);
trigger(-.07, .03);
markStart(); gunPart(RB(.046, .042, .26, .01), mOD, 0, .022, .33);                  // Skelettschaft: oberer Holm
gunPart(RB(.05, .034, .15, .008), mAccent, 0, .058, .34);              // Wangenauflage
gunPart(RB(.04, .034, .24, .01), mPoly, 0, -.06, .33, .16);            // unterer Holm
[.26, .42].forEach(z => gunPart(RB(.034, .09, .03, .006), mPoly, 0, -.01, z));
gunPart(RB(.062, .14, .032, .006), mGrip, 0, -.02, .475);
gunPart(C(.007, .08, 8), mLight, 0, -.12, .44); markEnd('stock');                        // Monopod

// Okular-Details: versenkter Metallring mit Skala + Gummi-Augenmuschel mit Rillen und Rippen
const EZ = .1886, EY = .102;
const dbl = m => { const c = m.clone(); c.side = THREE.DoubleSide; return c; };
const dGrip = dbl(mGrip), dLight = dbl(mLight), dDm = dbl(mDm);
const eWall = (r0, h0, r1, h1, mat) => gunPart(new THREE.CylinderGeometry(r1, r0, h1 - h0, 48, 1, true), mat, 0, EY, EZ + (h0 + h1) / 2, PI2);   // Kegelwand von (r0,h0) nach (r1,h1)
const eRing = (rin, rout, h, mat) => gunPart(new THREE.RingGeometry(rin, rout, 48), mat, 0, EY, EZ + h);                                           // Ringfläche
const eTick = (r, a, h, len, w, mat) => gunPart(B(w, len, .0005), mat, Math.cos(a) * r, EY + Math.sin(a) * r, EZ + h, 0, 0, a - PI2);              // radialer Strich
// Metallring (leicht schräg angefast, deckt den Linsenrand ab)
eWall(.034, .0008, .0327, .005, dLight); eRing(.0327, .0368, .005, dLight); eWall(.0378, 0, .0368, .005, dLight);
eRing(.0364, .0368, .0053, mAccent);                                   // oranger Akzentring
for (let i = 0; i < 48; i++) eTick(.0346, i / 48 * Math.PI * 2, .0055, i % 4 ? .0018 : .0028, .0005, dDm);   // Dioptrien-Skala
// schmale Gummi-Augenmuschel
eWall(.0381, 0, .0381, .0075, dGrip); eWall(.0381, .0075, .0391, .0086, dGrip);
eRing(.0391, .0412, .0086, dGrip);
eWall(.0412, .0086, .0425, .0062, dGrip); eWall(.0425, .0062, .0425, .0005, dGrip);
for (let i = 0; i < 36; i++) eTick(.0402, (i + .5) / 36 * Math.PI * 2, .009, .0019, .0016, mPoly);              // Rippen

// Zielfernrohr-Linse: zeigt die gezoomte Ansicht im Okular der Waffe (man schaut durch das echte Zielrohr), darüber das Fadenkreuz
const SCOPE_LR = .034, SCOPE_EYE = .085;                              // Linsenradius, Abstand Auge–Linse beim Anlegen
const scopeCam = new THREE.PerspectiveCamera(10, 1, .05, 200);
let scopeRT = null, scopePx = 0;
const scopeLens = new THREE.Mesh(new THREE.CircleGeometry(SCOPE_LR, 64), new THREE.MeshBasicMaterial({ fog: false }));
scopeLens.position.set(0, .102, EZ);
const scopeRet = new THREE.Mesh(new THREE.CircleGeometry(SCOPE_LR, 64), new THREE.MeshBasicMaterial({
  fog: false, transparent: true, depthWrite: false,
  map: (() => {
    const S = 512, h = S / 2, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    const vg = g.createRadialGradient(h, h, h * .5, h, h, h);                                   // Randabdunklung
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(.85, 'rgba(0,0,0,.3)'); vg.addColorStop(1, 'rgba(0,0,0,.85)');
    g.fillStyle = vg; g.fillRect(0, 0, S, S);
    const cg = g.createRadialGradient(h, h, h * .8, h, h, h);                                   // bläulich-violette Vergütung am Linsenrand
    cg.addColorStop(0, 'rgba(110,80,255,0)'); cg.addColorStop(1, 'rgba(110,80,255,.16)'); g.fillStyle = cg; g.fillRect(0, 0, S, S);
    g.save(); g.beginPath(); g.arc(h, h, h, 0, Math.PI * 2); g.clip();                          // Lichtreflex auf dem Glas
    const gl = g.createLinearGradient(S * .12, S * .02, S * .6, S * .5);
    gl.addColorStop(0, 'rgba(255,255,255,0)'); gl.addColorStop(.5, 'rgba(255,255,255,.08)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gl; g.fillRect(0, 0, S, S); g.restore();
    g.strokeStyle = 'rgba(0,0,0,.92)'; g.lineCap = 'butt';
    g.lineWidth = 2; g.beginPath(); g.moveTo(0, h); g.lineTo(S, h); g.moveTo(h, 0); g.lineTo(h, S); g.stroke();      // feine Linien
    g.lineWidth = 9; g.beginPath(); g.moveTo(0, h); g.lineTo(h * .55, h); g.moveTo(S, h); g.lineTo(S - h * .55, h);
    g.moveTo(h, S); g.lineTo(h, S - h * .55); g.moveTo(h, 0); g.lineTo(h, h * .55); g.stroke();                    // dicke Aussenbalken
    g.fillStyle = 'rgba(255,50,50,.95)'; g.beginPath(); g.arc(h, h, 2.5, 0, Math.PI * 2); g.fill();               // roter Mittelpunkt
    return new THREE.CanvasTexture(c);
  })()
}));
scopeRet.position.set(0, .102, EZ + .0004); scopeRet.renderOrder = 2;
scopeLens.visible = scopeRet.visible = false; models.sniper.add(scopeLens, scopeRet);
function scopeFx(k) {                                                  // Linse nur beim Anlegen zeigen, Schaft stört dann nur
  const on = WP.scope && k > .05;
  scopeLens.visible = scopeRet.visible = on;
  models.sniper.userData.stock.forEach(m => { m.visible = !(WP.scope && k > .5); });
}
function renderScope() {
  const th = Math.atan(SCOPE_LR / SCOPE_EYE), tf = Math.tan(settings.fov * Math.PI / 360);
  const px = clamp(Math.round(Math.tan(th) / tf * innerHeight * renderer.getPixelRatio()), 256, 1024);
  if (!scopeRT || px !== scopePx) {
    if (scopeRT) scopeRT.dispose();
    scopeRT = new THREE.WebGLRenderTarget(px, px, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); scopePx = px;
    scopeLens.material.map = scopeRT.texture; scopeLens.material.needsUpdate = true;
  }
  scopeCam.fov = 2 * Math.atan(Math.tan(th) * Math.tan(viewFov * Math.PI / 360) / tf) * 180 / Math.PI;   // gleicher Zoom wie eine gezoomte Vollbild-Ansicht
  scopeCam.aspect = 1; scopeCam.updateProjectionMatrix();
  scopeCam.position.copy(camera.position); scopeCam.quaternion.copy(camera.quaternion);
  gun.visible = false;                                                 // Waffe nicht in ihre eigene Linse rendern
  renderer.setRenderTarget(scopeRT); renderer.render(scene, scopeCam); renderer.setRenderTarget(null);
  gun.visible = true; renderer.shadowMap.autoUpdate = false;           // Schatten gelten schon fürs Hauptbild
}

// Für das Startmenü: eigene Umgebung verwenden (ohne die In-Game-Reflexion)
const _menuMats = new Map();
function menuMat(m) { if (!m.envMap) return m; let c = _menuMats.get(m); if (!c) { c = m.clone(); c.envMap = null; _menuMats.set(m, c); } return c; }

const GUN_BASE = new THREE.Vector3(.22, -.2, -.45);
gun.position.copy(GUN_BASE);
camera.add(gun);

const flashTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, '#fff'); gr.addColorStop(.3, 'rgba(255,200,90,.9)'); gr.addColorStop(1, 'rgba(255,120,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
const flash = new THREE.Mesh(new THREE.PlaneGeometry(.3, .3),
  new THREE.MeshBasicMaterial({ map: flashTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
flash.position.set(0, .02, -.6); flash.visible = false; gun.add(flash);
const flashLight = new THREE.PointLight(0xffc27a, 0, 7); flashLight.position.set(0, .05, -.7); gun.add(flashLight);

/* ================= Waffen ================= */
// dmg = Schaden pro Kugel, head = Kopfschuss-Multiplikator, spread = Streuung, hip = Zusatzstreuung ohne Zoom,
// kick = Rückstoss (Kamera), vis = Rückstoss (Waffenmodell), fo = Schadensabfall [ab, bis] Meter, st = Balken [Schaden, Feuerrate, Präzision, Magazin]
const WEAPONS = [
  { id: 'rifle', name: 'Sturmgewehr', short: 'AR', desc: 'Ausgewogene Vollautomatik. Rechtsklick: über Kimme und Korn zielen, treffsicherer.',
    mag: 30, reload: 1.6, delay: .11, dmg: 20, pellets: 1, spread: .006, hip: .008, auto: true, head: 2, kick: 1, vis: 1, move: 1, zoom: 1.3, scope: false, ads: [0, -.1, -.42],
    muz: [0, .015, -.64], fl: 1, snd: [5000, 300, .14, .35, 180, 50], st: [50, 70, 70, 60] },
  { id: 'smg', name: 'Maschinenpistole', short: 'MP', desc: 'Extrem hohe Feuerrate, dafür ungenau. Macht dich etwas schneller.',
    mag: 40, reload: 1.5, delay: .065, dmg: 11, pellets: 1, spread: .016, hip: 0, auto: true, head: 1.8, kick: .6, vis: .7, move: 1.08, zoom: 1, scope: false,
    muz: [0, .004, -.66], fl: .8, snd: [6000, 500, .09, .28, 220, 70], st: [28, 95, 40, 80] },
  { id: 'shotgun', name: 'Schrotflinte', short: 'SCHROT', desc: 'Verheerend auf kurze Distanz: 9 Schrotkugeln pro Schuss.',
    mag: 8, reload: 2.4, delay: .8, dmg: 13, pellets: 9, spread: .04, hip: 0, auto: false, head: 1.5, kick: 3, vis: 2, move: 1, zoom: 1, scope: false, fo: [6, 28],
    muz: [0, .03, -.78], fl: 1.5, snd: [3500, 150, .3, .5, 120, 35], st: [85, 25, 25, 25] },
  { id: 'sniper', name: 'Scharfschützengewehr', short: 'SNIPER', desc: 'Ein Schuss, ein Treffer. Rechtsklick zum Zoomen.',
    mag: 5, reload: 2.3, delay: 1, dmg: 90, pellets: 1, spread: .0004, hip: .035, auto: false, head: 2.5, kick: 4, vis: 2.2, move: .92, zoom: 3, scope: true, ads: [0, -.102, -.2736],
    muz: [0, .01, -.95], fl: 1.3, snd: [4200, 100, .45, .55, 90, 30], st: [100, 15, 100, 15] },
];
settings.weapon = clamp(settings.weapon | 0, 0, WEAPONS.length - 1);
let WP = WEAPONS[settings.weapon];
function setWeapon(i) {
  i = clamp(i | 0, 0, WEAPONS.length - 1); WP = WEAPONS[i]; settings.weapon = i;
  for (const id in models) models[id].visible = id === WP.id;
  flash.position.set(...WP.muz); flash.scale.setScalar(WP.fl); flashLight.position.set(WP.muz[0], WP.muz[1] + .03, WP.muz[2] - .1);
  renderSlots();
}
function renderSlots() {
  const box = $('slots'); box.innerHTML = '';
  WEAPONS.forEach((w, n) => { const d = document.createElement('div'); d.className = 'slot' + (w === WP ? ' on' : ''); d.textContent = (n + 1) + ' ' + w.short; box.appendChild(d); });
}


/* ================= Audio ================= */
let AC = null, noiseBuf = null, master = null;
function audioInit() {
  try {
    if (!AC) {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain(); master.gain.value = settings.vol; master.connect(AC.destination);
      noiseBuf = AC.createBuffer(1, AC.sampleRate * .5, AC.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (AC.state === 'suspended') AC.resume();
  } catch (e) {}
}
function sfx(f0, f1, dur, type, vol, noise) {
  if (!AC) return;
  const t = AC.currentTime, g = AC.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); g.connect(master);
  let src;
  if (noise) {
    src = AC.createBufferSource(); src.buffer = noiseBuf;
    const f = AC.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    src.connect(f); f.connect(g);
  } else {
    src = AC.createOscillator(); src.type = type;
    src.frequency.setValueAtTime(f0, t); src.frequency.exponentialRampToValueAtTime(f1, t + dur); src.connect(g);
  }
  src.start(t); src.stop(t + dur);
}

/* ================= Zustand ================= */
const player = {};
const game = { state: 'menu', wave: 0, score: 0, kills: 0, sinceDrop: 0, toSpawn: 0, spawnT: 0, waitNext: true, nextT: 0 };
const enemies = [], projectiles = [], packs = [];
let viewFov = settings.fov;                                             // aktuelle (gezoomte) Blickweite; beim Sniper nur für den Zielrohr-Kreis
const keys = {}; let firing = false, clicked = false, aimHeld = false, aiming = false, scoped = false, pendingStart = false, menuT = 0, flashT = 0, dmgFlash = 0;
let bests = {};   // Rekord pro Karte
try { bests = JSON.parse(localStorage.getItem('arena_bests') || '{}') || {}; const old = +localStorage.getItem('arena_best'); if (old && !bests.fabrik) bests.fabrik = old; } catch (e) {}
function saveBests() { try { localStorage.setItem('arena_bests', JSON.stringify(bests)); } catch (e) {} }

/* ================= Partikel ================= */
const parts = [];
const pGeo = new THREE.BoxGeometry(.07, .07, .07);
for (let i = 0; i < 120; i++) {
  const m = new THREE.Mesh(pGeo, new THREE.MeshBasicMaterial()); m.visible = false; scene.add(m);
  parts.push({ m, vx: 0, vy: 0, vz: 0, life: 0 });
}
function burst(pos, color, n, speed) {
  for (let k = 0; k < n; k++) {
    const p = parts.find(q => q.life <= 0); if (!p) return;
    p.life = rand(.3, .65); p.m.visible = true; p.m.position.copy(pos); p.m.material.color.setHex(color);
    p.vx = rand(-1, 1) * speed; p.vy = rand(.2, 1.2) * speed; p.vz = rand(-1, 1) * speed;
  }
}

/* ================= Gegner ================= */
// Abgerundete Box: gleiche UVs wie BoxGeometry, aber weiche Kanten (fangen Licht und Spiegelung)
function rbox(w, h, d, r) {
  const g = new THREE.BoxGeometry(w, h, d, 4, 4, 4), p = g.attributes.position, n = g.attributes.normal, H = [w / 2, h / 2, d / 2], v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const c = [p.getX(i), p.getY(i), p.getZ(i)], o = [0, 0, 0], inn = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const a = Math.abs(c[k]) / H[k], sg = Math.sign(c[k]), m = a > .9 ? H[k] : a > .4 ? H[k] - r : 0;
      o[k] = sg * m; inn[k] = sg * Math.min(m, H[k] - r);
    }
    v.set(o[0] - inn[0], o[1] - inn[1], o[2] - inn[2]);
    if (v.lengthSq() > 1e-9) { v.normalize(); p.setXYZ(i, inn[0] + v.x * r, inn[1] + v.y * r, inn[2] + v.z * r); n.setXYZ(i, v.x, v.y, v.z); }
    else p.setXYZ(i, o[0], o[1], o[2]);
  }
  p.needsUpdate = n.needsUpdate = true; return g;
}
// Panel-Textur (weiss, wird vom Materialfarbton eingefärbt): Fugen, Nieten, Kratzer, Körnung
const ePanelTex = (() => {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * .06})`; g.fillRect(Math.random() * S, Math.random() * S, 1 + Math.random() * 3, 1 + Math.random() * 3); }
  g.lineWidth = 1;
  for (let i = 0; i < 16; i++) { const x = Math.random() * S, y = Math.random() * S, l = 6 + Math.random() * 18, a = Math.random() * 3.14; g.strokeStyle = i % 3 ? 'rgba(0,0,0,.13)' : 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  g.strokeStyle = 'rgba(0,0,0,.42)'; g.lineWidth = 2; g.strokeRect(11, 11, S - 22, S - 22);
  g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1; g.strokeRect(13.5, 13.5, S - 27, S - 27);
  g.strokeStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.moveTo(11, S * .62); g.lineTo(S - 11, S * .62); g.moveTo(S * .5, S * .62); g.lineTo(S * .5, S - 11); g.stroke();
  for (const [x, y] of [[20, 20], [S - 20, 20], [20, S - 20], [S - 20, S - 20]]) {
    g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(x, y, 3.2, 0, 6.3); g.fill();
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(x - .9, y - .9, 1.1, 0, 6.3); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
})();
const eGeo = {
  torso: rbox(.78, .56, .46, 0.07), abs: rbox(.5, .26, .34, 0.05), pelvis: rbox(.58, .16, .38, 0.04),
  belt: new THREE.BoxGeometry(.6, .05, .4), plate: rbox(.6, .38, .1, 0.035), core: new THREE.BoxGeometry(.14, .14, .05),
  vent: new THREE.BoxGeometry(.3, .025, .03), pack: rbox(.5, .5, .22, 0.05), ant: new THREE.CylinderGeometry(.015, .015, .55, 6),
  antTip: new THREE.SphereGeometry(.05, 8, 8), neck: new THREE.CylinderGeometry(.1, .12, .12, 8), helmet: rbox(.44, .4, .46, 0.08),
  crest: rbox(.08, .14, .42, 0.03), chin: rbox(.3, .1, .1, 0.04), visor: rbox(.36, .12, .05, 0.02),
  lens: new THREE.BoxGeometry(.09, .09, .05), dome: new THREE.SphereGeometry(.27, 16, 12), eye: new THREE.SphereGeometry(.1, 12, 10),
  dish: new THREE.CylinderGeometry(.2, .05, .06, 14), shoulder: rbox(.3, .2, .42, 0.06), joint: new THREE.SphereGeometry(.09, 10, 8),
  upper: rbox(.17, .4, .18, 0.05), fore: rbox(.15, .34, .16, 0.045), hand: rbox(.14, .14, .14, 0.04),
  thigh: rbox(.26, .36, .28, 0.06), shin: rbox(.22, .3, .24, 0.06), boot: rbox(.28, .12, .42, 0.05),
  gun: rbox(.12, .16, .5, 0.035), barrel: new THREE.CylinderGeometry(.03, .03, .3, 8), muzzle: new THREE.SphereGeometry(.09, 8, 8),
  cannon: new THREE.CylinderGeometry(.07, .08, .4, 8), pipe: new THREE.CylinderGeometry(.05, .05, .45, 8), orb: new THREE.SphereGeometry(.1, 12, 10),
  // neue Details
  pauldron: new THREE.SphereGeometry(.22, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), spike: new THREE.ConeGeometry(.035, .16, 6),
  stripe: new THREE.BoxGeometry(.035, .3, .02), bracer: rbox(.2, .14, .21, 0.04), kneeGuard: rbox(.24, .14, .1, 0.035),
  piston: new THREE.CylinderGeometry(.022, .022, .3, 6), skirt: rbox(.2, .2, .05, 0.02), ear: new THREE.CylinderGeometry(.07, .07, .06, 10),
  nozzle: new THREE.CylinderGeometry(.06, .08, .1, 10), tail: new THREE.CylinderGeometry(0, .07, .9, 6), shard: new THREE.BoxGeometry(.18, .12, .1),
  disc: new THREE.CircleGeometry(.55, 28), ring: new THREE.RingGeometry(.42, .52, 36),
  flame: new THREE.ConeGeometry(.07, .4, 8),
};
eGeo.flame.rotateX(Math.PI); eGeo.flame.translate(0, -.2, 0);   // Spitze nach unten, Ansatz bei y = 0
eGeo.tail.rotateX(Math.PI / 2); eGeo.tail.translate(0, 0, -.5);  // Spitze vorne, Schweif nach hinten
eGeo.disc.rotateX(-Math.PI / 2); eGeo.ring.rotateX(-Math.PI / 2);
const eGlowTex = (() => {   // weicher Lichtfleck für Halos
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.3, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
const addBlend = (o) => Object.assign({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }, o);
const mMuzzle = new THREE.MeshBasicMaterial(addBlend({ color: 0xffa02e, opacity: .9 }));
const mMuzzleHalo = new THREE.SpriteMaterial(addBlend({ map: eGlowTex, color: 0xffa02e, opacity: .85 }));
// Robotertypen: Farbe + Leuchtfarbe + Silhouette (Skalierung). Werte/Verhalten bleiben gleich.
const eTypes = [
  { id: 'soldier', armor: 0x8e2b2b, helm: 0xa83a34, trim: 0xe0b04a, glow: 0xff4a2b, sc: [1, 1, 1] },
  { id: 'scout',   armor: 0x2f5d8a, helm: 0x3d74a8, trim: 0xd9d9d9, glow: 0x35e0ff, sc: [.88, 1.04, .88] },
  { id: 'heavy',   armor: 0x4a6b3a, helm: 0x5d8448, trim: 0xd2a64a, glow: 0x8dff4a, sc: [1.18, 1.08, 1.18] },
  { id: 'tech',    armor: 0x6b3a86, helm: 0x84489f, trim: 0x7fe3d0, glow: 0xff4adf, sc: [1, 1.12, 1] },
];
for (const t of eTypes) {
  t.armorC = new THREE.Color(t.armor); t.helmC = new THREE.Color(t.helm);
  t.glowBase = new THREE.Color(t.glow); t.glowMat = new THREE.MeshBasicMaterial({ color: t.glow });
  t.haloMat = new THREE.SpriteMaterial(addBlend({ map: eGlowTex, color: t.glow, opacity: .55 }));
  t.ringMat = new THREE.MeshBasicMaterial(addBlend({ color: t.glow, opacity: .5 }));
  t.flameMat = new THREE.MeshBasicMaterial(addBlend({ color: t.glow, opacity: .75 }));
  t.chunkMat = new THREE.MeshStandardMaterial({ color: t.armor, metalness: .45, roughness: .45, envMap: gunEnv, envMapIntensity: .6 });
  t.chunkGlow = new THREE.MeshBasicMaterial({ color: t.glow });
}
const eShadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .3, depthWrite: false });
// Rüstungsmaterial: Metall-Reflexion + Rim-Licht in der Leuchtfarbe des Typs (pulsiert mit)
function eMat(T, color, metal, rough, rim) {
  const m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, map: ePanelTex, envMap: gunEnv, envMapIntensity: .65 });
  m.onBeforeCompile = sh => {
    sh.uniforms.rimCol = { value: T.glowMat.color }; sh.uniforms.rimK = { value: rim };
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform vec3 rimCol;\nuniform float rimK;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += rimCol * pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0) * rimK;');
  };
  return m;
}

function spawnEnemy() {
  let sp = null;
  for (let i = 0; i < 40 && !sp; i++) {
    const x = rand(-H + 2, H - 2), z = rand(-H + 2, H - 2);
    if (Math.hypot(x - player.x, z - player.z) < 12) continue;
    if (solids.some(b => x > b.minX - 1 && x < b.maxX + 1 && z > b.minZ - 1 && z < b.maxZ + 1)) continue;
    sp = { x, z };
  }
  if (!sp) sp = { x: player.x > 0 ? -18 : 18, z: player.z > 0 ? -18 : 18 };

  const T = eTypes[Math.floor(Math.random() * eTypes.length)], glow = T.glowMat, halo = T.haloMat;
  const bodyMat = eMat(T, T.armor, .5, .38, .55), headMat = eMat(T, T.helm, .55, .34, .55);
  const accMat = eMat(T, T.trim, .8, .28, .4), darkMat = eMat(T, 0x23262b, .6, .45, .35);
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const hp0 = Math.min(60 + game.wave * 6, 140) * DIFFS[settings.diff].hp;
  const e = { g, x: sp.x, z: sp.z, bodyMat, headMat, accMat, darkMat, type: T, sc: T.sc, orbs: null, parts: [], age: 0, walk: 0, flash: 0, flinch: 0, stuck: 0, detour: 0,
    flames: [], phase: Math.random() * 6.28, moveK: 0, dish: null, smokeT: 0,
    dir: Math.random() < .5 ? -1 : 1, flipT: rand(1, 3), fireCd: rand(1.2, 2.5), losT: 0, los: false,
    hp: hp0, maxHp: hp0, speed: Math.min(2.6 + game.wave * .12, 4.2) };
  const add = (parent, geo, mat, x, y, z, hit = null) => { // hit: null = nur Deko, false = Körper, true = Kopf
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true;
    if (hit !== null) { m.userData = { enemy: e, head: hit }; e.parts.push(m); }
    parent.add(m); return m;
  };
  const sprite = (parent, x, y, z, size, mat) => { const s = new THREE.Sprite(mat); s.position.set(x, y, z); s.scale.setScalar(size); parent.add(s); return s; };
  const sh = (m, x, y, z) => { m.scale.set(x, y, z); return m; };
  // Rumpf
  add(g, eGeo.pelvis, darkMat, 0, .72, 0, false);
  add(g, eGeo.belt, accMat, 0, .8, 0);
  add(g, eGeo.abs, darkMat, 0, .93, 0, false);
  add(g, eGeo.torso, bodyMat, 0, 1.34, 0, false);
  add(g, eGeo.plate, accMat, 0, 1.36, .27, false);
  add(g, eGeo.core, glow, 0, 1.38, .33);
  sprite(g, 0, 1.38, .4, .75, halo);
  for (const s of [-1, 1]) {
    add(g, eGeo.stripe, glow, s * .22, 1.36, .325);                                   // Leuchtstreifen auf der Brustplatte
    const sk = add(g, eGeo.skirt, bodyMat, s * .17, .62, .2); sk.rotation.x = .18;     // Hüftplatten
    add(g, eGeo.nozzle, darkMat, s * .15, 1.04, -.36);                                 // Rucksack-Düsen
    const fl = add(g, eGeo.flame, T.flameMat, s * .15, .99, -.36); fl.castShadow = false; fl.rotation.x = .3; e.flames.push(fl);
  }
  for (let i = 0; i < 3; i++) add(g, eGeo.vent, darkMat, 0, 1.26 - i * .05, .32);
  add(g, eGeo.pack, darkMat, 0, 1.3, -.33, false);
  add(g, eGeo.neck, darkMat, 0, 1.66, 0);
  // Kopf (eigene Gruppe am Hals: wackelt im Leerlauf und zuckt bei Treffern)
  const head = new THREE.Group(); head.position.set(0, 1.66, 0); g.add(head); e.head = head;
  const addH = (geo, mat, x, y, z, hit = null) => add(head, geo, mat, x, y - 1.66, z, hit);
  const spriteH = (x, y, z, size, mat) => sprite(head, x, y - 1.66, z, size, mat);
  const ears = (y, x) => { for (const s of [-1, 1]) { const m = addH(eGeo.ear, accMat, s * x, y, 0); m.rotation.z = Math.PI / 2; } };
  if (T.id === 'soldier') {
    addH(eGeo.helmet, headMat, 0, 1.84, 0, true); addH(eGeo.crest, accMat, 0, 2.07, -.02, true);
    addH(eGeo.visor, glow, 0, 1.86, .24); spriteH(0, 1.86, .3, .8, halo); addH(eGeo.chin, darkMat, 0, 1.66, .17, true);
    ears(1.84, .24);
    const ant = addH(eGeo.ant, darkMat, .18, 1.75, -.36); add(ant, eGeo.antTip, glow, 0, .28, 0);
  } else if (T.id === 'scout') {
    sh(addH(eGeo.helmet, headMat, 0, 1.84, 0, true), .85, .85, .9);
    addH(eGeo.lens, glow, -.1, 1.86, .22); addH(eGeo.lens, glow, .1, 1.86, .22); spriteH(0, 1.86, .28, .75, halo);
    addH(eGeo.chin, darkMat, 0, 1.68, .15, true);
    ears(1.84, .2);
    e.dish = addH(eGeo.dish, accMat, .3, 1.98, -.05); e.dish.rotation.z = Math.PI / 2.6;
    addH(eGeo.ant, darkMat, .2, 1.9, -.05).scale.set(1, .35, 1);
  } else if (T.id === 'heavy') {
    sh(addH(eGeo.helmet, headMat, 0, 1.8, .02, true), 1.12, .85, 1.05);
    sh(addH(eGeo.visor, glow, 0, 1.82, .26), 1.1, .55, 1); spriteH(0, 1.82, .32, .85, halo);
    addH(eGeo.chin, darkMat, 0, 1.64, .19, true);
    ears(1.8, .27);
    for (const s of [-1, 1]) {
      add(g, eGeo.pipe, darkMat, s * .15, 1.62, -.4); // Auspuffrohre
      const c = add(g, eGeo.cannon, darkMat, s * .66, 1.66, .1, false); c.rotation.x = Math.PI / 2; // Schulterkanonen
      const tip = add(g, eGeo.joint, glow, s * .66, 1.66, .32); tip.scale.setScalar(.7);
      sprite(g, s * .66, 1.66, .38, .45, halo);
    }
  } else { // tech: Kuppelkopf, grosses Auge, schwebende Kugeln
    addH(eGeo.dome, headMat, 0, 1.86, 0, true);
    addH(eGeo.eye, glow, 0, 1.88, .2).scale.set(1, 1, .6); spriteH(0, 1.88, .3, .95, halo);
    addH(eGeo.chin, darkMat, 0, 1.64, .14, true);
    e.orbs = new THREE.Group(); e.orbs.position.y = 1.4;
    for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; const o = add(e.orbs, eGeo.orb, glow, Math.cos(a) * .78, Math.sin(a * 2) * .1, Math.sin(a) * .78); sprite(o, 0, 0, 0, .55, halo); }
    g.add(e.orbs);
  }
  // Schultern (mit Schulterpanzer) + Arme (mit leuchtenden Ellbogen)
  for (const s of [-1, 1]) {
    add(g, eGeo.shoulder, bodyMat, s * .52, 1.5, 0, false);
    const pd = add(g, eGeo.pauldron, bodyMat, s * .52, 1.59, 0); pd.scale.set(.78, T.id === 'heavy' ? 1.15 : .85, 1.05);
    if (T.id === 'soldier' || T.id === 'heavy') { const sp2 = add(g, eGeo.spike, accMat, s * .56, 1.8, 0); sp2.rotation.z = -s * .35; }
  }
  const armPivot = s => {
    const p = new THREE.Group(); p.position.set(s * .52, 1.52, 0);
    add(p, eGeo.upper, bodyMat, 0, -.2, 0, false); add(p, eGeo.joint, glow, 0, -.4, 0);
    add(p, eGeo.fore, darkMat, 0, -.57, 0, false); add(p, eGeo.bracer, bodyMat, 0, -.5, 0); add(p, eGeo.hand, accMat, 0, -.8, 0);
    g.add(p); return p;
  };
  e.armL = armPivot(-1); e.armR = armPivot(1); e.armR.rotation.x = -1.2; // rechter Arm hält die Waffe nach vorne
  // Waffe
  add(g, eGeo.gun, darkMat, .52, 1.27, .62);
  const barrel = add(g, eGeo.barrel, darkMat, .52, 1.29, 1.0); barrel.rotation.x = Math.PI / 2;
  e.muzzle = add(g, eGeo.muzzle, mMuzzle, .52, 1.29, 1.18); e.muzzle.castShadow = false; e.muzzle.visible = false;
  e.muzzleHalo = sprite(g, .52, 1.29, 1.22, 1.5, mMuzzleHalo); e.muzzleHalo.visible = false;
  // Beine (mit leuchtenden Knien, Knieschützern und Hydraulik)
  const legPivot = x => {
    const p = new THREE.Group(); p.position.set(x, .68, 0);
    add(p, eGeo.thigh, bodyMat, 0, -.17, 0, false); add(p, eGeo.joint, glow, 0, -.35, .1).scale.setScalar(.8);
    add(p, eGeo.kneeGuard, bodyMat, 0, -.26, .15);
    add(p, eGeo.shin, darkMat, 0, -.45, 0, false); add(p, eGeo.piston, accMat, 0, -.42, -.15); add(p, eGeo.boot, accMat, 0, -.62, .06, false);
    g.add(p); return p;
  };
  e.legL = legPivot(-.2); e.legR = legPivot(.2);
  g.position.set(e.x, 0, e.z); g.scale.set(.3 * e.sc[0], .3 * e.sc[1], .3 * e.sc[2]); scene.add(g);
  // Bodenmarkierung: weicher Schatten + Leuchtring in der Typfarbe (auch ohne Schatten-Qualität gut lesbar)
  const gnd = new THREE.Group(); gnd.position.set(e.x, .035, e.z); e.gnd = gnd;
  const dsc = new THREE.Mesh(eGeo.disc, eShadowMat), rng = new THREE.Mesh(eGeo.ring, T.ringMat); dsc.renderOrder = rng.renderOrder = 2;
  gnd.add(dsc, rng); scene.add(gnd);
  enemies.push(e);
  burst(new THREE.Vector3(e.x, 1, e.z), T.glow, 12, 3);
  ringFx(e.x, e.z, T.glow, 2.6, .5); flashFx(e.x, 1, e.z, T.glow, 2.2, .35);
}

/* ---- Effekte (Ringe, Blitze, Trümmer) ---- */
const fx = [];
const fxRingGeo = new THREE.RingGeometry(.3, .42, 36); fxRingGeo.rotateX(-Math.PI / 2);
function ringFx(x, z, col, size, life) {
  const mat = new THREE.MeshBasicMaterial(addBlend({ color: col, opacity: .8, side: THREE.DoubleSide })), m = new THREE.Mesh(fxRingGeo, mat);
  m.position.set(x, .06, z); m.renderOrder = 3; scene.add(m); fx.push({ k: 'ring', m, mat, t: 0, life, size });
}
function flashFx(x, y, z, col, size, life) {
  const mat = new THREE.SpriteMaterial(addBlend({ map: eGlowTex, color: col, opacity: 1 })), m = new THREE.Sprite(mat);
  m.position.set(x, y, z); m.scale.setScalar(size); scene.add(m); fx.push({ k: 'flash', m, mat, t: 0, life, size });
}
function chunkFx(x, y, z, mat, scale) {
  const m = new THREE.Mesh(eGeo.shard, mat); m.position.set(x, y, z); m.scale.setScalar(scale); m.castShadow = true; scene.add(m);
  m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6));
  fx.push({ k: 'chunk', m, mat: null, t: 0, life: rand(1.1, 1.6), base: scale, vx: rand(-3.2, 3.2), vy: rand(2.5, 5.5), vz: rand(-3.2, 3.2), sx: rand(-9, 9), sz: rand(-9, 9) });
}
function updateFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.t += dt; const k = f.t / f.life;
    if (k >= 1) { scene.remove(f.m); if (f.mat) f.mat.dispose(); fx.splice(i, 1); continue; }
    if (f.k === 'ring') { f.m.scale.setScalar(.4 + f.size * (1 - Math.pow(1 - k, 3))); f.mat.opacity = .8 * (1 - k); }
    else if (f.k === 'flash') { f.m.scale.setScalar(f.size * (.6 + .6 * k)); f.mat.opacity = (1 - k) * (1 - k); }
    else {
      f.vy -= 14 * dt; const q = f.m.position; q.x += f.vx * dt; q.y += f.vy * dt; q.z += f.vz * dt;
      if (q.y < .08) { q.y = .08; if (f.vy < 0) f.vy *= -.35; f.vx *= .6; f.vz *= .6; f.sx *= .6; f.sz *= .6; }
      f.m.rotation.x += f.sx * dt; f.m.rotation.z += f.sz * dt;
      f.m.scale.setScalar(Math.max(.001, f.base * Math.min(1, (1 - k) * 3.5)));
    }
  }
}
function clearFx() { for (const f of fx) { scene.remove(f.m); if (f.mat) f.mat.dispose(); } fx.length = 0; }
function deathFx(e) {
  const T = e.type, pos = new THREE.Vector3(e.x, 1, e.z);
  flashFx(e.x, 1, e.z, T.glow, 3.4, .4); flashFx(e.x, 1, e.z, 0xffffff, 1.5, .18);
  ringFx(e.x, e.z, T.glow, 3.4, .5); ringFx(e.x, e.z, 0xffc860, 2, .3);
  burst(pos, T.glow, 12, 5); burst(pos, 0xffc860, 12, 6); burst(pos, T.armor, 10, 4);
  for (let i = 0; i < 7; i++) chunkFx(e.x + rand(-.15, .15), rand(.4, 1.4), e.z + rand(-.15, .15), i % 3 === 0 ? T.chunkGlow : T.chunkMat, rand(.5, 1.2));
}

const ray = new THREE.Raycaster();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), vS = new THREE.Vector3();
function hasLOS(e) {
  v1.set(e.x, 1.5, e.z); v2.set(player.x, player.y + 1.4, player.z).sub(v1);
  const d = v2.length(); ray.set(v1, v2.normalize()); ray.far = d;
  return ray.intersectObjects(wallMeshes, false).length === 0;
}
const pMat = new THREE.MeshBasicMaterial({ color: 0xffe6a8 }), pGeoE = new THREE.SphereGeometry(.1, 10, 8);
const pTailMat = new THREE.MeshBasicMaterial(addBlend({ color: 0xff8a1e, opacity: .65 })), pHaloMat = new THREE.SpriteMaterial(addBlend({ map: eGlowTex, color: 0xff9a2e, opacity: .9 }));
function enemyShoot(e, dist) {
  const m = new THREE.Mesh(pGeoE, pMat);
  const o = new THREE.Vector3(e.x, 1.3, e.z);
  const d = new THREE.Vector3(player.x + rand(-.3, .3), player.y + 1.1 + rand(-.3, .3), player.z + rand(-.3, .3)).sub(o).normalize();
  m.position.copy(o); scene.add(m); m.lookAt(o.x + d.x, o.y + d.y, o.z + d.z);
  m.add(new THREE.Mesh(eGeo.tail, pTailMat)); const h = new THREE.Sprite(pHaloMat); h.scale.setScalar(.9); m.add(h);   // Schweif + Leuchthof
  projectiles.push({ m, vx: d.x * 22, vy: d.y * 22, vz: d.z * 22, life: 4 });
  e.flinch = Math.max(e.flinch, .35);   // kleiner Rückstoss
  sfx(300, 120, .1, 'square', .15 / (1 + dist * .15));
}
function updateEnemies(dt) {
  const pulse = .7 + .3 * Math.sin(performance.now() / 170);
  for (const t of eTypes) { t.glowMat.color.copy(t.glowBase).multiplyScalar(pulse); t.haloMat.opacity = .3 + .3 * pulse; t.ringMat.opacity = .25 + .3 * pulse; }
  for (const e of enemies) {
    e.age += dt;
    const dx = player.x - e.x, dz = player.z - e.z, dist = Math.hypot(dx, dz) || .001;
    const nx = dx / dist, nz = dz / dist, rx = -nz, rz = nx;
    e.flipT -= dt; if (e.flipT < 0) { e.dir *= -1; e.flipT = rand(1.5, 3.5); }
    let mx, mz;
    if (e.detour > 0) { e.detour -= dt; mx = rx * e.dir * .9 + nx * .2; mz = rz * e.dir * .9 + nz * .2; }
    else if (dist > 10) { mx = nx + rx * e.dir * .3; mz = nz + rz * e.dir * .3; }
    else if (dist < 5) { mx = -nx * .8 + rx * e.dir * .5; mz = -nz * .8 + rz * e.dir * .5; }
    else { mx = rx * e.dir * .6; mz = rz * e.dir * .6; }
    const ox = e.x, oz = e.z, l = Math.hypot(mx, mz), want = e.speed * dt;
    if (l > 0) { e.x += mx / l * want; e.z += mz / l * want; }
    for (const o of enemies) if (o !== e) {
      const ax = e.x - o.x, az = e.z - o.z, ad = Math.hypot(ax, az);
      if (ad < 1 && ad > 1e-4) { e.x += ax / ad * (1 - ad) * .5; e.z += az / ad * (1 - ad) * .5; }
    }
    collide(e, .45, 0);
    const moved = Math.hypot(e.x - ox, e.z - oz);
    if (moved < want * .35) { e.stuck += dt; if (e.stuck > .4) { e.detour = rand(.8, 1.6); e.dir = Math.random() < .5 ? -1 : 1; e.stuck = 0; } }
    else e.stuck = Math.max(0, e.stuck - dt);
    e.walk += moved * 4; e.legL.rotation.x = Math.sin(e.walk) * .6; e.legR.rotation.x = -Math.sin(e.walk) * .6;
    e.armL.rotation.x = -Math.sin(e.walk) * .5;
    e.g.position.set(e.x, Math.abs(Math.sin(e.walk)) * .05, e.z); e.g.rotation.y = Math.atan2(dx, dz);
    const grow = Math.min(1, e.age / .4), gk = .3 + .7 * (1 - Math.pow(1 - grow, 3)); e.g.scale.set(e.sc[0] * gk, e.sc[1] * gk, e.sc[2] * gk);
    e.gnd.position.set(e.x, .035, e.z); e.gnd.scale.setScalar(gk * e.sc[0]);
    if (e.orbs) { e.orbs.rotation.y += dt * 2.5; e.orbs.position.y = 1.4 + Math.sin(e.age * 3 + e.phase) * .06; }
    if (e.dish) e.dish.rotation.y += dt * 4;

    // Leerlauf- und Treffer-Animation: Kopf wiegt sich, Rumpf zuckt bei Treffern zurück, Düsen flackern
    e.flinch = Math.max(0, e.flinch - dt * 4);
    e.moveK += (Math.min(moved / Math.max(dt, 1e-3) / 4, 1) - e.moveK) * Math.min(1, dt * 6);
    e.g.rotation.x = -e.flinch * .2 + e.moveK * .06;
    e.head.rotation.x = -e.flinch * .35; e.head.rotation.y = Math.sin(e.age * 1.3 + e.phase) * .12;
    e.head.position.y = 1.66 + Math.sin(e.age * 2.2 + e.phase) * .015;
    e.armR.rotation.x = -1.2 + Math.sin(e.age * 2 + e.phase) * .03;
    for (const f of e.flames) f.scale.set(1, (.55 + .35 * e.moveK) * (.8 + Math.random() * .4), 1);

    // Schwer beschädigt: Funken und Rauch
    if (e.hp < e.maxHp * .35) {
      e.smokeT -= dt;
      if (e.smokeT <= 0) { e.smokeT = rand(.08, .2); vS.set(e.x + rand(-.15, .15), rand(.7, 1.5) * e.sc[1] * .6, e.z + rand(-.15, .15)); burst(vS, Math.random() < .5 ? 0xffc860 : 0x555555, 2, 1.6); }
    }

    e.flash = Math.max(0, e.flash - dt);
    const f = e.flash > 0 ? .9 : 0;
    for (const mt of [e.bodyMat, e.headMat, e.accMat, e.darkMat]) mt.emissive.setRGB(f, f * .35, f * .2);

    e.fireCd -= dt; e.losT -= dt;
    const mOn = e.los && e.fireCd < .35 && e.age > .8;
    e.muzzle.visible = mOn; e.muzzleHalo.visible = mOn;
    if (mOn) e.muzzleHalo.scale.setScalar(1.2 + Math.random() * .6);
    if (e.losT <= 0) { e.losT = .25; e.los = hasLOS(e); }
    if (e.fireCd <= 0 && e.age > .8 && e.los && dist < 32) {
      enemyShoot(e, dist); e.fireCd = Math.max(1, rand(1.6, 2.8) - game.wave * .05) * DIFFS[settings.diff].fire;
    }
  }
}
function removeEnemy(e) {
  scene.remove(e.g); scene.remove(e.gnd); e.bodyMat.dispose(); e.headMat.dispose(); e.accMat.dispose(); e.darkMat.dispose();
  enemies.splice(enemies.indexOf(e), 1);
}
const scorchCol = new THREE.Color(0x15110f);
function scorchEnemy(e) {   // Rüstung verkohlt mit sinkendem Leben
  const k = clamp(1 - e.hp / e.maxHp, 0, 1) * .6;
  e.bodyMat.color.copy(e.type.armorC).lerp(scorchCol, k); e.headMat.color.copy(e.type.helmC).lerp(scorchCol, k);
}
function damageEnemy(e, dmg, head, point, quiet) {
  if (e.hp <= 0) return;
  e.hp -= dmg; scorchEnemy(e); e.flash = .12; e.flinch = Math.min(1, e.flinch + (quiet ? .25 : .6));
  burst(point, 0xffc860, quiet ? 3 : 8, 3);                                   // Funken statt Blut
  if (!quiet) flashFx(point.x, point.y, point.z, 0xffe0a0, .6, .1);
  const dead = e.hp <= 0;
  if (!quiet || dead) sfx(head ? 1400 : 900, head ? 900 : 600, .05, 'square', .12);
  showHit(dead);
  if (dead) {
    game.score += 100 + (head ? 50 : 0); game.kills++;
    deathFx(e);
    sfx(500, 120, .25, 'triangle', .25);
    if (++game.sinceDrop >= 5) { spawnPack(e.x, e.z); game.sinceDrop = 0; }   // jeder 5. Kill droppt ein Kit
    removeEnemy(e);
  }
}

/* ================= Projektile & Heilpakete ================= */
function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i], q = p.m.position;
    q.x += p.vx * dt; q.y += p.vy * dt; q.z += p.vz * dt; p.life -= dt;
    let dead = p.life <= 0 || q.y < 0 || Math.abs(q.x) > H || Math.abs(q.z) > H;
    if (!dead) for (const b of solids) if (q.x > b.minX && q.x < b.maxX && q.z > b.minZ && q.z < b.maxZ && q.y < b.top) { dead = true; break; }
    if (!dead && Math.hypot(q.x - player.x, q.z - player.z) < .5 && q.y > player.y && q.y < player.y + 1.8) { hurt(8 * DIFFS[settings.diff].dmg); dead = true; }
    if (dead) { burst(q, 0xffa02e, 4, 2); scene.remove(p.m); projectiles.splice(i, 1); }
  }
}
const pk = {
  box: new THREE.BoxGeometry(.56, .36, .4), band: new THREE.BoxGeometry(.58, .07, .42), bar: new THREE.BoxGeometry(.24, .04, .06),
  post: new THREE.BoxGeometry(.04, .1, .06), crossH: new THREE.BoxGeometry(.2, .07, .02), crossV: new THREE.BoxGeometry(.07, .2, .02),
  spark: new THREE.BoxGeometry(.06, .06, .06), ring: new THREE.RingGeometry(.42, .58, 28), beam: new THREE.CylinderGeometry(.22, .22, 1.8, 16, 1, true),
};
const pkCase = new THREE.MeshStandardMaterial({ color: 0xf2f5f2, roughness: .4, emissive: 0x143a1c });
const pkBand = new THREE.MeshStandardMaterial({ color: 0x1f4d2c, metalness: .5, roughness: .45 });
const pkGrip = new THREE.MeshStandardMaterial({ color: 0x2a2e33, metalness: .5, roughness: .5 });
const crossMat = new THREE.MeshBasicMaterial({ color: 0x22cc55 }), crossBase = new THREE.Color(0x22cc55);
const pkSpark = new THREE.MeshBasicMaterial({ color: 0xb8ffd0 });
const pkRing = new THREE.MeshBasicMaterial({ color: 0x33ff77, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
const pkBeam = new THREE.MeshBasicMaterial({ color: 0x33ff77, transparent: true, opacity: .12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
function spawnPack(x, z) {
  const g = new THREE.Group(), body = new THREE.Group(), spark = new THREE.Group();
  const put = (parent, geo, mat, px, py, pz, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = shadow; parent.add(m); return m; };
  put(body, pk.box, pkCase, 0, 0, 0);                                   // Koffer
  put(body, pk.band, pkBand, 0, .13, 0); put(body, pk.band, pkBand, 0, -.13, 0);
  for (const s of [-1, 1]) put(body, pk.post, pkGrip, s * .09, .22, 0);  // Tragegriff
  put(body, pk.bar, pkGrip, 0, .28, 0);
  for (let i = 0; i < 4; i++) {                                         // Kreuz auf allen vier Seiten
    const c = new THREE.Group(); c.rotation.y = i * Math.PI / 2;
    const d = i % 2 ? .282 : .212;
    c.position.set(Math.sin(i * Math.PI / 2) * d, 0, Math.cos(i * Math.PI / 2) * d);
    put(c, pk.crossH, crossMat, 0, 0, 0, false); put(c, pk.crossV, crossMat, 0, 0, 0, false); body.add(c);
  }
  for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; put(spark, pk.spark, pkSpark, Math.cos(a) * .55, 0, Math.sin(a) * .55, false); }
  const ring = new THREE.Mesh(pk.ring, pkRing); ring.rotation.x = -Math.PI / 2; ring.position.y = .04;
  const beam = new THREE.Mesh(pk.beam, pkBeam); beam.position.y = .9;
  body.position.y = .6; spark.position.y = .6;
  g.add(ring, beam, body, spark); g.position.set(x, 0, z); g.scale.setScalar(.01); scene.add(g);
  packs.push({ g, body, spark, ring, x, z, t: 0, life: 20 });
}
function updatePacks(dt) {
  crossMat.color.copy(crossBase).multiplyScalar(.85 + .3 * Math.sin(performance.now() / 160));
  for (let i = packs.length - 1; i >= 0; i--) {
    const k = packs[i]; k.t += dt; k.life -= dt;
    const pop = Math.min(1, k.t * 4); k.g.scale.setScalar(Math.max(.01, 1 - Math.pow(1 - pop, 3)));
    k.body.rotation.y += dt * 2; k.body.rotation.z = Math.sin(k.t * 2) * .08; k.body.position.y = .6 + Math.sin(k.t * 3) * .1;
    k.spark.rotation.y -= dt * 1.8; k.spark.children.forEach((c, n) => { c.position.y = Math.sin(k.t * 3 + n * 2) * .22; });
    k.ring.scale.setScalar(1 + .12 * Math.sin(k.t * 4));
    k.g.visible = k.life > 4 || Math.floor(k.life * 6) % 2 === 0;   // blinkt kurz vor dem Verschwinden
    const take = player.health < CFG.maxHealth && Math.hypot(k.x - player.x, k.z - player.z) < 1.2 && player.y < 1.2;
    if (take) { player.health = Math.min(CFG.maxHealth, player.health + 30); sfx(500, 1000, .2, 'sine', .2); burst(new THREE.Vector3(k.x, .8, k.z), 0x44ff88, 12, 2.5); }
    if (take || k.life <= 0) { scene.remove(k.g); packs.splice(i, 1); }
  }
}

/* ================= Spieler ================= */
function hurt(dmg) {
  player.health -= dmg; dmgFlash = 1; sfx(160, 60, .25, 'sawtooth', .3);
  if (player.health <= 0) gameOver();
}
function startReload() {
  if (player.reloading || player.ammo === WP.mag) return;
  player.reloading = true; player.reloadT = WP.reload; player.rlS = 0; player.rlMiss = WP.mag - player.ammo; sfx(3000, 1500, .06, '', .2, true);
}
/* ---- Nachladeanimation ---- */
// Sturmgewehr / MP / Sniper: Waffe kippt zur Seite, Magazin fällt raus, neues Magazin wird eingeschoben, Verschluss wird durchgeladen.
// Schrotflinte: Waffe kippt, Patronen werden einzeln eingelegt, am Ende wird der Pumpgriff durchgezogen.
const RA = { dx: 0, dy: 0, dz: 0, rx: 0, ry: 0, rz: 0 };
let adsK = 0;                                                          // 0 = Hüftanschlag, 1 = voll angelegt (Waffe mittig)
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function resetReloadAnim() {
  adsK = 0;
  for (const id in models) {
    const u = models[id].userData;
    ['mag', 'pump'].forEach(k => { if (u[k]) u[k].forEach(m => { if (m.userData.by !== undefined) { m.position.y = m.userData.by; m.position.z = m.userData.bz; } m.visible = true; }); });
  }
}
function reloadAnim() {
  const A = RA; A.dx = A.dy = A.dz = A.rx = A.ry = A.rz = 0;
  const u = models[WP.id].userData; let magOff = 0, pumpOff = 0;
  if (player.reloading) {
    const p = clamp(1 - player.reloadT / WP.reload, 0, 1);
    if (WP.id === 'shotgun') {
      const tilt = ss(0, .14, p) - ss(.86, 1, p);
      const n = Math.max(1, player.rlMiss), ins = clamp((p - .14) / .66, 0, 1) * n;
      const pulse = p > .14 && p < .8 ? .5 - .5 * Math.cos(2 * Math.PI * ins) : 0;
      const cnt = Math.floor(ins + .5);
      if (p < .8 && cnt > player.rlS) { player.rlS = cnt; sfx(700, 300, .05, '', .16, true); sfx(180, 110, .05, 'square', .1); }
      pumpOff = .11 * (ss(.8, .87, p) - ss(.9, .97, p));
      if (p > .8 && player.rlS < 1000) { player.rlS = 1000; sfx(1200, 500, .07, '', .2, true); }
      if (p > .9 && player.rlS < 1001) { player.rlS = 1001; sfx(500, 200, .08, 'square', .2); sfx(1500, 600, .05, '', .15, true); }
      A.rz = tilt * .65; A.rx = tilt * .3 + pulse * .045; A.dy = -tilt * .07 - pulse * .015; A.dx = -tilt * .1;
    } else {
      const tilt = ss(0, .16, p) - ss(.84, 1, p);
      magOff = .36 * (ss(.16, .38, p) - ss(.52, .74, p));
      const seat = Math.sin(Math.PI * ss(.72, .82, p)), charge = Math.sin(Math.PI * ss(.84, .96, p));
      if (p > .2 && player.rlS < 1) { player.rlS = 1; sfx(900, 350, .07, '', .18, true); sfx(220, 120, .08, 'square', .1); }
      if (p > .62 && player.rlS < 2) { player.rlS = 2; sfx(260, 90, .1, 'square', .22); sfx(1500, 600, .05, '', .18, true); }
      if (p > .86 && player.rlS < 3) { player.rlS = 3; sfx(1900, 600, .06, '', .22, true); sfx(300, 200, .06, 'square', .12); }
      A.rz = tilt * .6; A.rx = tilt * .28 + seat * .07 - charge * .05; A.ry = charge * .05;
      A.dy = -tilt * .06 + seat * .01; A.dx = -tilt * .09; A.dz = charge * .035;
    }
  }
  if (u.mag) u.mag.forEach(m => { const q = m.userData; if (q.by === undefined) { q.by = m.position.y; q.bz = m.position.z; } m.position.y = q.by - magOff; m.visible = magOff < .33; });
  if (u.pump) u.pump.forEach(m => { const q = m.userData; if (q.by === undefined) { q.by = m.position.y; q.bz = m.position.z; } m.position.z = q.bz + pumpOff; });
  return A;
}
function switchWeapon(i) {
  if (i === settings.weapon) return;
  player.ammoBy[settings.weapon] = player.ammo;
  player.reloading = false; clicked = false; resetReloadAnim(); viewFov = settings.fov;
  setWeapon(i); player.ammo = player.ammoBy[i]; player.swap = .3; player.cd = .2; saveSettings();
  sfx(1200, 600, .08, '', .15, true);
}
function shoot() {
  player.ammo--; player.cd = WP.delay; player.recoil = WP.vis; flashT = .05;
  const spread = WP.spread + (aiming ? 0 : WP.hip) + Math.hypot(player.vx, player.vz) * .0015 + (player.onGround ? 0 : .02);
  for (let n = 0; n < WP.pellets; n++) {
    const dir = new THREE.Vector3((Math.random() - .5) * spread * 2, (Math.random() - .5) * spread * 2, -1).applyQuaternion(camera.quaternion).normalize();
    ray.set(camera.position, dir); ray.far = 80;
    const targets = staticMeshes.slice(); for (const e of enemies) if (e.hp > 0) targets.push(...e.parts);
    const hit = ray.intersectObjects(targets, false)[0];
    if (!hit) continue;
    const ud = hit.object.userData;
    if (ud.enemy) {
      let dmg = WP.dmg * (ud.head ? WP.head : 1);
      if (WP.fo) dmg *= clamp(1 - (hit.distance - WP.fo[0]) / (WP.fo[1] - WP.fo[0]), .2, 1);   // Schrot verliert auf Distanz Schaden
      damageEnemy(ud.enemy, dmg, ud.head, hit.point, n > 0);
    } else burst(hit.point, 0xffe0a8, WP.pellets > 1 ? 2 : 6, 2.5);
  }
  player.pitch += (.007 + Math.random() * .004) * WP.kick; player.yaw += rand(-.003, .003) * WP.kick;
  const s = WP.snd; sfx(s[0], s[1], s[2], '', s[3], true); sfx(s[4], s[5], s[2] * .9, 'square', .18);
  if (player.ammo === 0) startReload();
}
function updatePlayer(dt) {
  aiming = (aimHeld || !!keys.KeyF) && WP.zoom > 1 && !player.reloading; scoped = aiming && WP.scope;   // Rechtsklick ODER Taste F (halten)
  const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  let wx = -Math.sin(player.yaw) * f + Math.cos(player.yaw) * s, wz = -Math.cos(player.yaw) * f - Math.sin(player.yaw) * s;
  const len = Math.hypot(wx, wz); if (len > 0) { wx /= len; wz /= len; }
  const speed = ((keys.ShiftLeft || keys.ShiftRight) && f > 0 && !aiming ? CFG.sprint : CFG.walk) * WP.move * (aiming ? .6 : 1);
  const k = 1 - Math.exp(-(player.onGround ? 14 : 3.5) * dt);
  player.vx += (wx * speed - player.vx) * k; player.vz += (wz * speed - player.vz) * k;
  if (keys.Space && player.onGround) { player.vy = CFG.jump; player.onGround = false; }
  player.vy -= CFG.gravity * dt;
  const prevY = player.y;   // Fusshöhe vom Frame-Anfang: verhindert, dass schnelles Fallen unter die Kistenoberkante "tunnelt"
  player.x += player.vx * dt; player.z += player.vz * dt;
  collide(player, CFG.radius, prevY);
  player.y += player.vy * dt;
  const gy = groundAt(player.x, player.z, prevY);
  if (player.y <= gy) { player.y = gy; if (player.vy < 0) player.vy = 0; player.onGround = true; } else player.onGround = false;

  player.pitch = clamp(player.pitch, -1.5, 1.5);
  const hs = Math.hypot(player.vx, player.vz);
  if (player.onGround) player.bob += hs * dt * 1.5;
  const bobK = player.onGround ? Math.min(hs / CFG.walk, 1.4) : 0;
  camera.position.set(player.x, player.y + CFG.eye + Math.abs(Math.sin(player.bob)) * .03 * bobK, player.z);
  camera.rotation.set(player.pitch, player.yaw, 0);

  player.cd -= dt; player.swap -= dt;
  if (player.reloading) {
    clicked = false; player.reloadT -= dt;
    if (player.reloadT <= 0) { player.reloading = false; player.ammo = WP.mag; }
  } else if (player.swap <= 0 && player.cd <= 0 && (WP.auto ? firing : clicked)) {
    clicked = false;
    if (player.ammo > 0) shoot(); else startReload();
  }

  player.recoil = Math.max(0, player.recoil - dt * 10);
  const sw = Math.max(0, player.swap) / .3;                              // Waffe wird beim Wechsel hochgezogen
  adsK += ((aiming && WP.ads ? 1 : 0) - adsK) * (1 - Math.exp(-16 * dt)); if (adsK < .002) adsK = 0;
  scopeFx(adsK);
  const A = reloadAnim(), ak = adsK, bk = 1 - ak * .85, rd = 1 - ak * (WP.scope ? .9 : .5), ap = WP.ads || [GUN_BASE.x, GUN_BASE.y, GUN_BASE.z];
  gun.position.set(GUN_BASE.x + (ap[0] - GUN_BASE.x) * ak + Math.cos(player.bob) * .006 * bobK * bk + A.dx,
    GUN_BASE.y + (ap[1] - GUN_BASE.y) * ak + Math.abs(Math.sin(player.bob)) * .008 * bobK * bk + A.dy - sw * sw * .25,
    GUN_BASE.z + (ap[2] - GUN_BASE.z) * ak + player.recoil * .06 * rd + A.dz);
  gun.rotation.set(player.recoil * .12 * rd + A.rx + sw * .5, A.ry, A.rz);
  gun.visible = true;
  flashT -= dt; flash.visible = flashT > 0; flash.rotation.z = Math.random() * 6; flashLight.intensity = flashT > 0 ? 2.5 : 0;

  const tf = settings.fov / (aiming ? WP.zoom : 1);                      // Zoom (Scharfschütze)
  if (Math.abs(viewFov - tf) > .02) viewFov += (tf - viewFov) * (1 - Math.exp(-18 * dt));
  const cf = WP.scope ? settings.fov : viewFov;                           // Sniper: Hauptansicht bleibt ungezoomt, gezoomt wird nur im Kreis
  if (Math.abs(camera.fov - cf) > .02) { camera.fov = cf; camera.updateProjectionMatrix(); }
}

/* ================= Wellen ================= */
function updateWaves(dt) {
  if (game.waitNext) {
    game.nextT -= dt;
    if (game.nextT <= 0) { game.waitNext = false; game.wave++; game.toSpawn = 3 + game.wave * 2; game.spawnT = .3; banner('WELLE ' + game.wave); }
  } else if (game.toSpawn > 0) {
    game.spawnT -= dt;
    if (game.spawnT <= 0 && enemies.length < 7) { spawnEnemy(); game.toSpawn--; game.spawnT = .9; }
  } else if (enemies.length === 0) {
    game.waitNext = true; game.nextT = 3.5; player.health = Math.min(CFG.maxHealth, player.health + 20);
    banner('WELLE GESCHAFFT  +20 LEBEN', 2800);
  }
}

/* ================= HUD / Menü ================= */
const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const el = { hud: $('hud'), banner: $('banner'), hit: $('hitmarker'), dmg: $('damage'), hFill: $('healthFill'), hNum: $('healthNum'),
  ammo: $('ammoNum'), reload: $('reloadText'), wave: $('wave'), en: $('enemies'), score: $('score'), wname: $('weaponName') };
let bannerTO, hitTO;
function banner(t, ms = 2200) { el.banner.textContent = t; el.banner.classList.add('show'); clearTimeout(bannerTO); bannerTO = setTimeout(() => el.banner.classList.remove('show'), ms); }
function showHit(kill) {
  el.hit.classList.add('show'); el.hit.classList.toggle('kill', kill); clearTimeout(hitTO);
  hitTO = setTimeout(() => el.hit.classList.remove('show'), 90);
}
function updateHUD() {
  const h = Math.max(0, Math.ceil(player.health));
  el.hFill.style.width = h + '%'; el.hFill.style.background = h > 50 ? '#3ddc6b' : h > 25 ? '#ffb02e' : '#ff4444';
  el.hNum.textContent = h; el.ammo.textContent = player.ammo; el.wname.textContent = WP.name.toUpperCase();
  el.reload.classList.toggle('show', player.reloading); el.hud.classList.toggle('scoped', scoped);
  if (player.reloading) {
    const k = clamp(Math.floor((1 - player.reloadT / WP.reload) * 10), 0, 10), t = 'NACHLADEN ' + '▰'.repeat(k) + '▱'.repeat(10 - k);
    if (el.reload.textContent !== t) el.reload.textContent = t;
  }
  el.wave.textContent = 'WELLE ' + Math.max(1, game.wave); el.en.textContent = 'GEGNER ' + (enemies.length + game.toSpawn);
  el.score.textContent = game.score;
  el.dmg.style.opacity = dmgFlash = Math.max(0, dmgFlash - .02) + (player.health < 30 ? .0 : 0);
}

/* ---- Menü-Helfer ---- */
function mk(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function uiClick() { audioInit(); sfx(900, 1300, .05, 'sine', .08); }
// UI-Skalierung: --s nach der kleineren Seite (Referenz 900 x 600), --ms im Hochformat nach der Breite (gleiche Bedingung wie die Media-Query)
let msBase = 1;
// Passt ein Menü nicht ins Fenster, wird --ms schrittweise verkleinert (kein Scrollen nötig)
function menusOverflow() {
  // Einblend-Animationen (translate) für die Messung kurz auf ihren Endzustand setzen, danach zurück: kein sichtbarer Effekt
  const saved = [];
  try {
    (document.getAnimations ? document.getAnimations() : []).forEach(an => {
      const t = an.effect && an.effect.getComputedTiming();
      if (t && isFinite(t.endTime) && an.currentTime !== null) { saved.push([an, an.currentTime]); an.currentTime = t.endTime; }
    });
  } catch (e) {}
  const over = [...document.querySelectorAll('.menu:not(.hidden)')].some(m => m.scrollHeight > m.clientHeight + 1 || m.scrollWidth > m.clientWidth + 1);
  saved.forEach(([an, t]) => { try { an.currentTime = t; } catch (e) {} });
  return over;
}
function fitMenus() {
  const root = document.documentElement, st = root.style;
  if (!document.querySelector('.menu:not(.hidden)')) { st.setProperty('--ms', msBase.toFixed(3)); return; }   // im Spiel nichts messen
  root.classList.remove('tight');
  st.setProperty('--ms', msBase.toFixed(3));
  let k = 1;
  while (k > .4 && menusOverflow()) {
    k *= .94;
    if (k < .7) root.classList.add('tight');                 // sehr wenig Platz: Nebensächliches ausblenden
    st.setProperty('--ms', (msBase * k).toFixed(3));
  }
}
function uiScale() {
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), root = document.documentElement.style;
  const s = clamp(Math.min(w / 900, h / 600), .36, 2.4);
  root.setProperty('--s', s.toFixed(3));
  const compact = !!(window.matchMedia && window.matchMedia('(max-aspect-ratio: 5/4), (max-width: 760px)').matches);
  msBase = compact ? clamp(w / 520, .72, 1.5) : s;
  fitMenus();
  menu3d.resize();
}
// Menü erscheint / verschwindet oder Bestätigungszeile klappt auf: neu einpassen
{ const mo = new MutationObserver(fitMenus); document.querySelectorAll('.menu, #resetConfirm').forEach(el => mo.observe(el, { attributes: true, attributeFilter: ['class'] })); }
function hideOverlays() { ['overlay', 'pauseOverlay', 'overOverlay'].forEach(id => $(id).classList.add('hidden')); }

/* ---- Karten-Auswahl ---- */
const mapCards = [];
function drawMapPreview(cv, M) {                                         // Draufsicht aus den Kartendaten
  const g = cv.getContext('2d'), s = cv.width, k = s / (CFG.half * 2 + 3), px = v => (v + CFG.half + 1.5) * k;
  g.fillStyle = M.floor.base; g.fillRect(0, 0, s, s);
  g.strokeStyle = M.wall.a; g.lineWidth = 1.2 * k; g.strokeRect(px(-H), px(-H), 2 * H * k, 2 * H * k);
  for (const [x, z, w, d, h, type] of M.boxes.slice().sort((a, b) => a[4] - b[4])) {
    const X = px(x - w / 2), Y = px(z - d / 2);
    g.fillStyle = type === 'crate' ? M.crate.a : M.wall.a; g.fillRect(X, Y, w * k, d * k);
    g.fillStyle = `rgba(255,255,255,${Math.min(.3, h * .06)})`; g.fillRect(X, Y, w * k, d * k);
    g.globalAlpha = .85; g.strokeStyle = hex(M.bandLo); g.lineWidth = 1.2; g.strokeRect(X, Y, w * k, d * k); g.globalAlpha = 1;
  }
  g.fillStyle = '#3ddc6b'; g.beginPath(); g.arc(px(M.spawn[0]), px(M.spawn[1]), 1.1 * k, 0, 7); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
}
function buildMapCards() {
  const list = $('mapList'); list.textContent = ''; mapCards.length = 0;
  MAPS.forEach((M, i) => {
    const c = mk('div', 'map-card'), inn = mk('div', 'tc-in'), cv = mk('canvas', 'tc-prev'), tx = mk('div', 'tc-txt');
    c.setAttribute('role', 'radio'); c.setAttribute('aria-label', M.name); c.style.setProperty('--i', i);
    cv.width = cv.height = 120; drawMapPreview(cv, M);
    c.rec = mk('div', 'tc-rec');
    tx.append(mk('div', 'tc-name', M.name), c.rec); inn.append(cv, tx); c.appendChild(inn);
    c.addEventListener('click', () => { uiClick(); selectMap(i); });
    c.addEventListener('keydown', e => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); uiClick(); selectMap(i); } });
    list.appendChild(c); mapCards.push(c);
  });
}
function selectMap(i) {
  i = clamp(i | 0, 0, MAPS.length - 1);
  if (i !== settings.map) buildMap(i);
  saveSettings(); refreshMenu();
}
function stepMap(d) { const n = MAPS.length; uiClick(); selectMap(((settings.map + d) % n + n) % n); }

/* ---- Waffen-Auswahl (3D-Showroom links, Werte rechts) ---- */
const wBars = [], wDots = [];
function buildWeaponUI() {
  const bars = $('wBars'); bars.textContent = '';
  ['SCHADEN', 'FEUERRATE', 'PRÄZISION', 'MAGAZIN'].forEach(l => {
    const r = mk('div', 'bar'), t = mk('i'), u = mk('u');
    t.appendChild(u); r.append(mk('span', '', l), t); bars.appendChild(r); wBars.push(u);
  });
  const dots = $('wDots'); dots.textContent = '';
  WEAPONS.forEach((w, i) => {
    const d = mk('button', 'w-dot'); d.type = 'button'; d.title = (i + 1) + ' · ' + w.name;
    d.setAttribute('role', 'radio'); d.setAttribute('aria-label', w.name);
    d.addEventListener('click', () => pickWeapon(i));
    dots.appendChild(d); wDots.push(d);
  });
}
function updateWeaponUI(anim) {
  const n = $('wName'); n.textContent = WP.name;
  if (anim && !REDUCED) { n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop'); }
  $('wDesc').textContent = WP.desc; $('wIdx').textContent = (settings.weapon + 1) + ' / ' + WEAPONS.length;
  WP.st.forEach((v, i) => { wBars[i].style.width = v + '%'; });
  wDots.forEach((d, i) => { d.classList.toggle('on', i === settings.weapon); d.setAttribute('aria-checked', i === settings.weapon); });
}
function pickWeapon(i, dir) {
  const n = WEAPONS.length; i = ((i % n) + n) % n;
  if (i === settings.weapon) return;
  if (dir === undefined) dir = i > settings.weapon ? 1 : -1;
  uiClick(); setWeapon(i); saveSettings(); updateWeaponUI(true); menu3d.show(i, dir);
}
const stepWeapon = d => pickWeapon(settings.weapon + d, d);

/* ---- 3D-Showroom: eigener Renderer + eigene Szene, nur solange das Hauptmenü sichtbar ist ----
   start() erzeugt Canvas, Renderer und Szene, stop() gibt alles frei (inkl. WebGL-Kontext), damit das Spiel nicht langsamer wird.
   Die Waffen sind dieselben Modelle wie in der Ego-Ansicht (Geometrien/Materialien werden geteilt und deshalb nie entsorgt). */
const menu3d = (function () {
  const SPIN = REDUCED ? 0.15 : 0.55;                 // Eigendrehung (rad/s)
  const PLAT_R = 2.1, PLAT_H = 0.22, LEN = 3.4, FLOAT = 1.2;
  let rdr = null, scn = null, cam = null, cvs = null, stageEl = null, ro = null, envRT = null;
  let raf = 0, running = false, lastT = 0, bound = false, tt = 0;
  let table = null, swap = null, glowMat = null, beamMat = null;
  let curId = null, wantId = null, showK = 1, spin = SPIN, dragging = false, lastX = 0, lastMoveT = 0;

  const canvas2d = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  function padTexture() {
    const [c, g] = canvas2d(512, 512);
    const gr = g.createRadialGradient(256, 256, 0, 256, 256, 256);
    gr.addColorStop(0, '#2a2218'); gr.addColorStop(.65, '#15120e'); gr.addColorStop(1, '#0b0a08');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    g.translate(256, 256); g.lineWidth = 2; g.strokeStyle = 'rgba(255,138,43,0.55)';
    [70, 130, 190, 240].forEach(r => { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); });
    g.strokeStyle = 'rgba(255,178,90,0.45)';
    for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * 196, Math.sin(a) * 196); g.lineTo(Math.cos(a) * 232, Math.sin(a) * 232); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  }
  function glowTexture() {
    const [c, g] = canvas2d(256, 256), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128), edge = 1 / 1.7;   // Plattformrand relativ zur Ebene
    gr.addColorStop(0, 'rgba(255,138,43,0)'); gr.addColorStop(edge - .02, 'rgba(255,138,43,0.7)');
    gr.addColorStop(edge + .18, 'rgba(255,178,90,0.28)'); gr.addColorStop(1, 'rgba(255,138,43,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c);
  }
  // Studio-Umgebung für die Metall-Reflexe: Verlauf + helle Flächen (blau/pink Kante, weisses Hauptlicht)
  function makeEnv() {
    try {
      const es = new THREE.Scene(), [c, g] = canvas2d(8, 256), gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, '#8a6a48'); gr.addColorStop(.45, '#2a2218'); gr.addColorStop(.6, '#0e0c0a'); gr.addColorStop(1, '#2a1a0e');
      g.fillStyle = gr; g.fillRect(0, 0, 8, 256);
      es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), side: THREE.BackSide })));
      const panel = (col, x, y, z, w, h) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
        m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m);
      };
      panel(0xffffff, -5, 6, 5, 6, 2.5); panel(0xff8a2b, -8, 2, -5, 2, 8); panel(0xffb25a, 8, 2, -5, 2, 8); panel(0xffe8d0, 6, 7, 3, 4, 1.5);
      const pm = new THREE.PMREMGenerator(rdr);
      envRT = pm.fromScene(es, .03); pm.dispose();
      es.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
    } catch (e) { envRT = null; }
  }

  function buildScene() {
    makeEnv(); if (envRT) scn.environment = envRT.texture;
    scn.add(new THREE.HemisphereLight(0xffe0c0, 0x2a1c10, .7));
    const key = new THREE.DirectionalLight(0xfff1e2, 1.3); key.position.set(-5, 7, 6); scn.add(key);
    const rimB = new THREE.DirectionalLight(0xff8a2b, 1.8); rimB.position.set(-7, 3.5, -6); scn.add(rimB);
    const rimP = new THREE.DirectionalLight(0xffb25a, 1.8); rimP.position.set(7, 3.5, -6); scn.add(rimP);
    const kick = new THREE.PointLight(0xffa040, .7, 14); kick.position.set(0, 1.2, 5); scn.add(kick);

    table = new THREE.Group(); scn.add(table);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(PLAT_R, PLAT_R + .12, PLAT_H, 72),
      new THREE.MeshStandardMaterial({ color: 0x14110e, metalness: .85, roughness: .35 }));
    base.position.y = -PLAT_H / 2; table.add(base);
    const top = new THREE.Mesh(new THREE.CircleGeometry(PLAT_R - .02, 72), new THREE.MeshStandardMaterial({ map: padTexture(), metalness: .6, roughness: .45 }));
    top.rotation.x = -Math.PI / 2; top.position.y = .004; table.add(top);
    const g1 = new THREE.TorusGeometry(PLAT_R + .02, .05, 10, 128); g1.rotateX(Math.PI / 2);
    const r1 = new THREE.Mesh(g1, new THREE.MeshBasicMaterial({ color: 0xffb25a })); r1.position.y = .012; table.add(r1);
    const g2 = new THREE.TorusGeometry(PLAT_R + .13, .035, 8, 128); g2.rotateX(Math.PI / 2);
    const r2 = new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ color: 0xff8a2b })); r2.position.y = -PLAT_H + .03; table.add(r2);

    // Lichtkegel von der Plattform zur schwebenden Waffe
    beamMat = new THREE.MeshBasicMaterial({ color: 0xff9a40, transparent: true, opacity: .08, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.6, FLOAT + .1, 40, 1, true), beamMat);
    beam.position.y = (FLOAT + .1) / 2; table.add(beam);

    swap = new THREE.Group(); swap.position.y = FLOAT; table.add(swap);       // hier hängt die aktuelle Waffe

    glowMat = new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const gg = new THREE.PlaneGeometry(PLAT_R * 3.4, PLAT_R * 3.4); gg.rotateX(-Math.PI / 2);
    const glow = new THREE.Mesh(gg, glowMat); glow.position.y = -PLAT_H - .02; scn.add(glow);

    table.rotation.y = -Math.PI / 2 + .5;                                        // Lauf zeigt nach rechts, leicht von vorne
  }

  // Waffe aus den Teilen des Ego-Modells nachbauen, mittig ausrichten und auf eine feste Länge skalieren
  function buildWeapon(id) {
    const g = new THREE.Group();
    models[id].userData.parts.forEach(p => {
      const m = new THREE.Mesh(p.geometry, menuMat(p.material));
      m.position.copy(p.position); m.rotation.copy(p.rotation); m.scale.copy(p.scale); m.userData.shared = true; g.add(m);
    });
    const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    g.children.forEach(m => m.position.sub(c));
    const wrap = new THREE.Group(); wrap.add(g); wrap.scale.setScalar(LEN / Math.max(s.x, s.y, s.z));
    return wrap;
  }
  function placeModel(id) {
    while (swap.children.length) swap.remove(swap.children[0]);
    swap.add(buildWeapon(id)); curId = id;
  }

  function resize() {
    if (!rdr || !stageEl || !cam) return;
    const w = Math.max(1, stageEl.clientWidth), h = Math.max(1, stageEl.clientHeight);
    rdr.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    rdr.setSize(w, h, false);
    cam.aspect = w / h;
    const tv = Math.tan(cam.fov * Math.PI / 360);
    const dist = Math.max(3.3 / (tv * cam.aspect), 1.95 / tv);        // Plattform + Waffe passen immer ins Bild
    const e = .22;                                                    // Blickwinkel von oben (rad)
    cam.position.set(0, .7 + Math.sin(e) * dist, Math.cos(e) * dist);
    cam.lookAt(0, .7, 0);
    cam.updateProjectionMatrix();
  }

  function bindPointer() {
    if (bound) return;
    bound = true;
    const el = stageEl;
    el.addEventListener('pointerdown', e => {
      if (!running || e.button > 0) return;
      dragging = true; lastX = e.clientX; lastMoveT = performance.now(); spin = 0;
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignorieren */ }
      el.classList.add('grabbing', 'touched');
    });
    el.addEventListener('pointermove', e => {
      if (!dragging || !table) return;
      const now = performance.now(), dx = e.clientX - lastX, dtm = Math.max(1, now - lastMoveT);
      lastX = e.clientX; lastMoveT = now;
      const dr = dx * .012;
      table.rotation.y += dr;
      spin = clamp(dr / (dtm / 1000), -7, 7) * .6 + spin * .4;
    });
    const end = e => {
      if (!dragging) return;
      dragging = false; el.classList.remove('grabbing');
      try { el.releasePointerCapture(e.pointerId); } catch (err) { /* ignorieren */ }
      if (performance.now() - lastMoveT > 90) spin = 0;               // losgelassen ohne Schwung
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  const easeOutBack = t => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(.05, Math.max(0, (now - lastT) / 1000));
    lastT = now; tt += dt;
    if (!dragging) {
      spin += (SPIN - spin) * (1 - Math.exp(-dt * 1.4));              // nach Ziehen / Waffenwechsel sanft zurück zur Eigendrehung
      table.rotation.y += spin * dt;
    }
    // Waffenwechsel: alte Waffe schrumpft weg, neue springt herein
    if (curId !== wantId) { showK -= dt * 8; if (showK <= 0) { showK = 0; placeModel(wantId); } }
    else if (showK < 1) showK = Math.min(1, showK + dt * 4.5);
    swap.scale.setScalar(Math.max(.001, curId !== wantId ? showK : easeOutBack(showK)));
    if (!REDUCED) {
      swap.position.y = FLOAT + Math.sin(tt * 1.6) * .07; swap.rotation.z = Math.sin(tt * 1.1) * .04;
      glowMat.opacity = .82 + .1 * Math.sin(now * .0016); beamMat.opacity = .07 + .025 * Math.sin(tt * 2.2);
    }
    rdr.render(scn, cam);
  }

  function start() {
    if (running) return;
    stageEl = $('weaponStage');
    if (!stageEl) return;
    const old = stageEl.querySelector('canvas'); if (old) old.remove();
    cvs = document.createElement('canvas'); cvs.setAttribute('aria-hidden', 'true');
    stageEl.insertBefore(cvs, stageEl.firstChild);
    try { rdr = new THREE.WebGLRenderer({ canvas: cvs, alpha: true, antialias: true }); }
    catch (e) { rdr = null; cvs.remove(); cvs = null; $('overlaySub').textContent = '3D-Vorschau nicht verfügbar.'; return; }
    rdr.setClearColor(0x000000, 0);
    rdr.toneMapping = THREE.ACESFilmicToneMapping; rdr.toneMappingExposure = 1.1;
    scn = new THREE.Scene(); cam = new THREE.PerspectiveCamera(30, 1, .1, 60);
    buildScene(); bindPointer();
    wantId = WP.id; showK = 1; placeModel(wantId);
    spin = SPIN; dragging = false; tt = 0;
    resize();
    if ('ResizeObserver' in window) { ro = new ResizeObserver(resize); ro.observe(stageEl); }
    running = true; lastT = performance.now(); raf = requestAnimationFrame(loop);
  }
  function show(i, dir) {
    wantId = WEAPONS[i].id;
    if (running) spin = clamp(spin + dir * 5, -7, 7);                 // kleiner Dreh-Impuls beim Wechsel
  }
  function stop() {
    running = false;
    if (!rdr) return;
    cancelAnimationFrame(raf); raf = 0;
    if (ro) { ro.disconnect(); ro = null; }
    dragging = false; if (stageEl) stageEl.classList.remove('grabbing');
    scn.traverse(o => {
      if (o.userData.shared) return;                                  // Waffenteile gehören auch dem Spiel
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
    });
    if (envRT) { envRT.dispose(); envRT = null; }
    rdr.dispose(); rdr.forceContextLoss();                            // WebGL-Kontext sofort freigeben
    if (cvs && cvs.parentNode) cvs.parentNode.removeChild(cvs);
    rdr = scn = cam = cvs = table = swap = glowMat = beamMat = null; curId = null;
  }
  return { start, stop, resize, show };
})();

/* ---- Menü-Zustände: Start / Pause / Game Over ---- */
function refreshMenu() {
  const b = bests[curMap.id];
  $('recMap').textContent = curMap.name; $('menuBest').textContent = b || '–';
  mapCards.forEach((c, i) => {
    const on = i === settings.map, r = bests[MAPS[i].id];
    c.classList.toggle('selected', on); c.setAttribute('aria-checked', on); c.tabIndex = on ? 0 : -1;
    c.rec.textContent = r ? '🏆 ' + r : 'Kein Rekord'; c.rec.classList.toggle('has', !!r);
  });
  showResetConfirm(false); updateWeaponUI();
}
function showResetConfirm(on) { $('resetConfirm').classList.toggle('hidden', !on); $('resetRecBtn').classList.toggle('hidden', on); }
function showStart() {
  game.state = 'menu'; firing = clicked = aimHeld = aiming = scoped = false;
  clearActors(); applyFov(); hideOverlays(); el.hud.classList.remove('on'); gun.visible = false;
  $('overlaySub').textContent = '';
  refreshMenu();
  $('overlay').classList.remove('hidden');
  menu3d.start();
}
function showPause() {
  $('pauseWave').textContent = Math.max(1, game.wave); $('pauseScore').textContent = game.score; $('pauseKills').textContent = game.kills;
  $('pauseBest').textContent = bests[curMap.id] || '–';
  $('pauseHint').textContent = 'Klick auf „Weiter“ oder Enter';
  hideOverlays(); $('pauseOverlay').classList.remove('hidden'); gun.visible = true;
}
function showOver(record) {
  $('overWave').textContent = game.wave; $('overKills').textContent = game.kills; $('overScore').textContent = game.score;
  const b = $('overBadge'); b.textContent = record ? '★ NEUER REKORD ★' : 'Rekord (' + curMap.name + '): ' + (bests[curMap.id] || 0);
  b.classList.toggle('newbest', record);
  $('overHint').textContent = '';
  hideOverlays(); $('overOverlay').classList.remove('hidden'); el.hud.classList.remove('on'); gun.visible = false;
}

/* ---- Einstellungen ---- */
let settingsOpen = false, settingsOpener = null;
function openSettings(opener) {
  if (settingsOpen) return;
  settingsOpen = true; settingsOpener = opener || null;
  $('settingsOverlay').classList.remove('hidden'); $('setDoneBtn').focus();
}
function closeSettings() {
  if (!settingsOpen) return;
  settingsOpen = false; $('settingsOverlay').classList.add('hidden'); saveSettings();
  if (settingsOpener && settingsOpener.focus) settingsOpener.focus();
  settingsOpener = null;
}
function applyFov() { camera.fov = viewFov = settings.fov; camera.updateProjectionMatrix(); }
function bindRange(id, key, fmt, after) {
  const r = $(id), o = $(id.replace('s_', 'o_'));
  const sync = () => { r.value = settings[key]; o.textContent = fmt(settings[key]); };
  sync();
  r.addEventListener('input', () => { settings[key] = +r.value; o.textContent = fmt(settings[key]); if (after) after(); saveSettings(); });
  return () => { sync(); if (after) after(); };                          // für "Zurücksetzen"
}
function bindSeg(id, key, after) {
  const box = $(id), upd = () => [...box.children].forEach(b => b.classList.toggle('on', +b.dataset.v === +settings[key]));
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    settings[key] = +b.dataset.v; upd(); if (after) after(); saveSettings(); uiClick();
  });
  upd(); if (after) after();
  return () => { upd(); if (after) after(); };                           // für "Zurücksetzen"
}
const DIFF_INFO = [
  'Gegner halten weniger aus, treffen schwächer und schiessen seltener.',
  'Ausgewogene Werte: so ist das Spiel gedacht.',
  'Zähe Gegner, harte Treffer und schnelleres Feuer.',
];

/* Grafikstufen: Schatten, Schattenauflösung und Render-Auflösung (Pixel-Ratio) */
const QUALITY = [
  { shadow: false, map: 0,    pr: 1 },
  { shadow: true,  map: 1024, pr: 1.5 },
  { shadow: true,  map: 2048, pr: 2 },
];
const QUALITY_INFO = [
  'Keine Schatten und geringere Auflösung. Am flüssigsten auf schwächeren Geräten.',
  'Schatten in mittlerer Qualität und leicht reduzierte Auflösung. Guter Kompromiss.',
  'Schärfste Schatten und volle Auflösung. Braucht die meiste Leistung.',
];
function applyQuality() {
  const Q = QUALITY[settings.quality];
  settings.shadows = Q.shadow ? 1 : 0;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.pr));
  renderer.setSize(innerWidth, innerHeight);
  sun.castShadow = Q.shadow;
  if (Q.shadow && sun.shadow.mapSize.x !== Q.map) {
    sun.shadow.mapSize.set(Q.map, Q.map);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }   // wird mit neuer Grösse neu angelegt
  }
}

const CH_NAMES = ['Klassisch', 'Kreuz', 'T-Form', 'Punkt', 'Kreis', 'Kreis + Punkt'];
const CH_COLORS = ['#ffffff', '#3dff6e', '#35e0ff', '#ffe640', '#ff8a2b', '#ff3b3b'];
function applyCrosshair() {   // Form per data-s, Farbe und Grösse als CSS-Variablen (HUD und Vorschau)
  const st = document.documentElement.style;
  st.setProperty('--xh-c', CH_COLORS[settings.chColor]); st.setProperty('--xh-s', settings.chSize);
  $('crosshair').dataset.s = $('chPreview').dataset.s = settings.chStyle;
  $('chName').textContent = CH_NAMES[settings.chStyle];
}
const SETTING_DEFAULTS = { sens: 1, fov: 75, vol: .7, diff: 1, quality: 2, chStyle: 0, chColor: 0, chSize: 1 };   // Karte und Waffe bleiben unberührt
let resetTimer = 0;
function bindSettings() {
  const syncs = [
    bindRange('s_sens', 'sens', v => (+v).toFixed(2) + '×'),
    bindRange('s_fov', 'fov', v => v + '°', applyFov),
    bindRange('s_vol', 'vol', v => Math.round(v * 100) + '%', () => { if (master) master.gain.value = settings.vol; }),
    bindSeg('chStyleSeg', 'chStyle', applyCrosshair),
    bindSeg('chColorSeg', 'chColor', applyCrosshair),
    bindRange('s_chsize', 'chSize', v => Math.round(v * 100) + '%', applyCrosshair),
    bindSeg('diffSeg', 'diff', () => { $('diffInfo').textContent = DIFF_INFO[settings.diff]; }),
    bindSeg('qualitySeg', 'quality', () => { $('qualityInfo').textContent = QUALITY_INFO[settings.quality]; applyQuality(); }),
  ];
  const btn = $('setResetBtn'), lbl = btn.querySelector('span'), txt = lbl.textContent;
  btn.addEventListener('click', () => {
    Object.assign(settings, SETTING_DEFAULTS);
    syncs.forEach(f => f());
    saveSettings(); uiClick();
    lbl.textContent = 'Zurückgesetzt ✓'; clearTimeout(resetTimer);
    resetTimer = setTimeout(() => { lbl.textContent = txt; }, 1600);
  });
}

/* ---- Menü-Events ---- */
function bindMenu() {
  const on = (id, fn) => $(id).addEventListener('click', fn);
  on('startBtn', () => requestLock(true));
  on('resumeBtn', () => requestLock(false));
  on('againBtn', () => requestLock(true));
  on('pauseMenuBtn', () => { uiClick(); showStart(); });
  on('overMenuBtn', () => { uiClick(); showStart(); });
  on('settingsBtn', e => { uiClick(); openSettings(e.currentTarget); });
  on('pauseSettingsBtn', e => { uiClick(); openSettings(e.currentTarget); });
  on('setDoneBtn', () => { uiClick(); closeSettings(); });
  on('setDoneBtn2', () => { uiClick(); closeSettings(); });
  on('wPrev', () => stepWeapon(-1));
  on('wNext', () => stepWeapon(1));
  on('resetRecBtn', () => { uiClick(); showResetConfirm(true); $('resetNo').focus(); });
  on('resetNo', () => { uiClick(); showResetConfirm(false); $('resetRecBtn').focus(); });
  on('resetYes', () => { uiClick(); delete bests[curMap.id]; saveBests(); refreshMenu(); $('resetRecBtn').focus(); });
  bindParallax();
}
// Parallax: Hintergrund-Ebenen folgen der Maus (weich nachgeführt, nur solange sich etwas bewegt)
function bindParallax() {
  if (REDUCED) return;
  const ov = $('overlay');
  let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
  const step = () => {
    cx += (tx - cx) * .07; cy += (ty - cy) * .07;
    ov.style.setProperty('--px', cx.toFixed(3)); ov.style.setProperty('--py', cy.toFixed(3));
    raf = (Math.abs(tx - cx) > .003 || Math.abs(ty - cy) > .003) ? requestAnimationFrame(step) : 0;
  };
  ov.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const r = ov.getBoundingClientRect();
    tx = clamp(((e.clientX - r.left) / Math.max(1, r.width) - .5) * 2, -1, 1);
    ty = clamp(((e.clientY - r.top) / Math.max(1, r.height) - .5) * 2, -1, 1);
    if (!raf) raf = requestAnimationFrame(step);
  });
  ov.addEventListener('pointerleave', () => { tx = 0; ty = 0; if (!raf) raf = requestAnimationFrame(step); });
}
function clearActors() {
  [...enemies].forEach(removeEnemy);
  projectiles.splice(0).forEach(p => scene.remove(p.m)); packs.splice(0).forEach(k => scene.remove(k.g));
  clearFx();
  parts.forEach(p => { p.life = 0; p.m.visible = false; });
}
function resetGame() {
  clearActors(); resetReloadAnim();
  Object.assign(player, { x: curMap.spawn[0], y: 0, z: curMap.spawn[1], vx: 0, vz: 0, vy: 0, yaw: 0, pitch: 0, onGround: true, health: CFG.maxHealth,
    ammoBy: WEAPONS.map(w => w.mag), ammo: WP.mag, reloading: false, reloadT: 0, cd: 0, recoil: 0, bob: 0, swap: 0 });
  Object.assign(game, { wave: 0, score: 0, kills: 0, sinceDrop: 0, toSpawn: 0, waitNext: true, nextT: 1.5 });
  dmgFlash = 0; firing = clicked = aimHeld = aiming = scoped = false; applyFov();
}
function gameOver() {
  game.state = 'over'; firing = clicked = aimHeld = false;
  const record = game.score > (bests[curMap.id] || 0);
  if (record) { bests[curMap.id] = game.score; saveBests(); }
  document.exitPointerLock();
  showOver(record);
}

/* ================= Eingabe ================= */
// Maus erfassen = Spiel läuft. fresh = true: neues Spiel (Start / Nochmal), false: nach der Pause weiter.
function requestLock(fresh) {
  audioInit(); pendingStart = fresh;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {});
}
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) {
    if (pendingStart) { resetGame(); pendingStart = false; }
    game.state = 'playing'; hideOverlays(); el.hud.classList.add('on'); gun.visible = true; menu3d.stop(); clock.getDelta();
  } else if (game.state === 'playing') {
    game.state = 'paused'; firing = clicked = aimHeld = aiming = scoped = false; applyFov();
    showPause();
  }
});
document.addEventListener('pointerlockerror', () => {
  const msg = 'Maus konnte nicht erfasst werden. Kurz warten und erneut klicken (oder Seite im eigenen Tab öffnen).';
  $('overlaySub').textContent = msg; $('pauseHint').textContent = msg; $('overHint').textContent = msg;
});
document.addEventListener('mousemove', e => {
  if (game.state !== 'playing' || document.pointerLockElement !== canvas) return;
  if (Math.abs(e.movementX) > 250 || Math.abs(e.movementY) > 250) return;
  const sens = CFG.sens * settings.sens * (viewFov / settings.fov);   // beim Zoomen langsamer
  player.yaw -= e.movementX * sens; player.pitch -= e.movementY * sens;
});
addEventListener('mousedown', e => {
  if (game.state !== 'playing') return;
  if (e.button === 0) firing = clicked = true; else if (e.button === 2) aimHeld = true;
});
addEventListener('mouseup', e => { if (e.button === 0) firing = clicked = false; else if (e.button === 2) aimHeld = false; });
addEventListener('contextmenu', e => e.preventDefault());
// Mausrad: Waffe wechseln (runter = nächste, hoch = vorherige); gedrosselt, damit Touchpads nicht durchrauschen
let wheelT = 0;
addEventListener('wheel', e => {
  if (game.state !== 'playing' || settingsOpen) return;
  e.preventDefault();
  const now = performance.now(); if (now - wheelT < 130 || !e.deltaY) return;
  wheelT = now;
  const n = WEAPONS.length; switchWeapon((settings.weapon + (e.deltaY > 0 ? 1 : -1) + n) % n);
}, { passive: false });
// Tasten im Hauptmenü: ← → Waffe, ↑ ↓ Karte, 1–4 Waffe direkt, Enter startet
function menuKey(e) {
  if (e.repeat) return;
  const onBtn = !!(e.target && e.target.closest && e.target.closest('button, .map-card'));
  if (e.code === 'ArrowLeft') { e.preventDefault(); stepWeapon(-1); }
  else if (e.code === 'ArrowRight') { e.preventDefault(); stepWeapon(1); }
  else if (e.code === 'ArrowUp') { e.preventDefault(); stepMap(-1); }
  else if (e.code === 'ArrowDown') { e.preventDefault(); stepMap(1); }
  else if (/^Digit[1-4]$/.test(e.code) && +e.code.slice(5) <= WEAPONS.length) pickWeapon(+e.code.slice(5) - 1);
  else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !onBtn) requestLock(true);
}
addEventListener('keydown', e => {
  if (settingsOpen) {                                                   // Einstellungen offen: nur Esc schliesst, der Rest gehört den Bedienelementen
    if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); closeSettings(); }
    return;
  }
  keys[e.code] = true;
  if (e.code === 'Space' && game.state === 'playing') e.preventDefault();
  if (game.state === 'menu') { menuKey(e); return; }
  if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat && !(e.target && e.target.closest && e.target.closest('button'))) {
    if (game.state === 'paused') requestLock(false); else if (game.state === 'over') requestLock(true);
  }
  if (game.state !== 'playing') return;
  if (e.code === 'KeyR') startReload();
  const n = e.code.startsWith('Digit') ? +e.code.slice(5) - 1 : -1;
  if (n >= 0 && n < WEAPONS.length) switchWeapon(n);
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; firing = clicked = aimHeld = false; });

/* ================= Hauptschleife ================= */
const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), .033);
  for (const f of mapAnims) f(dt, clock.elapsedTime);
  if (game.state === 'playing') {
    updatePlayer(dt); updateEnemies(dt); updateProjectiles(dt); updatePacks(dt); updateWaves(dt); updateHUD();
  } else if (game.state !== 'paused') {          // Menü / Game Over: Kamera kreist über der Arena
    menuT += dt * .15;
    camera.position.set(Math.cos(menuT) * 17, 8, Math.sin(menuT) * 17); camera.lookAt(0, 1, 0);
  }
  if (game.state !== 'paused') updateFx(dt);
  for (const p of parts) if (p.life > 0) {
    p.life -= dt; p.vy -= 9 * dt; const q = p.m.position;
    q.x += p.vx * dt; q.y += p.vy * dt; q.z += p.vz * dt;
    if (q.y < .03) { q.y = .03; p.vx = p.vz = p.vy = 0; }
    p.m.scale.setScalar(clamp(p.life * 3, 0, 1)); if (p.life <= 0) p.m.visible = false;
  }
  if (game.state === 'playing' && WP.scope && adsK > .05) renderScope();   // Linse im Zielfernrohr zuerst, dann das Hauptbild
  renderer.render(scene, camera); renderer.shadowMap.autoUpdate = true;
}
buildMap(settings.map); setWeapon(settings.weapon); buildMapCards(); buildWeaponUI(); bindSettings(); bindMenu(); resetGame();
uiScale(); showStart();
loop();
})();
