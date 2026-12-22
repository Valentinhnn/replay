import { GRILLES } from './but.js';
import { couleur } from './scene.js';
// Les regles : solo ou 1v1, un nombre de frappes d'affilee par personne. A qui le tour se deduit du nombre de tirs
export class Partie {
  constructor({ noms, frappes }) { this.noms = noms; this.frappes = frappes; this.manches = 1; }
  get duel() { return this.noms.length > 1; }
  get total() { return this.noms.length * this.frappes * this.manches; }
  joueur(i) { return Math.floor(i / this.frappes) % this.noms.length; }
  tour(n) { return { fini: n >= this.total, joueur: this.joueur(n), frappe: n % this.frappes + 1 }; }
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
// Formulaire commun : #mode, #frappes, #nom1, #nom2
export function reglerPartie({ soloSansNombre = false } = {}) {
  const $ = (id) => document.getElementById(id), maj = () => { const d = $('mode-duel').checked; $('noms').hidden = !d; $('bloc-frappes').hidden = soloSansNombre && !d; $('par-personne').textContent = d ? 'Frappes d\'affilée par personne' : 'Nombre de frappes'; const n = $('frappes'); n.value = Math.max(1, Math.min(30, Math.round(+n.value) || 3)); };
  for (const id of ['mode-solo', 'mode-duel', 'frappes']) $(id).addEventListener('change', maj); document.querySelectorAll('[data-frappes]').forEach((b) => b.addEventListener('click', () => { $('frappes').value = +$('frappes').value + +b.dataset.frappes; maj(); })); maj();
  return () => { maj(); return new Partie({ noms: $('mode-duel').checked ? [$('nom1').value.trim() || 'Joueur 1', $('nom2').value.trim() || 'Joueur 2'] : ['Score'], frappes: +$('frappes').value }); };
}
