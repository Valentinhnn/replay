// Vise la lucarne en direct : la camera, le jeu et les annonces. L'analyse est dans direct-travail.js
import { homographie, preparer } from './but.js';
import { poserReperes } from './reperes.js';
import { choisirCases, reglerPartie } from './partie.js';
import { gris, retrouver } from './decor.js';
import { corriger, dessiner, lireSchema, noter, schema } from './scene.js';

const $ = (id) => document.getElementById(id), vf = $('video'), maintenant = () => performance.now() / 1000, CARRE = [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 0 }, { x: 0, y: 0 }];
const travail = new Worker(new URL('./direct-travail.js', import.meta.url), { type: 'module' });
const lireCases = choisirCases(), lirePartie = reglerPartie();
let partie, but, flux, g, depuisBut, versBut, tirs = [], choisi = null, enJeu = false, serie = 0, enVol = 0, dernier = -1, tVideo = 0, veilleuse, son, aAnnoncer = [], perdu = null, viser = false, finA = 0, pause = null, rappel = 0, glisse = { x: 0, y: 0 }, recale = false, horsPlace = false, compteur = 0, tourne = false, rayon = 0, auto = null, debut = 0, horloge = null, dernierEnvoi = 0;
const zone = document.createElement('canvas'), cz = zone.getContext('2d', { willReadFrequently: true, alpha: false });
const montrer = (id) => { for (const s of ['partie', 'camera', 'reperes', 'bilan']) $(s).hidden = s !== id; document.body.classList.toggle('en-jeu', id === 'camera'); scrollTo(0, 0); };
function erreur(e) { console.error(e); $('erreur').textContent = e.message ?? String(e); $('erreur').hidden = false; clearTimeout(erreur.t); erreur.t = setTimeout(() => { $('erreur').hidden = true; }, 9000); }
const note = (t) => noter(t, but), points = (t) => note(t).points, scene = () => ({ large: rep.image.width, depuisBut, but, tirs, scores: (l) => partie.scores(l, points).map((q) => [q.nom, q.points]) });

/* Son : une voix pour les points, un bip quand le ballon est pret */
function dire(texte) { if (!window.speechSynthesis) return; const m = new SpeechSynthesisUtterance(texte); m.lang = 'fr-FR'; m.rate = 1.1; speechSynthesis.speak(m); }
function bip() { if (!son) return; const o = son.createOscillator(), v = son.createGain(), t = son.currentTime; o.frequency.value = 880; v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(.5, t + .02); v.gain.exponentialRampToValueAtTime(.0001, t + .22); o.connect(v).connect(son.destination); o.start(t); o.stop(t + .25); }
async function rester() { try { veilleuse = await navigator.wakeLock?.request('screen'); } catch {} } // l'ecran ne s'eteint pas

/* Camera */
async function ouvrir() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('La caméra n\'est pas accessible ici. Ouvre cette page sur ton téléphone, avec une adresse en https.');
  try { flux = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30, max: 60 } } }); }
  catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'La caméra est bloquée. Autorise-la dans les réglages du navigateur pour ce site, puis réessaie.' : e.name === 'NotFoundError' ? 'Aucune caméra trouvée sur cet appareil.' : 'La caméra ne s\'ouvre pas. Ferme les autres applis qui l\'utilisent, puis réessaie.'); }
  vf.srcObject = flux; flux.getVideoTracks()[0].addEventListener('ended', async () => { if (!enJeu) return; const l = tirs.length; try { await ouvrir(); return; } catch {} if (!enJeu) return; // coupee par le telephone : on la rouvre, sinon on s'arrete la
    if (l) finir(); else quitter(); flux = null; vf.srcObject = null; dire('La caméra s\'est arrêtée. La partie est gardée.'); erreur(new Error(l ? 'La caméra s\'est arrêtée. Touche « Reprendre la partie » : les points sont gardés.' : 'La caméra s\'est arrêtée. Rouvre-la pour continuer.')); }); await vf.play();
}
function quitter() { arreter(); flux?.getTracks().forEach((t) => t.stop()); flux = null; vf.srcObject = null; veilleuse?.release?.().catch(() => {}); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); montrer('partie'); }
document.querySelectorAll('[data-quitter]').forEach((b) => b.addEventListener('click', quitter));
$('partie').querySelector('form').addEventListener('submit', async (e) => {
  e.preventDefault(); recale = false; partie = lirePartie(); but = [...$('but').value.split('x').map(Number), lireCases()]; tirs = []; const b = e.target.querySelector('.principal'); b.disabled = true;
  try { son ??= new (window.AudioContext ?? window.webkitAudioContext)(); son.resume(); } catch {} speechSynthesis?.speak(new SpeechSynthesisUtterance(' ')); // le son doit etre debloque par un toucher
  try { if (!vf.src) await ouvrir(); rep.points = []; cadrer(); } catch (x) { erreur(x); } finally { b.disabled = false; }
});
function cadrer() { arreter(); $('cadrage').querySelector('p').textContent = tirs.length ? 'Remets le but entier et le ballon posé dans l\'image, puis lâche le téléphone. Les points sont gardés.' : 'Cadre le but entier et le ballon posé, puis lâche le téléphone.'; $('cadrage').querySelector('[data-quitter]').hidden = !!tirs.length; $('pause').hidden = true; $('cadrage').hidden = false; $('jeu').hidden = true; const r = $('dessus'); r.getContext('2d').clearRect(0, 0, r.width, r.height); montrer('camera'); taille(); }
const taille = () => { if (vf.videoWidth) document.body.style.setProperty('--r', vf.videoWidth / vf.videoHeight); };
vf.addEventListener('resize', () => { taille(); if (enJeu) tourner(); });
// L'image a-t-elle tourne depuis les reperes ? Une autre definition, meme forme, ne gene pas. Sinon : pause, et ca repart quand elle est revenue
function tourner() { if (!vf.videoWidth) return; const avant = tourne; tourne = Math.abs(vf.videoWidth / vf.videoHeight / (rep.image.width / rep.image.height) - 1) > .03; if (tourne === avant) return; if (tourne) mettreEnPause(); else if (pause) { auto = { t: 0, essais: 0 }; textePause(); } }
vf.addEventListener('loadedmetadata', taille);

/* Reperes sur une image figee */
function consigne() { [$('consigne').textContent, $('aide').textContent] = rep.consigne(); if (rep.retrouve && rep.points.length === 4) $('aide').textContent = 'J\'ai retrouvé le but. Vérifie que le cadre jaune suit les poteaux, puis touche le centre du ballon.'; $('reperes').querySelector('.principal').textContent = tirs.length ? 'Reprendre la partie' : 'Commencer'; $('effacer').disabled = !rep.points.length; $('reperes').querySelector('.principal').disabled = rep.points.length < 5; }
const rep = poserReperes($('image'), consigne);
const copier = () => { const c = document.createElement('canvas'); c.width = vf.videoWidth; c.height = vf.videoHeight; c.getContext('2d').drawImage(vf, 0, 0); return c; };
function figer() { if (!vf.videoWidth) return erreur(new Error('La caméra n\'est pas encore prête. Attends une seconde.')); const c = copier(); replacer(c); rep.image = c; montrer('reperes'); consigne(); rep.tracer(); }
// Nouvelle image : on cherche ou est passe le but. Le ballon, lui, a pu changer de place : on le redemande
function replacer(c) {
  const a = rep.image, p = rep.points; rep.retrouve = false; if (!a || p.length < 4) { if (a && a.width !== c.width) rep.points = []; return; } rep.points = []; if (a.width !== c.width || a.height !== c.height) return;
  const pas = Math.max(1, Math.round(c.width / 384)), lu = (q) => gris(q.getContext('2d').getImageData(0, 0, q.width, q.height).data, q.width, q.height, pas); try { const r = retrouver(lu(a), lu(c), p.slice(0, 4).map((q) => ({ x: q.x / pas, y: q.y / pas }))); if (r) { rep.points = r.coins.map((q) => ({ x: q.x * pas, y: q.y * pas })); rep.retrouve = true; } } catch (e) { console.warn(e); }
}
$('figer').addEventListener('click', figer); $('effacer').addEventListener('click', rep.effacer); $('revenir').addEventListener('click', cadrer); $('recadrer').addEventListener('click', () => { recale = true; cadrer(); }); $('recaler').addEventListener('click', () => { recale = true; arreter(); $('pause').hidden = true; figer(); });
$('reperes').querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); const b = $('reperes').querySelector('.principal'); b.disabled = true; b.textContent = 'Un instant…'; try { commencer(); } catch (x) { consigne(); erreur(x); } });
travail.onerror = () => { consigne(); erreur(new Error('L\'analyse ne démarre pas sur ce navigateur. Mets-le à jour, ou essaie avec Chrome ou Safari.')); };
function commencer() {
  const { coins, ballon } = rep.lire(), l = rep.image.width, h = rep.image.height, reperes = { l, h, coins, ballon, largeurBut: but[0] }; g = preparer(reperes); if (!g.versBut || !g.depuisBut) throw new Error('Les quatre coins ne forment pas un but. Replace-les.');
  depuisBut = homographie(CARRE, coins); versBut = homographie(coins, CARRE); zone.width = g.L; zone.height = g.H; cz.imageSmoothingQuality = 'medium';
  const pixels = lire(rep.image); travail.postMessage({ reperes, pixels, n: serie = ++compteur }, [pixels.buffer]);
}
// La camera peut changer de definition en route : tout reste compte dans l'image des reperes
const lire = (source, q = g, c = cz, ref = rep.image) => { const k = (source.videoWidth || source.width) / ref.width; c.fillStyle = '#000'; c.fillRect(0, 0, q.L, q.H); c.drawImage(source, q.x0 * k, q.y0 * k, q.l * k, q.h * k, 0, 0, q.L, q.H); return c.getImageData(0, 0, q.L, q.H).data; };

/* Le jeu */
function jouer() { enJeu = true; enVol = 0; dernier = -1; horloge = null; auto = null; debut = dernierEnvoi = maintenant(); tourne = false; vf.play().catch(() => {}); perdu = null; pause = null; horsPlace = false; $('pause').hidden = true; glisse = { x: 0, y: 0 }; aAnnoncer = aAnnoncer.filter((t) => tirs.includes(t)); finA = partie.tour(tirs.length).fini ? maintenant() + 3 : 0; viser = false; $('cadrage').hidden = true; $('jeu').hidden = false; $('message').hidden = true; etat('cherche'); montrer('camera'); taille(); majTour(); rester(); tourner(); if (matchMedia('(pointer: coarse)').matches) document.documentElement.requestFullscreen?.().catch(() => {}); suivante(); requestAnimationFrame(boucle); if (recale) { recale = false; reprise('C\'est recalé.'); } }
function arreter() { enJeu = false; pause = null; auto = null; serie = ++compteur; travail.postMessage({}); speechSynthesis?.cancel(); }
const etat = (e) => { $('etat').dataset.etat = e; $('etat').textContent = { cherche: 'Pose le ballon', pret: 'Ballon prêt, tire !', vol: 'Tir en cours' }[e]; };
function aQui() { const t = partie.tour(tirs.length); return t.fini ? '' : partie.duel ? `À ${partie.noms[t.joueur]}, frappe ${t.frappe} sur ${partie.frappes}.` : `Frappe ${t.frappe} sur ${partie.frappes}.`; }
function reprise(debut) { const q = aQui(); dire(`${debut} ${q ? 'On reprend. ' + q : ''}`); message(`${debut} ${q}`, 6); }
/* Le telephone a bouge : le jeu s'arrete, les points restent. Il repart seul si le telephone revient en place, sinon « Recaler » */
function textePause(perduDeVue = false) {
  $('pause').querySelector('h2').textContent = tourne ? 'L\'image a tourné' : perduDeVue ? auto?.coins ? 'Je ne vois pas le ballon' : 'Je ne retrouve pas le but' : tirs.length ? 'Le téléphone a bougé' : 'Je me recale';
  $('pause').querySelector('p').textContent = tourne ? 'Remets le téléphone dans le même sens qu\'au départ.' : perduDeVue ? auto?.coins ? 'Repose le ballon à sa place, ou touche « Recaler » pour montrer où il est.' : 'Mets le but entier et le ballon posé dans l\'image, ou touche « Recaler ».' : 'Pose le téléphone avec le but entier et le ballon dans l\'image, puis lâche-le : ça repart tout seul.';
}
function mettreEnPause() {
  const deja = !!pause; pause = maintenant(); rappel = 1; perdu = null; viser = false; auto = { t: 0, essais: 0 }; textePause(); $('message').hidden = true; $('pause').hidden = false; $('jeu').hidden = true; if (deja && !tourne) return; speechSynthesis?.cancel();
  dire(tourne ? 'L\'image a tourné. Remets le téléphone dans le même sens.' : !tirs.length && pause - debut < 4 ? 'Je me recale. Lâche le téléphone.' : 'Stop ! Le téléphone a bougé. Les points sont gardés. Repose-le avec le but et le ballon dans l\'image, je me recale.');
}
/* Pendant la pause : des que l'image est stable, on cherche ou sont passes le but et le ballon, et la partie repart sans rien toucher */
const mini = document.createElement('canvas'), cm = mini.getContext('2d', { willReadFrequently: true }), zone2 = document.createElement('canvas'), cz2 = zone2.getContext('2d', { willReadFrequently: true, alpha: false }); mini.width = 96; mini.height = 54;
function seRecaler(t) {
  if (!auto || auto.attend || tourne || t < auto.t || !vf.videoWidth) return; auto.t = t + .4; cm.drawImage(vf, 0, 0, 96, 54); const p = cm.getImageData(0, 0, 96, 54).data, a = auto.vue; auto.vue = p; if (!a) return;
  const ecart = (q) => { let d = 0; for (let i = 1; i < p.length; i += 4) d += Math.abs(p[i] - q[i]); return d / (96 * 54); }; if (ecart(a) > 5) return; // il bouge encore
  const c = auto.image = document.createElement('canvas'), i = rep.image; c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(vf, 0, 0, c.width, c.height); auto.essais++; auto.t = t + (auto.essais < 6 || auto.coins ? .6 : 3); auto.attend = true;
  if (auto.coins && ecart(auto.vueCoins) < 5) return butRetrouve(auto.coins); // but deja retrouve, il ne manque que le ballon
  auto.coins = null; auto.vueCoins = p; auto.pas = Math.max(1, Math.round(c.width / 384)); travail.postMessage({ chercher: { a: petit(i, auto.pas), b: petit(c, auto.pas), coins: rep.lire().coins.map((q) => ({ x: q.x / auto.pas, y: q.y / auto.pas })) }, n: serie });
}
const petit = (q, pas) => gris(q.getContext('2d').getImageData(0, 0, q.width, q.height).data, q.width, q.height, pas);
function rate2() { // au bout de quelques essais, dire ce qui manque
  auto.attend = false; if (auto.coins ? (auto.sansBallon = (auto.sansBallon ?? 0) + 1) !== 6 : auto.essais !== 8) return; textePause(true); dire(auto.coins ? 'Je vois le but, mais pas le ballon. Repose-le à sa place.' : 'Je ne retrouve pas le but. Remets-le en entier dans l\'image, ou touche Recaler.');
}
function butRetrouve(l) { // le ballon est cherche la ou il devrait etre, avec la bonne taille
  if (!l) return rate2(); auto.coins = l; const coins = l.map((p) => ({ x: p.x * auto.pas, y: p.y * auto.pas })), av = rep.lire(), H = homographie(av.coins, coins), ballon = H?.(av.ballon.x, av.ballon.y), i = auto.image; if (!ballon || !(ballon.x > 0 && ballon.y > 0 && ballon.x < i.width && ballon.y < i.height)) return rate2();
  const reperes = { l: i.width, h: i.height, coins, ballon, largeurBut: but[0] }, q = preparer(reperes); if (!q.versBut || !q.depuisBut) return rate2(); const z = (c) => Math.hypot(c[1].x - c[0].x, c[1].y - c[0].y); zone2.width = q.L; zone2.height = q.H; cz2.imageSmoothingQuality = 'medium';
  const pixels = lire(i, q, cz2, i); auto.n = ++compteur; auto.suite = { coins, ballon, g: q }; travail.postMessage({ reperes, pixels, n: auto.n, rayon: rayon * z(coins) / z(av.coins) * q.e }, [pixels.buffer]);
}
// Le ballon doit etre vu deux fois au meme endroit : sinon on se calerait pendant que quelqu'un le pose
function recaleSeul(m) {
  const { coins, g: q } = auto.suite, ballon = { x: q.x0 + m.ballon.x / q.e, y: q.y0 + m.ballon.y / q.e }, R = m.ballon.r / q.e, a = auto.vu; auto.vu = { ballon, R };
  if (!a || Math.hypot(a.ballon.x - ballon.x, a.ballon.y - ballon.y) > .5 * R || a.R / R > 1.7 || a.R / R < .6) { auto.attend = false; auto.essais = Math.min(auto.essais, 3); auto.t = maintenant() + .3; return; }
  rep.image = auto.image; rep.points = [...coins, ballon]; g = q; depuisBut = homographie(CARRE, coins); versBut = homographie(coins, CARRE); zone.width = g.L; zone.height = g.H; cz.imageSmoothingQuality = 'medium'; serie = m.n; rayon = R; recale = true; speechSynthesis?.cancel(); jouer(); }
function majTour(annonce) {
  const t = partie.tour(tirs.length), n = `Frappe ${t.frappe} sur ${partie.frappes}`; $('tour').textContent = t.fini ? 'Partie finie' : partie.duel ? `${partie.noms[t.joueur]} : ${n.toLowerCase()}` : n; $('corriger').disabled = $('annuler').disabled = !tirs.length;
  if (annonce && partie.duel && !t.fini && t.debut && tirs.length) dire(`À toi, ${partie.noms[t.joueur]}`); return t;
}
// L'heure de l'image vient de la camera, mais certains telephones la donnent fausse ou figee : on avance alors avec la montre
function heure(media, montre) { const h = horloge; if (!h) { horloge = { t: 0, media, montre }; return 0; } const a = montre - h.montre, b = media - h.media; h.t += Number.isFinite(b) && b > 0 && Math.abs(b - a) < .25 ? b : Math.max(0, a); h.media = media; h.montre = montre; return h.t; }
const suivante = () => { if (!enJeu) return; const n = serie; if (vf.requestVideoFrameCallback) vf.requestVideoFrameCallback((q, m) => { if (n !== serie) return; envoyer(heure(m.mediaTime, q / 1000)); suivante(); }); else requestAnimationFrame((q) => { if (n !== serie) return; envoyer(heure(vf.currentTime, q / 1000)); suivante(); }); };
function envoyer(t) { dernierEnvoi = maintenant(); if (!enJeu || tourne || !vf.videoWidth || (t - dernier < 1 / 36 && t >= dernier) || enVol > 12) return; dernier = tVideo = t; const pixels = lire(vf); enVol++; travail.postMessage({ t, pixels, n: serie }, [pixels.buffer]); }
travail.onmessage = ({ data: m }) => {
  if (import.meta.env.DEV) window.essai?.ecoute?.(m);
  if (m.type === 'retrouve') { if (auto && pause && m.n === serie) butRetrouve(m.coins); return; } if (auto?.n && m.n === auto.n && pause) return m.type === 'pose' ? recaleSeul(m) : m.type === 'sans-ballon' ? rate2() : undefined;
  if (m.type === 'sans-ballon' && m.n === serie) return consigne(), erreur(new Error('Je ne vois pas de ballon à cet endroit. Glisse le rond sur le ballon posé, ou recadre.')); if (m.type === 'pose' && m.n === serie) { rayon = m.ballon.r / g.e; return jouer(); } if (m.type === 'libre') { enVol = Math.max(0, enVol - 1); return; }
  if (!enJeu || m.n !== serie) return;
  if (m.type === 'pret') { etat('pret'); if (perdu && tVideo - perdu.t < 4) perdu = null; if (!partie.tour(tirs.length).fini) bip(); } // le ballon a juste ete replace : pas un tir
  if (m.type === 'annule') etat('pret'); if (m.type === 'frappe') { etat('vol'); if (perdu) rate(); } if (m.type === 'rien') { etat('cherche'); perdu = { t: tVideo }; }
  if (m.type === 'bouge') { horsPlace = true; if (partie.tour(tirs.length).fini) return; return mettreEnPause(); } if (m.type === 'decale' || m.type === 'revenu') glisse = { x: m.x, y: m.y };
  if (m.type === 'revenu') horsPlace = false; if (m.type === 'revenu' && pause && !tourne) { pause = null; auto = null; $('pause').hidden = true; $('jeu').hidden = false; etat('cherche'); speechSynthesis?.cancel(); reprise('Le téléphone est revenu en place.'); } if (pause && m.type !== 'tir') return;
  if (m.type === 'secousse') { etat('cherche'); perdu = null; message('Le téléphone a tremblé pendant ce tir. Il ne compte pas : à refaire.', 8); dire('Le téléphone a tremblé. Tir à refaire.'); }
  if (m.type === 'tir') { etat('cherche'); perdu = null; const t = m.tir, d = maintenant() + .05 - t.depart; t.depart += d; t.arrivee += d; for (const q of t.trace) q.t += d; ajouter(t); } // la trajectoire est rejouee sur l'image
};
function ajouter(t) { if (partie.tour(tirs.length).fini) return; tirs.push(t); aAnnoncer.push(t); }
function rate() { perdu = null; const t = maintenant(); ajouter({ depart: t, arrivee: t, x: .5, y: .5, trace: [], rate: true }); }
function annoncer(t) {
  const n = note(t); dire(`${n.nom} ! ${n.points ? n.points + ' points' : 'Zéro'}`); if (t.rate) message('Tir non reconnu, compté 0. Touche «\u00a0Corriger\u00a0» pour placer le ballon.', 8); else if (t.doute || t.perdu) message(t.doute ? 'Près de la barre : corrige si besoin.' : 'Ballon perdu en vol : corrige si besoin.', 8);
  if (majTour(true).fini) { const v = partie.verdict(tirs, points); dire(partie.duel ? v.egalite ? `Égalité, ${v.a.points} partout` : `${v.a.nom} gagne, ${v.a.points} à ${v.b.points}` : `Partie finie, ${v.titre}`); finA = maintenant() + 4; }
}
function message(texte, s) { $('message').textContent = texte; $('message').hidden = false; clearTimeout(message.t); message.t = setTimeout(() => { $('message').hidden = true; }, s * 1000); }
function boucle() {
  if (!enJeu) return; const t = maintenant(), r = $('dessus'), e = Math.min(1, 1280 / Math.max(vf.videoWidth, vf.videoHeight)), l = Math.round(vf.videoWidth * e), h = Math.round(vf.videoHeight * e); if (r.width !== l || r.height !== h) { r.width = l; r.height = h; }
  const c = r.getContext('2d'), u = l / rep.image.width; c.clearRect(0, 0, l, h); if (t - dernierEnvoi > 1.5 && !vf.ended) { vf.play().catch(() => {}); envoyer(heure(NaN, t)); } // la camera s'est endormie
  if (pause) seRecaler(t); if (!pause) { c.save(); c.translate(glisse.x * u, glisse.y * u); dessiner(c, l, h, t, { ...scene(), bas: h * .13 }); c.restore(); } else if (rappel < 5 && t - pause > rappel * 20) { rappel++; dire('La partie est toujours en pause. Mets le but et le ballon dans l\'image, ou touche Recaler.'); } while (aAnnoncer.length && aAnnoncer[0].arrivee <= t) annoncer(aAnnoncer.shift()); if (perdu && tVideo - perdu.t > 4) rate(); if (finA && t > finA && !viser) return finir(); requestAnimationFrame(boucle);
}
$('annuler').addEventListener('click', () => { const t = tirs.pop(); aAnnoncer = aAnnoncer.filter((q) => q !== t); finA = 0; viser = false; $('message').hidden = true; majTour(); if (horsPlace) mettreEnPause(); });
$('corriger').addEventListener('click', () => { viser = !viser; if (viser) message('Touche l\'endroit exact où le ballon est passé.', 60); else $('message').hidden = true; });
$('camera').querySelector('.scene').addEventListener('pointerdown', (e) => {
  if (!viser || !tirs.length) return; viser = false; const z = vf.getBoundingClientRect(), p = versBut((e.clientX - z.left) / z.width * rep.image.width - glisse.x, (e.clientY - z.top) / z.height * rep.image.height - glisse.y), t = tirs.at(-1), d = maintenant() - t.arrivee; corriger(t, { x: p.x, y: Math.max(0, p.y) });
  t.depart += d; t.arrivee += d; for (const q of t.trace) q.t += d; const n = note(t); message(`Corrigé : ${n.nom}, ${n.points} point${n.points > 1 ? 's' : ''}.`, 4); if (finA) finA = maintenant() + 3; majTour();
});
for (const id of ['terminer', 'arreter-pause']) $(id).addEventListener('click', () => (tirs.length ? finir() : quitter()));
document.addEventListener('visibilitychange', () => { if (!document.hidden && enJeu) { rester(); vf.play().catch(() => {}); } });

/* Bilan */
function finir() { arreter(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); choisi = null; montrer('bilan'); bilan(); }
function bilan() {
  const v = partie.verdict(tirs, points), fini = partie.tour(tirs.length).fini; $('titre').textContent = fini ? v.titre : partie.duel ? 'Partie arrêtée' : v.titre;
  $('classement').hidden = !partie.duel; $('classement').replaceChildren(...partie.scores(tirs, points).sort((a, b) => b.points - a.points).map((q) => { const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('strong'); a.textContent = q.nom; b.textContent = q.points; li.append(a, b); return li; }));
  $('manche').textContent = !fini ? 'Reprendre la partie' : partie.duel ? `Encore ${partie.frappes} frappe${partie.frappes > 1 ? 's' : ''} chacun` : `Encore ${partie.frappes} frappe${partie.frappes > 1 ? 's' : ''}`;
  $('tirs').replaceChildren(...tirs.map((t, i) => { const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('strong'), z = document.createElement('span'), n = note(t); b.type = 'button'; b.setAttribute('aria-pressed', t === choisi); s.textContent = n.points; z.textContent = `${partie.duel ? partie.noms[partie.joueur(i)] : 'Tir ' + (i + 1)} : ${n.nom}`; b.append(s, z); b.onclick = () => { choisi = choisi === t ? null : t; bilan(); }; li.append(b); return li; }));
  $('aide-schema').textContent = choisi ? 'Touche le but pour déplacer ce tir.' : 'Choisis un tir pour le corriger.'; schema($('schema'), but, tirs, choisi);
}
$('schema').addEventListener('click', (e) => { if (choisi) { corriger(choisi, lireSchema(e, $('schema'), but)); bilan(); } });
const reprendre = async () => { if (!flux && !vf.src) { try { await ouvrir(); } catch (x) { return erreur(x); } recale = !!tirs.length; return cadrer(); } if (!rep.image) return cadrer(); try { commencer(); } catch (x) { erreur(x); } };
$('manche').addEventListener('click', () => { if (partie.tour(tirs.length).fini) partie.manches++; reprendre(); }); $('rejouer').addEventListener('click', () => { tirs = []; partie.manches = 1; reprendre(); });
if (import.meta.env.DEV) window.essai = { get tirs() { return tirs; }, get partie() { return partie; }, get enVol() { return enVol; }, get pause() { return pause; }, get auto() { return auto; }, rep, video: vf, poser(l) { rep.points = l.map(([x, y]) => ({ x, y })); consigne(); rep.tracer(); }, message: (m) => travail.onmessage({ data: { ...m, n: serie } }) };
