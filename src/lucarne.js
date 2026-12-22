// Vise la lucarne : points selon l'endroit ou le ballon entre dans le but
import { CanvasSink } from 'mediabunny';
import { exporterVideo, telecharger } from './video.js';
import { preparerPassage } from './passage.js';
import { chargerPolices } from './rendu.js';
import { Reperage, homographie, preparer, trouverTirs } from './but.js';
import { poserReperes } from './reperes.js';
import { choisirCases, reglerPartie } from './partie.js';
import { corriger, dessiner, lireSchema, noter, schema } from './scene.js';

const $ = (id) => document.getElementById(id), nb = (x, d = 0) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
let video, sink, url, but = [7.32, 2.44], partie, joueurs = [], tirs = [], choisi = null, depuisBut, enCours = 0;
const montrer = (id) => { for (const s of ['accueil', 'reglage', 'reperes', 'analyse', 'resultat']) $(s).hidden = s !== id; if (id !== 'resultat') { $('video').pause(); speechSynthesis?.cancel(); } scrollTo(0, 0); };
function erreur(e) { console.error(e); $('erreur').textContent = e.message ?? String(e); $('erreur').hidden = false; setTimeout(() => { $('erreur').hidden = true; }, 12000); }

const lireCases = choisirCases(), lirePartie = reglerPartie({ soloSansNombre: true });
const choisir = preparerPassage({ erreur, max: 180, pret: (v) => { video = v; sink = new CanvasSink(v.piste, { poolSize: 2 }); rep.points.length = 0; rep.image = null; URL.revokeObjectURL(url); $('video').src = url = URL.createObjectURL(v.fichier); document.body.style.setProperty('--r', v.l / v.h); $('position').value = 0; montrer('reglage'); } });
document.querySelectorAll('[data-retour]').forEach((b) => b.addEventListener('click', () => { $('lecteur').pause(); enCours++; montrer('accueil'); }));
$('reglage').querySelector('form').addEventListener('submit', (e) => {
  e.preventDefault(); $('lecteur').pause(); but = [...$('but').value.split('x').map(Number), lireCases()]; partie = lirePartie(); joueurs = partie.duel ? partie.noms : []; reperer();
});

/* Reperes : les quatre coins du but, puis le ballon pose */
const instant = () => +$('debut').value + $('position').value * Math.max(0, +$('fin').value - +$('debut').value - .05);
async function reperer() { montrer('reperes'); consigne(); await charger(); }
let demande = 0;
async function charger() {
  const n = ++demande; try { const q = await sink.getCanvas(video.debut + instant()) ?? await sink.getCanvas(video.debut); if (n !== demande || !q) return; const c = new OffscreenCanvas(video.l, video.h); c.getContext('2d').drawImage(q.canvas, 0, 0, video.l, video.h); rep.image = c; rep.tracer(); } catch (e) { erreur(e); }
}
function consigne() { [$('consigne').textContent, $('aide').textContent] = rep.consigne(); $('effacer').disabled = !rep.points.length; $('reperes').querySelector('.principal').disabled = rep.points.length < 5; }
const rep = poserReperes($('image'), consigne);
$('position').addEventListener('input', charger);
document.querySelectorAll('#reperes [data-pas]').forEach((b) => b.addEventListener('click', () => { $('position').value = +$('position').value + +b.dataset.pas * .1 / Math.max(.5, $('fin').value - $('debut').value); charger(); }));
$('effacer').addEventListener('click', rep.effacer);
$('revenir').addEventListener('click', () => montrer('reglage'));
$('reperes').querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); analyser().catch((x) => { erreur(x); reperer(); }); });
$('refaire').addEventListener('click', reperer);

async function analyser() {
  const { coins, ballon } = rep.lire();
  const moi = ++enCours, g = preparer({ l: video.l, h: video.h, coins, ballon, largeurBut: but[0] }), ralenti = +$('ralenti').value; if (!g.versBut || !g.depuisBut) throw new Error('Les quatre coins ne forment pas un but. Replace-les.');
  const d = $('direct'), c = d.getContext('2d', { willReadFrequently: true, alpha: false }); d.width = g.L; d.height = g.H; c.imageSmoothingQuality = 'medium';
  const lire = (q) => { c.drawImage(q.canvas, g.x0, g.y0, g.l, g.h, 0, 0, g.L, g.H); return c.getImageData(0, 0, g.L, g.H).data; };
  $('etape').textContent = 'Je cherche les tirs'; const barre = $('analyse').querySelector('progress'); barre.value = 0; montrer('analyse');
  const vue = new Reperage(g, video.ips), b = vue.apprendre(lire(await sink.getCanvas(video.debut + instant())));
  if (!b) throw new Error('Je ne vois pas de ballon à cet endroit. Choisis un moment où il est posé et bien visible, puis touche son centre.');
  const A = +$('debut').value, B = +$('fin').value; let n = 0, souffle = performance.now();
  for await (const q of sink.canvases(video.debut + A, video.debut + B)) {
    if (moi !== enCours) return; vue.ajouter(q.timestamp - video.debut, lire(q)); n++;
    if (performance.now() - souffle > 60) { barre.value = (q.timestamp - video.debut - A) / (B - A); await new Promise((f) => setTimeout(f)); souffle = performance.now(); }
  }
  const trouves = n > 10 ? trouverTirs(vue.finir(), g, { r0: b.r, force: b.s, ralenti }) : []; if (moi !== enCours) return;
  tirs = trouves.map(({ detail, ...t }, i) => ({ ...t, joueur: partie.joueur(i) }));
  depuisBut = homographie([{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 0 }, { x: 0, y: 0 }], coins); choisi = null; await chargerPolices(); montrer('resultat'); afficher(); aller(tirs.length ? Math.max(A, tirs[0].depart - .8) : A);
  if (!tirs.length) erreur(new Error('Aucun tir trouvé. Vérifie que le ballon reste posé une seconde avant la frappe, ou ajoute tes tirs à la main avec « Ajouter un tir ici ».'));
}

/* Resultat */
const note = (t) => noter(t, but), scene = () => ({ large: video.l, depuisBut, but, tirs, scores: (l) => partie.scores(l, (t) => note(t).points).map((q) => [q.nom, q.points]) }), somme = (l) => l.reduce((s, t) => s + note(t).points, 0), vf = $('video'), pts = (n) => `${n} point${n > 1 ? 's' : ''}`;
function afficher() {
  tirs.sort((a, b) => a.arrivee - b.arrivee); const v = partie.verdict(tirs, (t) => note(t).points), duel = partie.duel && tirs.length; $('total').textContent = duel ? v.titre : nb(somme(tirs)); $('unite').textContent = duel ? `en ${tirs.length} tir${tirs.length > 1 ? 's' : ''}` : `point${somme(tirs) > 1 ? 's' : ''} en ${tirs.length} tir${tirs.length > 1 ? 's' : ''}`;
  $('classement').hidden = joueurs.length < 2; $('classement').replaceChildren(...joueurs.map((nom, i) => ({ nom, s: somme(tirs.filter((t) => t.joueur === i)), n: tirs.filter((t) => t.joueur === i).length })).sort((a, b) => b.s - a.s).map((j) => { const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('strong'); a.textContent = j.nom; b.textContent = nb(j.s); li.append(a, b); return li; }));
  $('tirs').replaceChildren(...tirs.map((t, i) => {
    const li = document.createElement('li'), b = document.createElement('button'), n = note(t), s = document.createElement('strong'), z = document.createElement('span'); b.type = 'button'; b.setAttribute('aria-pressed', t === choisi); s.textContent = n.points; z.textContent = `Tir ${i + 1} : ${n.nom}`;
    if (t.doute || t.perdu) { const q = document.createElement('em'); q.textContent = t.doute ? 'Près de la barre, à vérifier' : 'Ballon perdu en vol, à vérifier'; z.append(q); }
    b.append(s, z); b.onclick = () => { choisi = choisi === t ? null : t; aller(Math.max(0, t.depart - .5)); if (choisi) lancer(); afficher(); }; li.append(b);
    if (joueurs.length > 1) { const m = document.createElement('select'); m.setAttribute('aria-label', `Tireur du tir ${i + 1}`); joueurs.forEach((nom, k) => m.add(new Option(nom, k, false, k === t.joueur))); m.onchange = () => { t.joueur = +m.value; afficher(); }; li.append(m); }
    return li;
  }));
  $('supprimer').hidden = !choisi; $('enregistrer').disabled = !tirs.length; $('aide-schema').textContent = choisi ? `Touche le but pour déplacer l'arrivée du tir ${tirs.indexOf(choisi) + 1}.` : tirs.length ? 'Choisis un tir dans la liste pour le revoir ou le corriger.' : '';
  schema($('schema'), but, tirs, choisi); dessinerDessus();
}
$('schema').addEventListener('click', (e) => { if (choisi) { corriger(choisi, lireSchema(e, $('schema'), but)); afficher(); } });
$('supprimer').addEventListener('click', () => { tirs = tirs.filter((t) => t !== choisi); choisi = null; afficher(); });
$('ajouter').addEventListener('click', () => { vf.pause(); const t = Math.min(vf.currentTime, video.duree); choisi = { depart: Math.max(0, t - .5), arrivee: t, x: .5, y: .5, touche: true, doute: false, corrige: true, trace: [], joueur: partie.joueur(tirs.length) }; tirs.push(choisi); afficher(); $('schema').scrollIntoView({ block: 'center' }); });

/* Lecture */
function dessinerDessus() { const r = $('dessus'), e = Math.min(1, 1600 / Math.max(video.l, video.h)); if (r.width !== Math.round(video.l * e)) { r.width = Math.round(video.l * e); r.height = Math.round(video.h * e); } const c = r.getContext('2d'); c.clearRect(0, 0, r.width, r.height); if (depuisBut) dessiner(c, r.width, r.height, vf.currentTime, scene()); $('temps').value = (vf.currentTime - +$('debut').value) / Math.max(.1, $('fin').value - $('debut').value); }
let avant = 0;
function parler(t) { const n = note(t), qui = joueurs.length > 1 ? joueurs[t.joueur] + ', ' : ''; if (!$('voix').checked || !window.speechSynthesis) return; const m = new SpeechSynthesisUtterance(`${qui}${n.nom.toLowerCase()} ! ${n.points ? pts(n.points) : 'Zéro'}`); m.lang = 'fr-FR'; m.rate = 1.1; speechSynthesis.cancel(); speechSynthesis.speak(m); }
function boucle() {
  if ($('resultat').hidden || vf.paused) return; const t = vf.currentTime; for (const q of tirs) if (q.arrivee > avant && q.arrivee <= t && t - avant < .6) parler(q); avant = t;
  if (t >= +$('fin').value - .02) vf.pause(); dessinerDessus(); requestAnimationFrame(boucle);
}
const aller = (t) => { vf.currentTime = avant = t; }, lancer = () => vf.play().catch((e) => { if (e.name !== 'AbortError') erreur(e); });
vf.addEventListener('play', () => { $('jouer').textContent = 'Pause'; avant = vf.currentTime; boucle(); }); vf.addEventListener('pause', () => { $('jouer').textContent = 'Lire'; }); vf.addEventListener('seeked', () => { if (!$('resultat').hidden) dessinerDessus(); });
$('jouer').addEventListener('click', () => { if (!vf.paused) return vf.pause(); if (vf.currentTime >= +$('fin').value - .05) aller(+$('debut').value); lancer(); });
$('temps').addEventListener('input', () => { vf.pause(); aller(+$('debut').value + $('temps').value * ($('fin').value - $('debut').value)); });

$('enregistrer').addEventListener('click', async () => {
  const b = $('enregistrer'), texte = b.textContent, e = Math.min(1, 1920 / Math.max(video.l, video.h)), l = Math.round(video.l * e / 2) * 2, h = Math.round(video.h * e / 2) * 2, ips = Math.min(60, Math.max(24, Math.round(video.ips))), T = []; b.disabled = true; vf.pause();
  for (const q of tirs) for (let t = Math.max(T.length ? T.at(-1) + 1 / ips : 0, q.depart - .7), z = Math.min(video.duree - .02, q.arrivee + 1.8); t < z; t += 1 / ips) T.push(t); // un tir apres l'autre, sans les temps morts
  try {
    const images = new CanvasSink(video.piste, { width: l, height: h, fit: 'fill', poolSize: 2 }).canvasesAtTimestamps(T.map((t) => video.debut + t)); let i = 0;
    const f = await exporterVideo({ l, h, duree: T.length / ips, ips, dessine: async (c) => { const q = (await images.next()).value; if (q) c.drawImage(q.canvas, 0, 0, l, h); dessiner(c, l, h, T[Math.min(i++, T.length - 1)], scene()); }, suivi: (x) => { b.textContent = `Création de la vidéo, ${Math.round(x * 100)} %`; } });
    telecharger(f, 'vise-la-lucarne'); if (import.meta.env.DEV) window.dernierExport = f;
  } catch (x) { erreur(x); } finally { b.disabled = false; b.textContent = texte; }
});
if (import.meta.env.DEV) window.essai = { choisir, get tirs() { return tirs; }, poser(l) { rep.points = l.map(([x, y]) => ({ x, y })); consigne(); rep.tracer(); }, analyser, aller };
