import { exporterVideo, extraireImages, telecharger } from './video.js';
import { detecterPartout } from './corps.js';
import { preparerPassage } from './passage.js';
import { suivreDecor, suivreObjet, vitesses } from './mesure-vitesse.js';
import { chargerPolices } from './rendu.js';

const $ = (id) => document.getElementById(id), nb = (x, d = 0) => (+x.toFixed(d) + 0).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const CHIFFRES = '"Sofia Sans Extra Condensed Variable", "Arial Narrow", sans-serif', TEXTE = '"Sofia Sans Variable", system-ui, sans-serif';
const NOMS = { person: 'Personne', car: 'Voiture', truck: 'Camion', bus: 'Bus', motorcycle: 'Moto', bicycle: 'Vélo', 'sports ball': 'Ballon', skateboard: 'Skate', dog: 'Chien', cat: 'Chat', horse: 'Cheval', bird: 'Oiseau', train: 'Train', boat: 'Bateau', airplane: 'Avion', frisbee: 'Frisbee', snowboard: 'Snowboard', skis: 'Skis', surfboard: 'Surf', kite: 'Cerf-volant' };
const LONGUEURS = { car: '4.05', bicycle: '1.75', 'sports ball': '0.22', skateboard: '0.8' };
let video, pellicule, objet, ligne, phase, resultat, vus = [], t = 0, enLecture = true, avant = 0;
const montrer = (id) => { for (const s of ['accueil', 'reglage', 'reperes', 'analyse', 'resultat']) $(s).hidden = s !== id; scrollTo(0, 0); };
function erreur(e) { console.error(e); $('erreur').textContent = e.message ?? String(e); $('erreur').hidden = false; setTimeout(() => { $('erreur').hidden = true; }, 12000); }
const etape = (texte, a, b) => { $('etape').textContent = texte; return (x) => { $('analyse').querySelector('progress').value = a + (b - a) * x; }; };

const choisir = preparerPassage({ erreur, max: 10, pret: (v) => { video = v; montrer('reglage'); } });
document.querySelectorAll('[data-retour]').forEach((b) => b.addEventListener('click', () => { $('lecteur').pause(); resultat = null; montrer('accueil'); }));
$('reglage').querySelector('form').addEventListener('submit', async (e) => {
  e.preventDefault(); $('lecteur').pause(); montrer('analyse');
  try {
    pellicule = await extraireImages(video, video.debut + +$('debut').value, video.debut + +$('fin').value, { cote: 1600, suivi: etape('Je découpe la vidéo', 0, 1) });
    document.body.style.setProperty('--r', pellicule.l / pellicule.h); $('position').max = pellicule.n - 1; $('position').value = pellicule.n >> 1; demander('objet');
  } catch (x) { erreur(x); montrer('reglage'); }
});

/* Reperes : entourer l'objet, puis tracer une longueur connue */
function demander(p) {
  phase = p; montrer('reperes'); const o = p === 'objet'; if (o) { objet = null; chercher(); }
  $('consigne').textContent = o ? "Entoure l'objet" : 'Trace une longueur connue';
  $('aide').textContent = o ? "Choisis une image où il est net, puis glisse le doigt d'un coin à l'autre de l'objet. Tu peux aussi toucher un cadre en pointillés." : "Glisse d'un bout à l'autre de quelque chose dont tu connais la taille. Le plus sûr est l'objet lui-même : la longueur de la voiture, le diamètre du ballon.";
  $('choix-objet').hidden = !o; $('choix-longueur').hidden = o; $('reperes').querySelector('.principal').textContent = o ? 'Suivre cet objet' : 'Mesurer la vitesse';
  if (!o) { // l'objet detecte donne deja une longueur probable, a corriger au besoin
    ligne = { x1: objet.x - objet.l / 2, y1: objet.y, x2: objet.x + objet.l / 2, y2: objet.y, i: objet.i };
    $('modele').value = LONGUEURS[objet.nom] ?? (objet.nom ? '' : objet.rond ? '0.22' : ''); $('autre').hidden = !!$('modele').value;
  }
  dessinerReperes();
}
async function chercher() {
  vus = []; $('suggestions').replaceChildren(); const i = +$('position').value;
  try {
    const d = (await detecterPartout(pellicule, i)).filter((q) => NOMS[q.nom] && q.s > .3); if (phase !== 'objet' || i !== +$('position').value) return;
    vus = d.slice(0, 5).map((q) => ({ ...q, i }));
    $('suggestions').replaceChildren(...vus.map((q) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'secondaire'; b.textContent = NOMS[q.nom]; b.onclick = () => { objet = { ...q, rond: q.nom === 'sports ball' }; dessinerReperes(); }; return b; })); dessinerReperes();
  } catch (e) { console.warn(e); }
}
async function dessinerReperes() {
  const i = +$('position').value, b = await pellicule.image(i); if (i !== +$('position').value) return;
  const r = $('image'), c = r.getContext('2d'), e = pellicule.l / 700; r.width = pellicule.l; r.height = pellicule.h; c.drawImage(b, 0, 0); c.lineWidth = 3 * e;
  if (phase === 'objet') { c.setLineDash([8 * e, 6 * e]); c.strokeStyle = '#f5f8f0'; for (const q of vus) if (q.i === i) c.strokeRect(q.x - q.l / 2, q.y - q.h / 2, q.l, q.h); c.setLineDash([]); }
  if (objet && objet.i === i) { c.strokeStyle = '#ff7a2f'; c.lineWidth = 4 * e; c.strokeRect(objet.x - objet.l / 2, objet.y - objet.h / 2, objet.l, objet.h); }
  if (phase === 'longueur' && ligne) { for (const [k, w] of [['#082a1e', 9], ['#ffd92e', 5]]) { c.strokeStyle = k; c.lineWidth = w * e; c.beginPath(); c.moveTo(ligne.x1, ligne.y1); c.lineTo(ligne.x2, ligne.y2); const a = Math.atan2(ligne.y2 - ligne.y1, ligne.x2 - ligne.x1) + Math.PI / 2; for (const [x, y] of [[ligne.x1, ligne.y1], [ligne.x2, ligne.y2]]) { c.moveTo(x - Math.cos(a) * 14 * e, y - Math.sin(a) * 14 * e); c.lineTo(x + Math.cos(a) * 14 * e, y + Math.sin(a) * 14 * e); } c.stroke(); } }
  $('reperes').querySelector('.principal').disabled = phase === 'objet' ? !objet : !(ligne && Math.hypot(ligne.x2 - ligne.x1, ligne.y2 - ligne.y1) > 5);
}
const bouger = () => { if (phase === 'objet') { objet = null; clearTimeout(bouger.t); bouger.t = setTimeout(chercher, 250); } dessinerReperes(); };
$('position').addEventListener('input', bouger);
document.querySelectorAll('#reperes [data-pas]').forEach((b) => b.addEventListener('click', () => { $('position').value = +$('position').value + +b.dataset.pas; bouger(); }));
$('modele').addEventListener('change', () => { $('autre').hidden = !!$('modele').value; });
{ let d = null; const r = $('image'), lire = (e) => { const z = r.getBoundingClientRect(); return { x: Math.max(0, Math.min(r.width, (e.clientX - z.left) / z.width * r.width)), y: Math.max(0, Math.min(r.height, (e.clientY - z.top) / z.height * r.height)) }; };
  r.addEventListener('pointerdown', (e) => { d = lire(e); r.setPointerCapture(e.pointerId); e.preventDefault(); });
  r.addEventListener('pointermove', (e) => { if (!d) return; const q = lire(e), i = +$('position').value;
    if (phase === 'objet') { const l = Math.abs(q.x - d.x), h = Math.abs(q.y - d.y); if (l > 5 && h > 5) objet = { i, x: (q.x + d.x) / 2, y: (q.y + d.y) / 2, l, h, rond: Math.min(l, h) / Math.max(l, h) > .75 && Math.max(l, h) < pellicule.l * .2 }; } else ligne = { x1: d.x, y1: d.y, x2: q.x, y2: q.y, i };
    dessinerReperes(); });
  // Simple toucher : l'objet detecte sous le doigt
  r.addEventListener('pointerup', (e) => { const q = lire(e); if (d && phase === 'objet' && Math.hypot(q.x - d.x, q.y - d.y) < r.width * .015) { const v = vus.filter((o) => Math.abs(o.x - q.x) < o.l / 2 && Math.abs(o.y - q.y) < o.h / 2).sort((a, b) => a.l * a.h - b.l * b.h)[0]; if (v) { objet = { ...v, rond: v.nom === 'sports ball' }; dessinerReperes(); } } d = null; }); }
$('revenir').addEventListener('click', () => (phase === 'longueur' ? demander('objet') : montrer('reglage')));
$('reperes').querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); if (phase === 'objet') demander('longueur'); else mesurer().catch((x) => { erreur(x); demander('objet'); }); });
$('refaire').addEventListener('click', () => demander('objet'));

async function mesurer() {
  const metres = +($('modele').value || $('longueur').value), mpx = metres / Math.hypot(ligne.x2 - ligne.x1, ligne.y2 - ligne.y1), ralenti = +$('ralenti').value; if (!(metres > 0)) throw new Error('Indique la longueur en mètres.');
  montrer('analyse'); const d = $('direct'), c = d.getContext('2d'); d.width = pellicule.l; d.height = pellicule.h; c.drawImage(await pellicule.image(objet.i), 0, 0);
  const trace = await suivreObjet(pellicule, objet.i, objet, { rond: objet.rond, ipsReel: pellicule.ips * ralenti, suivi: etape("Je suis l'objet", 0, .6) });
  if (trace.filter(Boolean).length < 5) throw new Error("J'ai perdu l'objet tout de suite. Choisis une image où il est net et entoure-le au plus près.");
  const { decor, bouge } = await suivreDecor(pellicule, trace, objet, etape('Je corrige les mouvements du téléphone', .6, 1));
  const m = vitesses(pellicule, trace, decor, mpx, ralenti, objet); if (!m) throw new Error("L'objet est visible trop peu de temps. Filme-le plus longtemps ou au ralenti.");
  resultat = { ...m, trace, decor, bouge, mpx, ralenti, objet, metres }; await chargerPolices(); afficher(); montrer('resultat'); t = 0; enLecture = true; avant = performance.now(); boucle();
}
function afficher() {
  const r = resultat, f = $('film'), k = Math.min(1, 1920 / Math.max(pellicule.l, pellicule.h)) * Math.max(1, 1080 / Math.min(pellicule.l, pellicule.h)) || 1; f.width = Math.round(pellicule.l * k / 2) * 2; f.height = Math.round(pellicule.h * k / 2) * 2;
  $('grand').textContent = nb(r.max, r.max < 20 ? 1 : 0); $('legende').textContent = 'Vitesse la plus haute';
  let dist = 0, q0 = null; r.trace.forEach((q, i) => { if (!q) return; const p = { x: q.x - r.decor[i].x, y: q.y - r.decor[i].y }; if (q0) dist += Math.hypot(p.x - q0.x, p.y - q0.y); q0 = p; });
  const lignes = [['Moyenne', nb(r.moyenne, r.moyenne < 20 ? 1 : 0) + ' km/h'], ['Distance suivie', nb(dist * r.mpx, 1) + ' m'], ['Durée', nb((pellicule.t(r.dernier) - pellicule.t(r.premier)) / r.ralenti, 2) + ' s']];
  $('mesures').replaceChildren(...lignes.map(([a, b]) => { const d = document.createElement('div'), x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = a; y.textContent = b; d.append(x, y); return d; }));
  const err = 100 * 3 * pellicule.l / 1000 / (r.metres / r.mpx); // trois milliemes de l'image d'imprecision au trace
  $('mise-en-garde').textContent = `Précision du repère : environ ${nb(Math.max(3, Math.min(60, err)))} % si l'objet passe bien de côté. S'il s'approche ou s'éloigne, la vitesse réelle est plus élevée.${r.bouge ? ' Le téléphone a bougé pendant la vidéo : son mouvement a été retiré.' : ''}`;
  const max = Math.max(5, r.max * 1.18), X = (i) => 8 + 584 * (i - r.premier) / Math.max(1, r.dernier - r.premier), Y = (v) => 160 - 140 * v / max, pts = r.v.map((v, i) => v === null ? null : `${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).filter(Boolean), im = r.v.indexOf([...r.v].filter((v) => v !== null).reduce((a, b) => Math.abs(b - r.max) < Math.abs(a - r.max) ? b : a));
  $('courbe').innerHTML = `<path d="M8 160H592" stroke="#f5f8f066" stroke-width="2"/><path d="M${pts.join('L')}" fill="none" stroke="#ffd92e" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(im)}" cy="${Y(r.v[im])}" r="8" fill="#ff7a2f" stroke="#0f4a33" stroke-width="3"/><path id="curseur" d="M0 14V160" stroke="#f5f8f0" stroke-width="2"/><text x="8" y="184" fill="#f5f8f0" font-size="19">0 s</text><text x="592" y="184" text-anchor="end" fill="#f5f8f0" font-size="19">${nb((pellicule.t(r.dernier) - pellicule.t(r.premier)) / r.ralenti, 2)} s</text>`;
  resultat.X = X;
}

/* Le film : la video, puis un arret sur la vitesse maximale */
const FIN = 2.5, duree = () => pellicule.t(pellicule.n - 1) - pellicule.t(0) + FIN;
const situer = (t) => { const d = duree() - FIN; return t < d ? { i: pellicule.indice(pellicule.t(0) + t), fin: 0 } : { i: Math.max(resultat.premier, resultat.v.findIndex((v) => v !== null && v >= resultat.max - 1e-9)), fin: t - d }; };
function dessiner(c, L, H, t, image) {
  const { i, fin } = situer(t), r = resultat, k = L / pellicule.l, u = Math.min(L, H) / 1080, q = r.trace[i], v = r.v[i];
  c.globalAlpha = 1; c.drawImage(image, 0, 0, L, H);
  const pts = []; for (let j = r.premier; j <= i; j++) if (r.trace[j]) pts.push([(r.trace[j].x - r.decor[j].x + r.decor[i].x) * k, (r.trace[j].y - r.decor[j].y + r.decor[i].y) * k]);
  c.lineCap = c.lineJoin = 'round';
  if (pts.length > 1) for (const [col, w] of [['#08201799', 18], ['#ff7a2f', 10]]) { c.strokeStyle = col; c.lineWidth = w * u; c.beginPath(); pts.forEach((p, n) => (n ? c.lineTo(...p) : c.moveTo(...p))); c.stroke(); }
  if (q && v !== null) {
    const x = q.x * k, y = q.y * k, l = r.objet.l * k, h = r.objet.h * k, s = fin ? r.max : v, val = nb(s, s < 20 ? 1 : 0), T = 150 * u;
    c.font = `800 ${T}px ${CHIFFRES}`; const w = c.measureText(val).width; c.font = `700 ${44 * u}px ${TEXTE}`; const w2 = c.measureText('km/h').width, W = w + w2 + 66 * u, Ht = 156 * u;
    let by = y - h / 2 - Ht - 44 * u; const dessous = by < 16 * u; if (dessous) by = Math.min(H - Ht - 16 * u, y + h / 2 + 44 * u); const bx = Math.max(16 * u, Math.min(L - W - 16 * u, x - W / 2));
    c.strokeStyle = '#f5f8f0'; c.lineWidth = 5 * u; c.beginPath(); if (r.objet.rond) c.arc(x, y, Math.max(l, h) * .65, 0, 7); else c.roundRect(x - l / 2, y - h / 2, l, h, 10 * u); c.stroke();
    c.beginPath(); c.moveTo(Math.max(bx + 20 * u, Math.min(bx + W - 20 * u, x)), dessous ? by : by + Ht); c.lineTo(x, dessous ? y + h / 2 : y - h / 2); c.stroke();
    c.fillStyle = '#0f4a33'; c.beginPath(); c.roundRect(bx, by, W, Ht, 12 * u); c.fill(); c.lineWidth = 4 * u; c.stroke();
    c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = '#ffd92e'; c.font = `800 ${T}px ${CHIFFRES}`; c.fillText(val, bx + 24 * u, by + 128 * u); c.fillStyle = '#f5f8f0'; c.font = `700 ${44 * u}px ${TEXTE}`; c.fillText('km/h', bx + 40 * u + w, by + 126 * u);
    if (fin) { c.font = `700 ${50 * u}px ${TEXTE}`; const m = 'Vitesse maximale', mw = c.measureText(m).width; c.fillStyle = '#ffd92e'; c.beginPath(); c.roundRect(L / 2 - mw / 2 - 30 * u, H - 130 * u, mw + 60 * u, 86 * u, 10 * u); c.fill(); c.fillStyle = '#082a1e'; c.fillText(m, L / 2 - mw / 2, H - 70 * u); }
  }
}
const film = $('film').getContext('2d', { alpha: false });
function boucle(n = performance.now()) {
  if (!resultat || $('resultat').hidden) return;
  const dt = Math.min(.1, (n - avant) / 1000); avant = n; const { i } = situer(t), b = pellicule.tout_de_suite(i);
  if (b) { dessiner(film, $('film').width, $('film').height, t, b); if (enLecture && !$('enregistrer').disabled) t = (t + dt) % duree(); $('curseur')?.setAttribute('transform', `translate(${resultat.X(Math.max(resultat.premier, Math.min(resultat.dernier, i)))} 0)`); }
  $('temps').value = t / duree(); requestAnimationFrame(boucle);
}
$('jouer').addEventListener('click', () => { enLecture = !enLecture; $('jouer').textContent = enLecture ? 'Pause' : 'Lire'; });
$('temps').addEventListener('input', () => { t = $('temps').value * (duree() - .001); enLecture = false; $('jouer').textContent = 'Lire'; });
$('enregistrer').addEventListener('click', async () => {
  const b = $('enregistrer'), texte = b.textContent, l = $('film').width, h = $('film').height; b.disabled = true;
  try { const f = await exporterVideo({ l, h, duree: duree(), ips: Math.min(60, Math.max(24, Math.round(pellicule.ips))), dessine: async (c, x) => dessiner(c, l, h, x, await pellicule.image(situer(x).i)), suivi: (x) => { b.textContent = `Création de la vidéo, ${Math.round(x * 100)} %`; } }); telecharger(f, 'radar'); window.dernierExport = f; }
  catch (e) { erreur(e); } finally { b.disabled = false; b.textContent = texte; }
});
if (import.meta.env.DEV) window.essai = { choisir, get r() { return resultat; }, get p() { return pellicule; }, poser(o, l) { objet = o; demander('longueur'); if (l) ligne = l; dessinerReperes(); }, mesurer, aller(x) { t = x; enLecture = false; } };
