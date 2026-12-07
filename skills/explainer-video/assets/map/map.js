// map.js: the world drawn on one canvas, for a film whose story moves across a map.
// A camera flies between places, a route line draws itself along great circles, and pins keep their size on screen.
// The coastlines are Natural Earth's (public domain), bundled in map-world.js and map-detail.js: nothing is downloaded.
// Every frame is drawn from the time alone (tracks and time-stamped lists), so frames can be rendered in any order.
//
//   <script src="map/map-world.js"></script>      1:110m, 52 KB: enough down to about zoom 2.5
//   <script src="map/map-detail.js"></script>     1:50m, 520 KB: load it too when the camera goes closer than that
//   <script src="map/map.js"></script>
//
//   const M = StageMap(film, scene, {
//     centre: -160,                                  // the meridian in the middle of the map. Centre it on the story.
//     places: { sf: [-122.42, 37.77], taipei: [121.56, 25.03] },      // [longitude, latitude] in degrees, east and north positive
//     start: { fit: ["sf", "taipei"], pad: 220 },    // or { at: "sf", zoom: 6 }. Zoom 1 is the whole world across the frame.
//     borders: false, graticule: 15, shade: { top: 0, bottom: 0, left: 0, right: 0 } });   // shade: px of soft shade under the type on that side
//
//   M.cam.to(t, { at: "taipei", zoom: 9 }, { dur: 2 })        fly there. A long flight pulls back first (hop: 0 stops that).
//   M.cam.fit(t, ["sf", "taipei"], { pad: 200, area })        frame these places (inside a screen rectangle, if given)
//   const line = M.route("sf", { color: "accent" });          a line that starts here ...
//   line.to("taipei", t, { dur: 2.4, style: "solid" })        ... and draws to there on a great circle. style: solid, dash, dots.
//   line.km, line.legs[i].km                                  great-circle lengths, computed: put these on screen, never a typed number
//   M.pin("taipei", t, { label: "Taipei", note: "25° N", side: "left", until })      a dot that keeps its size, with a name
//   M.label([-150, 5], "PACIFIC OCEAN", { maxZoom: 4, from: t, italic: true })       a name engraved on the map, shown between two zooms
//   M.dim(t, { ground: 0.25, marks: 1 }, { dur })             fade the map (and, separately, its lines and pins) under a diagram
//   M.shade(t, { top: 0 })                                    change a side's shade when its type leaves or arrives
//   M.screen("taipei", t)                                     where a place is on the frame at time t, in pixels
//   M.km("sf", "taipei")                                      the great-circle distance between two places
//
// The projection is Equal Earth (Savric, Patterson and Jenny, 2018): areas are true, and the whole world fits the frame.
window.StageMap = function (film, scene, o = {}) {
  const W = o.w ?? film.W, H = o.h ?? film.H, RAD = Math.PI / 180, LON0 = o.centre ?? 0, DATA = window.MAPDATA || {};
  if (!DATA.world) film.problem("map.js: load map/map-world.js before map/map.js");
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = u => (u <= 0 ? 0 : u >= 1 ? 1 : u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2), out = u => (u <= 0 ? 0 : u >= 1 ? 1 : 1 - Math.pow(1 - u, 3));

  // ---------- colours: all from the look's tokens, so the map works in every look ----------
  const css = getComputedStyle(document.getElementById("stage")), tok = k => css.getPropertyValue("--" + k).trim();
  const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true }); probe.canvas.width = probe.canvas.height = 1;
  const rgb = c => { probe.clearRect(0, 0, 1, 1); probe.fillStyle = "#000"; probe.fillStyle = tok(c) || c; probe.fillRect(0, 0, 1, 1); return [...probe.getImageData(0, 0, 1, 1).data.slice(0, 3)]; };
  const mix = (a, b, u) => { const p = rgb(a), q = rgb(b); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * u)).join(",")})`; };
  const rgba = (c, a) => `rgba(${rgb(c).join(",")},${a})`;
  const BG = rgb("bg"), DARK = (0.2126 * BG[0] + 0.7152 * BG[1] + 0.0722 * BG[2]) / 255 < 0.4;
  const C = { off: tok("bg"), sea: mix("bg", "panel", 0.4), land: mix("panel", "faint", DARK ? 0.55 : 0.4), coast: mix("faint", "muted", 0.55), grid: tok("faint"), border: tok("muted"), ...(o.colors || {}) };
  const col = k => tok(k) || k;
  const FONT = { text: tok("text") || "sans-serif", display: tok("display") || "serif", mono: tok("mono") || "monospace" };

  // ---------- the projection: Equal Earth, centred on LON0. rel is degrees east of the centre. ----------
  const A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796, MM = Math.sqrt(3) / 2;
  const ee = (rel, lat) => { const th = Math.asin(MM * Math.sin(lat * RAD)), t2 = th * th, t6 = t2 * t2 * t2;
    return [rel * RAD * Math.cos(th) / (MM * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))), th * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))]; };
  const wrap = lon => { let r = (lon - LON0) % 360; if (r < -180) r += 360; else if (r >= 180) r -= 360; return r; };
  const plane = p => ee(wrap(p[0]), p[1]);                        // [lon, lat] -> the map's own flat coordinates (y up)
  const S0 = W / (2 * ee(180, 0)[0]);                             // pixels per map unit at zoom 1: the world fills the frame's width
  const where = p => { if (typeof p !== "string") return p; const q = (o.places || {})[p]; if (!q) film.problem("map.js: no place named " + p); return q || [LON0, 0]; };

  // ---------- the ground: built once, as paths in map coordinates ----------
  function build(d) {
    const k = 1 / d.step, land = new Path2D(), coast = new Path2D(), borders = new Path2D();
    const add = (a, ring) => {
      const raw = []; for (let i = 0, x = 0, y = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; raw.push([x * k, y * k]); }
      // unwrap the longitudes so the line never jumps across the map's edge; a line that runs past the edge is drawn twice
      // (Antarctica is closed by a real run along the pole, from 180 to -180: that step is kept as it is)
      const R = [[wrap(raw[0][0]), raw[0][1]]]; let lo = R[0][0], hi = lo;
      for (let i = 1; i < raw.length; i++) { let dl = raw[i][0] - raw[i - 1][0]; if (raw[i][1] > -89.9 || raw[i - 1][1] > -89.9) { if (dl > 180) dl -= 360; else if (dl < -180) dl += 360; } const r = R[i - 1][0] + dl; R.push([r, raw[i][1]]); lo = Math.min(lo, r); hi = Math.max(hi, r); }
      const shifts = [0]; if (hi > 180.001) shifts.push(-360); if (lo < -180.001) shifts.push(360);
      for (const s of shifts) {
        const P = R.map(q => ee(q[0] + s, q[1]));
        if (ring) { P.forEach((p, i) => (i ? land.lineTo(p[0], p[1]) : land.moveTo(p[0], p[1]))); land.closePath(); }
        // Natural Earth cuts land at the 180th meridian and closes Antarctica along the pole: those edges are not coasts
        const path = ring ? coast : borders;
        P.forEach((p, i) => { const seam = i > 0 && ((Math.abs(raw[i][0]) >= 179.99 && Math.abs(raw[i - 1][0]) >= 179.99) || (raw[i][1] <= -89.9 && raw[i - 1][1] <= -89.9));
          if (i === 0 || seam) path.moveTo(p[0], p[1]); else path.lineTo(p[0], p[1]); });
      }
    };
    d.land.forEach(a => add(a, true)); d.lakes.forEach(a => add(a, true)); d.borders.forEach(a => add(a, false));
    return { land, coast, borders };
  }
  const empty = { land: new Path2D(), coast: new Path2D(), borders: new Path2D() };
  const WORLD = DATA.world ? build(DATA.world) : empty, DETAIL = DATA.detail ? build(DATA.detail) : null, DETAIL_FROM = o.detailFrom ?? 2.5;
  const sphere = new Path2D(), grid = new Path2D();
  { const edge = []; for (let la = -90; la <= 90; la += 2) edge.push(ee(-180, la)); for (let la = 90; la >= -90; la -= 2) edge.push(ee(180, la));
    edge.forEach((p, i) => (i ? sphere.lineTo(p[0], p[1]) : sphere.moveTo(p[0], p[1]))); sphere.closePath();
    const g = o.graticule ?? 15;
    if (g) { for (let lon = -180; lon < 180; lon += g) { const r = wrap(lon); for (let la = -90; la <= 90; la += 2) { const p = ee(r, la); la === -90 ? grid.moveTo(p[0], p[1]) : grid.lineTo(p[0], p[1]); } }
      for (let la = -90 + g; la < 90; la += g) { const a = ee(-180, la), b = ee(180, la); grid.moveTo(a[0], a[1]); grid.lineTo(b[0], b[1]); } } }

  // ---------- the camera: where on the map, how close, and where that point sits on the frame ----------
  const MAXZ = o.maxZoom ?? 24, MINZ = o.minZoom ?? 1;
  function resolve(v, from) {                                    // a view: { at, zoom, cx, cy } or { fit: [places], pad, area }
    const r = { ...from };
    if (v.fit) { const ar = v.area || { x: 0, y: 0, w: W, h: H }, pad = v.pad ?? 160, P = (v.fit === "world" ? [[LON0 - 179.9, 84], [LON0 + 179.9, -84]] : v.fit).map(q => plane(where(q)));
      const x0 = Math.min(...P.map(p => p[0])), x1 = Math.max(...P.map(p => p[0])), y0 = Math.min(...P.map(p => p[1])), y1 = Math.max(...P.map(p => p[1]));
      const z = Math.min((ar.w - 2 * pad) / Math.max(1e-6, (x1 - x0) * S0), (ar.h - 2 * pad) / Math.max(1e-6, (y1 - y0) * S0));
      r.px = (x0 + x1) / 2; r.py = (y0 + y1) / 2; r.lz = Math.log2(clamp(z, MINZ * 0.5, v.maxZoom ?? MAXZ)); r.cx = ar.x + ar.w / 2; r.cy = ar.y + ar.h / 2; }
    if (v.at) [r.px, r.py] = plane(where(v.at));
    if (v.zoom) r.lz = Math.log2(v.zoom);
    if (v.cx != null) r.cx = v.cx; if (v.cy != null) r.cy = v.cy;
    return r;
  }
  const first = resolve(o.start || { fit: "world", pad: 0 }, { px: 0, py: 0, lz: 0, cx: W / 2, cy: H / 2 });
  const cam = { px: film.value(first.px), py: film.value(first.py), lz: film.value(first.lz), cx: film.value(first.cx), cy: film.value(first.cy), hop: film.value(0) };
  const M = { W, H, places: o.places || {}, plane, where };
  function fly(t, v, co = {}) {                                  // write camera moves in the order they happen: each starts from the one before
    const from = { px: cam.px.at(t), py: cam.py.at(t), lz: cam.lz.at(t), cx: cam.cx.at(t), cy: cam.cy.at(t) }, to = resolve(v, from), dur = co.dur ?? 1.6;
    for (const k of ["px", "py", "lz", "cx", "cy"]) if (to[k] !== from[k]) cam[k].to(t, to[k], { dur, ease: "inOut" });
    // a long flight pulls back so that both ends are in view on the way: the pan is never more than about a frame wide
    let hop = co.hop;
    if (hop == null) { const near = Math.pow(2, Math.min(from.lz, to.lz)), far = Math.hypot(to.px - from.px, to.py - from.py) * S0, mid = Math.max(MINZ, 1.1 * W / Math.max(1e-6, far)); hop = Math.max(0, Math.log2(near / mid)); }
    if (hop > 0.05) { cam.hop.to(t, hop, { dur: dur / 2, ease: "inOut" }); cam.hop.to(t + dur / 2, 0, { dur: dur / 2, ease: "inOut" }); }
    return M;
  }
  M.cam = { to: fly, fit: (t, places, co = {}) => fly(t, { fit: places, pad: co.pad, area: co.area, maxZoom: co.maxZoom }, co),
    zoom: t => Math.pow(2, cam.lz.at(t) - cam.hop.at(t)) };
  function view(t) { const s = S0 * Math.pow(2, cam.lz.at(t) - cam.hop.at(t)), px = cam.px.at(t), py = cam.py.at(t), cx = cam.cx.at(t), cy = cam.cy.at(t);
    return { s, zoom: s / S0, px, py, cx, cy, xy: p => [cx + (p[0] - px) * s, cy - (p[1] - py) * s] }; }
  M.screen = (place, t) => view(t).xy(plane(where(place)));

  // ---------- great circles ----------
  const vec = p => { const lo = p[0] * RAD, la = p[1] * RAD; return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)]; };
  const angle = (a, b) => { const u = vec(a), v = vec(b); return Math.acos(clamp(u[0] * v[0] + u[1] * v[1] + u[2] * v[2], -1, 1)); };
  M.km = (a, b) => angle(where(a), where(b)) * 6371.0088;                     // mean Earth radius (IUGG)
  function arc(a, b, bend, name) {                               // the great circle from a to b as a line in map coordinates
    const u = vec(a), v = vec(b), ang = angle(a, b), n = Math.max(12, Math.ceil(ang / RAD)), sn = Math.sin(ang), pts = [];
    let prev = null, north = -90;
    for (let i = 0; i <= n; i++) { const f = i / n, ka = sn < 1e-9 ? 1 - f : Math.sin((1 - f) * ang) / sn, kb = sn < 1e-9 ? f : Math.sin(f * ang) / sn;
      const x = ka * u[0] + kb * v[0], y = ka * u[1] + kb * v[1], z = ka * u[2] + kb * v[2], lon = Math.atan2(y, x) / RAD, lat = Math.asin(clamp(z, -1, 1)) / RAD, rel = wrap(lon);
      if (prev != null && Math.abs(rel - prev) > 180) film.problem(`map.js: the line ${name} crosses the edge of the map. Move "centre" so the story sits in the middle.`);
      prev = rel; north = Math.max(north, lat); pts.push(ee(rel, lat)); }
    if (bend) { const A = pts[0], B = pts[n], nx = -(B[1] - A[1]) * bend, ny = (B[0] - A[0]) * bend; pts.forEach((p, i) => { const k = Math.sin(Math.PI * i / n); p[0] += nx * k; p[1] += ny * k; }); }
    const len = [0]; for (let i = 1; i <= n; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts, len, ang, km: ang * 6371.0088, north };
  }
  const head = (g, u) => { const L = g.len[g.len.length - 1] * u; let i = 1; while (i < g.len.length - 1 && g.len[i] < L) i++;
    const f = (L - g.len[i - 1]) / Math.max(1e-12, g.len[i] - g.len[i - 1]), a = g.pts[i - 1], b = g.pts[i]; return { i, p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] }; };

  // ---------- routes, pins, names ----------
  const routes = [], pins = [], names = [], ground = film.value(1), marks = film.value(1);
  const DASH = { solid: [], dash: [20, 16], dots: [1, 15] };
  M.route = (start, ro = {}) => {
    const R = { legs: [], km: 0, color: ro.color || "accent", lw: ro.lw ?? 6, alpha: film.value(1) }; let at = start;
    R.to = (place, t, lo = {}) => { const name = `${typeof at === "string" ? at : "[" + at + "]"} to ${typeof place === "string" ? place : "[" + place + "]"}`, g = arc(where(at), where(place), lo.bend || 0, name);
      const style = lo.style || ro.style || "solid"; if (!DASH[style]) film.problem("map.js: a line's style is solid, dash or dots, not " + style);
      R.legs.push({ ...g, name, t0: t, dur: lo.dur ?? clamp(0.8 + g.ang * 1.3, 0.8, 3.2), style, color: lo.color || R.color, head: lo.head ?? ro.head ?? true }); R.km += g.km; at = place; return R; };
    R.fade = (t, a, fo = {}) => { R.alpha.to(t, a, { dur: fo.dur ?? 0.5 }); return R; };
    routes.push(R); return R;
  };
  M.pin = (place, t, po = {}) => {
    const P = { p: plane(where(place)), t0: t, t1: po.until ?? 1e9, label: po.label ?? "", note: po.note || "", side: po.side || "right", color: po.color || "ink", r: po.r ?? 9, px: po.px ?? 34, pulses: [] };
    if (P.px < 24) film.problem(`map.js: the pin ${P.label || place} has type under 24 px`);
    P.pulse = tt => { P.pulses.push(tt); return P; }; P.hide = tt => { P.t1 = tt; return P; };
    pins.push(P); return P;
  };
  M.label = (place, text, lo = {}) => { names.push({ p: plane(where(place)), text, t0: lo.from ?? -1, t1: lo.until ?? 1e9, px: lo.px ?? 26, color: lo.color || "muted", font: lo.font || "display", italic: !!lo.italic,
    spaced: lo.spaced ?? 0.28, minZoom: lo.minZoom ?? 0, maxZoom: lo.maxZoom ?? 1e9, alpha: lo.alpha ?? 0.8 }); return M; };
  M.dim = (t, v, dv = {}) => { if (v.ground != null) ground.to(t, v.ground, { dur: dv.dur ?? 0.8 }); if (v.marks != null) marks.to(t, v.marks, { dur: dv.dur ?? 0.8 }); return M; };

  // ---------- drawing ----------
  const life = (m, t) => (t < m.t0 || t >= m.t1 ? 0 : Math.min(1, (m.t1 - t) / 0.25));
  const glow = (ctx, c, b) => { if (DARK) { ctx.shadowColor = c; ctx.shadowBlur = b; } }, noGlow = ctx => { ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; };
  const SH = {}; for (const k of ["top", "bottom", "left", "right"]) SH[k] = film.value((o.shade || {})[k] || 0);
  M.shade = (t, v, sv = {}) => { for (const k in v) if (SH[k]) SH[k].to(t, v[k], { dur: sv.dur ?? 0.8 }); else film.problem("map.js: shade takes top, bottom, left and right, not " + k); return M; };
  function draw(ctx, t) {
    const V = view(t), s = V.s, set = V.zoom >= DETAIL_FROM && DETAIL ? DETAIL : WORLD;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; noGlow(ctx); ctx.setLineDash([]); ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.fillStyle = C.off; ctx.fillRect(0, 0, W, H);
    // the ground, in map coordinates (y up): sea, graticule, a soft shading along the coasts, land, coastline, borders
    ctx.save();
    ctx.setTransform(s, 0, 0, -s, V.cx - V.px * s, V.cy + V.py * s);
    ctx.fillStyle = C.sea; ctx.fill(sphere); ctx.clip(sphere);
    ctx.strokeStyle = C.grid; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.5 / s; ctx.setLineDash([2 / s, 9 / s]); ctx.stroke(grid); ctx.setLineDash([]);
    ctx.strokeStyle = C.coast; for (const [w, a] of [[34, 0.05], [20, 0.07], [9, 0.1]]) { ctx.globalAlpha = a; ctx.lineWidth = w / s; ctx.stroke(set.coast); }
    ctx.globalAlpha = 1; ctx.fillStyle = C.land; ctx.fill(set.land, "evenodd");
    ctx.strokeStyle = C.coast; ctx.lineWidth = 1.6 / s; ctx.stroke(set.coast);
    if (o.borders) { ctx.strokeStyle = C.border; ctx.globalAlpha = 0.45; ctx.lineWidth = 1.3 / s; ctx.setLineDash([6 / s, 7 / s]); ctx.stroke(set.borders); ctx.setLineDash([]); }
    ctx.globalAlpha = 0.6; ctx.strokeStyle = C.grid; ctx.lineWidth = 2 / s; ctx.stroke(sphere);
    ctx.restore(); ctx.globalAlpha = 1;
    // names engraved on the map: spaced capitals that fade in and out with the zoom
    for (const n of names) { const z = V.zoom, a = life(n, t) * (n.minZoom ? clamp((z - n.minZoom) / (0.15 * n.minZoom), 0, 1) : 1) * clamp((n.maxZoom - z) / (0.15 * n.maxZoom), 0, 1) * (n.t0 < 0 ? 1 : clamp((t - n.t0) / 0.5, 0, 1)); if (a <= 0) continue;
      const p = V.xy(n.p); ctx.globalAlpha = a * n.alpha; ctx.fillStyle = col(n.color); ctx.font = `${n.italic ? "italic " : ""}500 ${n.px}px ${FONT[n.font] || n.font}`; ctx.letterSpacing = (n.spaced * n.px).toFixed(1) + "px";
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; n.text.split("\n").forEach((ln, i, all) => ctx.fillText(ln, p[0] + n.spaced * n.px / 2, p[1] + (i - (all.length - 1) / 2) * n.px * 1.25)); }
    ctx.letterSpacing = "0px"; ctx.globalAlpha = 1;
    // light falls off toward the corners, and the type's sides are shaded
    { const far = Math.hypot(W, H) / 2, gr = ctx.createRadialGradient(W / 2, H / 2, far * 0.45, W / 2, H / 2, far); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, `rgba(0,0,0,${DARK ? 0.5 : 0.14})`); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
      const shade = (x0, y0, x1, y1, x, y, w, h) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, rgba("bg", 0.9)); g.addColorStop(0.35, rgba("bg", 0.66)); g.addColorStop(0.7, rgba("bg", 0.24)); g.addColorStop(1, rgba("bg", 0)); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); };
      const st = SH.top.at(t), sb = SH.bottom.at(t), sl = SH.left.at(t), sr = SH.right.at(t);
      if (st > 1) shade(0, 0, 0, st, 0, 0, W, st); if (sb > 1) shade(0, H, 0, H - sb, 0, H - sb, W, sb);
      if (sl > 1) shade(0, 0, sl, 0, 0, 0, sl, H); if (sr > 1) shade(W, 0, W - sr, 0, W - sr, 0, sr, H); }
    const gd = ground.at(t); if (gd < 1) { ctx.globalAlpha = 1 - gd; ctx.fillStyle = C.off; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    const mk = marks.at(t); if (mk <= 0) return;

    // the lines: constant weight on screen, drawn from the start of each leg to its head
    for (const R of routes) { const ra = R.alpha.at(t) * mk; if (ra <= 0) continue;
      for (const L of R.legs) { const u = ease((t - L.t0) / L.dur); if (u <= 0) continue;
        const h = head(L, u), c = col(L.color);
        const trace = () => { ctx.beginPath(); for (let i = 0; i < h.i; i++) { const q = V.xy(L.pts[i]); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); } const e = V.xy(h.p); ctx.lineTo(e[0], e[1]); return e; };
        ctx.setLineDash(DASH[L.style].map(d => d * R.lw / 6));
        ctx.globalAlpha = ra * 0.55; ctx.strokeStyle = C.off; ctx.lineWidth = R.lw + 5; trace(); ctx.stroke();                    // a dark edge, so the line reads over land and sea alike
        ctx.globalAlpha = ra; ctx.strokeStyle = c; ctx.lineWidth = L.style === "dots" ? R.lw * 1.15 : R.lw; glow(ctx, c, 14); const e = trace(); ctx.stroke(); ctx.setLineDash([]);
        if (L.head && u < 1) { ctx.fillStyle = c; glow(ctx, c, 26); ctx.beginPath(); ctx.arc(e[0], e[1], R.lw * 1.5, 0, 7); ctx.fill(); }
        noGlow(ctx); } }
    ctx.globalAlpha = 1;
    // the pins: a dot that keeps its size, its name beside it with a halo of the ground colour
    for (const P of pins) { const a = life(P, t) * mk; if (a <= 0) continue;
      const k = out((t - P.t0) / 0.45), [x, y] = V.xy(P.p), c = col(P.color);
      for (const tp of [P.t0, ...P.pulses]) { const u = (t - tp) / 0.8; if (u <= 0 || u >= 1) continue; ctx.globalAlpha = a * 0.6 * (1 - u); ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, P.r * (1.6 + 3.4 * out(u)), 0, 7); ctx.stroke(); }
      ctx.globalAlpha = a * k; ctx.fillStyle = C.off; ctx.beginPath(); ctx.arc(x, y, (P.r + 4) * k, 0, 7); ctx.fill();
      ctx.fillStyle = c; glow(ctx, c, 12); ctx.beginPath(); ctx.arc(x, y, P.r * k, 0, 7); ctx.fill(); noGlow(ctx);
      if (!P.label) continue;
      const gap = P.r + 16, lines = [[P.label, `600 ${P.px}px ${FONT.text}`, col("ink"), P.px]]; if (P.note) lines.push([P.note, `500 ${Math.max(24, Math.round(P.px * 0.8))}px ${FONT.mono}`, col("muted"), Math.max(24, Math.round(P.px * 0.8))]);
      const th = lines.reduce((sum, l) => sum + l[3] * 1.22, 0), side = P.side;
      let tx = x, ty = y - th / 2; ctx.textAlign = "center";
      if (side === "right") { tx = x + gap; ctx.textAlign = "left"; } else if (side === "left") { tx = x - gap; ctx.textAlign = "right"; } else if (side === "top") ty = y - gap - th; else if (side === "bottom") ty = y + gap;
      ctx.textBaseline = "top"; ctx.globalAlpha = a * clamp((t - P.t0 - 0.12) / 0.35, 0, 1); ty += (1 - k) * 10;
      for (const [text, font, ink, px] of lines) { ctx.font = font; ctx.lineWidth = clamp(px * 0.22, 6, 10); ctx.strokeStyle = rgba("bg", 0.85); ctx.strokeText(text, tx, ty); ctx.fillStyle = ink; ctx.fillText(text, tx, ty); ty += px * 1.22; } }
    ctx.globalAlpha = 1;
  }
  scene.canvas(draw, { x: o.x || 0, y: o.y || 0, w: W, h: H, id: o.id || "map", overlap: true });
  return M;
};
