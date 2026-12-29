// L'analyse tourne a part, pour que l'image de la camera reste fluide
import { Veille } from './veille.js';
import { retrouver } from './decor.js';
let v = null, n = 0, candidat = null; // candidat : recalage automatique, adopte si la page s'en sert
 const tour = new MessageChannel(); let lance = false;
const suite = () => { if (v?.occupe && !lance) { lance = true; tour.port2.postMessage(0); } };
tour.port1.onmessage = () => { lance = false; if (!v) return; const r = v.avancer(); if (r) postMessage({ ...r, n }); suite(); };
onmessage = ({ data: m }) => {
  if (m.chercher) { let r = null; try { r = retrouver(m.chercher.a, m.chercher.b, m.chercher.coins); } catch {} postMessage({ type: 'retrouve', coins: r?.coins ?? null, n: m.n }); return; }
  if (m.reperes) { // recalage automatique (m.rayon) : le ballon doit avoir la taille attendue, sinon on garde l'ancienne surveillance
    const q = new Veille(m.reperes, m.pixels), b = q.ballon, bon = b && (!m.rayon || (b.r > .5 * m.rayon && b.r < 2 * m.rayon)); if (m.rayon) candidat = bon ? { v: q, n: m.n } : null; else { v = bon ? q : null; n = m.n; }
    postMessage({ type: bon ? 'pose' : 'sans-ballon', n: m.n, ballon: bon ? { x: b.x, y: b.y, r: b.r } : null }); return;
  }
  if (m.pixels) { if (candidat && m.n === candidat.n) { ({ v, n } = candidat); candidat = null; } if (v && m.n === n) for (const e of v.image(m.t, m.pixels)) postMessage({ ...e, n }); postMessage({ type: 'libre', n: m.n }); suite(); return; }
  v = candidat = null;
};
