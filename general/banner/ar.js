// ctrl-alt-find · banner AR
// Eén engine voor alle opleidingsbanners. Het anker is de QR-code op de voet
// (rechtsonder): die opent de pagina én geeft de pose van de banner.
//
// Bannerassen (meter): oorsprong linksonder van de banner, x naar rechts,
// y omhoog, z uit de banner naar de kijker toe.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const ORDER = ['sem', 'mct', 'ctai', 'iot', 'wdd'];
export const LABEL = { sem: 'SEM', mct: 'MCT', ctai: 'CTAI', iot: 'IOT', wdd: 'WDD' };
const KEY = 'ctrl-alt-find:banners:v1';
const JSQR = new URL('./vendor/jsQR.js', import.meta.url).href;

// Gedeelde maten van de fysieke banners. Overschrijfbaar per pagina (cfg.layout)
// of via de URL (?qrsize=0.12&qrx=0.88&qry=0.05&logoy=1.8&codey=1.62&fov=66).
export const LAYOUT = {
  w: 1.0, h: 2.0,                     // banner 1 m breed, 2 m hoog
  qr: { size: 'auto', x: 0.95, y: 0.04 }, // QR-zijde zonder witrand ('auto' = Brother-sticker) + middelpunt
  logo: { x: 0.5, y: 1.82 },          // middelpunt Howest-logo
  codeGap: 0.26,                      // middelpunt cijfer-/hintpaneel zoveel onder het logo
  fov: 66,                            // horizontale FOV (lange zijde) camera
};

// Zijde van een QR zoals ~/Dev/brother-labels hem print op 24 mm TZe:
// 128 printpins @ 180 dpi, randloos, foutcorrectie M, geheel aantal dots per module.
const QR_M_BYTES = [14, 26, 42, 62, 84, 106, 122, 152, 180, 213, 251, 287];
export function brotherQrSize(text, pins = 128, dpi = 180) {
  const bytes = new TextEncoder().encode(text).length;
  const v = QR_M_BYTES.findIndex((c) => c >= bytes) + 1 || QR_M_BYTES.length;
  const n = 17 + 4 * v, scale = Math.max(1, Math.floor(pins / n));
  return (n * scale / dpi) * 0.0254;
}

// Volgorde van de 5 cijfers (de hint na 5 scans), licht versleuteld zodat ze niet leesbaar
// in de broncode staat. Aanmaken: btoa(['ctai','mct','iot','sem','wdd'].reverse().join(','))
const ORDER_HINT = 'aW90LG1jdCxjdGFpLHNlbSx3ZGQ=';
export const codeOrder = () => atob(ORDER_HINT).split(',').reverse();

const params = new URLSearchParams(location.search);
const num = (k, d) => { const v = parseFloat(params.get(k)); return Number.isFinite(v) ? v : d; };

export function loadProgress() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
function saveProgress(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* privé-venster */ } }
export function resetProgress() { saveProgress({}); }

const loadScript = (src) => new Promise((ok, fail) => {
  const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = fail; document.head.append(s);
});

// ───────────────────────────── voortgang ─────────────────────────────
function registerVisit(cfg) {
  if (params.has('reset')) {
    resetProgress();
    params.delete('reset');
    history.replaceState(null, '', location.pathname + (params.size ? '?' + params : '') + location.hash);
  }
  const p = loadProgress();
  const first = !p[cfg.id];
  p[cfg.id] = { f: String(cfg.digit ?? cfg.fragment ?? ''), t: p[cfg.id]?.t ?? Date.now() };
  saveProgress(p);
  const done = ORDER.filter((id) => p[id]);
  const complete = done.length === ORDER.length;
  return { p, first, done, complete };
}

// ───────────────────────────── QR-tracker ─────────────────────────────
class QrTracker {
  constructor(video, id) {
    this.video = video; this.id = id; this.last = null; this.flip = 0;
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
  }
  async init() {
    if ('BarcodeDetector' in window) {
      try {
        const f = await window.BarcodeDetector.getSupportedFormats();
        if (f.includes('qr_code')) this.det = new window.BarcodeDetector({ formats: ['qr_code'] });
      } catch { /* geen native detector */ }
    }
    if (!this.det) await loadScript(JSQR);
  }
  // Welke banner hoort bij deze QR? null = onbekende QR (testcode) → toegelaten.
  bannerOf(text) {
    const m = /\/banner\/([a-z]+)/i.exec(text || '');
    return m && ORDER.includes(m[1].toLowerCase()) ? m[1].toLowerCase() : null;
  }
  pick(list) {
    let best = null, other = null;
    for (const c of list) {
      const b = this.bannerOf(c.text);
      if (b && b !== this.id) { other = b; continue; }
      const area = Math.abs((c.corners[1].x - c.corners[0].x) * (c.corners[3].y - c.corners[0].y));
      if (!best || (b === this.id && !best.own) || area > best.area) best = { ...c, own: b === this.id, area };
    }
    return best || (other ? { other } : null);
  }
  async detect() {
    const v = this.video, vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || v.readyState < 2) return null;
    if (this.det) {
      const codes = await this.det.detect(v);
      return this.pick(codes.filter((c) => c.cornerPoints?.length === 4)
        .map((c) => ({ corners: c.cornerPoints.map((p) => ({ x: p.x, y: p.y })), text: c.rawValue })));
    }
    let r = null;
    if (this.last) {            // eerst rond de vorige positie op volle resolutie: werkt ook van ver
      const xs = this.last.map((p) => p.x), ys = this.last.map((p) => p.y);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      const s = Math.max(160, (Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys)) * 1.6);
      r = this.scan(cx - s / 2, cy - s / 2, s, s, 640);
    }
    if (!r) r = this.scan(0, 0, vw, vh, (this.flip ^= 1) ? 720 : 1280);
    this.last = r && !r.other ? r.corners : null;
    return r;
  }
  // Eén ImageData (camerabeeld uit WebXR) scannen.
  async detectImage(img) {
    if (this.det) {
      const codes = await this.det.detect(img);
      return this.pick(codes.filter((c) => c.cornerPoints?.length === 4)
        .map((c) => ({ corners: c.cornerPoints.map((p) => ({ x: p.x, y: p.y })), text: c.rawValue })));
    }
    const q = window.jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
    if (!q) return null;
    const L = q.location;
    return this.pick([{ text: q.data, corners: [L.topLeftCorner, L.topRightCorner, L.bottomRightCorner, L.bottomLeftCorner].map((p) => ({ x: p.x, y: p.y })) }]);
  }
  scan(x, y, w, h, maxSide) {
    const v = this.video;
    x = Math.max(0, Math.round(x)); y = Math.max(0, Math.round(y));
    w = Math.min(v.videoWidth - x, Math.round(w)); h = Math.min(v.videoHeight - y, Math.round(h));
    if (w < 40 || h < 40) return null;
    const k = Math.min(1, maxSide / Math.max(w, h));
    const cw = Math.round(w * k), ch = Math.round(h * k);
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    this.ctx.drawImage(v, x, y, w, h, 0, 0, cw, ch);
    const img = this.ctx.getImageData(0, 0, cw, ch);
    const q = window.jsQR(img.data, cw, ch, { inversionAttempts: 'dontInvert' });
    if (!q) return null;
    const L = q.location, map = (p) => ({ x: x + p.x / k, y: y + p.y / k });
    return this.pick([{ text: q.data, corners: [L.topLeftCorner, L.topRightCorner, L.bottomRightCorner, L.bottomLeftCorner].map(map) }]);
  }
}

// Homografie vlak (X,Y) → beeld (u,v) uit 4 punten (DLT, h33 = 1).
export function homography(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [X, Y] = src[i], { x: u, y: v } = dst[i];
    A.push([X, Y, 1, 0, 0, 0, -u * X, -u * Y]); b.push(u);
    A.push([0, 0, 0, X, Y, 1, -v * X, -v * Y]); b.push(v);
  }
  for (let c = 0; c < 8; c++) {           // Gauss met pivot
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    if (Math.abs(A[c][c]) < 1e-12) return null;
    for (let r = 0; r < 8; r++) if (r !== c) {
      const f = A[r][c] / A[c][c]; if (!f) continue;
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c];
    }
  }
  return b.map((v, i) => v / A[i][i]).concat(1);
}

// Pose (banner → camera, three.js-assen) uit homografie en intrinsieken.
const _r1 = new THREE.Vector3(), _r2 = new THREE.Vector3(), _r3 = new THREE.Vector3(), _t = new THREE.Vector3();
const _p = new THREE.Vector3(), _q = new THREE.Vector3();
const FLIP = new THREE.Matrix4().makeScale(1, -1, -1);
export function poseFromH(H, K, out) {
  const col = (i) => new THREE.Vector3((H[i] - K.cx * H[6 + i]) / K.f, (H[3 + i] - K.cy * H[6 + i]) / K.f, H[6 + i]);
  const a1 = col(0), a2 = col(1), a3 = col(2);
  let lam = 2 / (a1.length() + a2.length());
  if (a3.z * lam < 0) lam = -lam;
  _r1.copy(a1).multiplyScalar(lam); _r2.copy(a2).multiplyScalar(lam); _t.copy(a3).multiplyScalar(lam);
  _r3.crossVectors(_r1, _r2).normalize();
  _p.addVectors(_r1, _r2).normalize();
  _q.crossVectors(_r3, _p).normalize();
  _r1.subVectors(_p, _q).normalize(); _r2.addVectors(_p, _q).normalize();
  _r3.crossVectors(_r1, _r2);
  out.makeBasis(_r1, _r2, _r3).setPosition(_t);
  return out.premultiply(FLIP);
}

// Pose banner → XR-wereld uit QR-hoeken (pixels, y omlaag) in het camerabeeld van één XRView.
// vm = view.transform.matrix, pm = view.projectionMatrix (kolomgewijs, zoals WebXR ze geeft).
const _vmx = new THREE.Matrix4();
export function poseFromXrView(corners, w, h, vm, pm, obj, out) {
  const norm = corners.map((c) => ({
    x: ((2 * c.x / w - 1) + pm[8]) / pm[0],
    y: -((1 - 2 * c.y / h) + pm[9]) / pm[5] }));
  const H = homography(obj, norm);
  if (!H) return null;
  return poseFromH(H, { f: 1, cx: 0, cy: 0 }, out).premultiply(_vmx.fromArray(vm));
}

// Rechtopstaande QR (zwaartekracht = +y) samen fitten over meerdere XR-views.
// Onbekenden: QR-middelpunt (x,y,z) en draaiing rond de verticale as. Gauss-Newton op de
// herprojectiefout in pixels. samples: [{corners, w, h, vm, pm}], half = halve QR-zijde.
export function fitUprightQr(samples, half, init) {
  let best = null;
  for (const da of [0, 0.5, -0.5, 1.2, -1.2, Math.PI]) {
    const f = fitOnce(samples, half, [init[0], init[1], init[2], init[3] + da]);
    if (!best || f.rms < best.rms) best = f;
    if (best.rms < 3) break;
  }
  return best;
}
function fitOnce(samples, half, init) {
  const loc = [[-half, half], [half, half], [half, -half], [-half, -half]];
  const views = samples.map((sm) => ({ ...sm, inv: new THREE.Matrix4().fromArray(sm.vm).invert(), P: new THREE.Matrix4().fromArray(sm.pm) }));
  const v = new THREE.Vector3();
  const resid = (q) => {
    const [x, y, z, a] = q, ca = Math.cos(a), sa = Math.sin(a), r = [];
    for (const vw of views) for (let i = 0; i < 4; i++) {
      const [dx, dy] = loc[i];
      v.set(x + ca * dx, y + dy, z - sa * dx).applyMatrix4(vw.inv).applyMatrix4(vw.P);
      r.push((v.x + 1) / 2 * vw.w - vw.corners[i].x, (1 - v.y) / 2 * vw.h - vw.corners[i].y);
    }
    return r;
  };
  const cost = (r) => r.reduce((s, x) => s + x * x, 0);
  let q = init.slice(), r0 = resid(q), c0 = cost(r0), lam = 1e-3;
  for (let it = 0; it < 40; it++) {            // Levenberg-Marquardt
    const J = [0, 1, 2, 3].map((k) => {
      const qq = q.slice(); qq[k] += 1e-5;
      return resid(qq).map((ri, i) => (ri - r0[i]) / 1e-5);
    });
    const A = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => J[i].reduce((s, _, n) => s + J[i][n] * J[j][n], 0)));
    const g = [0, 1, 2, 3].map((i) => J[i].reduce((s, _, n) => s + J[i][n] * r0[n], 0));
    let stepped = false;
    for (let tries = 0; tries < 8 && !stepped; tries++) {
      const Ad = A.map((row, i) => row.map((x, j) => (i === j ? x * (1 + lam) : x)));
      const d = solve4(Ad, g.map((x) => -x));
      if (!d) { lam *= 10; continue; }
      const qn = q.map((x, i) => x + d[i]), rn = resid(qn), cn = cost(rn);
      if (cn < c0) {
        const small = Math.hypot(d[0], d[1], d[2]) < 1e-6 && Math.abs(d[3]) < 1e-6;
        q = qn; r0 = rn; c0 = cn; lam = Math.max(lam / 5, 1e-7); stepped = true;
        if (small) it = 99;
      } else lam *= 10;
    }
    if (!stepped) break;
  }
  return { q, rms: Math.sqrt(c0 / r0.length) };
}
function solve4(A, b) {
  A = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < 4; c++) {
    let p = c; for (let r = c + 1; r < 4; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    if (Math.abs(A[c][c]) < 1e-15) return null;
    for (let r = 0; r < 4; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 5; k++) A[r][k] -= f * A[c][k]; }
  }
  return A.map((r, i) => r[4] / r[i]);
}

// Toestelrichting als quaternion (zoals three's DeviceOrientationControls).
const _euler = new THREE.Euler(), _q0 = new THREE.Quaternion(), _z = new THREE.Vector3(0, 0, 1);
const _q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
function deviceQuat(e, out) {
  const d = THREE.MathUtils.DEG2RAD;
  _euler.set((e.beta || 0) * d, (e.alpha || 0) * d, -(e.gamma || 0) * d, 'YXZ');
  out.setFromEuler(_euler).multiply(_q1);
  const o = (screen.orientation?.angle ?? window.orientation ?? 0) * d;
  return out.multiply(_q0.setFromAxisAngle(_z, -o));
}

// ───────────────────────────── tekstjes op canvas ─────────────────────────────
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function labelTexture(text, sub, color) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const g = c.getContext('2d');
  g.font = '800 58px "Bricolage Grotesque", system-ui, sans-serif';
  const w = Math.min(500, Math.max(g.measureText(text).width + 64, 200));
  const x = (512 - w) / 2;
  rr(g, x, 14, w, 96, 48); g.fillStyle = 'rgba(16,10,34,.82)'; g.fill();
  g.lineWidth = 4; g.strokeStyle = color; g.stroke();
  g.fillStyle = '#f4efff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 64);
  if (sub) { g.font = '500 26px "JetBrains Mono", monospace'; g.fillStyle = color; g.fillText(sub, 256, 138); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function glowTexture(color) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, color); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function barTexture(color) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, 64);
  grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(0.5, color); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(c);
}

// ───────────────────────────── iconen ─────────────────────────────
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.1, ...extra });
const ICONS = {
  phone(C) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.14, 0.012, 3, 0.01), mat('#16102a')));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.064, 0.122), new THREE.MeshBasicMaterial({ color: C.b }));
    scr.position.z = 0.0065; g.add(scr);
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.046 - (i % 2) * 0.014, 0.012), new THREE.MeshBasicMaterial({ color: i ? '#ffffff' : C.a }));
      bar.position.set(-(i % 2) * 0.007, 0.04 - i * 0.024, 0.007); g.add(bar);
    }
    g.userData.spin = 0.6; return g;
  },
  headset(C) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.075, 0.07, 4, 0.025), mat('#efeaff')));
    const visor = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.06, 0.01, 3, 0.02), mat('#140d28', { metalness: 0.6, roughness: 0.15 }));
    visor.position.z = 0.036; g.add(visor);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.009, 8, 32, Math.PI), mat(C.c));
    strap.rotation.x = Math.PI / 2; strap.rotation.z = Math.PI; strap.position.z = -0.03; g.add(strap);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.CircleGeometry(0.014, 20), new THREE.MeshBasicMaterial({ color: C.b }));
      eye.position.set(s * 0.032, 0, 0.0425); g.add(eye);
    }
    g.userData.spin = 0.5; return g;
  },
  brain(C) {
    const g = new THREE.Group(), layers = [3, 4, 3], pts = [];
    layers.forEach((n, l) => {
      for (let i = 0; i < n; i++) {
        const p = new THREE.Vector3((l - 1) * 0.06, (i - (n - 1) / 2) * 0.04, 0);
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.011, 16, 12), new THREE.MeshBasicMaterial({ color: l === 1 ? C.a : C.b }));
        s.position.copy(p); g.add(s); pts.push({ p, l, s });
      }
    });
    const seg = [];
    for (const a of pts) for (const b of pts) if (b.l === a.l + 1) seg.push(a.p, b.p);
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(seg), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45 })));
    g.userData.nodes = pts.map((x) => x.s); g.userData.spin = 0.4; return g;
  },
  chip(C) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.08, 0.014, 2, 0.006), mat('#1b1433')));
    const core = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.036), new THREE.MeshBasicMaterial({ color: C.b }));
    core.position.z = 0.0075; g.add(core);
    const pin = new THREE.BoxGeometry(0.008, 0.02, 0.004), pm = mat('#d9d4ea', { metalness: 0.8, roughness: 0.3 });
    for (let i = 0; i < 4; i++) for (let s = 0; s < 4; s++) {
      const m = new THREE.Mesh(pin, pm), o = (i - 1.5) * 0.018;
      if (s < 2) m.position.set(o, (s ? 1 : -1) * 0.048, 0); else { m.rotation.z = Math.PI / 2; m.position.set((s === 3 ? 1 : -1) * 0.048, o, 0); }
      g.add(m);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.064, 48), new THREE.MeshBasicMaterial({ color: C.b, transparent: true, side: THREE.DoubleSide }));
    g.add(ring); g.userData.ring = ring; g.userData.spin = 0.3; return g;
  },
  knot(C) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.TorusKnotGeometry(0.032, 0.011, 120, 12, 2, 3), new THREE.MeshNormalMaterial());
    g.add(m); g.userData.spin = 1.1; return g;
  },
  play(C) {
    const g = new THREE.Group();
    const s = new THREE.Shape(); s.moveTo(-0.022, -0.03); s.lineTo(0.032, 0); s.lineTo(-0.022, 0.03); s.closePath();
    const tri = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }), mat(C.a));
    tri.position.z = -0.007; g.add(tri);
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.006, 10, 48), mat('#efeaff')));
    g.userData.spin = 0.5; return g;
  },
  spark(C) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.045), mat(C.b, { flatShading: true, emissive: C.c, emissiveIntensity: 0.4 })));
    g.userData.spin = 0.8; return g;
  },
};

function island(C, spec, i) {
  const g = new THREE.Group();
  const seed = (i + 1) * 9301;
  const rock = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.13, 7, 1), mat('#3a2d5c', { flatShading: true, roughness: 0.9 }));
  rock.rotation.x = Math.PI; rock.rotation.y = seed % 7; rock.position.y = -0.078; g.add(rock);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.108, 0.026, 7), mat(C.c, { flatShading: true, roughness: 0.7 }));
  top.rotation.y = rock.rotation.y; top.position.y = 0; g.add(top);
  const icon = (ICONS[spec.icon] || ICONS.spark)(C);
  icon.position.y = 0.1; g.add(icon);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(spec.title, spec.sub, C.b), transparent: true, depthWrite: false }));
  label.scale.set(0.3, 0.094, 1); label.position.y = 0.215; label.renderOrder = 5; g.add(label);
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 0.06; hit.userData.spec = spec; g.add(hit);
  g.userData = { icon, hit, base: new THREE.Vector3(...spec.pos), phase: i * 1.7 };
  return g;
}

// ───────────────────────────── hoofdprogramma ─────────────────────────────
export async function start(cfg) {
  const L = structuredClone(LAYOUT);
  Object.assign(L, cfg.layout || {});
  L.qr = { ...LAYOUT.qr, ...(cfg.layout?.qr || {}) };
  L.qr.size = num('qrsize', L.qr.size); L.qr.x = num('qrx', L.qr.x); L.qr.y = num('qry', L.qr.y);
  L.logo = { ...LAYOUT.logo, ...(cfg.layout?.logo || {}) };
  L.logo.x = num('logox', L.logo.x); L.logo.y = num('logoy', L.logo.y);
  const codeY = num('codey', L.logo.y - L.codeGap);
  const qrSizeFor = (text) => (L.qr.size === 'auto' ? brotherQrSize(text || location.origin + location.pathname) : L.qr.size);
  const qrHere = qrSizeFor(location.origin + location.pathname);
  const FOV = num('fov', L.fov);
  const C = { a: '#ff3d8b', b: '#3ee6f5', c: '#8b6cff', ...(cfg.colors || {}) };
  for (const [k, v] of Object.entries(C)) document.documentElement.style.setProperty('--' + k, v);

  const state = registerVisit(cfg);

  // ── DOM ──
  document.title = `${cfg.short} · AR-banner`;
  document.body.insertAdjacentHTML('beforeend', `
<video id="cam" playsinline muted autoplay></video>
<canvas id="gl"></canvas>
<div class="hud">
  <div class="hint" aria-hidden="true"><i></i><i></i><i></i><i></i><span>QR-code op de voet</span></div>
  <div class="top">
    <div class="brand"><small><a class="home" href="/#banners">← Overzicht</a></small>${cfg.short}<span>${cfg.name || ''}</span></div>
    <div class="pill" id="status" data-s="idle" role="status" aria-live="polite">Voorbeeldweergave</div>
  </div>
  <div class="tools" id="tools" hidden>
    <button class="btn ghost small" id="rescan" hidden>Opnieuw scannen</button>
    <button class="btn ghost small" id="place">Plaats zonder QR</button>
    <button class="btn ghost small" id="stopxr" hidden>Stop AR</button>
  </div>
  <section class="card" id="card" hidden><button class="x" id="cardX" aria-label="Sluiten">×</button><div class="k" id="cardK"></div><h2 id="cardT"></h2><p id="cardP"></p></section>
  <div class="progress" id="progress"></div>
</div>
<div class="intro" id="intro"><div>
  <small><a class="home" href="/#banners">← Overzicht</a> · ${cfg.short}</small>
  <h1>${cfg.headline || cfg.name || cfg.short}</h1>
  <p>${cfg.intro || 'Richt je camera op de banner en zie hem tot leven komen.'}</p>
  <div class="row">
    <button class="btn" id="go">Start AR</button>
    <button class="btn ghost" id="preview">Bekijk zonder camera</button>
  </div>
  <div class="note" id="note">Houd je telefoon even op ±20 cm van de QR-code op de voet (rechtsonder). Eén keer scannen volstaat: daarna blijft de banner op zijn plaats en kun je achteruit stappen.</div>
</div></div>`);
  const $ = (id) => document.getElementById(id);
  const statusEl = $('status');
  const setStatus = (s, text) => { if (statusEl.textContent === text && statusEl.dataset.s === s) return; statusEl.dataset.s = s; statusEl.textContent = text; };

  // voortgangschips
  $('progress').innerHTML = ORDER.map((id) =>
    `<span class="chip${state.p[id] ? ' on' : ''}${id === cfg.id ? ' here' : ''}">${LABEL[id]}</span>`).join('') +
    `<span class="count">${state.done.length}/${ORDER.length} gescand</span>`;

  try { await document.fonts.load('800 58px "Bricolage Grotesque"'); await document.fonts.load('500 26px "JetBrains Mono"'); } catch { /* fallback-font */ }

  // ── three.js ──
  const canvas = $('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local');
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#40305f', 2.2));
  const sun = new THREE.DirectionalLight('#ffffff', 2.4); sun.position.set(1, 3, 2); scene.add(sun);

  const arCam = new THREE.PerspectiveCamera(); arCam.matrixAutoUpdate = false;
  const pvCam = new THREE.PerspectiveCamera(38, 1, 0.02, 60);
  const xrCam = new THREE.PerspectiveCamera(70, 1, 0.02, 60);
  const anchor = new THREE.Group(); anchor.matrixAutoUpdate = false; anchor.visible = false; scene.add(anchor);
  const world = new THREE.Group(); anchor.add(world);   // alle inhoud in bannerassen

  // Voorbeeldbanner (enkel zonder camera)
  const pv = new THREE.Group(); anchor.add(pv);
  {
    const c = document.createElement('canvas'); c.width = 512; c.height = 1024;
    const g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, 1024);
    grd.addColorStop(0, '#1a1036'); grd.addColorStop(1, '#0b0718'); g.fillStyle = grd; g.fillRect(0, 0, 512, 1024);
    g.fillStyle = 'rgba(255,255,255,.9)'; g.font = '800 52px "Bricolage Grotesque", sans-serif'; g.textAlign = 'center';
    g.fillText('howest', L.logo.x * 512, (1 - L.logo.y / L.h) * 1024 + 18);
    g.fillStyle = C.b; g.font = '800 150px "Bricolage Grotesque", sans-serif'; g.fillText(cfg.short, 256, 520);
    g.fillStyle = '#bdb6d9'; g.font = '500 26px "JetBrains Mono", monospace';
    (cfg.name || '').split(' & ').forEach((ln, i, a) => g.fillText(ln + (i < a.length - 1 ? ' &' : ''), 256, 580 + i * 36));
    g.font = '500 20px "JetBrains Mono", monospace'; g.fillStyle = 'rgba(255,255,255,.35)'; g.fillText('voorbeeldweergave', 256, 980);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(L.w, L.h), new THREE.MeshBasicMaterial({ map: t }));
    plane.position.set(L.w / 2, L.h / 2, -0.002); pv.add(plane);
    const qr = new THREE.Mesh(new THREE.PlaneGeometry(qrHere, qrHere), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    qr.position.set(L.qr.x, L.qr.y, 0); pv.add(qr);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(2.2, 48), new THREE.MeshBasicMaterial({ color: '#150d2c' }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(L.w / 2, -0.001, 0.4); pv.add(floor);
  }

  // Hoekhaken + scanlijn
  const frame = new THREE.Group(); world.add(frame);
  const lineMat = new THREE.MeshBasicMaterial({ color: C.b, transparent: true, opacity: 0.95 });
  const arm = 0.14, th = 0.012;
  for (const [x, y, sx, sy] of [[0, 0, 1, 1], [L.w, 0, -1, 1], [0, L.h, 1, -1], [L.w, L.h, -1, -1]]) {
    const h = new THREE.Mesh(new THREE.PlaneGeometry(arm, th), lineMat); h.position.set(x + sx * arm / 2, y, 0.01);
    const v = new THREE.Mesh(new THREE.PlaneGeometry(th, arm), lineMat); v.position.set(x, y + sy * arm / 2, 0.01);
    frame.add(h, v);
  }
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(L.w * 1.08, 0.16),
    new THREE.MeshBasicMaterial({ map: barTexture(C.b), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  scan.position.set(L.w / 2, 0, 0.02); world.add(scan);

  // Pixeldeeltjes
  const N = cfg.particles ?? 120;
  const parts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), N);
  const pd = [], palette = [C.a, C.b, C.c, '#ffffff'].map((c) => new THREE.Color(c));
  for (let i = 0; i < N; i++) {
    pd.push({ x: -0.15 + Math.random() * (L.w + 0.3), y: Math.random() * (L.h + 0.3), z: 0.02 + Math.random() * 0.4,
      v: 0.04 + Math.random() * 0.12, s: 0.008 + Math.random() * 0.016, r: Math.random() * 6 });
    parts.setColorAt(i, palette[i % palette.length]);
  }
  parts.frustumCulled = false; world.add(parts);
  const dummy = new THREE.Object3D();

  // Eilanden
  const islands = (cfg.islands || []).map((s, i) => { const g = island(C, s, i); world.add(g); return g; });
  const hits = islands.map((g) => g.userData.hit);

  // Paneel onder het Howest-logo: het cijfer van deze banner + (na 5 scans) de volgorde-hint
  const codeCanvas = document.createElement('canvas'); codeCanvas.width = 1024; codeCanvas.height = 560;
  const codeTex = new THREE.CanvasTexture(codeCanvas); codeTex.colorSpace = THREE.SRGBColorSpace; codeTex.anisotropy = 4;
  const codePanel = new THREE.Group(); codePanel.position.set(L.logo.x, codeY, 0.03); world.add(codePanel);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.62), new THREE.MeshBasicMaterial({ map: glowTexture(state.complete ? C.a : C.c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.position.z = -0.005; codePanel.add(halo);
  const codeMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7 * 560 / 1024), new THREE.MeshBasicMaterial({ map: codeTex, transparent: true }));
  codeMesh.renderOrder = 4; codePanel.add(codeMesh);
  const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#@%&';
  const myDigit = String(cfg.digit ?? cfg.fragment ?? '?');
  const order = state.complete ? codeOrder().map((id) => LABEL[id] || id.toUpperCase()) : ORDER.map(() => '?');
  function drawCode(digit, labels, settled) {
    const g = codeCanvas.getContext('2d');
    g.clearRect(0, 0, 1024, 560);
    const grd = g.createLinearGradient(0, 0, 1024, 0); grd.addColorStop(0, C.a); grd.addColorStop(1, C.b);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    // bovenaan: het cijfer van deze banner
    rr(g, 312, 6, 400, 250, 40); g.fillStyle = 'rgba(12,8,28,.92)'; g.fill(); g.lineWidth = 6; g.strokeStyle = grd; g.stroke();
    g.font = '500 28px "JetBrains Mono", monospace'; g.fillStyle = C.b; g.fillText(`CIJFER · ${cfg.short}`, 512, 48);
    g.font = '700 170px "JetBrains Mono", monospace'; g.fillStyle = '#ffffff'; g.fillText(digit, 512, 158);
    // daaronder: de volgorde
    rr(g, 6, 280, 1012, 274, 40); g.fillStyle = state.complete ? 'rgba(12,8,28,.92)' : 'rgba(12,8,28,.72)'; g.fill();
    g.lineWidth = 5; g.strokeStyle = state.complete ? grd : 'rgba(255,255,255,.25)'; g.setLineDash(state.complete ? [] : [16, 12]); g.stroke(); g.setLineDash([]);
    g.font = '500 28px "JetBrains Mono", monospace'; g.fillStyle = state.complete ? C.b : '#bdb6d9';
    g.fillText(state.complete ? 'VOLGORDE VAN DE CIJFERS' : `VOLGORDE · ${state.done.length}/${ORDER.length} opleidingen gescand`, 512, 322);
    const n = labels.length, cw = 188;
    labels.forEach((lab, i) => {
      const x = 512 + (i - (n - 1) / 2) * cw;
      rr(g, x - 82, 362, 164, 120, 18); g.fillStyle = 'rgba(255,255,255,.07)'; g.fill();
      g.font = '500 22px "JetBrains Mono", monospace'; g.fillStyle = 'rgba(255,255,255,.45)'; g.fillText(String(i + 1), x, 384);
      g.font = `700 ${lab.length > 3 ? 46 : 54}px "JetBrains Mono", monospace`;
      g.fillStyle = settled[i] ? '#ffffff' : (state.complete ? C.a : 'rgba(255,255,255,.3)');
      g.fillText(lab, x, 436);
      if (i < n - 1) { g.font = '700 34px "JetBrains Mono", monospace'; g.fillStyle = 'rgba(255,255,255,.35)'; g.fillText('›', x + cw / 2, 422); }
    });
    if (!state.complete) { g.font = '500 22px "JetBrains Mono", monospace'; g.fillStyle = 'rgba(255,255,255,.5)'; g.fillText('scan alle 5 banners om de volgorde te zien', 512, 518); }
    codeTex.needsUpdate = true;
  }
  const reveal = { start: -1, settled: order.map(() => !state.complete), last: 0, digit: false };
  drawCode(myDigit, order, reveal.settled);

  // Kalibratieraster (?calib)
  if (params.has('calib')) {
    const pts = [];
    for (let x = 0; x <= L.w + 1e-6; x += 0.1) pts.push(new THREE.Vector3(x, 0, 0.005), new THREE.Vector3(x, L.h, 0.005));
    for (let y = 0; y <= L.h + 1e-6; y += 0.1) pts.push(new THREE.Vector3(0, y, 0.005), new THREE.Vector3(L.w, y, 0.005));
    const grid = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35 }));
    world.add(grid);
    const s = qrHere / 2, q = [[-s, -s], [s, -s], [s, s], [-s, s], [-s, -s]].map(([a, b]) => new THREE.Vector3(L.qr.x + a, L.qr.y + b, 0.006));
    world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(q), new THREE.LineBasicMaterial({ color: '#5dff9b' })));
    const lg = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.04, 32), new THREE.MeshBasicMaterial({ color: '#ffc45d' }));
    lg.position.set(L.logo.x, L.logo.y, 0.006); world.add(lg);
  }

  // ── modi ──
  let mode = 'intro';          // intro | preview | ar
  let introT = -1;             // seconden sinds "tot leven"
  const startIntro = () => { if (introT < 0) introT = 0; };

  // previewcamera (slepen om te draaien)
  const orbit = { yaw: -0.35, pitch: 0.12, dist: 3.9, target: new THREE.Vector3(L.w / 2, 1.0, 0.1) };
  const placePv = () => {
    const { yaw, pitch, dist, target } = orbit;
    pvCam.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    pvCam.lookAt(target);
  };

  // AR-projectie: intrinsieken + object-fit:cover van de video
  const video = $('cam');
  const K = { f: 1, cx: 0, cy: 0 };
  let projKey = '';
  function updateArProjection() {
    const W = innerWidth, H = innerHeight, vw = video.videoWidth, vh = video.videoHeight;
    if (!vw) return;
    const key = `${W}x${H}:${vw}x${vh}:${FOV}`; if (key === projKey) return; projKey = key;
    K.f = (Math.max(vw, vh) / 2) / Math.tan(THREE.MathUtils.degToRad(FOV) / 2); K.cx = vw / 2; K.cy = vh / 2;
    const s = Math.max(W / vw, H / vh), ox = (W - vw * s) / 2, oy = (H - vh * s) / 2;
    const a = 2 * s * K.f / W, b = 2 * ox / W - 1 + 2 * s * K.cx / W;
    const d = 2 * s * K.f / H, c = 1 - 2 * oy / H - 2 * s * K.cy / H;
    const n = 0.02, fa = 60;
    arCam.projectionMatrix.set(a, 0, -b, 0, 0, d, -c, 0, 0, 0, -(fa + n) / (fa - n), -2 * fa * n / (fa - n), 0, 0, -1, 0);
    arCam.projectionMatrixInverse.copy(arCam.projectionMatrix).invert();
  }

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    pvCam.aspect = innerWidth / innerHeight;
    pvCam.fov = pvCam.aspect < 0.8 ? 52 : 38;
    pvCam.updateProjectionMatrix();
    projKey = ''; updateArProjection();
  }
  addEventListener('resize', resize); resize();

  // ── tracking-toestand ──
  const objPts = (size) => { const s = size / 2, { x, y } = L.qr; return [[x - s, y + s], [x + s, y + s], [x + s, y - s], [x - s, y - s]]; };
  const tgt = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), ok: false };
  const cur = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), ok: false };
  const lock = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), seen: -1e9, manual: false };
  const qNow = new THREE.Quaternion(); let gyro = false;
  const _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1), _qi = new THREE.Quaternion();
  addEventListener('deviceorientation', (e) => { if (e.alpha == null && e.beta == null) return; gyro = true; deviceQuat(e, qNow); });

  function heldMatrix(out) {     // laatste QR-pose, gecorrigeerd voor hoe het toestel sindsdien draaide
    out.copy(lock.m);
    if (gyro) { _qi.copy(qNow).invert().multiply(lock.q); out.premultiply(_m.makeRotationFromQuaternion(_qi)); }
    return out;
  }

  let tracker = null, lastOther = null, scanning = true, locks = 0;
  async function trackLoop() {
    while (mode === 'ar') {
      if (!scanning) { await new Promise((ok) => requestAnimationFrame(ok)); continue; }
      let r = null;
      try { r = await tracker.detect(); } catch { /* frame overslaan */ }
      if (r && r.corners) {
        updateArProjection();
        const H = homography(objPts(qrSizeFor(r.text)), r.corners);
        if (H) {
          poseFromH(H, K, _m);
          if (_m.elements[14] < -0.15 && _m.elements[14] > -12) {
            lock.m.copy(_m); lock.q.copy(qNow); lock.seen = performance.now(); lock.manual = false;
            if (!cur.ok) startIntro();
            if (++locks >= 5) { scanning = false; $('rescan').hidden = false; }   // QR is maar één keer nodig
          }
        }
      } else if (r && r.other && r.other !== lastOther) {
        lastOther = r.other; setStatus('search', `Dat is de QR van ${LABEL[r.other]} — zoek die van ${cfg.short}`);
      }
      await new Promise((ok) => requestAnimationFrame(ok));
    }
  }

  async function startAr() {
    const note = $('note'); note.classList.remove('err');
    note.textContent = 'Camera starten…';
    const perm = window.DeviceOrientationEvent?.requestPermission?.().catch(() => 'denied');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      video.srcObject = stream; await video.play();
      await new Promise((ok) => (video.videoWidth ? ok() : video.addEventListener('loadedmetadata', ok, { once: true })));
    } catch (e) {
      note.classList.add('err');
      note.textContent = 'Geen camera beschikbaar (' + (e.name || e) + '). Je kunt de banner wel zonder camera bekijken.';
      return;
    }
    await perm;
    tracker = new QrTracker(video, cfg.id); await tracker.init();
    mode = 'ar'; document.body.classList.add('ar', 'searching');
    pv.visible = false; anchor.visible = false; $('intro').hidden = true; $('tools').hidden = false;
    setStatus('search', 'Zoek de QR-code op de voet…');
    resize(); trackLoop();
  }
  function startPreview() {
    mode = 'preview'; $('intro').hidden = true; pv.visible = true; anchor.visible = true;
    anchor.matrix.identity(); setStatus('idle', 'Voorbeeldweergave · sleep om te draaien');
    startIntro();
  }
  let xrOK = false;
  if (!params.has('noxr') && navigator.xr?.isSessionSupported) {
    navigator.xr.isSessionSupported('immersive-ar').then((ok) => { xrOK = ok; }).catch(() => {});
  }
  $('go').onclick = async () => { await (xrOK ? startXr() : startAr()); syncClear(); };
  $('rescan').onclick = () => {
    if (mode === 'xr') { xr.samples = []; xr.scanning = true; xr.placing = false; reticle.visible = false; setStatus('search', 'Zoek de QR-code op de voet…'); }
    else { scanning = true; locks = 0; setStatus('search', 'Zoek de QR-code op de voet…'); }
    $('rescan').hidden = true;
  };
  $('stopxr').onclick = () => xr.session?.end();
  $('preview').onclick = startPreview;
  $('place').onclick = () => {
    if (mode === 'xr') { xr.placing = true; xr.scanning = false; setStatus('search', 'Richt de ring op de voet van de banner en tik'); return; }
    // noodoplossing zonder XR: banner 2 m voor je, rechtop
    lock.m.makeTranslation(-L.w / 2, -L.h * 0.45, -2.2); lock.q.copy(qNow); lock.manual = true; lock.seen = -1e9;
    cur.ok = false; startIntro();
  };
  $('cardX').onclick = () => { $('card').hidden = true; };
  if (params.has('preview')) startPreview();

  // ── WebXR (Android/Chrome): QR één keer scannen, daarna vast in de wereld ──
  const xr = { session: null, ref: null, scanning: false, placing: false, busy: false, n: 0, samples: [],
    world: new THREE.Matrix4(), placed: false, anchor: null, wantAnchor: false, hitSource: null, lastHit: null,
    viewPos: new THREE.Vector3(), binding: null, fb: null, px: null, fails: 0 };
  const reticle = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.065, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: C.b }));
  reticle.matrixAutoUpdate = false; reticle.visible = false; scene.add(reticle);
  const _mx = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);

  for (const el of [$('tools'), $('card'), $('progress')]) el.addEventListener('beforexrselect', (e) => e.preventDefault());

  async function startXr() {
    const note = $('note'); note.classList.remove('err');
    let session;
    try {
      session = await navigator.xr.requestSession('immersive-ar', {
        optionalFeatures: ['camera-access', 'hit-test', 'anchors', 'dom-overlay'],
        domOverlay: { root: document.querySelector('.hud') } });
    } catch (e) {
      console.warn('WebXR niet gestart, terug naar camera-modus', e);
      return startAr();
    }
    tracker = new QrTracker(null, cfg.id);
    await tracker.init();
    await renderer.xr.setSession(session);
    Object.assign(xr, { session, ref: renderer.xr.getReferenceSpace(), samples: [], placed: false, anchor: null, binding: null });
    mode = 'xr'; document.body.classList.add('ar', 'searching');
    pv.visible = false; anchor.visible = false; $('intro').hidden = true;
    $('tools').hidden = false; $('stopxr').hidden = false; $('rescan').hidden = true;
    session.requestReferenceSpace('viewer')
      .then((v) => session.requestHitTestSource?.({ space: v })).then((h) => { xr.hitSource = h || null; }).catch(() => {});
    const feats = session.enabledFeatures;
    const camOk = !feats || feats.includes('camera-access');
    xr.scanning = camOk; xr.placing = !camOk;
    setStatus('search', camOk ? 'Houd de QR-code op de voet in beeld…' : 'Geen QR-scan in deze browser · richt de ring op de voet en tik');
    session.addEventListener('select', onXrSelect);
    session.addEventListener('end', () => {
      mode = 'intro'; xr.session = null; xr.hitSource = null; xr.anchor = null;
      anchor.visible = false; reticle.visible = false; document.body.classList.remove('ar', 'searching');
      $('intro').hidden = false; $('tools').hidden = true; introT = -1; syncClear();
    });
  }

  // Camerabeeld van dit XR-frame als ImageData (bovenste rij eerst).
  function grabCamera(view) {
    const gl = renderer.getContext();
    xr.binding ??= new XRWebGLBinding(xr.session, gl);
    const tex = xr.binding.getCameraImage(view.camera);
    if (!tex) return null;
    const w = view.camera.width, h = view.camera.height, row = w * 4;
    const prev = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    xr.fb ??= gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, xr.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (xr.px?.length !== w * h * 4) xr.px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, xr.px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, prev);
    const img = new ImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(xr.px.subarray((h - 1 - y) * row, (h - y) * row), y * row);
    return img;
  }

  function xrFrame(frame) {
    const pose = frame.getViewerPose(xr.ref);
    if (!pose) return;
    const view = pose.views[0];
    xr.viewPos.set(view.transform.position.x, view.transform.position.y, view.transform.position.z);

    if (xr.placed) {                       // anker volgen (ARCore corrigeert drift)
      if (xr.wantAnchor && frame.createAnchor) {
        xr.wantAnchor = false;
        const p = new THREE.Vector3(), q = new THREE.Quaternion(); xr.world.decompose(p, q, _s);
        frame.createAnchor(new XRRigidTransform({ x: p.x, y: p.y, z: p.z }, { x: q.x, y: q.y, z: q.z, w: q.w }), xr.ref)
          .then((a) => { xr.anchor?.delete?.(); xr.anchor = a; }).catch(() => {});
      }
      const ap = xr.anchor && frame.trackedAnchors?.has(xr.anchor) ? frame.getPose(xr.anchor.anchorSpace, xr.ref) : null;
      if (ap) anchor.matrix.fromArray(ap.transform.matrix); else anchor.matrix.copy(xr.world);
      anchor.visible = true;
    }

    if (xr.placing && xr.hitSource) {
      const h = frame.getHitTestResults(xr.hitSource)[0];
      xr.lastHit = h ? h.getPose(xr.ref) : null;
      reticle.visible = !!xr.lastHit;
      if (xr.lastHit) reticle.matrix.fromArray(xr.lastHit.transform.matrix);
    } else reticle.visible = false;

    if (xr.scanning && !xr.busy && view.camera && (xr.n++ % 3 === 0)) {
      let img = null;
      try { img = grabCamera(view); } catch (e) { console.warn(e); }
      if (img) {
        xr.busy = true;
        const vm = Float32Array.from(view.transform.matrix), pm = Float32Array.from(view.projectionMatrix);
        tracker.detectImage(img).then((r) => onXrDetect(r, img.width, img.height, vm, pm))
          .catch(() => {}).finally(() => { xr.busy = false; });
      }
    }
  }

  function onXrDetect(r, w, h, vm, pm) {
    if (!xr.scanning || !r) return;
    if (r.other) { setStatus('search', `Dat is de QR van ${LABEL[r.other]} — zoek die van ${cfg.short}`); return; }
    if (!poseFromXrView(r.corners, w, h, vm, pm, objPts(qrSizeFor(r.text)), _mx)) return;   // banner → wereld
    const c = new THREE.Vector3(L.qr.x, L.qr.y, 0).applyMatrix4(_mx);
    const n = new THREE.Vector3().setFromMatrixColumn(_mx, 2); n.y = 0;
    if (n.lengthSq() < 0.25) return;       // QR te schuin bekeken (bijna plat)
    n.normalize();
    if (xr.samples.length && xr.samples[0].c.distanceTo(c) > 0.08) xr.samples = [];
    xr.samples.push({ c, n, corners: r.corners, w, h, vm, pm, half: qrSizeFor(r.text) / 2 });
    const need = 10;
    setStatus('search', `QR gevonden · beweeg je telefoon heel licht (${Math.min(xr.samples.length, need)}/${need})`);
    if (xr.samples.length >= need) {
      // startwaarde: gemiddelde van de losse scans; daarna samen fitten (positie + draaiing rond y)
      const cm = new THREE.Vector3(), nm = new THREE.Vector3();
      for (const s of xr.samples) { cm.add(s.c); nm.add(s.n); }
      cm.divideScalar(xr.samples.length); nm.normalize();
      const fit = fitUprightQr(xr.samples, xr.samples[0].half, [cm.x, cm.y, cm.z, Math.atan2(nm.x, nm.z)]);
      const ok = fit.rms < 3;
      if (!ok && ++xr.fails < 3) { xr.samples = xr.samples.slice(5); return; }   // opnieuw proberen met verse scans
      xr.fails = 0;
      const c2 = ok ? new THREE.Vector3(fit.q[0], fit.q[1], fit.q[2]) : cm;
      const n2 = ok ? new THREE.Vector3(Math.sin(fit.q[3]), 0, Math.cos(fit.q[3])) : nm;
      placeBanner(c2, n2, true);
    }
  }

  // Banner rechtop zetten (zwaartekracht = y) met de QR op punt c en voorkant n.
  function placeBanner(c, n, fromQr) {
    const z = n.clone(), x = new THREE.Vector3().crossVectors(UP, z).normalize();
    const origin = c.clone().addScaledVector(x, -L.qr.x).addScaledVector(UP, fromQr ? -L.qr.y : 0);
    xr.world.makeBasis(x, UP, z).setPosition(origin);
    xr.anchor?.delete?.(); xr.anchor = null; xr.wantAnchor = true;
    xr.placed = true; xr.scanning = false; xr.placing = false; xr.samples = [];
    document.body.classList.remove('searching');
    $('rescan').hidden = false;
    setStatus('lock', fromQr ? 'Vastgezet in de ruimte · loop gerust rond' : 'Geplaatst · scan de QR voor meer precisie');
    if (introT < 0) startIntro();
  }

  const _rm = new THREE.Matrix4();
  function onXrSelect(e) {
    if (xr.placing && xr.lastHit) {           // tik op de vloer bij de QR-sticker
      const p = new THREE.Vector3(xr.lastHit.transform.position.x, xr.lastHit.transform.position.y, xr.lastHit.transform.position.z);
      const n = xr.viewPos.clone().sub(p); n.y = 0;
      if (n.lengthSq() < 1e-4) return;
      placeBanner(p, n.normalize(), false);
      return;
    }
    if (!anchor.visible) return;
    const rp = e.frame.getPose(e.inputSource.targetRaySpace, xr.ref);
    if (!rp) return;
    _rm.fromArray(rp.transform.matrix);
    ray.ray.origin.setFromMatrixPosition(_rm);
    ray.ray.direction.set(0, 0, -1).transformDirection(_rm);
    const hit = ray.intersectObjects(hits, false)[0];
    if (hit) showCard(hit.object);
  }

  // ── aanraken ──
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, yaw: orbit.yaw, pitch: orbit.pitch }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!down || mode !== 'preview') return;
    orbit.yaw = down.yaw - (e.clientX - down.x) * 0.006;
    orbit.pitch = THREE.MathUtils.clamp(down.pitch + (e.clientY - down.y) * 0.004, -0.2, 0.8);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8; down = null;
    if (moved || !anchor.visible) return;
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, mode === 'ar' ? arCam : pvCam);
    const hit = ray.intersectObjects(hits, false)[0];
    if (hit) showCard(hit.object);
  });
  function showCard(obj) {
    const s = obj.userData.spec;
    $('cardK').textContent = s.sub || cfg.short; $('cardT').textContent = s.title; $('cardP').textContent = s.text || '';
    $('card').hidden = false;
    obj.parent.userData.pop = 1;
  }
  canvas.addEventListener('wheel', (e) => { if (mode === 'preview') orbit.dist = THREE.MathUtils.clamp(orbit.dist + e.deltaY * 0.003, 1.6, 7); }, { passive: true });

  // ── animatie ──
  const ease = (x) => 1 - Math.pow(1 - THREE.MathUtils.clamp(x, 0, 1), 3);
  const clock = new THREE.Clock();
  renderer.setAnimationLoop((time, xrFrameObj) => {
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    if (mode === 'xr' && xrFrameObj) xrFrame(xrFrameObj);

    if (mode === 'ar') {
      updateArProjection();
      const now = performance.now(), fresh = now - lock.seen < 160;
      const have = fresh || lock.manual || lock.seen > 0;
      if (have) {
        heldMatrix(_m); _m.decompose(tgt.pos, tgt.quat, _s);
        if (!cur.ok || cur.pos.distanceTo(tgt.pos) > 0.6) { cur.pos.copy(tgt.pos); cur.quat.copy(tgt.quat); cur.ok = true; }
        else { const k = 1 - Math.exp(-dt * (fresh ? 14 : 30)); cur.pos.lerp(tgt.pos, k); cur.quat.slerp(tgt.quat, k); }
        anchor.matrix.compose(cur.pos, cur.quat, _s);
        anchor.visible = true; document.body.classList.remove('searching');
        if (fresh && scanning) { lastOther = null; setStatus('lock', `${cfg.short}-banner gevonden · even stilhouden`); }
        else if (lock.manual) setStatus('hold', 'Handmatig geplaatst · scan de QR om vast te zetten');
        else if (!scanning) setStatus('lock', gyro ? 'Vastgezet · draai rond, maar blijf staan' : 'Vastgezet');
      }
    } else if (mode === 'preview') {
      placePv();
    }

    // "tot leven komen"
    if (introT >= 0) introT += dt;
    const T = introT < 0 ? 0 : introT;
    frame.scale.setScalar(1); lineMat.opacity = 0.35 + 0.6 * ease(T / 0.5) * (0.75 + 0.25 * Math.sin(t * 3));
    scan.visible = T > 0 && T < 1.6; scan.position.y = ease(T / 1.4) * L.h;
    scan.material.opacity = 1 - Math.max(0, (T - 1.2) / 0.4);

    const pOn = ease((T - 0.4) / 1.2);
    for (let i = 0; i < N; i++) {
      const p = pd[i]; p.y += p.v * dt; if (p.y > L.h + 0.3) p.y = -0.05;
      const fade = Math.min(1, p.y / 0.15, (L.h + 0.3 - p.y) / 0.3);
      dummy.position.set(p.x, p.y, p.z + Math.sin(t + p.r) * 0.01);
      dummy.rotation.set(t * 0.7 + p.r, t * 0.5 + p.r, 0);
      dummy.scale.setScalar(p.s * Math.max(0, fade) * pOn + 1e-5);
      dummy.updateMatrix(); parts.setMatrixAt(i, dummy.matrix);
    }
    parts.instanceMatrix.needsUpdate = true;

    islands.forEach((g, i) => {
      const u = g.userData, k = ease((T - 0.9 - i * 0.18) / 0.9);
      g.position.set(u.base.x, u.base.y + Math.sin(t * 1.1 + u.phase) * 0.018, u.base.z * k);
      u.pop = Math.max(0, (u.pop || 0) - dt * 2.5);
      g.scale.setScalar(Math.max(1e-4, k * (1 + Math.sin(u.pop * Math.PI) * 0.18)));
      g.rotation.y = Math.sin(t * 0.4 + u.phase) * 0.25;
      u.icon.rotation.y += dt * (u.icon.userData.spin || 0.5);
      if (u.icon.userData.ring) { const r = (t * 0.7) % 1; u.icon.userData.ring.scale.setScalar(1 + r * 1.2); u.icon.userData.ring.material.opacity = 1 - r; }
      if (u.icon.userData.nodes) u.icon.userData.nodes.forEach((n, j) => n.scale.setScalar(1 + 0.35 * Math.max(0, Math.sin(t * 4 - j * 0.7))));
    });

    // codepaneel
    const cOn = ease((T - 1.4) / 0.6);
    codePanel.visible = cOn > 0.001;
    codePanel.scale.set(cOn, cOn, 1);
    halo.material.opacity = (state.complete ? 0.85 : 0.35) * (0.8 + 0.2 * Math.sin(t * 2.4));
    if (T > 1.6 && (state.complete ? reveal.settled.some((s) => !s) : false)) {
      if (reveal.start < 0) reveal.start = t;
      if (t - reveal.last > 0.05) {
        reveal.last = t;
        const shown = order.map((lab, i) => {
          if (t - reveal.start > 0.8 + i * 0.4) reveal.settled[i] = true;
          return reveal.settled[i] ? lab : [...lab].map(() => GLYPHS[(Math.random() * GLYPHS.length) | 0]).join('');
        });
        drawCode(myDigit, shown, reveal.settled);
      }
    }

    renderer.render(scene, mode === 'xr' ? xrCam : mode === 'ar' ? arCam : pvCam);
  });

  // achtergrond van de voorbeeldweergave
  scene.background = null;
  renderer.setClearColor('#0b0718', 1);
  const syncClear = () => renderer.setClearAlpha(mode === 'ar' || mode === 'xr' ? 0 : 1);
  syncClear();
  return { state };
}
