// Lecture et ecriture des videos, dans le navigateur : rien n'est envoye nulle part
import { ALL_FORMATS, BlobSource, BufferTarget, CanvasSink, CanvasSource, Input, Mp4OutputFormat, Output, QUALITY_HIGH, WebMOutputFormat, getFirstEncodableVideoCodec } from 'mediabunny';

export async function ouvrirVideo(fichier) {
  const entree = new Input({ source: new BlobSource(fichier), formats: ALL_FORMATS });
  const piste = await entree.getPrimaryVideoTrack().catch(() => null);
  if (!piste) throw new Error("Ce fichier n'est pas une vidéo lisible. Essaie un MP4 ou un MOV.");
  if (!(await piste.canDecode())) throw new Error("Ce navigateur ne sait pas lire ce format (souvent le HEVC de l'iPhone). Dans Réglages, Appareil photo, Formats, choisis « Le plus compatible », ou convertis la vidéo en MP4 H.264.");
  const debut = await piste.getFirstTimestamp(), fin = await piste.computeDuration();
  const { averagePacketRate } = await piste.computePacketStats(200);
  return { fichier, piste, debut, fin, duree: fin - debut, ips: averagePacketRate, l: piste.displayWidth, h: piste.displayHeight };
}


// Extrait les images entre a et b (secondes de la video), au plus `max` images
export async function extraireImages(video, a, b, { cote = 1280, max = 600, suivi = () => {} } = {}) {
  const e = Math.min(1, cote / Math.max(video.l, video.h)), l = Math.round(video.l * e / 2) * 2, h = Math.round(video.h * e / 2) * 2;
  const sink = new CanvasSink(video.piste, { width: l, height: h, fit: 'fill', poolSize: 3 });
  const pas = Math.max(1, Math.ceil((b - a) * video.ips / max)), images = [];
  // toBlob d'une toile de page ralentit quand l'onglet est cache : on passe par une toile hors page
  const copie = new OffscreenCanvas(l, h), cc = copie.getContext('2d', { alpha: false });
  let n = 0;
  for await (const { canvas, timestamp } of sink.canvases(a, b)) {
    if (n++ % pas) continue;
    cc.drawImage(canvas, 0, 0); images.push({ t: timestamp, blob: await copie.convertToBlob({ type: 'image/jpeg', quality: .92 }) });
    suivi(Math.min(1, (timestamp - a) / (b - a)));
  }
  if (images.length < 5) throw new Error('Le passage choisi est trop court : garde au moins une demi-seconde.');
  return new Pellicule(images, l, h);
}

// Images gardees en JPEG, decodees a la demande : la memoire reste raisonnable
export class Pellicule {
  constructor(images, l, h) { Object.assign(this, { images, l, h, pretes: new Map() }); }
  get n() { return this.images.length; }
  t(i) { return this.images[i].t; }
  get ips() { return (this.n - 1) / (this.t(this.n - 1) - this.t(0)); }
  indice(t) { let a = 0, b = this.n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (this.t(m) <= t + 1e-4) a = m; else b = m - 1; } return a; }
  image(i) {
    let p = this.pretes.get(i);
    if (p) { this.pretes.delete(i); this.pretes.set(i, p); return p; }
    p = createImageBitmap(this.images[i].blob).then((b) => (p.bitmap = b));
    this.pretes.set(i, p);
    if (this.pretes.size > 40) { const [vieux, q] = this.pretes.entries().next().value; this.pretes.delete(vieux); q.then((b) => setTimeout(() => b.close(), 500)); }
    return p;
  }
  // L'image si elle est deja decodee, et prepare les suivantes
  tout_de_suite(i) { for (let k = 0; k < 8 && i + k < this.n; k++) this.image(i + k); return this.pretes.get(i)?.bitmap; }
}

// dessine(ctx, t) est appele pour chaque image de la video produite
export async function exporterVideo({ l, h, duree, ips = 30, dessine, suivi = () => {} }) {
  const toile = new OffscreenCanvas(l, h), ctx = toile.getContext('2d', { alpha: false });
  const mp4 = await getFirstEncodableVideoCodec(['avc'], { width: l, height: h });
  const codec = mp4 ?? await getFirstEncodableVideoCodec(['vp9', 'vp8'], { width: l, height: h });
  if (!codec) throw new Error("Ce navigateur ne sait pas créer de vidéo. Essaie avec Chrome ou Edge.");
  const sortie = new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(), target: new BufferTarget() });
  const source = new CanvasSource(toile, { codec, bitrate: QUALITY_HIGH });
  sortie.addVideoTrack(source, { frameRate: ips });
  await sortie.start();
  const total = Math.round(duree * ips);
  for (let i = 0; i < total; i++) { await dessine(ctx, i / ips); await source.add(i / ips, 1 / ips); suivi((i + 1) / total); }
  await sortie.finalize();
  return new File([sortie.target.buffer], `replay.${mp4 ? 'mp4' : 'webm'}`, { type: mp4 ? 'video/mp4' : 'video/webm' });
}

export function telecharger(fichier, nom) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(fichier); a.download = nom + fichier.name.slice(fichier.name.lastIndexOf('.')); a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}
