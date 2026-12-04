// ctrl-alt-find · interactieve elementen rond de banners
// Elk icoon is een THREE.Group met userData.update(dt, t, s): t = klok, s = seconden sinds
// de laatste tik (Infinity = nog nooit). Idle-animatie + eigen tikactie per icoon.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const M = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.1, ...extra });
const B = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const bump = (s, dur = 0.8) => (s < dur ? Math.sin(Math.PI * s / dur) : 0);   // 0 → 1 → 0
const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
const rbox = (w, h, d, r, mat) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat);

export const ICONS = {
  // ── scherm met UI-balkjes: tik = nieuwe app schuift in
  phone(C) {
    const g = new THREE.Group();
    g.add(rbox(0.075, 0.14, 0.012, 0.01, M('#16102a')));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.064, 0.122), B(C.b)); scr.position.z = 0.0065; g.add(scr);
    const bars = [];
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.046, 0.012), B(i ? '#ffffff' : C.a));
      bar.position.set(0, 0.04 - i * 0.024, 0.007); g.add(bar); bars.push(bar);
    }
    const cA = new THREE.Color(C.b), cB = new THREE.Color(C.c);
    g.userData.update = (dt, t, s) => {
      g.rotation.y = Math.sin(t * 0.6) * 0.5;
      bars.forEach((b, i) => { const k = ease((s - i * 0.08) / 0.35); b.scale.x = s < 2 ? 0.2 + 0.8 * k : 1 - (i % 2) * 0.3; });
      scr.material.color.copy(cA).lerp(cB, bump(s, 1.6));
    };
    return g;
  },
  // ── VR-bril: tik = portaal opent zich voor de bril
  headset(C) {
    const g = new THREE.Group();
    g.add(rbox(0.15, 0.075, 0.07, 0.025, M('#efeaff')));
    const visor = rbox(0.14, 0.06, 0.01, 0.02, M('#140d28', { metalness: 0.6, roughness: 0.15 })); visor.position.z = 0.036; g.add(visor);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.009, 8, 32, Math.PI), M(C.c));
    strap.rotation.set(Math.PI / 2, 0, Math.PI); strap.position.z = -0.03; g.add(strap);
    for (const x of [-1, 1]) { const e = new THREE.Mesh(new THREE.CircleGeometry(0.014, 20), B(C.b)); e.position.set(x * 0.032, 0, 0.0425); g.add(e); }
    const portal = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.006, 8, 48), B(C.a, { transparent: true }));
    portal.position.z = 0.09; g.add(portal);
    g.userData.update = (dt, t, s) => {
      g.rotation.y = Math.sin(t * 0.5) * 0.6;
      const k = clamp01(s / 1.4); portal.visible = s < 1.4;
      portal.scale.setScalar(0.3 + k * 2.2); portal.position.z = 0.06 + k * 0.12; portal.material.opacity = 1 - k;
    };
    return g;
  },
  // ── neuraal netwerk: tik = signaal loopt van links naar rechts
  brain(C) {
    const g = new THREE.Group(), layers = [3, 4, 3], nodes = [];
    layers.forEach((n, l) => {
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.011, 16, 12), B(l === 1 ? C.a : C.b));
        m.position.set((l - 1) * 0.06, (i - (n - 1) / 2) * 0.04, 0); g.add(m); nodes.push({ m, l });
      }
    });
    const seg = [];
    for (const a of nodes) for (const b of nodes) if (b.l === a.l + 1) seg.push(a.m.position, b.m.position);
    const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(seg), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4 }));
    g.add(lines);
    g.userData.update = (dt, t, s) => {
      g.rotation.y = Math.sin(t * 0.4) * 0.5;
      nodes.forEach(({ m, l }, j) => {
        const fire = s < 1.5 ? bump(s - l * 0.25, 0.4) : 0;
        m.scale.setScalar(1 + 0.3 * Math.max(0, Math.sin(t * 4 - j * 0.7)) + fire * 1.2);
      });
      lines.material.opacity = 0.35 + 0.6 * bump(s, 1.2);
    };
    return g;
  },
  // ── microcontroller: tik = drie signaalringen + oplichtende kern
  chip(C) {
    const g = new THREE.Group();
    g.add(rbox(0.08, 0.08, 0.014, 0.006, M('#1b1433')));
    const core = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.036), B(C.b)); core.position.z = 0.0075; g.add(core);
    const pin = new THREE.BoxGeometry(0.008, 0.02, 0.004), pm = M('#d9d4ea', { metalness: 0.8, roughness: 0.3 });
    for (let i = 0; i < 4; i++) for (let side = 0; side < 4; side++) {
      const m = new THREE.Mesh(pin, pm), o = (i - 1.5) * 0.018;
      if (side < 2) m.position.set(o, (side ? 1 : -1) * 0.048, 0); else { m.rotation.z = Math.PI / 2; m.position.set((side === 3 ? 1 : -1) * 0.048, o, 0); }
      g.add(m);
    }
    const rings = [0, 1, 2].map(() => { const r = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.064, 48), B(C.b, { transparent: true, side: THREE.DoubleSide })); g.add(r); return r; });
    const cA = new THREE.Color(C.b), cW = new THREE.Color('#ffffff');
    g.userData.update = (dt, t, s) => {
      g.rotation.y = Math.sin(t * 0.3) * 0.4;
      rings.forEach((r, i) => {
        const p = s < 1.6 ? clamp01((s - i * 0.2) / 0.9) : ((t * 0.7 + i / 3) % 1) * (i === 0 ? 1 : 0);
        r.visible = p > 0 && p < 1; r.scale.setScalar(1 + p * 1.6); r.material.opacity = 1 - p;
      });
      core.material.color.copy(cA).lerp(cW, bump(s, 0.5));
    };
    return g;
  },
  // ── generatieve knoop: tik = snelle draai + stuiter
  knot(C) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.TorusKnotGeometry(0.032, 0.011, 120, 12, 2, 3), new THREE.MeshNormalMaterial()); g.add(m);
    let spin = 0;
    g.userData.update = (dt, t, s) => { spin += dt * (1 + 9 * Math.max(0, 1 - s / 1.5)); m.rotation.set(spin * 0.7, spin, 0); m.scale.setScalar(1 + 0.35 * bump(s, 0.6)); };
    return g;
  },
  // ── play-knop: tik = driehoek tolt, ring springt open
  play(C) {
    const g = new THREE.Group();
    const sh = new THREE.Shape(); sh.moveTo(-0.022, -0.03); sh.lineTo(0.032, 0); sh.lineTo(-0.022, 0.03); sh.closePath();
    const tri = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }), M(C.a));
    tri.geometry.translate(0, 0, -0.007); g.add(tri);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.006, 10, 48), M('#efeaff')); g.add(ring);
    g.userData.update = (dt, t, s) => { g.rotation.y = Math.sin(t * 0.5) * 0.5; tri.rotation.z = -ease(s / 0.7) * Math.PI * 2; ring.scale.setScalar(1 + 0.3 * bump(s, 0.6)); };
    return g;
  },
  // ── staafgrafiek: tik = nieuwe data, staven groeien
  bars(C) {
    const g = new THREE.Group(), cols = [C.b, C.a, C.c, C.b, C.a], bars = [];
    const base = box(0.13, 0.006, 0.03, M('#d9d4ea')); base.position.y = -0.045; g.add(base);
    for (let i = 0; i < 5; i++) {
      const b = box(0.018, 1, 0.018, M(cols[i])); b.position.x = (i - 2) * 0.025; g.add(b);
      bars.push({ b, h: 0.03 + 0.06 * Math.random(), to: 0 });
    }
    let last = -1;
    g.userData.update = (dt, t, s) => {
      g.rotation.y = Math.sin(t * 0.4) * 0.5;
      if (s < last) bars.forEach((x) => { x.to = 0.02 + 0.08 * Math.random(); });
      last = s;
      bars.forEach((x, i) => {
        if (!x.to) x.to = x.h;
        x.h += (x.to - x.h) * Math.min(1, dt * 6);
        const h = x.h * (1 + 0.06 * Math.sin(t * 2 + i));
        x.b.scale.y = h; x.b.position.y = -0.042 + h / 2;
      });
    };
    return g;
  },
  // ── windturbine: tik = rotor draait op volle kracht
  turbine(C) {
    const g = new THREE.Group();
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.008, 0.13, 10), M('#efeaff')); tower.position.y = -0.005; g.add(tower);
    const nac = rbox(0.016, 0.014, 0.03, 0.005, M('#efeaff')); nac.position.set(0, 0.06, -0.004); g.add(nac);
    const rotor = new THREE.Group(); rotor.position.set(0, 0.06, 0.013); g.add(rotor);
    for (let i = 0; i < 3; i++) {
      const bl = box(0.008, 0.065, 0.003, M('#ffffff')); bl.geometry.translate(0, 0.034, 0); bl.rotation.z = i * Math.PI * 2 / 3; rotor.add(bl);
    }
    rotor.add(new THREE.Mesh(new THREE.SphereGeometry(0.007, 12, 8), M(C.a)));
    let a = 0;
    g.userData.update = (dt, t, s) => { g.rotation.y = Math.sin(t * 0.3) * 0.5; a += dt * (1.2 + 14 * Math.max(0, 1 - s / 2.5)); rotor.rotation.z = -a; };
    return g;
  },
  // ── zonnepaneel: tik = zon licht op, cellen vullen zich
  solar(C) {
    const g = new THREE.Group();
    const panel = new THREE.Group(); panel.rotation.x = -0.6; panel.position.y = -0.01; g.add(panel);
    const cells = [];
    panel.add(box(0.13, 0.085, 0.005, M('#d9d4ea', { metalness: 0.7 })));
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      const cell = new THREE.Mesh(new THREE.PlaneGeometry(0.028, 0.024), B('#1d2a6b'));
      cell.position.set((c - 1.5) * 0.031, (r - 1) * 0.027, 0.0031); panel.add(cell); cells.push(cell);
    }
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 8), M('#d9d4ea')); leg.position.y = -0.045; g.add(leg);
    const sun = new THREE.Mesh(new THREE.SphereGeometry(0.016, 20, 14), B('#ffd34d')); sun.position.set(0.06, 0.07, 0.02); g.add(sun);
    const dark = new THREE.Color('#1d2a6b'), lit = new THREE.Color(C.b);
    g.userData.update = (dt, t, s) => {
      g.rotation.y = Math.sin(t * 0.35) * 0.5;
      sun.scale.setScalar(1 + 0.15 * Math.sin(t * 2) + 0.9 * bump(s, 1.2));
      cells.forEach((cell, i) => cell.material.color.copy(dark).lerp(lit, s < 3 ? clamp01((s - i * 0.06) / 0.3) * (1 - clamp01((s - 2.2) / 0.8)) : 0.15 + 0.15 * Math.sin(t * 2 + i)));
    };
    return g;
  },
  // ── batterij: tik = laadt van leeg naar vol
  battery(C) {
    const g = new THREE.Group();
    const shell = rbox(0.06, 0.11, 0.04, 0.008, M('#efeaff', { transparent: true, opacity: 0.35 })); g.add(shell);
    const cap = box(0.024, 0.01, 0.02, M('#efeaff')); cap.position.y = 0.06; g.add(cap);
    const segs = [0, 1, 2, 3].map((i) => { const m = box(0.044, 0.02, 0.026, B(i < 1 ? C.a : C.b)); m.position.y = -0.038 + i * 0.025; g.add(m); return m; });
    g.userData.update = (dt, t, s) => {
      g.rotation.y = Math.sin(t * 0.4) * 0.6;
      const level = s < 3 ? Math.floor(clamp01(s / 1.6) * 4.99) : 2 + Math.round(Math.sin(t * 0.5));
      segs.forEach((m, i) => { m.visible = i <= level; });
    };
    return g;
  },
  // ── huis: tik = lichten aan, energieverbruik zakt
  house(C) {
    const g = new THREE.Group();
    const body = box(0.09, 0.06, 0.07, M('#efeaff')); body.position.y = -0.02; g.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.05, 4), M(C.c, { flatShading: true })); roof.rotation.y = Math.PI / 4; roof.position.y = 0.035; g.add(roof);
    const wins = [-0.022, 0.022].map((x) => { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.018), B('#2a2248')); w.position.set(x, -0.012, 0.0351); g.add(w); return w; });
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.016, 0.03), B(C.a)); door.position.set(0, -0.035, 0.0352); g.add(door);
    const off = new THREE.Color('#2a2248'), on = new THREE.Color('#ffd34d');
    g.userData.update = (dt, t, s) => {
      g.rotation.y = Math.sin(t * 0.4) * 0.5;
      wins.forEach((w, i) => w.material.color.copy(off).lerp(on, s < 4 ? clamp01((s - i * 0.25) / 0.2) : 0.3 + 0.3 * Math.sin(t + i)));
    };
    return g;
  },
  // ── bliksem: tik = ontlading, flits en groei
  bolt(C) {
    const g = new THREE.Group();
    const sh = new THREE.Shape();
    [[0.008, 0.06], [-0.03, -0.005], [-0.002, -0.005], [-0.012, -0.06], [0.03, 0.01], [0.002, 0.01]].forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
    sh.closePath();
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1 }), M('#ffd34d', { emissive: '#ffb020', emissiveIntensity: 0.3 }));
    m.geometry.translate(0, 0, -0.006); g.add(m);
    g.userData.update = (dt, t, s) => {
      g.rotation.y = Math.sin(t * 0.7) * 0.5;
      const f = bump(s, 0.5); m.scale.setScalar(1 + 0.5 * f);
      m.material.emissiveIntensity = 0.3 + 2.5 * f + (s < 1.2 && Math.sin(s * 60) > 0.3 ? 1 : 0) * (1 - s / 1.2);
    };
    return g;
  },
  // ── antenne: tik = drie golven na elkaar
  antenna(C) {
    const g = new THREE.Group();
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.09, 8), M('#efeaff')); mast.position.y = -0.02; g.add(mast);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.009, 14, 10), B(C.a)); tip.position.y = 0.03; g.add(tip);
    const arcs = [1, 2, 3].map((i) => {
      const a = new THREE.Mesh(new THREE.TorusGeometry(0.018 * i, 0.003, 6, 24, Math.PI / 1.6), B(C.b, { transparent: true }));
      a.rotation.z = Math.PI / 2 - Math.PI / 3.2; a.position.y = 0.03; g.add(a); return a;
    });
    g.userData.update = (dt, t, s) => {
      g.rotation.y = Math.sin(t * 0.5) * 0.4;
      arcs.forEach((a, i) => { a.material.opacity = s < 2 ? bump(s - i * 0.18, 0.5) : 0.25 + 0.5 * Math.max(0, Math.sin(t * 3 - i * 0.9)); a.scale.setScalar(1 + 0.25 * bump(s - i * 0.18, 0.5)); });
    };
    return g;
  },
  // ── wolk: tik = datapakketjes stijgen op
  cloud(C) {
    const g = new THREE.Group(), mat = M('#efeaff');
    [[0, 0.02, 0.03], [-0.03, 0.005, 0.022], [0.03, 0.005, 0.024], [0.012, 0.03, 0.022]].forEach(([x, y, r]) => { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), mat); s.position.set(x, y, 0); g.add(s); });
    const packets = [0, 1, 2, 3, 4].map((i) => { const p = box(0.01, 0.01, 0.01, B(i % 2 ? C.a : C.b)); g.add(p); return p; });
    g.userData.update = (dt, t, s) => {
      g.rotation.y = Math.sin(t * 0.4) * 0.5;
      packets.forEach((p, i) => {
        const k = s < 2 ? clamp01((s - i * 0.12) / 0.9) : ((t * 0.5 + i / 5) % 1);
        p.visible = s < 2 ? k > 0 && k < 1 : i < 2;
        p.position.set((i - 2) * 0.016, -0.07 + k * 0.09, 0.03); p.rotation.y = t * 3;
      });
    };
    return g;
  },
  // ── thermometer/sensor: tik = meting stijgt en zakt
  thermo(C) {
    const g = new THREE.Group();
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.1, 16, 1, true), M('#efeaff', { transparent: true, opacity: 0.35, side: THREE.DoubleSide })); tube.position.y = 0.01; g.add(tube);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.018, 18, 12), B(C.a)); bulb.position.y = -0.045; g.add(bulb);
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 12), B(C.a)); g.add(fill);
    g.userData.update = (dt, t, s) => {
      g.rotation.y = Math.sin(t * 0.5) * 0.5;
      const h = 0.025 + (s < 3 ? 0.065 * bump(s, 3) : 0.01 * (1 + Math.sin(t)));
      fill.scale.y = h; fill.position.y = -0.04 + h / 2;
    };
    return g;
  },
  // ── browservenster: tik = blokken herschikken (nieuwe layout)
  browser(C) {
    const g = new THREE.Group();
    g.add(rbox(0.14, 0.1, 0.008, 0.008, M('#efeaff')));
    const top = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.016), B('#1b1433')); top.position.set(0, 0.042, 0.0045); g.add(top);
    [C.a, '#ffd34d', '#5dff9b'].forEach((c, i) => { const d = new THREE.Mesh(new THREE.CircleGeometry(0.003, 10), B(c)); d.position.set(-0.06 + i * 0.009, 0.042, 0.005); g.add(d); });
    const layouts = [
      [[-0.033, 0.012, 0.062, 0.034], [0.033, 0.012, 0.062, 0.034], [0, -0.028, 0.128, 0.026]],
      [[0, 0.016, 0.128, 0.026], [-0.044, -0.022, 0.04, 0.034], [0.022, -0.022, 0.084, 0.034]],
      [[-0.044, -0.004, 0.04, 0.074], [0.022, 0.016, 0.084, 0.034], [0.022, -0.026, 0.084, 0.03]],
    ];
    const cols = [C.b, C.c, C.a];
    const blocks = cols.map((c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), B(c)); m.position.z = 0.0046; g.add(m); return m; });
    let li = 0, last = Infinity;
    g.userData.update = (dt, t, s) => {
      g.rotation.y = Math.sin(t * 0.45) * 0.5;
      if (s < last) li = (li + 1) % layouts.length;
      last = s;
      const k = Math.min(1, dt * 8);
      blocks.forEach((b, i) => {
        const [x, y, w, h] = layouts[li][i];
        b.position.x += (x - b.position.x) * k; b.position.y += (y - b.position.y) * k;
        b.scale.x += (w - b.scale.x) * k; b.scale.y += (h - b.scale.y) * k;
      });
    };
    g.userData.update(1, 0, Infinity);
    return g;
  },
  // ── </> : tik = haakjes springen uit elkaar, schuine streep tolt
  brackets(C) {
    const g = new THREE.Group(), mat = M(C.b), mid = M(C.a);
    const lt = new THREE.Group(), gt = new THREE.Group();
    for (const [grp, dir] of [[lt, 1], [gt, -1]]) {
      const a = box(0.042, 0.011, 0.011, mat), b = box(0.042, 0.011, 0.011, mat);
      a.rotation.z = dir * 0.6; b.rotation.z = -dir * 0.6; a.position.y = 0.012; b.position.y = -0.012;
      grp.add(a, b); g.add(grp);
    }
    const slash = box(0.011, 0.075, 0.011, mid); slash.rotation.z = -0.35; g.add(slash);
    g.userData.update = (dt, t, s) => {
      g.rotation.y = Math.sin(t * 0.5) * 0.5;
      const o = 0.042 + 0.025 * bump(s, 0.9);
      lt.position.x = -o; gt.position.x = o;
      slash.rotation.y = ease(s / 0.9) * Math.PI * 2;
    };
    return g;
  },
  // ── kleurenwaaier: tik = waaier gaat open
  palette(C) {
    const g = new THREE.Group(), cols = [C.a, '#ffd34d', '#5dff9b', C.b, C.c];
    const cards = cols.map((c, i) => {
      const p = new THREE.Group(); const card = rbox(0.026, 0.09, 0.004, 0.004, M(c)); card.position.y = 0.04; p.add(card);
      p.position.set(0, -0.04, i * 0.005); g.add(p); return p;
    });
    g.userData.update = (dt, t, s) => {
      g.rotation.y = Math.sin(t * 0.5) * 0.4;
      const spread = 0.22 + 0.25 * bump(s, 1.4) + 0.03 * Math.sin(t);
      cards.forEach((p, i) => { p.rotation.z = (i - 2) * spread; });
    };
    return g;
  },
  // ── serverkast: tik = LEDs jagen, request loopt door
  server(C) {
    const g = new THREE.Group(), leds = [];
    for (let i = 0; i < 3; i++) {
      const u = rbox(0.11, 0.028, 0.06, 0.004, M('#1b1433')); u.position.y = (i - 1) * 0.032; g.add(u);
      for (let j = 0; j < 3; j++) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.0035, 10), B('#2a2248')); l.position.set(0.03 + j * 0.01, (i - 1) * 0.032, 0.0305); g.add(l); leds.push(l); }
      const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.006), B('#3a2d5c')); slot.position.set(-0.02, (i - 1) * 0.032, 0.0305); g.add(slot);
    }
    const off = new THREE.Color('#2a2248'), on = new THREE.Color('#5dff9b'), hot = new THREE.Color(C.b);
    g.userData.update = (dt, t, s) => {
      g.rotation.y = Math.sin(t * 0.4) * 0.5;
      leds.forEach((l, i) => {
        const chase = s < 2 ? bump(s * 6 - i * 0.5, 1) : 0;
        l.material.color.copy(off).lerp(on, (Math.sin(t * 5 + i * 2.1) > 0.6 ? 1 : 0.2)).lerp(hot, chase);
      });
    };
    return g;
  },
  // ── robotarm: tik = arm zwaait en grijper knijpt
  arm(C) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.015, 20), M('#1b1433')); base.position.y = -0.05; g.add(base);
    const j1 = new THREE.Group(); j1.position.y = -0.042; g.add(j1);
    const l1 = rbox(0.016, 0.06, 0.016, 0.005, M(C.b)); l1.position.y = 0.03; j1.add(l1);
    const j2 = new THREE.Group(); j2.position.y = 0.06; j1.add(j2);
    j2.add(new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), M(C.a)));
    const l2 = rbox(0.014, 0.05, 0.014, 0.005, M(C.b)); l2.position.y = 0.025; j2.add(l2);
    const fingers = [-1, 1].map((d) => { const f = box(0.005, 0.02, 0.008, M('#efeaff')); f.position.set(d * 0.008, 0.058, 0); j2.add(f); return f; });
    g.userData.update = (dt, t, s) => {
      g.rotation.y = Math.sin(t * 0.4) * 0.5;
      const w = bump(s, 2);
      j1.rotation.z = 0.25 * Math.sin(t * 0.8) + 0.6 * w * Math.sin(s * 6);
      j2.rotation.z = -0.6 + 0.3 * Math.sin(t * 0.9) - 0.5 * w;
      fingers.forEach((f, i) => { f.position.x = (i ? 1 : -1) * (0.008 - 0.004 * bump(s - 1, 0.6)); });
    };
    return g;
  },
  // ── oog/camera: tik = scanstraal veegt rond
  eye(C) {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.035, 24, 16), M('#efeaff')); g.add(ball);
    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.016, 24), B(C.b)); iris.position.z = 0.0352; g.add(iris);
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.007, 20), B('#0b0718')); pupil.position.z = 0.0355; g.add(pupil);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 24, 1, true), B(C.b, { transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }));
    beam.rotation.x = -Math.PI / 2; beam.position.z = 0.11; g.add(beam);
    g.userData.update = (dt, t, s) => {
      g.rotation.y = s < 2 ? Math.sin(s * Math.PI) * 0.9 : Math.sin(t * 0.7) * 0.4;
      g.rotation.x = Math.sin(t * 0.5) * 0.15;
      beam.visible = s < 2; beam.material.opacity = 0.3 * bump(s, 2);
    };
    return g;
  },
  spark(C) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.045), M(C.b, { flatShading: true, emissive: C.c, emissiveIntensity: 0.4 })); g.add(m);
    g.userData.update = (dt, t, s) => { m.rotation.y = t * 0.8 + ease(s) * 6; m.scale.setScalar(1 + 0.3 * bump(s, 0.6)); };
    return g;
  },
};

// ───────── label (met ✓ als ontdekt) ─────────
function labelCanvas(text, sub, color, found) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const g = c.getContext('2d');
  g.font = '800 54px "Bricolage Grotesque", system-ui, sans-serif';
  const label = (found ? '✓ ' : '') + text;
  const w = Math.min(500, Math.max(g.measureText(label).width + 64, 200)), x = (512 - w) / 2;
  g.beginPath(); g.roundRect(x, 14, w, 96, 48);
  g.fillStyle = found ? color : 'rgba(16,10,34,.84)'; g.fill();
  g.lineWidth = 4; g.strokeStyle = color; g.stroke();
  g.fillStyle = found ? '#0b0718' : '#f4efff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, 256, 64);
  if (sub) { g.font = '500 26px "JetBrains Mono", monospace'; g.fillStyle = color; g.fillText(found ? sub : 'tik om te ontdekken', 256, 138); }
  return c;
}

function glowDisc(color) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  grd.addColorStop(0, color); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// Eiland met icoon, label, gloed (zolang niet ontdekt) en onzichtbare tikzone.
export function makeIsland(C, spec, i, found) {
  const g = new THREE.Group();
  const rock = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.13, 7, 1), M('#3a2d5c', { flatShading: true, roughness: 0.9 }));
  rock.rotation.set(Math.PI, i * 1.3, 0); rock.position.y = -0.078; g.add(rock);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.108, 0.026, 7), M(C.c, { flatShading: true, roughness: 0.7 }));
  top.rotation.y = rock.rotation.y; g.add(top);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: glowDisc(C.b), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.015; g.add(glow);
  const icon = (ICONS[spec.icon] || ICONS.spark)(C); icon.position.y = 0.1; g.add(icon);
  const tex = new THREE.CanvasTexture(labelCanvas(spec.title, spec.sub, C.b, found)); tex.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  label.scale.set(0.3, 0.094, 1); label.position.y = 0.215; label.renderOrder = 5; g.add(label);
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 0.06; hit.userData.spec = spec; hit.userData.index = i; g.add(hit);
  g.userData = {
    icon, hit, glow, base: new THREE.Vector3(...spec.pos), phase: i * 1.7, tapped: -Infinity, found,
    setFound() {
      if (g.userData.found) return; g.userData.found = true;
      tex.image = labelCanvas(spec.title, spec.sub, C.b, true); tex.needsUpdate = true;
    },
  };
  return g;
}

// Deeltjesregen bij een tik (gedeelde pool).
export function makeBursts(C, max = 160) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), max);
  mesh.frustumCulled = false;
  const cols = [C.a, C.b, C.c, '#ffffff', '#ffd34d'].map((c) => new THREE.Color(c));
  const ps = Array.from({ length: max }, (_, i) => { mesh.setColorAt(i, cols[i % cols.length]); return { life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: 0 }; });
  const d = new THREE.Object3D(); let next = 0;
  return {
    mesh,
    emit(at, n = 28) {
      for (let k = 0; k < n; k++) {
        const q = ps[next]; next = (next + 1) % max;
        q.life = 1; q.p.copy(at); q.r = Math.random() * 6;
        q.v.set((Math.random() - 0.5) * 0.9, 0.35 + Math.random() * 0.7, (Math.random() - 0.2) * 0.6);
      }
    },
    update(dt) {
      ps.forEach((q, i) => {
        if (q.life > 0) { q.life -= dt * 0.9; q.v.y -= 1.4 * dt; q.p.addScaledVector(q.v, dt); }
        d.position.copy(q.p); d.rotation.set(q.r + q.life * 5, q.r, 0);
        d.scale.setScalar(q.life > 0 ? 0.014 * q.life : 1e-5); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
