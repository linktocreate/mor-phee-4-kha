// Authoritative match simulation (runs on the host / solo device). No rendering here.
import { resolve, los, findPath, SEALS, SEAL_ZONES, CHEST_SPOTS, SPAWNS } from './world.js';

export const CFG = {
  MATCH: 600, PREP: 5, SEAL: 45, CHEST: 3, REVIVE: 5, SELF_REV: 3, DOWN_WAIT: 30,
  RUN: 5.2, GHOST_K: 1.10, GHOST_HP: 150, DMG: 5, ATK_CD: 1.5, G_ATK_CD: 2,
  DODGE_CD: 8, BARK_CD: 15, BARK_STUN: 0.5, ANTI: 5, DOG_RANGE: 1.7, G_RANGE: 2.3,
  DASH_CD: 20, SCREAM_CD: 35, HUMAN_WINDUP: 0.45,
};
export const DIFF = [
  { windup: 0.65, sense: 12, dashChance: 0.4, think: 0.6 },
  { windup: 0.48, sense: 16, dashChance: 0.75, think: 0.35 },
  { windup: 0.36, sense: 20, dashChance: 1, think: 0.2 },
];
export const ROLES = [
  { id: 'soldier', name: 'ทหาร', breed: 'Doberman', hp: 4, cd: 45, skill: 'เกราะ', passive: 'พลังชีวิต 4 ขีด', active: 'เกราะกันโจมตี 1 ครั้ง ภายใน 5 วิ', sw: '#2a2120',
    look: { coat: 0x2a2120, coat2: 0x9a5a2c, dark: 0x141010, accent: 0x55663a, gear: 'vest', socks: true } },
  { id: 'nurse', name: 'พยาบาล', breed: 'Golden Retriever', hp: 3, cd: 60, skill: 'รักษา', passive: 'ฟื้นตัวเองได้ 1 ครั้ง', active: 'รักษาเพื่อนใกล้ ๆ 1 ขีด', sw: '#d9a45a',
    look: { coat: 0xd9a45a, coat2: 0xf0d39a, dark: 0x3a2618, accent: 0xb8333f, gear: 'medic', floppy: true, fluffy: true } },
  { id: 'fighter', name: 'นักสู้', breed: 'Thai Ridgeback', hp: 3, cd: 25, skill: 'กรงเล็บ', passive: 'ช่วงสู้กลับ ดาเมจ +50%', active: 'กรงเล็บ 15 ดาเมจ', sw: '#9b5a33',
    look: { coat: 0x9b5a33, coat2: 0xb8784a, dark: 0x2a1a12, accent: 0x7a1f2a, gear: 'vest', mask: true } },
  { id: 'detective', name: 'นักสืบ', breed: 'Border Collie', hp: 3, cd: 45, skill: 'เผยผี', passive: 'เห็นตำแหน่งเพื่อนบนแผนที่', active: 'เผยตำแหน่งผีให้ทีม 5 วิ', sw: '#1d1b22',
    look: { coat: 0x1d1b22, coat2: 0xf1ede6, dark: 0x101014, accent: 0x6b4a8a, gear: 'hat', tailTip: true, fluffy: true, socks: true } },
  { id: 'runner', name: 'นักวิ่ง', breed: 'Husky', hp: 3, cd: 30, skill: 'เร่งฝีเท้า', passive: 'ความเร็ว +15%', active: 'เร่งความเร็ว +25% นาน 5 วิ', sw: '#8a8f9c',
    look: { coat: 0x8a8f9c, coat2: 0xf1efea, dark: 0x3b3f4a, accent: 0x9a7a3a, gear: 'goggles', fluffy: true, saddle: true, eye: 0x2a7aff, socks: true, tailTip: true } },
  { id: 'mystic', name: 'จอมอาคม', breed: 'หมาวัดไทย', hp: 3, cd: 40, skill: 'ยันต์', passive: 'ฟื้นพลังอาคมเร็วขึ้น 25%', active: 'ยันต์หยุดผี 3 วิ', sw: '#c98b4a',
    look: { coat: 0xc98b4a, coat2: 0xe9c08a, dark: 0x3a2414, accent: 0x3a1a4a, gear: 'beads', eye: 0x7a3cff } },
];
export const GHOST_INFO = { name: 'ผีตายโหง', skill1: 'พุ่งโจมตี', skill2: 'กรีดร้อง' };
export const ITEMS = { yan: 'ยันต์', water: 'น้ำมนต์', bell: 'ระฆัง', charm: 'เครื่องราง' };
export const ITEM_DESC = { yan: 'หยุดผี 3 วิ', water: 'ฟื้นพลัง 1 ขีด', bell: 'เผยตำแหน่งผี 5 วิ', charm: 'กันโจมตี 1 ครั้ง (10 วิ)' };
const ITEM_KEYS = Object.keys(ITEMS);
export const CHATS = ['มาช่วยหน่อย!', 'ผีอยู่ตรงนี้!', 'กำลังฟื้นพลังอาคม', 'มารวมตัวกัน', 'ถอยก่อน!', 'ขอบคุณ!'];

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const angLerp = (a, b, k) => { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * k; };
export function speedOf(d) {
  let s = CFG.RUN * (ROLES[d.role].id === 'runner' ? 1.15 : 1);
  if (d.boostT > 0) s *= 1.25;
  if (d.slowT > 0) s *= 0.7;
  return s;
}
// shared by host and clients (clients pass view data)
export function ctxTargetFor(me, dogs, seals, chests) {
  if (!me || me.state !== 'alive') return null;
  let best = null, bd = 1e9;
  for (const o of dogs) if (o !== me && o.state === 'down') { const k = dist(o, me); if (k < 2 && k < bd) { best = { kind: 'revive', obj: o }; bd = k; } }
  if (best) return best;
  for (const s of seals) if (!s.open) { const k = dist(s, me); if (k < 2.4 && k < bd) { best = { kind: 'seal', obj: s }; bd = k; } }
  if (best) return best;
  for (const c of chests) if (!c.opened) { const k = dist(c, me); if (k < 1.7 && k < bd) { best = { kind: 'chest', obj: c }; bd = k; } }
  return best;
}

export function createSim({ seats, diff = 1, auto = false, tutorial = false }) {
  const S = {
    phase: auto ? 'hunt' : 'prep', prepT: CFG.PREP, time: CFG.MATCH, t: 0, revealT: 0, ended: false, result: null,
    ev: [], evSeq: 0, inputs: {}, diff, tut: tutorial, sealTime: tutorial ? 8 : CFG.SEAL,
    tc: { barkHit: 0, dodgeOK: 0, skill: 0, items: 0, revived: 0, dmg: 0, hurt: 0 },
  };
  if (tutorial) { S.phase = 'hunt'; S.time = 9999; }
  const P = DIFF[diff];
  // ---- events for renderers (local + network)
  const emit = (k, o = {}) => { o.k = k; o.i = ++S.evSeq; S.ev.push(o); if (S.ev.length > 60) S.ev.shift(); };
  const fxRing = (p, color, size = 3, dur = 0.5, y = 0.3) => emit('ring', { x: +p.x.toFixed(2), z: +p.z.toFixed(2), c: color, s: size, d: dur, y });
  const fxBurst = (p, color, n = 18, y = 1, sp = 4) => emit('burst', { x: +p.x.toFixed(2), z: +p.z.toFixed(2), c: color, n, y, sp });
  const sfx = (name, p) => emit('sfx', { n: name, x: p ? +p.x.toFixed(1) : null, z: p ? +p.z.toFixed(1) : null });
  const feed = (text, to = null) => emit('feed', { t: text, to }); // "@3" in text = dog #3's name
  const banner = (text, dur = 2.2) => emit('banner', { t: text, d: dur });
  const anim = (e, name, dur) => { e.an = name; e.ad = dur; e.ac = (e.ac || 0) + 1; };
  const float = (p, t, c = '#ffffff', y = 2, to = null) => emit('float', { x: +p.x.toFixed(2), z: +p.z.toFixed(2), y, t, c, to });

  // ---- spawns
  const sp = [...SPAWNS].sort(() => Math.random() - 0.5);
  const dogSp = sp.slice(0, 4);
  const gsp = sp.slice(4).sort((a, b) => Math.min(...dogSp.map((d) => Math.hypot(b[0] - d[0], b[1] - d[1]))) - Math.min(...dogSp.map((d) => Math.hypot(a[0] - d[0], a[1] - d[1]))))[0];
  const dogSeats = seats.filter((s) => s.side === 'dog');
  const used = new Set(dogSeats.map((s) => s.role));
  const free = ROLES.map((r, i) => i).filter((i) => !used.has(i)).sort(() => Math.random() - 0.5);
  while (dogSeats.length < (tutorial ? 2 : 4)) { const r = free.shift(); dogSeats.push({ id: 'bot' + dogSeats.length, name: ROLES[r].name, side: 'dog', role: r, ctl: 'bot' }); }
  S.dogs = dogSeats.map((s, i) => {
    const r = ROLES[s.role];
    return {
      idx: i, id: s.id, name: s.name, role: s.role, ctl: tutorial && s.ctl === 'bot' ? 'idle' : s.ctl, x: dogSp[i][0], z: dogSp[i][1], h: rnd(0, 6.28), sp: 0,
      hp: r.hp, maxHp: r.hp, state: 'alive', downOnce: false, downT: 0, selfRevUsed: false, revProg: 0,
      cd: { atk: 0, bark: 0, dodge: 0, skill: 0 }, item: pick(ITEM_KEYS), slowT: 0, invulT: 0, shieldT: 0, shieldHits: 0, charmT: 0, boostT: 0,
      dodgeT: 0, dodgeDir: null, chan: null, chestProg: 0, pendingHit: null, an: '', ad: 0, ac: 0,
      stats: { seal: 0, revives: 0, dmg: 0, lure: 0 }, prev: null, lastIn: 0,
      ai: { goal: null, path: [], pathT: 0, lastX: dogSp[i][0], lastZ: dogSp[i][1], stuckT: 0, followT: 0, followId: null, chatT: 0 },
    };
  });
  const gSeat = seats.find((s) => s.side === 'ghost') || { id: 'botg', name: GHOST_INFO.name, ctl: tutorial ? 'dummy' : 'bot' };
  S.ghost = {
    id: gSeat.id, name: gSeat.name, ctl: gSeat.ctl, x: gsp[0], z: gsp[1], h: 0, sp: 0, hp: CFG.GHOST_HP,
    cd: { atk: 0, dash: 8, scream: 15 }, stunT: 0, antiT: 0, antiPending: false, windT: 0, dashT: 0, dashDir: null, dashHit: false,
    target: null, targetT: 0, path: [], pathT: 0, thinkT: 0, dead: false, patrol: null, camp: false, an: '', ad: 0, ac: 0, prev: null, lastIn: 0,
    stats: { hits: 0, downs: 0 },
  };
  S.seals = SEALS.map(([x, z], i) => ({ x, z, i, progress: 0, open: false, occ: null }));
  S.chests = tutorial ? [{ x: -27, z: 2, item: 'water', opened: false, lid: false, rot: 0.4 }] : [...CHEST_SPOTS].sort(() => Math.random() - 0.5).slice(0, 8).map(([x, z]) => ({ x, z, item: pick(ITEM_KEYS), opened: false, lid: false, rot: rnd(0, 6.28) }));
  const alive = (d) => d.state === 'alive';
  const nm = (d) => `@${d.idx}`;

  function botChat(d, msg) { if (d.ai.chatT > 0) return; d.ai.chatT = 6; feed(`${nm(d)}: ${msg}`); }
  function reveal(sec) { S.revealT = Math.max(S.revealT, sec); }
  function stunGhost(dur) {
    const g = S.ghost; if (g.dead || g.antiT > 0) return false;
    g.stunT = Math.max(g.stunT, dur); g.windT = 0; g.dashT = 0; g.antiPending = true; anim(g, 'hit', 0.3);
    float(g, `หยุดนิ่ง ${dur} วิ!`, '#ffd27a', 3.4);
    return true;
  }
  // ---- dog actions
  function doAttack(d) {
    if (!alive(d) || d.cd.atk > 0 || d.chan) return;
    d.cd.atk = CFG.ATK_CD; d.invulT = 0;
    const g = S.ghost;
    if (!g.dead && dist(d, g) < 3.2 && d.ctl !== 'remote') d.h = Math.atan2(g.x - d.x, g.z - d.z);
    anim(d, 'attack', 0.42); d.pendingHit = 0.16;
  }
  function resolveAttack(d) {
    const g = S.ghost; if (g.dead) return;
    const dd = dist(d, g), fx = Math.sin(d.h), fz = Math.cos(d.h);
    const dot = ((g.x - d.x) * fx + (g.z - d.z) * fz) / (dd || 1);
    const near = dd < CFG.DOG_RANGE + 0.6 && (dot > 0.2 || dd < 1.4);
    if (!near) { sfx('whoosh', d); float(d, 'พลาด', '#c9bedd', 1.6, d.idx); return; }
    hitGhost(d, S.phase === 'fight' ? CFG.DMG * (ROLES[d.role].id === 'fighter' ? 1.5 : 1) : 0, 1.4);
  }
  function hitGhost(d, dmg, push) {
    const g = S.ghost;
    if (S.phase === 'fight' && dmg > 0) {
      g.hp = Math.max(0, g.hp - dmg); d.stats.dmg += dmg; S.tc.dmg += dmg; anim(g, 'hit', 0.25); sfx('ghostHit', g); fxBurst(g, 0xd7b8ff, 14, 1.6, 4);
      float(g, `-${dmg % 1 ? dmg.toFixed(1) : dmg}`, '#ffd27a', 3.1);
    } else {
      if (g.ctl !== 'remote') { const dx = g.x - d.x, dz = g.z - d.z, l = Math.hypot(dx, dz) || 1; g.x += dx / l * push; g.z += dz / l * push; resolve(g, 0.7); }
      if (g.antiT <= 0 && g.windT > 0) { g.windT = 0; g.cd.atk = Math.max(g.cd.atk, 0.8); g.antiT = CFG.ANTI; float(g, 'ขัดจังหวะการตี!', '#ffd27a', 3.7); }
      anim(g, 'hit', 0.3); sfx('bite', g); fxBurst(g, 0x9fe6ff, 8, 1.4, 3);
      float(g, 'ไล่ถอย! (ยังทำร้ายผีไม่ได้)', '#9fe6ff', 3.1);
    }
  }
  function doBark(d) {
    if (!alive(d) || d.cd.bark > 0) return;
    d.cd.bark = CFG.BARK_CD; anim(d, 'bark', 0.38); fxRing(d, 0xffd27a, 9, 0.5, 0.6); sfx('bark', d);
    const g = S.ghost;
    float(d, 'โฮ่ง!', '#ffd27a', 1.7);
    if (!g.dead && dist(d, g) < 6) {
      if (g.antiT <= 0) { g.windT = 0; g.dashT = 0; g.stunT = Math.max(g.stunT, CFG.BARK_STUN); g.antiPending = true; anim(g, 'hit', 0.3); float(g, 'ชะงัก!', '#ffd27a', 3.4); S.tc.barkHit++; }
      else float(g, 'ผีต้านทาน', '#c9bedd', 3.4);
    }
  }
  function doDodge(d, dir) {
    if (!alive(d) || d.cd.dodge > 0) return;
    d.cd.dodge = CFG.DODGE_CD; d.chan = null;
    const a = dir ?? d.h;
    d.dodgeDir = { x: Math.sin(a), z: Math.cos(a) }; d.dodgeT = d.ctl === 'remote' ? 0 : 0.26; d.invulT = Math.max(d.invulT, 0.32);
    d.h = a; anim(d, 'dodge', 0.32); sfx('whoosh', d);
    if (S.ghost.windT > 0 && dist(d, S.ghost) < 4) S.tc.dodgeOK++;
  }
  function doSkill(d) {
    if (!alive(d) || d.cd.skill > 0) return false;
    const g = S.ghost, r = ROLES[d.role].id;
    if (r === 'soldier') { d.shieldT = 5; d.shieldHits = 1; fxRing(d, 0x9fe6ff, 2.5, 0.6, 0.8); float(d, 'เกราะ 5 วิ', '#9fe6ff'); }
    else if (r === 'nurse') {
      const c = S.dogs.filter((o) => alive(o) && o.hp < o.maxHp && dist(o, d) < 4.5).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (!c) { feed('ไม่มีเพื่อนที่ต้องรักษาในระยะ', d.idx); return false; }
      c.hp += 1; emit('heal', { d: c.idx }); anim(c, 'heal', 1.0); if (c !== d) feed(`${nm(d)} รักษา ${nm(c)}`);
    } else if (r === 'fighter') {
      if (g.dead || dist(d, g) > 2.8) { feed('ผีอยู่ไกลเกินไป', d.idx); return false; }
      d.h = Math.atan2(g.x - d.x, g.z - d.z); hitGhost(d, S.phase === 'fight' ? 15 * 1.5 : 0, 3); fxBurst(g, 0xff7a5a, 20, 1.5, 5);
    } else if (r === 'detective') { reveal(5); feed(`${nm(d)} เผยตำแหน่งผี 5 วิ`); }
    else if (r === 'runner') { d.boostT = 5; fxRing(d, 0x9fe6ff, 3, 0.5); float(d, 'เร่งฝีเท้า!', '#9fe6ff'); }
    else if (r === 'mystic') {
      if (g.dead || dist(d, g) > 8) { feed('ผีอยู่ไกลเกิน 8 เมตร', d.idx); return false; }
      if (!stunGhost(3)) { feed('ผีกำลังต้านทาน ลองใหม่อีกสักครู่', d.idx); return false; }
      fxBurst(g, 0xffd27a, 24, 1.8, 3);
    }
    d.cd.skill = ROLES[d.role].cd; anim(d, 'skill', 0.5); S.tc.skill++;
    return true;
  }
  function useItem(d) {
    if (!alive(d) || !d.item) return false;
    const it = d.item, g = S.ghost;
    if (it === 'yan') { if (g.dead || dist(d, g) > 8) { feed('ผีต้องอยู่ในระยะ 8 เมตร', d.idx); return false; } if (!stunGhost(3)) { feed('ผีกำลังต้านทาน', d.idx); return false; } fxBurst(g, 0xffd27a, 24, 1.8, 3); }
    else if (it === 'water') { if (d.hp >= d.maxHp) { feed('พลังเต็มอยู่แล้ว', d.idx); return false; } d.hp += 1; emit('heal', { d: d.idx }); anim(d, 'heal', 1.0); }
    else if (it === 'bell') { reveal(5); sfx('chime', d); }
    else if (it === 'charm') { d.charmT = 10; fxRing(d, 0xffd27a, 2.4, 0.6, 0.8); }
    feed(`${nm(d)} ใช้${ITEMS[it]}`); float(d, ITEMS[it], '#ffe2a0', 2.1); d.item = null; S.tc.items++; S.tc.lastItem = it;
    return true;
  }
  function damageDog(d) {
    if (!alive(d) || d.invulT > 0) return false;
    if (d.shieldT > 0 && d.shieldHits > 0) { d.shieldHits = 0; d.shieldT = 0; fxRing(d, 0x9fe6ff, 3, 0.4, 1); float(d, 'เกราะกันได้!', '#9fe6ff'); return false; }
    if (d.charmT > 0) { d.charmT = 0; fxRing(d, 0xffd27a, 3, 0.4, 1); float(d, 'เครื่องรางกันได้!', '#ffd27a'); return false; }
    d.hp -= 1; d.chan = null; anim(d, 'hit', 0.45); fxBurst(d, 0xff5a6a, 12, 0.9, 3); emit('hurt', { d: d.idx, hp: Math.max(0, d.hp) }); S.ghost.stats.hits++; S.tc.hurt++;
    if (S.tut && d.hp <= 0) d.hp = 1;
    if (d.hp <= 0) {
      d.hp = 0; S.ghost.stats.downs++;
      if (!d.downOnce) { d.state = 'down'; d.downOnce = true; d.downT = CFG.DOWN_WAIT; d.revProg = 0; feed(`${nm(d)} ล้ม! เหลือเวลารอช่วย 30 วิ`); if (d.ctl === 'bot') botChat(d, 'มาช่วยหน่อย!'); }
      else { d.state = 'out'; feed(`${nm(d)} ออกจากรอบ`); }
    }
    return true;
  }
  function reviveDog(d, by) {
    d.state = 'alive'; d.hp = 1; d.invulT = 3; d.downT = 0; d.revProg = 0; anim(d, 'revive', 0.5);
    fxBurst(d, 0x8dffb0, 22, 1, 3); sfx('chime', d); float(d, 'ฟื้นแล้ว!', '#8dffb0'); S.tc.revived++;
    if (by && by !== d) { by.stats.revives++; feed(`${nm(by)} ช่วย ${nm(d)} สำเร็จ`); } else feed(`${nm(d)} ฟื้นตัวเองสำเร็จ`);
  }
  const ctxTarget = (d) => ctxTargetFor(d, S.dogs, S.seals, S.chests);
  function channel(d, tgt, dt) {
    if (!tgt) { d.chan = null; return false; }
    d.chan = tgt;
    if (tgt.kind === 'seal') {
      const s = tgt.obj;
      if (s.n >= 1 && !d.coop && s.occ !== d.idx) { d.coop = true; float(s, `ช่วยกันเปิด ×${s.n + 1}`, '#ffd27a', 2.6); }
      s.occ = s.occ ?? d.idx;
      const add = dt / S.sealTime * (ROLES[d.role].id === 'mystic' ? 1.25 : 1);
      s.progress = Math.min(1, s.progress + add); d.stats.seal += add;
      if (s.progress >= 1) {
        s.open = true; s.occ = null; d.chan = null;
        fxBurst(s, 0xffd27a, 40, 1.5, 6); fxRing(s, 0xffd27a, 10, 0.9, 0.5); sfx('chime', s); emit('sealOpen', { s: s.i });
        const n = S.seals.filter((x) => x.open).length;
        feed(`จุดอาคม ${s.i + 1} (${SEAL_ZONES[s.i]}) ฟื้นพลังแล้ว · ${n}/3`);
        if (n === 3) enterFight(); else banner(`ฟื้นพลังอาคม ${n} / 3`, 1.6);
      }
    } else if (tgt.kind === 'revive') {
      const o = tgt.obj; o.revProg += dt / CFG.REVIVE;
      if (o.revProg >= 1) { reviveDog(o, d); d.chan = null; }
    } else if (tgt.kind === 'chest') {
      const c = tgt.obj; d.chestProg += dt / CFG.CHEST;
      if (d.chestProg >= 1) { d.chestProg = 0; d.chan = null; openChest(d, c); }
    }
    return true;
  }
  function openChest(d, c) {
    c.lid = true;
    if (!d.item) { d.item = c.item; c.item = null; c.opened = true; feed(`${nm(d)} ได้${ITEMS[d.item]}`); return; }
    if (d.ctl === 'bot') return;
    emit('loot', { d: d.idx, c: S.chests.indexOf(c), item: c.item, have: d.item });
  }
  function lootAnswer(d, ci, swap) {
    const c = S.chests[ci]; if (!c || !swap || c.opened || !c.item || dist(c, d) > 3) return;
    const old = d.item; d.item = c.item; c.item = old; feed(`${nm(d)} สลับเป็น${ITEMS[d.item]}`);
  }
  function enterFight() {
    S.phase = 'fight'; banner('พลังอาคมกลับคืน! หมาวัดปราบผีได้แล้ว', 3); sfx('big');
    const g = S.ghost; g.stunT = 1.5; g.antiPending = false; g.antiT = 0;
    fxBurst(g, 0xb48cff, 60, 1.6, 8); fxRing(g, 0xb48cff, 14, 1, 1);
    for (const d of S.dogs) if (d.ctl === 'bot' && d.item === 'bell') useItem(d);
  }

  // ---- movement (host-simulated entities)
  function moveDog(d, dir, mag, dt) {
    let sp = 0;
    if (d.dodgeT > 0) { d.dodgeT -= dt; d.x += d.dodgeDir.x * 14 * dt; d.z += d.dodgeDir.z * 14 * dt; sp = 6; }
    else if (dir) {
      const max = speedOf(d); sp = max * (mag > 0.8 ? 1 : 0.65 * Math.min(1, mag / 0.8));
      d.x += dir.x * sp * dt; d.z += dir.z * sp * dt; d.h = angLerp(d.h, Math.atan2(dir.x, dir.z), 1 - Math.exp(-dt * 12));
    }
    resolve(d, 0.42);
    for (const o of S.dogs) if (o !== d && o.state !== 'out') { const k = dist(o, d); if (k < 0.8 && k > 1e-4) { d.x += (d.x - o.x) / k * (0.8 - k) * 0.5; d.z += (d.z - o.z) / k * (0.8 - k) * 0.5; } }
    d.sp = sp;
  }
  function tickTimers(d, dt) {
    for (const k in d.cd) d.cd[k] = Math.max(0, d.cd[k] - dt);
    for (const k of ['slowT', 'invulT', 'shieldT', 'charmT', 'boostT']) d[k] = Math.max(0, d[k] - dt);
    d.ai.chatT = Math.max(0, d.ai.chatT - dt); d.ai.followT = Math.max(0, d.ai.followT - dt);
    if (d.pendingHit != null) { d.pendingHit -= dt; if (d.pendingHit <= 0) { d.pendingHit = null; resolveAttack(d); } }
  }
  // edge-triggered counters from an input record
  function pressed(e, inp, key) {
    if (!inp || !inp.n) return false;
    if (!e.prev) e.prev = { ...inp.n };
    const v = inp.n[key] || 0, was = e.prev[key] || 0;
    if (v > was) { e.prev[key] = v; return true; }
    if (v < was) e.prev[key] = v;
    return false;
  }
  function handleChat(e, inp, isDog) {
    if (!inp?.chat || !inp.chat.n) return;
    if (!e.prevChat) e.prevChat = inp.chat.n;
    if (inp.chat.n <= e.prevChat) return; e.prevChat = inp.chat.n;
    const msg = CHATS[inp.chat.m] || ''; if (!msg || !isDog) return;
    feed(`${nm(e)}: ${msg}${msg === 'กำลังฟื้นพลังอาคม' && e.chan?.kind === 'seal' ? ` (${SEAL_ZONES[e.chan.obj.i]})` : ''}`);
    if (msg === 'มาช่วยหน่อย!' || msg === 'มารวมตัวกัน') {
      const bots = S.dogs.filter((b) => b.ctl === 'bot' && alive(b)).sort((a, b) => dist(a, e) - dist(b, e));
      bots.slice(0, msg === 'มารวมตัวกัน' ? 4 : 1).forEach((b) => { b.ai.followT = 10; b.ai.followId = e.idx; feed(`${nm(b)}: กำลังไป!`); });
    }
  }
  function updateHumanDog(d, dt) {
    const inp = S.inputs[d.id];
    if (inp && inp.loot && inp.loot.n && inp.loot.n !== d.prevLoot) { d.prevLoot = inp.loot.n; lootAnswer(d, inp.loot.c, inp.loot.swap); }
    handleChat(d, inp, true);
    if (d.state === 'down') {
      if (ROLES[d.role].id === 'nurse' && !d.selfRevUsed && inp?.selfRev) { d.revProg += dt / CFG.SELF_REV; if (d.revProg >= 1) { d.selfRevUsed = true; reviveDog(d, d); } }
      return;
    }
    if (!alive(d)) return;
    if (pressed(d, inp, 'atk')) doAttack(d);
    if (pressed(d, inp, 'bark')) doBark(d);
    if (pressed(d, inp, 'dodge')) doDodge(d, inp.dd);
    if (pressed(d, inp, 'skill')) doSkill(d);
    if (pressed(d, inp, 'item')) useItem(d);
    const moving = inp && inp.mag > 0.12;
    if (moving && d.chan) { d.chan = null; d.coop = false; }
    if (inp?.hold && !moving) channel(d, ctxTarget(d), dt); else if (!inp?.hold) { d.chan = null; d.coop = false; d.chestProg = 0; }
    if (d.ctl === 'remote') {
      if (inp && inp.px != null) { d.x = inp.px; d.z = inp.pz; d.h = inp.h; d.sp = d.chan ? 0 : inp.sp; }
    } else moveDog(d, d.chan || !moving ? null : { x: inp.mx, z: inp.mz }, moving ? inp.mag : 0, dt);
  }

  // ---- bots
  function followPath(d, goal, dt, stopAt = 0.5) {
    const ai = d.ai; ai.pathT -= dt;
    if (!ai.goal || dist(ai.goal, goal) > 1.5 || ai.pathT <= 0 || !ai.path.length) { ai.goal = { x: goal.x, z: goal.z }; ai.path = findPath(d, goal); ai.pathT = 0.7 + Math.random() * 0.3; }
    while (ai.path.length && dist(ai.path[0], d) < 0.6) ai.path.shift();
    if (dist(goal, d) <= stopAt) return null;
    const wp = ai.path[0] || goal, dx = wp.x - d.x, dz = wp.z - d.z, l = Math.hypot(dx, dz) || 1;
    return { x: dx / l, z: dz / l, mag: 1 };
  }
  function fleePoint(d) {
    const g = S.ghost; let best = null, bs = -1e9;
    for (const p of [...SPAWNS, ...CHEST_SPOTS]) {
      const pt = { x: p[0], z: p[1] };
      const s = dist(pt, g) * 1.2 - dist(pt, d) * 0.6 - (((pt.x - d.x) * (g.x - d.x) + (pt.z - d.z) * (g.z - d.z)) > 0 ? 40 : 0);
      if (s > bs) { bs = s; best = pt; }
    }
    return best;
  }
  function updateBot(d, dt) {
    const ai = d.ai, g = S.ghost;
    if (d.state === 'down') {
      if (ROLES[d.role].id === 'nurse' && !d.selfRevUsed && d.downT < CFG.DOWN_WAIT - 2) { d.revProg += dt / CFG.SELF_REV; if (d.revProg >= 1) { d.selfRevUsed = true; reviveDog(d, d); } }
      return;
    }
    if (!alive(d)) return;
    const gd = g.dead ? 99 : dist(d, g);
    const hunted = !g.dead && g.target === d && gd < 9 || (!g.dead && g.ctl !== 'bot' && gd < 6);
    const role = ROLES[d.role].id;
    if (!g.dead && gd < 3 && (g.windT > 0 || g.dashT > 0)) {
      if (d.cd.dodge <= 0 && Math.random() < 0.6) doDodge(d, Math.atan2(d.x - g.x, d.z - g.z) + rnd(-0.8, 0.8));
      else if (d.cd.bark <= 0) doBark(d);
    }
    if (hunted && gd < 5) {
      if (d.item === 'charm' || d.item === 'yan') useItem(d);
      if (['soldier', 'runner', 'mystic'].includes(role)) doSkill(d);
      if (d.cd.bark <= 0 && gd < 3.5 && S.phase === 'hunt') doBark(d);
    }
    if (role === 'nurse' && d.cd.skill <= 0 && S.dogs.some((o) => alive(o) && o.hp < o.maxHp && dist(o, d) < 4.5)) doSkill(d);
    if (d.hp === 1 && d.item === 'water') useItem(d);
    if (role === 'detective' && d.cd.skill <= 0 && gd < 14) doSkill(d);
    if (gd < 12 && !g.dead && Math.random() < dt * 0.15) botChat(d, 'ผีอยู่ตรงนี้!');

    let dir = null, want = null;
    const downed = S.dogs.filter((o) => o !== d && o.state === 'down').sort((a, b) => dist(a, d) - dist(b, d))[0];
    const tryChan = (kind) => { const t = ctxTarget(d); return t && t.kind === kind ? t : null; };
    if (S.phase === 'hunt') {
      const leader = ai.followT > 0 ? S.dogs[ai.followId] : null;
      if (hunted && gd < 7.5) dir = followPath(d, fleePoint(d), dt, 0.3);
      else if (downed && dist(downed, g) > 7) { want = tryChan('revive'); if (!want) dir = followPath(d, downed, dt, 1.2); }
      else if (leader && alive(leader)) dir = followPath(d, leader, dt, 2);
      else {
        if (!d.item) {
          const c = S.chests.filter((c2) => !c2.opened).sort((a, b) => dist(a, d) - dist(b, d))[0];
          if (c && dist(c, d) < 9) { want = tryChan('chest'); if (!want) dir = followPath(d, c, dt, 1.0); }
        }
        if (!want && !dir) {
          const pen = (x) => dist(x, d) + (dist(x, g) < 7 ? 30 : 0) + (x.occ != null && x.occ !== d.idx ? 6 : 0);
          const s = S.seals.filter((x) => !x.open).sort((a, b) => pen(a) - pen(b))[0];
          if (s) {
            if (dist(s, d) < 2.0) { want = { kind: 'seal', obj: s }; if (Math.random() < dt * 0.1) botChat(d, `กำลังฟื้นพลังอาคม (${SEAL_ZONES[s.i]})`); }
            else dir = followPath(d, s, dt, 1.6);
          } else { const o = S.seals.find((x) => !x.open); if (o) dir = followPath(d, { x: o.x + 3, z: o.z + 2 }, dt, 1.5); }
        }
      }
    } else if (S.phase === 'fight' && !g.dead) {
      if (downed && dist(downed, g) > 5) { want = tryChan('revive'); if (!want) dir = followPath(d, downed, dt, 1.2); }
      else {
        if ((role === 'fighter' || role === 'mystic') && gd < 2.6) doSkill(d);
        if (role === 'soldier' && gd < 4) doSkill(d);
        if (role === 'runner' && gd > 8) doSkill(d);
        if (gd > CFG.DOG_RANGE - 0.1) dir = followPath(d, g, dt, CFG.DOG_RANGE - 0.2);
        else { d.h = angLerp(d.h, Math.atan2(g.x - d.x, g.z - d.z), 0.3); doAttack(d); }
        if (dir && gd < 4) { const side = (d.idx % 2 ? 1 : -1) * 0.5; dir = { x: dir.x - dir.z * side, z: dir.z + dir.x * side, mag: 1 }; const l = Math.hypot(dir.x, dir.z); dir.x /= l; dir.z /= l; }
      }
    }
    if (want && !dir) channel(d, want, dt); else { if (d.chan?.kind === 'seal') d.chan.obj.occ = null; d.chan = null; d.chestProg = 0; }
    ai.stuckT += dt;
    if (ai.stuckT > 1.2) { if (dir && Math.hypot(d.x - ai.lastX, d.z - ai.lastZ) < 0.4) { ai.path = []; ai.pathT = 0; d.x += rnd(-0.5, 0.5); d.z += rnd(-0.5, 0.5); } ai.lastX = d.x; ai.lastZ = d.z; ai.stuckT = 0; }
    moveDog(d, d.chan ? null : dir, dir ? dir.mag : 0, dt);
  }

  // ---- ghost
  function ghostStrike(g) {
    anim(g, 'strike', 0.3); g.cd.atk = CFG.G_ATK_CD;
    const fx = Math.sin(g.h), fz = Math.cos(g.h);
    const victims = S.dogs.filter((d) => { if (!alive(d)) return false; const k = dist(d, g); const dot = ((d.x - g.x) * fx + (d.z - g.z) * fz) / (k || 1); return k < CFG.G_RANGE + 0.35 && dot > 0.1; });
    let hit = false;
    for (const v of victims) if (damageDog(v)) { hit = true; if (v.ctl !== 'remote') { const k = dist(v, g) || 1; v.x += (v.x - g.x) / k * 1.2; v.z += (v.z - g.z) / k * 1.2; resolve(v, 0.42); } }
    if (hit) { g.lastHitT = S.t; g.targetT = 0; sfx('bite', g); } else sfx('whoosh', g);
  }
  function ghostScream(g) {
    g.cd.scream = CFG.SCREAM_CD; anim(g, 'scream', 0.9); sfx('scream', g); fxRing(g, 0xb48cff, 18, 0.9, 1);
    for (const d of S.dogs) if (alive(d) && dist(d, g) < 9) { d.slowT = 3; if (d.chan?.kind === 'seal') d.chan.obj.occ = null; d.chan = null; emit('slow', { d: d.idx }); float(d, 'ช้าลง!', '#9fc8ff', 1.7); }
  }
  function startDash(g, a) {
    g.cd.dash = CFG.DASH_CD; g.dashT = 0.5; g.dashHit = false; g.dashDir = { x: Math.sin(a), z: Math.cos(a) }; g.h = a;
    anim(g, 'dash', 0.5); fxRing(g, 0xb48cff, 4, 0.4, 1); sfx('whoosh', g);
  }
  function ghostTimers(g, dt) {
    for (const k in g.cd) g.cd[k] = Math.max(0, g.cd[k] - dt);
    g.antiT = Math.max(0, g.antiT - dt);
    if (g.stunT > 0) { g.stunT -= dt; if (g.stunT <= 0 && g.antiPending) { g.antiPending = false; g.antiT = CFG.ANTI; } }
  }
  function dashContact(g) {
    if (g.dashHit) return;
    for (const d of S.dogs) if (alive(d) && dist(d, g) < 1.4) { if (damageDog(d) || d.invulT > 0) { g.dashHit = true; sfx('bite', g); } break; }
  }
  function updateHumanGhost(g, dt) {
    const inp = S.inputs[g.id];
    handleChat(g, inp, false);
    if (g.dead) return;
    if (g.stunT > 0) { g.sp = 0; if (g.ctl === 'remote' && inp?.px != null) { /* frozen: ignore client motion */ } return; }
    if (g.windT > 0) { g.windT -= dt; if (g.windT <= 0) ghostStrike(g); }
    else if (pressed(g, inp, 'atk') && g.cd.atk <= 0) { g.windT = CFG.HUMAN_WINDUP; anim(g, 'windup', CFG.HUMAN_WINDUP); sfx('windup', g); }
    if (pressed(g, inp, 'skill') && g.cd.dash <= 0 && g.windT <= 0) startDash(g, inp.mag > 0.12 ? Math.atan2(inp.mx, inp.mz) : g.h);
    if (pressed(g, inp, 'bark') && g.cd.scream <= 0) ghostScream(g);
    if (g.dashT > 0) {
      g.dashT -= dt;
      if (g.ctl !== 'remote') { g.x += g.dashDir.x * 15 * dt; g.z += g.dashDir.z * 15 * dt; resolve(g, 0.7); g.sp = 15; }
    }
    if (g.ctl === 'remote') { if (inp && inp.px != null) { g.x = inp.px; g.z = inp.pz; g.h = inp.h; g.sp = inp.sp; } }
    else if (g.dashT <= 0 && g.windT <= 0) {
      const moving = inp && inp.mag > 0.12, sp = CFG.RUN * CFG.GHOST_K * (moving && inp.mag > 0.8 ? 1 : 0.65);
      if (moving) { g.x += inp.mx * sp * dt; g.z += inp.mz * sp * dt; g.h = angLerp(g.h, Math.atan2(inp.mx, inp.mz), 1 - Math.exp(-dt * 10)); }
      resolve(g, 0.7); g.sp = moving ? sp : 0;
    } else if (g.windT > 0) g.sp = 0;
    if (g.dashT > 0) dashContact(g);
    // lure stat: closest dog within 9m counts as being chased
    const near = S.dogs.filter(alive).sort((a, b) => dist(a, g) - dist(b, g))[0];
    if (near && dist(near, g) < 9) near.stats.lure += dt;
  }
  function updateBotGhost(g, dt) {
    if (g.dead) { g.sp = 0; return; }
    if (g.stunT > 0) { g.sp = 0; return; }
    const live = S.dogs.filter(alive);
    g.thinkT -= dt;
    if (g.thinkT <= 0) {
      g.thinkT = P.think; let best = null, bs = 1e9;
      for (const d of live) {
        const k = dist(d, g);
        const sensed = k < 7 || (k < P.sense && los(g, d)) || (d.chan?.kind === 'seal' && k < 26) || S.revealT > 0;
        if (!sensed) continue;
        const tired = d === g.target && g.targetT > 9 ? 18 : 0;
        const s = k - (d.chan ? 14 : 0) - (d.hp === 1 ? 2 : 0) - (d === g.target ? 3 : 0) + (d.invulT > 0 ? 8 : 0) + tired;
        if (s < bs) { bs = s; best = d; }
      }
      if (best !== g.target) g.targetT = 0;
      g.target = best;
    }
    if (g.target && !alive(g.target)) g.target = null;
    if (g.target) { g.targetT += dt; g.target.stats.lure += dt; }
    if (g.dashT > 0) { g.dashT -= dt; g.x += g.dashDir.x * 15 * dt; g.z += g.dashDir.z * 15 * dt; resolve(g, 0.7); g.sp = 15; dashContact(g); return; }
    if (g.windT > 0) {
      g.windT -= dt; g.sp = 0;
      if (g.target) g.h = angLerp(g.h, Math.atan2(g.target.x - g.x, g.target.z - g.z), dt * 5);
      if (g.windT <= 0) ghostStrike(g);
      return;
    }
    const near = live.filter((d) => dist(d, g) < 9);
    if (g.cd.scream <= 0 && (near.length >= 2 || near.some((d) => d.chan))) { ghostScream(g); return; }
    let dir = null;
    const toward = (pt) => { g.pathT -= dt; if (g.pathT <= 0 || !g.path.length) { g.path = findPath(g, pt); g.pathT = 0.45; } while (g.path.length && dist(g.path[0], g) < 0.7) g.path.shift(); const wp = g.path[0] || pt, l = dist(wp, g) || 1; return { x: (wp.x - g.x) / l, z: (wp.z - g.z) / l }; };
    if (g.target) {
      const t = g.target, k = dist(t, g), see = los(g, t);
      if (k < CFG.G_RANGE && g.cd.atk <= 0) { g.windT = P.windup; anim(g, 'windup', P.windup); sfx('windup', g); return; }
      if (see && k > 4.5 && k < 11 && g.cd.dash <= 0 && Math.random() < P.dashChance * dt * 3) { startDash(g, Math.atan2(t.x - g.x, t.z - g.z)); return; }
      dir = see && k < 6 ? { x: (t.x - g.x) / k, z: (t.z - g.z) / k } : toward(t);
    } else {
      const downedDog = S.dogs.find((d) => d.state === 'down');
      if (downedDog && !g.camp) { g.patrol = { x: downedDog.x + rnd(-2.5, 2.5), z: downedDog.z + rnd(-2.5, 2.5) }; g.camp = true; g.path = []; }
      if (!downedDog) g.camp = false;
      const hot = S.seals.filter((s) => !s.open).sort((a, b) => b.progress - a.progress)[0];
      if (!g.camp && (!g.patrol || dist(g.patrol, g) < 2)) { g.patrol = hot && Math.random() < 0.6 ? { x: hot.x + rnd(-3, 3), z: hot.z + rnd(-3, 3) } : (() => { const s = pick(SPAWNS); return { x: s[0], z: s[1] }; })(); g.path = []; }
      if (g.camp && dist(g.patrol, g) < 1.5) { g.sp = 0; g.camp = false; return; }
      dir = toward(g.patrol);
    }
    const sp = CFG.RUN * CFG.GHOST_K * (g.target ? 1 : 0.6);
    if (dir) { g.x += dir.x * sp * dt; g.z += dir.z * sp * dt; g.h = angLerp(g.h, Math.atan2(dir.x, dir.z), 1 - Math.exp(-dt * 8)); }
    resolve(g, 0.7); g.sp = dir ? sp : 0;
  }

  function checkEnd() {
    const g = S.ghost;
    if (S.tut) { if (g.hp <= 0 && !g.dead) { g.dead = true; anim(g, 'die', 1); fxBurst(g, 0xd7b8ff, 80, 1.6, 9); sfx('big'); } return; }
    if (g.hp <= 0 && !g.dead) { g.dead = true; anim(g, 'die', 1); fxBurst(g, 0xd7b8ff, 80, 1.6, 9); fxRing(g, 0xffd27a, 20, 1.2, 1); sfx('big'); finish(true, '', 1.8); return; }
    if (S.time <= 0) { finish(false, 'หมดเวลา', 0); return; }
    const anyAlive = S.dogs.some(alive);
    const pendingSelf = S.dogs.some((d) => d.state === 'down' && ROLES[d.role].id === 'nurse' && !d.selfRevUsed);
    if (!anyAlive && !pendingSelf) finish(false, 'ไม่เหลือหมาที่เล่นต่อได้', 1.2);
  }
  function finish(dogsWin, why, delay) {
    S.ended = true; S.endDelay = delay;
    S.result = { dogsWin, why, used: CFG.MATCH - Math.max(0, S.time), ghostHp: S.ghost.hp, seals: S.seals.filter((s) => s.open).length,
      dogs: S.dogs.map((d) => ({ name: d.name, ...d.stats })), ghost: { ...S.ghost.stats } };
  }

  // ---- public
  S.step = (dt) => {
    S.t += dt;
    if (S.ended) { if (S.endDelay > 0) { S.endDelay -= dt; if (S.endDelay <= 0) emit('end', {}); } return; }
    if (S.phase === 'prep') { S.prepT -= dt; if (S.prepT <= 0) { S.phase = 'hunt'; banner('The Hunt · ฟื้นพลังอาคมให้ครบ 3 จุด'); } return; }
    S.time -= dt; S.revealT = Math.max(0, S.revealT - dt);
    for (const d of S.dogs) {
      tickTimers(d, dt);
      if (d.state === 'down') { d.downT -= dt; if (d.downT <= 0) { d.state = 'out'; feed(`${nm(d)} ออกจากรอบ`); } }
      // a remote human who stopped sending for 6s is handed to a bot
      if (d.ctl === 'remote' && S.t - (d.lastIn || 0) > 6 && S.t > 8) { d.ctl = 'bot'; feed(`${nm(d)} หลุดการเชื่อมต่อ · Bot เล่นแทน`); }
      if (d.ctl === 'bot') updateBot(d, dt); else updateHumanDog(d, dt);
    }
    const g = S.ghost;
    ghostTimers(g, dt);
    if (g.ctl === 'remote' && S.t - (g.lastIn || 0) > 6 && S.t > 8) { g.ctl = 'bot'; feed('ผู้เล่นฝั่งผีหลุด · AI เล่นแทน'); }
    if (g.ctl === 'bot') updateBotGhost(g, dt); else updateHumanGhost(g, dt);
    for (const s of S.seals) { const who = S.dogs.filter((o) => alive(o) && o.chan?.obj === s); s.n = who.length; s.occ = who.length ? who[0].idx : null; }
    checkEnd();
  };
  S.setInput = (id, inp) => {
    S.inputs[id] = inp;
    const e = S.dogs.find((d) => d.id === id) || (S.ghost.id === id ? S.ghost : null);
    if (e) e.lastIn = S.t;
  };
  // compact network snapshot
  const r2 = (v) => Math.round(v * 100) / 100;
  S.snapshot = () => ({
    t: r2(S.t), ph: S.phase, pt: r2(S.prepT), tm: r2(S.time), rv: r2(S.revealT), end: S.ended ? 1 : 0, res: S.result,
    d: S.dogs.map((d) => [r2(d.x), r2(d.z), r2(d.h), r2(d.sp), d.hp, d.state, d.chan ? d.chan.kind : '', r2(d.downT), r2(d.revProg), d.item || '',
      r2(d.cd.atk), r2(d.cd.bark), r2(d.cd.dodge), r2(d.cd.skill), d.an, d.ad, d.ac, d.slowT > 0 ? 1 : 0, d.boostT > 0 ? 1 : 0, d.selfRevUsed ? 1 : 0, r2(d.chestProg), d.ctl === 'bot' ? 1 : 0, (d.shieldT > 0 ? 1 : 0) | (d.charmT > 0 ? 2 : 0) | (d.invulT > 0 ? 4 : 0)]),
    g: [r2(S.ghost.x), r2(S.ghost.z), r2(S.ghost.h), r2(S.ghost.sp), r2(S.ghost.hp), r2(S.ghost.stunT), r2(S.ghost.dashT), r2(S.ghost.windT), S.ghost.dead ? 1 : 0,
      r2(S.ghost.cd.atk), r2(S.ghost.cd.dash), r2(S.ghost.cd.scream), S.ghost.an, S.ghost.ad, S.ghost.ac],
    s: S.seals.map((s) => [r2(s.progress), s.open ? 1 : 0, s.occ == null ? -1 : s.occ, s.n || 0]),
    c: S.chests.map((c) => [c.opened ? 1 : 0, c.lid ? 1 : 0]),
    ev: S.ev.slice(-25),
  });
  S.api = { damageDog, stunGhost, enterFight, reviveDog, anim, emit, feed, banner, float, sfx, fxRing, fxBurst };
  S.setup = () => ({ dogs: S.dogs.map((d) => ({ id: d.id, name: d.name, role: d.role })), ghost: { id: S.ghost.id, name: S.ghost.name }, chests: S.chests.map((c) => [c.x, c.z, r2(c.rot)]), diff });
  return S;
}
