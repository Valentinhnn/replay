/* Le telephone est-il toujours a sa place ? On suit une quarantaine de details fixes du decor (poteaux, arbres, murs, lignes).
   Sert aussi a retrouver le but apres un mouvement. Aucun acces a la page. Teste avec essais/lucarne/essai-bouge.mjs */
const Q = 6, NB = (2 * Q + 1) ** 2; // demi-cote d'un detail, en pixels
export function gris(p, L, H, pas = 1) { // pixels RGBA -> luminance, reduite par moyenne
  const l = Math.floor(L / pas), h = Math.floor(H / pas), o = new Float32Array(l * h); for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) { let s = 0; for (let j = 0; j < pas; j++) for (let i = 0; i < pas; i++) { const k = ((y * pas + j) * L + x * pas + i) * 4; s += p[k] + 2 * p[k + 1] + p[k + 2]; } o[y * l + x] = s / (4 * pas * pas); } return { f: o, L: l, H: h };
}
function modele({ f, L }, x, y) { const v = new Float32Array(NB); let m = 0, k = 0; for (let j = -Q; j <= Q; j++) for (let i = -Q; i <= Q; i++) m += v[k++] = f[(y + j) * L + x + i]; m /= NB; let e = 0; for (k = 0; k < NB; k++) { v[k] -= m; e += v[k] * v[k]; } e = Math.sqrt(e); for (k = 0; k < NB; k++) v[k] /= e || 1; return { x, y, v, e: e / (2 * Q + 1) }; }
function ressemble({ f, L, H }, v, x, y) { if (x < Q || y < Q || x >= L - Q || y >= H - Q) return -1; let s = 0, a = 0, aa = 0, k = 0; for (let j = -Q; j <= Q; j++) { let i = (y + j) * L + x - Q; for (let n = 0; n <= 2 * Q; n++, i++) { const w = f[i]; s += v[k++] * w; a += w; aa += w * w; } } const e = aa - a * a / NB; return e > NB * 2 ? s / Math.sqrt(e) : -1; }
// Details nets dans les deux sens (coins), bien repartis dans l'image
function details(g, nx, ny, max, eviter) {
  const { f, L, H } = g, R = []; for (let cy = 0; cy < ny; cy++) for (let cx = 0; cx < nx; cx++) {
    const x0 = Math.max(Q + 2, Math.floor(cx * L / nx)), x1 = Math.min(L - Q - 3, Math.floor((cx + 1) * L / nx)), y0 = Math.max(Q + 2, Math.floor(cy * H / ny)), y1 = Math.min(H - Q - 3, Math.floor((cy + 1) * H / ny)); let m = null;
    for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x += 3) { if (eviter?.(x, y)) continue; let a = 0, b = 0, c = 0; for (let j = -Q; j <= Q; j += 2) for (let i = -Q; i <= Q; i += 2) { const k = (y + j) * L + x + i, u = f[k + 1] - f[k - 1], w = f[k + L] - f[k - L]; a += u * u; b += w * w; c += u * w; } const s = (a + b) / 2 - Math.sqrt(((a - b) / 2) ** 2 + c * c); if (!m || s > m.s) m = { x, y, s }; } if (m && m.s > 49 * 14) R.push(m); }
  return R.sort((a, b) => b.s - a.s).slice(0, max).map((p) => modele(g, p.x, p.y));
}
function chercher(g, d, cx, cy, R) { let m = { c: -1, x: cx, y: cy }; for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) { const c = ressemble(g, d.v, x, y); if (c > m.c) m = { c, x, y }; } return m; }
const mediane = (l) => { const t = [...l].sort((a, b) => a - b); return t[t.length >> 1] ?? 0; };

export class Decor {
  constructor(g, eviter) { this.d = details(g, 11, 8, 44, eviter); for (const p of this.d) p.sur = 1; this.recent = null; this.x = 0; this.y = 0; }
  // Part du decor retrouvee a sa place, au tremblement pres. { ok, x, y } : x, y = petit glissement
  voir(g, exigeant = false) { // exigeant : apres une pause, il faut retrouver plus de la moitie du decor
    const essai = (D, ox, oy) => { const t = D.map((p) => { const r = chercher(g, p, p.x + ox, p.y + oy, 4); return r.c > .62 ? { dx: r.x - p.x, dy: r.y - p.y } : null; }), v = t.filter(Boolean), x = mediane(v.map((r) => r.dx)), y = mediane(v.map((r) => r.dy)), bon = t.map((r) => !!r && Math.abs(r.dx - x) < 1.6 && Math.abs(r.dy - y) < 1.6), S = D.reduce((s, p) => s + p.sur, 0); return { x, y, bon, part: S ? D.reduce((s, p, i) => s + (bon[i] ? p.sur : 0), 0) / S : 0, n: bon.filter(Boolean).length }; };
    let D = this.d, r = essai(D, this.x, this.y), b = 0; if (this.recent && (r.part < .45)) { const q = essai(this.recent.d, this.x - this.recent.x, this.y - this.recent.y); if (q.part > r.part) { r = q; D = this.recent.d; b = 1; } }
    const ok = this.d.length < 6 || (r.n >= 4 && r.part > (exigeant ? .5 : .28)); this.part = r.part; if (!ok) return { ok, part: r.part, x: this.x, y: this.y };
    this.x = r.x + (b ? this.recent.x : 0); this.y = r.y + (b ? this.recent.y : 0); D.forEach((p, i) => { p.sur += ((r.bon[i] ? 1 : .08) - p.sur) * .06; }); // un detail souvent cache compte moins
    this.n = (this.n ?? 0) + 1; if (this.n % 80 === 0 && r.part > .5) this.recent = { d: details(g, 11, 8, 44).map((p) => ({ ...p, sur: 1 })), x: this.x, y: this.y }; return { ok, part: r.part, x: this.x, y: this.y }; // le soleil tourne : on rafraichit
  }
}

/* Ou est passe le but ? a, b : gris des images entieres d'avant et de maintenant, meme taille (environ 320 de large).
   coins en pixels de a. Rend les coins dans b, ou null si ce n'est pas sur */
export function retrouver(a, b, coins) {
  const demi = ({ f, L, H }) => { const l = L >> 1, h = H >> 1, o = new Float32Array(l * h); for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) { const k = 2 * y * L + 2 * x; o[y * l + x] = (f[k] + f[k + 1] + f[k + L] + f[k + L + 1]) / 4; } return { f: o, L: l, H: h }; }, A = demi(a), B = demi(b), M = [], larg = Math.hypot(coins[1].x - coins[0].x, coins[1].y - coins[0].y);
  for (const p of details(A, 14, 9, 80)) { let m = { c: -1 }, z = -1; const C = []; for (let y = Q; y < B.H - Q; y += 2) for (let x = Q; x < B.L - Q; x += 2) { const c = ressemble(B, p.v, x, y); if (c > .4) C.push({ x, y, c }); } C.sort((u, v) => v.c - u.c); for (const q of C.slice(0, 6)) { const r = chercher(B, p, q.x, q.y, 1); if (r.c > m.c) { if (m.c > 0 && Math.hypot(r.x - m.x, r.y - m.y) > 4) z = m.c; m = r; } else if (Math.hypot(r.x - m.x, r.y - m.y) > 4) z = Math.max(z, r.c); } if (m.c > .7) M.push({ a: { x: 2 * p.x, y: 2 * p.y }, b: { x: 2 * m.x, y: 2 * m.y }, u: m.c - z }); }
  if (M.length < 7) return null; let best = { n: 0 }; // deplacement + rotation + zoom, vote sur toutes les paires
  const calc = (p, q) => { const dx = q.a.x - p.a.x, dy = q.a.y - p.a.y, ex = q.b.x - p.b.x, ey = q.b.y - p.b.y, d = dx * dx + dy * dy; if (d < 900) return null; const s = (dx * ex + dy * ey) / d, r = (dx * ey - dy * ex) / d, k = Math.hypot(s, r); if (k < .7 || k > 1.45 || Math.abs(Math.atan2(r, s)) > .5) return null; return { s, r, x: p.b.x - s * p.a.x + r * p.a.y, y: p.b.y - r * p.a.x - s * p.a.y }; }, app = (T, p) => ({ x: T.s * p.x - T.r * p.y + T.x, y: T.r * p.x + T.s * p.y + T.y });
  for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) { const T = calc(M[i], M[j]); if (!T) continue; let n = 0; for (const m of M) { const p = app(T, m.a); if (Math.hypot(p.x - m.b.x, p.y - m.b.y) < 5) n++; } if (n > best.n) best = { n, T }; }
  if (best.n < Math.max(7, .28 * M.length)) return null; const I = M.filter((m) => { const p = app(best.T, m.a); return Math.hypot(p.x - m.b.x, p.y - m.b.y) < 5; });
  // Affiner : moindres carres sur les bons, puis chaque coin du but est cherche autour de sa place prevue
  const mo = (f) => I.reduce((s, m) => s + f(m), 0) / I.length, ax = mo((m) => m.a.x), ay = mo((m) => m.a.y), bx = mo((m) => m.b.x), by = mo((m) => m.b.y); let s = 0, r = 0, d = 0; for (const m of I) { const u = m.a.x - ax, v = m.a.y - ay, w = m.b.x - bx, z = m.b.y - by; s += u * w + v * z; r += u * z - v * w; d += u * u + v * v; } s /= d; r /= d; const T = { s, r, x: bx - s * ax + r * ay, y: by - r * ax - s * ay };
  const out = coins.map((c) => { const x = Math.round(c.x), y = Math.round(c.y), p = app(T, c); if (x < Q || y < Q || x >= a.L - Q || y >= a.H - Q) return { ...p, sur: 0 }; const m = chercher(b, modele(a, x, y), Math.round(p.x), Math.round(p.y), 5); return m.c > .75 ? { x: m.x + c.x - x, y: m.y + c.y - y, sur: 1 } : { ...p, sur: 0 }; });
  if (out.some((p) => p.x < 1 || p.y < 1 || p.x > b.L - 1 || p.y > b.H - 1)) return null; const l2 = Math.hypot(out[1].x - out[0].x, out[1].y - out[0].y); if (l2 < .6 * larg || l2 > 1.6 * larg) return null; return { coins: out.map(({ x, y }) => ({ x, y })), n: best.n, sur: M.length };
}
