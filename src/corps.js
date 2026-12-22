// Suivi du corps et du ballon avec les modeles MediaPipe, executes sur l'appareil
import { FilesetResolver, ObjectDetector, PoseLandmarker } from '@mediapipe/tasks-vision';
import { SuiviObjet } from './suivi-objet.js';

const racine = new URL(import.meta.env.BASE_URL, document.baseURI).href;
let modeles;
export const chargerModeles = () => modeles ??= (async () => {
  const wasm = await FilesetResolver.forVisionTasks(racine + 'wasm');
  const creer = async (classe, fichier, options) => {
    const faire = (delegate) => classe.createFromOptions(wasm, { baseOptions: { modelAssetPath: racine + 'modeles/' + fichier, delegate }, runningMode: 'IMAGE', ...options });
    return faire('GPU').catch(() => faire('CPU'));
  };
  const pose = await creer(PoseLandmarker, 'pose.task', { numPoses: 1, minPoseDetectionConfidence: .3, minPosePresenceConfidence: .3 });
  const objets = await creer(ObjectDetector, 'objets.tflite', { scoreThreshold: .12, maxResults: 25 });
  return { pose, objets };
})().catch((e) => { modeles = null; throw e; });

const toile = new OffscreenCanvas(8, 8), c = toile.getContext('2d', { willReadFrequently: true });
// Carre de cote `cote` centre en (x, y), agrandi a `n` pixels
function carre(b, x, y, cote, n) {
  if (toile.width !== n) toile.width = toile.height = n;
  c.fillStyle = '#777'; c.fillRect(0, 0, n, n); c.imageSmoothingQuality = 'high';
  c.drawImage(b, x - cote / 2, y - cote / 2, cote, cote, 0, 0, n, n);
  return toile;
}
function detecter(m, b, x, y, cote) {
  const f = cote / 640;
  return m.objets.detect(carre(b, x, y, cote, 640)).detections.map(({ boundingBox: r, categories: [k] }) => ({
    nom: k.categoryName, s: k.score, x: x - cote / 2 + (r.originX + r.width / 2) * f, y: y - cote / 2 + (r.originY + r.height / 2) * f, l: r.width * f, h: r.height * f }));
}
export async function detecterPartout(pellicule, i) { const m = await chargerModeles(), b = await pellicule.image(i); return detecter(m, b, b.width / 2, b.height / 2, Math.max(b.width, b.height)); }

/* Renvoie, pour chaque image, 33 points { x, y, v } en pixels et 33 points 3D en metres (ou null) */
export async function suivreCorps(pellicule, { suivi = () => {}, centre } = {}) {
  const m = await chargerModeles(), { n, l, h } = pellicule, poses = Array(n).fill(null);
  // Le joueur : la personne la plus grande et la plus nette sur quelques images, ou la plus proche du doigt
  let depart = null;
  for (let k = 0; k < 7; k++) {
    const i = Math.round((k + .5) / 7 * (n - 1)), vus = await detecterPartout(pellicule, i);
    for (const p of vus.filter((q) => q.nom === 'person' && q.s > .25)) {
      const note = centre ? p.s * Math.exp(-Math.hypot(p.x - centre.x, p.y - centre.y) / p.h) : p.s * p.h;
      if (!depart || note > depart.note) depart = { ...p, i, note };
    }
  }
  depart ??= { i: n >> 1, x: l / 2, y: h / 2, l, h };
  let faites = 0;
  const lire = async (i, zone) => {
    const b = await pellicule.image(i), cote = zone.cote, r = m.pose.detect(carre(b, zone.x, zone.y, cote, 640));
    suivi(++faites / n, i);
    if (!r.landmarks[0]) return null;
    return { p: r.landmarks[0].map((q) => ({ x: zone.x + (q.x - .5) * cote, y: zone.y + (q.y - .5) * cote, v: q.visibility })), m: r.worldLandmarks[0].map(({ x, y, z }) => ({ x, y, z })) };
  };
  const cadrer = ({ p }) => {
    const xs = p.map((q) => q.x), ys = p.map((q) => q.y), a = Math.min(...xs), b = Math.max(...xs), d = Math.min(...ys), e = Math.max(...ys);
    return { x: (a + b) / 2, y: (d + e) / 2, cote: Math.max(b - a, e - d) * 1.45 };
  };
  // Une pose est credible si elle reste a peu pres au meme endroit et a la meme taille
  const credible = (z, ref) => Math.hypot(z.x - ref.x, z.y - ref.y) < ref.cote * .22 && z.cote > ref.cote * .6 && z.cote < ref.cote * 1.6;
  const zone0 = { x: depart.x, y: depart.y, cote: Math.max(depart.l, depart.h) * 1.5 };
  for (const sens of [1, -1]) {
    let zone = sens > 0 || !poses[depart.i] ? zone0 : cadrer(poses[depart.i]), rates = 0;
    for (let i = depart.i + (sens < 0 ? -1 : 0); i >= 0 && i < n; i += sens) {
      const r = await lire(i, zone), z = r && cadrer(r);
      if (!r || !credible(z, zone)) { if (++rates > Math.max(20, n / 6)) break; continue; }
      const f = rates ? 1 : .6; rates = 0;
      zone = { x: zone.x + (z.x - zone.x) * f, y: zone.y + (z.y - zone.y) * f, cote: zone.cote + (z.cote - zone.cote) * .3 };
      poses[i] = r;
    }
  }
  // Deuxieme regard sur les images ratees ou qui s'ecartent de leurs voisines
  const torse = ({ p: q }) => ({ x: (q[11].x + q[12].x + q[23].x + q[24].x) / 4, y: (q[11].y + q[12].y + q[23].y + q[24].y) / 4 });
  const mediane = (t) => t.sort((a, b) => a - b)[t.length >> 1], autour = Math.max(3, Math.round(pellicule.ips * .12));
  const reference = (i) => {
    let k = autour, v = []; while (v.length < 3 && k < n) { v = []; for (let j = Math.max(0, i - k); j <= Math.min(n - 1, i + k); j++) if (poses[j] && j !== i) v.push(poses[j]); k *= 2; }
    if (!v.length) return null;
    const t = v.map(torse), z = v.map(cadrer);
    return { tx: mediane(t.map((q) => q.x)), ty: mediane(t.map((q) => q.y)), x: mediane(z.map((q) => q.x)), y: mediane(z.map((q) => q.y)), cote: mediane(z.map((q) => q.cote)) };
  };
  const ecart = (r, ref) => { const t = torse(r), z = cadrer(r); return Math.hypot(t.x - ref.tx, t.y - ref.ty) / ref.cote + .3 * Math.abs(Math.log(z.cote / ref.cote)); };
  const refs = poses.map((_, i) => reference(i));
  for (let i = 0; i < n; i++) {
    const ref = refs[i]; if (!ref || (poses[i] && ecart(poses[i], ref) < .13)) continue;
    let mieux = null, note = .16;
    for (const f of [1.05, .85, 1.3]) { const r = await lire(i, { ...ref, cote: ref.cote * f }); if (r) { const e = ecart(r, ref); if (e < note) { mieux = r; note = e; } if (e < .08) break; } }
    poses[i] = mieux;
  }
  if (poses.filter(Boolean).length < n * .3) throw new Error("Je n'ai pas trouvé le joueur. Il doit être visible en entier, des pieds à la tête, pendant tout le tir.");
  if (import.meta.env.DEV) window.brut = structuredClone(poses);
  return boucher(remettreJambes(poses));
}

const GAUCHE = [23, 25, 27, 29, 31], DROITE = [24, 26, 28, 30, 32];
// Images sans corps : interpolees entre les voisines
function boucher(poses) {
  const bonnes = poses.flatMap((p, i) => p ? [i] : []);
  return poses.map((p, i) => {
    if (p) return p;
    const a = bonnes.findLast((k) => k < i) ?? bonnes[0], b = bonnes.find((k) => k > i) ?? a, t = a === b ? 0 : (i - a) / (b - a);
    const entre = (u, w) => u.map((q, k) => Object.fromEntries(Object.keys(q).map((x) => [x, q[x] + (w[k][x] - q[x]) * t])));
    return { p: entre(poses[a].p, poses[b].p), m: entre(poses[a].m, poses[b].m), devine: true };
  });
}
/* De profil, le modele confond parfois les deux jambes. On cherche, sur toute la sequence, la suite
   d'echanges qui donne les mouvements les plus reguliers (Viterbi sur les etats de deux images) */
function remettreJambes(poses) {
  const v = poses.flatMap((q, i) => q ? [i] : []); if (v.length < 4) return poses;
  const jambes = (i, e) => [e ? DROITE : GAUCHE, e ? GAUCHE : DROITE].flatMap((l) => l.slice(1).map((k) => poses[i].p[k]));
  const cout = (a, b, c, i, j, k) => {
    const A = jambes(i, a), B = jambes(j, b), C = jambes(k, c), r = Math.min(1, (k - j) / Math.max(1, j - i));
    return C.reduce((s, q, m) => s + Math.min(80, Math.hypot(q.x - B[m].x - .8 * r * (B[m].x - A[m].x), q.y - B[m].y - .8 * r * (B[m].y - A[m].y))) + .35 * Math.hypot(q.x - B[m].x, q.y - B[m].y), 0);
  };
  let total = [0, 1e9, 1e9, 1e9]; const d1 = (b) => jambes(v[1], b).reduce((s, q, m) => s + Math.hypot(q.x - jambes(v[0], 0)[m].x, q.y - jambes(v[0], 0)[m].y), 0); total[0] = d1(0); total[1] = d1(1);
  const retour = [];
  for (let t = 2; t < v.length; t++) {
    const neuf = [1e9, 1e9, 1e9, 1e9], d = [0, 0, 0, 0]; // etat = 2 * echange(t - 1) + echange(t)
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) { const x = total[2 * a + b] + cout(a, b, c, v[t - 2], v[t - 1], v[t]); if (x < neuf[2 * b + c]) { neuf[2 * b + c] = x; d[2 * b + c] = a; } }
    total = neuf; retour.push(d);
  }
  let e = total.indexOf(Math.min(...total)); const etats = Array(v.length); etats[v.length - 1] = e & 1; etats[v.length - 2] = e >> 1;
  for (let t = v.length - 1; t >= 2; t--) { etats[t - 2] = retour[t - 2][e]; e = 2 * etats[t - 2] + etats[t - 1]; }
  // Le nom gauche ou droite suit l'avis majoritaire du modele
  if (etats.reduce((s, x) => s + x, 0) > v.length / 2) etats.forEach((x, k) => { etats[k] = 1 - x; });
  v.forEach((i, t) => { if (etats[t]) for (const s of [poses[i].p, poses[i].m]) GAUCHE.forEach((g, k) => { [s[g], s[DROITE[k]]] = [s[DROITE[k]], s[g]]; }); });
  return poses;
}
/* Pendant la frappe, le pied d'appui ne bouge pas : ce repere tranche quand une jambe cache l'autre.
   Modifie les poses brutes, autour de l'image de la frappe */
export function ancrerAppui(brutes, frappe, cote, ipsReel, corps) {
  const poses = structuredClone(brutes), F = cote === 'gauche' ? GAUCHE : DROITE, A = cote === 'gauche' ? DROITE : GAUCHE, n = poses.length;
  const ref = poses[frappe].p, S = { ...ref[A[2]] }, d = (q) => Math.hypot(q.x - S.x, q.y - S.y) / corps, caches = [];
  for (const sens of [-1, 1]) for (let i = frappe + sens, m = Math.round(ipsReel * (sens < 0 ? .22 : .2)); m-- > 0 && i >= 0 && i < n; i += sens) {
    const { p, m: w } = poses[i], a = d(p[A[2]]), f = d(p[F[2]]);
    if (f + .04 < a) for (const s of [p, w]) F.forEach((k, j) => { [s[k], s[A[j]]] = [s[A[j]], s[k]]; });
    if (sens < 0 && Math.max(a, f) < .13) caches.push(i); // les deux pieds au meme endroit : la jambe de frappe est cachee
  }
  if (caches.length) { // elle passe derriere : on relie ses positions connues avant et apres
    const x = Math.max(0, Math.min(...caches) - 1), y = Math.min(frappe, Math.max(...caches) + 1), h = F[0];
    for (let i = x + 1; i < y; i++) for (const s of ['p', 'm']) for (const k of F.slice(1)) for (const c of s === 'p' ? ['x', 'y'] : ['x', 'y', 'z']) {
      const u = (i - x) / (y - x), rel = (j) => poses[j][s][k][c] - poses[j][s][h][c]; poses[i][s][k][c] = poses[i][s][h][c] + rel(x) * (1 - u) + rel(y) * u;
    }
  }
  return poses;
}
// Mediane de 3 contre les sauts, puis parabole ajustee sur une fenetre d'environ 1/30 de seconde reelle
export function lisser(brutes, ipsReel) {
  const poses = structuredClone(brutes);
  const n = poses.length, borne = (i) => Math.max(0, Math.min(n - 1, i)), med = (a, b, d) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), d));
  const k = Math.max(2, Math.min(4, Math.round(ipsReel * .016))), w = []; // Savitzky-Golay, degre 2
  for (let j = -k; j <= k; j++) w.push((3 * (3 * k * k + 3 * k - 1 - 5 * j * j)) / ((2 * k + 1) * (4 * k * k + 4 * k - 3)));
  for (const s of ['p', 'm']) for (let q = 0; q < 33; q++) for (const x of s === 'p' ? ['x', 'y'] : ['x', 'y', 'z']) {
    const brut = poses.map((r) => r[s][q][x]), sans = brut.map((v, i) => i && i < n - 1 ? med(brut[i - 1], v, brut[i + 1]) : v);
    poses.forEach((r, i) => { r[s][q][x] = w.reduce((t, u, j) => t + u * sans[borne(i + j - k)], 0); });
  }
  return poses;
}

// Cherche le ballon autour des pieds, puis le suit dans les deux sens. Renvoie { trace: [{x, y} | null], r }
export async function suivreBallon(pellicule, poses, { suivi = () => {}, pivot, corps, ralenti = 1 } = {}) {
  const m = await chargerModeles(), n = pellicule.n, vus = [], fenetre = Math.max(8, Math.round(pellicule.ips * ralenti * .7)), a = Math.max(0, pivot - fenetre), b = Math.min(n - 1, pivot + fenetre), pas = Math.max(1, Math.floor((b - a) / 28));
  for (let i = a; i <= b; i += pas) {
    const p = poses[i].p, x = (p[27].x + p[28].x) / 2, y = (p[27].y + p[28].y) / 2, im = await pellicule.image(i);
    for (const cote of [corps * 1.6, corps * 3]) for (const d of detecter(m, im, x, y - corps * .1, cote)) {
      const r = (d.l + d.h) / 4, forme = Math.min(d.l, d.h) / Math.max(d.l, d.h);
      // Un ballon mesure 22 cm : entre 7 et 22 % de la taille du joueur a l'image
      if (d.nom === 'sports ball' && forme > .6 && 2 * r > corps * .06 && 2 * r < corps * .28) vus.push({ i, x: d.x, y: d.y, r, s: d.s * forme });
    }
    suivi((i - a) / (b - a) * .4);
  }
  if (!vus.length) return { trace: Array(n).fill(null), r: corps * .065, trouve: false };
  const rs = vus.map((v) => v.r).sort((x, y) => x - y), r = rs[rs.length >> 1];
  // On part de plusieurs detections et on garde la trajectoire que les autres detections confirment le mieux
  const graines = []; for (const v of vus.filter((q) => Math.abs(q.r - r) < r * .45).sort((x, y) => y.s - x.s)) if (graines.length < 6 && graines.every((g) => Math.abs(g.i - v.i) >= Math.max(1, (b - a) / 12))) graines.push(v);
  let mieux = null, k = 0;
  // Apres une frappe, un ballon s'eloigne : une piste qui pietine a suivi autre chose
  const ipsReel = pellicule.ips * ralenti, poids = Math.min(1, 30 / ipsReel), saut = Math.max(1, Math.round(ipsReel * .03)), mini = 3 / .22 / ipsReel;
  const envol = (t) => { let s = 0; for (let i = pivot + 3 * saut; i + saut < n; i++) { const u = t[i - saut], v = t[i], w = t[i + saut]; if (!u || !v || !w) continue; const x1 = v.x - u.x, y1 = v.y - u.y, x2 = w.x - v.x, y2 = w.y - v.y, l1 = Math.hypot(x1, y1), l2 = Math.hypot(x2, y2), droit = x1 * x2 + y1 * y2 > .7 * l1 * l2; s += l2 / saut / (2 * r) > mini && droit ? 1 : -1; } return s * poids; };
  const essayer = async (g) => {
    const q = await suivreBallonDepuis(pellicule, g.i, g.x, g.y, r, pivot, { ralenti, suivi: (x) => suivi(.4 + .6 * Math.min(1, (k + x) / (graines.length + 6))) }); k++;
    q.note = q.note * poids + envol(q.trace) + vus.reduce((s, v) => s + (q.trace[v.i] && Math.hypot(q.trace[v.i].x - v.x, q.trace[v.i].y - v.y) < 1.2 * r ? 3 * v.s : 0), 0);
    if (!mieux || q.note > mieux.note) mieux = q;
  };
  for (const g of graines) await essayer(g);
  // Puis on repart de quelques points de cette trajectoire : une autre image de depart va parfois plus loin
  const piste = mieux.trace, pasR = Math.max(1, Math.round(pellicule.ips * ralenti * .035));
  for (const d of [-4, -2, -1, 0, 1, 3]) { const i = Math.max(0, Math.min(n - 1, pivot + d * pasR)); if (piste[i] && !graines.some((g) => g.i === i)) await essayer({ i, ...piste[i] }); }
  return { ...mieux, trouve: true };
}
export async function suivreBallonDepuis(pellicule, i, x, y, r, pivot, { ralenti = 1, suivi = () => {}, trace = Array(pellicule.n).fill(null), de = 0, a = pellicule.n - 1 } = {}) {
  const s = new SuiviObjet(pellicule, { rond: true }), n = pellicule.n, boite = { x, y, l: 2 * r, h: 2 * r };
  // Un ballon a 130 km/h parcourt 36 m, soit 165 diametres, par seconde : au-dela, ce n'est pas lui
  const bond = Math.min(6.5, .45 + 165 / pellicule.ips / ralenti), elan = (k) => Math.abs(k - pivot) <= Math.max(3, pellicule.ips * ralenti * .12) ? bond : Math.min(1.1, bond);
  trace = [...trace]; trace[i] = { x, y }; let note = 0;
  for (const sens of [1, -1]) {
    const fin = sens > 0 ? a : de;
    for (let k = i + sens; sens > 0 ? k <= a : k >= de; k += sens) trace[k] = null;
    for (const q of await s.suivre(i, boite, sens, fin, { elan, choc: pivot, marge: Math.max(2, Math.round(pellicule.ips * ralenti * .04)), suivi: (k) => suivi(sens > 0 ? .7 * (k - i) / (n - i) : .7 + .3 * (i - k) / (i + 1)) })) { trace[q.i] = { x: q.x, y: q.y }; note += q.s - .5; }
  }
  return { trace, r, note };
}
