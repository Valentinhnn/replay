/* Ou le ballon entre-t-il dans le but ? Camera fixe derriere le tireur.
   Aucun acces a la page ici : on recoit des pixels, on rend des tirs. Teste avec essais/lucarne/essai-but.mjs */
export const LARGEUR = 480; // largeur du but, en pixels, pendant l'analyse
const RAYON = .11;          // rayon d'un ballon, en metres

export function resoudre(A, b) { // pivot de Gauss
  const n = b.length, M = A.map((l, i) => [...l, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j;
    if (Math.abs(M[p][i]) < 1e-12) return null; [M[i], M[p]] = [M[p], M[i]];
    for (let j = 0; j < n; j++) if (j !== i) { const f = M[j][i] / M[i][i]; if (f) for (let k = i; k <= n; k++) M[j][k] -= f * M[i][k]; }
  }
  return M.map((l, i) => l[n] / l[i]);
}
// Transformation d'un quadrilatere vers un autre (4 points {x, y})
export function homographie(de, vers) {
  const A = [], b = [];
  de.forEach((p, i) => { const q = vers[i]; A.push([p.x, p.y, 1, 0, 0, 0, -q.x * p.x, -q.x * p.y], [0, 0, 0, p.x, p.y, 1, -q.y * p.x, -q.y * p.y]); b.push(q.x, q.y); });
  const h = resoudre(A, b); if (!h) return null;
  return (x, y) => { const w = h[6] * x + h[7] * y + 1; return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w }; };
}
// Dans le but : x de 0 (poteau gauche) a 1, y de 0 (sol) a 1 (barre)
const CARRE = [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 0 }, { x: 0, y: 0 }];
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), mediane = (l) => { const t = [...l].sort((a, b) => a - b); return t.length ? t[t.length >> 1] : 0; };

/* Zone de travail : le but, le ballon et de l'air autour. Tout est ramene a un but de 480 pixels de large.
   coins : haut gauche, haut droit, bas droit, bas gauche ; ballon : { x, y } ; en pixels de la video */
export function preparer({ l, h, coins, ballon, largeurBut = 7.32 }) {
  const lb = (d2(coins[0], coins[1]) + d2(coins[3], coins[2])) / 2, e = Math.min(1, LARGEUR / lb), m = lb * .4;
  const x0 = Math.max(0, Math.floor(Math.min(coins[0].x, coins[3].x, ballon.x) - m)), x1 = Math.min(l, Math.ceil(Math.max(coins[1].x, coins[2].x, ballon.x) + m));
  const y0 = Math.max(0, Math.floor(Math.min(coins[0].y, coins[1].y) - m * 1.1)), y1 = Math.min(h, Math.ceil(Math.max(coins[2].y, coins[3].y, ballon.y) + m * .5));
  const L = Math.round((x1 - x0) * e), H = Math.round((y1 - y0) * e), z = (p) => ({ x: (p.x - x0) * e, y: (p.y - y0) * e });
  const c = coins.map(z), g = { x0, y0, l: x1 - x0, h: y1 - y0, e, L, H, coins: c, ballon: z(ballon), rb: lb * e * RAYON / largeurBut, versBut: homographie(c, CARRE), depuisBut: homographie(CARRE, c) };
  g.lb = lb * e; g.versVideo = (p) => ({ x: p.x / e + x0, y: p.y / e + y0 }); return g;
}

/* Repere les disques clairs image par image. ajouter(t, pixels) recoit les pixels RGBA de la zone de travail. */
export class Reperage {
  constructor(g, ips = 30) {
    this.g = g; this.n = g.L * g.H; this.images = []; this.file = []; this.d = Math.max(2, Math.round(ips / 7));
    this.somme = new Float64Array((g.L + 1) * (g.H + 1)); this.ecarts = []; this.doublons = 0; this.recu = 0;
  }
  // Clarte sans couleur : un ballon blanc ressort sur l'herbe, les arbres et la peau. Ballon colore : ressemblance avec sa couleur
  clarte(p) {
    const f = new Uint8Array(this.n), k = this.teinte;
    if (!k) for (let i = 0, j = 0; i < this.n; i++, j += 4) { const a = p[j], b = p[j + 1], c = p[j + 2]; f[i] = a < b ? (a < c ? a : c) : b < c ? b : c; }
    else for (let i = 0, j = 0; i < this.n; i++, j += 4) f[i] = Math.max(0, 255 - 1.3 * Math.hypot(p[j] - k[0], p[j + 1] - k[1], p[j + 2] - k[2]));
    return f;
  }
  apprendre(p) { // couleur et rayon du ballon pose, au point touche
    const { g } = this, { L, H } = g, col = [[], [], []], q = Math.max(2, Math.round(g.rb * .6));
    for (let y = -q; y <= q; y++) for (let x = -q; x <= q; x++) { const X = Math.round(g.ballon.x) + x, Y = Math.round(g.ballon.y) + y; if (X < 0 || Y < 0 || X >= L || Y >= H) continue; const j = 4 * (Y * L + X); for (let c = 0; c < 3; c++) col[c].push(p[j + c]); }
    const m = col.map(mediane), max = Math.max(...m), min = Math.min(...m); this.teinte = max > 70 && (max - min) / max > .45 ? m : null;
    const f = this.clarte(p), k = [1, 1.8].map((q) => this.contour(p, g.ballon.x, g.ballon.y, q)).find((q) => q.s >= 12); if (!k) return null; // 1.8 : but lointain, donc ballon tres gros a cote g.ballon = { x: k.x, y: k.y };
    this.integrer(f); let force = 0; for (let r = k.r * .6; r < k.r * 1.3; r *= 1.12) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) force = Math.max(force, this.noter(Math.round(k.x) + x, Math.round(k.y) + y, r));
    this.r0 = k.r; this.force = Math.max(25, force); this.echelles = []; for (let r = g.rb * .9; r < Math.max(k.r * 1.3, g.rb * 1.5); r *= 1.25) this.echelles.push(r);
    return { x: k.x, y: k.y, r: k.r, s: this.force };
  }
  // Contour du ballon : dedans, une autre couleur que le sol ; dehors, le sol. Vote sur tout le tour, malgre le pied ou une ligne
  contour(p, x0, y0, loin = 1) {
    const { L, H } = this.g, rb = this.g.rb, sol = [[], [], []];
    for (let a = 0; a < 6.28; a += .1) for (const k of [3.2, 3.8, 4.4]) { const X = Math.round(x0 + k * loin * rb * Math.cos(a)), Y = Math.round(y0 + k * loin * rb * Math.sin(a)); if (X >= 0 && Y >= 0 && X < L && Y < H) for (let c = 0; c < 3; c++) sol[c].push(p[4 * (Y * L + X) + c]); }
    const B = sol.map(mediane), angles = Array.from({ length: 40 }, (_, i) => [Math.cos(i * Math.PI / 20), Math.sin(i * Math.PI / 20)]);
    const R = Math.ceil(rb * 7 * loin), W = 2 * R + 1, D = new Float32Array(W * W).fill(-1); // distance a la couleur du sol
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const X = Math.round(x0) + x - R, Y = Math.round(y0) + y - R; if (X < 0 || Y < 0 || X >= L || Y >= H) continue; const j = 4 * (Y * L + X); D[y * W + x] = Math.min(110, Math.hypot(p[j] - B[0], p[j + 1] - B[1], p[j + 2] - B[2])); }
    const lire = (x, y) => D[Math.round(y) * W + Math.round(x)] ?? -1; let m = { s: -1 };
    for (let r = rb * .95; r < rb * 4.5 * loin; r += Math.max(.4, r * .035)) { const q = Math.round(r * .7), pas = Math.max(1, Math.round(r / 14)); for (let dy = -q; dy <= q; dy += pas) for (let dx = -q; dx <= q; dx += pas) {
      if (dx * dx + dy * dy > q * q) continue; let s = 0, n = 0; const x = R + dx, y = R + dy;
      for (const [c, d] of angles) { const a = lire(x + c * r * .9, y + d * r * .9), a2 = lire(x + c * r * .72, y + d * r * .72), a3 = lire(x + c * r * .5, y + d * r * .5), b = lire(x + c * (r * 1.06 + .6), y + d * (r * 1.06 + .6)), b2 = lire(x + c * r * 1.22, y + d * r * 1.22); if (a < 0 || b < 0 || b2 < 0) continue; s += Math.max(-30, Math.min(70, (a * 2 + a2 + a3) / 4 - (2 * b + b2) / 3)); n++; }
      if (n > 26 && s / n > m.s) m = { s: s / n, x: Math.round(x0) + dx, y: Math.round(y0) + dy, r }; } }
    return m;
  }
  integrer(f) { const { L, H } = this.g, S = this.somme, W = L + 1; for (let y = 0; y < H; y++) { let l = 0; for (let x = 0; x < L; x++) { l += f[y * L + x]; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + l; } } }
  noter(x, y, r) { // centre moins couronne, avec l'image integrale
    const { L, H } = this.g, a = Math.max(1, Math.round(.7 * r)), b = Math.round(1.3 * r) + 1, c = Math.max(b + 1, Math.round(2 * r));
    if (x - c < 0 || y - c < 0 || x + c >= L || y + c >= H) return 0;
    const S = this.somme, W = L + 1, q = (k) => S[(y + k + 1) * W + x + k + 1] - S[(y - k) * W + x + k + 1] - S[(y + k + 1) * W + x - k] + S[(y - k) * W + x - k];
    const n = (k) => (2 * k + 1) ** 2, fond = (q(c) - q(b)) / (n(c) - n(b)), s = q(a) / n(a) - fond;
    return s > 0 ? s : fond > 150 ? -s * 1.2 : 0; // devant le ciel, le ballon parait sombre
  }
  // Mosaique 8 x 8 de ce qui change par rapport aux deux images voisines : un ballon en vol y est toujours
  mouvement(f, a, b) {
    const { L, H } = this.g, w = Math.ceil(L / 8), h = Math.ceil(H / 8), brut = new Uint8Array(w * h), M = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let p = 0, q = 0, n = 0; for (let Y = y * 8 + 1; Y < Math.min(H, y * 8 + 8); Y += 2) for (let X = x * 8 + 1; X < Math.min(L, x * 8 + 8); X += 2) { const k = Y * L + X; p += Math.abs(f[k] - a[k]); q += Math.abs(f[k] - b[k]); n++; } brut[y * w + x] = p > 3 * n && q > 3 * n ? 1 : 0; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (brut[y * w + x]) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (x + i >= 0 && x + i < w && y + j >= 0 && y + j < h) M[(y + j) * w + x + i] = 1;
    return M;
  }
  // zone : { x0, y0, x1, y1 } pour ne chercher que la ; bouge : la mosaique ci-dessus
  chercher(f, zone, bouge) {
    this.integrer(f); const { L, H } = this.g, l = [], pas = 2, w = Math.floor(L / pas), h = Math.floor(H / pas), N = new Float32Array(w * h), R = new Float32Array(w * h), W8 = Math.ceil(L / 8);
    for (const r of this.echelles) { const m = Math.round(2 * r) + 1, X0 = Math.ceil(Math.max(m, zone?.x0 ?? 0) / pas), Y0 = Math.ceil(Math.max(m, zone?.y0 ?? 0) / pas), X1 = Math.min(L - m, zone?.x1 ?? L) / pas, Y1 = Math.min(H - m, zone?.y1 ?? H) / pas; for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) { if (bouge && !bouge[(y * pas >> 3) * W8 + (x * pas >> 3)]) continue; const s = this.noter(x * pas, y * pas, r); if (s > N[y * w + x]) { N[y * w + x] = s; R[y * w + x] = r; } } }
    const seuil = Math.max(14, this.force * .25);
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      const s = N[y * w + x]; if (s < seuil) continue; let ok = true;
      for (let b = -2; b <= 2 && ok; b++) for (let a = -2; a <= 2; a++) if (N[(y + b) * w + x + a] > s || (N[(y + b) * w + x + a] === s && (b < 0 || (b === 0 && a < 0)))) { ok = false; break; }
      if (!ok) continue; let m = { s, x: x * pas, y: y * pas, r: R[y * w + x] };
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = this.noter(x * pas + a, y * pas + b, m.r); if (q > m.s) m = { s: q, x: x * pas + a, y: y * pas + b, r: m.r }; }
      l.push(m);
    }
    return l;
  }
  changement(f, g, c) { const { L, H } = this.g, a = Math.max(1, Math.round(c.r * .6)); let s = 0, n = 0; for (let y = Math.max(0, c.y - a); y <= Math.min(H - 1, c.y + a); y++) for (let x = Math.max(0, c.x - a); x <= Math.min(L - 1, c.x + a); x++) { s += Math.abs(f[y * L + x] - g[y * L + x]); n++; } return s / n; }
  // Silhouette : ce qui differe d'un instant voisin, en partant du centre. Sa surface donne la taille apparente
  silhouette(f, g, c) {
    const { L, H } = this.g, R = Math.ceil(this.r0 * 1.7), W = 2 * R + 1, ecart = (x, y) => Math.abs(f[y * L + x] - g[y * L + x]); let pic = 0;
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const X = c.x + x, Y = c.y + y; if (X >= 0 && Y >= 0 && X < L && Y < H) pic = Math.max(pic, ecart(X, Y)); }
    const seuil = Math.max(14, .3 * pic), vu = this.vu?.length === W * W ? this.vu.fill(0) : (this.vu = new Uint8Array(W * W)), pile = []; let n = 0, sx = 0, sy = 0;
    const poser = (x, y) => { if (x < -R || y < -R || x > R || y > R) return; const k = (y + R) * W + x + R, X = c.x + x, Y = c.y + y; if (vu[k] || X < 0 || Y < 0 || X >= L || Y >= H) return; vu[k] = 1; if (ecart(X, Y) > seuil) pile.push(x, y); };
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) poser(x, y);
    while (pile.length) { const y = pile.pop(), x = pile.pop(); n++; sx += x; sy += y; poser(x + 1, y); poser(x - 1, y); poser(x, y + 1); poser(x, y - 1); }
    return n ? { a: Math.sqrt(n / Math.PI), x: c.x + sx / n, y: c.y + sy / n } : null;
  }
  // Leger mouvement du telephone : les coins du but servent de reperes
  decaler(f) {
    const { g } = this, { L, H } = g; if (!this.ref) { this.ref = f; return { x: 0, y: 0 }; }
    const der = this.dernier ?? { x: 0, y: 0 }, q = Math.round(g.lb * .035), dx = [], dy = [];
    for (const c of g.coins) { let m = [1e9, 0, 0], zero = 1e9; const cx = Math.round(c.x), cy = Math.round(c.y);
      for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) { const X = Math.round(der.x) + a, Y = Math.round(der.y) + b; let s = 0, n = 0;
        for (let y = -q; y <= q; y += 2) for (let x = -q; x <= q; x += 2) { const u = cx + x, v = cy + y, U = u + X, V = v + Y; if (u < 0 || v < 0 || u >= L || v >= H || U < 0 || V < 0 || U >= L || V >= H) continue; s += Math.abs(this.ref[v * L + u] - f[V * L + U]); n++; }
        s = n ? s / n : 1e9; if (!a && !b) zero = s; if (s < m[0]) m = [s, X, Y]; }
      if (m[0] > zero * .93) m = [zero, Math.round(der.x), Math.round(der.y)]; dx.push(m[1]); dy.push(m[2]); }
    const mil = (l) => { l.sort((a, b) => a - b); return (l[1] + l[2]) / 2; }; return (this.dernier = { x: mil(dx), y: mil(dy) });
  }
  ajouter(t, p) { this.ajouterClarte(t, this.clarte(p)); }
  ajouterClarte(t, f) {
    this.recu++; const av = this.file.at(-1);
    if (av) { let s = 0, n = 0; for (let i = 0; i < f.length; i += 7) { s += Math.abs(f[i] - av.f[i]); n++; } s /= n; const m = mediane(this.ecarts.slice(-15)); if (this.ecarts.length > 4 && s < .35 * m) { this.doublons++; (this.vus ??= []).push(s); return; } this.ecarts.push(s); }
    this.file.push({ t, f, i: this.images.length }); this.images.push({ t, c: [] });
    if (this.file.length > this.d) this.traiter(this.file.length - 1 - this.d);
    if (this.file.length > 2 * this.d + 1) this.file.shift();
  }
  traiter(k) {
    const q = this.file[k]; if (!q || q.fait) return; q.fait = true; const a = this.file[Math.max(0, k - this.d)].f, b = this.file[Math.min(this.file.length - 1, k + this.d)].f, im = this.images[q.i];
    im.d = this.decaler(q.f); im.c = !this.frappe ? this.chercher(q.f) : im.t < this.frappe - .1 ? this.chercher(q.f, this.zone) : this.chercher(q.f, null, this.mouvement(q.f, a, b)); for (const c of im.c) { c.m = Math.min(this.changement(q.f, a, c), this.changement(q.f, b, c)); if (c.m > 7) { const u = this.silhouette(q.f, a, c), v = this.silhouette(q.f, b, c), w = !u ? v : !v ? u : u.a < v.a ? u : v; if (w) { c.a = w.a; if (w.a > .6 * this.g.rb && w.a < 1.3 * this.r0 && Math.hypot(w.x - c.x, w.y - c.y) < .6 * w.a) { c.x = w.x; c.y = w.y; } } } c.x -= im.d.x; c.y -= im.d.y; }
  }
  finir() {
    for (let k = 0; k < this.file.length; k++) this.traiter(k);
    // Video convertie (images en double) : le temps vrai est regulier
    if (this.doublons > .05 * this.recu) { const n = this.images.length, a = this.images[0].t, b = this.images[n - 1].t; this.images.forEach((q, i) => { q.tv = q.t; q.t = a + (b - a) * i / (n - 1); }); } else for (const q of this.images) q.tv = q.t;
    return this.images;
  }
}

/* Vol du ballon : il s'eloigne a vitesse constante et retombe. En image :
   x = (a0 + a1 t) / (1 + c t)   y = (b0 + b1 t + b2 t2) / (1 + c t)   rayon = r0 / (1 + c t) */
export function ajuster(pts, t0, r0, ralenti = 1, cadence = null) { // cadence : c impose, quand on sait ou le ballon finit
  const N = 6, A = Array.from({ length: N }, () => new Array(N).fill(0)), B = new Array(N).fill(0), ligne = (l, v, p) => { for (let i = 0; i < N; i++) { B[i] += p * l[i] * v; for (let j = 0; j < N; j++) A[i][j] += p * l[i] * l[j]; } };
  const chute = .5 * 9.81 * r0 / RAYON / ralenti ** 2;
  for (const q of pts) { const t = q.t - t0, p = 1 / (1 + (q.w ?? 0)); ligne([1, t, 0, 0, 0, -t * q.x], q.x, p); ligne([0, 0, 1, t, t * t, -t * q.y], q.y, p); }
  ligne([0, 0, 0, 0, 1, 0], chute, 4 / (.5 * chute) ** 2); ligne([0, 0, 0, 0, 0, 1], cadence ?? 1.2, cadence ? 1e8 : 40); const s = resoudre(A, B); if (!s) return null; const [a0, a1, b0, b1, b2, c] = s;
  return { c, t0, en: (T) => { const t = T - t0, w = 1 + c * t; return { x: (a0 + a1 * t) / w, y: (b0 + b1 * t + b2 * t * t) / w, r: r0 / w }; } };
}

// Le ballon pose puis frappe : un disque immobile qui disparait de sa place
export function departs(images, g, r0, force) {
  const sol = Math.max(g.coins[2].y, g.coins[3].y), portee = Math.max(.22 * g.lb, 5 * r0), poses = [];
  images.forEach((im, i) => {
    for (const c of im.c) if (c.y > sol + .3 * g.rb && d2(c, g.ballon) < portee && c.s > .3 * force) {
      const p = poses.find((q) => d2(q, c) < Math.max(2.5, .22 * r0) && im.t - q.fin < .35); if (p) { p.n++; p.fin = im.t; p.i = i; p.s += c.s; p.calme += (c.m ?? 0) < 7; p.x += (c.x - p.x) / Math.min(p.n, 8); p.y += (c.y - p.y) / Math.min(p.n, 8); } else poses.push({ x: c.x, y: c.y, n: 1, s: c.s, calme: +((c.m ?? 0) < 7), debut: im.t, fin: im.t, i, i0: i });
    }
  });
  // Reference : le ballon que l'on a touche. Un pied ou une ligne est moins clair, ou ne reste pas en place
  const pres = poses.filter((q) => d2(q, g.ballon) < r0 && q.n > 5).sort((a, b) => b.s / b.n * Math.min(b.n, 15) - a.s / a.n * Math.min(a.n, 15))[0], ref = pres ? pres.s / pres.n : force;
  return poses.filter((q) => q.fin - q.debut > .55 && q.n / (q.i - q.i0 + 1) > .8 && q.s / q.n > .65 * ref && q.calme / q.n > .2 && q.i < images.length - 6).sort((a, b) => a.i - b.i);
}

function relier(images, g, p, r0, force) {
  const clair = p.s / p.n, dt = mediane(images.slice(1).map((q, i) => q.t - images[i].t)), fin = Math.min(images.length, p.i + Math.ceil(2.2 / dt)), C = []; const pistes = [];
  for (let i = Math.max(0, p.i - 3); i < fin; i++) C[i] = images[i].c.filter((c) => c.m > 7 && c.s > .5 * clair);
  for (let i = Math.max(0, p.i - 3); i < Math.min(fin - 5, p.i + 8); i++) for (const a of C[i]) {
    if (d2(a, p) > 3.2 * r0 + (i - p.i) * 1.2 * r0 || a.r < .4 * r0) continue;
    for (const j of [1, 2]) for (const b of C[i + j] ?? []) {
      let vx = (b.x - a.x) / j, vy = (b.y - a.y) / j; const v0 = Math.hypot(vx, vy); if (v0 < .2 * r0 || v0 > 4.5 * r0 || vy > -.12 * v0) continue;
      const tr = [{ ...a, i }, { ...b, i: i + j }]; let { x, y } = b, manque = 0, res = 0;
      for (let k = i + j + 1; k < fin && manque < 5; k++) {
        const f = .92 * (manque + 1), X = x + vx * f, Y = y + vy * f, R = .4 * g.rb + .35 * Math.hypot(vx, vy) + .8 * g.rb * manque; let m = null, mv = 1e9;
        for (const c of C[k]) { const e = Math.hypot(c.x - X, c.y - Y); if (e > R || c.r > tr.at(-1).r * 1.45) continue; const v = e / R - Math.min(1, c.s / force) * .8; if (v < mv) { mv = v; m = c; } }
        if (!m) { manque++; continue; }
        const nx = (m.x - x) / (manque + 1), ny = (m.y - y) / (manque + 1); vx = .4 * vx + .6 * nx; vy = .4 * vy + .6 * ny; x = m.x; y = m.y; manque = 0; res += Math.max(0, mv + .5); tr.push({ ...m, i: k });
      }
      if (tr.length < 6) continue; let long = 0; for (let k = 1; k < tr.length; k++) long += d2(tr[k], tr[k - 1]);
      const D = Math.max(...tr.map((q) => d2(q, tr[0]))), s = Math.min(10, D / g.rb / 2) + Math.min(18, tr.length) + 14 * Math.min(1.3, mediane(tr.map((q) => q.s)) / clair) - 2.5 * res / tr.length - 1.2 * (tr.at(-1).i - tr[0].i + 1 - tr.length) - .3 * d2(tr[0], p) / g.rb;
      pistes.push({ s, tr });
    }
  }
  const vues = new Map(); // beaucoup de departs menent a la meme piste
  return pistes.sort((a, b) => b.s - a.s).filter((q) => { const m = q.tr[q.tr.length >> 1], c = `${m.i},${m.x | 0},${m.y | 0}`, n = vues.get(c) ?? 0; vues.set(c, n + 1); return n < 3; }).slice(0, 60).map((q) => q.tr.map((z) => ({ ...z, t: images[z.i].t, tv: images[z.i].tv })));
}

// Un ballon garde une taille stable d'une image a l'autre ; une jambe ou un reflet, non
const saccade = (l) => mediane(l.slice(1).map((q, i) => Math.abs((q.a ?? 0) - (l[i].a ?? 0)) / Math.max(1, q.a ?? 0, l[i].a ?? 0)));

// Le plus long debut de trajectoire fidele a un vol de ballon. Ce qui suit est un choc : filet, barre, gardien
function conclure(tr, g, r0, ralenti, clair) {
  const t0 = tr[0].t, tol = Math.max(1.5, .24 * g.rb, .13 * mediane(tr.map((q, i) => i < 10 ? r0 / (1 + 1.2 * (q.t - t0)) : g.rb))); let bon = null;
  for (let n = tr.length; n >= 6 && !bon; n--) {
    let base = tr.slice(0, n), f = ajuster(base, t0, r0, ralenti);
    for (let k = 0; k < 3 && f; k++) { const e = base.map((q) => d2(f.en(q.t), q)), m = Math.max(tol, 2.2 * mediane(e)), b = base.filter((_, i) => e[i] <= m); if (b.length === base.length || b.length < Math.max(6, .75 * n)) break; base = b; f = ajuster(base, t0, r0, ralenti); }
    if (!f) continue; const e = base.map((q) => d2(f.en(q.t), q)), rms = Math.sqrt(e.reduce((a, b) => a + b * b, 0) / e.length);
    if (rms < tol && e.at(-1) < 2 * tol && base.at(-1) === tr[n - 1]) bon = { base, f, rms, n };
  }
  if (!bon) return { rejet: 'aucun vol fidele' };
  const { base, f, rms, n } = bon, a = base.map((q) => q.a ?? q.r), q = Math.max(2, base.length >> 2), retrait = mediane(a.slice(0, q)) / mediane(a.slice(-q)), der = base.at(-1), pr = base[0], duree = der.t - pr.t, monte = (pr.y - der.y) / g.rb;
  const net = mediane(base.map((q) => q.s)) / clair, stable = saccade(base) < .1 && net > 1.05, rejet = f.c < .1 ? `ne s'eloigne pas (${f.c.toFixed(2)})` : d2(f.en(t0), tr[0]) > 1.5 * r0 ? 'part de trop loin' : base.length < .6 * (der.i - pr.i + 1) ? 'trop de trous' : retrait < (stable ? 1.03 : 1.12) ? `ne rapetisse pas (${retrait.toFixed(2)}, net ${net.toFixed(2)}, saccade ${saccade(base).toFixed(2)})` : saccade(base) > .22 ? `taille instable (${saccade(base).toFixed(2)})` : duree < .15 ? 'trop court' : monte < 1.5 ? 'ne monte pas' : der.y > Math.max(g.coins[2].y, g.coins[3].y) + 2 * g.rb ? "n'atteint pas le but" : null;
  if (rejet) return { rejet, tr, f };
  // Un choc casse la vitesse. Sinon le ballon vole encore : on va jusqu'au bout de la piste
  const pas = (i) => ({ x: (tr[i].x - tr[i - 1].x) / (tr[i].i - tr[i - 1].i), y: (tr[i].y - tr[i - 1].y) / (tr[i].i - tr[i - 1].i) }), suite = []; let m = n;
  while (m < tr.length) { const u = pas(m - 1), v = pas(m), a = Math.hypot(u.x, u.y), b = Math.hypot(v.x, v.y); if (a < .35 * g.rb || b < .45 * a || b > 1.8 * a || (u.x * v.x + u.y * v.y) < .8 * a * b) break; suite.push(tr[m++]); }
  const rt = retombee(tr, g, r0, ralenti, f, m);
  if (rt) { const B = tr.slice(0, rt.n), z = rt.f.en(rt.T), b = g.versBut(z.x, z.y); return { T: rt.T, t0, choc: true, filet: true, x: b.x, y: b.y, f: rt.f, tr, base: B, suite: [], retrait, erreur: rms, note: base.length - 4 * rms / tol + 1 - 30 * saccade(base) + 14 * Math.min(1.3, mediane(base.map((q) => q.s)) / clair) }; }
  const fin = suite.at(-1) ?? der, choc = tr.length - m >= 2, b = g.versBut(fin.x, fin.y);
  return { T: fin.t, t0, choc, x: b.x, y: b.y, f, tr, base, suite, retrait, erreur: rms, note: base.length - 4 * rms / tol + (choc ? 1 : 0) - 30 * saccade(base) + 14 * Math.min(1.3, mediane(base.map((q) => q.s)) / clair) };
}

// Dans le filet, le ballon retombe sur place : sans cela, sa chute passerait pour la fin du vol et une lucarne pour un tir au sol.
// On cherche l'instant ou l'on passe du vol a la chute ; a cet instant le ballon est au fond du but, donc sa taille est connue
function retombee(tr, g, r0, ralenti, f0, n0) {
  const t0 = tr[0].t, G = .85 * 9.81 * g.rb / RAYON / ralenti ** 2, max = (1.2 * g.rb) ** 2, cout = (l, h) => l.reduce((s, q) => s + Math.min(max, d2(h(q.t), q) ** 2), 0); let m = null; if (r0 < 1.25 * g.rb) return null;
  for (let n = 6; n <= tr.length - 5; n++) {
    const T = (tr[n - 1].t + tr[n].t) / 2 - t0; if (T < .15) continue; const f = ajuster(tr.slice(0, n), t0, r0, ralenti, (1.06 * r0 / g.rb - 1) / T); if (!f) continue;
    const l = tr.slice(n), tc = tr[n].t, A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [0, 0, 0], X = [[0, 0], [0, 0]], C = [0, 0];
    for (const q of l) { const t = q.t - tc, v = [1, t, t * t / 2]; for (let i = 0; i < 3; i++) { B[i] += v[i] * q.y; for (let j = 0; j < 3; j++) A[i][j] += v[i] * v[j]; } for (let i = 0; i < 2; i++) { C[i] += v[i] * q.x; for (let j = 0; j < 2; j++) X[i][j] += v[i] * v[j]; } }
    const p = 4 / (.25 * G) ** 2; A[2][2] += p; B[2] += p * G; const y = resoudre(A, B), x = resoudre(X, C); if (!y || !x) continue; const h = (t) => ({ x: x[0] + x[1] * (t - tc), y: y[0] + y[1] * (t - tc) + y[2] * (t - tc) ** 2 / 2 });
    const c = cout(tr.slice(0, n), f.en) + cout(l, h); if (!m || c < m.c) m = { c, n, f, chute: l.at(-1).y - l[0].y, moyen: cout(l, h) / l.length, derive: Math.abs(x[1]), vol: d2(tr[n - 1], tr[n - 3]) / (tr[n - 1].t - tr[n - 3].t) };
  }
  if (!m || m.n > n0 - 2 || m.chute < 1.5 * g.rb || m.moyen > (.5 * g.rb) ** 2 || m.derive > 12 * g.rb || m.c > .6 * cout(tr, f0.en)) return null;
  const T = Math.min(tr[m.n - 1].t, t0 + (r0 / g.rb - 1) / m.f.c); return { n: m.n, f: m.f, T };
}

// Suivi coupe en plein vol (ballon peu visible) : on le recherche la ou le modele le prevoit
function prolonger(images, g, q, r0, ralenti) {
  const clair = mediane(q.base.map((z) => z.s)); let der = q.base.at(-1), manque = 0, base = [...q.base], f = q.f;
  for (let i = der.i + 1; i < images.length && manque < 6; i++) {
    const m0 = f.en(images[i].t), u = Math.max(g.rb, .7 * m0.r); let m = null, d = (1.1 + .25 * manque) * u; // u : loin du but, le ballon est plus gros et les ecarts aussi
    for (const c of images[i].c) if (c.m > 7 && c.s > .3 * clair && d2(c, m0) < d) { d = d2(c, m0); m = c; } if (!m) { manque++; continue; }
    const essai = [...base, { ...m, i, t: images[i].t, tv: images[i].tv }], n = ajuster(essai, q.t0, r0, ralenti); if (!n || Math.max(...essai.slice(-4).map((z) => d2(n.en(z.t), z))) > .6 * u) { manque++; continue; }
    base = essai; f = n; manque = 0;
  }
  if (base.length > q.base.length) { der = base.at(-1); const b = g.versBut(der.x, der.y); Object.assign(q, { base, f, T: der.t, x: b.x, y: b.y }); }
  const k = images[der.i + 1]?.t; q.perdu = k !== undefined && d2(f.en(k), der) > 1.2 * g.rb;
  // Perdu bien avant le but : on prolonge le vol jusqu'a lui, et le tir reste signale comme incertain
  const loin = f.en(der.t).r / g.rb, T = q.t0 + (r0 / g.rb - 1) / f.c; if (q.perdu && loin > 1.5 && f.c > .5 && T > der.t && T - q.t0 < 1.6) { const z = f.en(T), b = g.versBut(z.x, z.y); if (b.y > -.1) Object.assign(q, { T, x: b.x, y: Math.max(.03, b.y), prolonge: true }); }
}

// Pres de la barre, la suite tranche : le ballon reste au-dessus, ou rebondit aussitot
function suivreApres(images, g, q) {
  const der = q.suite.at(-1) ?? q.base.at(-1), clair = mediane(q.base.map((z) => z.s)), l = [], dt = mediane(images.slice(1).map((z, i) => z.t - images[i].t)), fin = Math.min(images.length, der.i + 1 + Math.ceil(.5 / dt)); const pr = q.suite.at(-2) ?? q.base.at(-2); let x = der.x, y = der.y, manque = 0, v = d2(der, pr) / (der.i - pr.i);
  for (let i = der.i + 1; i < fin && manque < 4; i++) { let m = null, d = (.8 + .4 * manque) * g.rb + .8 * v; for (const c of images[i].c) if (c.m > 7 && c.s > .5 * clair && Math.hypot(c.x - x, c.y - y) < d) { d = Math.hypot(c.x - x, c.y - y); m = c; } if (!m) { manque++; continue; } v = Math.hypot(m.x - x, m.y - y) / (manque + 1); manque = 0; ({ x, y } = m); l.push({ t: images[i].t, i, x, y, ...Object.fromEntries(Object.entries(g.versBut(x, y)).map(([k, v]) => ['b' + k, v])) }); }
  const n = Math.ceil(.12 / dt), tard = l.slice(n);
  if (l.length * dt > .25 && tard.every((z) => z.by > .985) && mediane(tard.map((z) => z.by)) > 1.01) { const k = l.findIndex((z) => z.by > 1.01); return { dessus: true, l: l.slice(0, k + 1), y: mediane(tard.map((z) => z.by)) }; }
  const der2 = l.at(-1); if (manque >= 4 && l.length * dt < .25 && Math.abs((der2?.by ?? q.y) - 1) < .07) return { barre: true, l };
  return { l: [] };
}

export function trouverTirs(images, g, { r0, force, ralenti = 1, journal, pose } = {}) {
  const tirs = [], sol = (g.coins[2].y + g.coins[3].y) / 2; let libre = -1;
  for (const p of pose ? [{ ...pose, i: images.findLastIndex((q) => q.t <= pose.fin + .001) }] : departs(images, g, r0, force)) {
    if (p.i < 0 || p.i > images.length - 6) continue;
    if (images[p.i].t < libre) continue;
    const rp = Math.max(g.rb * 1.02, g.rb + (r0 - g.rb) * (p.y - sol) / Math.max(1, g.ballon.y - sol)); // plus le ballon est pose pres, plus il est gros
    let q = null, motif = 'pas de trajectoire'; for (const tr of relier(images, g, p, rp, force)) { let z; for (let k = 0; k < 4 && tr.length - k > 7; k++) { z = conclure(k ? tr.slice(k) : tr, g, rp, ralenti, p.s / p.n); if (!z.rejet) break; } if (!z) z = conclure(tr, g, rp, ralenti, p.s / p.n); // la jambe se melange parfois au ballon sur les premieres images
      if (z.rejet) { motif = z.rejet; continue; } const recul = Math.min(...[0, 1, 2, 3].map((k) => d2(z.f.en(images[Math.min(images.length - 1, p.i + k)].t), p))) / rp; if (recul > 2.3) motif = `ne part pas du ballon (${recul.toFixed(1)})`; else if (!q || z.note > q.note) { q = z; z.recul = recul; } }
    if (!q) { journal?.(p, motif); continue; }
    if (!q.choc && !q.suite.length) prolonger(images, g, q, rp, ralenti);
    const plus = [...q.suite]; let doute = q.y > .84 && q.y < 1.12;
    if (doute && !q.choc && !q.prolonge) { const a = suivreApres(images, g, q); if (a.dessus) { plus.push(...a.l); const z = a.l.at(-1); q.T = z.t; q.x = z.bx; q.y = Math.max(1.02, a.y); } else if (a.barre) { q.choc = true; const z = a.l.at(-1); if (z) { plus.push(...a.l); q.T = z.t; q.x = z.bx; q.y = z.by; } } }
    doute = (doute || [...q.base, ...plus].some((z) => g.versBut(z.x, z.y).y > .93)) && q.y < 1.12; libre = q.T + .3; const temps = (T) => { const k = images.findIndex((z) => z.t >= T - 1e-6); return k < 0 ? images.at(-1).tv + T - images.at(-1).t : images[k].tv; };
    const dec = images[p.i].d ?? { x: 0, y: 0 }, im = (z) => g.versVideo({ x: z.x + dec.x, y: z.y + dec.y }), suite = [];
    for (let k = 0; k <= 24; k++) { const Tf = q.prolonge ? q.T : q.base.at(-1).t, T = q.t0 + (Tf - q.t0) * k / 24; suite.push({ t: temps(q.t0) + (temps(Tf) - temps(q.t0)) * k / 24, ...im(q.f.en(T)), r: q.f.en(T).r / g.e }); }
    for (const z of plus) suite.push({ t: temps(z.t), ...im(z), r: g.rb / g.e });
    tirs.push({ depart: temps(q.t0), arrivee: temps(q.T), x: q.x, y: q.y, touche: q.choc, doute, perdu: !q.choc && !!q.perdu, trace: suite, detail: q });
  }
  return tirs;
}

/* Ou ca tombe, et combien ca vaut */
// Les decoupages du but. Lignes de haut en bas, bords des colonnes en part de la largeur. Changer les points ici
const grille = (bords, points, noms) => points.flatMap((l, i) => l.map((p, j) => ({ id: `case-${i}-${j}`, nom: noms[i][j], points: p, x: [bords[j], bords[j + 1]], y: [1 - (i + 1) / points.length, 1 - i / points.length] })));
const LG = 'Lucarne gauche', LD = 'Lucarne droite', FG = 'Petit filet gauche', FD = 'Petit filet droit';
export const GRILLES = {
  6: grille([0, .2, .8, 1], [[50, 15, 50], [30, 10, 30]], [[LG, 'En haut, au centre', LD], [FG, 'En bas, au centre', FD]]),
  8: grille([0, .2, .5, .8, 1], [[50, 15, 15, 50], [30, 10, 10, 30]], [[LG, 'En haut, centre gauche', 'En haut, centre droit', LD], [FG, 'En bas, centre gauche', 'En bas, centre droit', FD]]),
  15: grille([0, .2, .4, .6, .8, 1], [[50, 30, 20, 30, 50], [30, 15, 10, 15, 30], [40, 20, 10, 20, 40]], [[LG, 'En haut, centre gauche', 'En haut, au centre', 'En haut, centre droit', LD], ['Mi-hauteur, à gauche', 'Mi-hauteur, centre gauche', 'Plein centre', 'Mi-hauteur, centre droit', 'Mi-hauteur, à droite'], [FG, 'En bas, centre gauche', 'En bas, au centre', 'En bas, centre droit', FD]]),
  lucarnes: [{ id: 'case-0-0', nom: LG, points: 50, x: [0, .2], y: [.5, 1] }, { id: 'case-0-1', nom: LD, points: 50, x: [.8, 1], y: [.5, 1] }], // tout le reste vaut zero
};
export function juger({ x, y, touche }, largeurBut = 7.32, hauteurBut = 2.44, zones = GRILLES[8]) {
  const X = x * largeurBut, Y = y * hauteurBut, bord = .17, cadre = zones === GRILLES.lucarnes ? 0 : 20; // bord : rayon du ballon et demi-poteau
  if (touche && Math.abs(Y - hauteurBut) < bord && X > -bord && X < largeurBut + bord) return { id: 'barre', nom: 'La barre', points: cadre };
  if (touche && Y < hauteurBut + bord && (Math.abs(X) < bord || Math.abs(X - largeurBut) < bord)) return { id: 'poteau', nom: 'Le poteau', points: cadre };
  if (Y > hauteurBut) return { id: 'dessus', nom: 'Au-dessus', points: 0 }; if (X < 0) return { id: 'gauche', nom: 'À côté, à gauche', points: 0 }; if (X > largeurBut) return { id: 'droite', nom: 'À côté, à droite', points: 0 };
  return zones.find((z) => x >= z.x[0] && x <= z.x[1] && Math.max(0, y) >= z.y[0]) ?? { id: 'but', nom: 'But, hors lucarne', points: 0 };
}
