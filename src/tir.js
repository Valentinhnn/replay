// Tout ce qui se mesure sur un tir. Les distances viennent de la taille du joueur.
const med = (t) => { const s = [...t].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN; };
const quantile = (t, q) => { const s = [...t].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const milieu = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z ?? 0) + (b.z ?? 0)) / 2 });
export const angle3 = (a, b, c) => {
  const u = [a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0)], v = [c.x - b.x, c.y - b.y, (c.z ?? 0) - (b.z ?? 0)];
  return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) || 1)))) * 180 / Math.PI;
};
export const JAMBES = { gauche: { hanche: 23, genou: 25, cheville: 27, talon: 29, pointe: 31 }, droite: { hanche: 24, genou: 26, cheville: 28, talon: 30, pointe: 32 } };
const autre = (c) => (c === 'gauche' ? 'droite' : 'gauche');

// Taille apparente du joueur en pixels : tronc + cuisse + tibia = 77,9 % de la taille (proportions de Drillis et Contini)
export function tailleApparente(poses) {
  const l = poses.filter((q) => !q.devine).map(({ p }) => {
    const jambe = (c) => { const j = JAMBES[c]; return dist(p[j.hanche], p[j.genou]) + dist(p[j.genou], p[j.cheville]); };
    return dist(milieu(p[11], p[12]), milieu(p[23], p[24])) + Math.max(jambe('gauche'), jambe('droite'));
  });
  return quantile(l, .85) / .779;
}
const vitesses = (pellicule, points) => points.map((_, i) => {
  const a = Math.max(0, i - 1), b = Math.min(points.length - 1, i + 1);
  return points[a] && points[b] ? { x: (points[b].x - points[a].x) / (pellicule.t(b) - pellicule.t(a)), y: (points[b].y - points[a].y) / (pellicule.t(b) - pellicule.t(a)) } : null;
});
const pied = (q, c) => milieu(q.p[JAMBES[c].cheville], q.p[JAMBES[c].pointe]);

// Le pied qui va le plus vite, et l'instant ou il va le plus vite
export function trouverPied(pellicule, poses) {
  const bilan = ['gauche', 'droite'].map((cote) => {
    const v = vitesses(pellicule, poses.map((q) => q.p[JAMBES[cote].cheville])).map((u) => Math.hypot(u.x, u.y));
    let i = 0; v.forEach((x, k) => { if (x > v[i] && k > 1 && k < v.length - 2) i = k; });
    return { cote, i, v: v[i] };
  });
  return bilan[0].v > bilan[1].v ? bilan[0] : bilan[1];
}
// L'image de la frappe : la ou la vitesse du ballon change le plus, un pied a proximite. Le pied le plus proche est celui qui frappe
export function trouverFrappe(pellicule, poses, trace, defaut, corps, ralenti = 1) {
  const ecart = (i, c) => Math.min(dist(trace[i], poses[i].p[JAMBES[c].pointe]), dist(trace[i], poses[i].p[JAMBES[c].cheville])) / corps;
  let mieux = { s: 0, i: defaut.i, cote: defaut.cote };
  const e = Math.max(1, Math.round(pellicule.ips * ralenti * .012));
  for (let i = e; i < trace.length - e; i++) {
    const a = trace[i - e], b = trace[i], c = trace[i + e]; if (!a || !b || !c) continue;
    const saut = Math.hypot(c.x - 2 * b.x + a.x, c.y - 2 * b.y + a.y), g = ecart(i, 'gauche'), d = ecart(i, 'droite');
    const s = saut * Math.exp(-((Math.min(g, d) / .22) ** 2)) * Math.exp(-(((i - defaut.i) / (pellicule.ips * ralenti * .35 + 4)) ** 2));
    if (s > mieux.s) mieux = { s, i, cote: g < d ? 'gauche' : 'droite' };
  }
  return mieux;
}

/* ralenti : nombre de secondes de video pour une seconde reelle */
export function mesurer({ pellicule, poses, trace, cote, frappe, taille, ralenti }) {
  const corps = tailleApparente(poses), mpx = taille / 100 / corps, ips = pellicule.ips * ralenti, dt = (i, j) => (pellicule.t(j) - pellicule.t(i)) / ralenti;
  const J = JAMBES[cote], A = JAMBES[autre(cote)], n = poses.length, q = poses[frappe], borne = (i) => Math.max(0, Math.min(n - 1, i));
  // Ballon : droite ajustee sur les premieres images apres la frappe
  const apres = []; for (let i = frappe + 1; i < n && apres.length < Math.max(4, Math.round(ips * .12)); i++) if (trace[i]) apres.push(i); else if (apres.length) break;
  let vBallon = null, depart = null, sens = 0;
  if (apres.length >= 3) {
    const ts = apres.map((i) => dt(frappe, i)), pente = (f) => { const y = apres.map(f), mt = ts.reduce((a, b) => a + b) / ts.length, my = y.reduce((a, b) => a + b) / y.length; return ts.reduce((s, t, k) => s + (t - mt) * (y[k] - my), 0) / ts.reduce((s, t) => s + (t - mt) ** 2, 0); };
    const vx = pente((i) => trace[i].x), vy = pente((i) => trace[i].y);
    vBallon = Math.hypot(vx, vy) * mpx * 3.6; depart = Math.atan2(-vy, Math.abs(vx)) * 180 / Math.PI; sens = Math.sign(vx);
  }
  const p0 = pied(poses[borne(frappe - 3)], cote), p1 = pied(q, cote);
  sens ||= Math.sign(p1.x - p0.x) || 1;
  // Pied : vitesse la plus haute juste avant le contact
  let vPied = 0;
  for (let i = Math.max(1, frappe - Math.max(2, Math.round(ips * .06))); i <= frappe; i++) { const e = Math.max(1, Math.round(ips * .012)), a = borne(i - e), b = borne(Math.min(i + e, frappe + 1)); vPied = Math.max(vPied, dist(pied(poses[a], cote), pied(poses[b], cote)) / dt(a, b) * mpx * 3.6); }
  const flexion = (r, j) => 180 - angle3(r.m[j.hanche], r.m[j.genou], r.m[j.cheville]);
  let arme = 0, iArme = frappe;
  for (let i = Math.max(0, frappe - Math.round(ips * .45)); i <= frappe; i++) { const f = flexion(poses[i], J); if (f > arme) { arme = f; iArme = i; } }
  const epaules = milieu(q.p[11], q.p[12]), hanches = milieu(q.p[23], q.p[24]);
  const buste = Math.atan2((epaules.x - hanches.x) * sens, hanches.y - epaules.y) * 180 / Math.PI;
  const b = trace[frappe] ?? trace[frappe - 1] ?? trace[frappe + 1], appui = q.p[A.cheville];
  const ecart = b ? (b.x - appui.x) * sens * mpx * 100 : null; // positif : ballon devant le pied d'appui
  let haut = -Infinity; for (let i = frappe; i < Math.min(n, frappe + Math.round(ips * .5)); i++) haut = Math.max(haut, (appui.y - poses[i].p[J.cheville].y) * mpx * 100);
  return { corps, mpx, sens, vBallon, vPied, rendement: vBallon && vPied ? vBallon / vPied : null, depart, genouAppui: flexion(q, A), arme, iArme, buste, ecart, haut };
}

// Reperes simples de la frappe, a prendre comme des pistes d'essai
export function conseiller(m) {
  const t = [];
  const dire = (bien, titre, texte, poids) => t.push({ bien, titre, texte, poids });
  if (m.arme < 70) dire(false, 'Arme plus ta frappe', `Ton genou se plie à ${Math.round(m.arme)}° avant de partir. Ramène le talon vers la fesse : au-delà de 85°, la jambe a le temps d'accélérer.`, 3);
  else dire(true, 'Bon armé', `Ton genou se plie à ${Math.round(m.arme)}° avant la frappe.`, 1);
  if (m.buste < -14) dire(false, 'Buste trop en arrière', `Tu penches de ${Math.round(-m.buste)}° en arrière : le ballon a tendance à s'envoler. Garde la poitrine au-dessus du ballon.`, m.depart > 18 ? 4 : 2);
  else dire(true, 'Buste bien placé', m.buste < 0 ? `Seulement ${Math.round(-m.buste)}° en arrière à la frappe.` : `${Math.round(m.buste)}° vers l'avant à la frappe.`, 1);
  if (m.genouAppui < 12) dire(false, "Jambe d'appui trop raide", `Ton genou d'appui n'est plié que de ${Math.round(m.genouAppui)}°. Fléchis un peu plus, vers 25°, pour être stable.`, 2);
  else if (m.genouAppui > 60) dire(false, 'Appui trop écrasé', `Ton genou d'appui est plié à ${Math.round(m.genouAppui)}°. Remonte un peu pour garder de la vitesse.`, 2);
  else dire(true, 'Appui solide', `Genou d'appui plié à ${Math.round(m.genouAppui)}°.`, 1);
  if (m.ecart !== null && m.ecart > 55) dire(false, "Pied d'appui trop loin", `Le ballon est à ${Math.round(m.ecart)} cm devant ton pied d'appui. Pose-le plus près du ballon.`, 3);
  if (m.rendement && m.rendement > .55 && m.rendement < 1) dire(false, 'Contact à nettoyer', `Le ballon part moins vite que ton pied (${m.rendement.toFixed(2).replace('.', ',')} fois sa vitesse). Verrouille la cheville et frappe au centre.`, 3);
  else if (m.rendement >= 1 && m.rendement < 1.6) dire(true, 'Contact propre', `Le ballon part ${m.rendement.toFixed(2).replace('.', ',')} fois plus vite que ton pied.`, 2);
  return t.sort((a, b) => a.bien - b.bien || b.poids - a.poids);
}
