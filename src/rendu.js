// Le rendu facon tele, en 1080 x 1920
import { JAMBES } from './tir.js';
export const L = 1080, H = 1920;
const C = { pelouse: '#0f4a33', sombre: '#082a1e', craie: '#f5f8f0', jaune: '#ffd92e', orange: '#ff7a2f', fantome: '#8ad8ff' };
const CHIFFRES = '"Sofia Sans Extra Condensed Variable", "Arial Narrow", sans-serif', TEXTE = '"Sofia Sans Variable", system-ui, sans-serif';
const OS = [[11, 12], [23, 24], [11, 23], [12, 24], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32]];
const doux = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const ressort = (x) => x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(2, -9 * x) * Math.cos(x * 9);
const nb = (x, d = 0) => (+x.toFixed(d) + 0).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });

export class Replay {
  // d : { pellicule, poses, trace, rayon, cote, frappe, ralenti, mesures, conseils, fantome? }
  constructor(d) { Object.assign(this, d); this.monter(); this.cadrer(); }

  // Le film : elan a vitesse reelle, ralenti, arret sur la frappe, envol du ballon, bilan
  monter() {
    const { pellicule: f, frappe, ralenti: k } = this, r = (i) => (f.t(i) - f.t(frappe)) / k, ipsReel = f.ips * k;
    const a = Math.max(r(0), -1.5), z = Math.min(r(f.n - 1), 1), lent = Math.max(.12, Math.min(.5, 11 / ipsReel)), s = [];
    const ajouter = (type, r0, r1, v) => { if (type !== 'lecture' || r1 - r0 > .01) s.push({ type, r0, r1, duree: type === 'lecture' ? (r1 - r0) / v : v }); };
    ajouter('lecture', a, Math.max(a, -.22), 1); ajouter('lecture', Math.max(a, -.22), 0, lent); ajouter('gel', 0, 0, 3);
    ajouter('lecture', 0, Math.min(z, .16), lent); ajouter('lecture', Math.min(z, .16), z, .6); ajouter('bilan', z, z, 4.5);
    let t = 0; for (const x of s) { x.debut = t; t += x.duree; }
    this.montage = s; this.duree = t; this.debutBilan = s.at(-1).debut; this.debutGel = s.find((x) => x.type === 'gel').debut;
  }
  situer(t) {
    const s = this.montage.findLast((x) => t >= x.debut) ?? this.montage[0], x = Math.min(1, (t - s.debut) / s.duree), r = s.r0 + (s.r1 - s.r0) * x;
    return { s, x, dans: t - s.debut, r, i: s.type === 'gel' ? this.frappe : this.pellicule.indice(this.pellicule.t(this.frappe) + r * this.ralenti) };
  }
  // La camera suit le joueur, puis s'ouvre un peu vers le ballon
  cadrer() {
    const { pellicule: f, poses, trace, frappe, mesures } = this, n = f.n, ideal = mesures.corps / .5, haut = Math.min(f.h, Math.max(ideal, f.h * .32)), larg = haut * L / H;
    this.zoom = H / haut; this.vueL = larg; this.vueH = haut;
    const cx = [], cy = [];
    for (let i = 0; i < n; i++) {
      const p = poses[i].p, x = (p[23].x + p[24].x) / 2, y = (p[23].y + p[24].y) / 2, b = trace[i];
      const vers = b ? Math.max(-larg * .26, Math.min(larg * .26, (b.x - x) * .5)) : mesures.sens * larg * .12;
      cx.push(x + vers); cy.push(y + haut * .04);
    }
    const flou = (t) => { const k = Math.max(2, Math.round(f.ips * .18)); return t.map((_, i) => { let s = 0, w = 0; for (let j = -2 * k; j <= 2 * k; j++) { const g = Math.exp(-((j / k) ** 2)), q = t[Math.max(0, Math.min(n - 1, i + j))]; s += g * q; w += g; } return s / w; }); };
    const borne = (v, d, m) => m <= d ? m / 2 : Math.max(d / 2, Math.min(m - d / 2, v));
    this.cam = flou(cx).map((x, i) => ({ x: borne(x, larg, f.l), y: 0, i })); flou(cy).forEach((y, i) => { this.cam[i].y = borne(y, haut, f.h); });
  }
  vers(q, i) { const c = this.cam[i], z = this.zoom; return [(q.x - c.x) * z + L / 2, (q.y - c.y) * z + H / 2]; }

  async dessinerVraiment(c, t) { const { i } = this.situer(t); this.dessiner(c, t, await this.pellicule.image(i)); }
  // Pour l'apercu : renvoie faux si l'image n'est pas encore prete
  dessinerVite(c, t) { const b = this.pellicule.tout_de_suite(this.situer(t).i); if (b) this.dessiner(c, t, b); return !!b; }

  dessiner(c, t, image) {
    const { s, i, dans, r } = this.situer(t), k = this.cam[i], z = this.zoom;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = C.sombre; c.fillRect(0, 0, L, H);
    const pousse = s.type === 'gel' ? 1 + .05 * doux(dans / .5) : 1, [px, py] = this.trace[this.frappe] ? this.vers(this.trace[this.frappe], this.frappe) : [L / 2, H / 2];
    this.pousse = (q) => [px + (q[0] - px) * pousse, py + (q[1] - py) * pousse];
    c.save();
    if (pousse > 1) { c.translate(px, py); c.scale(pousse, pousse); c.translate(-px, -py); }
    c.imageSmoothingQuality = 'high';
    // Video moins haute que l'ecran : elle est centree sur un fond agrandi
    c.drawImage(image, L / 2 - k.x * z, H / 2 - k.y * z, this.pellicule.l * z, this.pellicule.h * z);
    const ombre = s.type === 'gel' ? .42 * doux(dans / .35) : s.type === 'bilan' ? 0 : .12;
    if (ombre) { c.globalAlpha = ombre; c.fillStyle = C.sombre; c.fillRect(-L, -H, 3 * L, 3 * H); c.globalAlpha = 1; }
    if (s.type !== 'bilan') {
      if (this.fantome) this.dessinerFantome(c, i, r);
      this.dessinerSillage(c, i); this.dessinerBallon(c, i, s, dans); this.dessinerCorps(c, this.poses[i].p, i);
      if (s.type === 'gel') this.dessinerAngles(c, dans);
    }
    c.restore();
    if (s.type === 'gel') this.dessinerEtiquettes(c, dans);
    if (s.type !== 'bilan' && r > 0 && this.mesures.vBallon) this.dessinerCompteur(c, r);
    if (s.type === 'bilan') this.dessinerBilan(c, dans);
    const flash = t - this.debutGel; if (flash > 0 && flash < .18) { c.globalAlpha = .55 * (1 - flash / .18); c.fillStyle = '#fff'; c.fillRect(0, 0, L, H); c.globalAlpha = 1; }
  }
  trait(c, pts, couleur, large, fond = true) {
    c.lineCap = c.lineJoin = 'round';
    for (const [col, w] of fond ? [['#06201799', large + 8], [couleur, large]] : [[couleur, large]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }
  }
  dessinerCorps(c, p, i, couleur, epais = 11) {
    const J = JAMBES[this.cote], frappe = new Set([J.hanche, J.genou, J.cheville, J.talon, J.pointe]), q = p.map((u) => this.vers(u, i));
    const jambe = OS.filter(([a, b]) => frappe.has(a) && frappe.has(b)), reste = OS.filter((o) => !jambe.includes(o));
    for (const [liste, col] of [[reste, couleur ?? C.craie], [jambe, couleur ?? C.jaune]]) {
      c.lineCap = 'round';
      for (const [tc, w] of couleur ? [[col, epais]] : [['#06201799', epais + 8], [col, epais]]) { c.strokeStyle = tc; c.lineWidth = w; c.beginPath(); for (const [a, b] of liste) { c.moveTo(...q[a]); c.lineTo(...q[b]); } c.stroke(); }
    }
    if (couleur) return;
    for (const k of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) { c.beginPath(); c.arc(...q[k], epais * .95, 0, 7); c.fillStyle = frappe.has(k) ? C.jaune : C.craie; c.fill(); c.lineWidth = 4; c.strokeStyle = C.sombre; c.stroke(); }
  }
  // Le chemin du pied qui frappe, en ruban qui s'affine
  dessinerSillage(c, i) {
    const J = JAMBES[this.cote], long = Math.max(4, Math.round(this.pellicule.ips * this.ralenti * .3)), a = Math.max(0, i - long);
    c.lineCap = 'round';
    for (let k = a + 1; k <= i; k++) {
      const u = (k - a) / (i - a), p = (j) => { let x = 0, y = 0, n = 0; const m = Math.min(3, i - j, j); for (let b = -m; b <= m; b++) { const q = this.poses[j + b].p[J.pointe]; x += q.x; y += q.y; n++; } return this.vers({ x: x / n, y: y / n }, i); };
      c.strokeStyle = C.jaune; c.globalAlpha = .75 * u * u; c.lineWidth = 4 + 26 * u; c.beginPath(); c.moveTo(...p(k - 1)); c.lineTo(...p(k)); c.stroke();
    }
    c.globalAlpha = 1;
  }
  dessinerBallon(c, i, s, dans) {
    const { trace, frappe } = this, R = this.rayon * this.zoom, b = trace[i];
    const pts = []; for (let k = frappe; k <= i; k++) if (trace[k]) pts.push(this.vers(trace[k], i));
    if (pts.length > 1) { this.trait(c, pts, C.orange, Math.max(8, R * .5)); let d = [-1e9, 0]; for (const [x, y] of pts) { if (Math.hypot(x - d[0], y - d[1]) < R * 1.6) continue; d = [x, y]; c.beginPath(); c.arc(x, y, Math.max(5, R * .28), 0, 7); c.fillStyle = C.craie; c.fill(); } }
    if (!b) return;
    const [x, y] = this.vers(b, i);
    c.beginPath(); c.arc(x, y, R * 1.35, 0, 7); c.lineWidth = 7; c.strokeStyle = C.orange; c.stroke();
    if (s.type === 'gel') for (const d of [0, .18]) { const u = (dans - d) / .7; if (u > 0 && u < 1) { c.globalAlpha = 1 - u; c.beginPath(); c.arc(x, y, R * (1.4 + 5 * doux(u)), 0, 7); c.lineWidth = 12 * (1 - u) + 2; c.strokeStyle = C.craie; c.stroke(); c.globalAlpha = 1; } }
  }
  // Un autre tir, aligne sur la frappe, les hanches et la taille
  dessinerFantome(c, i, r) {
    const g = this.fantome, base = this.poses[i].p, u = [(base[23].x + base[24].x) / 2, (base[23].y + base[24].y) / 2];
    let k = g.r.findIndex((x) => x >= r); if (k < 0) k = g.r.length - 1;
    if (r < g.r[0] - .05 || r > g.r.at(-1) + .05) return;
    const e = this.mesures.corps * (g.sens === this.mesures.sens ? 1 : -1), p = g.p[k].map(([x, y]) => ({ x: u[0] + x * e, y: u[1] + y * this.mesures.corps }));
    c.globalAlpha = .75; const cote = this.cote; this.cote = g.cote; this.dessinerCorps(c, p, i, C.fantome, 9); this.cote = cote; c.globalAlpha = 1;
  }
  dessinerAngles(c, dans) {
    const p = this.poses[this.frappe].p, A = JAMBES[this.cote === 'gauche' ? 'droite' : 'gauche'], v = (k) => this.vers(p[k], this.frappe), u = ressort((dans - .35) / .6);
    if (u <= 0) return;
    const arc = (o, a, b, col) => {
      const x = Math.atan2(a[1] - o[1], a[0] - o[0]); let y = Math.atan2(b[1] - o[1], b[0] - o[0]) - x; while (y > Math.PI) y -= 2 * Math.PI; while (y < -Math.PI) y += 2 * Math.PI;
      c.beginPath(); c.moveTo(...o); c.arc(o[0], o[1], 74 * u, x, x + y, y < 0); c.closePath(); c.fillStyle = col + '88'; c.fill(); c.lineWidth = 5; c.strokeStyle = col; c.stroke();
    };
    arc(v(A.genou), v(A.hanche), v(A.cheville), C.craie);
    const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], h = m(v(23), v(24)), e = m(v(11), v(12)), l = Math.hypot(e[0] - h[0], e[1] - h[1]) * 1.35;
    c.setLineDash([14, 14]); this.trait(c, [h, [h[0], h[1] - l * u]], C.craie, 5, false); c.setLineDash([]); this.trait(c, [h, [h[0] + (e[0] - h[0]) * 1.35 * u, h[1] + (e[1] - h[1]) * 1.35 * u]], C.jaune, 7, false);
  }
  // Etiquettes reliees au corps : deux au-dessus du joueur, une en dessous, pour ne rien cacher
  dessinerEtiquettes(c, dans) {
    const { mesures: m, frappe } = this, p = this.poses[frappe].p, A = JAMBES[this.cote === 'gauche' ? 'droite' : 'gauche'], J = JAMBES[this.cote], v = (k) => this.pousse(this.vers(p[k], frappe)), mi = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const ys = p.map((_, k) => v(k)[1]), h = 190, haut = Math.max(110, Math.min(...ys) - h - 130), bas = Math.min(H - h - 150, Math.max(...ys) + 90), avant = m.sens > 0;
    const liste = [
      { nom: 'Buste', val: `${nb(Math.abs(m.buste))}°`, plus: m.buste < -2 ? 'en arrière' : m.buste > 2 ? 'en avant' : 'droit', o: mi(v(11), v(12)), y: haut, droite: !avant },
      { nom: 'Pied', val: nb(m.vPied), plus: 'km/h', o: v(J.pointe), y: haut, droite: avant },
      { nom: "Genou d'appui", val: `${nb(m.genouAppui)}°`, plus: 'de flexion', o: v(A.genou), y: bas, droite: !avant },
    ];
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    liste.forEach((e, k) => {
      const u = ressort((dans - .5 - k * .16) / .7), a = doux((dans - .5 - k * .16) / .2); if (a <= 0) return;
      c.font = `800 128px ${CHIFFRES}`; const w = c.measureText(e.val).width; c.font = `600 38px ${TEXTE}`; const larg = Math.max(w + c.measureText(e.plus).width + 66, c.measureText(e.nom).width + 56);
      const x = e.droite ? L - 56 - larg : 56, y = e.y + (e.y === bas ? 50 : -50) * (1 - u), dessus = e.o[1] > y, d = [Math.max(x + 40, Math.min(x + larg - 40, e.o[0])), dessus ? y + h : y], f = [d[0] + (e.o[0] - d[0]) * u, d[1] + (e.o[1] - d[1]) * u];
      c.globalAlpha = a; this.trait(c, [d, f], C.craie, 5); c.beginPath(); c.arc(...f, 12, 0, 7); c.fillStyle = C.craie; c.fill();
      c.fillStyle = C.pelouse; c.beginPath(); c.roundRect(x, y, larg, h, 10); c.fill(); c.lineWidth = 4; c.strokeStyle = C.craie; c.stroke();
      c.fillStyle = C.craie; c.font = `600 38px ${TEXTE}`; c.fillText(e.nom, x + 26, y + 54); c.fillText(e.plus, x + 40 + w, y + 162);
      c.font = `800 128px ${CHIFFRES}`; c.fillStyle = C.jaune; c.fillText(e.val, x + 24, y + 164); c.globalAlpha = 1;
    });
  }
  dessinerCompteur(c, r) {
    const v = this.mesures.vBallon * doux(r / .1), a = doux(r / .05);
    c.globalAlpha = a; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillStyle = C.pelouse; c.beginPath(); c.roundRect(56, H - 400, 560, 250, 10); c.fill(); c.lineWidth = 4; c.strokeStyle = C.craie; c.stroke();
    c.font = `800 250px ${CHIFFRES}`; c.fillStyle = C.jaune; const s = nb(v); c.fillText(s, 86, H - 188); const w = c.measureText(s).width;
    c.font = `700 58px ${TEXTE}`; c.fillStyle = C.craie; c.fillText('km/h', 108 + w, H - 192); c.globalAlpha = 1;
  }
  dessinerBilan(c, dans) {
    const { mesures: m, conseils } = this, u = doux(dans / .45);
    // Un terrain vu de haut, qui glisse par-dessus l'image
    c.save(); c.translate(0, H * (1 - u)); c.fillStyle = C.pelouse; c.fillRect(0, 0, L, H);
    c.fillStyle = '#ffffff08'; for (let k = 0; k < 8; k += 2) c.fillRect(0, k * H / 8, L, H / 8);
    c.strokeStyle = '#f5f8f055'; c.lineWidth = 7; c.beginPath(); c.moveTo(0, 860); c.lineTo(L, 860); c.stroke(); c.beginPath(); c.arc(L / 2, 860, 300, 0, 7); c.stroke();
    const w = (x) => { const k = doux((dans - .35) / .9); return x * k; }, principal = m.vBallon ?? m.vPied;
    c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = C.craie; c.font = `700 62px ${TEXTE}`; c.fillText(m.vBallon ? 'Vitesse du ballon' : 'Vitesse du pied', 80, 250);
    c.fillStyle = C.jaune; let t = 640; const s = nb(w(principal)), f = nb(principal); do { c.font = `800 ${t}px ${CHIFFRES}`; t -= 20; } while (c.measureText(f).width > 720); c.fillText(s, 66, 720);
    const lw = c.measureText(f).width; c.fillStyle = C.craie; c.font = `700 84px ${TEXTE}`; c.fillText('km/h', 92 + lw, 712);
    const cases = [m.vBallon && ['Pied', nb(m.vPied), 'km/h'], m.depart !== null && ['Départ', nb(m.depart), '°'], ['Armé', nb(m.arme), '°'], !m.vBallon && ["Appui", nb(m.genouAppui), '°']].filter(Boolean).slice(0, 3);
    cases.forEach(([nom, val, un], k) => {
      const a = doux((dans - .7 - k * .12) / .3), x = 80 + k * 320; c.globalAlpha = a;
      c.fillStyle = C.craie; c.font = `600 42px ${TEXTE}`; c.fillText(nom, x, 990); c.font = `800 170px ${CHIFFRES}`; c.fillText(val, x - 4, 1140); const vw = c.measureText(val).width; c.font = `700 ${un === '°' ? 90 : 38}px ${TEXTE}`; c.fillText(un, x + vw + 6, un === '°' ? 1095 : 1138);
    });
    // Le conseil principal, comme un carton
    const co = conseils[0], a = ressort((dans - 1.15) / .7);
    if (co && a > 0) {
      c.globalAlpha = Math.min(1, a * 1.5); c.save(); c.translate(80, 1270 + 60 * (1 - a)); c.fillStyle = co.bien ? C.craie : C.jaune; c.beginPath(); c.roundRect(0, 0, L - 160, 460, 14); c.fill();
      c.fillStyle = C.sombre; c.font = `800 104px ${CHIFFRES}`; c.fillText(co.titre, 48, 126); c.font = `500 45px ${TEXTE}`;
      let y = 210, ligne = ''; for (const mot of co.texte.split(' ')) { const e = ligne ? ligne + ' ' + mot : mot; if (c.measureText(e).width > L - 256) { c.fillText(ligne, 48, y); y += 60; ligne = mot; } else ligne = e; } c.fillText(ligne, 48, y); c.restore();
    }
    c.restore(); c.globalAlpha = 1;
  }
}
export const chargerPolices = () => Promise.all([`800 100px ${CHIFFRES}`, `600 40px ${TEXTE}`, `500 40px ${TEXTE}`, `700 40px ${TEXTE}`].map((f) => document.fonts.load(f, 'éà°0'))).catch(() => {});
