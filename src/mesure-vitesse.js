// Du suivi d'un objet a sa vitesse
import { SuiviObjet } from './suivi-objet.js';

/* Mouvement de la camera entre images voisines : de petits morceaux du decor sont retrouves d'une image
   a l'autre, l'objet suivi etant ignore. Renvoie le decalage cumule du decor, en pixels de la pellicule */
export async function suivreDecor(p, trace, boite, suivi = () => {}) {
  const e = Math.min(1, 480 / Math.max(p.l, p.h)), l = Math.round(p.l * e), h = Math.round(p.h * e), toile = new OffscreenCanvas(l, h), c = toile.getContext('2d', { willReadFrequently: true });
  const lire = async (i) => { c.drawImage(await p.image(i), 0, 0, l, h); const d = c.getImageData(0, 0, l, h).data, g = new Float32Array(l * h); for (let k = 0; k < g.length; k++) g[k] = .3 * d[4 * k] + .59 * d[4 * k + 1] + .11 * d[4 * k + 2]; return g; };
  const T = 20, R = 16, cumul = [{ x: 0, y: 0 }]; let avant = await lire(0), vx = 0, vy = 0;
  for (let i = 1; i < p.n; i++) {
    const g = await lire(i), o = trace[i - 1] ?? trace[i], morceaux = [];
    for (let a = 0; a < 7; a++) for (let b = 0; b < 5; b++) {
      const x = Math.round(R + 2 + a * (l - T - 2 * R - 4) / 6), y = Math.round(R + 2 + b * (h - T - 2 * R - 4) / 4);
      if (o && Math.abs(x + T / 2 - o.x * e) < boite.l * e * .7 + T && Math.abs(y + T / 2 - o.y * e) < boite.h * e * .7 + T) continue;
      let s = 0, q = 0; for (let v = 0; v < T; v += 2) for (let u = 0; u < T; u += 2) { const w = avant[(y + v) * l + x + u]; s += w; q += w * w; }
      const relief = q - s * s / 100; if (relief > 900) morceaux.push({ x, y, relief });
    }
    morceaux.sort((a, b) => b.relief - a.relief); const sauts = [];
    for (const { x, y } of morceaux.slice(0, 14)) {
      const cout = (dx, dy) => { if (x + dx < 0 || y + dy < 0 || x + dx + T >= l || y + dy + T >= h) return Infinity; let s = 0; for (let v = 0; v < T; v += 2) for (let u = 0; u < T; u += 2) { const w = g[(y + dy + v) * l + x + dx + u] - avant[(y + v) * l + x + u]; s += w * w; } return s; };
      const x0 = Math.round(vx), y0 = Math.round(vy); let m = { s: Infinity, dx: 0, dy: 0 };
      for (let dy = -R; dy <= R; dy += 2) for (let dx = -R; dx <= R; dx += 2) { const s = cout(x0 + dx, y0 + dy); if (s < m.s) m = { s, dx: x0 + dx, dy: y0 + dy }; }
      const { dx, dy } = m; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const s = cout(dx + a, dy + b); if (s < m.s) m = { s, dx: dx + a, dy: dy + b }; }
      const fin = (a, b, d) => { const q = a - 2 * b + d; return q > 1e-6 && isFinite(q) ? Math.max(-.5, Math.min(.5, (a - d) / 2 / q)) : 0; }, m0 = m.s;
      sauts.push([m.dx + fin(cout(m.dx - 1, m.dy), m0, cout(m.dx + 1, m.dy)), m.dy + fin(cout(m.dx, m.dy - 1), m0, cout(m.dx, m.dy + 1))]);
    }
    const med = (k) => { const t = sauts.map((s) => s[k]).sort((a, b) => a - b); return t.length ? t[t.length >> 1] : 0; };
    vx = med(0); vy = med(1); const q = cumul[i - 1]; cumul.push({ x: q.x + vx / e, y: q.y + vy / e }); avant = g; suivi(i / p.n);
  }
  // Camera posee : tout ce qui reste est du bruit de mesure
  const etendue = Math.max(...cumul.map((q) => Math.hypot(q.x, q.y))), bouge = etendue > .012 * Math.max(p.l, p.h);
  return { decor: bouge ? cumul : cumul.map(() => ({ x: 0, y: 0 })), bouge };
}

export async function suivreObjet(p, i0, boite, { rond, ipsReel = p.ips, suivi = () => {} }) {
  const trace = Array(p.n).fill(null); trace[i0] = { x: boite.x, y: boite.y };
  for (const sens of [1, -1]) {
    const s = new SuiviObjet(p, { rond }), fin = sens > 0 ? p.n - 1 : 0;
    // Premier pas : on ne connait pas encore l'elan, on cherche plus loin
    const elan = (k) => Math.abs(k - i0) < 4 ? (rond ? Math.min(6, .6 + 165 / ipsReel) : 1.4) : rond ? Math.min(3.5, .45 + 165 / ipsReel) : .6;
    for (const q of await s.suivre(i0, boite, sens, fin, { elan, suivi: (k) => suivi(sens > 0 ? .6 * (k - i0) / Math.max(1, p.n - i0) : .6 + .4 * (i0 - k) / Math.max(1, i0)) })) trace[q.i] = { x: q.x, y: q.y };
  }
  return trace;
}

/* Vitesse a chaque image : pente d'une droite ajustee sur une petite fenetre de temps.
   mpx : metres par pixel ; ralenti : secondes de video par seconde reelle */
export function vitesses(p, trace, decor, mpx, ralenti, boite, fenetre = .12) {
  // Un objet a moitie sorti de l'image fausse la mesure
  const entier = (q) => q.x - boite.l * .47 > 0 && q.x + boite.l * .47 < p.l && q.y - boite.h * .47 > 0 && q.y + boite.h * .47 < p.h, assez = trace.filter((q) => q && entier(q)).length >= 6;
  const pos = trace.map((q, i) => q && (!assez || entier(q)) && { t: p.t(i) / ralenti, x: q.x - decor[i].x, y: q.y - decor[i].y });
  const v = pos.map((q) => {
    if (!q) return null;
    let v = pos.filter((r) => r && Math.abs(r.t - q.t) <= fenetre + 1e-6);
    if (v.length < 4) v = pos.filter(Boolean).sort((a, b) => Math.abs(a.t - q.t) - Math.abs(b.t - q.t)).slice(0, 5);
    if (v.length < 3) return null;
    const n = v.length, mt = v.reduce((s, r) => s + r.t, 0) / n, d = v.reduce((s, r) => s + (r.t - mt) ** 2, 0), pente = (k) => v.reduce((s, r) => s + (r.t - mt) * r[k], 0) / d;
    return Math.hypot(pente('x'), pente('y')) * mpx * 3.6;
  });
  const bonnes = v.filter((x) => x !== null); if (bonnes.length < 5) return null;
  const tri = [...bonnes].sort((a, b) => a - b), premier = pos.findIndex(Boolean), dernier = pos.findLastIndex(Boolean);
  return { v, max: tri[Math.min(tri.length - 1, Math.floor(tri.length * .97))], moyenne: bonnes.reduce((a, b) => a + b) / bonnes.length, premier, dernier };
}
