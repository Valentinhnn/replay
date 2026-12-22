/* En direct : surveille le ballon pose, voit la frappe, puis analyse la seconde et demie qui suit.
   Aucun acces a la page : recoit des images, rend des evenements. Teste avec essais/lucarne/essai-direct.mjs */
import { Reperage, preparer, trouverTirs } from './but.js';
const AVANT = .5, APRES = 1.45; // secondes gardees autour de la frappe
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Veille {
  // reperes : { l, h, coins, ballon, largeurBut } ; pixels : la zone de travail de l'image ou ils ont ete touches
  constructor(reperes, pixels) {
    const g = this.g = preparer(reperes), m = this.modele = new Reperage(g, 30), b = this.ballon = m.apprendre(pixels); if (!b) return;
    this.repere = m.clarte(pixels); this.decalage = { x: 0, y: 0 }; this.poses = []; this.film = []; this.attente = []; this.etat = 'cherche'; this.clair = 0;
    this.sol = Math.max(g.coins[2].y, g.coins[3].y); this.portee = Math.max(.22 * g.lb, 5 * b.r); const q = this.portee + 3 * b.r, p = g.ballon;
    this.zone = { x0: p.x - q, x1: p.x + q, y0: Math.max(this.sol - 2 * b.r, p.y - q), y1: p.y + q };
  }
  image(t, pixels) { // rend les evenements : pret, frappe, annule, bouge
    const f = this.modele.clarte(pixels), ev = []; this.film.push({ t, f }); while (this.film[0].t < t - AVANT - .4) this.film.shift(); if (this.analyse) this.attente.push({ t, f });
    if (t - (this.vu ?? -9) < .045) return ev; this.vu = t; // surveiller une image sur deux suffit
    if (!this.analyse && t - (this.recale ?? -9) > .18) { this.recale = t; const m = this.modele; m.ref = this.repere; m.dernier = this.decalage; this.decalage = m.decaler(f); }
    const D = this.decalage, Z = this.zone, vues = this.modele.chercher(f, { x0: Z.x0 + D.x, x1: Z.x1 + D.x, y0: Z.y0 + D.y, y1: Z.y1 + D.y }), { r, s } = this.ballon;
    for (const c of vues) {
      c.x -= D.x; c.y -= D.y;
      if (c.y < this.sol + .3 * this.g.rb || d2(c, this.g.ballon) > this.portee || c.s < .5 * Math.max(s, this.clair)) continue;
      const p = this.poses.find((q) => d2(q, c) < Math.max(2.5, .22 * r)); if (p) { p.n++; p.fin = t; p.s += c.s; p.x += (c.x - p.x) / Math.min(p.n, 8); p.y += (c.y - p.y) / Math.min(p.n, 8); } else this.poses.push({ x: c.x, y: c.y, n: 1, vues: 0, s: c.s, debut: t, fin: t });
    }
    for (const p of this.poses) p.vues++; this.poses = this.poses.filter((p) => t - p.fin < .35);
    for (const p of this.poses) if (!p.pose && p.fin - p.debut > .9 && p.n > .8 * p.vues && p.s / p.n > .65 * Math.max(s, this.clair)) { p.pose = true; if (!this.clair && d2(p, this.g.ballon) < r) this.clair = p.s / p.n; }
    if (this.analyse) { const p = this.analyse.pose; if (p.fin > this.analyse.t0 + .02) { this.analyse = null; this.attente = []; this.etat = 'pret'; ev.push({ type: 'annule' }); } } // un pied cachait le ballon
    if (!this.analyse) {
      const parti = this.poses.find((p) => p.pose && t - p.fin > .09);
      if (parti) { this.demarrer(parti); ev.push({ type: 'frappe', t: parti.fin }); }
      else { const e = this.poses.some((p) => p.pose) ? 'pret' : 'cherche'; if (e !== this.etat) { this.etat = e; if (e === 'pret') ev.push({ type: 'pret' }); } }
      if (!parti && t - (this.controle ?? -9) > 1) { this.controle = t; if (this.verifier(f)) ev.push({ type: 'bouge' }); }
    }
    return ev;
  }
  demarrer(pose) {
    const m = this.modele, r = new Reperage(this.g, 30); Object.assign(r, { teinte: m.teinte, r0: m.r0, force: m.force, echelles: m.echelles, ref: this.repere, dernier: this.decalage, frappe: pose.fin, zone: { x0: this.zone.x0 + this.decalage.x, x1: this.zone.x1 + this.decalage.x, y0: this.zone.y0 + this.decalage.y, y1: this.zone.y1 + this.decalage.y } });
    this.etat = 'vol'; this.analyse = { t0: pose.fin, pose, r }; this.attente = this.film.filter((q) => q.t > pose.fin - AVANT);
  }
  // Une image d'analyse a la fois, pour ne pas bloquer la camera. Rend le resultat a la fin
  avancer() {
    const a = this.analyse; if (!a) return null; const q = this.attente.shift(); if (q && q.t < a.t0 + APRES) { a.r.ajouterClarte(q.t, q.f); return null; } if (!q) return null;
    const images = a.r.finir(); this.decalage = a.r.dernier ?? this.decalage; this.analyse = null; this.attente = []; this.etat = 'cherche';
    const l = images.length > 12 ? trouverTirs(images, this.g, { r0: this.ballon.r, force: this.ballon.s, pose: { x: a.pose.x, y: a.pose.y, n: a.pose.n, s: a.pose.s, fin: a.t0 } }) : [], tir = l.sort((x, y) => Math.abs(x.depart - a.t0) - Math.abs(y.depart - a.t0))[0];
    if (!tir || Math.abs(tir.depart - a.t0) > .5) return { type: 'rien', t: a.t0 }; const { detail, ...t } = tir; return { type: 'tir', tir: t };
  }
  get occupe() { return !!this.analyse && this.attente.length > 0; }
  // Le telephone a-t-il bouge ? On compare les coins du but, sans tenir compte de la lumiere
  verifier(f) {
    const { g } = this, { L, H } = g, q = Math.round(g.lb * .035), d = this.decalage, e = [];
    for (const c of g.coins) { let n = 0, a = 0, b = 0, aa = 0, bb = 0, ab = 0; for (let y = -q; y <= q; y += 2) for (let x = -q; x <= q; x += 2) { const u = Math.round(c.x) + x, v = Math.round(c.y) + y, U = u + Math.round(d.x), V = v + Math.round(d.y); if (u < 0 || v < 0 || u >= L || v >= H || U < 0 || V < 0 || U >= L || V >= H) continue; const i = this.repere[v * L + u], j = f[V * L + U]; n++; a += i; b += j; aa += i * i; bb += j * j; ab += i * j; } e.push(n ? (n * ab - a * b) / Math.sqrt(Math.max(1, (n * aa - a * a) * (n * bb - b * b))) : 1); }
    this.ressemblance = e; const perdu = e.filter((x) => x < .45).length >= 3; this.pertes = perdu ? (this.pertes ?? 0) + 1 : 0; return this.pertes === 3;
  }
}
