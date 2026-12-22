// Suit un objet d'image en image : ressemblance avec le modele, couleur, et mouvement attendu
const TAILLE = 18; // cote de l'objet, en pixels, une fois l'image reduite

export class SuiviObjet {
  // boite : { x, y, l, h } centre et taille en pixels de la pellicule ; rond : ignore les coins
  constructor(pellicule, { rond = false } = {}) {
    this.p = pellicule; this.rond = rond;
    this.toile = new OffscreenCanvas(8, 8); this.c = this.toile.getContext('2d', { willReadFrequently: true });
  }
  // Decoupe une zone centree en (x, y), en pixels reduits
  async zone(i, x, y, l, h) {
    const b = await this.p.image(i), e = this.e;
    if (this.toile.width !== l || this.toile.height !== h) { this.toile.width = l; this.toile.height = h; }
    this.c.fillStyle = '#808080'; this.c.fillRect(0, 0, l, h);
    this.c.drawImage(b, x - l / 2 / e, y - h / 2 / e, l / e, h / e, 0, 0, l, h);
    const d = this.c.getImageData(0, 0, l, h).data, s = new Float32Array(l * h * 3);
    for (let k = 0, j = 0; k < d.length; k += 4) { s[j++] = d[k]; s[j++] = d[k + 1]; s[j++] = d[k + 2]; }
    return s;
  }
  async apprendre(i, boite) {
    this.e = Math.min(1.5, TAILLE / Math.max(1, Math.sqrt(boite.l * boite.h)));
    this.ml = Math.max(6, Math.round(boite.l * this.e)); this.mh = Math.max(6, Math.round(boite.h * this.e));
    this.boite = boite;
    const { ml, mh } = this, z = await this.zone(i, boite.x, boite.y, ml, mh);
    this.points = [];
    for (let y = 0; y < mh; y++) for (let x = 0; x < ml; x++) {
      if (this.rond && ((x + .5) / ml - .5) ** 2 + ((y + .5) / mh - .5) ** 2 > .25) continue;
      this.points.push(x, y);
    }
    this.modele = new Float32Array(this.points.length / 2 * 3);
    for (let k = 0; k < this.points.length / 2; k++) for (let q = 0; q < 3; q++) this.modele[3 * k + q] = z[3 * (this.points[2 * k + 1] * ml + this.points[2 * k]) + q];
    this.origine = this.modele.slice(); this.resumer();
  }
  resumer() {
    const m = this.modele, n = m.length / 3; this.moy = [0, 0, 0]; this.ecart = 0;
    for (let k = 0; k < m.length; k++) this.moy[k % 3] += m[k] / n;
    for (let k = 0; k < m.length; k++) this.ecart += (m[k] - this.moy[k % 3]) ** 2;
    this.ecart = Math.sqrt(this.ecart) || 1;
  }
  // Ressemblance de 0 a 1 a la position (px, py) de la zone z
  noter(z, lz, px, py) {
    const { points, modele: m, moy } = this, n = points.length / 2;
    let a = 0, b = 0, c = 0;
    for (let k = 0; k < n; k++) { const j = 3 * ((py + points[2 * k + 1]) * lz + px + points[2 * k]); a += z[j]; b += z[j + 1]; c += z[j + 2]; }
    a /= n; b /= n; c /= n;
    let croise = 0, ecart = 0;
    for (let k = 0; k < n; k++) {
      const j = 3 * ((py + points[2 * k + 1]) * lz + px + points[2 * k]), r = z[j] - a, g = z[j + 1] - b, u = z[j + 2] - c;
      croise += r * (m[3 * k] - moy[0]) + g * (m[3 * k + 1] - moy[1]) + u * (m[3 * k + 2] - moy[2]); ecart += r * r + g * g + u * u;
    }
    const forme = croise / (Math.sqrt(ecart) * this.ecart + 60), couleur = Math.exp(-Math.hypot(a - moy[0], b - moy[1], c - moy[2]) / 45);
    return .55 * Math.max(0, forme) + .45 * couleur;
  }
  /* Suit depuis l'image `i0` dans le sens `sens` (1 ou -1), jusqu'a `fin`.
     elan(i) : distance maximale (en tailles d'objet) a laquelle l'objet peut avoir saute entre deux images */
  async suivre(i0, boite, sens, fin, { elan = () => 1.2, seuil = .5, suivi = () => {}, vitesse = [0, 0], choc = -9, marge = 1 } = {}) {
    await this.apprendre(i0, boite);
    const { ml, mh, e } = this, trace = []; let { x, y } = boite, [vx, vy] = vitesse, perdu = 0;
    for (let i = i0 + sens; sens > 0 ? i <= fin : i >= fin; i += sens) {
      if (Math.abs(i - choc) <= 1) vx = vy = 0; // frappe : l'elan d'avant ne dit rien de la suite
      const px = x + vx, py = y + vy, taille = Math.max(ml, mh), v = Math.hypot(vx, vy) * e;
      const lance = v > taille * .5 && Math.abs(i - choc) > marge; // en vol : on fait confiance a l'elan
      const rayon = Math.min(150, Math.ceil((lance ? Math.min(taille, taille * elan(i)) : taille * elan(i)) + v * .5 + perdu * taille * .5)), lz = ml + 2 * rayon, hz = mh + 2 * rayon;
      const z = await this.zone(i, px, py, lz, hz);
      const avant = await this.zone(i - sens, px, py, lz, hz);
      let mieux = { s: -1 };
      const essayer = (dx, dy) => {
        if (dx < -rayon || dy < -rayon || dx > rayon || dy > rayon) return;
        let s = this.noter(z, lz, dx + rayon, dy + rayon);
        // Un objet lance laisse derriere lui une image qui change : on prefere les endroits qui ont bouge
        const j = 3 * ((dy + rayon + (mh >> 1)) * lz + dx + rayon + (ml >> 1)), change = Math.abs(z[j] - avant[j]) + Math.abs(z[j + 1] - avant[j + 1]) + Math.abs(z[j + 2] - avant[j + 2]);
        if (v > taille * .25) s += .05 * Math.min(1, change / 60);
        s -= .2 * Math.hypot(dx, dy) / (rayon + taille * .5);
        if (s > mieux.s) mieux = { s, dx, dy };
      };
      const pas = rayon > 14 ? 2 : 1;
      for (let dy = -rayon; dy <= rayon; dy += pas) for (let dx = -rayon; dx <= rayon; dx += pas) essayer(dx, dy);
      if (pas > 1) { const { dx, dy } = mieux; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) essayer(dx + a, dy + b); }
      // Precision plus fine que le pixel : parabole sur les voisins
      const fin1 = (f) => { const [g, c0, d] = [f(-1), f(0), f(1)], q = g - 2 * c0 + d; return q < -1e-6 ? Math.max(-.5, Math.min(.5, (g - d) / 2 / q)) : 0; };
      const { dx, dy, s } = mieux, sur = (a, b) => { const X = dx + a + rayon, Y = dy + b + rayon; return X < 0 || Y < 0 || X > 2 * rayon || Y > 2 * rayon ? 0 : this.noter(z, lz, X, Y); };
      // Un objet lance ne s'arrete pas net et ne change pas brusquement de cap, sauf au moment du choc
      const casse = lance && Math.hypot(dx, dy) > Math.max(v * .5, taille * .4);
      if (s < seuil || casse) {
        if (++perdu > 3) break;
        trace.push({ i, x: x = px, y: y = py, s, devine: true });
      } else {
        const nx = px + (dx + fin1((a) => sur(a, 0))) / e, ny = py + (dy + fin1((a) => sur(0, a))) / e;
        const f = perdu ? .5 : v < taille * .15 ? 1 : .75; vx += (nx - x - vx) * f; vy += (ny - y - vy) * f; x = nx; y = ny; perdu = 0;
        trace.push({ i, x, y, s });
        if (s > .72) { // le modele s'adapte lentement, sans oublier l'original
          for (let k = 0; k < this.points.length / 2; k++) for (let q = 0; q < 3; q++) {
            const w = z[3 * ((this.points[2 * k + 1] + dy + rayon) * lz + this.points[2 * k] + dx + rayon) + q], m = 3 * k + q;
            this.modele[m] = this.modele[m] * .85 + (w * .5 + this.origine[m] * .5) * .15;
          }
          this.resumer();
        }
      }
      if (x < -boite.l / 2 || y < -boite.h / 2 || x > this.p.l + boite.l / 2 || y > this.p.h + boite.h / 2) { trace.pop(); break; }
      suivi(i);
    }
    while (trace.at(-1)?.devine) trace.pop();
    return trace;
  }
}
