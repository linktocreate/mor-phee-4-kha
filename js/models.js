// Procedural low-poly characters with real limb animation.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function mat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.0, flatShading: true, ...extra });
}
function mesh(geo, m, cast = true) {
  const o = new THREE.Mesh(geo, m);
  o.castShadow = cast; o.receiveShadow = true;
  return o;
}

// ---------------------------------------------------------------- DOG
export function makeDog(c) {
  const coat = mat(c.coat), coat2 = mat(c.coat2), dark = mat(c.dark), accent = mat(c.accent, { roughness: 0.6 });
  const eyeM = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: c.eye || 0x000000, emissiveIntensity: 0.8 });

  const root = new THREE.Group();          // world transform (position / heading)
  const rig = new THREE.Group();           // pose offsets (lunge, lying down)
  root.add(rig);
  const torso = new THREE.Group();
  torso.position.y = 0.58;
  rig.add(torso);

  const body = mesh(new THREE.CapsuleGeometry(0.2, 0.46, 3, 8), coat);
  body.rotation.x = Math.PI / 2;
  torso.add(body);
  const chest = mesh(new THREE.SphereGeometry(0.215, 8, 6), coat2);
  chest.position.set(0, -0.03, 0.2); chest.scale.set(0.95, 1, 0.9);
  torso.add(chest);
  if (c.saddle) { // dark saddle marking (doberman / collie / husky)
    const s = mesh(new THREE.CapsuleGeometry(0.205, 0.3, 3, 8), dark);
    s.rotation.x = Math.PI / 2; s.position.set(0, 0.03, -0.05); s.scale.set(1.02, 1, 0.95);
    torso.add(s);
  }
  // gear by role
  const gear = new THREE.Group(); torso.add(gear);
  if (c.gear === 'vest' || c.gear === 'medic') {
    const v = mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.3, 8, 1, true), accent);
    v.rotation.x = Math.PI / 2; v.position.z = 0.02; gear.add(v);
    if (c.gear === 'medic') {
      const w = mat(0xf3ece0);
      const a = mesh(new THREE.BoxGeometry(0.02, 0.12, 0.04), w); a.position.set(0.23, 0.02, 0.02); gear.add(a);
      const b = mesh(new THREE.BoxGeometry(0.02, 0.04, 0.12), w); b.position.set(0.23, 0.02, 0.02); gear.add(b);
    }
  }
  if (c.gear === 'beads' || c.gear === 'scarf') {
    const ring = mesh(new THREE.TorusGeometry(0.17, 0.035, 6, 14), accent);
    ring.position.set(0, 0.1, 0.36); ring.rotation.x = Math.PI / 2.4; torso.add(ring);
    if (c.gear === 'beads') {
      const cloth = mesh(new THREE.BoxGeometry(0.3, 0.02, 0.32), mat(0xd9b04a, { emissive: 0x3a2a00 }));
      cloth.position.set(0, 0.215, -0.02); torso.add(cloth);
    }
  }

  // neck + head
  const neck = new THREE.Group(); neck.position.set(0, 0.08, 0.32); torso.add(neck);
  const neckM = mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.26, 7), coat);
  neckM.position.set(0, 0.1, 0.04); neckM.rotation.x = 0.55; neck.add(neckM);
  const head = new THREE.Group(); head.position.set(0, 0.22, 0.12); neck.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.14, 8, 6), coat); skull.scale.set(1, 0.92, 1.08); head.add(skull);
  const snout = mesh(new THREE.BoxGeometry(0.12, 0.09, 0.17), c.mask ? dark : coat2); snout.position.set(0, -0.03, 0.15); head.add(snout);
  const nose = mesh(new THREE.BoxGeometry(0.06, 0.045, 0.04), dark); nose.position.set(0, 0.0, 0.245); head.add(nose);
  const jaw = new THREE.Group(); jaw.position.set(0, -0.07, 0.08); head.add(jaw);
  const jawM = mesh(new THREE.BoxGeometry(0.1, 0.035, 0.15), coat2); jawM.position.set(0, 0, 0.07); jaw.add(jawM);
  for (const s of [-1, 1]) {
    const e = mesh(new THREE.SphereGeometry(0.024, 6, 4), eyeM, false); e.position.set(0.065 * s, 0.035, 0.115); head.add(e);
    const ear = new THREE.Group(); ear.position.set(0.075 * s, 0.11, -0.02); head.add(ear);
    const earM = mesh(new THREE.ConeGeometry(0.055, c.floppy ? 0.13 : 0.15, 4), c.earDark ? dark : coat);
    earM.position.y = 0.065; ear.add(earM);
    if (c.floppy) { ear.rotation.z = 2.3 * s; ear.position.y = 0.06; }
    else ear.rotation.z = -0.18 * s;
  }
  if (c.gear === 'goggles') {
    const strap = mesh(new THREE.TorusGeometry(0.135, 0.018, 5, 14), dark); strap.position.set(0, 0.07, 0.0); strap.rotation.x = Math.PI / 2 - 0.25; head.add(strap);
    for (const s2 of [-1, 1]) { const lens = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 8), accent); lens.rotation.x = Math.PI / 2 - 0.25; lens.position.set(0.055 * s2, 0.1, 0.11); head.add(lens); }
  }
  if (c.gear === 'hat') {
    const hat = mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.08, 8), accent); hat.position.set(0, 0.15, -0.01); head.add(hat);
    const brim = mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.015, 10), accent); brim.position.set(0, 0.115, 0.02); head.add(brim);
  }

  // tail
  const tail = new THREE.Group(); tail.position.set(0, 0.1, -0.32); torso.add(tail);
  const tailM = mesh(new THREE.ConeGeometry(c.fluffy ? 0.07 : 0.045, 0.32, 5), c.tailTip ? coat2 : coat);
  tailM.rotation.x = -Math.PI / 2; tailM.position.z = -0.15; tail.add(tailM);

  // legs: FL, FR, HL, HR
  const legs = [];
  const legDefs = [[0.115, 0.23, 1], [-0.115, 0.23, 1], [0.115, -0.23, 0], [-0.115, -0.23, 0]];
  for (const [x, z, front] of legDefs) {
    const hip = new THREE.Group(); hip.position.set(x, -0.05, z); torso.add(hip);
    const up = mesh(new THREE.CylinderGeometry(front ? 0.052 : 0.065, 0.045, 0.25, 6), coat);
    up.position.y = -0.12; hip.add(up);
    const knee = new THREE.Group(); knee.position.y = -0.24; hip.add(knee);
    const low = mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.22, 6), c.socks ? coat2 : coat);
    low.position.y = -0.11; knee.add(low);
    const paw = mesh(new THREE.BoxGeometry(0.08, 0.04, 0.11), c.socks ? coat2 : dark);
    paw.position.set(0, -0.225, 0.025); knee.add(paw);
    legs.push({ hip, knee, front });
  }

  // animation state
  const P = { phase: 0, t: 0, act: null, actT: 0, actDur: 0 };
  // smoothed pose channels
  const S = { ty: 0.58, tpx: 0, tpz: 0, trz: 0, tz: 0, hx: 0, hy: 0, jaw: 0, tailX: 0.5, tailY: 0, legs: [0, 0, 0, 0], knees: [0, 0, 0, 0], legZ: [0, 0, 0, 0], rigY: 0 };

  function play(name, dur) { P.act = name; P.actT = 0; P.actDur = dur; }

  // state: {speed, mode: 'move'|'down'|'channel'|'dead', slowed}
  function update(dt, st) {
    P.t += dt;
    const sp = st.speed || 0;
    const run = smooth(3.0, 5.0, sp);
    const moveAmt = smooth(0.15, 1.2, sp);
    const stride = lerp(0.85, 1.7, run);
    P.phase = (P.phase + (sp / stride) * dt * TAU) % TAU;
    const ph = P.phase;
    // trot offsets vs gallop offsets
    const offT = [0, Math.PI, Math.PI, 0];
    const offG = [0, 0.55, Math.PI * 0.95, Math.PI * 1.5];
    const T = {
      ty: 0.58, tpx: 0, tpz: 0, trz: 0, tz: 0, hx: 0, hy: 0, jaw: 0,
      tailX: 0.55, tailY: 0, legs: [0, 0, 0, 0], knees: [0, 0, 0, 0], legZ: [0, 0, 0, 0], rigY: 0,
    };
    const amp = lerp(0.45, 0.85, run) * moveAmt;
    for (let i = 0; i < 4; i++) {
      const off = lerp(offT[i], offG[i], run);
      const s = Math.sin(ph + off), c = Math.cos(ph + off);
      T.legs[i] = amp * s;
      const lift = Math.max(0, c) * amp * 1.3;
      T.knees[i] = legs[i].front ? lift : -lift;
    }
    T.ty = 0.58 + Math.abs(Math.sin(ph)) * 0.035 * moveAmt + run * 0.02 * Math.sin(ph * 1);
    T.tpx = -run * 0.09 * Math.sin(ph) + (1 - moveAmt) * Math.sin(P.t * 2) * 0.01;
    T.hx = moveAmt * (0.1 + run * 0.15) + (1 - moveAmt) * (Math.sin(P.t * 0.7) * 0.06);
    T.hy = (1 - moveAmt) * Math.sin(P.t * 0.45) * 0.35;
    T.tailX = lerp(0.65, 0.15, run);
    T.tailY = Math.sin(P.t * (moveAmt > 0.5 ? 9 : 12)) * lerp(0.6, 0.2, moveAmt);

    const mode = st.mode || 'move';
    if (mode === 'channel') { // sit, front paws up working the seal
      T.ty = 0.46; T.tpx = -0.55; T.tz = -0.05;
      T.legs = [0.55, 0.55, -1.3, -1.3]; T.knees = [0, 0, 1.9, 1.9];
      T.hx = 0.25 + Math.sin(P.t * 6) * 0.05; T.hy = 0; T.tailX = 1.1;
      T.tailY = Math.sin(P.t * 4) * 0.3;
    }
    if (mode === 'down' || mode === 'dead') { // lying on its side
      T.ty = 0.24; T.trz = 1.45; T.tpx = 0;
      T.legs = [0.35, 0.15, -0.3, -0.45]; T.knees = [0.3, 0.2, -0.3, -0.2];
      T.hx = mode === 'dead' ? 0.4 : 0.2 + Math.sin(P.t * 1.5) * 0.08; T.hy = 0; T.tailX = 1.4; T.tailY = 0;
      T.jaw = 0.12;
    }

    // one-shot actions layered on top
    if (P.act) {
      P.actT += dt;
      const k = clamp(P.actT / P.actDur, 0, 1);
      const bell = Math.sin(Math.PI * k);
      if (P.act === 'bark') {
        T.hx = -0.55 * bell; T.jaw = 0.55 * bell; T.ty += 0.05 * bell; T.tpx = -0.12 * bell;
        T.legs[0] += -0.25 * bell; T.legs[1] += -0.25 * bell;
      } else if (P.act === 'attack') {
        const lunge = k < 0.35 ? -0.4 * (k / 0.35) : Math.sin(Math.PI * (k - 0.35) / 0.65);
        T.tz = 0.38 * Math.max(0, lunge) - 0.08 * Math.max(0, -lunge);
        T.tpx = 0.18 * Math.max(0, lunge) - 0.2 * Math.max(0, -lunge);
        T.hx = 0.35 * bell; T.jaw = 0.6 * bell;
        T.legs[0] += -0.8 * Math.max(0, lunge); T.legs[1] += -0.8 * Math.max(0, lunge);
        T.legs[2] += 0.6 * Math.max(0, lunge); T.legs[3] += 0.6 * Math.max(0, lunge);
      } else if (P.act === 'dodge') {
        T.trz = Math.sin(TAU * k) * 0.35; T.ty += 0.18 * bell;
        T.legs = [-0.9 * bell, -0.9 * bell, 0.9 * bell, 0.9 * bell];
      } else if (P.act === 'skill') {
        T.ty += 0.3 * bell; T.tpx = -0.6 * bell; T.hx = -0.4 * bell; T.jaw = 0.4 * bell;
        T.legs[0] -= 1.1 * bell; T.legs[1] -= 1.1 * bell;
      } else if (P.act === 'hit') { // flinch: recoil, head jerk, legs buckle
        T.trz += 0.35 * bell; T.tz -= 0.25 * bell; T.hx -= 0.5 * bell; T.ty -= 0.08 * bell; T.jaw = 0.4 * bell;
        T.legs[0] += 0.5 * bell; T.legs[1] += 0.5 * bell;
      } else if (P.act === 'heal') { // sit and lift head, glowing
        T.ty = 0.5; T.tpx = -0.35 * bell; T.hx = -0.35 * bell; T.legs[2] = -1.0 * bell; T.legs[3] = -1.0 * bell; T.knees[2] = 1.5 * bell; T.knees[3] = 1.5 * bell;
        T.tailY = Math.sin(P.t * 14) * 0.6;
      } else if (P.act === 'revive') {
        T.ty += 0.15 * bell;
      }
      if (k >= 1) P.act = null;
    }

    // smooth toward targets
    const a = 1 - Math.exp(-dt * 16);
    for (const key of ['ty', 'tpx', 'tpz', 'trz', 'tz', 'hx', 'hy', 'jaw', 'tailX', 'tailY', 'rigY']) S[key] = lerp(S[key], T[key], a);
    for (let i = 0; i < 4; i++) {
      S.legs[i] = lerp(S.legs[i], T.legs[i], a);
      S.knees[i] = lerp(S.knees[i], T.knees[i], a);
      legs[i].hip.rotation.x = S.legs[i];
      legs[i].knee.rotation.x = S.knees[i];
    }
    torso.position.y = S.ty; torso.position.z = S.tz;
    torso.rotation.x = S.tpx; torso.rotation.z = S.trz;
    neck.rotation.x = S.hx; neck.rotation.y = S.hy;
    jaw.rotation.x = S.jaw;
    tail.rotation.x = S.tailX; tail.rotation.y = S.tailY;
  }

  return { root, update, play, setTint(v) { for (const m of [coat, coat2, dark]) m.emissive.setRGB(v, v * 0.2, v * 0.2); } };
}

// ---------------------------------------------------------------- GHOST
export function makeGhost() {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);

  const dressMat = new THREE.MeshStandardMaterial({
    color: 0x3b1f63, emissive: 0x6a2fe0, emissiveIntensity: 0.55, roughness: 0.6,
    transparent: true, opacity: 0.92, side: THREE.DoubleSide, flatShading: true,
  });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc4b0e6, emissive: 0x6b4aa8, emissiveIntensity: 0.5, roughness: 0.5, flatShading: true });
  const hairM = new THREE.MeshStandardMaterial({ color: 0x0f0820, roughness: 0.9, flatShading: true, side: THREE.DoubleSide });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a845, emissive: 0x5a3a00, metalness: 0.6, roughness: 0.4, flatShading: true });
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xf2e6ff });

  // dress: lathe profile flaring into wisps
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const y = i / 12;
    const r = 0.18 + Math.pow(1 - y, 1.7) * 0.75 + Math.sin(y * 9) * 0.02;
    pts.push(new THREE.Vector2(r, y * 2.2));
  }
  const dressGeo = new THREE.LatheGeometry(pts, 14);
  const dress = new THREE.Mesh(dressGeo, dressMat); dress.position.y = -0.3; body.add(dress);
  const dressBase = dressGeo.attributes.position.array.slice();

  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.35, 3, 8), dressMat); chest.position.y = 2.05; body.add(chest);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 5, 14), gold); belt.rotation.x = Math.PI / 2; belt.position.y = 1.8; body.add(belt);

  const headG = new THREE.Group(); headG.position.y = 2.55; body.add(headG);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), skin); head.scale.set(0.9, 1.1, 0.95); headG.add(head);
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.18, 6), gold); crown.position.y = 0.24; headG.add(crown);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), eyeM); e.position.set(0.07 * s, 0.02, 0.16); e.scale.set(1.4, 0.6, 1); headG.add(e);
  }
  // long hair strands
  const hair = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.5) * 2.6;
    const strand = new THREE.Group();
    strand.position.set(Math.sin(a) * 0.15, 0.08, -Math.cos(a) * 0.12 - 0.02);
    const len = 1.1 + Math.random() * 0.6;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.12, len, 1, 4), hairM);
    m.position.y = -len / 2; m.rotation.y = a * 0.4;
    strand.add(m); headG.add(strand);
    hair.push({ g: strand, a, ph: Math.random() * TAU });
  }
  // arms with claws
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(0.26 * s, 2.25, 0); body.add(sh);
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.6, 6), skin); up.position.y = -0.3; sh.add(up);
    const el = new THREE.Group(); el.position.y = -0.6; sh.add(el);
    const lo = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.55, 6), skin); lo.position.y = -0.27; el.add(lo);
    const bracelet = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 4, 10), gold); bracelet.rotation.x = Math.PI / 2; bracelet.position.y = -0.4; el.add(bracelet);
    for (let f = 0; f < 3; f++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.16, 4), skin);
      claw.position.set((f - 1) * 0.025, -0.6, 0.02); claw.rotation.x = Math.PI; el.add(claw);
    }
    arms.push({ sh, el, s });
  }

  const light = new THREE.PointLight(0x9a5cff, 7, 11, 1.6); light.position.y = 1.8; root.add(light);

  // phase-1 barrier
  const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), new THREE.MeshBasicMaterial({
    color: 0x8f5cff, transparent: true, opacity: 0.16, wireframe: true, depthWrite: false,
  }));
  shield.position.y = 1.4; root.add(shield);

  // wisps
  const N = 60;
  const wg = new THREE.BufferGeometry();
  const wp = new Float32Array(N * 3), wd = [];
  for (let i = 0; i < N; i++) { wd.push({ a: Math.random() * TAU, r: 0.3 + Math.random() * 0.8, y: Math.random() * 2, v: 0.4 + Math.random() * 0.6 }); }
  wg.setAttribute('position', new THREE.BufferAttribute(wp, 3));
  const wisps = new THREE.Points(wg, new THREE.PointsMaterial({ color: 0xb48cff, size: 0.09, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  root.add(wisps);

  const P = { t: 0, act: null, actT: 0, actDur: 0, flash: 0 };
  const S = { lean: 0, armX: [0.2, 0.2], armZ: [0, 0], elb: [-0.3, -0.3], bob: 0, tilt: 0, scale: 1 };
  function play(name, dur) { P.act = name; P.actT = 0; P.actDur = dur; }
  function flash() { P.flash = 1; }

  // st: {speed, stunned, dashing, shield:bool, dead:bool}
  function update(dt, st) {
    P.t += dt;
    const sp = st.speed || 0;
    const T = { lean: Math.min(0.35, sp * 0.05), armX: [0.25, 0.25], armZ: [0.15, -0.15], elb: [-0.35, -0.35], bob: Math.sin(P.t * 1.6) * 0.15, tilt: 0, scale: 1 };
    T.armX = [0.25 + Math.sin(P.t * 1.3) * 0.12, 0.25 + Math.sin(P.t * 1.3 + 1) * 0.12];
    if (st.dashing) { T.lean = 0.75; T.armX = [-1.2, -1.2]; T.elb = [0, 0]; }
    if (st.stunned) { T.tilt = Math.sin(P.t * 30) * 0.12; T.lean = -0.25; T.armX = [0.6, 0.6]; }
    if (P.act) {
      P.actT += dt;
      const k = clamp(P.actT / P.actDur, 0, 1);
      if (P.act === 'windup') { T.armX = [-2.4 * k, -2.4 * k]; T.armZ = [0.5, -0.5]; T.lean = -0.2 * k; T.elb = [-0.6, -0.6]; }
      else if (P.act === 'strike') { const b = Math.sin(Math.PI * k); T.armX = [-2.4 + 3.4 * Math.min(1, k * 2), -2.4 + 3.4 * Math.min(1, k * 2)]; T.lean = 0.6 * b; T.elb = [0, 0]; }
      else if (P.act === 'scream') { const b = Math.sin(Math.PI * k); T.armX = [-1.4 * b, -1.4 * b]; T.armZ = [1.0 * b, -1.0 * b]; T.lean = -0.35 * b; }
      else if (P.act === 'hit') { const b = Math.sin(Math.PI * k); T.lean = -0.3 * b; T.tilt = 0.2 * b; }
      if (k >= 1) P.act = null;
    }
    if (st.dead) { T.scale = 0.001; T.lean = -0.5; }
    const a = 1 - Math.exp(-dt * 10);
    S.lean = lerp(S.lean, T.lean, a); S.bob = lerp(S.bob, T.bob, a); S.tilt = lerp(S.tilt, T.tilt, a);
    S.scale = lerp(S.scale, T.scale, st.dead ? dt * 1.2 : a);
    for (let i = 0; i < 2; i++) {
      S.armX[i] = lerp(S.armX[i], T.armX[i], a); S.armZ[i] = lerp(S.armZ[i], T.armZ[i], a); S.elb[i] = lerp(S.elb[i], T.elb[i], a);
      arms[i].sh.rotation.x = S.armX[i]; arms[i].sh.rotation.z = S.armZ[i]; arms[i].el.rotation.x = S.elb[i];
    }
    body.position.y = 0.35 + S.bob; body.rotation.x = S.lean; body.rotation.z = S.tilt;
    root.scale.setScalar(Math.max(0.001, S.scale));
    // dress ripple
    const pa = dressGeo.attributes.position.array;
    for (let i = 0; i < pa.length; i += 3) {
      const y = dressBase[i + 1], low = 1 - y / 2.2;
      const w = Math.sin(P.t * 3 + Math.atan2(dressBase[i + 2], dressBase[i]) * 3 + y * 2) * 0.07 * low;
      pa[i] = dressBase[i] * (1 + w); pa[i + 2] = dressBase[i + 2] * (1 + w);
    }
    dressGeo.attributes.position.needsUpdate = true;
    for (const h of hair) { h.g.rotation.x = -0.15 - S.lean * 0.8 - sp * 0.04 + Math.sin(P.t * 2 + h.ph) * 0.08; h.g.rotation.z = Math.sin(P.t * 1.7 + h.ph) * 0.07; }
    // wisps rise
    const arr = wg.attributes.position.array;
    for (let i = 0; i < N; i++) {
      const d = wd[i]; d.y += d.v * dt; if (d.y > 2.4) d.y = 0;
      arr[i * 3] = Math.cos(d.a + P.t * 0.5) * d.r * (1 - d.y / 3); arr[i * 3 + 1] = d.y; arr[i * 3 + 2] = Math.sin(d.a + P.t * 0.5) * d.r * (1 - d.y / 3);
    }
    wg.attributes.position.needsUpdate = true;
    P.flash = Math.max(0, P.flash - dt * 4);
    dressMat.emissiveIntensity = 0.55 + P.flash * 2 + (st.stunned ? 0.6 : 0);
    skin.emissiveIntensity = 0.5 + P.flash * 2;
    shield.visible = !!st.shield;
    shield.rotation.y += dt * 0.6; shield.rotation.x += dt * 0.2;
    light.intensity = st.dead ? 0 : 7 + P.flash * 10;
  }
  return { root, update, play, flash };
}
