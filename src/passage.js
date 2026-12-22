// Choix du fichier et du passage a garder, commun aux deux pages
import { ouvrirVideo } from './video.js';
const $ = (id) => document.getElementById(id);
export function preparerPassage({ pret, erreur, max }) {
  let video, url;
  async function choisir(fichier) {
    if (!fichier) return;
    try {
      video = await ouvrirVideo(fichier);
      URL.revokeObjectURL(url); $('lecteur').src = url = URL.createObjectURL(fichier);
      for (const k of ['debut', 'fin']) $(k).max = video.duree;
      $('debut').value = 0; $('fin').value = Math.min(video.duree, max); regler(); pret(video); $('lecteur').play().catch(() => {});
    } catch (e) { erreur(e); }
    $('fichier').value = '';
  }
  function regler(e) {
    let a = +$('debut').value, b = +$('fin').value;
    if (b - a < .4) { if (e?.target === $('debut')) $('debut').value = a = Math.max(0, b - .4); else $('fin').value = b = Math.min(video.duree, a + .4); }
    if (b - a > max) { if (e?.target === $('fin')) $('debut').value = b - max; else $('fin').value = a + max; }
    for (const k of ['debut', 'fin']) $(k).parentElement.querySelector('output').textContent = (+$(k).value).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' s';
    if (e) $('lecteur').currentTime = +e.target.value;
  }
  $('fichier').addEventListener('change', (e) => choisir(e.target.files[0]));
  addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('survol'); });
  addEventListener('dragleave', () => document.body.classList.remove('survol'));
  addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('survol'); choisir(e.dataTransfer.files[0]); });
  $('debut').addEventListener('input', regler); $('fin').addEventListener('input', regler);
  $('lecteur').addEventListener('timeupdate', () => { const l = $('lecteur'); if (l.currentTime > +$('fin').value || l.currentTime < +$('debut').value - .1) l.currentTime = +$('debut').value; });
  return choisir;
}
