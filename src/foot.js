import { exporterVideo, extraireImages, ouvrirVideo, telecharger } from './video.js';
import { ancrerAppui, chargerModeles, lisser, suivreBallon, suivreBallonDepuis, suivreCorps } from './corps.js';
import { conseiller, mesurer, tailleApparente, trouverFrappe, trouverPied } from './tir.js';
import { H, L, Replay, chargerPolices } from './rendu.js';
import { preparerPassage } from './passage.js';
import { carnet } from './carnet.js';

const $ = (id) => document.getElementById(id), nb = (x, d = 0) => (+x.toFixed(d) + 0).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
let video, tir, replay, t = 0, enLecture = true, avant = 0;
const montrer = (id) => { for (const s of ['accueil', 'reglage', 'analyse', 'resultat']) $(s).hidden = s !== id; scrollTo(0, 0); };
function erreur(e) { console.error(e); $('erreur').textContent = e.message ?? String(e); $('erreur').hidden = false; setTimeout(() => { $('erreur').hidden = true; }, 12000); }

/* 1 et 2. Choisir la video, garder le bon passage */
const choisir = preparerPassage({ erreur, max: 12, pret: (v) => { video = v; montrer('reglage'); chargerModeles().catch(() => {}); } });
try { $('taille').value = localStorage.getItem('taille') ?? 178; } catch {}
$('reglage').querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); analyser().catch((x) => { erreur(x); montrer('reglage'); }); });
document.querySelectorAll('[data-retour]').forEach((b) => b.addEventListener('click', () => { $('lecteur').pause(); replay = null; montrer('accueil'); ouvrirCarnet(); }));

/* 3. Analyser, en montrant le squelette en direct */
async function analyser() {
  const taille = Math.max(80, Math.min(220, +$('taille').value || 178)), ralenti = +$('ralenti').value; try { localStorage.setItem('taille', taille); } catch {}
  $('lecteur').pause(); montrer('analyse');
  const etape = (texte, a, b) => { $('etape').textContent = texte; return (x) => { $('analyse').querySelector('progress').value = a + (b - a) * x; }; };
  const pellicule = await extraireImages(video, video.debut + +$('debut').value, video.debut + +$('fin').value, { cote: 1600, suivi: etape('Je découpe la vidéo', 0, .2) });
  const d = $('direct'), c = d.getContext('2d'); d.width = pellicule.l; d.height = pellicule.h;
  const directe = async (i) => c.drawImage(await pellicule.image(i), 0, 0);
  await directe(0); const avance = etape('Je suis ton corps', .2, .75);
  const brutes = await suivreCorps(pellicule, { suivi: (x, i) => { avance(x); if (i % 2 === 0) directe(i); } });
  const poses = lisser(brutes, pellicule.ips * ralenti), defaut = trouverPied(pellicule, poses), corps = tailleApparente(poses);
  const ballon = await suivreBallon(pellicule, poses, { pivot: defaut.i, corps, ralenti, suivi: etape('Je cherche le ballon', .75, 1) });
  const { i: frappe, cote } = trouverFrappe(pellicule, poses, ballon.trace, defaut, corps, ralenti);
  tir = { pellicule, brutes, corps, frappe, trace: ballon.trace, rayon: ballon.r, cote, taille, ralenti, trouve: ballon.trouve, date: Date.now() };
  await chargerPolices(); calculer(); montrer('resultat');
  t = 0; enLecture = true; boucle();
  garder();
}
function calculer() {
  tir.poses = lisser(ancrerAppui(tir.brutes, tir.frappe, tir.cote, tir.pellicule.ips * tir.ralenti, tir.corps), tir.pellicule.ips * tir.ralenti);
  tir.mesures = mesurer(tir); tir.conseils = conseiller(tir.mesures);
  replay = new Replay(tir); afficherBilan();
  $('image').max = tir.pellicule.n - 1; $('image').value = tir.frappe; retoucher();
}
function afficherBilan() {
  const m = tir.mesures, v = m.vBallon ?? m.vPied;
  $('grand').textContent = nb(v); $('legende').textContent = m.vBallon ? 'Vitesse du ballon juste après la frappe' : "Vitesse de ton pied. Le ballon n'a pas été suivi : montre-le dans « Corriger l'analyse ».";
  const lignes = [m.vBallon && ['Vitesse du pied', nb(m.vPied) + ' km/h'], m.depart !== null && ['Angle de départ', nb(m.depart) + '°'], ['Armé du genou', nb(m.arme) + '°'], ["Genou d'appui", nb(m.genouAppui) + '°'], ['Buste', nb(Math.abs(m.buste)) + '° ' + (m.buste < 0 ? 'arrière' : 'avant')], m.ecart !== null && ['Ballon devant l\'appui', nb(m.ecart) + ' cm']].filter(Boolean);
  $('mesures').replaceChildren(...lignes.map(([a, b]) => { const d = document.createElement('div'), x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = a; y.textContent = b; d.append(x, y); return d; }));
  $('cartons').replaceChildren(...tir.conseils.slice(0, 3).map((k) => { const a = document.createElement('article'), h = document.createElement('h2'), p = document.createElement('p'); a.className = 'carton' + (k.bien ? ' bien' : ''); h.textContent = k.titre; p.textContent = k.texte; a.append(h, p); return a; }));
}

/* 4. Le film */
const film = $('film').getContext('2d', { alpha: false });
function boucle(maintenant = performance.now()) {
  if (!replay || $('resultat').hidden) return;
  const dt = Math.min(.1, (maintenant - avant) / 1000); avant = maintenant;
  if (replay.dessinerVite(film, t) && enLecture && !$('enregistrer').disabled) t = (t + dt) % replay.duree;
  $('temps').value = t / replay.duree;
  requestAnimationFrame(boucle);
}
$('jouer').addEventListener('click', () => { enLecture = !enLecture; $('jouer').textContent = enLecture ? 'Pause' : 'Lire'; });
$('temps').addEventListener('input', () => { t = $('temps').value * (replay.duree - .001); enLecture = false; $('jouer').textContent = 'Lire'; });
$('enregistrer').addEventListener('click', async () => {
  const b = $('enregistrer'), texte = b.textContent; b.disabled = true;
  try { const f = await exporterVideo({ l: L, h: H, duree: replay.duree, dessine: (c, x) => replay.dessinerVraiment(c, x), suivi: (x) => { b.textContent = `Création de la vidéo, ${Math.round(x * 100)} %`; } }); telecharger(f, 'mon-tir'); window.dernierExport = f; }
  catch (e) { erreur(e); } finally { b.disabled = false; b.textContent = texte; }
});

/* 5. Corriger */
async function retoucher() {
  const i = +$('image').value, r = $('retouche'), c = r.getContext('2d'), f = tir.pellicule, b = await f.image(i); if (i !== +$('image').value) return;
  r.width = f.l; r.height = f.h; c.drawImage(b, 0, 0); const q = tir.trace[i], e = f.l / 500;
  if (q) { c.lineWidth = 3 * e; c.strokeStyle = '#ff7a2f'; c.beginPath(); c.arc(q.x, q.y, tir.rayon * 1.4, 0, 7); c.stroke(); }
  $('etat-retouche').textContent = `Image ${i + 1} sur ${f.n}${i === tir.frappe ? ', la frappe' : ''}${q ? '' : ', ballon non suivi ici'}`;
}
$('image').addEventListener('input', retoucher);
document.querySelectorAll('[data-pas]').forEach((b) => b.addEventListener('click', () => { $('image').value = +$('image').value + +b.dataset.pas; retoucher(); }));
$('ici').addEventListener('click', () => { tir.frappe = +$('image').value; calculer(); garder(); });
$('autre-pied').addEventListener('click', () => { tir.cote = tir.cote === 'gauche' ? 'droite' : 'gauche'; calculer(); garder(); });
$('retouche').addEventListener('click', async (e) => {
  const r = $('retouche'), z = r.getBoundingClientRect(), i = +$('image').value; $('etat-retouche').textContent = 'Je suis le ballon depuis ce point';
  const x = (e.clientX - z.left) / z.width * r.width, y = (e.clientY - z.top) / z.height * r.height;
  const deja = tir.trace[i]; if (deja && Math.hypot(deja.x - x, deja.y - y) < tir.rayon * .8) { $('etat-retouche').textContent = 'Le ballon est déjà bien suivi sur cette image.'; return; }
  // La correction vaut d'un seul cote de la frappe, sauf si le ballon n'a jamais ete trouve
  const cotes = tir.trace.some(Boolean) ? (i > tir.frappe ? { de: tir.frappe + 1 } : { a: tir.frappe }) : {};
  try { const { trace } = await suivreBallonDepuis(tir.pellicule, i, x, y, tir.rayon, tir.frappe, { ralenti: tir.ralenti, trace: tir.trace, ...cotes }); tir.trace = trace; calculer(); $('image').value = i; retoucher(); garder(); } catch (x2) { erreur(x2); }
});

/* 6. Garder les tirs pour se comparer */
function garder() {
  const { mesures: m, pellicule: f, poses, frappe, ralenti, cote, date } = tir, pas = Math.max(1, Math.floor(poses.length / 150)), g = { r: [], p: [], cote, sens: m.sens };
  for (let i = 0; i < poses.length; i += pas) { const p = poses[i].p, x = (p[23].x + p[24].x) / 2, y = (p[23].y + p[24].y) / 2; g.r.push((f.t(i) - f.t(frappe)) / ralenti); g.p.push(p.map((q) => [+((q.x - x) / m.corps).toFixed(4), +((q.y - y) / m.corps).toFixed(4)])); }
  carnet.garder({ date, v: m.vBallon ?? m.vPied, ballon: !!m.vBallon, pied: m.vPied, squelette: g }).then(listerFantomes).catch(console.warn);
}
const nommer = (x) => `${new Date(x.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}, ${nb(x.v)} km/h`;
async function listerFantomes() {
  const autres = (await carnet.tous()).filter((x) => x.date !== tir.date), s = $('fantome'), choix = s.value; s.parentElement.hidden = !autres.length;
  s.replaceChildren(new Option('Aucun autre tir', ''), ...autres.map((x) => new Option(nommer(x), x.date))); s.value = choix;
}
$('fantome').addEventListener('change', async (e) => { const x = (await carnet.tous()).find((y) => y.date === +e.target.value); tir.fantome = x?.squelette; replay = new Replay(tir); t = 0; });
async function ouvrirCarnet() {
  const tous = await carnet.tous().catch(() => []); $('carnet').hidden = !tous.length;
  $('carnet').querySelector('ul').replaceChildren(...tous.map((x) => { const li = document.createElement('li'), v = document.createElement('strong'), d = document.createElement('span'), b = document.createElement('button'); v.textContent = `${nb(x.v)} km/h`; d.textContent = `${x.ballon ? 'Ballon' : 'Pied'}, ${new Date(x.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`; b.textContent = 'Effacer'; b.className = 'secondaire'; b.onclick = async () => { await carnet.effacer(x.date); ouvrirCarnet(); }; li.append(v, d, b); return li; }));
}
ouvrirCarnet();
if (import.meta.env.DEV) { window.essai = { choisir, get tir() { return tir; }, get replay() { return replay; }, aller(x) { t = x; enLecture = false; } }; }
