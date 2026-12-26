// Turns layered drawings (petals painted back to front, each with a white gap
// round it) into plain filled paths: rasterise big, trace the edge, fit curves.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const sharp = createRequire(import.meta.url)("sharp");
const S = 60,
  PAD = 1,
  N = (24 + 2 * PAD) * S;

async function raster(body) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}" viewBox="${-PAD} ${-PAD} ${24 + 2 * PAD} ${24 + 2 * PAD}"><rect x="-9" y="-9" width="99" height="99" fill="#fff"/>${body}</svg>`;
  const png = execFileSync("rsvg-convert", [], { input: svg, maxBuffer: 1e9 });
  const { data, info } = await sharp(png)
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return (x, y) => 1 - data[(y * N + x) * info.channels] / 255;
}
function contours(v) {
  const next = new Map(),
    pt = new Map();
  const lerp = (a, b) => (0.5 - a) / (b - a);
  const H = (x, y) => {
    const k = `h${x},${y}`;
    if (!pt.has(k)) pt.set(k, [x + lerp(v(x, y), v(x + 1, y)), y]);
    return k;
  };
  const V = (x, y) => {
    const k = `v${x},${y}`;
    if (!pt.has(k)) pt.set(k, [x, y + lerp(v(x, y), v(x, y + 1))]);
    return k;
  };
  for (let y = 0; y < N - 1; y++)
    for (let x = 0; x < N - 1; x++) {
      const c =
        (v(x, y) > 0.5) |
        ((v(x + 1, y) > 0.5) << 1) |
        ((v(x + 1, y + 1) > 0.5) << 2) |
        ((v(x, y + 1) > 0.5) << 3);
      if (!c || c === 15) continue;
      const T = () => H(x, y),
        B = () => H(x, y + 1),
        L = () => V(x, y),
        R = () => V(x + 1, y);
      const e = {
        1: [[L, T]],
        2: [[T, R]],
        3: [[L, R]],
        4: [[R, B]],
        5: [
          [L, T],
          [R, B],
        ],
        6: [[T, B]],
        7: [[L, B]],
        8: [[B, L]],
        9: [[B, T]],
        10: [
          [T, R],
          [B, L],
        ],
        11: [[B, R]],
        12: [[R, L]],
        13: [[R, T]],
        14: [[T, L]],
      }[c];
      for (const [a, b] of e) next.set(a(), b());
    }
  const out = [];
  while (next.size) {
    const start = next.keys().next().value;
    let k = start;
    const loop = [];
    while (next.has(k)) {
      loop.push(pt.get(k));
      const n = next.get(k);
      next.delete(k);
      k = n;
    }
    out.push(
      loop.map(([x, y]) => [x / S + 0.5 / S - PAD, y / S + 0.5 / S - PAD]),
    );
  }
  return out;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]],
  add = (a, b) => [a[0] + b[0], a[1] + b[1]],
  mul = (a, s) => [a[0] * s, a[1] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1],
  len = (a) => Math.hypot(...a),
  unit = (a) => mul(a, 1 / (len(a) || 1));
const area = (p) =>
  p.reduce((s, a, i) => {
    const b = p[(i + 1) % p.length];
    return s + a[0] * b[1] - b[0] * a[1];
  }, 0) / 2;
function fit(p, t1, t2, tol, out, depth = 0) {
  const n = p.length;
  if (n < 3) {
    const d = len(sub(p[n - 1], p[0])) / 3;
    out.push([
      p[0],
      add(p[0], mul(t1, d)),
      add(p[n - 1], mul(t2, d)),
      p[n - 1],
    ]);
    return;
  }
  let u = [0];
  for (let i = 1; i < n; i++) u.push(u[i - 1] + len(sub(p[i], p[i - 1])));
  u = u.map((x) => x / u[n - 1]);
  let best,
    worst = 0;
  for (let it = 0; it < 8; it++) {
    let c00 = 0,
      c01 = 0,
      c11 = 0,
      x0 = 0,
      x1 = 0;
    for (let i = 0; i < n; i++) {
      const t = u[i],
        s = 1 - t,
        b0 = s * s * s,
        b1 = 3 * t * s * s,
        b2 = 3 * t * t * s,
        b3 = t * t * t;
      const a1 = mul(t1, b1),
        a2 = mul(t2, b2),
        q = sub(p[i], add(mul(p[0], b0 + b1), mul(p[n - 1], b2 + b3)));
      c00 += dot(a1, a1);
      c01 += dot(a1, a2);
      c11 += dot(a2, a2);
      x0 += dot(a1, q);
      x1 += dot(a2, q);
    }
    const det = c00 * c11 - c01 * c01,
      L = len(sub(p[n - 1], p[0]));
    let l = det ? (x0 * c11 - x1 * c01) / det : 0,
      r = det ? (c00 * x1 - c01 * x0) / det : 0;
    if (l < L * 1e-3 || r < L * 1e-3) l = r = L / 3;
    const c = [
      p[0],
      add(p[0], mul(t1, l)),
      add(p[n - 1], mul(t2, r)),
      p[n - 1],
    ];
    const at = (t) => {
      const s = 1 - t;
      return add(
        add(mul(c[0], s ** 3), mul(c[1], 3 * t * s * s)),
        add(mul(c[2], 3 * t * t * s), mul(c[3], t ** 3)),
      );
    };
    let e = 0,
      wi = n >> 1;
    for (let i = 1; i < n - 1; i++) {
      const d = len(sub(at(u[i]), p[i]));
      if (d > e) {
        e = d;
        wi = i;
      }
    }
    if (!best || e < best.e) best = { c, e };
    worst = wi;
    if (e < tol) break;
    u = u
      .map((t) => {
        const s = 1 - t,
          q = at(t);
        return [t, s, q];
      })
      .map(([t, s, q], i) => {
        const d1 = add(
          add(mul(sub(c[1], c[0]), 3 * s * s), mul(sub(c[2], c[1]), 6 * s * t)),
          mul(sub(c[3], c[2]), 3 * t * t),
        );
        const d2 = add(
          mul(add(sub(c[2], mul(c[1], 2)), c[0]), 6 * s),
          mul(add(sub(c[3], mul(c[2], 2)), c[1]), 6 * t),
        );
        const r = sub(q, p[i]),
          den = dot(d1, d1) + dot(r, d2);
        return den ? Math.min(1, Math.max(0, t - dot(r, d1) / den)) : t;
      });
  }
  if (best.e < tol || depth > 12) {
    out.push(best.c);
    return;
  }
  const w = Math.min(n - 2, Math.max(1, worst)),
    k = 6;
  const t = unit(sub(p[Math.max(0, w - k)], p[Math.min(n - 1, w + k)]));
  fit(p.slice(0, w + 1), t1, t, tol, out, depth + 1);
  fit(p.slice(w), mul(t, -1), t2, tol, out, depth + 1);
}
const f = (x) => String(+x.toFixed(2)).replace(/^(-?)0\./, "$1.");
function toPath(loop, tol) {
  const n = loop.length,
    g = (i) => loop[((i % n) + n) % n],
    K = 9;
  // corner: the direction turns sharply within a few pixels
  const turn = loop.map((_, i) => {
    const a = unit(sub(g(i), g(i - K))),
      b = unit(sub(g(i + K), g(i)));
    return Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
  });
  const cs = [];
  for (let i = 0; i < n; i++)
    if (turn[i] > 0.7) {
      let top = true;
      for (let j = -K; j <= K; j++)
        if (
          turn[(((i + j) % n) + n) % n] > turn[i] ||
          (turn[(((i + j) % n) + n) % n] === turn[i] && j < 0)
        )
          top = false;
      if (top) cs.push(i);
    }
  const smooth = !cs.length;
  if (smooth) cs.push(0);
  const segs = [];
  cs.forEach((a, i) => {
    let b = cs[(i + 1) % cs.length];
    if (b <= a) b += n;
    const p = [];
    for (let j = a; j <= b; j++) p.push(g(j));
    const m = Math.min(5, p.length - 1);
    let t1 = unit(sub(p[m], p[0])),
      t2 = unit(sub(p[p.length - 1 - m], p[p.length - 1]));
    if (smooth) {
      t1 = unit(sub(g(m), g(-m)));
      t2 = mul(t1, -1);
    }
    fit(p, t1, t2, tol, segs);
  });
  return (
    `M${f(segs[0][0][0])} ${f(segs[0][0][1])}` +
    segs
      .map(
        (s) =>
          `C${s
            .slice(1)
            .map((q) => `${f(q[0])} ${f(q[1])}`)
            .join(" ")}`,
      )
      .join("") +
    "Z"
  );
}
// layers: {d, tone:1|2, gap, line, cut}. line = stroke width of a solid line; cut = stroke width taken away
const layer = (l, tone) => {
  const t = l.t ? ` transform="${l.t}"` : "",
    cap = 'stroke-linecap="round" stroke-linejoin="round"';
  const p = (fill, stroke, w) =>
    `<path d="${l.d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" ${cap}${t}/>`;
  if (l.cut) return p("none", "#fff", l.cut);
  // ol: an outlined petal that hides what's behind it, washed with the pale tone
  if (l.ol)
    return tone === 1
      ? p(l.open ? "none" : "#fff", "#000", l.ol)
      : p(
          l.open ? "none" : l.wash === false ? "#fff" : "#000",
          "#fff",
          l.open ? 0 : l.ol * 0.5,
        );
  const mine = (l.tone ?? 1) === tone,
    ink = mine ? "#000" : "#fff";
  const gap = l.gap
    ? p(
        l.line ? "none" : "#fff",
        "#fff",
        2 * l.gap + (l.line ?? 0) + (l.soft ?? 0),
      )
    : "";
  if (!mine && tone === 2) return gap; // pale runs on under solid, so no seam shows
  return gap + (l.line ? p("none", ink, l.line) : p(ink, ink, l.soft ?? 0));
};
export async function compile(
  layers,
  { pale = 0.45, tol = 0.025, wrap = "" } = {},
) {
  let out = "";
  for (const tone of [2, 1]) {
    if (
      !layers.some(
        (l) =>
          !l.cut &&
          ((l.tone ?? 1) === tone || (l.ol && l.wash !== false && !l.open)),
      )
    )
      continue;
    const v = await raster(
      `<g transform="${wrap}">${layers.map((l) => layer(l, tone)).join("")}</g>`,
    );
    const loops = contours(v).filter((l) => Math.abs(area(l)) > 0.06);
    const d = loops.map((l) => toPath(l, tol)).join("");
    out +=
      tone === 2 ? `<path opacity="${pale}" d="${d}"/>` : `<path d="${d}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">${out}</svg>`;
}
