import { GRILLES } from './but.js';
import { couleur } from './scene.js';
// Les regles : solo ou 1v1. frappes : total par personne ; serie : combien on en tire d'affilee avant de changer.
// A qui le tour se deduit du nombre de tirs. Avec 5 frappes par series de 2 : 2 et 2, 2 et 2, puis 1 et 1
export class Partie {
  constructor({ noms, frappes = Infinity, serie = frappes }) { this.noms = noms; this.frappes = frappes; this.serie = Math.min(serie, frappes); this.manches = 1; }
  get duel() { return this.noms.length > 1; }
  get total() { return this.noms.length * this.frappes * this.manches; }
  tour(n) {
    const N = this.noms.length, S = this.serie, fini = n >= this.total; if (S === Infinity) return { fini, joueur: 0, frappe: n + 1, debut: !n };
    const i = this.frappes === Infinity ? n : n % (N * this.frappes), r = Math.floor(i / (N * S)), k = i - r * N * S, s = Math.min(S, this.frappes - r * S); return { fini, joueur: Math.floor(k / s), frappe: r * S + k % s + 1, debut: k % s === 0 };
  }
  joueur(i) { return this.tour(i).joueur; }
  scores(tirs, points) { return this.noms.map((nom, j) => ({ nom, points: tirs.reduce((s, t, i) => s + ((t.joueur ?? this.joueur(i)) === j ? points(t) : 0), 0) })); }
  verdict(tirs, points) { const s = this.scores(tirs, points); if (!this.duel) return { titre: `${s[0].points} point${s[0].points > 1 ? 's' : ''}`, egalite: false }; const [a, b] = [...s].sort((x, y) => y.points - x.points); return a.points === b.points ? { titre: 'Égalité', egalite: true, a, b } : { titre: `${a.nom} gagne`, egalite: false, a, b }; }
}
// Le but en miniature pour chaque decoupage ; rend une fonction qui donne les cases choisies
export function choisirCases() {
  const f = document.getElementById('cases'); for (const [k, zones] of Object.entries(GRILLES)) {
    const l = document.createElement('label'), L = 144, H = 56, taille = k === '15' ? 15 : 19; // les points sont ecrits dans chaque case
    const filet = Array.from({ length: 23 }, (_, i) => `M${(i + 1) * 6} 0V${H}`).join('') + Array.from({ length: 9 }, (_, i) => `M0 ${(i + 1) * 5.6}H${L}`).join('');
    l.innerHTML = `<input type="radio" name="cases" value="${k}"${k === '8' ? ' checked' : ''}><span><svg viewBox="-3 -3 150 61" aria-hidden="true"><rect width="${L}" height="${H}" fill="#0f4a33"/><path d="${filet}" stroke="#f5f8f0" stroke-opacity=".16" stroke-width=".6" fill="none"/>${zones.map((z) => `<rect x="${z.x[0] * L}" y="${(1 - z.y[1]) * H}" width="${(z.x[1] - z.x[0]) * L}" height="${(z.y[1] - z.y[0]) * H}" fill="${couleur(z.points)}" fill-opacity="${z.points >= 20 ? 1 : .7}" stroke="#082a1e" stroke-width="1"/><text x="${(z.x[0] + z.x[1]) / 2 * L}" y="${(1 - (z.y[0] + z.y[1]) / 2) * H + taille * .35}" font-size="${taille}" text-anchor="middle" fill="${z.points >= 30 ? '#082a1e' : '#f5f8f0'}">${z.points}</text>`).join('')}<path d="M0 ${H + 1}V0H${L}V${H + 1}" fill="none" stroke="#f5f8f0" stroke-width="4" stroke-linejoin="round"/></svg>${k === 'lucarnes' ? 'Lucarnes seulement' : k + ' cases'}</span>`; f.append(l);
  }
  return () => GRILLES[f.querySelector(':checked').value];
}
// Formulaire commun : #mode, #frappes (d'affilee), #nom1, #nom2 et, en direct, #total-frappes (par personne). Sur une video, le total est le nombre de tirs filmes
export function reglerPartie() {
  const $ = (id) => document.getElementById(id), T = $('total-frappes'), pl = (n) => `${n} frappe${n > 1 ? 's' : ''}`, lire = (e, defaut, max) => (e.value = Math.max(1, Math.min(max, Math.round(+e.value) || defaut)), +e.value);
  const maj = () => {
    const d = $('mode-duel').checked; $('noms').hidden = $('bloc-frappes').hidden = !d; if (!T) return lire($('frappes'), 3, 30); const t = lire(T, 5, 30), s = lire($('frappes'), 1, t);
    $('par-total').textContent = d ? 'Frappes en tout par personne' : 'Nombre de frappes'; $('ordre').textContent = s === t ? `Chacun tire ses ${pl(t)} d'un coup.`.replace('ses 1 frappe d\'un coup', 'une seule fois') : s === 1 ? 'Vous tirez chacun votre tour.' : `Vous changez de tireur toutes les ${s} frappes${t % s ? `, et vous finissez par ${pl(t % s)} chacun` : ''}.`;
  };
  for (const id of ['mode-solo', 'mode-duel', 'frappes', 'total-frappes']) $(id)?.addEventListener('change', maj); document.querySelectorAll('[data-pour]').forEach((b) => b.addEventListener('click', () => { const e = $(b.dataset.pour); e.value = +e.value + +b.dataset.pas; maj(); })); maj();
  return () => { maj(); const duel = $('mode-duel').checked, serie = +$('frappes').value; return new Partie({ noms: duel ? [$('nom1').value.trim() || 'Joueur 1', $('nom2').value.trim() || 'Joueur 2'] : ['Score'], frappes: T ? +T.value : Infinity, serie: duel ? serie : Infinity }); };
}
