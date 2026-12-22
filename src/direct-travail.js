// L'analyse tourne a part, pour que l'image de la camera reste fluide
import { Veille } from './veille.js';
let v = null, n = 0; const tour = new MessageChannel(); let lance = false;
const suite = () => { if (v?.occupe && !lance) { lance = true; tour.port2.postMessage(0); } };
tour.port1.onmessage = () => { lance = false; if (!v) return; const r = v.avancer(); if (r) postMessage({ ...r, n }); suite(); };
onmessage = ({ data: m }) => {
  if (m.reperes) { n = m.n; v = new Veille(m.reperes, m.pixels); if (!v.ballon) v = null; postMessage({ type: v ? 'pose' : 'sans-ballon', n }); return; }
  if (m.pixels) { if (v && m.n === n) for (const e of v.image(m.t, m.pixels)) postMessage({ ...e, n }); postMessage({ type: 'libre', n: m.n }); suite(); return; }
  v = null;
};
