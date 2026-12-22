// Toucher les quatre coins du but puis le ballon, avec une loupe
const COINS = ['le coin en haut à gauche', 'le coin en haut à droite', 'le pied du poteau droit', 'le pied du poteau gauche'];
export function poserReperes(r, change) {
  const o = { points: [], image: null }, c = r.getContext('2d'); let vise = null, k = -1;
  o.tracer = () => {
    const { image, points } = o; if (!image) return; if (r.width !== image.width || r.height !== image.height) { r.width = image.width; r.height = image.height; } const e = r.width / Math.max(200, r.getBoundingClientRect().width || 700);
    c.drawImage(image, 0, 0); c.lineJoin = 'round';
    if (points.length > 1) for (const [k, w] of [['#082a1e', 6], ['#ffd92e', 3]]) { c.strokeStyle = k; c.lineWidth = w * e; c.beginPath(); points.slice(0, 4).forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); if (points.length > 3) c.closePath(); c.stroke(); }
    points.forEach((p, i) => { c.beginPath(); c.arc(p.x, p.y, (i < 4 ? 6 : 12) * e, 0, 7); if (i < 4) { c.fillStyle = '#ffd92e'; c.fill(); c.strokeStyle = '#082a1e'; c.lineWidth = 2 * e; } else { c.strokeStyle = '#ff7a2f'; c.lineWidth = 3 * e; } c.stroke(); });
    if (vise) { // loupe, du cote oppose au doigt
      const R = 62 * e, x = vise.x > r.width / 2 ? R + 10 * e : r.width - R - 10 * e, y = R + 10 * e, z = 3.2 * e;
      c.save(); c.beginPath(); c.arc(x, y, R, 0, 7); c.fillStyle = '#082a1e'; c.fill(); c.clip(); c.drawImage(image, x - vise.x * z, y - vise.y * z, r.width * z, r.height * z); c.restore();
      c.strokeStyle = '#ffd92e'; c.lineWidth = 3 * e; c.beginPath(); c.arc(x, y, R, 0, 7); c.stroke(); c.lineWidth = 1.5 * e; c.beginPath(); c.moveTo(x - 14 * e, y); c.lineTo(x + 14 * e, y); c.moveTo(x, y - 14 * e); c.lineTo(x, y + 14 * e); c.stroke();
    }
  };
  const lire = (e) => { const z = r.getBoundingClientRect(); return { x: Math.max(0, Math.min(r.width, (e.clientX - z.left) / z.width * r.width)), y: Math.max(0, Math.min(r.height, (e.clientY - z.top) / z.height * r.height)) }; };
  r.addEventListener('pointerdown', (e) => { if (!o.image) return; e.preventDefault(); try { r.setPointerCapture(e.pointerId); } catch {} const q = lire(e), u = r.width / r.getBoundingClientRect().width; k = o.points.findIndex((p) => Math.hypot(p.x - q.x, p.y - q.y) < 20 * u); if (k < 0) { if (o.points.length > 4) return; k = o.points.push(q) - 1; } vise = o.points[k]; o.tracer(); });
  r.addEventListener('pointermove', (e) => { if (k < 0) return; Object.assign(o.points[k], lire(e)); o.tracer(); });
  for (const t of ['pointerup', 'pointercancel']) r.addEventListener(t, () => { if (k < 0) return; k = -1; vise = null; change(); o.tracer(); });
  o.effacer = () => { o.points.pop(); change(); o.tracer(); };
  // Le texte a afficher selon ce qui manque
  o.consigne = () => { const n = o.points.length; return [n < 4 ? 'Touche ' + COINS[n] : n === 4 ? 'Touche le ballon posé' : 'Tout est bon ?', n < 4 ? 'Vise le bord extérieur du cadre. La loupe t\'aide à être précis, et tu peux déplacer un point en le glissant.' : n === 4 ? 'Il doit être immobile et bien visible. Touche son centre.' : 'Le cadre jaune doit suivre les poteaux et le rond doit être sur le ballon. Glisse un point pour le corriger.']; };
  // Peu importe l'ordre des touches : on range les coins autour de leur milieu
  o.lire = () => {
    const q = o.points.slice(0, 4), mx = q.reduce((s, p) => s + p.x, 0) / 4, my = q.reduce((s, p) => s + p.y, 0) / 4, coins = [...q].sort((a, b) => Math.atan2(a.y - my, a.x - mx) - Math.atan2(b.y - my, b.x - mx)).map((p) => ({ ...p }));
    if (Math.hypot(coins[1].x - coins[0].x, coins[1].y - coins[0].y) < r.width * .08) throw new Error('Le but est trop petit dans l\'image, ou deux coins sont au même endroit. Replace les quatre coins.'); return { coins, ballon: { ...o.points[4] } };
  };
  return o;
}
