// Dessins communs a la video et au direct : le but en schema, les zones, trajectoires et points par-dessus l'image
import { juger } from './but.js';
export const CHIFFRES = '"Sofia Sans Extra Condensed Variable", "Arial Narrow", sans-serif', TEXTE = '"Sofia Sans Variable", system-ui, sans-serif';
export const noter = (t, but) => t.rate ? { id: 'rate', nom: 'Tir non reconnu', points: 0 } : juger(t, ...but);
export const couleur = (n) => n >= 50 ? '#ffd92e' : n >= 40 ? '#ffab2e' : n >= 30 ? '#ff7a2f' : n >= 20 ? '#2c8a5b' : '#17603f';
const M = .7; // marge autour du but dessine, en metres
export function schema(s, but, tirs, choisi) {
  const [l, h, zones] = but, n = zones.length > 8 ? .85 : 1, L = l + 2 * M, H = h + M + .35, X = (x) => M + x * l, Y = (y) => M + (1 - y) * h; s.setAttribute('viewBox', `0 0 ${L} ${H}`); s.classList.toggle('actif', !!choisi);
  s.innerHTML = `<path d="M0 ${Y(0)}H${L}" stroke="#f5f8f088" stroke-width=".04"/>` + `<rect x="${X(0)}" y="${Y(1)}" width="${l}" height="${h}" fill="#0f4a33"/>` + zones.map((z) => `<rect x="${X(z.x[0])}" y="${Y(z.y[1])}" width="${(z.x[1] - z.x[0]) * l}" height="${(z.y[1] - z.y[0]) * h}" fill="${couleur(z.points)}" stroke="#0f4a33" stroke-width=".05"/><text x="${X((z.x[0] + z.x[1]) / 2)}" y="${Y((z.y[0] + z.y[1]) / 2) + .19 * n * h / 2.44}" font-size="${.55 * n * h / 2.44}" text-anchor="middle" fill="${z.points >= 30 ? '#082a1e' : '#f5f8f0'}">${z.points}</text>`).join('')
    + `<path d="M${X(0)} ${Y(0)}V${Y(1)}H${X(1)}V${Y(0)}" fill="none" stroke="#f5f8f0" stroke-width=".12" stroke-linejoin="round"/>`
    + tirs.map((t, i) => { if (t.rate) return ''; const x = Math.max(.2, Math.min(L - .2, X(t.x))), y = Math.max(.2, Math.min(H - .2, Y(t.y))), a = t === choisi; return `<g><circle cx="${x}" cy="${y}" r="${a ? .24 : .18}" fill="${a ? '#f5f8f0' : '#082a1e'}" stroke="${a ? '#082a1e' : '#f5f8f0'}" stroke-width=".04"/><text x="${x}" y="${y + .085}" font-size=".25" text-anchor="middle" fill="${a ? '#082a1e' : '#f5f8f0'}">${i + 1}</text></g>`; }).join('');
}
// L'endroit du but touche sur le schema
export function lireSchema(e, s, but) { const z = s.getBoundingClientRect(), L = but[0] + 2 * M, H = but[1] + M + .35, k = Math.min(z.width / L, z.height / H), x = (e.clientX - z.left - (z.width - k * L) / 2) / k, y = (e.clientY - z.top - (z.height - k * H) / 2) / k; return { x: (x - M) / but[0], y: Math.max(0, 1 - (y - M) / but[1]) }; }
export const corriger = (t, p) => Object.assign(t, p, { touche: true, doute: false, perdu: false, rate: false, corrige: true });

/* Par-dessus la video : zones, trajectoires et points */
export function dessiner(c, L, H, t, { large, depuisBut, but: taille, tirs, scores, bas = 0 }) {
  const note = (q) => noter(q, taille), k = L / large, u = Math.min(L, H) / 1080, P = (x, y) => { const q = depuisBut(x, y); return [q.x * k, q.y * k]; }, tir = tirs.findLast((q) => t >= q.depart - .7 && t <= q.arrivee + 2), touche = tir && t >= tir.arrivee ? note(tir) : null;
  c.lineJoin = c.lineCap = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const z of taille[2]) {
    const q = [P(z.x[0], z.y[1]), P(z.x[1], z.y[1]), P(z.x[1], z.y[0]), P(z.x[0], z.y[0])], gagne = touche?.id === z.id, haut = Math.hypot(q[0][0] - q[3][0], q[0][1] - q[3][1]);
    c.beginPath(); q.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.closePath(); c.globalAlpha = gagne ? .75 : .22; c.fillStyle = couleur(z.points); c.fill(); c.globalAlpha = .9; c.strokeStyle = '#f5f8f0'; c.lineWidth = 2.5 * u; c.stroke();
    if (!touche) { c.font = `800 ${Math.max(18 * u, Math.min(haut * .55, Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) * .5))}px ${CHIFFRES}`; const [x, y] = P((z.x[0] + z.x[1]) / 2, (z.y[0] + z.y[1]) / 2); c.fillStyle = '#082a1e'; c.lineWidth = 6 * u; c.strokeStyle = '#082a1e'; c.strokeText(z.points, x, y); c.fillStyle = '#f5f8f0'; c.fillText(z.points, x, y); }
  }
  c.globalAlpha = 1;
  if (tir) {
    const but = P(tir.x, tir.y), bout = tir.trace.at(-1), dx = tir.corrige && bout ? but[0] / k - bout.x : 0, dy = tir.corrige && bout ? but[1] / k - bout.y : 0; // corrige a la main : la courbe se plie jusqu'au bon endroit
    const l = tir.trace.filter((q) => q.t <= t).map((q) => { const a = ((q.t - tir.depart) / Math.max(.01, bout.t - tir.depart)) ** 1.5; return [(q.x + dx * a) * k, (q.y + dy * a) * k]; });
    if (l.length > 1) for (const [col, w] of [['#08201799', 16], ['#ff7a2f', 9]]) { c.strokeStyle = col; c.lineWidth = w * u; c.beginPath(); l.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.stroke(); }
    if (touche) {
      const d = t - tir.arrivee, s = Math.min(1, d / .25), g = touche.points > 0; c.strokeStyle = g ? '#ffd92e' : '#f5f8f0'; c.lineWidth = 8 * u; c.beginPath(); if (!tir.rate) c.arc(...but, (20 + 34 * s) * u, 0, 7); c.stroke();
      c.font = `800 ${150 * u}px ${CHIFFRES}`; const a = g ? '+' + touche.points : '0', wa = c.measureText(a).width; c.font = `700 ${56 * u}px ${TEXTE}`; const wb = c.measureText(touche.nom).width, W = wa + wb + 110 * u, x = L / 2 - W / 2, y = H - bas - 210 * u + (1 - s) * 40 * u;
      c.globalAlpha = s; c.fillStyle = g ? '#ffd92e' : '#082a1e'; c.beginPath(); c.roundRect(x, y, W, 160 * u, 12 * u); c.fill(); c.fillStyle = g ? '#082a1e' : '#f5f8f0'; c.textAlign = 'left'; c.font = `800 ${150 * u}px ${CHIFFRES}`; c.fillText(a, x + 36 * u, y + 88 * u); c.font = `700 ${56 * u}px ${TEXTE}`; c.fillText(touche.nom, x + wa + 74 * u, y + 84 * u); c.globalAlpha = 1;
    }
  }
  // Tableau des scores
  const lignes = scores(tirs.filter((q) => q.arrivee <= t)); c.font = `700 ${40 * u}px ${TEXTE}`; const w = Math.max(...lignes.map(([n]) => c.measureText(n).width)) + 170 * u;
  c.fillStyle = '#082a1edd'; c.beginPath(); c.roundRect(28 * u, 28 * u, w, (lignes.length * 62 + 20) * u, 10 * u); c.fill();
  lignes.forEach(([n, s], i) => { const y = (28 + 10 + 32 + i * 62) * u; c.textAlign = 'left'; c.fillStyle = '#f5f8f0'; c.font = `700 ${40 * u}px ${TEXTE}`; c.fillText(n, 50 * u, y); c.textAlign = 'right'; c.fillStyle = '#ffd92e'; c.font = `800 ${58 * u}px ${CHIFFRES}`; c.fillText(s, 28 * u + w - 22 * u, y); });
}
