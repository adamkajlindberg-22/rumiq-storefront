/* Mitt rum: the customer's own room photo becomes the place where the whole shop is shown.
   - The photo is resized and kept in this browser only (localStorage), never uploaded.
   - Its colours and light are read once (k-means palette, brightness, warmth).
   - "The scene" is the set of products the customer has stood in the room, with position and size.
   - Every product card, product page and the room editor read from here.
   Sizes are approximate: verified product measurements do not exist yet, and the page says so. */
(function () {
  const RQ = window.RQ, S = RQ.shop, $ = RQ.$, $$ = RQ.$$, esc = RQ.esc, kr = S.kr;
  const KEY = "rumiq-myroom", SCENE = "rumiq-scene", MODE = "rumiq-roommode"; // MODE: the shop's old room mode, only cleared now
  const ls = S.store;
  // the size slider is read relative to the size the thing was put in at ("Storlek 100 %" at first, "Storlek 150 %" when made
  // half again as big), never as a bare number like 7.6, and in English when the site is
  const sizeWord = (pct) => { const t = `Storlek ${pct} %`; return (window.RQ_t && window.RQ_t(t)) || t; };
  const sizeText = (sz) => sz.setAttribute("aria-valuetext", sizeWord(Math.round(+sz.value / (+sz.dataset.base || +sz.value || 1) * 100)));
  let room = ls.get(KEY, null), blobUrl = null, hist = [], lastTag = "", lastAt = 0;
  const emit = (what) => document.dispatchEvent(new CustomEvent("rq-room", { detail: what }));
  // only a picture kept in this browser counts as a room; anything else in the storage is ignored
  if (!room || typeof room !== "object" || typeof room.img !== "string" || !(/^data:image\//.test(room.img) || (room.sample && /^assets\/img\/rum\/[a-z-]+-\d+\.webp$/.test(room.img))) || !(+room.w > 0) || !(+room.h > 0)) room = null;
  if (room) { room.w = +room.w; room.h = +room.h; if (!Array.isArray(room.pal)) room.pal = []; room.pal = room.pal.filter((x) => x && /^#[0-9a-f]{6}$/i.test(x.hex)); }

  /* Where things belong. A lamp stands on a table, a throw lies on the sofa, a print hangs on the wall and a
     rug lies on the floor. kind = where it goes, cm = the real width of what the cut-out shows, r = the
     cut-out's height / width. Widths are approximate until the suppliers' measurements are confirmed. A fourth value names a
     picture made for the room (the duvet set lies folded on the bed, not as the shop's stacked pile). */
  const KIND = {
    "glob-bordslampa-opalglas": ["surface", 20, 1.62], "lysa-keramiklampa": ["surface", 30.5, 1.11], "svamp-uppladdningsbar-lampa": ["surface", 17, 1.77],
    "skarbrada-ek-med-handtag": ["surface", 22, 1.84], "forradsburkar-glas-ek-3-pack": ["surface", 36, 0.743], "sand-keramikvas": ["surface", 17, 1.12],
    "tvalpump-stengods": ["surface", 9, 2.43], "glod-doftljus-keramik": ["surface", 9, 1.25], "stilla-ljusstake-massing-2-pack": ["surface", 12, 2.93],
    "skrivbordsorganisator-ek": ["surface", 30, 0.86], "vaffelhandduk-bomull": ["surface", 39, 0.64],
    "plad-ullblandning-havre": ["throw", 50, 1.086], "lin-kuddfodral": ["cushion", 50, 0.752, "rum"], /* one cushion in Havre in the room (Salvia is tinted), not the shop's two (review P4) */ "vila-paslakanset-linne": ["bedding", 48, 0.833],
    "affisch-linje-ekram": ["wall", 53, 1.3], "affisch-horisont-ekram": ["wall", 53, 1.3],
    "forvaringslada-filt": ["floor", 42, 0.81], "flatad-forvaringskorg": ["floor", 40, 1.19], "terrakottakruka-rafflad": ["floor", 36, 1.92],
    "sten-mattallrik": ["surface", 27, 0.543], "sten-assiett": ["surface", 21, 0.584], "sten-djup-tallrik": ["surface", 22, 0.578], "sten-skal": ["surface", 15, 0.796], "sten-serveringsfat": ["surface", 36, 0.525], "sten-serveringsskal": ["surface", 26, 0.753],
    "linje-bestick": ["surface", 16, 1.355], "salladsbestick-ek": ["surface", 13, 1.756], "lin-servett": ["surface", 24, 0.839], "lin-bordslopare": ["surface", 45, 0.825], "lin-duk": ["surface", 40, 0.763], "jute-tablett": ["surface", 38, 0.75],
    "strand-jutematta": ["rug", 230, 0.37], "dagsljus-linnegardin-2-pack": ["window", 34, 7.03],
  };
  /* In the sample bedroom two things have pictures of their own, taken in that very room: the bed made with the linen, and
     the throw over the bed. Everywhere else the set lies folded and the throw hangs over an edge. */
  const INROOM = { sovrum: { "plad-ullblandning-havre": ["throw", 100, 0.873, "sang"], "vila-paslakanset-linne": ["bedding", 215, 0.352, "sang"] } };
  /* Seen from standing height a table top is almost a line: what lies on it is drawn lower than in its own photo, taken from above. */
  const LAY = { "sten-mattallrik": 0.5, "sten-assiett": 0.5, "sten-djup-tallrik": 0.55, "sten-serveringsfat": 0.55, "linje-bestick": 0.24, "salladsbestick-ek": 0.24, "jute-tablett": 0.3, "lin-servett": 0.42, "lin-bordslopare": 0.42, "lin-duk": 0.62 };
  /* The real range (29 dec): the place comes from the product (`place`, the tag plats: in Shopify) or from what sort of thing it is, the
     size from its measurements, and `ratio` is the cut-out's own height / width, measured when the picture was made */
  const PLACES = { bord: "surface", golv: "floor", vagg: "wall", tak: "wall", matta: "rug", fonster: "window", soffa: "throw", kudde: "cushion", sang: "bedding" };
  const USUAL = { lampa: ["surface", 24, 1.6], doftljus: ["surface", 9, 1.25], ljusstake: ["surface", 10, 2.4], kudde: ["cushion", 50, 0.9], plad: ["throw", 50, 1.086], sang: ["bedding", 48, 0.833], bild: ["wall", 50, 1.4], spegel: ["wall", 60, 1.2], hylla: ["wall", 60, 0.4], forvaring: ["floor", 40, 0.9],
    kruka: ["floor", 30, 1.2], matta: ["rug", 200, 0.4], gardin: ["window", 34, 7.03], handduk: ["surface", 39, 0.64], burk: ["surface", 14, 1.2], vas: ["surface", 17, 1.3], ordning: ["surface", 28, 0.8], tval: ["surface", 9, 2.2], bricka: ["surface", 30, 0.8], tallrik: ["surface", 26, 0.55], skal: ["surface", 22, 0.7], bestick: ["surface", 16, 1.35], duk: ["surface", 40, 0.8], glas: ["surface", 9, 1.3] };
  const guessed = new Map();
  const guess = (p) => { const key = p.vkey || p.handle, was = guessed.get(key); if (was) return was; const z = p.size || {}, tall = z.h > 80, u = USUAL[p.sort || RQ.sortOf(p.handle, true)] || [p.wall ? "wall" : tall ? "floor" : "surface", p.wall ? 50 : 20, 1.2];
    const kind = PLACES[p.place] || (tall && u[0] === "surface" ? "floor" : u[0]), flat = kind === "rug" || kind === "throw" || kind === "bedding" || kind === "window"; /* these are drawn folded or in perspective: the cloth's own width says nothing about the picture */
    const g = [kind, kind === "rug" ? z.w && z.d ? Math.max(z.w, z.d) : u[1] : !flat && z.w > 0 ? z.w : u[1], p.ratio > 0 ? p.ratio : !flat && z.w > 0 && z.h > 0 ? z.h / z.w : u[2], ...(p.room ? [p.room] : [])]; guessed.set(key, g); return g; };
  /* The thing as it was chosen (30 dec): a rug in 200 × 300 is bigger in the room than the same rug in 160 × 230, costs what that size costs, and a
     colour with a picture of its own is drawn from it. Everything else comes from the product itself. v left out: the product as it is */
  const chosenAs = new WeakMap();
  const asV = (p, v) => { const x = p && v != null && S.several(p) ? (p.vinfo || [])[+v] : null; if (!x) return p; let m = chosenAs.get(p); if (!m) chosenAs.set(p, (m = new Map())); if (m.has(+v)) return m.get(+v);
    const o = Object.create(p); o.vkey = p.handle + "::" + +v; if (x.size && x.size.w > 0) o.size = x.size; if (x.cut) o.cutKey = x.cut; if (x.ratio > 0) o.ratio = x.ratio;
    Object.defineProperty(o, "price", { get: () => S.variantsOf(p)[+v].price }); m.set(+v, o); return o; };
  const itemOf = (it) => asV(RQ.byHandle(it.h), it.v || 0);
  /* the variant a thing gets when nobody has chosen: the first one that can be bought */
  const firstV = (h) => +S.vid(h).split("::")[1] || 0;
  let drawIn = null; // the sample room being drawn when it is not the one that is open (the look pictures, a proposal's picture)
  const inMap = (M, fn) => { const was = drawIn; drawIn = typeof M === "string" ? M : Object.keys(MAPS).find((k) => MAPS[k] === M) || was; try { return fn(); } finally { drawIn = was; } };
  const meta = (p) => (INROOM[drawIn || (room && (room.map || (room.sample ? room.type : ""))) || ""] || {})[p.handle] || KIND[p.handle] || guess(p);
  /* a lamp's narrow foot: [how much of its height from the bottom, its width there as a share of the whole] (read off the cut-outs) */
  const BASE = { "glob-bordslampa-opalglas": [0.4, 0.45], "lysa-keramiklampa": [0.5, 0.55], "svamp-uppladdningsbar-lampa": [0.6, 0.63] };
  const kindOf = (p) => meta(p)[0];
  // the sort of a thing (Byt, the partner page, Prova i Mitt rum): only the same sort stands in for it
  const sortOf = (hh) => RQ.sortOf(hh);
  const cutIn = (p) => (meta(p)[3] ? RQ.cut(p).replace(/\.webp$/, `-${meta(p)[3]}.webp`) : RQ.cut(p)); // the picture that stands in the room
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /* The sample rooms are mapped by hand. A spot is [x, y, s]: x/y in % of the photo (y is where the thing
     stands) and s = how many % of the photo's width one metre is at that depth. Floor spots get s from the
     horizon h and the slope k. Rugs and curtains are [x, y, width, squash]. sun = the side the light comes from. */
  const MAPS = {
    /* the room in the film on the first page, before anything has come in: an empty sofa, a bare round table, a window to the right */
    vardagsrum: { h: 42, k: 0.524, sun: 1,
      surface: [[82.4, 61.9, 22], [79.6, 62.1, 22], [85, 62.1, 22]], busy: [], edge: [[77.2, 87.4, 62]], // the round table's top
      cushion: [[64.1, 64.2, 18.2], [48.6, 64, 18.2]], throw: [[45.6, 80.8, 20], [69, 80.8, 20]], bedding: [[52, 67, 22]], // a cushion against each back; the throw over the seat's edge
      wall: [[55.9, 42, 19], [47, 42, 19], [65, 42, 19], [20, 50, 19]],
      floor: [[30.5, 84], [92, 89], [20, 87], [10, 92]],
      rug: [[56.6, 97.7, 67, 0.359]], window: [[90.5, 80.2, 6.4, 1]] }, // the curtain hangs from the rod's end, down the window wall
    sovrum: { h: 55, k: 0.95, sun: 1,
      surface: [[14.2, 70.7, 27], [19.8, 70.2, 27], [10.4, 71, 27]], busy: [], edge: [[7.8, 23.5, 70.6]], /* the bare nightstand */
      cushion: [[36.8, 65.2, 20], [30, 65.6, 20]], throw: [[61.9, 86, 19.35], [53, 85, 19.35]], bedding: [[46.15, 84.8, 27.46]], /* the linen lies exactly on the room's own bed */
      wall: [[50, 43, 15], [62, 43, 15], [40, 43, 15]],
      floor: [[87, 89], [77, 96], [45, 98], [60, 96]],
      rug: [[63, 99, 52, 0.4]], window: [[79.7, 75, 6.2, 0.98]] },
    kok: { h: 52, k: 0.58, sun: 1, front: 1.7, // the only free floor is the passage to the right; the hob and the sink are not places to put things
      surface: [[70.6, 62.4, 26], [59.6, 62.2, 26], [23, 62.4, 26]], busy: [[25.8, 34.8, 62, 37], [39.3, 57, 62.5, 46], [62.8, 66, 62, 55]], edge: [[9, 75, 62.4]], /* the counter: the board, the bowl and the pump, the sink and its tap, the vase */
      cushion: [], throw: [], bedding: [],
      wall: [[62, 38, 15], [49, 38, 15]],
      floor: [[81.5, 93], [88, 98]],
      rug: [[88, 99, 26, 0.5]], window: [[89.4, 97.5, 8.2, 0.95]] },
    hall: { h: 56, k: 0.9, sun: 1,
      surface: [[49, 67.6, 18.5], [59, 67.6, 18.5], [39, 67.6, 18.5], [4.8, 60.4, 30], [17.3, 58.9, 30]], busy: [[9, 14, 59.5, 47.5]], edge: [[30.5, 67, 67.6], [0, 18.8, 59.6]], /* the bench; the shelf with its own lamp */
      cushion: [[42, 67.6, 18.5]], throw: [[59, 88, 18.5]], bedding: [[49, 67.6, 18.5]], /* the throw hangs over the bench's front edge, not above it */
      wall: [[41, 47, 15.5], [27, 30, 15.5]],
      floor: [[24.5, 87], [47, 94], [66, 93], [33, 96]], // beside and in front of the bench, never through it
      rug: [[46, 98, 52, 0.4]], window: [[74.6, 83.5, 6.6, 1]] },
    badrum: { h: 45, k: 0.69, sun: 1, // the vanity beside the basin, the shelf and the window sill; the floor between the stool and the basket
      surface: [[37.6, 58.8, 34], [48.5, 33, 30], [79.5, 54, 28]], busy: [[19.8, 37.2, 58.5, 41], [38.2, 41.4, 33, 28], [73.3, 77.7, 54.5, 34]], edge: [[16.6, 39.6, 58.8], [34.4, 53.6, 33], [72, 82.2, 54]], /* the pump and the basin, the jars on the shelf, the plant on the sill */
      cushion: [], throw: [], bedding: [],
      wall: [[56, 64, 24]],
      floor: [[50, 97], [41, 98.5], [57, 99.5]],
      rug: [[50, 100, 40, 0.35]], window: [[77.5, 55, 4.4, 1]] },
    hemmakontor: { h: 45, k: 0.55, sun: 1, // the desk around what already stands there, the empty wall, the strip of floor
      surface: [[60.5, 62.5, 27], [77.5, 62.5, 27], [64, 67, 28]], busy: [[65.3, 72.7, 64.5, 63.5], [82, 89, 66, 44]], edge: [[57.5, 86, 62.5], [59, 91, 67]], /* the desk: the phone lying on it, the plant; its own lamp and box stand behind */
      cushion: [], throw: [], bedding: [],
      wall: [[28, 50, 25], [40, 50, 25], [16, 50, 25]],
      floor: [[22, 97], [36, 97], [10, 98], [47, 97.5]],
      rug: [[28, 100, 50, 0.3]], window: [[91, 100, 7.4, 1.05]] },
    uteliv: { h: 40, k: 0.64, sun: 1, // the bench's bare end, the side table, the seat; the deck in front of the bench
      surface: [[38, 62, 27], [65.5, 61, 27], [42.5, 62, 27]], busy: [[64, 76, 60.5, 43]], edge: [[33, 44.5, 62], [63, 77, 60.5]], /* the bench's bare end; the round table holds the room's own lamp */
      cushion: [[55, 59.5, 27]], throw: [[84, 64, 26]], bedding: [],
      wall: [[39, 56, 25]],
      floor: [[38, 92], [52, 94], [24, 97]],
      rug: [[50, 100, 60, 0.35]], window: [[96.5, 100, 7, 1.12]] },
  };
  /* A room we have not seen before: sensible spots for each kind, until the customer shows where things stand. */
  // a photo from the doorway: tables and sofa seats are about mid-height, the wall above them; the first things land there, large enough to grab
  // nothing says where the tables are: things that stand on one go to the sides, where a side table stands by a sofa, never on the seat in the middle
  const GENERIC = { h: 48, k: 0.9, sun: 1,
    surface: [[86, 63, 38], [14, 63, 38]], cushion: [[50, 68, 24], [36, 68, 24]], throw: [[50, 76, 24], [40, 76, 24]], bedding: [[50, 70, 24]],
    wall: [[50, 40, 22], [30, 40, 22], [70, 40, 22]], floor: [[22, 92], [78, 92], [50, 94], [36, 90], [64, 90]],
    rug: [[50, 98, 56, 0.45]], window: [[92, 92, 8, 1]] };
  const FALLBACK = { cushion: ["throw", "floor"], throw: ["cushion", "floor"], bedding: ["throw", "cushion", "floor"], surface: ["floor"], wall: [], floor: [] };
  const NEWPIC = ["vardagsrum", "sovrum"]; // these two sample rooms got new pictures on 25 December 2026: places kept from before are found again
  const LEARN = "rumiq-roomlearn", FORE = "rumiq-room-fore", GOLV = "rumiq-room-golv"; /* FORE: the photo as it was before Måla väggen. GOLV: where the floor is in the customer's own photo */
  const sampleMap = () => (room && MAPS[room.map || (room.sample ? room.type : "")]) || null;
  /* 27 dec: the customer's own photo has a map too, read from the picture on the device itself (syn.js): floor, wall, tables, sofa, bed, window */
  const mapOf = () => sampleMap() || (room && room.karta) || null;
  const noTable = () => { const M = mapOf(); return !M || !!(M.foto && !M.surface.length); };
  const okKarta = (k) => { const pts = (l, n) => Array.isArray(l) && l.every((q) => Array.isArray(q) && q.length >= n && q.every((v) => v == null || isFinite(v)));
    return !!(k && k.foto === 1 && isFinite(k.h) && k.k > 0 && ["surface", "cushion", "throw", "bedding", "wall"].every((x) => pts(k[x], 3)) && pts(k.floor, 2) && pts(k.rug, 3) && pts(k.window, 3) && pts(k.busy, 3) && pts(k.edge, 3)); };
  if (room && room.karta !== undefined && !okKarta(room.karta)) room.karta = null;
  const floorScale = (y, M) => Math.max(6, (M || GENERIC).k * (y - (M || GENERIC).h));
  /* the spot a product gets when it is put in the room: by kind, and beside what already stands there.
     Only things of the same sort are in each other's way (a candle does not push a throw off the sofa), and a
     mapped surface has an end: when the table is full the next thing is put on the floor, never in the air. */
  const SORT = { surface: "s", cushion: "t", throw: "t", bedding: "t", floor: "f", rug: "r", window: "w", wall: "a", golv: "f", bord: "s", vagg: "a", sang: "t", soffa: "t" };
  /* What a thing stands on, in the customer's words (the selected-item panel: "Står på: bord"). it.on holds a choice made
     there, or the kind of spot a full table sent it to; without it, the thing's own kind decides. */
  const SURF = { golv: "golv", vagg: "vägg", bord: "bord", sang: "säng", soffa: "soffa" };
  const CAN = { surface: ["bord", "golv"], floor: ["golv", "bord"], cushion: ["soffa", "sang", "golv"], throw: ["soffa", "sang"], bedding: ["sang"], wall: ["vagg", "bord", "golv"], rug: ["golv"], window: ["vagg"] };
  const soft = () => (room && room.type === "sovrum" ? "sang" : "soffa");
  const surfOf = (it) => { const k = kindOf(itemOf(it)); if (SURF[it.on]) return it.on; const sf = { surface: "bord", floor: "golv", rug: "golv", wall: "vagg", window: "vagg", bedding: "sang", cushion: soft(), throw: soft() }[it.on || k] || "bord"; const can = CAN[k]; return can && !can.includes(sf) ? (can.includes(soft()) ? soft() : can[0]) : sf; }; /* never a surface it cannot have: a duvet cover is on the bed, not "on the floor" (review M4) */
  /* the kind of spot that surface means for this thing (where it is put, what it stands in front of) */
  const kindAt = (s, k) => ({ golv: k === "rug" ? "rug" : "floor", bord: "surface", vagg: k === "window" ? "window" : "wall", soffa: k === "cushion" || k === "throw" ? k : "throw", sang: k === "cushion" || k === "throw" || k === "bedding" ? k : "throw" })[s] || k;
  const effKind = (it) => { const k = kindOf(itemOf(it)); return SURF[it.on] ? kindAt(it.on, k) : it.on || k; };
  /* Your own photo, before you have shown where anything stands: the site does not know where the tables are, so nothing is
     put in mid-air. Things go in a tidy row on the floor near the front (a second row a little further back when it is
     full), "Står på: golv", and the room says "Dra sakerna dit du vill ha dem". A curtain hangs at the side, a rug lies at
     the front, as before. Once you have moved one thing of a kind, the next follows it (LEARN). */
  const ROWK = { surface: 1, floor: 1, cushion: 1, throw: 1, bedding: 1 }, ROWS = [82, 73]; /* a print hangs on the wall from the start, it never stands on the floor (review 3 dec) */
  /* the room type is known: things for a table go on a likely table or counter at mid-height ("Står på: bord", one tap to
     change); a kitchen's jars, candlesticks and towel are never put on the floor */
  // studio3 review N1: nothing may float. Your own photo has no table the site knows of until you have put a thing on one
  // (LEARN.surface); before that a thing for a table stands in the floor row (Står på: golv), never at a guessed height
  const TABLE_Y = 62, onTable = () => false;
  /* the customer's photo has been read, and shows nothing this kind of thing belongs on (a cushion without a sofa or bed): never suggested,
     and in a set it waits beside the room instead of lying on the edge of a desk (28 dec) */
  const lacks = (p) => { const M = mapOf(), k = kindOf(p); if (!M || !M.foto || k === "surface") return false; const l = M[k] || []; if (!l.length) return ["cushion", "throw", "bedding", "window", "rug", "wall", "floor"].includes(k);
    return k === "window" && (!(M.ser || []).includes("golv") || (M.edge || []).some(([a, b, y]) => y > 35 && l[0][0] + l[0][2] / 2 > a && l[0][0] - l[0][2] / 2 < b)); }; /* a curtain needs the floor under it, not a desk in front */
  const tableKnown = () => !noTable() || !!(!mapOf() && (ls.get(LEARN, {}) || {}).surface);
  /* a row is laid out again whenever something joins it: centred, evenly spread over a band a phone can show at once, the
     things made a little smaller if they would not fit (a second row behind when it is full) */
  const spreadRows = (list) => { if (!room || mapOf()) return list; const B = clamp(110 * room.h / room.w, 56, 92); let lo = 50 - B / 2, hi = 50 + B / 2;
    // a curtain hangs to the floor by the side: the row keeps clear of it
    const hung = new Map([...R.scene(), ...list].filter((it) => { const q = itemOf(it); return q && kindOf(q) === "window"; }).map((it) => [it.h, it]));
    hung.forEach((c) => { if (c.x < 50) lo = Math.max(lo, c.x + c.w / 2 + 1); else hi = Math.min(hi, c.x - c.w / 2 - 1); });
    if (hi - lo < 40) { lo = 50 - B / 2; hi = 50 + B / 2; } const band = hi - lo;
    [...new Set(list.filter((it) => it.row).map((it) => it.y))].forEach((y) => { const row = list.filter((it) => it.row && it.y === y).sort((a, b) => a.x - b.x), sum = row.reduce((t, it) => t + it.w, 0), k = Math.min(1, (band - 2 * (row.length + 1)) / Math.max(1, sum));
      row.forEach((it) => { it.w = +(it.w * k).toFixed(1); }); const used = row.reduce((t, it) => t + it.w, 0), gap = (band - used) / (row.length + 1); let x = lo + gap;
      row.forEach((it) => { it.x = +(x + it.w / 2).toFixed(1); x += it.w + gap; }); }); return list; };
  const lampFirst = (its) => its.filter((it) => /lampa/.test(it.h)).concat(its.filter((it) => !/lampa/.test(it.h)));
  const spotFor = (p, list, raw, MX, over, row, near) => { const sp = MX ? inMap(MX, () => spotIn(p, list, raw, MX, over, row, near)) : spotIn(p, list, raw, MX, over, row, near), lay = LAY[p.handle]; if (!lay || !sp || sp.sy) return sp; const M = MX || mapOf(), top = M && !sp.moved && !sp.row && (M.front || 0); return { ...sp, sy: lay, ...(top ? { y: +(sp.y + top).toFixed(1) } : {}) }; }; /* what lies flat lies a little in front of what stands against the wall */
  const spotIn = (p, list, raw, MX, over, row, near) => { /* MX: a sample room's map instead of the customer's room (the look pictures); over: put it on another kind of spot; row: may start a row on the floor; near: [x, y] the free place nearest to it (a pin put down by hand) */
    const [kind0, cm] = meta(p), kind = over || kind0, M = MX || mapOf(), G = M || GENERIC;
    // in your own photo a curtain hangs down to the floor, so nothing is put on the floor in front of it
    /* something in the photo stands there (a mug on the side table, the basin on the vanity): [left, right, y, top]. The
       whole width of the thing keeps clear of it (its dashed footprint and the picture alike, review D7); a thing standing
       behind it and higher than its top (y < top) does not touch it */
    const tallP = (w) => w * meta(p)[2] * (MX || !room ? 1600 / 893 : room.w / room.h); /* its height in % of the photo's height */
    const busy = (x, y, w, k) => SORT[k || kind] === "s" && ((M && M.busy) || []).some(([a, b, yy, top]) => { if (Math.abs(yy - y) >= 4 || (top != null && y < top)) return false;
      const bs = BASE[p.handle], up = top != null ? (y - top + 1.5) / tallP(w) : 1, half = w * 0.5 * (bs && up <= bs[0] ? bs[1] : 1); /* a lamp's narrow foot may stand beside a mug that is lower than its shade */
      return x + half > a - 0.3 && x - half < b + 0.3; });
    const foot = /lampa|vas|ljus|kruka/.test(p.handle) ? 0.25 : /burkar/.test(p.handle) ? 0.48 : 0.4; /* a lamp's shade may reach past the edge, its foot may not; a tray or a box stands on all of its width */
    /* the tops of the tables at that height ([left, right, y]): the foot stands on one of them, never over its edge or in the air between two */
    const edgesAt = (y) => ((M && M.edge) || []).filter(([, , yy]) => Math.abs(yy - y) < 4);
    const overEdge = (x, y, w, k) => { if ((k || kind) !== "surface") return false; const es = edgesAt(y); return es.length > 0 && !es.some(([a, b]) => x - w * foot >= a && x + w * foot <= b); };
    const taken = (x, y, w, k) => busy(x, y, w, k) || overEdge(x, y, w, k) || list.some((it) => { const q = itemOf(it); return q && (SORT[it.on || kindOf(q)] === SORT[k || kind] || ((!M || M.foto) && SORT[k || kind] === "f" && kindOf(q) === "window")) && Math.abs(it.y - y) < 7 && Math.abs(it.x - x) < Math.max(3, (it.w + w) * 0.42); });
    const L = (!M && !raw && ls.get(LEARN, {})) || {}, learned = L[kind];
    if (learned && isFinite(learned.x) && isFinite(learned.y)) {
      const w = clamp(kind === "rug" || kind === "window" ? learned.w : cm * learned.s / 100, 2.5, 96); let x = learned.x, n = 0;
      while ((taken(x, learned.y, w) || (n > 0 && (x < 3 || x > 97))) && n < 8) { n++; x = learned.x + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * (w + 2.5); } // beside it, on the side where the picture goes on
      return { x: +clamp(x, 3, 97).toFixed(1), y: learned.y, w: +w.toFixed(1), sy: learned.sy };
    }
    // your own photo: the size you gave the first thing sets the scale for the rest. Before that, a photo taken on its
    // side shows less of the room across, so the same lamp is a larger share of its width
    const k = M ? (M.foto && !raw && +(ls.get(LEARN, {}) || {}).k) || 1 : L.k > 0 ? L.k : room ? clamp((1.5 * room.h / room.w) ** 0.7, 1, 1.8) : 1;
    if (row && !M && room && ROWK[kind]) { const band = clamp(110 * room.h / room.w, 56, 92), tbl = onTable(kind);
      for (const y of tbl ? [TABLE_Y] : ROWS) {
        const w = clamp(cm * (tbl ? 30 : floorScale(y)) / 100 * k, 4, 36), inRow = list.filter((it) => it.row && Math.abs(it.y - y) < 1), used = inRow.reduce((t, it) => t + it.w, 0);
        if (!inRow.length || used + w <= band * 0.92 || (w <= 12 && used + w <= band * 1.06) || y === (tbl ? TABLE_Y : ROWS[ROWS.length - 1])) /* a small thing (a vase, a candle) still joins the front row, which shrinks a little, rather than standing alone further back */ return { x: 50, y, w: +w.toFixed(1), row: true, table: tbl };
      } }
    const place = (kd) => {
      const spots = G[kd] && G[kd].length ? G[kd] : M && M.foto && kd === "window" ? GENERIC.window : null; if (!spots) return null;
      if (kd === "rug" || kd === "window") { const sp = spots[0];
        // a curtain in your own photo is a tall panel by the side, from near the ceiling to the floor (80 % of the picture), whatever its shape
        if (kd === "window" && (!M || (M.foto && !M.window.length)) && room) { const w = clamp(80 / (meta(p)[2] * room.w / room.h), 4, 40); return { x: +Math.min(sp[0], 99 - w / 2).toFixed(1), y: sp[1], w: +w.toFixed(1), sy: sp[3] }; }
        if (kd === "rug" && M && sizeOf(p)) { const ar = MX || !room ? 1600 / 893 : room.w / room.h, [w, h] = rugGeo(sizeOf(p), sp[1], M, Math.max(6, floorScale(sp[1], M)) / 100, ar), far = w > 70 && w > sp[2] ? clamp((104 - w) / (104 - sp[2]), 0, 1) : 1; /* a big one lies nearer the middle */
          return { x: +(50 + (sp[0] - 50) * far).toFixed(1), y: sp[1], w: +w.toFixed(1), sy: +(h / (w * meta(p)[2] * ar)).toFixed(3) }; }
        return { x: sp[0], y: sp[1], w: sp[2], sy: sp[3] }; }
      const width = (sp) => clamp(cm * (sp[2] || floorScale(sp[1], M)) / 100 * k, 2.5, 70); /* the third number of a spot: how much of the picture's width a metre is there */
      /* where on the surface a thing may stand: the table's top when the map knows it, else a little either side of its spots */
      const span = (sp, w) => { const e = edgesAt(sp[1]).find(([a, b]) => sp[0] >= a && sp[0] <= b); if (e && SORT[kd] === "s") return [e[0], e[1]];
        const row = spots.filter((o) => Math.abs(o[1] - sp[1]) < 4).map((o) => o[0]); return [Math.max(M ? 3 : 2 + w / 2, Math.min(...row) - (M ? 1.5 - w * 0.22 : 30)), Math.min(M ? 97 : 98 - w / 2, Math.max(...row) + (M ? 1.5 - w * 0.22 : 30))]; };
      /* a pin put down by hand: the free place on this kind of surface nearest to where it was put (never on top of another
         thing or of what stands in the photo); null when that surface is full */
      if (near && M && kd !== "floor" && kd !== "rug" && kd !== "window" && kd !== "wall") { let best = null, bd = 1e9;
        spots.forEach((sp) => { const w = width(sp), [lo, hi] = span(sp, w), x0 = clamp(near[0], lo, hi);
          for (let d = 0; d <= hi - lo; d += 0.5) { let hit = null; for (const x of d ? [x0 + d, x0 - d] : [x0]) if (x >= lo && x <= hi && !taken(x, sp[1], w, kd)) { hit = x; break; }
            if (hit != null) { const dd = Math.hypot(hit - near[0], (sp[1] - near[1]) * 1.6); if (dd < bd) { bd = dd; best = { x: +hit.toFixed(1), y: sp[1], w: +w.toFixed(1) }; } break; } } });
        return best; }
      // a small thing for a table (a candle, a vase) takes a side spot first, so a lamp keeps the table's main spot and does not end
      // up at its far end against the sofa (device review X6)
      const order = M && SORT[kd] === "s" && cm < 15 && spots.length > 1 ? [...spots.slice(1), spots[0]] : spots;
      const free = order.find((sp) => !taken(sp[0], sp[1], width(sp), kd)); if (free) return { x: free[0], y: free[1], w: +width(free).toFixed(1) };
      // every mapped spot is taken: the free place on the same surface nearest to one of them (a second lamp goes to the
      // other end of the side table, not to the floor), as long as that is still on the surface
      for (const sp of spots) { const w = width(sp), [lo, hi] = span(sp, w); /* its foot stays on the surface (and in your own photo, all of it inside the picture) */
        for (let d = 0.5; d <= hi - lo; d += 0.5) for (const x of [sp[0] + d, sp[0] - d]) if (x >= lo && x <= hi && !taken(x, sp[1], w, kd)) return { x: +x.toFixed(1), y: sp[1], w: +w.toFixed(1) }; }
      return null;
    };
    let sp = place(kind), moved = false;
    /* the customer's photo: a table the reading missed, but where the customer has put a thing by hand; the next one stands beside it (28 dec) */
    if (!sp && M && M.foto && kind === "surface") for (const it of list) { const q = itemOf(it); if (!q || kindOf(q) !== "surface" || (it.on && it.on !== "bord") || (it.at && it.at !== "bord") || (G.surface || []).some((o) => Math.abs(o[1] - it.y) < 4)) continue;
      const w = clamp(cm * it.w / meta(q)[1], 2.5, 70), step = (it.w + w) * 0.5 + 1.5; for (let n = 1; n < 7 && !sp; n++) { const x = it.x + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * step; if (x > 3 + w / 2 && x < 97 - w / 2 && !taken(x, it.y, w)) sp = { x: +x.toFixed(1), y: it.y, w: +w.toFixed(1) }; } if (sp) break; }
    if (!sp) for (const fk of FALLBACK[kind] || []) { if ((sp = place(fk))) { moved = fk; break; } }
    /* the customer's photo has no free place for it: a tidy row along the bottom of the picture, never several things in one spot (28 dec) */
    if (!sp && M && M.foto && ROWK[kind]) for (const y of [93, 83]) { const w = clamp(cm * floorScale(y, M) / 100, 4, 24), x = (y > 90 ? [50, 28, 72, 39, 61, 14, 86] : [61, 39, 83, 17, 50]).find((q) => q > w / 2 + 2 && q < 98 - w / 2 && !taken(q, y, w, "floor")); if (x) { sp = { x, y, w: +w.toFixed(1) }; moved = "floor"; break; } }
    if (!sp && M && kind !== "rug" && kind !== "window" && kind !== "wall" && G.floor && G.floor.length) { const f = G.floor[G.floor.length - 1]; sp = { x: f[0], y: f[1], w: +clamp(cm * floorScale(f[1], M) / 100, 2.5, 70).toFixed(1) }; moved = "floor"; } // nowhere left: on the floor, to be moved by hand
    if (!sp) { const roomy = (o) => Math.min(99, ...list.filter((it) => SORT[it.on || kindOf(itemOf(it))] === SORT[kind] || kindOf(itemOf(it)) === "window").map((it) => Math.abs(it.x - o[0])));
      const s0 = (G[kind] && G[kind].length && kind !== "rug" && kind !== "window" ? G[kind].slice().sort((a, b) => roomy(b) - roomy(a))[0] : G[kind] && G[kind][0]) || GENERIC[kind][0] || GENERIC.surface[0]; // full everywhere: where there is most room
      sp = kind === "rug" || kind === "window" ? { x: s0[0], y: s0[1], w: s0[2], sy: s0[3] } : { x: s0[0], y: s0[1], w: +clamp(cm * (s0[2] || floorScale(s0[1], M)) / 100 * k, 2.5, 70).toFixed(1), full: true };
      /* the customer's photo: a second print beside the first one, never exactly on top of it (28 dec) */
      if (M && M.foto && kind === "wall") { const n = list.filter((it) => Math.abs(it.x - sp.x) < 3 && Math.abs(it.y - sp.y) < 4).length; if (n) { const step = (sp.w + 1.5) * Math.ceil(n / 2), x = sp.x + (n % 2 ? step : -step); sp.x = +clamp(x > 97 - sp.w / 2 ? sp.x - step : x, 3 + sp.w / 2, 97 - sp.w / 2).toFixed(1); } } }
    return moved ? { ...sp, moved } : sp;
  };
  /* what stands behind what: rugs lowest, then curtains, wall, floor, textiles, things on tables */
  const RANK = { rug: 0, window: 1, wall: 2, bedding: 4, throw: 4, cushion: 5, floor: 6, surface: 6 };
  /* back to front: what lies on the floor is drawn before what stands on it */
  const orderOf = (list) => list.map((it, i) => { const zk = effKind(it); return { it, i, z: it.top ? 190 + i : it.back ? -9 + i / 100 : RANK[zk] * 10 + (it.y + (zk === "surface" ? 12 : 0)) / 12 }; }).sort((a, b) => a.z - b.z || a.i - b.i).map((x) => x.it);
  /* A rug lies on the floor, under the sofa and behind the table's legs (30 dec). assets/syn/golv-<rum>.webp says where the floor is in each sample room and how dark it lies
     (tools/syn/golv.py); the rugs have a layer of their own, cut by it. Until the file has come, or without it, the rug is drawn whole */
  const floors = new Map(), floorGot = new Map(); let ownFloor = ls.get("rumiq-room-golv", null) || {}, ownJob = null, ownAsked = "";
  const floorKey = () => { const k = drawIn || (room && (room.map || (room.sample ? room.type : ""))) || ""; return MAPS[k] ? k : room && !drawIn && ownFloor.at === room.at && ownFloor.src ? "eget-" + room.at : ""; };
  const floorCss = (u) => `-webkit-mask:url(${u}) 0 0 / 100% 100% no-repeat;mask:url(${u}) 0 0 / 100% 100% no-repeat`;
  const floorP = (key) => { if (!key) return Promise.resolve(null); let p = floors.get(key); if (!p) { p = new Promise((ok) => { const im = new Image(); im.onload = () => { floorGot.set(key, im); document.querySelectorAll(`.rm-rugs[data-floor="${key}"]`).forEach((e) => e.setAttribute("style", floorCss(im.src))); ok(im); };
      im.onerror = () => { floors.delete(key); ok(null); }; im.src = MAPS[key] ? `assets/syn/golv-${key}.webp` : ownFloor.src; }); floors.set(key, p); } return p; };
  /* the customer's own photo: the floor is found the first time a rug lies in it, on the device itself (nothing is sent), and kept beside the photo */
  const findFloor = () => { if (!room || room.sample || room.map || drawIn || !room.karta || ownFloor.at === room.at || ownAsked === room.at) return ownJob; const at = ownAsked = room.at;
    return ownJob = new Promise((r) => setTimeout(r, 60)).then(() => imgOf(R.url())).then((im) => (RQ.syn && RQ.syn.can() && im ? RQ.syn.golvbild(im) : null)).catch(() => null).then((src) => { if (!room || room.at !== at) return; ownFloor = { at, src: src || "" }; try { localStorage.setItem(GOLV, JSON.stringify(ownFloor)); } catch (e) {} /* no room for it: found again next time */ ownJob = null; if (src) emit("scene"); }); };
  /* how much of a rug that would be seen where it lies: 0 on a wall, 1 on an open floor. null: we do not know */
  const floorDots = new Map(), DW = 80, DH = 60;
  const rugSeen = (it) => { const key = floorKey(), im = floorGot.get(key); if (!im) return null; let d = floorDots.get(key);
    if (!d) { try { const c = document.createElement("canvas"); c.width = DW; c.height = DH; const x = c.getContext("2d", { willReadFrequently: true }); RQ.draw(x, im, 0, 0, DW, DH); d = x.getImageData(0, 0, DW, DH).data; } catch (e) { return null; } floorDots.set(key, d); }
    const h = it.w * meta(itemOf(it))[2] * (it.sy || 1) * (drawIn ? 1600 / 893 : room.w / room.h), y1 = it.y / 100 * DH, y0 = (it.y - h) / 100 * DH, w = it.w * 0.44, x0 = (it.x - w) / 100 * DW, x1 = (it.x + w) / 100 * DW; let n = 0, s = 0;
    for (let y = Math.max(0, Math.round(y0)); y < Math.min(DH, y1); y++) for (let x = Math.max(0, Math.round(x0)); x < Math.min(DW, x1); x++) { n++; if (d[(y * DW + x) * 4 + 3] > 40) s++; }
    return n ? s / n : 0; };
  /* Justera själv shows the room as it will look: a rug let go where a sample room has no floor stays where it was */
  const offFloor = (n, was) => { if (!room || !sampleMap() || kindOf(itemOf(n)) !== "rug") return false; const s = rugSeen(n); return s != null && s < 0.12 && s < (rugSeen(was) || 0); };
  const noFloorFor = (p) => { const k = room && !room.sample && room.karta; return !!k && ["rug", "floor"].includes(kindOf(p)) && !(k.ser || []).includes("golv"); }; /* a photo of a table top: the thing has nowhere to stand */
  const NOFLOOR = "Där finns inget golv. Mattan ligger kvar.";
  const rugsIn = (ord) => { let n = 0; while (n < ord.length && kindOf(itemOf(ord[n])) === "rug") n++; return n; };
  /* a point may be put anywhere (Placera och skapa: a rug on the wall is a hanging for the AI), and a photo may be misread: a rug the floor would hide is drawn whole */
  const hiddenRug = (it) => { const s = rugSeen(it); return s != null && s < 0.12; }, wholeRugs = (rugs) => rugs.some(hiddenRug);
  const layers = (ord, one) => { const n = rugsIn(ord), rugs = ord.slice(0, n); if (!n) return ord.map(one).join(""); const key = floorKey(), im = floorGot.get(key); findFloor(); floorP(key); const whole = wholeRugs(rugs);
    return `<div class="rm-rugs" data-floor="${whole ? "" : esc(key)}"${im && !whole ? ` style="${floorCss(im.src)}"` : ""}>${rugs.map((it, i) => one(it, i)).join("")}</div>${rugs.map((it) => `<i class="rm-rugf" data-rf="${esc(it.h)}" aria-hidden="true" style="left:${it.x}%;top:${it.y}%;width:${it.w}%;aspect-ratio:1 / ${(meta(itemOf(it))[2] * (it.sy || 1)).toFixed(3)}"></i>`).join("")}${ord.slice(n).map((it, i) => one(it, i + n)).join("")}`; };
  const PLACE = KIND, placeFor = (p) => spotFor(p, []);

  /* ---------------------------------------------------------------- real size
     "Känd längd i bilden": a line the customer draws over something of known length (a door, about 200 cm) and its
     length, kept with the photo (room.known, in % of the photo). From it, products whose text states their measurements
     (data.js size) are drawn at true scale. Perspective, simply and honestly: on the floor, a thing nearer the camera
     (lower in the picture) is bigger, in proportion to its distance below the horizon; a thing on a table, bed or sofa
     stands that much higher (a usual height, below); on the wall it is taken to be as far away as the line. Everything
     else keeps its approximate size, and the page says so. */
  const HS = { golv: 0, bord: 65, sang: 50, soffa: 45 }; // usual heights in cm of what a thing stands on (approximate)
  const FOLDED = /^lin-(servett|bordslopare|duk)$/; // shown folded or rolled up: the picture is not as wide as the cloth
  const sizeOf = (p) => (p && p.size && p.size.w > 0 ? p.size : null);
  const measures = (p) => { const z = sizeOf(p); return z ? S.mt(z) : ""; };
  const k0 = () => { const K = room && room.known; if (!K || !(K.cm > 0)) return 0; return Math.hypot(K.x2 - K.x1, (K.y2 - K.y1) * room.h / room.w) / K.cm; }; // % of the photo's width per cm at the line
  const horizon = () => (mapOf() || GENERIC).h;
  const kAt = (it) => { const K = room.known, k = k0(), hz = horizon(), d0 = Math.max(K.y1, K.y2) - hz, s = surfOf(it);
    if (s === "vagg" || d0 < 6) return k; // on the wall: as far away as the line (a door is in a wall); a line at the horizon tells nothing of depth
    const a = Math.min(0.8, (HS[s] || 0) * k * (room.w / room.h) / d0); // how far above the floor it stands, in the picture
    return k * clamp((it.y - hz) / (d0 * (1 - a)), 0.3, 3); };
  /* a sample room knows its own scale: each mapped spot says how much of the picture's width a metre is there, and the
     floor's scale follows its horizon and slope. In % of the width per cm, at the thing's place */
  const mapScale = (it, M) => { const kd = kindAt(surfOf(it), kindOf(itemOf(it)));
    if (kd === "window") return Math.max(6, floorScale((M.window[0] || [0, it.y])[1], M)) / 100; // a curtain is as far away as the window wall's floor
    if (kd === "floor" || kd === "rug") return Math.max(6, floorScale(it.y, M)) / 100;
    const sp = (M[kd] || []).filter((x) => x.length >= 3); if (!sp.length && M.foto && M.vs > 0) return M.vs / 100; if (!sp.length) return Math.max(6, floorScale(it.y, M)) / 100;
    return sp.slice().sort((a, b) => Math.abs(a[1] - it.y) - Math.abs(b[1] - it.y))[0][2] / 100; };
  const scaleAt = (it) => { const M = mapOf(); return M && !(M.foto && k0()) ? mapScale(it, M) : k0() ? kAt(it) : 0; }; /* a length the customer has measured goes before what we read from the photo */
  /* How a rug lies (30 dec). The map's spot is made for the size 160 × 230 and says which of its sides runs across the room; every size lies the same way, as
     wide as it is at its front edge and as deep as it is into the room, so that a bigger one always covers more. [width in % of the photo, height in % of its height] */
  const rugGeo = (z, y, M, k, ar) => { const L = Math.max(z.w, z.d || 0), Z = z.d ? Math.min(z.w, z.d) : L, hz = (M || GENERIC).h, sp = M && M.rug && M.rug[0], k1 = sp ? Math.max(6, floorScale(sp[1], M)) / 100 : k;
    const far = (yy, kk, d) => { const D = 78.5 / kk; return Math.max(1, yy - hz) * d / (D + d); }, lng = !sp || Math.abs(230 * k1 - sp[2]) <= Math.abs(160 * k1 - sp[2]);
    let a = lng ? L : Z, d = lng ? Z : L; if (a * k1 > 110 && d < a) [a, d] = [d, a]; /* wider than the whole picture: the other way */
    return [clamp(a * k, 1, 110), sp && sp[3] ? sp[2] * 0.37 * sp[3] * ar * far(y, k, d) / far(sp[1], k1, lng ? 160 : 230) : far(y, k, d)]; };
  /* the width (in % of the photo) a measured thing has at its place, or null */
  const trueW = (it) => { const p = itemOf(it), kind = kindOf(p), z = FOLDED.test(it.h) || kind === "throw" || kind === "bedding" ? null : sizeOf(p), k = z && room ? scaleAt(it) : 0; if (!k) return null; /* a throw hangs and bed linen lies folded in its picture: the cloth's own width says nothing there */ if (kind === "window" && mapOf() && !(mapOf().foto && k0())) return null; /* in a sample room the curtain is measured for that very window */
    if (kind === "rug") return +rugGeo(z, it.y, mapOf(), k, room.w / room.h)[0].toFixed(1);
    const w = z.h && (kind === "wall" || kind === "window") ? z.h * k / (meta(p)[2] * (it.sy || 1)) // a print and a curtain by their height: a hung curtain is gathered
      : z.w * k;
    return clamp(+w.toFixed(1), 1, 96); };
  /* the picture's height for a rug of this size at this place, as a share of its own (sy) */
  const rugSy = (it) => { const p = itemOf(it), z = sizeOf(p), k = z && room ? scaleAt(it) : 0; if (!k) return it.sy || 1; const ar = room.w / room.h, [w, h] = rugGeo(z, it.y, mapOf(), k, ar); return +(h / (w * meta(p)[2] * ar)).toFixed(3); };
  /* a thing at its true size where it stands; false when the room or the thing has no measurements */
  const setTrue = (n) => { const w = trueW(n); if (!w) return false; n.w = w; n.real = true; if (kindOf(itemOf(n)) === "rug") n.sy = rugSy(n); return true; };
  /* the floor a rug covers: front edge where it lies, back edge its depth further away */
  const rugBack = (it) => { const p = itemOf(it); return sizeOf(p) && scaleAt(it) ? { y: it.y - it.w * meta(p)[2] * rugSy(it) * room.w / room.h, w: it.w * 0.75 } : null; };

  /* ---------------------------------------------------------------- colour */
  const hex2rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgb2hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const lab = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; };
    const [R, G, B] = [f(r), f(g), f(b)];
    let x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, y = R * 0.2126 + G * 0.7152 + B * 0.0722, z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
    const t = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
    x = t(x); y = t(y); z = t(z);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  };
  const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  function analyse(img) {
    const W = 96, H = Math.max(1, Math.round(96 * (img.naturalHeight || img.height) / (img.naturalWidth || img.width)));
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const cx = cv.getContext("2d", { willReadFrequently: true }); RQ.draw(cx, img, 0, 0, W, H);
    // the same k-means as before (5 colours, 9 rounds, the same start), in flat arrays and one pass per round: a few ms, not a long task (studio2 review minor 10)
    const d = cx.getImageData(0, 0, W, H).data, n = d.length / 4, px = new Float32Array(n * 3);
    for (let i = 0, k = 0; i < d.length; i += 4, k += 3) { px[k] = d[i]; px[k + 1] = d[i + 1]; px[k + 2] = d[i + 2]; }
    const K = 5, cs = new Float64Array(K * 3), asg = new Uint8Array(n);
    [0.05, 0.25, 0.5, 0.75, 0.95].forEach((f, j) => { const q = Math.floor(f * (n - 1)) * 3; cs[j * 3] = px[q]; cs[j * 3 + 1] = px[q + 1]; cs[j * 3 + 2] = px[q + 2]; });
    const sum = new Float64Array(K * 3), cnt = new Uint32Array(K);
    for (let it = 0; it < 9; it++) {
      sum.fill(0); cnt.fill(0);
      for (let i = 0, k = 0; i < n; i++, k += 3) { const r = px[k], g = px[k + 1], b = px[k + 2]; let best = 0, bd = 1e9;
        for (let j = 0; j < K; j++) { const dr = r - cs[j * 3], dg = g - cs[j * 3 + 1], db = b - cs[j * 3 + 2], dd = dr * dr + dg * dg + db * db; if (dd < bd) { bd = dd; best = j; } }
        asg[i] = best; cnt[best]++; sum[best * 3] += r; sum[best * 3 + 1] += g; sum[best * 3 + 2] += b; }
      for (let j = 0; j < K; j++) if (cnt[j]) { cs[j * 3] = sum[j * 3] / cnt[j]; cs[j * 3 + 1] = sum[j * 3 + 1] / cnt[j]; cs[j * 3 + 2] = sum[j * 3 + 2] / cnt[j]; }
    }
    const pal = [...Array(K).keys()].map((j) => ({ hex: rgb2hex([cs[j * 3], cs[j * 3 + 1], cs[j * 3 + 2]]), n: cnt[j] / n })).filter((x) => x.n > 0.02).sort((a, b) => b.n - a.n);
    const avg = [0, 0, 0]; for (let k = 0; k < px.length; k += 3) { avg[0] += px[k]; avg[1] += px[k + 1]; avg[2] += px[k + 2]; } avg.forEach((v, k) => { avg[k] = v / n; });
    const light = (0.2126 * avg[0] + 0.7152 * avg[1] + 0.0722 * avg[2]) / 255;
    const warm = (avg[0] - avg[2]) / 255;
    return { pal, light, warm };
  }

  /* how well a product's colours sit with the room's colours: 0–100 */
  function match(p) {
    if (!room || !room.pal || !room.pal.length) return null;
    const P = room.pal.map((x) => ({ l: lab(hex2rgb(x.hex)), n: x.n }));
    const tones = (p.tone || []).slice(0, 3).map((h) => lab(hex2rgb(h)));
    if (!tones.length) return null;
    const ds = tones.map((t) => Math.min(...P.map((x) => dE(t, x.l) * (1.15 - Math.min(0.3, x.n)))));
    const avg = ds.reduce((a, b) => a + b, 0) / ds.length;
    return Math.max(20, Math.min(98, Math.round(112 - avg * 3.4)));
  }

  /* the products' light follows the room's light */
  const lightFilter = (extra = 100, h) => { const hung = h && RQ.byHandle(h) && kindOf(RQ.byHandle(h)) === "wall" ? 0.9 : 1; /* a white print on the wall is no brighter than the light that falls on the wall */
    if (!room) return "";
    const b = (0.84 + (room.light || 0.6) * 0.3) * extra / 100, w = Math.max(0, Math.min(0.25, (room.warm || 0) * 0.9));
    return `brightness(${(b * hung).toFixed(3)}) sepia(${w.toFixed(3)}) saturate(${(1 - w * 0.4).toFixed(3)})`;
  };

  const toBlobUrl = (dataUrl) => {
    try { const [h, b64] = dataUrl.split(","); const mime = h.match(/:(.*?);/)[1]; const bin = atob(b64); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return URL.createObjectURL(new Blob([u8], { type: mime })); }
    catch (e) { return dataUrl; }
  };

  /* ---------------------------------------------------------------- public API */
  const R = (RQ.room = {
    PLACE, placeFor, kindOf, itemOf, cutIn: (p, v) => cutIn(asV(p, v)), mapOf, match, lightFilter, analyse,
    has: () => !!room,
    get: () => room,
    url() { if (!room) return null; if (!/^data:/.test(room.img)) return room.img; if (!blobUrl) blobUrl = toBlobUrl(room.img); return blobUrl; }, // a sample room is its own file
    async saveImage(img, meta = {}) {
      await new Promise((r) => setTimeout(r, 0)); // the tap's own feedback is drawn first
      // a sample room is its own file: kept by its address (no drawing, no re-encoding, no large write), its colours read after the first drawing
      if (meta.src && /^assets\/img\/rum\/[a-z-]+-\d+\.webp$/.test(meta.src)) return R._keep(meta.src, img.naturalWidth, img.naturalHeight, { pal: [], light: 0.6, warm: 0, later: img }, meta);
      const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height, sw = Math.min(nw, Math.round(nh * 2.2)), sh = Math.min(nh, Math.round(nw * 2.2)), sx = Math.round((nw - sw) / 2), sy0 = Math.round((nh - sh) / 2);
      const max = 1600, k = Math.min(1, max / Math.max(sw, sh)); // long side about 1600 px, as JPEG
      const W = Math.round(sw * k), H = Math.round(sh * k);
      const cv = document.createElement("canvas"); cv.width = W; cv.height = H; RQ.draw(cv.getContext("2d"), img, sx, sy0, sw, sh, 0, 0, W, H);
      const reading = meta.sample || meta.karta !== undefined ? null : R.understand(cv); let karta = meta.karta; if (reading) karta = await Promise.race([reading, new Promise((r) => setTimeout(() => r(undefined), 6000))]);
      const ok = await R._keep(cv.toDataURL("image/jpeg", 0.82), W, H, analyse(cv), { ...meta, karta }, cv);
      if (ok && reading && karta === undefined) { const at = room.at; reading.then((k) => { if (room && room.at === at) R._mapped(k, true); }); } /* a slow phone: the room opens anyway and the map comes after */
      return ok;
    },
    /* what is where in the photo (syn.js, on this device: nothing is sent). null: not a room, or this browser cannot */
    understand(pic) { const w = pic.naturalWidth || pic.width, h = pic.naturalHeight || pic.height; return (RQ.loadTools ? RQ.loadTools() : Promise.reject()).then(() => (RQ.syn && RQ.syn.can() ? RQ.syn.read(pic) : null)).then((o) => { const k = o && RQ.syn.karta(o, w, h); return okKarta(k) ? k : null; }).catch(() => null); },
    /* the map came after the room was opened: things nobody has touched stand where they belong now, the rest stays */
    _mapped(k, move) { if (!room || room.sample || room.karta) return; room.karta = k; if (k && !room.type) R._guess(k); ls.set(KEY, room); if (!k) return; const list = R.scene();
      if (move && list.length && !hist.length) { const to = []; list.forEach((it) => to.push(R._spot(it, to))); ls.set(SCENE, to); } emit("karta"); },
    /* a photo kept from before we could read it: read once, quietly, and nothing that stands in it is moved */
    _readOld() { if (!room || room.sample || room.karta !== undefined || R._asked === room.at) return; const at = R._asked = room.at, im = new Image(); im.onload = () => R.understand(im).then((k) => { if (room && room.at === at) R._mapped(k); }); im.src = R.url(); },
    _guess(k) { const t = k.ser.includes("sang") ? "sovrum" : k.ser.includes("soffa") ? "vardagsrum" : null; if (t) { room.type = t; room.gt = 1; } }, /* gt: our guess from the photo; what the customer has chosen always wins over it (28 dec) */
    openType: () => !!(room && !room.sample && (!room.type || room.gt)),
    _spot(it, list) { const sp = spotFor(itemOf(it), list, false, null, null, true), n = { h: it.h, ...(it.v ? { v: it.v } : {}), x: sp.x, y: sp.y, w: sp.w, w0: sp.w, ...(sp.sy && sp.sy !== 1 ? { sy: sp.sy } : {}), ...(sp.moved ? { on: sp.moved } : {}), ...(sp.row ? { row: true, on: sp.table ? "bord" : "golv" } : {}), flip: false, light: 100, ...(it.sg ? { sg: true } : {}) }; setTrue(n); return n; },
    /* what we found, in words: "golvet, väggen och två bord" */
    seen() { const k = room && !room.sample && room.karta; if (!k) return ""; const W = { golv: "golvet", vagg: "väggen", bord: k.edge.length > 1 ? "borden" : "bordet", soffa: "soffan", sang: "sängen", fonster: "fönstret" }, l = (k.ser || []).map((x) => W[x]).filter(Boolean); return l.length > 1 ? l.slice(0, -1).join(", ") + " och " + l[l.length - 1] : l[0] || ""; },
    /* Måla väggen: the same room with another colour on its wall. What stands in it, its map and its project stay; the unpainted photo is
       kept beside it, so the next colour is painted on the real wall and not on the last colour */
    async repaint(cv, farg, fore) { if (!room) return false; const data = cv.toDataURL("image/jpeg", 0.82), a = analyse(cv), next = { ...room, img: data, w: cv.width, h: cv.height, pal: a.pal, light: a.light, warm: a.warm, farg: farg || undefined };
      const f = ls.get(FORE, null); if (!farg) ls.del(FORE); else if (fore && (!f || f.at !== room.at)) ls.set(FORE, { at: room.at, img: fore });
      if (!ls.set(KEY, next)) { const g = ls.get(FORE, null); ls.del(FORE); if (!ls.set(KEY, next) && g) ls.set(FORE, g); } /* no room for both: the unpainted photo goes first, and when nothing fits both are held until the page is closed */
      room = next; if (blobUrl && blobUrl.startsWith("blob:")) URL.revokeObjectURL(blobUrl); blobUrl = null; emit("room"); return true; },
    async _keep(data, W, H, a, meta, cv) {
      const next = { img: data, w: W, h: H, pal: a.pal, light: a.light, warm: a.warm, type: meta.type || null, name: meta.name || "", sample: !!meta.sample, map: meta.map || null, ...(meta.sample ? { pic: 2 } : {}), ...(!meta.sample && meta.karta !== undefined ? { karta: okKarta(meta.karta) ? meta.karta : null } : {}), at: new Date().toISOString() };
      if (!ls.set(KEY, next) && cv) { next.img = cv.toDataURL("image/jpeg", 0.62); if (!ls.set(KEY, next)) { next.img = data; ls.set(KEY, next); } } /* full: the room opens anyway and is held until the page is closed (commerce.js says so) */
      room = next; if (blobUrl && blobUrl.startsWith("blob:")) URL.revokeObjectURL(blobUrl); blobUrl = null; hist = []; // a new photo: the old steps belonged to the old room
      ownFloor = {}; ls.del(GOLV); ls.del(LEARN); if (room.karta && !room.type) { R._guess(room.karta); ls.set(KEY, room); }
      ls.del(FORE); if (meta.farg) { room.farg = meta.farg; ls.set(KEY, room); if (meta.fore) ls.set(FORE, { at: room.at, img: meta.fore }); }
      // what stood in the old room is put where it belongs in the new one
      const moved = []; R.scene().forEach((it) => { const sp = spotFor(itemOf(it), moved, false, null, null, true), n = { h: it.h, ...(it.v ? { v: it.v } : {}), x: sp.x, y: sp.y, w: sp.w, w0: sp.w, ...(sp.sy && sp.sy !== 1 ? { sy: sp.sy } : {}), ...(sp.moved ? { on: sp.moved } : {}), ...(sp.row ? { row: true, on: sp.table ? "bord" : "golv" } : {}), flip: false, light: 100 };
        setTrue(n); moved.push(n); }); spreadRows(moved);
      if (moved.length) ls.set(SCENE, moved);
      R._landRow = moved.some((it) => it.row); // the editor lets them land in their row, and shows the whole room
      emit("room");
      if (a.later) { const at = next.at, use = (img) => { if (!room || room.at !== at) return; const b = analyse(img); Object.assign(room, { pal: b.pal, light: b.light, warm: b.warm }); ls.set(KEY, room); emit("palette"); };
        // the colours come from the sample's small picture, decoded off the main thread: no long task (studio2 review minor 10)
        const run = () => { const sm = typeof next.img === "string" && /-1600\.webp$/.test(next.img) ? next.img.replace(/-1600\.webp$/, "-600.webp") : null; if (!sm) { use(a.later); return; }
          const im = new Image(); im.src = sm; (im.decode ? im.decode() : new Promise((ok, bad) => { im.onload = ok; im.onerror = bad; })).then(() => use(im), () => use(a.later)); };
        (window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 200))(() => requestAnimationFrame(() => setTimeout(run, 0))); }
      return true;
    },
    setType(t) { if (!room) return; room.type = t; delete room.gt; ls.set(KEY, room); emit("type"); },
    /* forget the room: the photo, what stands in it and everything the editor remembers */
    /* signed in or out: the room in the tool is another one now */
    reload() { room = ls.get(KEY, null); ownFloor = ls.get(GOLV, null) || {}; if (blobUrl && blobUrl.startsWith("blob:")) URL.revokeObjectURL(blobUrl); blobUrl = null; hist = []; emit("room"); emit("scene"); },
    clear() { ownFloor = {}; [KEY, SCENE, MODE, LEARN, FORE, GOLV, "rumiq-room-night", "rumiq-room-landed", "rumiq-room-view", "rumiq-room-way"].forEach((k) => ls.del(k)); room = null; if (blobUrl && blobUrl.startsWith("blob:")) URL.revokeObjectURL(blobUrl); blobUrl = null; hist = []; emit("room"); emit("scene"); },
    /* scene */
    scene: () => { const l = ls.get(SCENE, []); return (Array.isArray(l) ? l : []).filter((it) => it && typeof it.h === "string" && itemOf(it) && isFinite(it.x) && isFinite(it.y) && it.w > 0); },
    /* false = the browser's storage is full and nothing was saved. Every change is a step that can be taken back;
       changes with the same tag in quick succession (a held arrow key, the wheel) are one step. */
    saveScene(list, keep, tag) { const before = ls.get(SCENE, []); ls.set(SCENE, list);
      if (!keep) { const now = Date.now(); if (!(tag && tag === lastTag && now - lastAt < 1200)) { hist.push(before); if (hist.length > 30) hist.shift(); } lastTag = tag || ""; lastAt = now; }
      emit("scene"); return true; },
    /* take back the last change (a removed thing, a move, a new size, "Inred åt mig"), one step at a time */
    canUndo: () => hist.length > 0,
    undo() { if (!hist.length) return false; const p = hist.pop(); lastTag = ""; ls.set(SCENE, p); emit("scene"); return true; },
    /* several changes as one step */
    group(fn) { const n = hist.length, before = ls.get(SCENE, []); let out; R._quiet = true; try { out = fn(); } finally { R._quiet = false; } if (hist.length > n) { hist.length = n; hist.push(before); } lastTag = ""; emit("scene"); return out; }, // the editor draws once, after all of them (so they land together)
    inScene: (h) => R.scene().some((it) => it.h === h),
    add(h, quiet, v) {
      if (v == null) v = firstV(h); const p = asV(RQ.byHandle(h), v); if (!p) return false; RQ.track && RQ.track("studio_place", { item_id: h });
      const list = R.scene(); if (list.some((it) => it.h === h)) return false;
      const sp = spotFor(p, list, false, null, null, true);
      { const at = { h, v, x: sp.x, y: sp.y, sy: sp.sy, on: sp.moved }, tw = setTrue(at) && at.w; if (tw) { sp.w = tw; sp.sy = at.sy; sp.real = true; // a known scale: true size from the start
          if (kindOf(p) === "window" && room) sp.y = +Math.min(sp.y, tw * meta(p)[2] * (sp.sy || 1) * room.w / room.h - 2).toFixed(1); } } // a curtain hangs from above the picture, a little above the floor if it is shorter than the room
      list.push({ h, x: sp.x, y: sp.y, w: sp.w, w0: sp.w, ...(v > 0 && (p.variants || [])[v] ? { v } : {}), ...(sp.real ? { real: true } : {}), ...(sp.row ? { row: true, on: sp.table ? "bord" : "golv" } : {}), ...(sp.sy && sp.sy !== 1 ? { sy: sp.sy } : {}), ...(sp.moved ? { on: sp.moved } : {}), flip: false, light: 100 });
      if (sp.row) spreadRows(list);
      R.saveScene(list);
      R.lastMoved = sp.moved ? h : null;
      if (!quiet && noFloorFor(p)) RQ.toast(`Vi ser inget golv i ditt foto. ${esc(p.name)} visas bäst i en bild där golvet syns.`);
      else if (!quiet && sp.moved) RQ.toast(`Där var det fullt, så ${esc(p.name)} står på golvet. Dra den dit du vill.`);
      else if (!quiet) RQ.toast(/^mitt-rum/.test((RQ.currentRoute && RQ.currentRoute()) || "") ? `${esc(p.name)} står nu i ${room && room.sample ? "rummet" : "ditt rum"}.` : `${esc(p.name)} står nu i ${room && room.sample ? "exempelrummet" : "ditt rum"}. <a href="#mitt-rum">Öppna</a>`);
      return true;
    },
    remove(h) { R.saveScene(R.scene().filter((it) => it.h !== h)); },
    toggle(h) { if (R.inScene(h)) { R.remove(h); return false; } R.add(h); return true; },
    // a thing at true scale keeps it wherever it is moved (nearer is bigger); a size you choose yourself takes it off (real: false)
    update(h, patch, tag) { if (patch.y != null) { const was = R.scene().find((it) => it.h === h), n = was && { ...was, ...patch }; if (n && n.real) setTrue(n); if (n && offFloor(n, was)) return false; }
      return R.saveScene(R.scene().map((it) => { if (it.h !== h) return it; const n = { ...it, ...patch }; if (n.real && !setTrue(n)) delete n.real; return n; }), false, tag); },
    /* the known length: saved with the photo, then every measured thing in the room at true scale (one step for Ångra) */
    setKnown(K) { if (!room) return []; if (K) room.known = { x1: +K.x1.toFixed(2), y1: +K.y1.toFixed(2), x2: +K.x2.toFixed(2), y2: +K.y2.toFixed(2), cm: Math.round(K.cm) }; else delete room.known; ls.set(KEY, room);
      const done = []; const list = R.scene().map((it) => { const n = { ...it }; if (setTrue(n)) { done.push(it.h); return n; } const { real, ...rest } = it; return rest; });
      R.saveScene(list); emit("known"); return done; },
    trueW: (h) => { const it = R.scene().find((x) => x.h === h); return it ? trueW(it) : null; },
    measures: (h) => { const it = R.scene().find((x) => x.h === h); return measures(it ? itemOf(it) : RQ.byHandle(h)); },
    toFront(h) { const l = R.scene(); const i = l.findIndex((it) => it.h === h); if (i < 0) return; const it = l.splice(i, 1)[0]; it.top = true; delete it.back; l.push(it); R.saveScene(l); },
    toBack(h) { const l = R.scene(); const i = l.findIndex((it) => it.h === h); if (i < 0) return; const it = l.splice(i, 1)[0]; it.back = true; delete it.top; l.unshift(it); R.saveScene(l); },
    /* everything in the room into the cart, once: what already lies there is left as it is. Products with colours ask first. */
    cartAll(btn, chosen) {
      const list = R.scene(); if (!list.length || (btn && btn.hasAttribute("data-open-cart"))) return; // all of it lies there: the button opens the cart
      const inCart = new Set(S.cartLines().map((l) => l.product.handle)), miss = list.filter((it) => R.gone(it) && !inCart.has(it.h)), said = RQ.goneSaid(miss.map((it) => `${it.h}::${it.v || 0}`)), todo = list.filter((it) => !inCart.has(it.h) && !miss.includes(it));
      if (!todo.length && miss.length) { RQ.toast(said); return; }
      if (!todo.length) { RQ.toast('Allt i rummet ligger redan i varukorgen. <a href="#" data-open-cart>Visa</a>'); return; }
      const ask = todo.filter((it) => (itemOf(it).variants || []).length > 1 && it.v == null);
      if (ask.length && !chosen) { R.openVariants(ask.map((it) => it.h), (pick) => R.cartAll(btn, pick)); return; }
      todo.forEach((it) => S.addToCart(it.h + "::" + ((chosen && chosen[it.h] != null ? chosen[it.h] : it.v) || 0), 1));
      const n = S.cartLines().filter((l) => todo.some((it) => it.h === l.product.handle)).length;
      if (!n) { RQ.toast("Det gick inte att lägga sakerna i varukorgen. Försök igen."); return; }
      RQ.confirmAdd(btn, "");
      RQ.toast(`${n === 1 ? "1 produkt" : n + " produkter"} från ${room && room.sample ? "rummet" : "ditt rum"} ${n === 1 ? "ligger" : "ligger"} i varukorgen${todo.length + miss.length < list.length ? ", resten låg redan där" : ""}.${said ? ` ${said}` : ""} <a href="#" data-open-cart>Visa</a>`);
    },
    /* what the things in the room cost: a size or a colour that is sold out can be looked at, not bought */
    gone: (it) => S.isGone(it.h, it.v),
    total: () => R.scene().reduce((s, it) => s + (R.gone(it) ? 0 : itemOf(it).price), 0),
    /* Byt: what can take this thing's place (the same kind of thing, for the same surface), best colour match first */
    alternatives(h) { const p = RQ.byHandle(h); if (!p) return []; const have = new Set(R.scene().map((it) => it.h));
      // a lamp for a lamp, a candle for a candle, a textile for a textile, a print for a print, a rug for a rug, a thing on the table or the floor for the same
      // the same sort of thing only (studio3 review minor 2, also the partner page): a lamp for a lamp, a scented candle for a
      // candle, candlesticks for candlesticks, a cushion for a cushion, a throw for a throw, a print for a print, a basket or box
      // for a basket or box, a plant pot for a plant pot; otherwise none ("Inget annat … passar")
      const grp = (q) => sortOf(q.handle); // a sort of its own when none matches: nothing else stands in for it
      return RQ.PRODUCTS.filter((q) => q.handle !== h && !have.has(q.handle) && grp(q) === grp(p))
        .map((q) => ({ q, m: (match(q) || 60) + (room && room.type && q.rooms.includes(room.type) ? 20 : 0) })).sort((a, b) => b.m - a.m).map((x) => x.q).slice(0, 8); },
    /* the thing at h, as "to" (another product, or the same one in colour v), in its place: the same spot, the same
       scale (true size when measured), the same surface. One step for Ångra. */
    swapWith(h, to, v) { const list = R.scene(), i = list.findIndex((it) => it.h === h); if (i < 0) return false; const it = list[i], q0 = RQ.byHandle(to || h); if (!q0) return false; const other = q0.handle !== h; if (other && v == null) v = firstV(q0.handle);
      if (other && list.some((x) => x.h === q0.handle)) return false;
      const n = { ...it, h: q0.handle }; if (v > 0 && (q0.variants || [])[v]) n.v = v; else delete n.v;
      const p = itemOf(it), q = itemOf(n), bigger = sizeOf(p) !== sizeOf(q) || meta(p)[1] !== meta(q)[1]; /* another size of the same thing is drawn in that size (30 dec) */
      delete n.sg; // swapped (or another colour) by hand: yours now, so Inred åt mig keeps it (device review R3)
      if (other || bigger) { const r = meta(p)[1] > 0 ? meta(q)[1] / meta(p)[1] : 1, real = other || it.real; n.w = +clamp(it.w * r, 1, 96).toFixed(1); n.w0 = +clamp((it.w0 || it.w) * r, 1, 96).toFixed(1); delete n.sy; const sp = spotFor(q, [], true); if (sp.sy && sp.sy !== 1) n.sy = sp.sy; delete n.real;
        if (SURF[it.on] && !(CAN[kindOf(q)] || []).includes(it.on)) delete n.on; if (real) setTrue(n);
        /* a wider thing in a sample room keeps clear of what stands on that table (review D7): the nearest free place on it */
        const M = mapOf(); if (M && kindAt(surfOf(n), kindOf(q)) === "surface") { const sp = spotFor(q, list.filter((x, j) => j !== i), true, M, "surface", false, [n.x, n.y]); if (sp && !sp.moved) { n.x = sp.x; n.y = sp.y; } } }
      list[i] = n; R._swapped = { from: h, to: q.handle }; return R.saveScene(list); },
    /* a colour other than the one the picture shows: the cut-out takes the colour's tone (approximate, and said so) */
    tint: (it) => { const p = itemOf(it), v = +it.v || 0, own = p && ((p.vinfo || [])[v] || {}); if (!p || !(p.variants || [])[v] || own.cut || own.pic === "cut") return null; /* it has a picture of its own */
      return v > 0 || (p.vinfo || []).some((x) => x.pic === "cut") ? S.dot(p, v) || null : null; }, /* the cut-out shows another colour than this one */
    /* a ready set from the range for this room: style and budget (Inred åt mig). Uses the same proposal as Mitt rum when it is there.
       Honest by construction (studio2 review M2, M3): the set is first made whole for the room and the style (strictly in the
       style), without what already stands there (not part of a set) and without table things that have no free table here
       (noRoom: never on the open floor). That whole set is "Hela rummet", and its size is the one number "X av N" counts
       against at every budget; a budget then takes what fits, in the set's order, skipping what is too dear. */
    suggestSet({ style = null, budget = null, avoid = [] } = {}) {
      const t = (room && room.type) || "vardagsrum", base = R.scene().filter((it) => !it.sg), have = new Set(base.map((it) => it.h));
      const ok = (q) => q && !have.has(q.handle) && (!style || q.styles.includes(style)) && !lacks(q);
      let cand = [];
      const pr = RQ.hem && RQ.hem.propose ? RQ.hem.propose({ type: t, style, avoid: [...avoid, ...have] }) : null;
      if (pr) cand = pr.items.map((it) => itemOf(it)).filter(ok);
      else cand = R.suggest(6).filter(ok);
      // a style with few things for this room: more of the same style that belongs in the room, up to six
      if (cand.length < 6) RQ.PRODUCTS.filter((q) => ok(q) && q.rooms.includes(t) && !cand.includes(q) && !avoid.includes(q.handle)).sort((a, b) => a.price - b.price)
        .forEach((q) => { if (cand.length < 6 && cand.filter((c) => c.cat === q.cat).length < 2) cand.push(q); });
      if (!cand.length && avoid.length) return R.suggestSet({ style, budget }); // every other set has been shown: start over
      // where each would stand, in order: a table thing with no table free is left out (said, not put on the floor)
      const sim = base.map((it) => ({ ...it })), fit = [], noRoom = [], crowd = [];
      cand.forEach((q) => { const sp = spotFor(q, sim, false, null, null, true), k = kindOf(q);
        if ((sp.moved === "floor" && k !== "floor" && k !== "rug") || (k === "surface" && !tableKnown())) { noRoom.push(q.handle); return; }
        if (mapOf() && mapOf().foto && (sp.full || (/^(rug|window)$/.test(k) && [...base, ...fit.map((f) => ({ h: f.handle }))].some((o) => kindOf(RQ.byHandle(o.h)) === k)))) return; /* the customer's photo: only what has a place of its own in it */
        if (/lampa/.test(q.handle) && fit.some((f) => /lampa/.test(f.handle))) return; // one lamp in a set, not two on one small table (studio3 review minor 8)
        if (!mapOf() && k !== "floor" && fit.some((f) => kindOf(f) === k)) return; // your own photo: one print, one rug, one curtain (not two posters leaning side by side)
        if (mapOf() && sim.filter((o) => Math.abs(o.x - sp.x) < 9 && Math.abs(o.y - sp.y) < 8).length >= 2) { crowd.push(q); return; } /* a sample room: not a third thing in the same corner, the set spreads over the room (evaluation 27 nov) */
        sim.push({ h: q.handle, x: sp.x, y: sp.y, w: sp.w, ...(sp.moved ? { on: sp.moved } : {}) }); fit.push(q); });
      crowd.forEach((q) => { if (fit.length < 3) fit.push(q); });
      // a room of table things (a kitchen) in your own photo: one of them comes in on the floor in front, to be dragged to the
      // table; once the room knows where the table is, "Ställ dem på bordet" brings the others there (never at a guessed height)
      if (!mapOf() && !tableKnown() && fit.length < 2 && noRoom.length) { const q = RQ.byHandle(noRoom.shift()); fit.unshift(q); }
      const items = [], left = []; let sum = 0;
      fit.forEach((q) => { if (!budget || sum + q.price <= budget) { items.push({ h: q.handle, v: 0 }); sum += q.price; } else left.push(q.handle); });
      return { items, left, noRoom, total: sum, fullTotal: fit.reduce((s, q) => s + q.price, 0), min: fit.length ? Math.min(...fit.map((q) => q.price)) : 0, count: fit.length, style: RQ.STYLES[style] ? style : null }; },
    /* a set handed to your own photo starts calm (studio3 review N1): at most three, the ones that stand well on their own
       first (floor, rug, curtain, then a print); a thing for a table only when the room knows a table (table: left out, said);
       the rest waits (later), one tap away. A sample room takes the whole set. */
    calmSet(items) { const its = items.filter((it) => itemOf(it)); if (mapOf()) { const no = (it) => lacks(itemOf(it)); return { put: lampFirst(its.filter((it) => !no(it))), table: [], later: its.filter(no).map((it) => it.h) }; } /* a lamp gets the table before a candlestick or a vase (QA) */
      const rank = { floor: 0, rug: 1, window: 2, wall: 3, throw: 4, cushion: 4, bedding: 5, surface: 6 }, k = (it) => kindOf(itemOf(it));
      const table = tableKnown() ? [] : its.filter((it) => k(it) === "surface").map((it) => it.h), ok = its.filter((it) => !table.includes(it.h)).sort((a, b) => (rank[k(a)] ?? 9) - (rank[k(b)] ?? 9));
      if (!ok.length && table.length) ok.push(its.find((it) => it.h === table.shift())); // only table things: one stands in front, to be dragged to the table
      return { put: ok.slice(0, 3), table, later: ok.slice(3).map((it) => it.h) }; },
    tableKnown: () => tableKnown(),
    /* a table thing that ended up on the open floor because no table had room (a sample room's last resort) */
    homeless: (it) => { const q = itemOf(it); return !!(q && it.on === "floor" && !["floor", "rug"].includes(kindOf(q))); },
    ordered() { return orderOf(R.scene()); },
    /* a sample room with these things placed in it, the way Mitt rum would place them: for the look pictures.
       layer = the things, to lie over the photo (in % of the photo); spots = where each one stands, for its dot */
    compose(id, handles) {
      const M = MAPS[id], ar = 1600 / 893; if (!M) return null; // every sample photo is 1600 x 893
      const list = [];
      lampFirst(handles.map((x) => { const [h, v] = String(x).split("::"); return { h, v: +v || 0 }; })).forEach(({ h, v }) => { if (!RQ.byHandle(h)) return; const p = itemOf({ h, v }); const sp = spotFor(p, list, true, M); list.push({ h, ...(v ? { v } : {}), x: sp.x, y: sp.y, w: sp.w, ...(sp.sy && sp.sy !== 1 ? { sy: sp.sy } : {}), ...(sp.moved ? { on: sp.moved } : {}) }); });
      if (!list.length) return null;
      return inMap(M, () => { const items = layers(orderOf(list), (it, i) => { const p = itemOf(it), r = meta(p)[2];
        return `<div class="rm-item k-${kindOf(p)}" style="left:${it.x}%;top:${it.y}%;width:${it.w}%;z-index:${i + 1}"><img src="${cutIn(p)}" alt="" decoding="async" style="${it.sy ? `aspect-ratio:1 / ${(r * it.sy).toFixed(3)};` : ""}"></div>`; });
      const hOf = (it) => it.w * meta(itemOf(it))[2] * (it.sy || 1) * ar; // height in % of the photo's height
      // each dot on its own thing: the middle of it, a lamp's dot on its body, and never on something standing in front of it.
      // [h, x, y, own, top, bottom, width] in % of the photo; a thing too small to carry a dot gets it on its top edge (hotspots.layout)
      const ord = orderOf(list), rect = (it) => { const h = hOf(it); return [it.x - it.w / 2, it.y - h, it.x + it.w / 2, it.y]; };
      const spots = list.map((it) => { const [l, t, r, bt] = rect(it), h = bt - t, front = ord.slice(ord.indexOf(it) + 1).map(rect);
        const tries = [[it.x, bt - h * (/lampa/.test(it.h) ? 0.3 : 0.5)], [l + (r - l) * 0.8, t + h * 0.5], [l + (r - l) * 0.2, t + h * 0.5], [it.x, t + h * 0.22]];
        const [x, y] = tries.find(([x, y]) => !front.some((f) => x > f[0] && x < f[2] && y > f[1] && y < f[3])) || tries[0];
        return [it.h, +x.toFixed(1), +y.toFixed(1), true, +t.toFixed(1), +bt.toFixed(1), it.w]; });
      const box = [Math.min(...list.map((it) => it.x - it.w / 2)), Math.min(...list.map((it) => it.y - hOf(it))), Math.max(...list.map((it) => it.x + it.w / 2)), Math.max(...list.map((it) => it.y))];
      return { box, layer: `<div class="rc-layer" aria-hidden="true"><div class="rc-box"><div class="rm-items">${items}</div></div></div>`, spots }; });
    },
    /* how well the things in the room go together (style and colour), with one piece of advice */
    harmony() {
      const ps = R.scene().map((it) => itemOf(it)); if (ps.length < 2) return null;
      let sum = 0, n = 0;
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        const shared = ps[i].styles.filter((x) => ps[j].styles.includes(x)).length;
        const td = Math.min(...ps[i].tone.flatMap((a) => ps[j].tone.map((b) => { const A = hex2rgb(a), B = hex2rgb(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); })));
        sum += Math.min(1, shared / 2) * 0.6 + Math.max(0, 1 - td / 160) * 0.4; n++;
      }
      const raw = (sum / n) * 100, score = Math.round(clamp((raw - 45) * 1.9, 4, 100)); // 45 = clearly mixed, 97 = made for each other
      const word = score >= 72 ? "Samspelt" : score >= 40 ? "Hänger ihop" : "Spretigt";
      const top = Object.keys(RQ.STYLES).map((k) => [k, ps.filter((p) => p.styles.includes(k)).length]).sort((a, b) => b[1] - a[1])[0][0];
      let tip = `Lutar mot ${RQ.STYLES[top].name.toLowerCase()} stil.`;
      if (!ps.some((p) => p.cat === "belysning-atmosfar")) tip += " Lägg gärna till en lampa. Ljuset får allt annat att synas.";
      else if (!ps.some((p) => /lin|ull/.test(S.norm(p.material)))) tip += " En textil i lin eller ull gör helheten mjukare.";
      else if (score < 40) tip += " Färgerna drar åt olika håll. Byt en sak mot något i samma ton som resten.";
      else if (score >= 72) tip += " Färgerna och stilarna går fint ihop.";
      return { score, word, tip };
    },
    /* the room in words: its light and colours, what suits it and one tip */
    read() {
      if (!room || !room.pal) return null;
      const l = room.light ?? 0.6, w = room.warm ?? 0;
      const bright = l > 0.62 ? "Ljust" : l > 0.42 ? "Mellanljust" : "Mörkt", temp = w > 0.06 ? "varma" : w < -0.02 ? "svala" : "neutrala";
      const mats = w > 0.1 && l < 0.6 ? "Ull, terrakotta och mörkare trä" : w > 0.05 ? "Trä, lin och keramik" : l > 0.6 ? "Ljust trä, lin och opalglas" : "Ek, ull och keramik";
      const tip = l < 0.45 ? "Rummet är ganska mörkt. Lampor med opal- eller textilskärm lyfter det." : w < -0.02 ? "Färgerna är svala. Trä, ull eller terrakotta ger värme utan att du behöver måla om."
        : l > 0.65 ? "Ljust och lugnt. En mörkare detalj ger rummet djup." : "Upprepa en av rummets färger i en textil eller kruka, så hänger allt ihop.";
      return { pal: room.pal.slice(0, 5).map((x) => x.hex), text: `${bright} rum med ${temp} färger. ${mats} passar.`, tip };
    },
    /* rule-based suggestions: the room's type and colours, one product per category */
    suggest(n = 4) {
      const have = new Set(R.scene().map((it) => it.h)), cats = new Set(R.scene().map((it) => itemOf(it).cat));
      // a sample photo already shows some things (the shop's dots in it): a second pump or box beside them comes last,
      // and only so that Inred åt mig always gives at least two things
      const shown = new Set(((room && room.sample && RQ.HOTSPOTS && RQ.HOTSPOTS[room.map]) || { spots: [] }).spots.map((x) => x[0]));
      const shy = { window: 14, bedding: room && room.type === "sovrum" ? 4 : 30 }; // kinds that are harder to make look right come later
      const all = RQ.PRODUCTS.filter((p) => !have.has(p.handle) && (!room || !room.type || p.rooms.includes(room.type)))
        .map((p) => ({ p, s: (match(p) || 70) + (p.featured ? 4 : 0) - (shy[kindOf(p)] || 0) })).sort((a, b) => b.s - a.s);
      const pool = all.filter((x) => !shown.has(x.p.handle)), more = all.filter((x) => shown.has(x.p.handle));
      if (pool.length < 2) pool.push(...more.slice(0, 2 - pool.length));
      const out = [];
      for (const { p } of pool) { if (out.length >= n) break; if (cats.has(p.cat)) continue; cats.add(p.cat); out.push(p); }
      for (const { p } of pool) { if (out.length >= n) break; if (!out.includes(p)) out.push(p); }
      return out;
    },
    thumb: () => (room ? `<img src="${R.url()}" alt="">` : ""),
  });

  /* ---------------------------------------------------------------- setup sheet: take or choose the photo
     The sample rooms are free to try. Your own photo needs an account: the sheet asks you to sign in first and
     remembers the step you were on, what you were about to put in the room and the photo if you had already picked
     one, so you come back to the same step with everything still chosen (resumeGate below).
     Any photo goes: JPG, PNG, WebP and iPhone's HEIC/HEIF (a decoder is fetched only when such a file is chosen),
     turned the right way up, trimmed to a useful shape and kept at most 1600 px on the long side. */
  const TYPES = [["vardagsrum", "Vardagsrum"], ["sovrum", "Sovrum"], ["kok", "Kök"], ["badrum", "Badrum"], ["hall", "Hall"], ["hemmakontor", "Hemmakontor"], ["uteliv", "Uteliv"]];
  const LEAD = "Ta en bild av rummet du vill inreda. Sedan pekar du ut var sakerna ska stå.";
  const sheet = document.createElement("div");
  sheet.className = "sheet roomsheet"; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-labelledby", "roomSheetTitle");
  sheet.innerHTML = `<div class="sheet-scrim" data-sheet-close></div><div class="sheet-card"><span class="sheet-grip" aria-hidden="true"></span>
    <button class="iconbtn sheet-x" type="button" data-sheet-close aria-label="Stäng"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <h2 id="roomSheetTitle" tabindex="-1">Lägg in ditt rum</h2>
    <p class="lead" id="roomSheetLead">${LEAD}</p>
    <div class="sheet-main">
      <div class="sheet-acts">
        <label class="btn cam"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>Ta en bild<input type="file" accept="image/*" capture="environment" class="sr" data-room-file></label>
        <label class="btn ghost"><svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M4 16l5-5 4 4 3-3 4 4"/></svg>Välj en bild<input type="file" accept="image/*,.heic,.heif" class="sr" data-room-file></label>
      </div>
      <p class="small sheet-tip" data-tip-touch>Ställ dig i dörröppningen och ta bilden i dagsljus, gärna på bredden så att hela rummet kommer med.</p>
      <p class="small sheet-tip" data-tip-desk hidden>Du kan också dra hit en bild eller klistra in den. Bäst blir en bild i dagsljus där hela rummet syns.</p>
    </div>
    <div class="sheet-check" hidden><img class="sheet-shot" alt="Bilden du valde"><div class="sheet-two"><button type="button" class="btn" data-check-use>Använd ändå</button><button type="button" class="btn ghost" data-check-other>Välj en annan</button></div></div>
    <p class="sheet-err" role="alert" hidden></p>
    <h3 data-samples-h>Eller prova med ett exempelrum</h3>
    <div class="sheet-samples">${RQ.SAMPLE_ROOMS.map((r) => `<button type="button" data-room-sample="${r.img}" data-type="${r.id}"><img data-src="${r.img.replace("-1600", "-600")}" alt="" loading="lazy" width="600" height="335"><span>${esc(r.name)}</span></button>`).join("")}</div>
    <h3 data-room-type-h>Vilket rum är det?</h3>
    <div class="chips" data-room-type>${TYPES.map(([id, n]) => `<button type="button" class="chip" data-v="${id}" aria-pressed="false">${n}</button>`).join("")}</div>
    <p class="small sheet-priv"><svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="10" rx="1.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>Bilden sparas bara i din webbläsare. Den skickas till oss först om du själv väljer att skapa en AI-bild.</p>
    <div class="sheet-busy" hidden><span class="spin"></span>Läser in bilden</div>
  </div>`;
  document.body.appendChild(sheet);
  let after = null, chosenType = null, back = null, held = null; // held: the photo that waits for "Använd ändå"
  const busy = (on, t) => { const b = $(".sheet-busy", sheet); b.hidden = !on; if (on) b.lastChild.textContent = t || "Läser in bilden"; };
  const fail = (msg) => { const e = $(".sheet-err", sheet); e.textContent = msg || ""; e.hidden = !msg; if (msg) $(".sheet-card", sheet).scrollTop = 0; };
  /* what the sheet shows: "main" (take or choose) or "check" (the photo is dark or small) */
  const mode = (m, t) => { sheet.dataset.mode = m;
    $(".sheet-main", sheet).hidden = m !== "main"; $(".sheet-check", sheet).hidden = m !== "check";
    $("#roomSheetTitle", sheet).textContent = t ? t[0] : room ? "Byt rum" : "Lägg in ditt rum";
    $("#roomSheetLead", sheet).textContent = t ? t[1] : LEAD;
    $(".sheet-card", sheet).scrollTop = 0; };
  /* founder 22 dec: your own photo needs no account (it stays in this browser); signing in comes with the AI picture.
     then: what happens once the room is in. The camera button is for phones; on a computer "Välj en bild" is the one main button */
  const syncPick = () => { const touch = matchMedia("(pointer:coarse)").matches;
    $(".sheet-acts .cam", sheet).hidden = !touch;
    $("[data-tip-touch]", sheet).hidden = !touch; $("[data-tip-desk]", sheet).hidden = touch;
    $$(".sheet-acts .btn:not(.cam)", sheet).forEach((b) => b.classList.toggle("ghost", touch)); };
  R.openSetup = (then) => {
    after = then || null; back = document.activeElement; held = null;
    chosenType = room && !room.sample ? room.type : null; // a sample room's type does not follow to your own photo
    $$("[data-room-type] [data-v]", sheet).forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === chosenType));
    const own = !!(room && !room.sample); $("[data-room-type-h]", sheet).hidden = !own; $("[data-room-type]", sheet).hidden = !own; // the room type is asked about a photo you have, not before (a new photo is asked in the editor)
    syncPick(); $$("img[data-src]", sheet).forEach((im) => { im.src = im.dataset.src; im.removeAttribute("data-src"); }); /* the sample rooms load now (audit 3 dec: not on every page) */
    fail(""); busy(false); mode("main"); sheet.classList.add("open"); document.documentElement.style.overflow = "hidden";
    setTimeout(() => $(".sheet-x", sheet).focus(), 60);
  };
  const close = () => { sheet.classList.remove("open"); document.documentElement.style.overflow = ""; held = null; if (back && back.focus) back.focus({ preventScroll: true }); };
  R.closeSetup = close;
  const done = async (img, meta) => {
    busy(true, meta.sample ? "" : "Letar upp golv, väggar och bord"); fail("");
    const ok = await R.saveImage(img, { ...meta, type: chosenType || meta.type || null });
    busy(false); if (!ok) { fail("Bilden gick inte att spara. Försök igen."); return; }
    close();
    const cb = after; after = null;
    if (cb) cb();
    else if (/^(mitt-rum|studio(-rum|-analys|-kombinera)?$)/.test((RQ.currentRoute && RQ.currentRoute()) || "")) { RQ.router(); scrollTo(0, 0); if ((room.sample ? R.scene().length : !R.scene().length) && R.way() !== "place") RQ.toast(room.sample ? "Klart. Här är exempelrummet." : R.seen() ? `Klart. Vi ser ${R.seen()} i ditt rum.` : "Klart. Här är ditt rum."); /* svep2: an empty sample room says it itself; Placera och skapa says it in its own first step (a toast there sat on Skapa bilden) */ } // the editor is drawn with the new photo
    else RQ.toast('Klart. Ditt rum är inlagt. <a href="#mitt-rum">Öppna Mitt rum</a>');
  };

  /* ---- reading a photo */
  const isHeic = (f) => /hei[cf]/i.test(f.type || "") || /\.(heic|heif)$/i.test(f.name || "");
  let heicLib = null; // iPhone photos on a browser that cannot open them: a decoder (heic2any, MIT) fetched the first time one is chosen
  document.addEventListener("load", (e) => { const t = e.target; if (t.matches && t.matches("img[data-tall]") && t.naturalHeight > t.naturalWidth * 1.8) t.classList.add("tall"); }, true);
  const loadHeic = () => heicLib || (heicLib = new Promise((ok, bad) => { const s = document.createElement("script"); s.src = "assets/vendor/heic2any.js"; s.onload = () => (window.heic2any ? ok(window.heic2any) : bad()); s.onerror = () => { heicLib = null; bad(); }; document.head.appendChild(s); }));
  const loadImg = (blob) => new Promise((ok, bad) => { const u = URL.createObjectURL(blob), im = new Image(); im.decoding = "async"; im.onload = () => { ok(im); setTimeout(() => URL.revokeObjectURL(u), 4000); }; im.onerror = () => { URL.revokeObjectURL(u); bad(new Error("decode")); }; im.src = u; });
  /* the camera's own note of which way is up (EXIF orientation 1–8), read from the start of a JPEG */
  const exifTurn = async (f) => { try {
      const v = new DataView(await f.slice(0, 131072).arrayBuffer()); if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return 1; let o = 2;
      while (o + 10 < v.byteLength) { const m = v.getUint16(o);
        if (m === 0xffe1 && v.getUint32(o + 4) === 0x45786966) { const t = o + 10, le = v.getUint16(t) === 0x4949, d = t + v.getUint32(t + 4, le), n = v.getUint16(d, le);
          for (let i = 0; i < n; i++) { const e = d + 2 + i * 12; if (v.getUint16(e, le) === 0x0112) return v.getUint16(e + 8, le) || 1; } return 1; }
        if ((m & 0xff00) !== 0xff00 || m === 0xffda) return 1; o += 2 + v.getUint16(o + 2); }
    } catch (e) {} return 1; };
  // browsers that know CSS image-orientation already show and draw photos the right way up; older ones get turned here
  const turnsByItself = () => !!(window.CSS && CSS.supports && CSS.supports("image-orientation", "from-image"));
  const upright = (im, o) => { const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, k = Math.min(1, 3200 / Math.max(w, h)), W = Math.round(w * k), H = Math.round(h * k), side = o > 4;
    const cv = document.createElement("canvas"); cv.width = side ? H : W; cv.height = side ? W : H; const cx = cv.getContext("2d");
    const T = { 2: [-1, 0, 0, 1, W, 0], 3: [-1, 0, 0, -1, W, H], 4: [1, 0, 0, -1, 0, H], 5: [0, 1, 1, 0, 0, 0], 6: [0, 1, -1, 0, H, 0], 7: [0, -1, -1, 0, H, W], 8: [0, -1, 1, 0, 0, W] }[o];
    if (T) cx.setTransform(...T); RQ.draw(cx, im, 0, 0, W, H); return cv; };
  const readPhoto = async (f) => {
    let im = null; try { im = await loadImg(f); } catch (e) {}
    // the browser cannot open it: only a real HEIC/HEIF file (it says "ftyp" near its start) fetches the decoder
    if (!im && isHeic(f) && new TextDecoder().decode(await f.slice(4, 8).arrayBuffer()) === "ftyp") { const dec = await loadHeic(); const out = await dec({ blob: f, toType: "image/jpeg", quality: 0.92 }); im = await loadImg(Array.isArray(out) ? out[0] : out); }
    if (!im) throw new Error("decode");
    const o = !isHeic(f) && !turnsByItself() ? await exifTurn(f) : 1;
    const cv = upright(im, o), long = Math.max(im.naturalWidth, im.naturalHeight), a = analyse(cv), q = sharpness(cv), r = Math.max(cv.width, cv.height) / Math.max(1, Math.min(cv.width, cv.height));
    return { cv, small: long < 800, dark: a.light < 0.3, bright: q.clip > 0.3, blurry: q.edge < 5.5 && q.edge > 0.8 && q.sd > 25 && a.light >= 0.3, wide: r > 2.2 };
  };
  R.readPhoto = readPhoto; /* Skapa fritt reads its photos the same way */
  /* founder 29 nov (Lovable's checks): a blurry photo (little fine detail: the mean difference between neighbouring points of a
     small grey copy) and a washed-out one (a third of it pure white). Friendly words, never a stop: the photo can still be used */
  const sharpness = (cv) => { try { const W = 240, H = Math.max(1, Math.round(W * cv.height / cv.width)), c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d", { willReadFrequently: true }); RQ.draw(x, cv, 0, 0, W, H);
      const d = x.getImageData(0, 0, W, H).data, g = new Float32Array(W * H); let clip = 0; for (let i = 0, k = 0; i < d.length; i += 4, k++) { g[k] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; if (g[k] > 250) clip++; }
      let e = 0, n = 0; for (let y = 1; y < H - 1; y++) for (let xx = 1; xx < W - 1; xx++) { const k = y * W + xx; e += Math.abs(4 * g[k] - g[k - 1] - g[k + 1] - g[k - W] - g[k + W]); n++; }
      let m = 0; for (let k = 0; k < g.length; k++) m += g[k]; m /= g.length; let va = 0; for (let k = 0; k < g.length; k++) va += (g[k] - m) * (g[k] - m);
      return { edge: n ? e / n : 99, clip: clip / (W * H), sd: Math.sqrt(va / g.length) }; } catch (er) { return { edge: 99, clip: 0, sd: 0 }; } }; /* sd: a blurred room keeps its light and dark areas; a plain, even picture (or a flat drawing, almost no detail at all) is not called blurry */
  const shot = (cv) => { const k = Math.min(1, 640 / Math.max(cv.width, cv.height)), c = document.createElement("canvas"); c.width = Math.round(cv.width * k); c.height = Math.round(cv.height * k); RQ.draw(c.getContext("2d"), cv, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.8); };
  /* a picture is in: a dark or small one gets a friendly word first, then it becomes the room */
  const takeFile = async (f) => {
    if (!f) return;
    if (!/^image\//.test(f.type) && !isHeic(f)) { fail("Det där är ingen bild. Välj ett foto, till exempel JPG, PNG eller HEIC."); return; }
    busy(true); fail(""); let ph;
    try { ph = await readPhoto(f); }
    catch (e) { busy(false); fail(isHeic(f) ? "Den här HEIC-bilden gick inte att läsa. Spara den som JPG eller ta en ny bild här." : "Bilden gick inte att läsa. Prova en JPG eller PNG."); return; }
    busy(false);
    if (ph.dark || ph.small || ph.bright || ph.blurry || ph.wide) { held = ph; $(".sheet-check .sheet-shot", sheet).src = shot(ph.cv);
      const ws = [ph.dark && "mörk", ph.bright && "ljus, med vita partier", ph.blurry && "suddig", ph.small && "liten"].filter(Boolean);
      const say = ws.length ? [`Bilden är ganska ${ws.length > 1 ? ws.slice(0, -1).join(", ") + " och " + ws[ws.length - 1] : ws[0]}.`, ph.blurry ? "Håll telefonen stilla och ta bilden i dagsljus, så blir rummet skarpare." : ph.bright ? "Ta bilden med ryggen mot fönstret, så syns rummet bättre." : ph.dark ? "Ett ljusare foto ger en mer verklighetstrogen bild." : "En större bild ger ett skarpare rum."] : [];
      if (ph.wide) { if (say.length) say[1] += " Den är också väldigt bred, så kanterna kommer inte med."; else say.push("Bilden är väldigt bred.", "Kanterna kommer inte med. Ta bilden på bredden utan panoramaläge, så får hela rummet plats."); }
      mode("check", say);
      setTimeout(() => $("#roomSheetTitle", sheet).focus({ preventScroll: true }), 60); return; }
    use(ph);
  };
  const use = (ph) => { held = null; done(ph.cv, { name: "Mitt rum" }); };

  sheet.addEventListener("click", (e) => {
    if (e.target.closest("[data-sheet-close]")) return close();
    if (e.target.closest("[data-check-use]")) { if (held) use(held); return; }
    if (e.target.closest("[data-check-other]")) { held = null; mode("main"); const inp = $(".sheet-acts label:not(.cam) input", sheet); inp.click(); return; }
    const t = e.target.closest("[data-room-type] [data-v]"); if (t) { chosenType = chosenType === t.dataset.v ? null : t.dataset.v; $$("[data-room-type] [data-v]", sheet).forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === chosenType)); if (room) R.setType(chosenType); return; }
    const s = e.target.closest("[data-room-sample]"); if (s) { busy(true); const im = new Image(); im.onload = () => done(im, { sample: true, map: s.dataset.type, type: s.dataset.type, name: $("span", s).textContent, src: s.dataset.roomSample }); im.onerror = () => { busy(false); fail("Exempelrummet gick inte att hämta. Kontrollera uppkopplingen och försök igen."); }; im.src = s.dataset.roomSample; }
  });
  /* the reading starts to load when you reach for the camera or the album, so it is ready when the photo comes */
  $$("[data-room-file]", sheet).forEach((inp) => inp.addEventListener("click", () => { if (RQ.loadTools) RQ.loadTools().then(() => RQ.syn && RQ.syn.warm()).catch(() => {}); }));
  $$("[data-room-file]", sheet).forEach((inp) => inp.addEventListener("change", () => { const f = inp.files[0]; inp.value = ""; takeFile(f); }));
  // on a computer: drop a picture on the sheet, or paste one
  const card0 = $(".sheet-card", sheet);
  ["dragenter", "dragover"].forEach((ev) => card0.addEventListener(ev, (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); card0.classList.add("drop"); } }));
  ["dragleave", "drop"].forEach((ev) => card0.addEventListener(ev, (e) => { if (ev === "dragleave" && card0.contains(e.relatedTarget)) return; card0.classList.remove("drop"); }));
  card0.addEventListener("drop", (e) => { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); takeFile(e.dataTransfer.files[0]); });
  document.addEventListener("paste", (e) => { if (!sheet.classList.contains("open") || !e.clipboardData) return; const f = [...e.clipboardData.files].find((x) => /^image\//.test(x.type) || isHeic(x)); if (f) { e.preventDefault(); takeFile(f); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && sheet.classList.contains("open")) { e.stopImmediatePropagation(); close(); } }, true);
  // swipe the sheet down to close it on phones
  (() => { const card = $(".sheet-card", sheet); let y0 = null, dy = 0;
    card.addEventListener("touchstart", (e) => { if (card.scrollTop > 0) return; y0 = e.touches[0].clientY; dy = 0; }, { passive: true });
    card.addEventListener("touchmove", (e) => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); card.style.transform = `translateY(${dy}px)`; }, { passive: true });
    card.addEventListener("touchend", () => { if (y0 == null) return; card.style.transform = ""; if (dy > 110) close(); y0 = null; });
  })();


  /* ---------------------------------------------------------------- one way in from anywhere (Mitt rum, Svep, the stylist, looks, moodboards)
     RQ.room.openWith({ room: "vardagsrum" | null, own: false, items: [{ h, v }], style, budget, project, swap })
     - own: your own photo (the one in this browser, or the sheet when there is none);
     - room: a sample room of that type (free); null keeps the room you have, or the living room;
     - a project whose saved scene belongs to this photo gets that scene back exactly; otherwise the things are placed
       by the editor's rules (mapped spots in a sample room, the tidy floor row in an own photo; never in mid-air);
     - swap: open with Byt on that thing (from the AI picture: "Prova en annan färg", "Byt produkt").
     - room null and no project: the room you have, but a sample room where most of the things do not belong is swapped for
       the sample room they do belong in (a moodboard of bathroom things opens the bathroom);
     - own with a room (or a project's type): your photo gets that kind of room, so the editor does not ask again; the style
       goes to Inred åt mig;
     - the things are placed as a proposal (Inred åt mig replaces them); a table thing with no free table is left out, and
       RQ.room.leftOut() names what was left out (the editor says it too). Your own photo starts calm: at most three things,
       the rest one tap away ("Lägg in resten"), and a thing for a table only once the room knows a table;
     - add: true with a project whose saved scene belongs here: the saved scene comes back AND the things are put in beside
       it (by the same rules), instead of being left out;
     - title: where the set comes from, shown as the heading of the set in the editor ("Från din moodboard");
     - own with a room (or a project's type) sets the type on a new photo by itself.
     Resolves true when Mitt rum is open with the things in it (false when it waits for the sheet). */
  const projOf = (id) => (id && RQ.hem && RQ.hem.room ? RQ.hem.room(id) : null);
  const keyNow = () => (RQ.ai && RQ.ai.projectKey ? RQ.ai.projectKey() : room && room.at);
  const putIn = (items, pr, add) => R.group(() => {
    const mine = pr && ((pr.pkey && pr.pkey === keyNow()) || (room && room.sample && pr.sceneMap && pr.sceneMap === room.map)); // the room's own photo, or the same sample room
    const keep = mine && Array.isArray(pr.scene) ? pr.scene.filter((it) => it && itemOf(it) && isFinite(it.x) && isFinite(it.y) && it.w > 0) : null;
    if (keep && keep.length) { R.saveScene(keep); R._leftOut = []; R._later = [];
      // add: true puts the things handed over beside the saved scene (by the editor's rules) instead of leaving them out
      if (add) { const plan = R.calmSet(items.filter((it) => !keep.some((k) => k.h === it.h))); plan.put.forEach((it) => R.add(it.h, true, it.v || 0)); const list = R.scene(), out = [...plan.table, ...list.filter((it) => R.homeless(it) && !keep.some((k) => k.h === it.h)).map((it) => it.h)];
        R._leftOut = out; R._later = plan.later; R.saveScene(list.filter((it) => !out.includes(it.h))); }
      return R.scene().length; }
    // a set handed over (Svep, a proposal, a moodboard) is a proposal: Inred åt mig replaces it instead of stacking a second one.
    // The editor's surface rules hold for all of it: a table thing with no free table is left out and said, never put on the open floor
    R.saveScene([]); const plan = R.calmSet(items); plan.put.forEach((it) => R.add(it.h, true, it.v || 0));
    const list = R.scene(), out = [...plan.table, ...list.filter((it) => R.homeless(it)).map((it) => it.h)]; R._leftOut = out; R._later = plan.later; R._whole = !mapOf() ? Date.now() : 0;
    R.saveScene(list.filter((it) => !out.includes(it.h)).map((it) => ({ ...it, sg: true }))); return list.length - out.length; });
  /* the sample room whose kind of room most of these things belong to (a moodboard of bathroom things: the bathroom) */
  const roomFor = (its) => { const n = {}; its.forEach((it) => { const q = itemOf(it); (q ? q.rooms : []).forEach((r, i) => { n[r] = (n[r] || 0) + (i ? 1 : 2); }); });
    return RQ.SAMPLE_ROOMS.filter((x) => n[x.id]).sort((a, b) => n[b.id] - n[a.id])[0] || null; };
  const goRoom = (swap) => { if (swap) RQ.ss.set("rumiq-room-swap", swap); const here = (RQ.currentRoute && RQ.currentRoute()) || ""; if (here === "mitt-rum") { RQ.router(); scrollTo(0, 0); } else if (RQ.go) RQ.go("mitt-rum"); else location.hash = "#mitt-rum"; };
  // every way in leads to Placera och skapa; Byt from the AI picture to the editor
  R.openWith = async (o = {}) => { R.setWay(o && o.swap ? "edit" : "place"); R._going = true; try { return await openWith0(o); } finally { setTimeout(() => { R._going = false; }, 0); } };
  const openWith0 = async ({ room: type = null, own = false, items = [], style = null, budget = null, project = null, swap = null, add = false, title = null } = {}) => {
    R._from = title ? String(title).slice(0, 60) : null; // the editor names where the set came from ("Från din moodboard")
    const its = (items || []).map((it) => (typeof it === "string" ? { h: it, v: 0 } : { h: it.h, v: +it.v || 0 })).filter((it) => itemOf(it)).slice(0, 16);
    const pr = projOf(project); if (RQ.hem && RQ.hem.setActive && (project || RQ.hem.activeId())) RQ.hem.setActive(project || null); // the room Mitt rum shows is the active one (none when it is not one of yours)
    R._want = { style: RQ.STYLES[style] ? style : null, budget: budget > 0 ? +budget : null }; // Inred åt mig starts from the same style and budget
    document.dispatchEvent(new CustomEvent("rq-hem-go"));
    // your own photo: the kind of room you said (Mitt rum's "Hall") is used, so the editor does not ask again (studio2 review M5)
    const kind = RQ.roomById && RQ.roomById(type || (pr && pr.type)) ? type || pr.type : null, typed = () => { if (kind && R.openType()) R.setType(kind); };
    if (own) {
      if (room && !room.sample) { typed(); putIn(its, pr, add); goRoom(swap); return true; }
      R.openSetup(() => { typed(); putIn(its, pr, add); if (pr && RQ.hem.patch) RQ.hem.patch(pr.id, { pkey: keyNow() }); goRoom(swap); }); return false; // the sheet first
    }
    const same = pr && pr.pkey && room && pr.pkey === keyNow();
    // no room named: the room you have, unless it is a sample room where these things do not belong; then the sample room they do belong in
    const fits = (r) => its.length && its.filter((it) => itemOf(it).rooms.includes(r)).length * 2 >= its.length;
    const guess = !type && !pr && its.length && !(room && !room.sample) && !(room && room.sample && fits(room.type || room.map)) ? roomFor(its) : null;
    const want = RQ.SAMPLE_ROOMS.find((x) => x.id === (type || (pr && pr.type))) || guess || null;
    if (!same && (want || !room) && !(room && room.sample && want && room.map === want.id)) {
      const sm = want || RQ.SAMPLE_ROOMS[0], im = new Image();
      const ok = await new Promise((res) => { im.onload = () => res(true); im.onerror = () => res(false); im.src = sm.img; });
      if (!ok || !(await R.saveImage(im, { sample: true, map: sm.id, type: sm.id, name: sm.name, src: sm.img }))) { RQ.toast("Rummet gick inte att öppna. Försök igen."); return false; }
    }
    // the project gets the key of the photo now open as well (a sample room loaded again has a new key): otherwise Mitt rum does
    // not recognise its own room at the next change and makes a second one, "Vardagsrum 2" (device review X3)
    putIn(its, pr, add); if (pr && room && RQ.hem.patch) RQ.hem.patch(pr.id, room.sample ? { sceneMap: room.map, pkey: keyNow() } : { pkey: keyNow() }); goRoom(swap); return true;
  };
  /* from the AI picture ("Prova en annan färg", "Byt produkt"): Mitt rum with Byt open on that thing; colour: true opens it at
     the colours. Answers false when the thing is not in the room. */
  R.leftOut = () => (R._leftOut || []).slice();
  /* for the tests: the sample rooms' maps and what a thing is */
  R._maps = MAPS; R._kind = (p) => kindOf(p); R._base = (p) => BASE[p.handle] || null; R._ratio = (p) => meta(p)[2];
  /* which of these things the editor will really put in a room, by the same rules as openWith (device review R2), so a
     proposal offers only what fits and its count and total agree with the editor's:
       RQ.room.fits(items, roomType, { own: false }) -> { fit: [{ h, v }], out: [{ h, v }], later: [{ h, v }], count, total, outTotal }
     - items: [{ h, v }] or handles; roomType: a sample room's id ("vardagsrum" ...), or null for the room open now;
     - a sample room: each thing is placed as openWith places it; a thing for a table with no free table is out;
     - own: true (or roomType null while your own photo is open): your own photo's rules; things for a table are out until
       the room knows a table, and a set starts calm (at most three in; the rest is later: it fits, one tap away);
     - count and total are of fit (what the editor shows), outTotal of out. Pure: nothing is saved, nothing is drawn. */
  R.fits = (items, roomType = null, opt = {}) => {
    const seen = new Set(), its = (items || []).map((it) => (typeof it === "string" ? { h: it, v: 0 } : { h: it.h, v: +it.v || 0 })).filter((it) => itemOf(it) && !seen.has(it.h) && seen.add(it.h)).slice(0, 16); // one of each, at most 16 (as openWith)
    const ownNow = room && !room.sample, own = !!(opt && opt.own) || (!roomType && ownNow), sum = (l) => l.reduce((t, it) => t + itemOf(it).price, 0);
    let fit = [], out = [], later = [];
    if (own) { const plan = R.calmSet(its); out = its.filter((it) => plan.table.includes(it.h)); fit = plan.put.slice(); later = its.filter((it) => plan.later.includes(it.h)); }
    else { const M = MAPS[roomType || (room && room.map) || "vardagsrum"] || MAPS.vardagsrum, sim = [];
      lampFirst(its).forEach((it) => { const q = itemOf(it), k = kindOf(q), sp = spotFor(q, sim, true, M); /* in the editor's own order, so the two agree */
        if (sp.moved === "floor" && k !== "floor" && k !== "rug") { out.push(it); return; }
        sim.push({ h: it.h, x: sp.x, y: sp.y, w: sp.w, ...(sp.moved ? { on: sp.moved } : {}) }); fit.push(it); }); }
    return { fit, out, later, count: fit.length, total: sum(fit), outTotal: sum(out) }; };
  /* back from signing in with an openWith plan: the photo gets its room type, the things go in as from openWith */
  R._resume = (p) => { const pr = projOf(p.project); if (p.type && R.openType() && RQ.roomById(p.type)) R.setType(p.type);
    R._want = { style: p.style || null, budget: p.budget || null }; R._from = p.title || null; if (pr && RQ.hem.setActive) RQ.hem.setActive(pr.id);
    putIn((p.items || []).filter((it) => itemOf(it)), pr); if (pr && RQ.hem.patch) RQ.hem.patch(pr.id, { pkey: keyNow() }); goRoom(p.swap || null); };
  R.openSwap = (h, opt = {}) => { if (!room || !R.inScene(h)) return false; R.setWay("edit"); const c = !!(opt && opt.colour);
    if (R._swapLive && ((RQ.currentRoute && RQ.currentRoute()) || "") === "mitt-rum") { R._swapLive(h, c); return true; }
    goRoom(h + (c ? "|c" : "")); return true; };
  /* a small picture of one of your rooms with its things (Mitt rum's room cards): the room's own photo when it is the one in
     this browser, else its sample room; things where they stand (the saved scene) or placed by the editor's rules.
     Resolves a data URL, or null when the room's photo is not in this browser. */
  const snapCache = new Map();
  const imgOf = (src) => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
  const drawScene = async (bg, list, W, lf, calm, map) => { const H = Math.round(W * (bg.naturalHeight || bg.height) / (bg.naturalWidth || bg.width)), cv = document.createElement("canvas"); cv.width = W; cv.height = H; const cx0 = cv.getContext("2d"); RQ.draw(cx0, bg, 0, 0, W, H);
    const ord = map ? inMap(map, () => orderOf(list)) : orderOf(list), rugs = map ? inMap(map, () => rugsIn(ord)) : rugsIn(ord), job = rugs && !map ? findFloor() : null; if (job) await Promise.race([job, new Promise((r) => setTimeout(r, 4000))]);
    let floor = rugs ? await floorP(map ? inMap(map, floorKey) : floorKey()) : null; if (floor && (map ? inMap(map, () => wholeRugs(ord.slice(0, rugs))) : wholeRugs(ord.slice(0, rugs)))) floor = null;
    let cx = cx0, under = null; if (floor) { under = document.createElement("canvas"); under.width = W; under.height = H; cx = under.getContext("2d"); } /* the rugs first, on a sheet of their own, cut by the floor */
    for (let n = 0; n < ord.length; n++) { const it = ord[n], p = itemOf(it); let im; if (under && n === rugs) { cx.globalCompositeOperation = "destination-in"; cx.drawImage(floor, 0, 0, W, H); cx = cx0; cx.drawImage(under, 0, 0); under = null; } try { im = await imgOf(map ? inMap(map, () => cutIn(p)) : cutIn(p)); if (im.decode) await im.decode().catch(() => {}); } catch (e) { continue; }
      if (calm) await new Promise((r) => setTimeout(r, 0)); /* one thing per task: the page can answer a tap between them */
      const w = W * it.w / 100, h = w * im.naturalHeight / im.naturalWidth * (it.sy || 1), x = W * it.x / 100 - w / 2, y = H * it.y / 100 - h; let src = im; const tone = R.tint(it);
      if (tone) { const t = document.createElement("canvas"); t.width = Math.max(1, Math.round(w)); t.height = Math.max(1, Math.round(h)); const tx = t.getContext("2d"); RQ.draw(tx, im, 0, 0, t.width, t.height); tx.globalCompositeOperation = "color"; tx.fillStyle = tone; tx.fillRect(0, 0, t.width, t.height); tx.globalCompositeOperation = "destination-in"; RQ.draw(tx, im, 0, 0, t.width, t.height); src = t; }
      const k = kindOf(p), sf = surfOf(it); if (k !== "rug" && k !== "throw" && k !== "bedding" && sf !== "vagg") { /* a throw hangs and the linen lies on the bed: only a soft edge there; a soft contact shadow where it stands, so it rests on the surface instead of floating (review M5) */
        const r = w * (k === "throw" || k === "cushion" || k === "bedding" ? 0.42 : 0.5); cx.save(); cx.translate(x + w / 2, y + h - h * 0.015); cx.scale(1, 0.14); const g = cx.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, "rgba(30,24,18,.42)"); g.addColorStop(0.55, "rgba(30,24,18,.18)"); g.addColorStop(1, "rgba(30,24,18,0)"); cx.fillStyle = g; cx.beginPath(); cx.arc(0, 0, r, 0, Math.PI * 2); cx.fill(); cx.restore(); }
      cx.save(); cx.filter = lf(it.light || 100); if (k === "rug") { cx.shadowColor = "rgba(24,16,8,.38)"; cx.shadowBlur = Math.max(2, w * 0.008); cx.shadowOffsetY = Math.max(1, w * 0.003); } else { cx.shadowColor = sf === "vagg" ? "rgba(20,16,12,.28)" : "rgba(20,16,12,.18)"; cx.shadowBlur = Math.max(2, w * 0.03); cx.shadowOffsetY = sf === "vagg" ? Math.max(1, w * 0.015) : 0; cx.shadowOffsetX = sf === "vagg" ? Math.max(1, w * 0.01) : 0; } if (it.flip) { cx.translate(x + w, y); cx.scale(-1, 1); RQ.draw(cx, src, 0, 0, w, h); } else RQ.draw(cx, src, x, y, w, h); cx.restore(); }
    if (under) { cx.globalCompositeOperation = "destination-in"; cx.drawImage(floor, 0, 0, W, H); cx0.drawImage(under, 0, 0); }
    return cv; };
  /* Svep (v15.9): the room as it stands with one more thing placed the way "Prova i Mitt rum" would place it, nothing saved.
     null without a room. Cached per thing and scene, so flipping back and forth is instant. */
  const withCache = new Map();
  R.previewWith = async (h, W = 720) => { if (!room) return null; const p = RQ.byHandle(h); if (!p) return null;
    const base = R.scene().filter((it) => it.h !== h), key = `${h}|${keyNow() || ""}|${JSON.stringify(base.map((it) => [it.h, it.v || 0, it.x, it.y, it.w]))}|${W}`; if (withCache.has(key)) return withCache.get(key);
    const job = (async () => { const list = base.map((it) => ({ ...it })), sp = spotFor(p, list, false, null, null, true), at = { h, x: sp.x, y: sp.y, sy: sp.sy, on: sp.moved }, tw = setTrue(at) && at.w; sp.sy = at.sy;
      list.push({ h, x: sp.x, y: sp.y, w: tw || sp.w, ...(sp.row ? { row: true, on: sp.table ? "bord" : "golv" } : {}), ...(sp.sy && sp.sy !== 1 ? { sy: sp.sy } : {}), ...(sp.moved ? { on: sp.moved } : {}), flip: false, light: 100 });
      if (sp.row) spreadRows(list);
      const cv = await drawScene(await imgOf(R.url()), list.slice(-PLACE_MAX), W, lightFilter, true); return cv.toDataURL("image/jpeg", 0.82); })();
    withCache.set(key, job); if (withCache.size > 24) withCache.delete(withCache.keys().next().value); job.catch(() => withCache.delete(key)); return job; };
  R.picture = async (W, only) => { if (!room) return null; return drawScene(await imgOf(R.url()), only ? R.scene().filter((it) => only.includes(it.h)) : R.scene(), W, lightFilter); }; // the room as it stands, as a canvas
  R.snapshot = async (id, W = 900) => {
    const pr = projOf(id); if (!pr) return null; const key = `${id}|${W}|${pr.updated || pr.at || ""}`; if (snapCache.has(key)) return snapCache.get(key);
    const its = (RQ.hem.items(pr) || []).map((it) => ({ h: it.h, v: it.v || 0 })), here = room && pr.pkey && pr.pkey === keyNow();
    const job = (async () => {
      if (here) { const list = R.scene(); return list.length ? (await drawScene(await imgOf(R.url()), list, W, lightFilter)).toDataURL("image/jpeg", 0.82) : null; }
      const map = pr.sceneMap || pr.type, sm = RQ.SAMPLE_ROOMS.find((x) => x.id === map); if (!sm || !MAPS[sm.id]) return null;
      const saved = pr.sceneMap === sm.id && Array.isArray(pr.scene) && !(NEWPIC.includes(sm.id) && String(pr.updated || pr.at || "") < "2026-12-25T14:10") ? pr.scene.filter((it) => it && itemOf(it) && it.w > 0) : null;
      const list = saved && saved.length ? saved : (() => { const l = []; its.forEach((it) => { const p = itemOf(it); if (!p) return; const sp = spotFor(p, l, true, MAPS[sm.id]); l.push({ h: it.h, v: it.v, x: sp.x, y: sp.y, w: sp.w, ...(sp.sy && sp.sy !== 1 ? { sy: sp.sy } : {}), ...(sp.moved ? { on: sp.moved } : {}) }); }); return l; })();
      if (!list.length) return null;
      return (await drawScene(await imgOf(sm.img), list, W, () => "none", false, sm.id)).toDataURL("image/jpeg", 0.82); })();
    snapCache.set(key, job); job.catch(() => snapCache.delete(key)); return job; };

  /* A proposal seen at once: a sample room of the kind with these things placed by the editor's rules, nothing saved.
       RQ.room.sketch(type, items, W) -> the picture (cached), or null when nothing in the set has a place there
       RQ.room.shot(type, items)      -> the markup: the empty room first, then the same room with the things in it.
     The drawing starts when the empty room has loaded, so any page can put the markup where it likes. */
  const skCache = new Map(), skDone = new Map(), skKey = (type, its, W) => `${type}|${W}|${its.map((it) => `${it.h}.${it.v || 0}`).join()}`;
  const skRoom = (type) => (MAPS[type] ? RQ.SAMPLE_ROOMS.find((x) => x.id === type) : null);
  /* what goes in the picture: at most one lamp, and a curtain only when it is all there is (a flat cut-out over the room's own curtain looks wrong) */
  const skItems = (type, items) => { const h = (it) => it.h || it, isWin = (it) => { const p = RQ.byHandle(h(it)); return !!p && kindOf(p) === "window"; }, fit = (l) => { const f = R.fits(l, type); return Array.isArray(f) ? f : f.fit; };
    /* chosen before the room is filled, so what is left out takes no one's place */
    let lamp = false; const one = items.filter((it) => { if (RQ.sortOf(h(it), true) !== "lampa") return true; const first = !lamp; lamp = true; return first; }), calm = fit(one.filter((it) => !isWin(it)));
    return (calm.length ? calm : fit(one)).slice(0, PLACE_MAX); };
  R.shotItems = (type, items) => (skRoom(type) ? skItems(type, items) : []);
  R.sketch = (type, items, W = 900) => { const sm = skRoom(type), its = sm ? skItems(type, items) : []; if (!its.length) return Promise.resolve(null);
    const key = skKey(type, its, W); if (skCache.has(key)) return skCache.get(key);
    const job = (async () => { const l = []; its.forEach((it) => { const p = itemOf(it), sp = spotFor(p, l, true, MAPS[type]); l.push({ h: it.h, v: it.v || 0, x: sp.x, y: sp.y, w: sp.w, ...(sp.row ? { row: true, on: sp.table ? "bord" : "golv" } : {}), ...(sp.sy && sp.sy !== 1 ? { sy: sp.sy } : {}), ...(sp.moved ? { on: sp.moved } : {}) }); });
      const u = (await drawScene(await imgOf(sm.img), l, W, () => "none", true, sm.id)).toDataURL("image/jpeg", 0.84); skDone.set(key, u); return u; })();
    skCache.set(key, job); if (skCache.size > 16) { const k = skCache.keys().next().value; skCache.delete(k); skDone.delete(k); } job.catch(() => skCache.delete(key)); return job; };
  R.shot = (type, items, of = 0) => { const sm = skRoom(type), its = sm ? skItems(type, items) : []; if (!its.length) return "";
    const u = skDone.get(skKey(type, its, 900)), small = sm.img.replace("-1600", "-600"), mid = sm.img.replace("-1600", "-900");
    return `<figure class="rsk${u ? " on" : ""}" data-rsk="${type}" data-rsk-i="${its.map((it) => `${it.h}.${it.v || 0}`).join()}"><img class="rsk-a" src="${mid}" srcset="${small} 600w, ${mid} 900w" sizes="(max-width:760px) 92vw, 42rem" alt="" width="900" height="504" decoding="async"><img class="rsk-b" ${u ? `src="${u}"` : "hidden"} alt="Sakerna på plats i ett exempelrum" width="900" height="504" decoding="async"><figcaption><span>Exempelrum</span>${of > its.length ? ` · <span>${its.length} av ${of} saker</span>` : ""}</figcaption></figure>`; };
  document.addEventListener("load", (e) => { const a = e.target, f = a && a.classList && a.classList.contains("rsk-a") && a.closest("[data-rsk]"); if (!f || f.classList.contains("on") || f._rsk) return; f._rsk = 1;
    const its = f.dataset.rskI.split(",").map((x) => { const i = x.lastIndexOf("."); return { h: x.slice(0, i), v: +x.slice(i + 1) || 0 }; });
    R.sketch(f.dataset.rsk, its).then((u) => { const b = $(".rsk-b", f); if (!u || !b) return; b.onload = () => requestAnimationFrame(() => f.classList.add("on")); b.hidden = false; b.src = u; }).catch(() => {}); }, true);

  /* ---------------------------------------------------------------- the room editor (#mitt-rum) */
  const V = RQ.views;
  const ICO = {
    roll: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="13" height="5" rx="1.5"/><path d="M17 6.5h3v5h-8v3"/><rect x="10.5" y="14.5" width="3" height="6" rx="1"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="5.5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18.5" cy="12" r="1.2"/></svg>',
    spark: '<svg viewBox="0 0 24 24"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/></svg>',
    wand: '<svg viewBox="0 0 24 24"><path d="M4 20L15 9M14 4v3M19 9h-3M17.5 5.5l-2 2M9 4l.6 1.4L11 6l-1.4.6L9 8l-.6-1.4L7 6l1.4-.6zM19 14l.6 1.4L21 16l-1.4.6L19 18l-.6-1.4L17 16l1.4-.6z"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    swap: '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    save: '<svg viewBox="0 0 24 24"><path d="M5 5h14v15l-7-4-7 4z"/></svg>',
    eye: '<svg viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    flip: '<svg viewBox="0 0 24 24"><path d="M12 3v18M8 7l-4 5 4 5zM16 7l4 5-4 5z"/></svg>',
    front: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="11" height="11" rx="1"/><path d="M5 15V5h10"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 4v11M8 8l4-4 4 4M5 13v7h14v-7"/></svg>',
    minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    back: '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="11" height="11" rx="1"/><path d="M19 9v10H9"/></svg>',
    fit: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4.5 9.5 9 5"/><path d="M4.5 9.5h10a5 5 0 0 1 0 10H11"/></svg>',
    swapx: '<svg viewBox="0 0 24 24"><path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/></svg>',
    ruler: '<svg viewBox="0 0 24 24"><path d="M3.5 15.5l12-12 5 5-12 12z"/><path d="M7.5 11.5l1.8 1.8M10.5 8.5l1.3 1.3M13.5 5.5l1.8 1.8"/></svg>',
  };
  /* founder 29 nov (Lovable's flow): before there is a room, three clear ways to begin. Your room first (a photo, or one of
     the seven sample rooms, free and without an account), the things first (chosen in the picker, the room after), or let us
     suggest things that fit the room. The steps below say what comes next. */
  const setupBlock = (want) => { const pre = preList(), acts = `<button class="btn" type="button" data-room-setup>Lägg in ditt rum</button><button class="btn ghost" type="button" data-room-sample-now="#mitt-rum">Prova med ett exempelrum</button>`;
    return `<div class="rm-empty">
      <div class="rm-empty-in">
        ${want ? `<p class="rm-want"><img src="${RQ.cut(want)}" alt=""><span><b>${esc(want.name)}</b> kommer in i rummet så fort bilden är inne.</span></p>` : ""}
        ${pre.length ? `<p class="rm-want rm-prewant"><span class="rm-preims">${pre.slice(0, 3).map((it) => `<img src="${RQ.cut(itemOf(it))}" alt="">`).join("")}</span><span><b>${pre.length} ${pre.length === 1 ? "sak vald" : "saker valda"}</b> <span>· ${kr(preTotal(pre))}</span> <span>De kommer in i rummet så fort bilden är inne.</span> <button type="button" class="tlink" data-room-prepick>Ändra</button></span></p>` : ""}
        ${RQ.how(["Välj rum", "Välj saker", "Se dem på plats"])}
        <h2 class="h3 rm-q">Hur vill du börja?</h2>
        <div class="rm-starts">
          <div class="rm-start"><div><h3 class="h3">Börja med ditt rum</h3><p class="small">Ta en bild med telefonen, eller välj ett av sju exempelrum. Gratis och utan konto.</p><div class="ctrl-row rm-empty-acts">${acts}</div></div></div>
          <div class="rm-start"><div><h3 class="h3">Börja med sakerna</h3><p class="small">Välj upp till fem saker först, i den färg du vill ha. Sedan väljer du rummet.</p><div class="ctrl-row rm-empty-acts"><button class="btn ghost" type="button" data-room-prepick>${pre.length ? "Ändra sakerna" : "Välj saker"}</button>${pre.length ? `<button class="btn" type="button" data-room-pregp>Välj rum</button>` : ""}</div></div></div>
          <div class="rm-start"><div><h3 class="h3">Få ett förslag</h3><p class="small">Välj ett rum, så föreslår vi saker ur sortimentet som passar rummets färger. Allt i förslaget går att köpa.</p><div class="ctrl-row rm-empty-acts"><button class="btn ghost" type="button" data-room-suggestgo>Föreslå åt mig</button></div></div></div>
        </div>
      </div>${RQ.demoFig ? RQ.demoFig({ bare: true }) : ""}
      <div class="rm-how"><p class="small">Bilden sparas bara i din webbläsare. Den skickas till oss först om du själv väljer att skapa en AI-bild.</p></div></div>`; }; /* the picture shows what it does; no way out of Studio in it */

  /* founder 22 dec: the house in the header opens this page for a guest, so what they have kept, and the way to an account, is said here */
  const guestBar = () => { if (S.customer()) return ""; const n = S._wish.length;
    return `<p class="rm-guest">${n ? `<a href="#onskelista">${n === 1 ? "Du har sparat 1 sak" : `Du har sparat ${n} saker`}</a> ` : ""}<span>Har du ett konto?</span> <a href="#logga-in" data-after="mitt-hem">Logga in</a></p>`; };

  /* v15.8 review ("which tool do I start with?"): before there is a room, Mitt rum is where you choose how to begin. The room
     comes first (above); when you are not sure of the style yet, three clear ways in, each saying when it is the one */
  const startWays = () => `<section class="wrap rm-ways" aria-labelledby="rmWaysT"><h2 class="h3" id="rmWaysT">Inte säker på stilen än?</h2>
      <div class="rm-ways-g">
        <a class="rm-way" href="#svep"><span class="rm-way-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="4" width="11" height="15" rx="2"/><path d="M19 7.5v10a2.5 2.5 0 0 1-2.5 2.5H9"/></svg></span><span><b>Svep fram din stil</b><small>Svep tio kort. Du får din stil, dina färger och ett färdigt rumsförslag att se i ditt rum.</small><em>En minut</em></span></a>
        <a class="rm-way" href="#svep-ihop"><span class="rm-way-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3"/><circle cx="16.5" cy="9.5" r="2.5"/><path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8M14.5 14.6c.6-.2 1.3-.3 2-.3 2.3 0 4 1.5 4.5 4.2"/></svg></span><span><b>Svep tillsammans</b><small>Inreder ni ihop? Skicka samma kort till 1–5 personer och se vad ni alla gillar.</small><em>Bara du behöver ett konto</em></span></a>
        <a class="rm-way" href="#studio-stylist"><span class="rm-way-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4.5 6.5h15v9h-8l-4 3.5v-3.5h-3z"/></svg></span><span><b>Fråga stylisten</b><small>Beskriv rummet och vad du vill ändra. Du får råd och saker ur sortimentet.</small><em>Med egna ord</em></span></a>
      </div></section>`;

  /* Spara rummet: one maker for Justera själv and for Placera och skapa (1 jan 2027; before that only the first could save).
     A saved room follows along by itself: hem.js keeps its things up to date, _freshen its picture */
  R.mine = () => { const H = RQ.hem, k = keyNow(); return (k && H && H.rooms && H.rooms().find((r) => r.pkey === k)) || null; }; /* the profile's room that this is, if any */
  R.kept = () => { const r = R.mine(); return r && r.saved && S.projects().some((p) => p.id === r.saved.project) ? r : null; }; /* ... and it has its picture */
  const shots = async () => { const cv = await R.picture(1100), bg = await imgOf(R.url()), b = document.createElement("canvas"); b.width = 480; b.height = Math.round(480 * cv.height / cv.width); RQ.draw(b.getContext("2d"), bg, 0, 0, b.width, b.height);
    return { cv, img: cv.toDataURL("image/jpeg", 0.74), before: b.toDataURL("image/jpeg", 0.6) }; };
  R.saveRoom = async () => {
    const handles = R.scene().map((it) => it.h), pic = await shots();
    if (!S.saveProject({ title: "Mitt rum med " + handles.map((h) => RQ.byHandle(h).name.split(" ")[0]).join(", "), img: pic.img, before: pic.before, handles })) { RQ.toast("Webbläsarens lagring är full. Ta bort ett gammalt projekt i din profil."); return null; }
    document.dispatchEvent(new CustomEvent("rq-room-saved", { detail: { project: (S.projects()[0] || {}).id || null, active: RQ.hem && RQ.hem.activeId ? RQ.hem.activeId() : null, handles, img: pic.img } }));
    return pic.cv; };
  const freshen = async () => { const r = R.kept(); if (!r || !R.scene().length) return; try { const pic = await shots(), now = R.kept(); if (now && now.id === r.id) S.updateProject(now.saved.project, { img: pic.img, before: pic.before }); } catch (e) {} };
  const savedSay = () => RQ.toast(S.customer() ? 'Rummet är sparat. <a href="#mitt-hem" data-hem-jump="mh-rum">Se dina rum</a>' : 'Rummet är sparat i webbläsaren. Med ett konto finns det i din profil. <a href="#logga-in" data-after="mitt-hem">Logga in</a>');

  /* "Visa någon": before and after side by side (or one above the other for an upright photo), to share or keep. One maker
     for Justera själv and for Placera och skapa (16 dec: the room can be shown to someone without an AI picture or a login) */
  const showSomeone = async (bg, after) => {
    const W = after.width, H = after.height, up = H > W * 1.05, g = 16, pad = 0;
    const cv = document.createElement("canvas"); cv.width = up ? W * 2 + g : W; cv.height = up ? H : H * 2 + g; const cx = cv.getContext("2d");
    cx.fillStyle = "#F7F7F4"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(bg, pad, pad, W, H); cx.drawImage(after, up ? W + g : 0, up ? 0 : H + g);
    const tag = (t, x, y) => { cx.font = "600 30px 'Familjen Grotesk', system-ui, sans-serif"; const w = cx.measureText(t).width + 40; cx.fillStyle = "rgba(34,37,42,.78)"; cx.beginPath(); cx.roundRect ? cx.roundRect(x, y, w, 52, 26) : cx.rect(x, y, w, 52); cx.fill(); cx.fillStyle = "#fff"; cx.fillText(t, x + 20, y + 36); };
    tag("Före", 24, 24); tag("Efter", (up ? W + g : 0) + 24, (up ? 0 : H + g) + 24);
    cx.font = "500 26px 'Familjen Grotesk', system-ui, sans-serif"; cx.fillStyle = "rgba(255,255,255,.92)"; cx.shadowColor = "rgba(0,0,0,.45)"; cx.shadowBlur = 8; cx.textAlign = "right"; cx.fillText("RumIQ · Mitt rum", cv.width - 28, cv.height - 28);
    const blob = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.88)), file = new File([blob], "mitt-rum-fore-efter.jpg", { type: "image/jpeg" });
    if (navigator.canShare && window.isSecureContext && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: "Mitt rum, före och efter" }); } catch (x) {} return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    RQ.toast("Bilden med före och efter är nedladdad. Visa den för vem du vill.");
  };

  /* ================================================================ Placera och skapa (founder, 26 nov): the main way.
     Choose a room, choose up to five things, put a numbered point where each goes, then "Skapa bilden". Founder 3 dec: only
     the points; no surface, pose or direction to choose and no editor link here. The AI fits each thing (standing, lying,
     folded, hung) by its real size against the room's scale and by where the point is. The points ARE the scene's things.
     Founder 16 dec ("bygg det du tycker blir bäst", after the review): the things themselves are drawn where their points are,
     at once and before any login, so a new visitor sees the product in the room; the AI picture is the second step and
     "Köp allt" needs no AI. Still nothing to choose per thing. */
  const WAY = "rumiq-room-way", PLACE_MAX = 5;
  R.way = () => (ls.get(WAY, "place") === "edit" ? "edit" : "place");
  R.setWay = (w) => { ls.set(WAY, w === "edit" ? "edit" : "place"); };
  const surfKey = (it) => surfOf(it);
  /* the width a thing has where it stands: true scale when the room knows its scale and the thing its measurements, else
     the room's own scale with the usual width of such a thing (approximate), else the width it has */
  const widthAt = (it) => { const p = itemOf(it), t = trueW(it); if (t) return { w: t, sure: true };
    const k = room ? scaleAt(it) : 0; if (k) return { w: clamp(+(meta(p)[1] * k).toFixed(1), 1.5, 96), sure: false };
    return { w: it.w, sure: false }; };
  /* RQ.room.pins() -> [{ h, v, x, y, surface, size, scale, w }] for the server and the AI side, in the order of the pins (1-5):
     x, y: the foot point in % of the photo (y is where it stands); surface: "golv" | "bord" | "vagg" | "sang" | "soffa";
     size: the product's measurements in cm ({ w, h } or { w, d }) or null ("Mått kommer");
     scale: { cmPerPct, sure } – cm per 1 % of the photo's width at that place, sure: false when it is an estimate ("ungefär");
     w: the width it is drawn at, in % of the photo. */
  R.pins = () => R.scene().slice(0, PLACE_MAX).map((it) => { const p = itemOf(it), z = sizeOf(p), k = room ? scaleAt(it) : 0, wa = widthAt(it);
    const cmPerPct = k ? 1 / k : meta(p)[1] / Math.max(1, it.w);
    return { h: it.h, v: it.v || 0, x: +(+it.x).toFixed(1), y: +(+it.y).toFixed(1), surface: it.at || surfKey(it), over: !!it.over, size: z ? { ...z } : null, scale: { cmPerPct: +cmPerPct.toFixed(2), sure: !!(z && k && !(mapOf() && mapOf().foto && !k0())) }, w: +wa.w.toFixed(1), cut: new URL(cutIn(p), location.href).href, kind: kindOf(p), pose: null, face: null, fit: "auto", surfaceSure: !!(mapOf() || it.pc) }; }); /* founder 3 dec: no pose or direction is chosen; the AI fits each thing (standing, lying, folded, hung) by its real size and where the point is */ /* cut: the product's own room picture (one cushion in its colour, the throw without the shop photo's rail): the AI's reference image, so it draws exactly that */
  /* the surface a tap suggests for this thing: a sample room knows where its tables, floor, wall, sofa and bed are (the nearest
     mapped place of a kind the thing can stand on); your own photo: what you said before, or the floor low down, the wall
     high up, a table in between (then asked once) */
  const surfaceAt = (h, x, y) => { const M = mapOf();
    /* on a table top, or just above it (where the thing's middle is when it stands there) */
    if (M && (M.edge || []).some(([a, b, yy]) => x >= a - 1 && x <= b + 1 && y <= yy + 3 && y >= yy - 14)) return "bord";
    if (M) { let best = null, bd = 1e9; [["golv", (M.floor || []).concat(M.rug || [])], ["bord", M.surface || []], ["vagg", (M.wall || []).concat(M.window || [])], [(M.bedding || []).length ? "sang" : "soffa", (M.cushion || []).concat(M.throw || [], M.bedding || [])]].forEach(([sf, pts]) =>
        pts.forEach((sp) => { const d = Math.hypot(sp[0] - x, (sp[1] - y) * 1.6); if (d < bd) { bd = d; best = sf; } })); return best || "golv"; }
    return y > 74 ? "golv" : y < 52 ? "vagg" : "bord"; };
  /* is the point on something that already stands in the sample photo (a lamp, a plant, a pile of books)? Then the AI is told
     to take that away and put the product there instead */
  const overThing = (x, y) => { const M = mapOf(); return !!(M && (M.busy || []).some(([a, b, yy, top]) => x >= a - 1 && x <= b + 1 && y <= yy + 2 && y >= (top != null ? top : yy - 12) - 2)); };
  /* founder 7 dec: a point stands exactly where it is put. Nothing snaps, nothing is sent to the floor and no surface is ruled
     out: you choose the place and the AI fits the thing there (and takes away what stood there before). The surface is only
     what the page tells the AI is at that point */
  R.movePin = (h, x, y, sf) => { const list = R.scene(), i = list.findIndex((it) => it.h === h); if (i < 0) return false; const it = { ...list[i] }, p = RQ.byHandle(h), k = kindOf(p);
    it.x = +clamp(x, 1, 99).toFixed(1); it.y = +clamp(y, 1, 100).toFixed(1); const s2 = sf || surfaceAt(h, it.x, it.y);
    it.at = s2; if ((CAN[k] || []).includes(s2)) it.on = s2; delete it.row; delete it.sg; it.pc = true;
    if (overThing(it.x, it.y)) it.over = true; else delete it.over;
    const wa = widthAt(it); it.w = wa.w; if (wa.sure) { it.real = true; if (k === "rug") it.sy = rugSy(it); } else delete it.real;
    R.pinNote = it.over ? `Punkten står på något i bilden. AI:n byter ut det mot ${p.name}.` : "";
    list[i] = it; return R.saveScene(list); };
  /* founder 29 nov: the AI should know how each thing is to lie or stand and which way it faces. Per kind, the ways it can
     be ("" = the AI chooses, as before); the codes go to the server with the pin (R.pins: pose, face), which turns them into
     words for the picture (studio-server.md 12.6). Things that look the same from every side are not asked which way. */
  R.setPose = (h, key, val) => { if (key !== "pose" && key !== "face") return false; const l = R.scene(), it = l.find((x) => x.h === h); if (!it) return false;
    if (val) it[key] = val; else Reflect.deleteProperty(it, key); return R.saveScene(l); };
  /* the order of the pins: one step earlier or later (the number on the pin follows) */
  R.pinOrder = (h, d) => { const list = R.scene(), i = list.findIndex((it) => it.h === h), j = i + d; if (i < 0 || j < 0 || j >= list.length) return false; [list[i], list[j]] = [list[j], list[i]]; return R.saveScene(list); };
  /* the preview while the AI is not switched on: the photo with the pinned things drawn where they stand, at their width */
  R.preview = async (W = 1200) => { if (!room) return null; const cv = await drawScene(await imgOf(R.url()), R.scene().slice(0, PLACE_MAX), W, lightFilter, true);
    /* the JPEG is made off the main thread where the browser can (toBlob), so a slow phone does not freeze while it is encoded (review M12) */
    return new Promise((ok) => { const sync = () => ok(cv.toDataURL("image/jpeg", 0.86)); if (!cv.toBlob || !window.FileReader) return sync();
      cv.toBlob((bl) => { if (!bl) return sync(); const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = sync; fr.readAsDataURL(bl); }, "image/jpeg", 0.86); }); };
  /* every way in (Mitt rum, the proposal card, Sparat, Svep's "Gör ett rum av det"): Placera och skapa with these things pinned
     by the editor's rules; the same arguments as openWith. Resolves true when it is open */
  R.place = (o = {}) => { R.setWay("place"); return R.openWith(o); };

  /* the customer's rooms (Mitt rum): switching is one tap; the active one is marked */
  const projChips = () => { const H = RQ.hem, rs = H && H.rooms ? H.rooms() : []; if (!rs.length) return "";
    // the room whose photo this is is marked even when nothing set it active (back from Sparat's "Prova igen i Studio"; studio3 review minor 4)
    const k = keyNow(), act = (H.activeId && H.activeId()) || ((rs.find((r) => r.pkey && r.pkey === k) || {}).id) || null;
    return `<nav class="rm-projs" aria-label="Dina rum">${rs.slice(0, 6).map((r) => `<button type="button" class="chip" data-proj="${esc(r.id)}" aria-pressed="${r.id === act}">${esc(H.name(r))}</button>`).join("")}<a class="chip rm-projnew" href="#mitt-hem">${ICO.plus}<span>Nytt rum</span></a></nav>`; };
  /* "Prova i Mitt rum" from a product page (device review R5): into your active room (Mitt rum), not whatever room this
     browser showed last; and when its table is full, the new thing takes the place of one of the same sort (Ångra brings
     it back) instead of standing on the open floor. Answers true when it is in the room */
  R.tryIn = (h, v) => { const q = RQ.byHandle(h); if (!q || !room) return false;
    const H = RQ.hem, pr = projOf(H && H.activeId ? H.activeId() : null);
    if (pr && !((pr.pkey && pr.pkey === keyNow()) || (room.sample && pr.sceneMap && pr.sceneMap === room.map)) && (H.items(pr) || []).length) {
      R.openWith({ room: pr.type, items: H.items(pr), project: pr.id }).then((ok) => { if (ok && R.tryIn(h, v)) { RQ.ss && RQ.ss.set("rumiq-room-new", h); RQ.router && RQ.router(); } }); return false; }
    if (R.inScene(h)) { if (v != null && (R.scene().find((x) => x.h === h).v || 0) !== v) R.swapWith(h, h, v); return false; }
    return R.group(() => { if (!R.add(h, true, v)) return false; const it = R.scene().find((x) => x.h === h); if (!it || !R.homeless(it)) return true;
      const by = R.scene().find((x) => x.h !== h && !R.homeless(x) && sortOf(x.h) === sortOf(h)); if (!by) return true; // nothing of its sort to stand in for: the floor, and the room says why
      R.saveScene(R.scene().filter((x) => x.h !== h)); R.swapWith(by.h, h, v); R.lastMoved = null; R._tookPlace = { of: by.h, by: h }; return true; }); };
  /* ---- the Placera och skapa view (the main way in Mitt rum once there is a room) */
  const verbOf = (it) => { const k = kindOf(itemOf(it)), sf = surfKey(it); return sf === "vagg" ? (k === "window" ? "hänger vid" : "hänger på") : k === "rug" || k === "throw" || k === "bedding" || k === "cushion" ? "ligger på" : "står på"; }; /* textiles lie, on the floor too (review P10) */
  const calmNow = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  /* "står på bordet", "ligger i soffan": the place in a sentence (the chips keep the short words) */
  const onSurf = (it) => { const sf = surfKey(it), v = verbOf(it); return sf === "soffa" && v === "ligger på" ? "ligger i soffan" : `${v} ${({ golv: "golvet", bord: "bordet", vagg: "väggen", sang: "sängen", soffa: "soffan" })[sf] || SURF[sf]}`; };
  const placeView = () => {
    const live = !!(window.RQ_CONFIG && window.RQ_CONFIG.studio && window.RQ_CONFIG.studio.aiLive);
    return {
      title: "Placera och skapa · RumIQ",
      html: `<section class="wrap rm-top has-room pl-top">${RQ.crumbs([["Hem", "hem"], ["Studio", "studio"], ["Mitt rum"]])}<div class="rm-title"><h1 class="h1">Placera och skapa</h1>${projChips()}<p class="lead">${room.sample ? "Här står sakerna i rummet. Flytta dem dit du vill. Sedan gör AI:n en verklighetstrogen bild av rummet åt dig." : "Här står sakerna i ditt rum. Flytta dem dit du vill. Sedan gör AI:n en verklighetstrogen bild av rummet åt dig."}</p></div></section>
        <section class="wrap pl" id="pl">
          <ol class="pl-steps" aria-label="Så går det till"><li data-step="1"><b>1</b> <span class="pl-room">${room.sample ? esc(room.name || "Exempelrummet") : "Ditt rum"}</span> <button type="button" class="tlink" data-room-setup>Byt rum</button></li><li data-step="2"><b>2</b> Välj saker</li><li data-step="3"><b>3</b> Sätt ut</li><li data-step="4"><b>4</b> Skapa bilden</li></ol>
          <div class="pl-grid"><div class="pl-left">
            <div class="pl-stage" id="plStage"><div class="pl-in" id="plIn" style="aspect-ratio:${room.w} / ${room.h};--ar:${(room.w / room.h).toFixed(4)}"><img class="pl-bg" src="${R.url()}" alt="${room.sample ? "Exempelrummet" : "Ditt rum"}" draggable="false" decoding="async"><div class="rm-items pl-things" id="plThings" aria-hidden="true"></div><div class="pl-marks" id="plMarks"></div></div><div class="pl-emptyover" id="plEmpty" hidden><p>${R.seen() ? `Vi ser ${R.seen()}. Välj saker, så hamnar de rätt.` : "Välj saker att se i rummet."}</p><div><button type="button" class="btn sm" data-pl-suggest>${ICO.wand}<span>Föreslå saker</span></button><button type="button" class="btn ghost sm" data-pl-add>${ICO.plus}<span>Lägg till en sak</span></button></div></div></div>
            <button type="button" class="tlink pl-zoom" id="plZoom" aria-pressed="false">Förstora bilden</button>
            <div class="pl-hintrow"><p class="pl-hint" id="plHint" role="status"></p><button type="button" class="tlink pl-undo" id="plUndo" hidden>Ångra</button></div>
          </div><div class="pl-right">
            <div class="pl-list"><div class="pl-list-h"><h2 class="h3" id="plListT">Dina saker</h2><span class="small" id="plCount"></span></div><ol id="plList" aria-labelledby="plListT"></ol><p class="pl-sum" id="plSum" hidden></p><p class="small pl-out" id="plOut" hidden></p><div class="pl-addrow"><button type="button" class="btn ghost sm" id="plAdd">${ICO.plus}<span>Lägg till en sak</span></button><button type="button" class="btn ghost sm" id="plAgain" hidden>${ICO.wand}<span>Ett annat förslag</span></button></div><p class="small pl-scale" id="plScale" hidden>Saker utan mått visas i ungefärlig storlek.</p><div class="pl-more"><button type="button" class="tlink pl-show" id="plSave" hidden>${ICO.save}<span>Spara rummet</span></button><button type="button" class="tlink pl-show" id="plShow" hidden>${ICO.share}<span>Visa någon</span></button><button type="button" class="tlink pl-edit" id="plEdit" hidden>Justera storlek och läge själv</button></div></div>
            <div class="pl-go" data-toast-above><div class="pl-go-b"><button type="button" class="btn block pl-create" id="plCreate">${ICO.spark}<span>Skapa bilden</span></button><button type="button" class="btn ghost pl-buyall" id="plBuyAll"><span>Köp allt</span><b id="plBuyKr"></b></button></div><p class="small" id="plGoNote"></p></div>
          </div></div>
          <div class="pl-result" id="plResult" role="region" aria-label="Bilden" hidden></div>
        </section>${S.customer() ? "" : `<div class="wrap pl-guest">${guestBar()}</div>`}`,
      mount(root) {
        const stage = $("#plStage", root), marks = $("#plMarks", root), things = $("#plThings", root), hint = $("#plHint", root), narrow = matchMedia("(max-width: 900px)"); let sel = null, drag = null;
        let lastN = -1, sugKey = "", sugSeen = []; const panTo = (pins) => { if (!pins.length || stage.scrollWidth <= stage.clientWidth + 2) return; const mid = pins.reduce((t, x) => t + x.x, 0) / pins.length; stage.scrollTo({ left: Math.max(0, inner.offsetWidth * mid / 100 - stage.clientWidth / 2), behavior: calmNow() ? "auto" : "smooth" }); };
        let undoKey = null; /* the things as they were right after the removal: Ångra is only offered while nothing else has changed (review 3 dec) */
        const pinKey = () => R.pins().map((x) => x.h + ":" + (x.v || "")).join();
        let keptT = 0; const paintKept = () => { const on = !!R.kept(), b = $("#plSave", root); b.classList.toggle("on", on); const t = on ? "Rummet är sparat" : "Spara rummet"; if ($("span", b).textContent !== t && !(window.RQ_LANG === "en" && b.dataset.sv === t)) $("span", b).textContent = t; b.dataset.sv = t; };
        const follow = () => { clearTimeout(keptT); if (R.kept()) keptT = setTimeout(() => { if (drag) { follow(); return; } keptT = 0; freshen(); }, 1500); }; /* never in the middle of a drag */ /* the picture in the profile shows the room as it stands now */
        const undoB = $("#plUndo", root), say = (t, undo) => { hint.textContent = ""; undoB.hidden = !undo; undoKey = undo ? pinKey() : null; setTimeout(() => { hint.textContent = t; }, 30); };
        const stepNow = (n) => ($(".pl-steps", root).dataset.now = n, root).querySelectorAll("[data-step]").forEach((li) => { const on = +li.dataset.step === n; li.classList.toggle("now", on); li.classList.toggle("done", +li.dataset.step < n); if (on) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current"); });
        const name = (h) => RQ.byHandle(h).name;
        const pinLabel = (it, i) => `Punkt ${i + 1}, ${name(it.h)}, flytta med piltangenterna`;
        /* pins close together on a small screen are pushed apart so each can be tapped (review M2); a small dot and a line
           keep showing the exact spot the thing stands on */
        const spread = (pins) => { const W = inner.offsetWidth, H = inner.offsetHeight; if (!W || !H) return; const D = 48, m = 22;
          const pts = pins.map((it) => ({ h: it.h, x0: clamp(W * it.x / 100, m, W - m), y0: clamp(H * it.y / 100, m, H - m) })); pts.forEach((q) => { q.x = q.x0; q.y = q.y0; });
          for (let n = 0; n < 24; n++) { let any = false; for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { const a = pts[i], c = pts[j]; let dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
            if (d >= D) continue; any = true; if (d < 0.5) { dx = j % 2 ? 1 : -1; dy = -0.6; d = Math.hypot(dx, dy); } const push = (D - d) / 2 + 0.5, ux = dx / d, uy = dy / d;
            a.x = clamp(a.x - ux * push, m, W - m); a.y = clamp(a.y - uy * push, m, H - m); c.x = clamp(c.x + ux * push, m, W - m); c.y = clamp(c.y + uy * push, m, H - m); } if (!any) break; }
          pts.forEach((q) => { if (Math.hypot(q.x - q.x0, q.y - q.y0) < 3) return; const b = $(`[data-pin="${q.h}"]`, marks); if (!b) return; b.style.left = q.x + "px"; b.style.top = q.y + "px";
            const len = Math.hypot(q.x - q.x0, q.y - q.y0), ang = Math.atan2(q.y - q.y0, q.x - q.x0) * 180 / Math.PI;
            b.insertAdjacentHTML("beforebegin", `<span class="pl-lead" aria-hidden="true" style="left:${q.x0}px;top:${q.y0}px;width:${len}px;transform:rotate(${ang}deg)"></span><span class="pl-dot" aria-hidden="true" style="left:${q.x0}px;top:${q.y0}px"></span>`); }); };
        /* a phone shows part of the room at a time: pins out of view are counted at the edge, a tap pans there (audit 3 dec) */
        let seen = null; /* the part of the room that was looked at (0 to 1): the same part after the phone has been turned */
        const middle = () => { const l = R.scene().slice(0, PLACE_MAX); if (stage.scrollWidth <= stage.clientWidth + 2 || (seen == null && !l.length)) return; const m = seen != null ? seen : l.reduce((t, x) => t + x.x, 0) / l.length / 100; stage.scrollLeft = Math.max(0, inner.offsetWidth * m - stage.clientWidth / 2); }; /* where the things are */
        const edges = () => { if (!root.isConnected || !stage.isConnected) return; const W = inner.offsetWidth, sw = stage.clientWidth; let l = 0, r = 0;
          if (W > sw + 4) R.scene().slice(0, PLACE_MAX).forEach((it) => { const px = W * it.x / 100; if (px < stage.scrollLeft + 14) l++; else if (px > stage.scrollLeft + sw - 14) r++; });
          let el = stage.parentElement.querySelector(".pl-edges");
          if (!el) { stage.insertAdjacentHTML("afterend", '<div class="pl-edges"><button type="button" class="pl-edge l" tabindex="-1"></button><button type="button" class="pl-edge r" tabindex="-1"></button></div>'); el = stage.nextElementSibling; if (!el) return;
            el.addEventListener("click", (e) => { const b = e.target.closest(".pl-edge"); if (b) stage.scrollBy({ left: (b.classList.contains("l") ? -1 : 1) * stage.clientWidth * 0.7, behavior: calmNow() ? "auto" : "smooth" }); }); }
          const [bl, br] = el.children, word = (n) => (n === 1 ? "1 punkt" : n + " punkter");
          bl.hidden = !l; br.hidden = !r; bl.textContent = "← " + word(l); br.textContent = word(r) + " →"; el.style.top = Math.round(stage.offsetTop + stage.clientHeight / 2) + "px"; };
        const sumOf = (l) => l.reduce((t, it) => t + (R.gone(it) ? 0 : itemOf(it).price || 0), 0); /* what one can buy of it */
        const paint = () => {
          const list = R.scene(), pins = list.slice(0, PLACE_MAX); if (sel && !pins.some((it) => it.h === sel)) sel = null;
          const focusH = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.pin : null;
          marks.innerHTML = pins.map((it, i) => `<button type="button" class="pl-pinb${sel === it.h ? " on" : ""}" data-pin="${it.h}" style="left:clamp(1.45rem, ${it.x}%, calc(100% - 1.45rem));top:clamp(1.45rem, ${it.y}%, calc(100% - 1.45rem))" aria-label="${esc(pinLabel(it, i))}" aria-pressed="${sel === it.h}">${i + 1}</button>`).join("");
          /* the things themselves, where their points are (the same cut-outs, order, light and colour as Justera själv) */
          things.innerHTML = layers(orderOf(pins), (it, i) => { const p = itemOf(it), r = meta(p)[2], t = R.tint(it), fl = `transform:scaleX(${it.flip ? -1 : 1})`;
            return `<div class="rm-item k-${kindOf(p)}${sel === it.h ? " sel" : ""}" data-thing="${it.h}" style="left:${it.x}%;top:${it.y}%;width:${it.w}%;z-index:${i + 1}"><img src="${cutIn(p)}" alt="" draggable="false" decoding="async" style="${it.sy ? `aspect-ratio:1 / ${(r * it.sy).toFixed(3)};` : ""}${fl};filter:${lightFilter(it.light, it.h)}">${t ? `<i class="rm-tint" aria-hidden="true" style="background:${esc(t)};-webkit-mask-image:url(${cutIn(p)});mask-image:url(${cutIn(p)});${fl}"></i>` : ""}</div>`; });
          $$(".rm-rugf", things).forEach((f) => f.classList.toggle("sel", f.dataset.rf === sel));
          spread(pins);
          if (focusH) { const f = $(`[data-pin="${focusH}"]`, marks); if (f) f.focus({ preventScroll: true }); }
          $("#plCount", root).textContent = list.length > PLACE_MAX ? `${PLACE_MAX} i bilden · ${list.length} i rummet` : `${list.length} av ${PLACE_MAX} valda`;
          { const sm = $("#plSum", root), tot = sumOf(pins), off = pins.filter(R.gone).length; sm.hidden = !pins.length; sm.innerHTML = pins.length ? `<span>${pins.length === 1 ? "1 sak" : pins.length + " saker"} i bilden${off ? `, ${off} slut` : ""}</span><b>${kr(tot)}</b>` : ""; } /* the sum of what the picture will show (founder 29 nov) */ /* the room bar and the badge count the whole room (review P8) */
          $("#plList", root).innerHTML = list.map((it, i) => { const p = itemOf(it), z = measures(p);
            return `<li class="${i >= PLACE_MAX ? "out" : ""}${sel === it.h ? " on" : ""}"><button type="button" class="pl-li" data-pick="${it.h}" aria-pressed="${sel === it.h}"><span class="pl-n">${i < PLACE_MAX ? i + 1 : "–"}</span><img src="${RQ.cut(p)}" alt=""><span class="pl-li-t"><b>${esc(p.name)}</b><span class="small">${i < PLACE_MAX ? "" : "Väntar, tryck för att ta med · "}${R.gone(it) ? "Slut just nu · " : ""}${z ? esc(z) : "Mått kommer"}</span></span></button><button type="button" class="iconbtn pl-x" data-del="${it.h}" aria-label="Ta bort ${esc(p.name)}" title="Ta bort"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></li>`; }).join("") || `<li class="pl-empty"><span class="small">Inga saker än. Lägg till en, eller låt oss föreslå några som passar rummet.</span><button type="button" class="btn ghost sm" id="plSuggest">${ICO.wand}<span>Föreslå saker</span></button></li>`;
          const over = list.length - PLACE_MAX; $("#plGoNote", root).textContent = !pins.length ? "Lägg till minst en sak först." : over > 0 ? `Bilden tar fem saker åt gången, de fem första. ${over === 1 ? "En till" : over + " till"} väntar.` : live ? "AI:n gör en bild av rummet. Det tar en liten stund." : "AI-bilden slås på snart. Nu ser du en förhandsvisning.";
          const lo = list.some((it) => it.sg) ? R.leftOut().filter((h) => RQ.byHandle(h) && !R.inScene(h)) : [], out = $("#plOut", root); out.hidden = !lo.length;
          const lt = list.some((it) => it.sg) ? (R._later || []).filter((h) => RQ.byHandle(h) && !R.inScene(h)) : [];
          const nf = pins.filter((it) => noFloorFor(itemOf(it))).map((it) => it.h);
          out.hidden = !lo.length && !lt.length && !nf.length;
          const own = noTable(), nm = (l) => l.map((h) => `<b>${esc(name(h))}</b>`).join(", "), row = (t, l, id) => `<div class="pl-out-r"><div>${nm(l)}<span>${t}</span></div>${id ? `<button type="button" class="tlink" id="${id}">Lägg till ${l.length === 1 ? "den" : "dem"}</button>` : ""}</div>`;
          /* in your own photo the room knows no table: you add the thing and point at the table yourself; a sample room really has no table left */
          out.innerHTML = (nf.length ? row("Vi ser inget golv i ditt foto. Ta gärna en bild där golvet syns.", nf) : "") + (lo.length ? (own ? row(lo.length === 1 ? "Ska stå på ett bord. Du visar var." : "Ska stå på ett bord. Du visar var de ska stå.", lo, "plTable") : row("Får inte plats. Det finns ingen ledig bordsyta i rummet.", lo)) : "")
            + (lt.length ? row(mapOf() ? `Vi ser ingen plats för ${lt.length === 1 ? "den" : "dem"} i bilden.` : "Väntar, så att bilden börjar lugnt.", lt, "plLater") : "");
          if (undoKey != null && !undoB.hidden && undoKey !== pinKey()) { undoKey = null; undoB.hidden = true; hint.textContent = ""; }
          if (sugKey && sugKey !== pins.map((x) => x.h).join()) { sugKey = ""; hint.textContent = ""; undoB.hidden = true; } $("#plAgain", root).hidden = !sugKey; /* the suggestion's sum no longer tells the truth once the things change (QA) */
          stepNow(pins.length ? 3 : 2); $("#plZoom", root).hidden = !pins.length; $("#plEdit", root).hidden = !pins.length; $("#plShow", root).hidden = !pins.length; $("#plSave", root).hidden = !pins.length; paintKept(); $("#plScale", root).hidden = !pins.length || R.pins().every((x) => x.scale.sure);
          $("#plCreate", root).disabled = !pins.length; $("#plBuyAll", root).disabled = pins.every(R.gone); $("#plBuyKr", root).textContent = pins.length ? kr(sumOf(pins)) : ""; $("#plAdd", root).disabled = false; $(".pl-go", root).classList.toggle("none", !pins.length); $("#pl", root).classList.toggle("none", !pins.length);
          $("#plEmpty", root).hidden = !!pins.length;
          if (pins.length !== lastN) { const was = lastN; lastN = pins.length; if (was >= 0 || pins.length) requestAnimationFrame(() => panTo(pins)); } /* new things: the picture pans to them (review N3) */
          paintPin(); setTimeout(edges, 450); };
        const paintPin = () => {}; /* founder 3 dec: no controls per thing; a point says where, the AI decides how it stands, lies or hangs and how big it is */
        const select = (h, quiet) => { sel = h; paint(); if (!h || quiet) return; zoomTo(h); say(`Punkt ${R.scene().findIndex((x) => x.h === h) + 1} är vald. Tryck i bilden där saken ska vara.`); };
        const inner = $("#plIn", root);
        const at = (e) => { const r = inner.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width * 100, 1, 99), clamp((e.clientY - r.top) / r.height * 100, 1, 100)]; };
        const thingOf = (h) => $(`[data-thing="${h}"]`, things);
        stage.addEventListener("pointerdown", (e) => { let b = e.target.closest("[data-pin]"), ox = 0, oy = 0;
          /* a mouse or a pen can take hold of the thing itself; a finger pans the picture there and drags the point */
          if (!b) { const t = e.pointerType !== "touch" && e.button === 0 && e.target.closest("[data-thing]"), it = t && R.scene().find((x) => x.h === t.dataset.thing); if (!it) return; b = $(`[data-pin="${it.h}"]`, marks); if (!b) return; const [px, py] = at(e); ox = px - it.x; oy = py - it.y; }
          e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} drag = { h: b.dataset.pin, b, x0: e.clientX, y0: e.clientY, moved: false, ox, oy }; });
        stage.addEventListener("pointermove", (e) => { if (!drag) return; if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return; drag.moved = true; const [px, py] = at(e), x = clamp(px - drag.ox, 1, 99), y = clamp(py - drag.oy, 1, 100); drag.x = x; drag.y = y; if (!pRaf) pRaf = requestAnimationFrame(pinDraw); });
        let pRaf = 0; const pinDraw = () => { pRaf = 0; if (!drag || !drag.moved) return; const t = thingOf(drag.h), l = drag.x + "%", tp = drag.y + "%"; drag.b.style.left = l; drag.b.style.top = tp; if (t) { t.classList.add("drag"); [t, $(`[data-rf="${drag.h}"]`, things)].forEach((e) => { if (e) { e.style.left = l; e.style.top = tp; } });
          const lay = t.closest(".rm-rugs"), it = lay && R.scene().find((q) => q.h === drag.h), im = floorGot.get(floorKey()); if (it && im) { const off = hiddenRug({ ...it, x: drag.x, y: drag.y }); if ((lay.dataset.floor === "") !== off) { lay.dataset.floor = off ? "" : floorKey(); lay.setAttribute("style", off ? "" : floorCss(im.src)); } } } };
        let dragged = 0; // a drag is not also a click
        /* where it stands now, and that it takes the place of what stood there in the photo */
        const moved = (h) => { const i = R.scene().findIndex((x) => x.h === h); if (i >= 0) say(R.pinNote || `Punkt ${i + 1} är flyttad.`); };
        const endDrag = () => { if (!drag) return; const d = drag; drag = null; if (d.moved) { dragged = Date.now(); sel = d.h; R.movePin(d.h, d.x, d.y); moved(d.h); } };
        stage.addEventListener("pointerup", endDrag); stage.addEventListener("pointercancel", () => { drag = null; paint(); });
        // a tap, a click or Enter on a pin chooses it; a tap elsewhere in the picture moves the chosen one there
        stage.addEventListener("click", (e) => { if (!e.target.isConnected || e.target.closest("button:not([data-pin]):not([data-thing]), a, label")) return; /* the buttons on the picture ("Föreslå saker") are not a tap in the room */
          const pb = e.target.closest("[data-pin]"); if (pb) { if (Date.now() - dragged > 300) select(sel === pb.dataset.pin && e.detail !== 0 ? null : pb.dataset.pin); return; }
          if (Date.now() - dragged <= 300) return; /* the end of a drag of the thing itself */
          const tb = e.target.closest("[data-thing]"); if (tb) { select(sel === tb.dataset.thing ? null : tb.dataset.thing); return; } /* a tap on a thing chooses it (a rug and a curtain let the tap through: see the stylesheet) */
          if (!sel) { say(R.scene().length ? "Vill du flytta något? Tryck först på dess siffra." : "Lägg till en sak först."); return; } const [x, y] = at(e); R.movePin(sel, x, y); moved(sel); });
        marks.addEventListener("keydown", (e) => { const b = e.target.closest("[data-pin]"); if (!b) return; const h = b.dataset.pin, it = R.scene().find((x) => x.h === h); if (!it) return;
          const st = e.shiftKey ? 5 : 1, mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
          if (mv) { e.preventDefault(); sel = h; R.movePin(h, it.x + mv[0], it.y + mv[1]); const n = R.scene().find((x) => x.h === h); if (n) say(`${Math.round(n.x)} % från vänster, ${Math.round(n.y)} % ned, ${onSurf(n)}.${R.pinNote ? " " + R.pinNote : ""}`); return; }
          if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); R.remove(h); say(`${name(h)} är borttagen.`, true); const f = $("[data-pin]", marks); if (f) f.focus(); else undoB.focus(); return; }
          if ((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z")) { e.preventDefault(); if (R.undo()) { say("Klart, ångrat."); const f = $(`[data-pin="${h}"]`, marks) || $("[data-pin]", marks); if (f) f.focus(); } return; }
          if (e.key === "Escape") { select(null); } });
        $("#plList", root).addEventListener("click", (e) => { const d = e.target.closest("[data-del]"); if (!d) return; const h = d.dataset.del; if (sel === h) sel = null; R.remove(h); say(`${name(h)} är borttagen.`, true); undoB.focus({ preventScroll: true }); });
        $("#plList", root).addEventListener("click", (e) => { const b = e.target.closest("[data-pick]"); if (!b) return;
          { const l = R.scene(), i = l.findIndex((x) => x.h === b.dataset.pick); if (i >= PLACE_MAX) { const out = l[PLACE_MAX - 1]; const [it] = l.splice(i, 1); l.splice(PLACE_MAX - 1, 0, it); R.saveScene(l, true); sel = it.h; paint(); say(`${name(it.h)} är med i bilden nu. ${name(out.h)} väntar.`); const f = $(`[data-pick="${it.h}"]`, root); if (f) f.focus({ preventScroll: true }); return; } }
          select(b.dataset.pick, false, true); if (innerWidth <= 900) stage.scrollIntoView({ block: "nearest", behavior: calmNow() ? "auto" : "smooth" }); });
        $("#plAdd", root).addEventListener("click", () => R.openPicker());
        $("#plSave", root).addEventListener("click", async (e) => { const b = e.currentTarget; if (b.disabled) return; if (R.kept()) { savedSay(); return; } b.disabled = true;
          try { if (await R.saveRoom()) savedSay(); } catch (x) { RQ.toast("Bilden gick inte att spara i den här webbläsaren."); } b.disabled = false; paintKept(); });
        $("#plShow", root).addEventListener("click", async (e) => { const b = e.currentTarget; if (b.disabled) return; b.disabled = true;
          try { const bg = await imgOf(R.url()); await showSomeone(bg, await drawScene(bg, R.scene().slice(0, PLACE_MAX), 1200, lightFilter, true)); }
          catch (x) { RQ.toast("Bilden gick inte att göra i den här webbläsaren."); } b.disabled = false; });
        $("#plBuyAll", root).addEventListener("click", (e) => { const pins = R.pins(); if (pins.length && RQ.addMany) RQ.addMany(pins.map((x) => x.h + "::" + (x.v || 0)), e.currentTarget, "Allt i rummet"); });
        undoB.addEventListener("click", () => { if (!R.undo()) return; say("Klart, den är tillbaka."); const f = $("[data-pin]", marks); if (f) f.focus({ preventScroll: true }); });
        $("#plOut", root).addEventListener("click", (e) => { if (e.target.closest("#plTable")) { const ts = R.leftOut().filter((h) => RQ.byHandle(h) && !R.inScene(h)); R._leftOut = []; R.group(() => ts.forEach((h) => R.add(h, true))); const f0 = ts.find((h) => R.scene().slice(0, PLACE_MAX).some((x) => x.h === h));
            if (f0) { select(f0); say("Tryck i bilden där bordet är."); const f1 = $(`[data-pin="${f0}"]`, marks); if (f1) f1.focus({ preventScroll: true }); if (stage.getBoundingClientRect().top < 60) stage.scrollIntoView({ block: "center", behavior: calmNow() ? "auto" : "smooth" }); } return; }
          if (!e.target.closest("#plLater")) return; const lt = (R._later || []).filter((h) => RQ.byHandle(h) && !R.inScene(h)); R._later = [];
          R.group(() => lt.forEach((h) => R.add(h, true))); say(`${lt.map(name).join(", ")} är med nu.`); const f = $("[data-pin]", marks); if (f) f.focus({ preventScroll: true }); });
        /* "Få ett förslag" on the empty Mitt rum: the room is chosen, so the suggestion comes by itself */
        if (RQ.ss && RQ.ss.get("rumiq-room-suggest")) { RQ.ss.set("rumiq-room-suggest", ""); setTimeout(() => { if (!root.isConnected || R.scene().length) return; const s2 = $("#plSuggest", root); if (s2) s2.click(); }, 450); }
        $("#plEmpty", root).addEventListener("click", (e) => { if (e.target.closest("[data-pl-add]")) R.openPicker(); else if (e.target.closest("[data-pl-suggest]")) { const s2 = $("#plSuggest", root); if (s2) s2.click(); } });
        $("#plList", root).addEventListener("click", (e) => { if (!e.target.closest("#plSuggest")) return; const set = R.suggestSet(); const hs = set.items.slice(0, PLACE_MAX).map((x) => x.h);
          if (!hs.length) { say("Vi hittade inget som passar just det här rummet. Lägg till en sak själv."); return; }
          sugSeen = hs.slice(); R.group(() => hs.forEach((h) => R.add(h, true))); say(`${hs.length} saker föreslagna, ${kr(hs.reduce((t, h) => t + RQ.byHandle(h).price, 0))}. Flytta punkterna dit du vill ha dem.`); sugKey = R.scene().slice(0, PLACE_MAX).map((x) => x.h).join(); $("#plAgain", root).hidden = false; const f = $("[data-pin]", marks); if (f) f.focus({ preventScroll: true }); });
        /* another set while the suggestion stands untouched: it takes the first one's place, and Ångra brings that one back */
        $("#plAgain", root).addEventListener("click", () => { const was = R.scene(), old = was.map((x) => x.h), held = document.activeElement === $("#plAgain", root), price = (l) => kr(l.reduce((t, h) => t + RQ.byHandle(h).price, 0)); let hs = [];
          R.group(() => { R.saveScene([]); let set = R.suggestSet({ avoid: sugSeen }); hs = set.items.slice(0, PLACE_MAX).map((x) => x.h);
            if (!hs.length || hs.slice().sort().join() === old.slice().sort().join()) { sugSeen = old.slice(); hs = R.suggestSet({ avoid: old }).items.slice(0, PLACE_MAX).map((x) => x.h); }
            if (!hs.length) { R.saveScene(was); return; } hs.forEach((h) => R.add(h, true)); });
          if (!hs.length) { say("Det här är det vi har för rummet just nu."); return; }
          sugSeen = [...new Set([...sugSeen, ...hs])].slice(-14); sugKey = R.scene().slice(0, PLACE_MAX).map((x) => x.h).join(); select(null, true); inner.classList.remove("swapin"); void inner.offsetWidth; inner.classList.add("swapin");
          say(`Nytt förslag: ${hs.length === 1 ? "1 sak" : hs.length + " saker"}, ${price(hs)}.`); if (held) $("#plAgain", root).focus({ preventScroll: true }); });
        /* a phone: the chosen thing's controls sit right under the picture, so they are in view above the dock (review M3) */
        stage.addEventListener("scroll", () => { if (stage.scrollWidth > stage.clientWidth + 2) seen = (stage.scrollLeft + stage.clientWidth / 2) / inner.offsetWidth; requestAnimationFrame(edges); }, { passive: true });
        // a phone: the picture twice as wide (swipe sideways), so pins close together are easy to tell apart and to place
        const zoomTo = (h, now) => { const it = h && R.scene().find((x) => x.h === h); if (!it || stage.scrollWidth <= stage.clientWidth + 2) return; stage.scrollTo({ left: Math.max(0, inner.offsetWidth * it.x / 100 - stage.clientWidth / 2), behavior: now || calmNow() ? "auto" : "smooth" }); }; /* a phone shows the room tall and wider than the screen: it follows the chosen pin */
        /* Justera själv: the editor (size, turn, order, save as a look). Back comes here again (the popstate handler below) */
        $("#plEdit", root).addEventListener("click", () => { try { history.pushState({ rqWay: "edit" }, "", location.href); R._wayPushed = true; } catch (x) {} R.setWay("edit"); RQ.router(); scrollTo(0, 0); });
        const zoomB = $("#plZoom", root), setZoom = (on, fromBack) => { const was = stage.classList.contains("big"); stage.classList.toggle("big", on); zoomB.setAttribute("aria-pressed", on); zoomB.textContent = on ? "Visa hela bilden" : "Förstora bilden";
          /* Back takes the enlarged picture away instead of leaving the room (review 3 dec) */
          try { if (on && !was) history.pushState({ rqZoom: 1 }, "", location.href); else if (!on && was && !fromBack && history.state && history.state.rqZoom) history.back(); } catch (x) {} };
        zoomB.addEventListener("click", () => { setZoom(!stage.classList.contains("big")); zoomTo(sel || (R.scene()[0] || {}).h); });
        const zoomBack = (e) => { if (!stage.isConnected) { window.removeEventListener("popstate", zoomBack); return; } if (stage.classList.contains("big") && !(e.state && e.state.rqZoom)) setZoom(false, true); };
        window.addEventListener("popstate", zoomBack);
        /* a phone: the bar with Skapa bilden belongs to the tool, so it steps aside when you have scrolled past it to the foot of the site */
        const goBar = $(".pl-go", root), grid = $(".pl-grid", root);
        if (goBar && grid && "IntersectionObserver" in window) { let past = false, foot = false; const set = () => goBar.classList.toggle("aside", past || foot), site = document.querySelector("footer.site");
          new IntersectionObserver(([e]) => { past = !e.isIntersecting; set(); }, { rootMargin: "0px 0px -35% 0px" }).observe(grid);
          if (site) new IntersectionObserver(([e], o) => { if (!goBar.isConnected) return o.disconnect(); foot = e.isIntersecting; set(); }, { rootMargin: "0px 0px -90px 0px" }).observe(site); }
        $("#plCreate", root).addEventListener("click", async () => {
          const detail = { pins: R.pins(), room: { src: R.url(), w: room.w, h: room.h, type: room.type || null, sample: !!room.sample, map: room.map || null, known: room.known || null } };
          const ev = new CustomEvent("rq-place-create", { detail, cancelable: true }); document.dispatchEvent(ev); if (ev.defaultPrevented) return; // the AI side makes the picture
          const res = $("#plResult", root); res.hidden = false; res.innerHTML = `<p class="small">Gör förhandsvisningen …</p>`;
          const u = await R.preview(1400); if (!u || !document.contains(res)) return; const pins = R.pins(), all = pins.every((x) => x.scale.sure), tot = sumOf(pins);
          res.innerHTML = `<figure class="pl-prev"><img src="${u}" alt="Förhandsvisning: ${room.sample ? "rummet" : "ditt rum"} med ${esc(pins.map((x) => name(x.h)).join(", "))}"><figcaption><b>Förhandsvisning – så här blir bilden när AI:n är på</b><span>Sakerna är där du satte punkterna, i ${all ? "rätt" : "ungefärlig"} storlek. AI:n ställer, lägger eller hänger upp dem så att de passar rummet. Ingenting har skickats.</span></figcaption></figure>
            <div class="pl-res-a"><button type="button" class="btn" id="plBuy">Köp allt i bilden · ${kr(tot)}</button><button type="button" class="tlink" id="plAgain">Ändra punkterna</button></div>`;
          $("#plBuy", res).addEventListener("click", (e2) => RQ.addMany && RQ.addMany(pins.map((x) => x.h + "::" + (x.v || 0)), e2.currentTarget, "Allt i bilden"));
          $("#plAgain", res).addEventListener("click", () => { res.hidden = true; stage.scrollIntoView({ block: "nearest", behavior: calmNow() ? "auto" : "smooth" }); const f = $("[data-pin]", marks); if (f) f.focus({ preventScroll: true }); });
          res.scrollIntoView({ block: "start", behavior: calmNow() ? "auto" : "smooth" }); const h2 = $("figcaption b", res); if (h2) { h2.tabIndex = -1; h2.focus({ preventScroll: true }); } });
        let rw = 0; const ro = window.ResizeObserver ? new ResizeObserver(() => { const w = inner.offsetWidth; if (w && Math.abs(w - rw) > 1 && !drag) { const turned = rw; rw = w; paint(); if (turned) middle(); } }) : null; if (ro) ro.observe(inner); /* pins pushed apart in pixels: again when the picture changes size */
        const onRoom = (e) => { if (e.detail === "scene" && R._quiet) return; if (e.detail === "scene") { paint(); follow(); } else if (e.detail === "room") RQ.router(); };
        document.addEventListener("rq-room", onRoom); R._readOld();
        // a thing that just came (a product page, the picker) is chosen, so the next tap in the picture puts it there
        const nw = RQ.ss && RQ.ss.get("rumiq-room-new"); if (nw && R.inScene(nw)) { RQ.ss.set("rumiq-room-new", ""); sel = nw;
          const l = R.scene(), i = l.findIndex((x) => x.h === nw); if (i >= PLACE_MAX) { const [it] = l.splice(i, 1); l.splice(PLACE_MAX - 1, 0, it); R.saveScene(l, true); } } // the five are full: the one you came with takes the fifth place
        paint(); requestAnimationFrame(() => { if (sel && R.scene().length && stage.scrollWidth > stage.clientWidth + 2) return zoomTo(sel, true); middle(); });
        if (sel) say(`Punkt ${R.scene().findIndex((x) => x.h === sel) + 1} är vald. Tryck i bilden där saken ska vara.`); else if (R.scene().length) say(narrow.matches && inner.offsetWidth > stage.clientWidth + 2 ? "Tryck på en sak och sedan där du vill ha den, eller dra i punkten. Svep för att se hela rummet." : "Dra en sak dit du vill ha den, eller tryck på den och sedan i bilden."); /* a first instruction (review P5, N3) */
        return () => { document.removeEventListener("rq-room", onRoom); if (ro) ro.disconnect(); if (keptT) { clearTimeout(keptT); freshen(); } };
      },
    };
  };
  /* the two ways in Mitt rum share one address: Justera själv puts an entry in the history, so Back and Forward move between them */
  addEventListener("popstate", (e) => { if (!/^(mitt-rum|studio)/.test((RQ.currentRoute && RQ.currentRoute()) || "")) return;
    const toEdit = !!(e.state && e.state.rqWay === "edit"); if (!toEdit && !R._wayPushed) return; const want = toEdit ? "edit" : "place"; if (!toEdit) R._wayPushed = false; if (!room || R.way() === want) return; R.setWay(want); setTimeout(() => { RQ.router(); scrollTo(0, 0); }); });
  V.myRoom = (pre) => {
    /* the thing you came with from a product page while there was no room yet ("Prova med ett exempelrum", or your own photo):
       it goes in as soon as there is a room, in Placera och skapa as in Justera själv, and it is the chosen one (review B1) */
    let preV = null; /* ?val=salvia: used once, then taken out of the address, so that a colour changed in the room stays changed */
    if (pre && RQ.byHandle(pre)) { try { const q = new URLSearchParams(location.search); preV = S.variantFrom(RQ.byHandle(pre), q.get("val")); if (preV != null) { q.delete("val"); const s = q.toString(); history.replaceState(history.state, "", location.pathname + (s ? "?" + s : "") + location.hash); } } catch (e) {} }
    if (!pre && room && RQ.ss) { const p0 = RQ.ss.get("rumiq-room-pre"); if (p0) { RQ.ss.set("rumiq-room-pre", ""); const [h0, v0] = p0.split("::"); if (RQ.byHandle(h0)) { pre = h0; if (v0) preV = +v0; } } }
    if (pre && RQ.byHandle(pre) && room && (R.tryIn(pre, preV) || R.inScene(pre))) RQ.ss && RQ.ss.set("rumiq-room-new", pre);
    if (pre && RQ.byHandle(pre) && !room) RQ.ss && RQ.ss.set("rumiq-room-pre", pre + (preV != null ? "::" + preV : ""));
    if (room && R.way() === "place") return placeView(pre); // Placera och skapa is the main way; the editor is "Justera själv"
    const want = pre && RQ.byHandle(pre) && !room ? asV(RQ.byHandle(pre), preV) : null; // came from a product without a room yet
    const more = `<nav class="rm-more" aria-label="Fler sätt att välja">${room ? `<button type="button" class="chip rm-toplace" id="rmToPlace">${ICO.spark}<span>Placera och skapa</span></button>` : ""}<a class="chip" href="#svep">Svep fram din stil</a><a class="chip" href="#hitta-ratt">Hitta rätt</a><a class="chip" href="#studio-stylist">Fråga stylisten</a></nav>`;
    return {
      title: pre && RQ.byHandle(pre) ? `${RQ.byHandle(pre).name} i ditt rum · RumIQ` : "Mitt rum · RumIQ",
      html: `<section class="wrap rm-top${room ? " has-room" : ""}">${RQ.crumbs([["Hem", "hem"], ["Studio", "studio"], ["Mitt rum"]])}<div class="rm-title"><h1 class="h1">Mitt rum</h1>${room ? projChips() : ""}${room ? `<p class="lead">Sakerna hamnar där de hör hemma: lampor på bord, plädar i soffan och tavlor på väggen. Flytta dem som du vill.</p>` : ""}</div>
        </section>
        ${room ? `<section class="rm wrap">
          <div class="rm-stagewrap" id="rmWrap" style="--ar:${(room.w / room.h).toFixed(4)}">
            <div class="rm-stage" id="rmStage" data-sun="${(mapOf() || GENERIC).sun}" style="--ar:${(room.w / room.h).toFixed(4)};aspect-ratio:${room.w} / ${room.h}">
              <p class="sr" id="rmSaid" role="status"></p><div class="rm-canvas" id="rmCanvas"><img class="rm-bg" src="${R.url()}" alt="${room.sample ? "Exempelrummet" : "Ditt rum"}" draggable="false" decoding="async"><div class="rm-items" id="rmItems"></div><svg class="rm-area" id="rmArea" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points=""/></svg><span class="rm-arealab" id="rmAreaLab" aria-hidden="true" hidden></span>
                <div class="rm-ruler" id="rmRuler" hidden><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="0" y1="0" x2="0" y2="0"/></svg><button type="button" class="rm-rh" data-end="1" aria-label="Linjens ena ände. Piltangenterna flyttar den."></button><button type="button" class="rm-rh" data-end="2" aria-label="Linjens andra ände. Piltangenterna flyttar den."></button><span class="rm-rlab" id="rmRLab"></span></div></div>
              <p class="rm-rhint" id="rmRHint" role="status" hidden>Dra linjen över något du vet längden på, som en dörr.</p>
              <button type="button" class="rm-hold" id="rmHold" aria-label="Håll för före, så ser du rummet utan produkterna">${ICO.eye}<span>Håll för före</span></button>
              <button type="button" class="rm-zoom" id="rmZoom" hidden>${ICO.fit}<span>Hela rummet</span></button>
              <button type="button" class="rm-undo" id="rmUndo" aria-keyshortcuts="Control+Z" hidden>${ICO.undo}<span>Ångra</span></button>
              <span class="rm-pos" id="rmPos" aria-hidden="true" hidden><i></i></span>
              <div class="rm-emptyhint" id="rmHint" hidden>${!room.sample && !room.type ? `<p id="rmHintT">Vilket rum är det?</p><div class="chips rm-hintask">${TYPES.map(([id, n]) => `<button type="button" class="chip" data-roomtype="${id}">${n}</button>`).join("")}</div>` : `<p id="rmHintT">${room.sample ? "Exempelrummet är tomt." : "Rummet är tomt."}</p>`}<button class="btn sm light" type="button" id="rmSuggest0"${!room.sample && !room.type ? " hidden" : ""}>${ICO.wand}Inred åt mig</button></div>
            </div>
            <p class="rm-first" id="rmFirst" role="status" hidden></p>
            <div class="rm-tools">
              <button type="button" class="rm-tool" id="rmAdd">${ICO.plus}<span>Lägg till</span></button>
              <button type="button" class="rm-tool" id="rmSuggest">${ICO.wand}<span>Inred åt mig</span></button>
              <button type="button" class="rm-tool" id="rmSave">${ICO.save}<span>Spara</span></button>
              <div class="rm-morewrap"><button type="button" class="rm-tool" id="rmMore" aria-haspopup="true" aria-expanded="false" aria-controls="rmMenu">${ICO.more}<span>Mer</span></button>
                <div class="rm-menu" id="rmMenu" role="menu" aria-label="Mer" hidden>
                  <button type="button" role="menuitem" class="rm-ai" data-ai-create>${ICO.spark}<span>Skapa AI-bild<small>Rummet med sakerna, i rätt ljus</small></span></button>
                  <a role="menuitem" href="#mala-vaggen">${ICO.roll}<span>Måla väggen<small>Se en ny färg direkt</small></span></a>
                  <button type="button" role="menuitem" id="rmShow">${ICO.share}<span>Visa någon<small>Före och efter i en bild</small></span></button>
                  <button type="button" role="menuitemcheckbox" id="rmBefore" aria-checked="false">${ICO.eye}<span>Visa före<small>Rummet utan sakerna</small></span></button>
                  ${sampleMap() ? "" : `<button type="button" role="menuitem" data-measure>${ICO.ruler}<span>Känd längd i bilden<small>Rätt skala för produkter med mått</small></span></button>`}
                  <button type="button" role="menuitem" id="rmLib">${ICO.save}<span>Alla bilder<small>AI-bilder och sparade rum, i din profil</small></span></button>
                  <button type="button" role="menuitem" data-room-setup>${ICO.swap}<span>Byt rum<small>Ny bild eller ett exempelrum</small></span></button>
                </div></div>
            </div>
            <div class="rm-act" id="rmAct" role="group" aria-label="Den valda saken" hidden>
              <div class="rm-acth"><b id="rmActName"></b><button type="button" class="rm-bytbtn" data-swap-open>${ICO.swapx}<span>Byt</span></button><span class="rm-on"><span id="rmOnL2">Står på</span><select id="rmOn2" aria-labelledby="rmOnL2"></select><b class="rm-on1" id="rmOn2b" hidden></b></span></div>
              <button type="button" data-act="smaller">${ICO.minus}<span>Mindre</span></button>
              <button type="button" data-act="bigger">${ICO.plus}<span>Större</span></button>
              <button type="button" data-act="flip">${ICO.flip}<span>Vänd</span></button>
              <button type="button" data-act="order" id="rmActOrderB" aria-label="Lägg bakom">${ICO.front}<span id="rmActOrder">Bakom</span></button>
              <button type="button" data-act="del">${ICO.trash}<span>Ta bort</span></button>
              <button type="button" data-act="done" class="on">${ICO.check}<span>Klar</span></button>
            </div>
            <div class="rm-swap" id="rmSwap" role="region" aria-label="Byt" hidden></div>
            <div class="rm-sugg" id="rmSugg" role="region" aria-label="Förslag" hidden></div>
            <div class="rm-measure" id="rmMeasure" role="group" aria-label="Känd längd i bilden" hidden>
              <label class="rm-len"><span>Längd</span><input type="number" id="rmLen" inputmode="decimal" min="10" max="2000" step="1" value="200"><span>cm</span></label>
              <div class="rm-mbtns"><button type="button" class="btn sm ghost" id="rmMOff" hidden>Ta bort</button><button type="button" class="btn sm ghost" id="rmMCancel">Avbryt</button><button type="button" class="btn sm" id="rmMDone">Klar</button></div>
            </div>
            ${!room.sample && !room.type ? `<div class="rm-ask" id="rmAsk"><span>Vilket rum är det?</span><div class="chips">${TYPES.map(([id, n]) => `<button type="button" class="chip" data-roomtype="${id}">${n}</button>`).join("")}</div></div>` : ""}
            <p class="caption"><span id="rmScale"></span> ${room.sample ? "Ljuset på produkterna följer rummets ljus." : "Ljuset på produkterna anpassas efter ditt foto."} <span class="rm-keys">Med tangentbordet: piltangenterna flyttar, plus och minus ändrar storlek och ${/Mac|iPhone|iPad/.test(navigator.platform || "") ? "⌘Z" : "Ctrl+Z"} ångrar.</span></p>
            ${more}
          </div>
          <aside class="rm-side">
            <div class="rm-buy">
              <div class="sum total"><span>Hela rummet</span><span id="rmTotal">0 kr</span></div>
              <button class="btn block" type="button" id="rmCart">Lägg allt i varukorgen</button>
            </div>
            ${RQ.ai ? RQ.ai.card() : ""}
            <div class="rm-sel" id="rmSel" hidden>
              <div class="rm-sel-h"><img id="rmSelImg" alt=""><div><b id="rmSelName"></b><span id="rmSelPrice"></span></div><a class="tlink" id="rmSelLink" href="#">Visa</a></div>
              <button type="button" class="btn ghost block rm-bytdesk" data-swap-open>${ICO.swapx}<span>Byt eller jämför</span></button>
              <div class="range-row rm-onrow"><span id="rmOnL">Står på</span><span class="rm-on"><select id="rmOn" aria-labelledby="rmOnL"></select><b class="rm-on1" id="rmOnb" hidden></b></span></div>
              <p class="small rm-real" id="rmReal"></p>
              <div class="range-row"><span>Storlek</span><input type="range" id="rmSize" min="3" max="96" step=".1" aria-label="Storlek"></div>
              <div class="range-row"><span>Ljusstyrka</span><input type="range" id="rmLight" min="60" max="135" aria-label="Ljusstyrka"></div>
              <div class="range-row rm-move" role="group" aria-label="Flytta"><span aria-hidden="true">Flytta</span><div><button type="button" class="chip" data-mv="-2,0" aria-label="Flytta åt vänster">←</button><button type="button" class="chip" data-mv="0,-2" aria-label="Flytta uppåt">↑</button><button type="button" class="chip" data-mv="0,2" aria-label="Flytta nedåt">↓</button><button type="button" class="chip" data-mv="2,0" aria-label="Flytta åt höger">→</button></div></div>
              <div class="rm-sel-a"><button type="button" class="chip" id="rmFlip">${ICO.flip}Spegelvänd</button><button type="button" class="chip" id="rmFront">${ICO.front}Längst fram</button><button type="button" class="chip" id="rmBack">${ICO.back}Längst bak</button><button type="button" class="chip" id="rmDel">${ICO.trash}Ta bort</button></div>
            </div>
            <div class="rm-listhead"><h2 class="h3">I rummet</h2><span class="small" id="rmCount"></span></div>
            <ul class="rm-list" id="rmList"></ul>
            <div class="rm-harm" id="rmHarm" hidden><div class="harmony"><span class="eyebrow">Går ihop</span><div class="meter"><i id="rmHm" style="width:0"></i></div><b id="rmHmv">0</b></div><p class="small" id="rmHmt"></p></div>
            <div class="rm-foot">
              <button class="btn ghost block" type="button" id="rmLook" hidden>Spara som look</button>
              <p class="small">Du väljer antal och ser frakt i kassan innan du betalar.</p>
            </div>
          </aside>
        </section>
        <div class="buybar rm-bar" id="rmBar"><div class="bb-t"><b>Hela rummet</b><span id="rmBarSum">0 kr</span></div><button class="btn sm" type="button" id="rmCart2">Lägg allt i varukorgen</button></div>
        <section class="sec tight kalk"><div class="wrap"><div class="sec-row"><div class="sec-head"><h2 class="h2">Passar ${room.sample ? "rummet" : "ditt rum"}</h2><p>Sorterat efter hur väl färgerna går ihop med ${room.sample ? "rummet" : "ditt foto"}. Ställ in en av dem med Lägg till vid rummet.</p></div><a class="link" href="#butik">Hela butiken</a></div><div id="rmCols"></div><div id="rmFits"></div></div></section>`
        : `<section class="wrap" style="padding-bottom:2.5rem">${S._wish.length ? guestBar() : ""}${setupBlock(want)}${S._wish.length ? "" : guestBar()}</section>${startWays()}`}`,
      mount(root) {
        document.body.classList.add("on-room");
        document.body.classList.toggle("room-empty", !room);
        if (!room) return () => document.body.classList.remove("on-room", "room-empty");
        const pre2 = RQ.ss && RQ.ss.get("rumiq-room-pre"); if (pre2) { RQ.ss.set("rumiq-room-pre", ""); const [h2, v2] = pre2.split("::"); if (R.add(h2, true, v2 ? +v2 : null)) RQ.ss.set("rumiq-room-new", h2); }
        const stage = $("#rmStage", root), canvas = $("#rmCanvas", root), wrap = $("#rmItems", root), box = $("#rmWrap", root);
        // the thing you came with from a product page lands, and is the one that is selected
        const fresh0 = (RQ.ss && RQ.ss.get("rumiq-room-new")) || "";
        let sel = fresh0 && R.inScene(fresh0) ? fresh0 : null;
        const paintCart = []; // the add-all buttons follow the cart and the room (addAllBtn)
        if (fresh0) setTimeout(() => RQ.ss.set("rumiq-room-new", ""), 1600); // kept a moment: the view may be drawn twice on the way in
        if (R._tookPlace && R.inScene(R._tookPlace.by)) { const tp = R._tookPlace; R._tookPlace = null; ls.set("rumiq-room-landed", true); setTimeout(() => RQ.toast(`${esc(RQ.byHandle(tp.by).name)} står där ${esc(RQ.byHandle(tp.of).name)} stod. Du kan ångra i rummet.`), 700); } // R5: it took the place of one of its sort
        if (fresh0 && R.lastMoved === fresh0 && R.inScene(fresh0)) { R.lastMoved = null; ls.set("rumiq-room-landed", true); setTimeout(() => RQ.toast(`Där var det fullt, så ${esc(RQ.byHandle(fresh0).name)} står på golvet. Dra den dit du vill.`), 700); } // it came from a product page: say why it is not on the table
        const colsHtml = () => { const c = R.read(); return c && c.pal.length ? `<div class="rm-colors"><div class="palette" role="img" aria-label="Färgerna i ${room.sample ? "rummet" : "ditt rum"}">${c.pal.map((t) => `<i style="background:${t}"></i>`).join("")}</div><div><h3>Färgerna i ${room.sample ? "rummet" : "ditt rum"}</h3><p>${c.text} ${c.tip}</p></div></div>` : ""; };
        const fits = () => { $("#rmCols", root).innerHTML = colsHtml(); const t = room.type; const list = RQ.PRODUCTS.map((p) => ({ p, m: (match(p) || 0) + (t && p.rooms.includes(t) ? 100 : 0) })).sort((a, b) => b.m - a.m).slice(0, 6).map((x) => x.p); $("#rmFits", root).innerHTML = RQ.grid(list, "three"); RQ.markImages && RQ.markImages(root); };
        /* things land softly the first time they are put in the room */
        const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
        // things carried over to a new photo all land (and the view fits all of them)
        const seen = new Set(R._landRow ? [] : R.scene().map((it) => it.h)); if (fresh0) seen.delete(fresh0); R._landRow = false;
        let shown = R.total();
        const count = (to) => { // the room's price counts up while the things land
          const els = [$("#rmTotal", root)], from = shown; shown = to;
          if (calm() || from === to) { els[0].textContent = kr(to); return; }
          const t0 = performance.now(), step = (t) => { const k = Math.min(1, (t - t0) / 600), v = Math.round((from + (to - from) * (1 - (1 - k) ** 3)) / 10) * 10; els[0].textContent = kr(k === 1 ? to : v); if (k < 1 && els[0].isConnected) requestAnimationFrame(step); };
          requestAnimationFrame(step);
        };

        /* ---- Känd längd i bilden: a line over something you know the length of, and that length */
        let meas = null, mdrag = null, byKey = false, escMeasure = null;
        const ruler = $("#rmRuler", root), lenIn = $("#rmLen", root);
        const lenPct = (m) => Math.hypot(m.x2 - m.x1, (m.y2 - m.y1) * room.h / room.w);
        const paintRuler = () => { if (!meas) return; const ln = $("line", ruler), [h1, h2] = $$(".rm-rh", ruler), lab = $("#rmRLab", root);
          ["x1", "y1", "x2", "y2"].forEach((k) => ln.setAttribute(k, meas[k]));
          h1.style.left = meas.x1 + "%"; h1.style.top = meas.y1 + "%"; h2.style.left = meas.x2 + "%"; h2.style.top = meas.y2 + "%";
          lab.style.left = (meas.x1 + meas.x2) / 2 + "%"; lab.style.top = (meas.y1 + meas.y2) / 2 + "%"; const v = parseFloat(String(lenIn.value).replace(",", ".")); lab.textContent = v > 0 ? `${Math.round(v)} cm` : "? cm"; };
        const measure = (on) => {
          if (on) { select(null); const K = room.known; const cx = view.on ? clamp((view.sw / 2 - view.tx) / (view.cw * view.z) * 100 - 12, 8, 92) : 30; // a first line in view, upright like a door frame
            meas = K ? { x1: K.x1, y1: K.y1, x2: K.x2, y2: K.y2 } : { x1: +cx.toFixed(1), y1: 38, x2: +cx.toFixed(1), y2: 84 }; lenIn.value = K ? K.cm : 200; $("#rmMOff", root).hidden = !K; paintRuler(); }
          else { meas = mdrag = null; }
          // while drawing, one finger draws the line instead of scrolling, and the things step back
          stage.classList.toggle("measuring", !!on); box.classList.toggle("measuring", !!on); if (on) stage.style.touchAction = "none"; else paintView(); ruler.hidden = $("#rmMeasure", root).hidden = $("#rmRHint", root).hidden = !on;
          if (on && innerWidth <= 900) stage.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" });
          if (on && byKey) setTimeout(() => $(".rm-rh", ruler).focus({ preventScroll: true }), 60); else if (!on) $("#rmMore", root).focus({ preventScroll: true });
        };
        root.addEventListener("keydown", () => { byKey = true; }, true); root.addEventListener("pointerdown", () => { byKey = false; }, true);
        ruler.addEventListener("keydown", (e) => { const hd = e.target.closest(".rm-rh"); if (!hd || !meas) return; const d = e.shiftKey ? 2 : 0.5, m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key]; if (!m) return; e.preventDefault();
          meas["x" + hd.dataset.end] = clamp(meas["x" + hd.dataset.end] + m[0], 0, 100); meas["y" + hd.dataset.end] = clamp(meas["y" + hd.dataset.end] + m[1], 0, 100); paintRuler(); });
        lenIn.addEventListener("input", paintRuler);
        lenIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("#rmMDone", root).click(); } });
        $("#rmMDone", root).addEventListener("click", () => { const cm = parseFloat(String(lenIn.value).replace(",", "."));
          if (!(cm >= 10 && cm <= 2000)) { RQ.toast("Skriv längden i centimeter, till exempel 200."); lenIn.focus(); return; }
          if (lenPct(meas) < 3) { RQ.toast("Dra linjen från ena änden till den andra av det du mäter."); return; }
          const K = { ...meas, cm }; measure(false); const done = R.setKnown(K);
          RQ.toast(done.length ? `Klart. ${done.length === 1 ? "1 sak" : done.length + " saker"} med mått står i rätt skala.` : "Klart. Produkter med mått visas i rätt skala."); });
        $("#rmMCancel", root).addEventListener("click", () => measure(false));
        $("#rmMOff", root).addEventListener("click", () => { measure(false); R.setKnown(null); RQ.toast("Längden är borttagen. Storlekarna är ungefärliga igen."); });
        root.addEventListener("click", (e) => { if (e.target.closest("[data-measure]")) { if (!sampleMap()) measure(true); return; } if (e.target.closest("[data-real]") && sel) R.update(sel, { real: true }); });
        document.addEventListener("keydown", escMeasure = (e) => { if (e.key === "Escape" && meas) { e.preventDefault(); measure(false); } });

        /* ---- the view of the room. On a phone the photo is shown as tall as the screen allows and you
           pan it sideways; "Hela rummet" shows all of it. Everything in the room is placed in % of the
           canvas, so positions are the same however the canvas is sized, moved or zoomed. */
        const view = { z: 1, tx: 0, ty: 0, cw: 0, ch: 0, sw: 0, sh: 0, on: false, whole: ls.get("rumiq-room-view", "") === "whole", can: false };
        const phone = () => innerWidth <= 900;
        const paintView = (glide) => {
          if (!view.on) { canvas.style.cssText = ""; stage.style.height = ""; stage.style.touchAction = ""; $("#rmPos", root).hidden = true; $("#rmZoom", root).hidden = true; stage.classList.remove("view"); return; }
          const w = view.cw * view.z, h = view.ch * view.z;
          view.tx = w <= view.sw ? (view.sw - w) / 2 : clamp(view.tx, view.sw - w, 0);
          view.ty = h <= view.sh ? (view.sh - h) / 2 : clamp(view.ty, view.sh - h, 0);
          canvas.classList.toggle("glide", !!glide && !calm());
          canvas.style.width = view.cw + "px"; canvas.style.height = view.ch + "px";
          canvas.style.transform = `translate3d(${view.tx.toFixed(1)}px,${view.ty.toFixed(1)}px,0) scale(${view.z.toFixed(3)})`;
          stage.style.touchAction = view.z > 1.01 ? "none" : "pan-y";
          const pos = $("#rmPos", root); pos.hidden = w <= view.sw + 1;
          if (!pos.hidden) { const i = pos.firstElementChild; i.style.width = (view.sw / w * 100).toFixed(1) + "%"; i.style.left = (-view.tx / w * 100).toFixed(1) + "%"; }
          const zb = $("#rmZoom", root); zb.hidden = !view.can; zb.lastElementChild.textContent = view.whole && view.z <= 1.01 ? "Närmare" : "Visa hela"; // "Hela rummet" is the bar's total (studio3 review minor 7)
          zb.setAttribute("aria-pressed", view.whole);
        };
        const layout = (keep) => {
          view.on = phone(); stage.classList.toggle("view", view.on);
          if (!view.on) { view.z = 1; view.tx = view.ty = 0; paintView(); return; }
          const ar = room.w / room.h, W = box.clientWidth, top = (document.querySelector("header") || {}).offsetHeight || 58;
          const drawer = document.body.classList.contains("picking-room") ? R.pickerHeight() + 10 : 0; // the picker is open under the room
          // on a short phone the room leaves space under it for the selected thing's bar (its name, Står på and the buttons) above the buy bar
          // the height you really see (Android's toolbar takes some of innerHeight; device review X5)
          const VH = Math.min(innerHeight, (window.visualViewport && visualViewport.height) || innerHeight);
          const below = drawer ? 0 : VH - (box.getBoundingClientRect().top + scrollY) - 184;
          const room4 = Math.max(200, VH - top - (drawer || 150)), h62 = Math.min(Math.round(VH * 0.62), room4, below > 260 ? below : 1e4);
          view.can = h62 * ar >= W * 1.2;                       // a wide photo: there is more to see when it is shown tall
          const near = view.can && !view.whole;
          view.sh = Math.round(view.fit && view.can ? clamp(view.fit, Math.min(W / ar, room4), h62) : near ? h62 : Math.min(W / ar, room4)); view.sw = W;
          view.cw = view.sh * ar; view.ch = view.sh;
          stage.style.height = view.sh + "px";
          if (!keep) { view.z = 1; const c = centre(R.scene()); view.tx = view.sw / 2 - c[0] / 100 * view.cw; view.ty = 0; }
          paintView();
        };
        /* several things land at once, wider than a phone shows: the camera starts at the left one and glides across while they
           land, one after the other, so you see every one arrive. 2 = touring, 1 = moved, false = stayed */
        /* a finger or the mouse on the room stops a glide where it is, and cancels the rest of a tour */
        let tourId = 0;
        const stopGlide = () => { tourId++; if (!view.on || !canvas.classList.contains("glide")) return; const m = new DOMMatrix(getComputedStyle(canvas).transform); view.tx = m.e; view.ty = m.f; canvas.classList.remove("glide", "tour"); paintView(); };
        const tour = (list) => { if (!view.on || list.length < 2 || calm()) return lookAt(list) ? 1 : false;
          const w = view.cw * view.z, xs = list.map((it) => it.x / 100 * w), lo = Math.min(...xs), hi = Math.max(...xs); if (hi - lo <= view.sw * 0.7) return lookAt(list) ? 1 : false;
          const c = centre(list); view.ty = clamp(view.sh / 2 - c[1] / 100 * view.ch * view.z, view.sh - view.ch * view.z, 0); view.tx = view.sw * 0.22 - lo; paintView(true);
          const id = ++tourId; setTimeout(() => { if (id !== tourId || !canvas.isConnected || drag || pan || pinch) return; canvas.classList.add("tour"); view.tx = view.sw * 0.78 - hi; paintView(true);
            setTimeout(() => { canvas.classList.remove("tour"); if (id === tourId && canvas.isConnected && !drag && !pan && !pinch && !sel) fitGroup(R.scene().filter((x) => list.some((n) => n.h === x.h))); }, 1700); }, 620); // and ends on all of them, large enough to tap
          return 2; };
        /* the whole picture at once (for this visit; "Närmare" goes back) */
        const wholeRoom = () => { view.whole = true; stage.classList.add("resize"); layout(); setTimeout(() => stage.classList.remove("resize"), 450); };
        /* a phone shows the group of things that just landed: as tall as possible, wide enough for all of them, and never so
           small that one of them is under 44 px to tap */
        const fitGroup = (list) => { if (!view.on || !list.length) return; const ar = room.w / room.h, lo = Math.min(...list.map((it) => it.x - it.w / 2)), hi = Math.max(...list.map((it) => it.x + it.w / 2));
          // (a tiny thing keeps a 44 px tap area of its own, site.css); your own photo is never shown closer than half its width, so you see your room around the things (studio2 review polish 7)
          const gw = clamp((hi - lo + 10) / 100, sampleMap() ? 0.2 : 0.5, 1);
          view.fit = view.sw / (gw * ar); view.whole = false; stage.classList.add("resize"); layout(true);
          const c = centre(list); view.tx = view.sw / 2 - c[0] / 100 * view.cw; view.ty = 0; paintView(true); setTimeout(() => stage.classList.remove("resize"), 450); };
        const centre = (list) => { if (!list.length) return [50, 50]; const xs = list.map((it) => it.x), ys = list.map((it) => it.y - (it.w * meta(itemOf(it))[2] * (it.sy || 1) * room.w / room.h) / 2); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; };
        /* the camera glides to where something stands */
        const lookAt = (list) => { if (!view.on || !list.length) return false; const c = centre(list), w = view.cw * view.z, h = view.ch * view.z, tx = view.tx, ty = view.ty;
          const x = c[0] / 100 * w + view.tx, y = c[1] / 100 * h + view.ty; if (x > view.sw * 0.22 && x < view.sw * 0.78 && y > view.sh * 0.1 && y < view.sh * 0.9 && list.length === 1) return false;
          view.tx = view.sw / 2 - c[0] / 100 * w; view.ty = view.sh / 2 - c[1] / 100 * h; paintView(true); return Math.abs(view.tx - tx) + Math.abs(view.ty - ty) > 8; };

        const tintHtml = (it, p) => { const t = R.tint(it); return t ? `<i class="rm-tint" aria-hidden="true" style="background:${esc(t)};-webkit-mask-image:url(${cutIn(p)});mask-image:url(${cutIn(p)});transform:scaleX(${it.flip ? -1 : 1})"></i>` : ""; };
        const draw = () => {
          const list = R.scene(), order = R.ordered(); let fresh = 0; const news = [];
          const nw = order.filter((it) => !seen.has(it.h)); if (nw.length === 1 && !mapOf() && !Object.keys(ls.get(LEARN, {}) || {}).length) sel = nw[0].h;
          const lane = new Map(nw.slice().sort((a, b) => a.x - b.x).map((it, i) => [it.h, i])); // several land from left to right
          wrap.innerHTML = layers(order, (it, i) => { const p = itemOf(it), kind = kindOf(p), isNew = !seen.has(it.h), r = meta(p)[2]; if (isNew) news.push(it);
            return `<div class="rm-item k-${kind}${sel === it.h ? " sel" : ""}${isNew && !calm() ? " land" : ""}" data-h="${it.h}" tabindex="0" role="button" aria-label="${esc(p.name)}. Dra för att flytta. Piltangenterna flyttar, plus och minus ändrar storlek, Delete tar bort." style="left:${it.x}%;top:${it.y}%;width:${it.w}%;--w:${it.w};z-index:${i + 1}${isNew && !calm() ? `;--i:${lane.get(it.h) ?? fresh++}` : ""}"><img src="${cutIn(p)}" alt="" draggable="false" style="${it.sy ? `aspect-ratio:1 / ${(r * it.sy).toFixed(3)};` : ""}transform:scaleX(${it.flip ? -1 : 1});filter:${lightFilter(it.light, it.h)}">${tintHtml(it, p)}</div>`; });
          paintFrame();
          const teach = news.length && !mapOf() && !Object.keys(ls.get(LEARN, {}) || {}).length; // own photo, nothing shown yet
          const whole = !!R._whole && Date.now() - R._whole < 6000 && !mapOf(); // a set in your own photo: first the whole room, calm (studio3 review N1)
          if (news.length && whole && view.on) { wholeRoom(); const f = $("#rmFirst", root); f.textContent = "Dra sakerna dit du vill ha dem."; f.hidden = false; }
          else if (news.length) { const t = tour(news); wrap.style.setProperty("--pre", t ? "360ms" : "90ms"); wrap.style.setProperty("--step", t === 2 ? "300ms" : "130ms");
            const f = $("#rmFirst", root);
            if (news.some((it) => it.row) && view.on) fitGroup(news); // they stand in a row: show all of them, large enough to tap
            if (teach) { f.textContent = news.some((it) => it.row) ? (news.some((it) => it.row && it.on === "bord") ? "Dra sakerna dit du vill ha dem. Står något fel, ändra under Står på." : "Dra sakerna dit du vill ha dem.") : "Dra den dit den ska stå och gör den lagom stor. Nästa sak följer efter."; f.hidden = false; f.classList.remove("go"); void f.offsetWidth; f.classList.add("go"); setTimeout(() => { if (f.isConnected) f.hidden = true; }, 9000); }
            else if (!ls.get("rumiq-room-landed", false)) { ls.set("rumiq-room-landed", true); f.textContent = "Så här kan det se ut hemma hos dig."; f.hidden = false; f.classList.remove("go"); void f.offsetWidth; f.classList.add("go"); setTimeout(() => { if (f.isConnected) f.hidden = true; }, 9000); } }
          list.forEach((it) => seen.add(it.h)); [...seen].forEach((h) => { if (!list.some((it) => it.h === h)) seen.delete(h); });
          if (!list.length) $("#rmFirst", root).hidden = true; // an empty room has its own question
          $("#rmHint", root).hidden = list.length > 0; $("#rmHold", root).hidden = !list.length; toastAt(); // nothing to compare with in an empty room (and messages move in beside it when it comes)
          { const ask = $("#rmAsk", root); if (ask) ask.hidden = !list.length && !!$(".rm-hintask", root); } // a new photo is asked about on the picture itself, where you look
          $("#rmList", root).innerHTML = list.length ? list.map((it) => { const p = itemOf(it); return `<li class="${sel === it.h ? "on" : ""}"><button type="button" class="rm-li" data-pick="${it.h}"><img ${RQ.vImg(RQ.byHandle(it.h), it.v || 0)} alt=""><span><b>${esc(p.name)}</b><span>${S.several(p) ? `${esc(p.variants[it.v || 0])} · ` : ""}${R.gone(it) ? "Slut just nu" : kr(p.price)}</span></span></button><button type="button" class="iconbtn" data-del="${it.h}" aria-label="Ta bort ${esc(p.name)} ur rummet">${ICO.trash}</button></li>`; }).join("") : `<li class="rm-none">Inget i rummet än. Tryck på <b>Inred åt mig</b> eller <b>Lägg till</b>.</li>`;
          const t = kr(R.total()); count(R.total()); const off = list.filter(R.gone).length; $("#rmBarSum", root).textContent = `${list.length} ${list.length === 1 ? "produkt" : "produkter"}${off ? `, ${off} slut` : ""} · ${t}`;
          $("#rmCount", root).textContent = list.length ? `${list.length} ${list.length === 1 ? "produkt" : "produkter"}` : "";
          $("#rmCart", root).disabled = $("#rmCart2", root).disabled = off === list.length; paintCart.forEach((f) => f());
          const hm = R.harmony(); $("#rmHarm", root).hidden = !hm; $("#rmLook", root).hidden = list.length < 2;
          if (hm) { $("#rmHm", root).style.width = hm.score + "%"; $("#rmHmv", root).textContent = hm.word; $("#rmHmt", root).textContent = hm.tip; }
          paintSel(); paintUndo(); paintFoot(); paintScale();
        };
        const paintScale = () => { if (!room) return; const K = room.known; $("#rmScale", root).innerHTML = sampleMap() ? "I exempelrummet visas produkter med mått i rätt skala. Andra storlekar är ungefärliga." : K ? `Produkter med mått visas i rätt skala, utifrån din längd på ${K.cm} cm. Andra storlekar är ungefärliga. <button type="button" class="tlink" data-measure>Ändra längden</button>` : mapOf() ? `Vi har läst av måtten i din bild, så storlekarna är ungefär rätt. <button type="button" class="tlink" data-measure>Känd längd i bilden</button> gör dem exakta.` : `Storleken är ungefärlig. <button type="button" class="tlink" data-measure>Känd längd i bilden</button> ger rätt skala för produkter med mått.`; };
        const paintSel = () => {
          const it = R.scene().find((x) => x.h === sel); const panel = $("#rmSel", root); panel.hidden = !it;
          $("#rmAct", root).hidden = !it; box.classList.toggle("picking", !!it);
          if (!it) return;
          const p = itemOf(it);
          { const im = $("#rmSelImg", root), v = RQ.varPic(RQ.byHandle(it.h), S.several(p) ? it.v || 0 : null); im.src = v ? v.thumb : RQ.img(p, 600); im.classList.toggle("cutph", !!(v && v.cut)); } $("#rmSelName", root).textContent = p.name; $("#rmSelPrice", root).textContent = R.gone(it) ? "Slut just nu" : kr(p.price);
          $("#rmSelLink", root).setAttribute("href", RQ.pHref(RQ.byHandle(it.h), it.v || null)); { const sz = $("#rmSize", root), [a, b] = span(it.h); sz.min = a.toFixed(1); sz.max = b.toFixed(1); sz.value = it.w; sz.dataset.base = it.w0 || spotFor(p, [], true).w; sizeText(sz);
            $('[data-act="bigger"]', root).setAttribute("aria-disabled", it.w >= b - 0.05); $('[data-act="smaller"]', root).setAttribute("aria-disabled", it.w <= a + 0.05); } $("#rmLight", root).value = it.light;
          $("#rmActOrder", root).textContent = it.back ? "Framför" : "Bakom"; $("#rmActOrderB", root).setAttribute("aria-label", it.back ? "Lägg framför" : "Lägg bakom");
          $("#rmActName", root).textContent = p.name; paintOn(it);
          // honest about size: true scale, or the measurements and how to get there, or approximate
          const z = measures(p); $("#rmReal", root).innerHTML = !z ? "Storleken är ungefärlig." : it.real ? (mapOf() && mapOf().foto && !k0() ? `${z}, ungefär i rätt skala. <button type="button" class="tlink" data-measure>Gör den exakt</button>` : `${z}, i rätt skala.`) : room && (room.known || mapOf()) ? `${z}. <button type="button" class="tlink" data-real>Rätt storlek</button>` : `${z}. <button type="button" class="tlink" data-measure>Visa i rätt skala</button>`;
        };
        /* "Står på: bord ▾": where the selected thing stands, and the other places it can be (one tap to correct a wrong guess) */
        const ON_WORD = (it, s) => (s === "vagg" ? "Hänger på" : (s === "golv" && kindOf(itemOf(it)) === "rug") || ((s === "soffa" || s === "sang") && kindOf(itemOf(it)) !== "surface") ? "Ligger på" : "Står på");
        const paintOn = (it) => { const k = kindOf(itemOf(it)), cur = surfOf(it), opts = [...new Set([...(CAN[k] || [cur]), cur])];
          [["#rmOn", "#rmOnb", "#rmOnL"], ["#rmOn2", "#rmOn2b", "#rmOnL2"]].forEach(([sq, bq, lq]) => { const sel = $(sq, root), one = $(bq, root);
            $(lq, root).textContent = ON_WORD(it, cur) + (opts.length > 1 ? "" : ":"); sel.hidden = opts.length < 2; one.hidden = opts.length > 1; one.textContent = SURF[cur];
            sel.innerHTML = opts.map((o) => `<option value="${o}"${o === cur ? " selected" : ""}>${SURF[o]}</option>`).join(""); }); };
        const setOn = (h, to) => { const it = R.scene().find((x) => x.h === h); if (!it || surfOf(it) === to) return; const p = RQ.byHandle(h), k = kindOf(p), patch = { on: to };
          // in a sample room the place is known: the thing moves there (a lamp to the floor beside the sofa, a print onto the table)
          const was = kindAt(surfOf(it), k), now = kindAt(to, k);
          patch.row = undefined; const M = mapOf(), cm = meta(p)[1];
          if (M && was !== now) {
            const near = (list) => list.slice().sort((a, b) => Math.abs(a[0] - it.x) - Math.abs(b[0] - it.x))[0];
            if (now === "floor" && M.floor.length) { const y = +Math.max(it.y + 2, near(M.floor)[1]).toFixed(1); Object.assign(patch, { y, w: +clamp(cm * floorScale(y, M) / 100, 2.5, 70).toFixed(1) }); } // straight down to the floor
            else if (now === "wall" && M.wall.length) { const sp = near(M.wall); Object.assign(patch, { y: sp[1], w: +clamp(cm * sp[2] / 100, 2.5, 70).toFixed(1) }); } // straight up onto the wall
            else { const sp = spotFor(p, R.scene().filter((x) => x.h !== h), true, null, now); if (sp) Object.assign(patch, { x: sp.x, y: sp.y, w: sp.w }, sp.sy ? { sy: sp.sy } : {}); } }
          R.update(h, patch); const nw = R.scene().find((x) => x.h === h); if (nw) { lookAt([nw]); learn(h, nw); } said(`${ON_WORD(it, to)} ${SURF[to]}.`); };
        ["#rmOn", "#rmOn2"].forEach((q) => $(q, root).addEventListener("change", (e) => { if (sel) setOn(sel, e.target.value); }));
        /* a rug's dashed frame lies above its layer, or the floor would cut it too */
        const paintFrame = () => { const on = document.activeElement && document.activeElement.closest ? document.activeElement.closest(".rm-item.k-rug") : null; const it = sel && R.scene().find((x) => x.h === sel), foot = !!it && !!it.real && !!scaleAt(it); /* at its true size it has the floor's own outline already (paintFoot) */
          $$(".rm-rugf", wrap).forEach((f) => { f.classList.toggle("sel", f.dataset.rf === sel && !foot); f.classList.toggle("foc", !!on && on.dataset.h === f.dataset.rf && on.matches(":focus-visible")); }); };
        wrap.addEventListener("focusin", paintFrame); wrap.addEventListener("focusout", () => setTimeout(paintFrame, 0));
        const select = (h) => { if (swap && swap.h && swap.h !== h) { swap.h = null; paintSwap(); } sel = h; $$(".rm-item", wrap).forEach((el) => el.classList.toggle("sel", el.dataset.h === h)); paintFrame(); $$("#rmList li", root).forEach((li) => li.classList.toggle("on", !!$(`[data-pick="${h}"]`, li))); paintSel(); paintFoot(); if (h) requestAnimationFrame(actInView); };
        // a short screen: the chosen thing's tools come up above the room's bar at the bottom, as far as the thing itself stays in sight (D7)
        const actInView = () => { const a = $("#rmAct", root); if (!a || a.hidden || !a.getClientRects().length) return; const r = a.getBoundingClientRect(), bar = document.querySelector(".rm-bar"), vv = window.visualViewport, vBottom = vv ? vv.offsetTop + vv.height : innerHeight, bTop = Math.min(vBottom, bar && bar.getClientRects().length && getComputedStyle(bar).visibility !== "hidden" ? bar.getBoundingClientRect().top : innerHeight);
          const need = r.bottom - bTop + 8; if (need <= 0) return; const el = $(".rm-item.sel", wrap), nav = $("#nav"), up = el ? el.getBoundingClientRect().top - (nav ? nav.getBoundingClientRect().bottom : 0) - 8 : need;
          const by = Math.min(need, Math.max(0, up)); if (by > 0) window.scrollBy({ top: by, behavior: calm() ? "auto" : "smooth" }); };
        // Android's toolbar comes and goes: the row with Mindre ... Klar is kept above the bar when the visible height changes (device review X5)
        const onVV = () => { if (sel) actInView(); }; if (window.visualViewport) visualViewport.addEventListener("resize", onVV);
        /* the selected thing at true scale: its measurements beside it, and for a rug the floor it covers, dashed */
        let drag = null;
        const paintFoot = (cur) => { const it = cur || (sel && R.scene().find((x) => x.h === sel)), poly = $("#rmArea polygon", root), lab = $("#rmAreaLab", root);
          if (!it || !it.real || !scaleAt(it)) { poly.setAttribute("points", ""); lab.hidden = true; return; }
          const p = itemOf(it), kind = kindOf(p), hgt = it.w * meta(p)[2] * (it.sy || 1) * room.w / room.h, f = (v) => v.toFixed(2);
          const b = kind === "rug" && rugBack(it); poly.setAttribute("points", b ? [[it.x - it.w / 2, it.y], [it.x + it.w / 2, it.y], [it.x + b.w / 2, b.y], [it.x - b.w / 2, b.y]].map(([x, y]) => `${f(x)},${f(y)}`).join(" ") : "");
          lab.hidden = false; lab.textContent = measures(p); lab.style.left = it.x + "%"; lab.style.top = (b ? (it.y + b.y) / 2 : kind === "wall" ? Math.min(98, it.y + 0.8) : it.y - hgt / 2) + "%"; lab.classList.toggle("under", kind === "wall" && !b); };
        const live = (h, patch) => { const el = drag && drag.h === h && drag.el.isConnected ? drag.el : $(`.rm-item[data-h="${h}"]`, wrap); if (!el) return; if (patch.x != null) el.style.left = patch.x + "%"; if (patch.y != null) el.style.top = patch.y + "%"; if (patch.w != null) { el.style.width = patch.w + "%"; el.style.setProperty("--w", patch.w); }
          const f = $(`[data-rf="${h}"]`, wrap); if (f) { ["left", "top", "width"].forEach((k) => { f.style[k] = el.style[k]; }); if (patch.flat) f.style.aspectRatio = `1 / ${(meta(itemOf(drag.it))[2] * patch.flat).toFixed(3)}`; } };
        /* a size you choose in your own photo teaches the room its scale: the next things follow it */
        const learn = (h, it) => { if (sampleMap()) return; const Mf = mapOf(); if (Mf) { const b = meta(RQ.byHandle(h))[1] * mapScale(it, Mf); if (b > 0 && !["rug", "window"].includes(kindOf(RQ.byHandle(h)))) ls.set(LEARN, { k: +clamp(it.w / b, 0.5, 2).toFixed(2) }); return; } const p = RQ.byHandle(h), [, cm] = meta(p), kind = effKind(it), L = ls.get(LEARN, {}) || {}, base = it.row ? cm * (it.on === "bord" ? 30 : floorScale(it.y)) / 100 : spotFor(p, [], true, null, kind).w; // a thing in the row: measured against the row's own scale
          L[kind] = { x: +it.x.toFixed(1), y: +it.y.toFixed(1), s: +(it.w / cm * 100).toFixed(2), w: +it.w.toFixed(1), sy: it.sy };
          if (kind !== "rug" && kind !== "window" && base > 0) L.k = +clamp(it.w / base, 0.4, 3).toFixed(2);
          ls.set(LEARN, L); };
        /* how small and how big a thing may be made: around the size it was put in at (half to twice the size in
           a mapped sample room; wider in your own photo, where the first size is only a guess), so one click never makes a giant */
        const span = (h) => { const p = RQ.byHandle(h); if (!p) return [2.5, 96]; const b = spotFor(p, [], true).w, own = !sampleMap(); return [Math.max(2.5, b * (own ? 0.35 : 0.5)), Math.min(96, b * (own ? 4 : 2))]; };
        const fit = (h, w) => { const [a, b] = span(h); return clamp(w, a, b); };
        const resize = (h, w, tag) => { const it = R.scene().find((x) => x.h === h); if (!it) return; w = +fit(h, w).toFixed(1); if (w === it.w) return; R.update(h, { w, real: false }, tag); learn(h, { ...it, w }); }; // a size of your own: no longer the true scale
        const removeIt = (h) => { const p = RQ.byHandle(h); if (sel === h) sel = null; R.remove(h); RQ.toast(`${esc(p.name)} är borttagen.`); }; // Ångra is the button on the room, one is enough

        // gestures: one finger on a thing moves it, one finger on the room pans it sideways (up and down scrolls the page),
        // two fingers resize the selected thing or, with nothing selected, zoom the room
        const pts = new Map(); let pinch = null, pan = null, dRaf = 0;
        /* a finger sends more points than the screen draws: the thing is moved once per drawn frame */
        const dragDraw = () => { dRaf = 0; if (!drag || !drag.moved) return; live(drag.h, { x: drag.x, y: drag.y, w: drag.w, flat: drag.flat }); if (drag.flat) $("img", drag.el).style.aspectRatio = `1 / ${(meta(itemOf(drag.it))[2] * drag.flat).toFixed(3)}`; if (drag.real) paintFoot({ ...drag.it, x: drag.x, y: drag.y, w: drag.w }); };
        const far = (a, e) => Math.hypot(e.clientX - a.sx, e.clientY - a.sy) > 6;
        stage.addEventListener("pointerdown", (e) => {
          if (!e.target.closest(".rm-hold,.rm-zoom,.rm-undo,.rm-nightchip")) stopGlide();
          if (meas) { if (e.target.closest(".rm-zoom") || !e.isPrimary) return; e.preventDefault(); try { stage.setPointerCapture(e.pointerId); } catch (x) {} // drawing the line: a handle moves its end, anywhere else starts a new line
            const r = canvas.getBoundingClientRect(), at = (ev) => [+clamp((ev.clientX - r.left) / r.width * 100, 0, 100).toFixed(2), +clamp((ev.clientY - r.top) / r.height * 100, 0, 100).toFixed(2)], hd = e.target.closest(".rm-rh"), [x, y] = at(e);
            mdrag = hd ? { end: hd.dataset.end, at } : { end: "2", at, was: { ...meas } }; if (!hd) Object.assign(meas, { x1: x, y1: y, x2: x, y2: y }); paintRuler(); return; }
          const el = e.target.closest(".rm-item");
          if ((e.isPrimary || !pts.size) && e.target.closest(".rm-hold,.rm-emptyhint,.rm-zoom,.rm-undo,.rm-nightchip")) return; /* the second finger of a pinch counts even when it lands on a button */
          if (e.isPrimary) { pts.clear(); pinch = drag = pan = null; } // a first finger starts afresh, whatever an interrupted gesture left behind
          pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
          try { stage.setPointerCapture(e.pointerId); } catch (x) {}
          if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1; const it = sel && R.scene().find((x) => x.h === sel);
            if (it) pinch = { d, w: it.w };
            else if (view.on) { const r = stage.getBoundingClientRect(); pinch = { d, z: view.z, cx: (a.x + b.x) / 2 - r.left, cy: (a.y + b.y) / 2 - r.top, tx: view.tx, ty: view.ty }; canvas.classList.remove("glide"); }
            drag = pan = null; return; }
          if (el) { select(el.dataset.h); const it = R.scene().find((x) => x.h === el.dataset.h); if (!it) return; const r = canvas.getBoundingClientRect(); const kind = kindOf(itemOf(it));
            drag = { h: el.dataset.h, el, it, sx: e.clientX, sy: e.clientY, ox: it.x, oy: it.y, ow: it.w, w: it.w, kind, on: surfOf(it), row: !!it.row, real: !!it.real, r, x: it.x, y: it.y, hp: el.offsetHeight / Math.max(1, canvas.offsetHeight) * 100, moved: false }; }
          else if (pts.size === 1) pan = { sx: e.clientX, sy: e.clientY, tx: view.tx, ty: view.ty, moved: false };
        });
        stage.addEventListener("pointermove", (e) => {
          if (mdrag) { const [x, y] = mdrag.at(e); meas["x" + mdrag.end] = x; meas["y" + mdrag.end] = y; paintRuler(); return; }
          if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pinch && pts.size >= 2) { const [a, b] = [...pts.values()], k = Math.hypot(a.x - b.x, a.y - b.y) / pinch.d;
            if (pinch.w != null) { const w = fit(sel, pinch.w * k), sz = $("#rmSize", root); pinch.cur = w; live(sel, { w }); sz.value = w; sizeText(sz); }
            else { const z = clamp(pinch.z * k, 1, 3.2); view.tx = pinch.cx - (pinch.cx - pinch.tx) * z / pinch.z; view.ty = pinch.cy - (pinch.cy - pinch.ty) * z / pinch.z; view.z = z; paintView(); }
            return; }
          if (pan) { if (!pan.moved && !far(pan, e)) return; if (!pan.moved) canvas.classList.remove("glide"); pan.moved = true; if (!view.on) return; view.tx = pan.tx + e.clientX - pan.sx; if (view.z > 1.01) view.ty = pan.ty + e.clientY - pan.sy; paintView(); return; }
          if (!drag) return; e.preventDefault();
          if (!drag.moved) { if (!far(drag, e)) return; drag.moved = true; if (drag.kind !== "rug") drag.el.style.zIndex = 99; drag.el.classList.remove("land"); drag.el.classList.add("drag"); } // a tap with a trembling finger is not a move
          drag.x = drag.ox + (e.clientX - drag.sx) / drag.r.width * 100;
          drag.y = drag.oy + (e.clientY - drag.sy) / drag.r.height * 100;
          // on the floor, closer to the camera is bigger: the size follows the depth
          if (drag.real) { const at = { ...drag.it, x: drag.x, y: drag.y }; if (setTrue(at)) { drag.w = at.w; if (drag.kind === "rug") drag.flat = at.sy; } }
          else if (drag.on === "golv" && (!drag.row || drag.kind === "floor" || drag.kind === "rug")) { const hz = (mapOf() || GENERIC).h; if (drag.oy - hz > 6) drag.w = fit(drag.h, drag.ow * clamp((clamp(drag.y, 8, 104) - hz) / (drag.oy - hz), 0.35, 2.6)); }
          [drag.x, drag.y] = inside(drag.x, drag.y, drag.w, drag.flat ? drag.w * meta(itemOf(drag.it))[2] * drag.flat * room.w / room.h : drag.hp * drag.w / drag.ow);
          if (!dRaf) dRaf = requestAnimationFrame(dragDraw);
        });
        /* a thing stays inside the picture: at most a third of it may hang over the sides or the top. Below, where it
           stands, only a sliver (under a tenth of its height, at most 4 % of the picture): a small thing is not lost under the edge */
        const inside = (x, y, w, hp) => [clamp(x, Math.min(50, w / 6), Math.max(50, 100 - w / 6)), clamp(y, Math.min(60, hp * 0.67), 100 + Math.min(4, hp * 0.08))];
        const up = (e) => {
          if (mdrag) { const d = mdrag; mdrag = null; if (d.was && lenPct(meas) < 2) Object.assign(meas, d.was); paintRuler(); return; } // a tap is not a line: the old one stays
          if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId);
          if (pinch) { if (pts.size < 2) { if (pinch.cur) resize(sel, pinch.cur); pinch = null; } return; }
          if (pan) { const p = pan; pan = null; if (!p.moved && e.type === "pointerup") select(null); return; }
          if (drag) { const d = drag; drag = null; if (!d.moved) return; d.el.classList.remove("drag");
            const it = R.scene().find((x) => x.h === d.h); if (!it) return;
            const next = { x: +d.x.toFixed(1), y: +d.y.toFixed(1), w: +d.w.toFixed(1), sg: undefined, ...(it.row || (R.homeless(it) && surfaceAt(d.h, d.x, d.y) !== "golv") ? { row: undefined, on: undefined } : {}) }; /* a thing that found no table, lifted off the floor by hand: it stands where you put it */
            if (R.update(d.h, next) === false) { draw(); RQ.toast(NOFLOOR); refocus(d.h); return; } learn(d.h, { ...it, ...next }); refocus(d.h); } // the room is drawn again: the moved thing keeps the focus, so the keys go on working
        };
        stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
        // the wheel changes the size only when you mean it: over the selected thing, or with Ctrl held. Otherwise the page scrolls.
        stage.addEventListener("wheel", (e) => { if (!sel || meas) return; const over = e.target.closest(".rm-item"); if (!e.ctrlKey && !(over && over.dataset.h === sel)) return; e.preventDefault(); const it = R.scene().find((x) => x.h === sel); resize(sel, it.w * (e.deltaY < 0 ? 1.06 : 1 / 1.06), "size:" + sel); }, { passive: false });
        const refocus = (h) => setTimeout(() => { const el = h && $(`.rm-item[data-h="${h}"]`, wrap); (el || $("#rmAdd", root)).focus({ preventScroll: true }); }, 0);
        stage.addEventListener("keydown", (e) => { const el = e.target.closest(".rm-item"); if (!el) return; const it = R.scene().find((x) => x.h === el.dataset.h); if (!it) return; const d = e.shiftKey ? 5 : 1;
          const m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
          if (m) { e.preventDefault(); sel = it.h; const [x, y] = inside(it.x + m[0], it.y + m[1], it.w, el.offsetHeight / Math.max(1, canvas.offsetHeight) * 100); const ok = R.update(it.h, { x, y }, "key:" + it.h); refocus(it.h); said(ok === false ? NOFLOOR : "Flyttad."); }
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(it.h); }
          if (e.key === "+" || e.key === "-") { e.preventDefault(); sel = it.h; const w = +fit(it.h, it.w * (e.key === "+" ? 1.08 : 1 / 1.08)).toFixed(1); resize(it.h, w, "size:" + it.h); refocus(it.h); said(w === it.w ? (e.key === "+" ? "Största storleken." : "Minsta storleken.") : `Storlek ${Math.round(w / (it.w0 || spotFor(itemOf(it), [], true).w) * 100)} %.`); }
          if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); const l = R.ordered().map((x) => x.h), i = l.indexOf(it.h), nm = (itemOf(it) || {}).name || ""; removeIt(it.h); refocus(l[i + 1] || l[i - 1]); said(`${nm} är borttagen.`); } });
        // what the keys and the arrow buttons did, read out (the room itself is a picture)
        const said = (t) => { const s = $("#rmSaid", root); if (s) { s.textContent = ""; setTimeout(() => { s.textContent = t; }, 30); } };
        // moving without dragging (2.5.7): the arrows in the panel nudge the chosen thing, like the arrow keys
        $("#rmSel", root).addEventListener("click", (e) => { const b = e.target.closest("[data-mv]"); if (!b || !sel) return; const it = R.scene().find((x) => x.h === sel), el = it && $(`.rm-item[data-h="${it.h}"]`, wrap); if (!el) return;
          const [dx, dy] = b.dataset.mv.split(",").map(Number), [x, y] = inside(it.x + dx, it.y + dy, it.w, el.offsetHeight / Math.max(1, canvas.offsetHeight) * 100); const ok = R.update(it.h, { x, y }, "key:" + it.h); said(ok === false ? NOFLOOR : "Flyttad."); });
        // Ctrl+Z (⌘Z): everywhere on the page except in a text field, where it undoes the typing. The sliders count as the room.
        const undoKey = (e) => { const t = e.target || {}; if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key || "").toLowerCase() === "z" && !/^(TEXTAREA|SELECT)$/.test(t.tagName || "") && !(t.tagName === "INPUT" && t.type !== "range") && !t.isContentEditable && R.canUndo()) { e.preventDefault(); R.undo(); RQ.toast("Ångrat."); } };
        // the Ångra button on the room: there as soon as something has changed here, gone when there is nothing left to take back
        let touched = false; const undoBtn = $("#rmUndo", root);
        const paintUndo = () => { const on = touched && R.canUndo(); if (!on && document.activeElement === undoBtn) $("#rmAdd", root).focus({ preventScroll: true }); undoBtn.hidden = !on; };
        undoBtn.addEventListener("click", () => { if (R.undo()) said("Ångrat."); });
        document.addEventListener("keydown", undoKey);
        $("#rmZoom", root).addEventListener("click", () => { view.fit = 0; if (view.z > 1.01 && !view.whole) { view.z = 1; paintView(true); return; } view.whole = !view.whole; ls.set("rumiq-room-view", view.whole ? "whole" : "near"); stage.classList.add("resize"); layout(); setTimeout(() => stage.classList.remove("resize"), 450); });
        let lw = innerWidth; const onResize = () => { toastAt(); if (innerWidth === lw && view.on) return; lw = innerWidth; view.fit = 0; layout(); }; // a phone's address bar comes and goes: only a new width is a new layout
        addEventListener("resize", onResize);
        // messages come in over the top edge of the room picture (site.css), so they cover neither the title nor the controls
        const rootS = ($("#toast") || document.documentElement).style; let tRaf = 0; /* kept on the message itself: a value on <html> makes the browser restyle the whole page for every step of the scroll */
        const setS = (k, v) => { if (rootS.getPropertyValue(k) !== v) rootS.setProperty(k, v); };
        const toastAt = () => { tRaf = 0; if (!stage.isConnected) return; /* it is also called a moment after a message, and the visitor can have left the page by then */ const r = stage.getBoundingClientRect();
          const cs = getComputedStyle(document.documentElement), rem = parseFloat(cs.fontSize) || 16, minTop = (parseFloat(cs.getPropertyValue("--nav-h")) + 0.75) * rem; // where site.css lets it start
          let tp = Math.max(minTop, Math.min(innerHeight * 0.5, r.top + 12)); // where it really lands (the picture's top may be scrolled away), so the checks below see the truth (D8)
          // the word goes where the thing you just chose or swapped is not: over the top of the picture, or lower when the thing stands there (studio2 review minor 7)
          const se = $(".rm-item.sel", wrap), tH = Math.max(($("#toast") || {}).offsetHeight || 0, 64) + 8; if (se) { const q = se.getBoundingClientRect(); if (q.top < tp + tH && q.bottom > tp) { const low = Math.min(innerHeight, r.bottom) - (innerWidth <= 900 ? 66 : 12) - tH; if (low > q.bottom + 4) tp = low; else if (q.top - tH - 4 >= minTop) tp = q.top - tH - 4; } }
          // nor over Ångra and Visa hela on the picture's lower edge (a short phone scrolled half past the picture): above them, or at the bottom
          const pills = [$("#rmUndo", root), $("#rmZoom", root)].filter((b) => b && !b.hidden).map((b) => b.getBoundingClientRect()).filter((q) => q.height);
          if (pills.some((q) => tp < q.bottom + 4 && tp + tH > q.top - 4)) { const pt = Math.min(...pills.map((q) => q.top)); const bar = document.querySelector(".rm-bar"), bTop = bar && bar.getClientRects().length ? Math.min(innerHeight, bar.getBoundingClientRect().top) : innerHeight; tp = pt - tH - 4 >= minTop ? pt - tH - 4 : bTop - tH - 4; } // else down by the room's bar, not over the toolbar
          setS("--rm-toast-top", Math.round(tp) + "px"); const hb = $("#rmHold", root).getBoundingClientRect(); setS("--rm-toast-l", Math.round(Math.max(0, (hb.width ? hb.right : r.left) + 8)) + "px"); /* beside Håll för före, not over it */ setS("--rm-toast-r", Math.round(Math.max(0, innerWidth - r.right + 8)) + "px"); };
        const onScroll = () => { if (!tRaf && $("#toast") && $("#toast").classList.contains("show")) tRaf = requestAnimationFrame(toastAt); }; /* only while a message is up; it is placed afresh each time one comes */
        const tObs = new MutationObserver(() => { if ($("#toast").classList.contains("show")) setTimeout(toastAt, 360); toastAt(); }); if ($("#toast")) tObs.observe($("#toast"), { attributes: true, attributeFilter: ["class"] }); // placed again once the camera has glided to the thing
        addEventListener("scroll", onScroll, { passive: true });
        // see the room as it is: hold the button on the photo, or switch it on in the menu
        const before = $("#rmBefore", root);
        const show = (on) => { stage.classList.toggle("before", on); $("#rmHold", root).classList.toggle("on", on); before.setAttribute("aria-checked", on); };
        const hold = $("#rmHold", root);
        hold.addEventListener("pointerdown", (e) => { e.preventDefault(); show(true); });
        ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => hold.addEventListener(ev, () => show(false)));
        hold.addEventListener("contextmenu", (e) => e.preventDefault());
        hold.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); show(true); } });
        hold.addEventListener("keyup", () => show(false));
        before.addEventListener("click", () => show(before.getAttribute("aria-checked") !== "true"));
        // "Mer": everything that is not Lägg till, Inred åt mig or Spara
        const more = $("#rmMore", root), menu = $("#rmMenu", root);
        // the menu opens upward; where that would put its top under the sticky header (scrolled down), it opens downward, or the page moves (D6)
        const placeMenu = () => { menu.classList.remove("down"); const r = menu.getBoundingClientRect(), navB = (($("#nav") || {}).getBoundingClientRect ? $("#nav").getBoundingClientRect().bottom : 0) + 8;
          if (r.top >= navB) return; const bar = document.querySelector(".rm-bar"), below = (bar && bar.getClientRects().length ? bar.getBoundingClientRect().top : innerHeight) - more.getBoundingClientRect().bottom - 8;
          if (below >= r.height + 8) menu.classList.add("down"); else window.scrollBy(0, r.top - navB); };
        const openMenu = (on, focus) => { menu.hidden = !on; more.setAttribute("aria-expanded", on); more.classList.toggle("on", on); if (on) placeMenu(); if (on && focus) $("button", menu).focus({ preventScroll: true }); };
        more.addEventListener("click", () => openMenu(menu.hidden, true));
        menu.addEventListener("click", (e) => { if (e.target.closest("button")) openMenu(false); });
        menu.addEventListener("keydown", (e) => {
          const items = $$("button", menu), i = items.indexOf(document.activeElement);
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length].focus(); }
          if (e.key === "Escape") { e.stopPropagation(); openMenu(false); more.focus(); }
          if (e.key === "Tab") openMenu(false);
        });
        const away = (e) => { if (!menu.hidden && !e.target.closest(".rm-morewrap")) openMenu(false); };
        document.addEventListener("pointerdown", away);
        // controls
        $("#rmSize", root).addEventListener("input", (e) => { sizeText(e.target); if (sel) live(sel, { w: +e.target.value }); });
        $("#rmSize", root).addEventListener("change", (e) => { if (sel) resize(sel, +e.target.value, "size:" + sel); });
        $("#rmLight", root).addEventListener("input", (e) => { if (!sel) return; const im = $(`.rm-item[data-h="${sel}"] img`, wrap); if (im) im.style.filter = lightFilter(+e.target.value, sel); });
        $("#rmLight", root).addEventListener("change", (e) => { if (sel) R.update(sel, { light: +e.target.value }, "light:" + sel); });
        const flip = () => { const it = R.scene().find((x) => x.h === sel); if (it) R.update(sel, { flip: !it.flip }); };
        $("#rmFlip", root).addEventListener("click", flip);
        $("#rmFront", root).addEventListener("click", () => { if (sel) R.toFront(sel); });
        $("#rmBack", root).addEventListener("click", () => { if (sel) R.toBack(sel); });
        $("#rmDel", root).addEventListener("click", () => { if (sel) removeIt(sel); });
        $("#rmAct", root).addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (!b || !sel) return; const it = R.scene().find((x) => x.h === sel); if (!it) return; const a = b.dataset.act;
          if (a === "smaller") resize(sel, it.w / 1.12); if (a === "bigger") resize(sel, it.w * 1.12); if (a === "flip") flip();
          if (a === "order") { if (it.back) R.toFront(sel); else R.toBack(sel); } if (a === "del") removeIt(sel); if (a === "done") select(null); });
        root.addEventListener("click", (e) => { const b = e.target.closest("[data-roomtype]"); if (!b) return; R.setType(b.dataset.roomtype); $$("#rmAsk, .rm-hintask", root).forEach((x) => x.remove()); const t = $("#rmHintT", root); if (t) t.textContent = "Rummet är tomt.";
          $("#rmSuggest0", root).hidden = false; if (b.closest("#rmHint")) $("#rmSuggest0", root).focus({ preventScroll: true }); fits();
          if (wantSuggest) { wantSuggest = false; suggest(); } else RQ.toast("Tack. Nu föreslår vi sådant som passar där."); });
        root.addEventListener("click", (e) => {
          const pk = e.target.closest("[data-pick]"); if (pk) { select(pk.dataset.pick); const it = R.scene().find((x) => x.h === pk.dataset.pick); if (it) lookAt([it]); if (innerWidth <= 900) stage.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
          const dl = e.target.closest("[data-del]"); if (dl) removeIt(dl.dataset.del);
        });
        let wantSuggest = false;
        /* ---- Inred åt mig: a ready set for this room, in a style and within a budget if you like (both optional).
           The set's things are marked (sg); a new set replaces them, while what you moved or swapped stays. One step for Ångra. */
        const want0 = R._want || {}; R._want = null;
        // the style and budget last used for this room stay with it (after a reload too); a project's own style comes first
        const SGK = "rumiq-room-sg", sgKey = () => String(keyNow() || (room && (room.map || room.at)) || ""), sgOld = (ls.get(SGK, {}) || {})[sgKey()] || {};
        const prNow = projOf(RQ.hem && RQ.hem.activeId ? RQ.hem.activeId() : null);
        const sg = { style: want0.style || (prNow && RQ.STYLES[prNow.style] ? prNow.style : null) || sgOld.style || null, budget: want0.budget || (prNow && prNow.budget) || sgOld.budget || null, avoid: [], left: [], noRoom: [], later: [], from: null, note: "", shown: false, count: 0, bought: "" };
        const sgKeep = () => { const all = ls.get(SGK, {}) || {}; all[sgKey()] = { style: sg.style, budget: sg.budget }; const ks = Object.keys(all); if (ks.length > 12) delete all[ks[0]]; ls.set(SGK, all); };
        const styleWord = () => RQ.STYLES[sg.style].name.split(" ")[0].toLowerCase();
        const suggest = (again) => {
          if (!sampleMap() && !room.type) { // your own photo: which room it is comes first, then the suggestions fit
            wantSuggest = true; const a = !$("#rmHint", root).hidden && $(".rm-hintask", root) ? $("#rmHint", root) : $("#rmAsk", root);
            if (a) { a.classList.remove("ask-now"); void a.offsetWidth; a.classList.add("ask-now"); a.scrollIntoView({ block: "nearest", behavior: calm() ? "auto" : "smooth" }); const c = $("[data-roomtype]", a); if (c) c.focus({ preventScroll: true }); }
            said("Välj först vilket rum det är."); return; }
          const first = !!mapOf() && !ls.get("rumiq-room-landed", false), old = R.scene().filter((it) => it.sg).map((it) => it.h);
          if (again === true) sg.avoid = [...new Set([...sg.avoid, ...old])].slice(-14);
          const set = R.suggestSet({ style: sg.style, budget: sg.budget, avoid: sg.avoid }); if (!set.items.length && !set.count) sg.avoid = [];
          Object.assign(sg, { handed: false, left: set.left, noRoom: set.noRoom, later: [], from: null, full: set.fullTotal, min: set.min, count: set.count, shown: true, note: "" }); sgKeep();
          // the set replaces the proposal that stood there (one step for Ångra); what you moved or swapped yourself stays
          const n = R.group(() => { R.saveScene(R.scene().filter((it) => !it.sg)); const put = set.items.filter((it) => R.add(it.h, true, it.v)).map((it) => it.h);
            const list = R.scene(), out = list.filter((it) => put.includes(it.h) && R.homeless(it)).map((it) => it.h); if (out.length) sg.noRoom = [...sg.noRoom, ...out];
            R.saveScene(list.filter((it) => !out.includes(it.h)).map((it) => (put.includes(it.h) ? { ...it, sg: true } : it))); return put.length - out.length; });
          if (!n) sg.note = !set.count ? (sg.style ? "Inget mer i stilen passar i rummet just nu. Välj en annan stil." : "Inget mer passar i rummet just nu.") : `Budgeten räcker inte till något${sg.style ? " i stilen" : ""}. Det billigaste kostar ${kr(set.min)}.`;
          paintSugg();
          if (!n) { said(sg.note); return; }
          if (innerWidth <= 900 && document.activeElement && $("#rmSugg", root).contains(document.activeElement)) { const r = stage.getBoundingClientRect(); if (r.bottom < innerHeight * 0.3) scrollBy({ top: r.bottom - innerHeight * 0.45, behavior: calm() ? "auto" : "smooth" }); } // the change is seen, the controls stay at hand (studio3 review minor 1)
          if (first || !mapOf()) return; // the room itself says it ("Så här kan det se ut hemma hos dig", "Dra sakerna dit du vill ha dem"): one message at a time
          said(`${n} förslag i rummet${old.length ? " i stället för det förra" : ""}.`);
        };
        const STY = [["", "Alla stilar"], ...Object.entries(RQ.STYLES).map(([k, v]) => [k, v.name.split(" ")[0]])];
        const step50 = (v, up) => (up ? Math.ceil(v / 50) * 50 : Math.floor(v / 50) * 50);
        const names = (hs) => hs.map((h) => `<b>${esc(RQ.byHandle(h).name)}</b>`).join(" · ");
        const paintSugg = () => { const bx = $("#rmSugg", root), its = R.scene().filter((it) => it.sg); bx.hidden = !sg.shown;
          // what is left out stays true to the room as it is now: not what stands there, nor what something of its sort already stands in for (device review X4)
          const scene = R.scene(); sg.noRoom = sg.noRoom.filter((h) => !scene.some((x) => x.h === h || (!sg.handed && sortOf(x.h) === sortOf(h)))); /* a set you handed over keeps naming what it left out */ sg.later = sg.later.filter((h) => !scene.some((x) => x.h === h));
          const mine = scene.filter((it) => !it.sg), mineTot = mine.reduce((t, it) => t + itemOf(it).price, 0);
          if (bx.hidden) return; const tot = its.reduce((t, it) => t + itemOf(it).price, 0), lo = step50(Math.max(100, sg.min || 100), true), hi = Math.max(lo + 50, step50(sg.full || tot, true)), b = sg.budget ? clamp(sg.budget, lo, hi) : hi;
          const all = Math.max(sg.count || 0, its.length), hs = its.map((it) => it.h + "::" + (it.v || 0)).sort().join(","), inCart = !!(its.length && RQ.allInCart && RQ.allInCart(its.map((it) => it.h)));
          const focus = document.activeElement && bx.contains(document.activeElement) ? document.activeElement.dataset.sgk || document.activeElement.id : null;
          const handed = !!sg.from || (!sg.left.length && !sg.count && (sg.later.length || sg.noRoom.length)), own = noTable();
          const tableNote = own ? "Bordssaker ställs in när rummet vet var bordet är. Dra en sak till bordet i bilden, så följer nästa efter. Inte inlagda:" : "Får inte plats på ett bord i rummet:";
          bx.innerHTML = `<div class="rm-sugg-h"><div><b>${sg.from ? esc(sg.from) : `Förslag${sg.style ? ` i ${esc(styleWord())} stil` : ""}`}</b><span>${its.length} ${its.length === 1 ? "sak" : "saker"} · ${kr(tot)}${mine.length ? ` · plus ${mine.length} du valt själv (${kr(mineTot)})` : ""}</span></div>${inCart || sg.bought === hs ? `<button class="btn sm ghost" type="button" id="rmSgBuy" data-open-cart>I varukorgen ✓</button>` : `<button class="btn sm" type="button" id="rmSgBuy"${its.length ? "" : " disabled"}>Köp förslaget</button>`}</div>
            ${handed ? "" : `<div class="chips rm-sugg-sty" role="group" aria-label="Stil">${STY.map(([k, n]) => `<button type="button" class="chip" data-sgk="sty-${k}" data-sty="${k}" aria-pressed="${(sg.style || "") === k}">${esc(n)}</button>`).join("")}</div>
            <label class="rm-sugg-b"><span>Budget <b id="rmSgBv">${sg.budget && sg.budget < hi ? kr(b) : "Hela rummet"}</b></span><input type="range" id="rmSgB" min="${lo}" max="${hi}" step="50" value="${b}" aria-valuetext="${sg.budget && sg.budget < hi ? kr(b) : "Hela rummet"}"></label>`}
            ${sg.note ? `<p class="small rm-sugg-left">${esc(sg.note)}</p>` : ""}
            ${sg.left.length ? `<p class="small rm-sugg-left">Budgeten räcker till ${its.length} av ${all}. Kvar att lägga till: ${names(sg.left)}.</p>` : ""}
            ${sg.noRoom.length ? `<p class="small rm-sugg-left">${tableNote} ${names(sg.noRoom)}.</p>${own ? `<button type="button" class="btn sm ghost" data-sgk="table" id="rmSgTable">Ställ dem på bordet</button>` : ""}` : ""}
            ${sg.later.length ? `<p class="small rm-sugg-left">Vi börjar lugnt. Resten: ${names(sg.later)}.</p><button type="button" class="btn sm ghost" data-sgk="rest" id="rmSgRest">Lägg in resten</button>` : ""}
            ${handed ? "" : `<button type="button" class="tlink" data-sgk="again" id="rmSgAgain">Ett annat förslag</button>`}`;
          if (focus) { const f = $(`[data-sgk="${focus}"], #${focus}`, bx); if (f) f.focus({ preventScroll: true }); } };
        // a set handed over (Svep, a proposal, a moodboard) is shown under its own name ("Från din moodboard"), with what had to
        // be left out and what waits (your own photo starts calm); Inred åt mig replaces it with a suggestion of its own
        if (R.scene().some((it) => it.sg) && ((R._leftOut || []).length || (R._later || []).length || R._from)) { const its = R.scene().filter((it) => it.sg);
          Object.assign(sg, { shown: true, handed: true, from: R._from || null, noRoom: (R._leftOut || []).slice(), later: (R._later || []).slice(), count: 0, left: [], full: its.reduce((t, it) => t + itemOf(it).price, 0), min: Math.min(...its.map((it) => itemOf(it).price)) }); R._leftOut = []; R._later = []; R._from = null; setTimeout(paintSugg, 0); }
        $("#rmSugg", root).addEventListener("click", (e) => { const t = e.target.closest("[data-sty]"); if (t) { sg.style = t.dataset.sty || null; sg.avoid = []; suggest(); return; }
          if (e.target.closest("#rmSgAgain")) { suggest(true); return; }
          if (e.target.closest("#rmSgTable")) { if (!R.tableKnown()) { sg.note = "Dra först en sak till bordet i bilden, så vet rummet var bordet är."; paintSugg(); said(sg.note); return; }
            const hs = sg.noRoom.slice(); sg.noRoom = []; sg.note = ""; const n = R.group(() => { const put = hs.filter((h) => R.add(h, true)); R.saveScene(R.scene().map((it) => (put.includes(it.h) ? { ...it, sg: true } : it))); return put.length; }); paintSugg(); said(`${n} på bordet.`); return; }
          if (e.target.closest("#rmSgRest")) { const rest = sg.later.slice(); sg.later = []; const n = R.group(() => { const put = rest.filter((h) => R.add(h, true)); R.saveScene(R.scene().map((it) => (put.includes(it.h) ? { ...it, sg: true } : it))); return put.length; });
            paintSugg(); said(`${n} till i rummet.`); return; }
          const bb = e.target.closest("#rmSgBuy"); if (bb && !bb.hasAttribute("data-open-cart") && RQ.addMany) { const its = R.scene().filter((it) => it.sg);
            if (RQ.addMany(its.map((it) => it.h + "::" + (it.v || 0)), bb, sg.style ? `Förslaget i ${styleWord()} stil` : "Förslaget")) { sg.bought = its.map((it) => it.h + "::" + (it.v || 0)).sort().join(","); setTimeout(() => { paintSugg(); const f = $("#rmSgBuy", root); if (f) f.focus({ preventScroll: true }); }, 0); } } });
        $("#rmSugg", root).addEventListener("input", (e) => { if (e.target.id !== "rmSgB") return; const v = +e.target.value, hi = +e.target.max; $("#rmSgBv", root).textContent = v >= hi ? "Hela rummet" : kr(v); });
        $("#rmSugg", root).addEventListener("change", (e) => { if (e.target.id !== "rmSgB") return; const v = +e.target.value; sg.budget = v >= +e.target.max ? null : v; sg.avoid = []; suggest(); });

        /* ---- Byt och jämför: the selected thing's colours and what could stand in its place, swapped in one tap; up to three side by side */
        const swap = { h: null, cmp: false, pick: [] };
        const swapBox = $("#rmSwap", root);
        const paintSwap = () => { const it = swap.h && R.scene().find((x) => x.h === swap.h); swapBox.hidden = !it; box.classList.toggle("swapping", !!it); if (!it) return;
          const p = itemOf(it), alts = R.alternatives(it.h), vs = p.variants || [];
          // the key of what had focus, so a repaint (a colour chosen, a thing swapped) keeps it there (studio2 review minor 8)
          const ae = document.activeElement, fk = ae && swapBox.contains(ae) ? (ae.dataset.swv != null ? `[data-swv="${ae.dataset.swv}"]` : ae.dataset.alt ? `[data-alt="${ae.dataset.alt}"]` : ae.id ? "#" + ae.id : null) : null;
          if (!alts.length) swap.cmp = false; // nothing to compare with: no Jämför (minor 9)
          swapBox.innerHTML = `<div class="rm-swap-h"><b>Byt ${esc(p.name)}</b><div>${alts.length ? `<button type="button" class="chip" id="rmCmpT" aria-pressed="${swap.cmp}">Jämför</button>` : ""}<button type="button" class="iconbtn" id="rmSwapX" aria-label="Stäng Byt"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div></div>
            ${vs.length > 1 ? `<div class="rm-swap-col"><span class="small">${S.ask(p).label}</span><div class="chips" role="group" aria-label="${S.kind(p) === "farg" ? "Färg på" : S.kind(p) === "storlek" ? "Storlek på" : "Välj"} ${esc(p.name)}">${vs.map((v, i) => `<button type="button" class="chip" data-swv="${i}" aria-pressed="${(it.v || 0) === i}">${S.dot(p, i) ? `<i style="background:${esc(S.dot(p, i))}"></i>` : ""}${esc(v)}${(S.variantsOf(p)[i] || {}).soldOut ? " <small>slut</small>" : ""}</button>`).join("")}</div>${R.tint(it) ? `<span class="small rm-swap-note">Färgen i bilden är ungefärlig.</span>` : ""}</div>` : `<p class="small rm-swap-lead rm-swap-one">Finns i en färg.</p>`}
            ${alts.length ? `<p class="small rm-swap-lead">${swap.cmp ? "Välj upp till två att jämföra med." : "Andra som passar här"}</p><div class="rm-swap-row">${alts.map((q) => `<button type="button" class="rm-alt" data-alt="${q.handle}"${swap.cmp ? ` aria-pressed="${swap.pick.includes(q.handle)}"` : ""}><span class="rm-alt-im"><img src="${RQ.cut(q)}" alt="" loading="lazy"></span><b>${esc(q.name)}</b><span>${kr(q.price)}</span></button>`).join("")}</div>` : `<p class="small rm-swap-lead">Inget annat i sortimentet passar på samma plats än.</p>`}
            ${swap.cmp ? `<button class="btn sm" type="button" id="rmCmpGo"${swap.pick.length ? "" : " disabled"}>Jämför ${swap.pick.length + 1} i rummet</button>` : ""}`;
          if (fk) { const f = $(fk, swapBox) || $("[data-swv][aria-pressed=true], .rm-alt, #rmSwapX", swapBox); if (f) f.focus({ preventScroll: true }); } };
        /* on a computer the panel stands beside the picture, under the thing's own card, so the room stays in sight while you
           choose (studio2 review M4); a phone has it under the picture's buttons. After a change the thing is kept in view */
        const placeSwap = () => { const desk = innerWidth > 900 && $(".rm-bytdesk", root); if (desk) { if (swapBox.previousElementSibling !== desk) desk.after(swapBox); } else if (swapBox.previousElementSibling !== $("#rmAct", root)) $("#rmAct", root).after(swapBox); };
        const showSel = () => setTimeout(() => { const el = sel && $(`.rm-item[data-h="${sel}"]`, wrap); if (!el) return; const r = el.getBoundingClientRect(), top = ((document.querySelector("header") || {}).offsetHeight || 58) + 8;
          if (view.on) { if (r.bottom < top + 24 || r.top > innerHeight - 24) scrollBy({ top: stage.getBoundingClientRect().top - top + 8, behavior: calm() ? "auto" : "smooth" }); return; } // a phone: back to the picture when the thing is out of sight
          if (r.top < top) scrollBy({ top: r.top - top, behavior: calm() ? "auto" : "smooth" }); else if (r.bottom > innerHeight - 8 && r.height < innerHeight - top) scrollBy({ top: r.bottom - innerHeight + 16, behavior: calm() ? "auto" : "smooth" }); }, 80);
        const openSwap = (h, focus) => { if (!h) return; if (sel !== h) select(h); swap.h = h; swap.cmp = false; swap.pick = []; placeSwap(); paintSwap(); if (innerWidth <= 900) { // a phone: the picture at the top and the panel under its buttons, both in sight (studio2 review M4)
            const top = ((document.querySelector("header") || {}).offsetHeight || 58), sy = stage.getBoundingClientRect().top + scrollY - top, pb = swapBox.getBoundingClientRect().bottom + scrollY;
            scrollTo({ top: pb - sy <= innerHeight - top ? sy : Math.max(sy, pb - innerHeight + 12), behavior: calm() ? "auto" : "smooth" }); }
          else { const top = ((document.querySelector("header") || {}).offsetHeight || 58) + 8, r = stage.getBoundingClientRect(); // a computer: the whole picture beside the panel when it fits
            if (r.height <= innerHeight - top) { if (r.top < top || r.bottom > innerHeight) scrollBy({ top: r.top < top ? r.top - top : r.bottom - innerHeight + 8, behavior: calm() ? "auto" : "smooth" }); } else showSel(); } const f = $(focus || "[data-swv][aria-pressed=true], .rm-alt", swapBox); if (f) setTimeout(() => f.focus({ preventScroll: true }), 30); };
        const closeSwap = () => { const back = swapBox.contains(document.activeElement); swap.h = null; paintSwap(); if (back) { const b = [...$$("[data-swap-open]", root)].find((x) => x.offsetParent); if (b) b.focus({ preventScroll: true }); } }; // focus back on Byt (studio3 review minor 9)
        root.addEventListener("click", (e) => { if (e.target.closest("[data-swap-open]") && sel) openSwap(sel); });
        swapBox.addEventListener("click", (e) => {
          if (e.target.closest("#rmSwapX")) { closeSwap(); return; }
          if (e.target.closest("#rmCmpT")) { swap.cmp = !swap.cmp; swap.pick = []; paintSwap(); $("#rmCmpT", swapBox).focus(); return; }
          const v = e.target.closest("[data-swv]"); if (v) { const nv = +v.dataset.swv; v.focus({ preventScroll: true }); R.swapWith(swap.h, swap.h, nv); said(`${RQ.byHandle(swap.h).variants[nv]}.`); showSel(); return; }
          const a = e.target.closest("[data-alt]");
          if (a && swap.cmp) { const h = a.dataset.alt; swap.pick = swap.pick.includes(h) ? swap.pick.filter((x) => x !== h) : [...swap.pick, h].slice(-2); paintSwap(); const f = $(`[data-alt="${h}"]`, swapBox); if (f) f.focus({ preventScroll: true }); return; }
          if (a) { const from = swap.h, to = a.dataset.alt; a.focus({ preventScroll: true }); if (R.swapWith(from, to)) { sel = to; swap.h = to; said(`Bytt till ${RQ.byHandle(to).name}.`); RQ.toast(`Bytt till ${esc(RQ.byHandle(to).name)}. Du kan ångra i rummet.`); const f = $(`[data-alt="${from}"]`, swapBox) || $(".rm-alt, #rmSwapX", swapBox); if (f) f.focus({ preventScroll: true }); showSel(); } return; }
          if (e.target.closest("#rmCmpGo")) compare([swap.h, ...swap.pick]);
        });
        /* Jämför: the same room picture with each one in place, side by side (a swipe on a phone), one tap keeps one */
        const cmpEl = document.createElement("div"); cmpEl.className = "sheet rmcmp"; cmpEl.setAttribute("role", "dialog"); cmpEl.setAttribute("aria-modal", "true"); cmpEl.setAttribute("aria-labelledby", "cmpT"); document.body.appendChild(cmpEl);
        const itemHtml = (it, i) => { const p = itemOf(it), r = meta(p)[2]; return `<div class="rm-item k-${kindOf(p)}" style="left:${it.x}%;top:${it.y}%;width:${it.w}%;z-index:${i + 1}"><img src="${cutIn(p)}" alt="" style="${it.sy ? `aspect-ratio:1 / ${(r * it.sy).toFixed(3)};` : ""}transform:scaleX(${it.flip ? -1 : 1});filter:${lightFilter(it.light, it.h)}">${tintHtml(it, p)}</div>`; };
        let cmpBack = null;
        const compare = (hs) => { const base = R.scene(), cur = base.find((x) => x.h === hs[0]); if (!cur) return; cmpBack = document.activeElement;
          const opts = hs.map((h) => { if (h === cur.h) return { h, list: base }; const q = asV(RQ.byHandle(h), firstV(h)), r = meta(itemOf(cur))[1] > 0 ? meta(q)[1] / meta(itemOf(cur))[1] : 1, n = { ...cur, h, w: +clamp(cur.w * r, 1, 96).toFixed(1) }; delete n.v; if (firstV(h)) n.v = firstV(h); delete n.real; setTrue(n); return { h, list: base.map((x) => (x.h === cur.h ? n : x)) }; });
          const hgt = cur.w * meta(itemOf(cur))[2] * (cur.sy || 1) * room.w / room.h, z = clamp(30 / Math.max(cur.w, 4), 1, 2.4), ox = clamp(cur.x, 0, 100), oy = clamp(cur.y - hgt / 2, 0, 100);
          cmpEl.innerHTML = `<div class="sheet-scrim" data-cmp-close></div><div class="sheet-card wide"><span class="sheet-grip" aria-hidden="true"></span><button class="iconbtn sheet-x" type="button" data-cmp-close aria-label="Stäng"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
            <h2 id="cmpT">Jämför i ${room.sample ? "rummet" : "ditt rum"}</h2><p class="lead">Samma rum, samma plats. Behåll den du gillar.</p>
            <div class="rm-cmp" style="--n:${opts.length}">${opts.map((o) => { const q = RQ.byHandle(o.h); return `<figure><div class="rm-cmp-pic" style="aspect-ratio:${room.w} / ${room.h}"><div class="rm-cmp-in" style="transform-origin:${ox}% ${oy}%;transform:scale(${z.toFixed(2)})"><img class="rm-bg" src="${R.url()}" alt=""><div class="rm-items">${layers(orderOf(o.list), itemHtml)}</div></div></div>
              <figcaption><b>${esc(q.name)}</b><span>${kr(q.price)}${o.h === cur.h ? " · nu i rummet" : ""}</span><button class="btn sm${o.h === cur.h ? " ghost" : ""}" type="button" data-keep="${o.h}">${o.h === cur.h ? "Behåll den här" : "Välj den här"}</button></figcaption></figure>`; }).join("")}</div></div>`;
          cmpEl.classList.add("open"); document.documentElement.style.overflow = "hidden"; setTimeout(() => $(".sheet-x", cmpEl).focus(), 60); };
        const closeCmp = () => { cmpEl.classList.remove("open"); document.documentElement.style.overflow = ""; if (cmpBack && document.contains(cmpBack)) cmpBack.focus({ preventScroll: true }); };
        cmpEl.addEventListener("click", (e) => { if (e.target.closest("[data-cmp-close]")) { closeCmp(); return; }
          const k = e.target.closest("[data-keep]"); if (!k) return; const to = k.dataset.keep; closeCmp(); if (to !== swap.h && R.swapWith(swap.h, to)) { sel = to; swap.h = to; RQ.toast(`${esc(RQ.byHandle(to).name)} står nu i rummet. Du kan ångra i rummet.`); } swap.cmp = false; swap.pick = []; paintSwap(); showSel(); });
        const escCmp = (e) => { if (e.key === "Escape" && cmpEl.classList.contains("open")) { e.stopImmediatePropagation(); closeCmp(); } else if (e.key === "Escape" && swap.h && !meas) closeSwap(); };
        document.addEventListener("keydown", escCmp, true);

        /* ---- your rooms (Mitt rum): one tap opens another one, with its things */
        root.addEventListener("click", (e) => { const b = e.target.closest("[data-proj]"); if (!b || !RQ.hem) return; const r = RQ.hem.room(b.dataset.proj); if (!r || b.getAttribute("aria-pressed") === "true") return;
          $$("[data-proj]", root).forEach((x) => x.setAttribute("aria-pressed", x === b)); R.openWith({ room: r.type, items: RQ.hem.items(r), style: r.style, budget: r.budget, project: r.id }); });
        $("#rmToPlace", root).addEventListener("click", () => { if (history.state && history.state.rqWay === "edit") { history.back(); return; } R.setWay("place"); RQ.router(); scrollTo(0, 0); });
        if (RQ.ss && RQ.ss.get("rumiq-room-measure") === "1") { RQ.ss.set("rumiq-room-measure", ""); if (!sampleMap()) setTimeout(() => measure(true), 300); } // from Placera och skapa: "Ange en känd längd"
        $("#rmSuggest", root).addEventListener("click", () => suggest()); $("#rmSuggest0", root).addEventListener("click", () => suggest());
        $("#rmAdd", root).addEventListener("click", () => { select(null); if (view.on) scrollTo({ top: Math.max(0, stage.getBoundingClientRect().top + scrollY - ((document.querySelector("header") || {}).offsetHeight || 58) - 8) }); RQ.room.openPicker(); });
        $("#rmLook", root).addEventListener("click", () => { const hs = R.scene().map((it) => (S.several(RQ.byHandle(it.h)) ? `${it.h}::${it.v || 0}` : it.h)); if (hs.length < 2) return;
          if (S.looks().some((l) => l.handles.join() === hs.join())) { RQ.toast('Den looken är redan sparad. <a href="#mitt-hem">Se dina rum</a>'); return; }
          S.saveLook(hs, "Mitt rum " + RQ.day(Date.now())); RQ.toast('Looken är sparad. <a href="#mitt-hem">Se dina rum</a>'); });
        $("#rmCart", root).addEventListener("click", (e) => R.cartAll(e.currentTarget)); $("#rmCart2", root).addEventListener("click", (e) => R.cartAll(e.currentTarget));
        ["#rmCart", "#rmCart2"].forEach((id) => paintCart.push(RQ.addAllBtn($(id, root), () => R.scene().filter((it) => !R.gone(it)).map((it) => it.h), () => "Lägg allt i varukorgen")));
        // evening: the room dims and every lamp and candle you placed glows, so you see the light at home
        let lastSave = "";
        /* the room with its things as one picture, W px wide (Spara, Visa någon) */
        const picture = (W) => R.picture(W); /* the same drawing as everywhere else */
        /* "Visa någon": before and after side by side (or one above the other for an upright photo), to share or keep */
        $("#rmLib", root).addEventListener("click", () => { RQ.ss.set("rumiq-ai-jump", "1"); location.hash = "#mitt-hem"; }); // Sparat opens at Alla bilder (the same jump as the AI sheet's link)
        $("#rmShow", root).addEventListener("click", async () => {
          if (!R.scene().length) { RQ.toast("Ställ in något i rummet först, så finns det något att visa."); return; }
          try { await showSomeone($(".rm-bg", root), await picture(1200)); }
          catch (e) { RQ.toast("Bilden gick inte att göra i den här webbläsaren."); }
        });
        $("#rmSave", root).addEventListener("click", async () => {
          try {
            const key = JSON.stringify(R.scene()) + room.at;
            if (key === lastSave) { RQ.toast('Det här är redan sparat. <a href="#mitt-hem">Se dina rum</a>'); return; }
            const cv = await R.saveRoom(); if (!cv) return; lastSave = key;
            if (navigator.canShare && window.isSecureContext) {
              const blob = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.86)); const file = new File([blob], "mitt-rum.jpg", { type: "image/jpeg" });
              if (navigator.canShare({ files: [file] })) { RQ.toast('Rummet är sparat. <a href="#" data-share-room>Dela bilden</a>'); R._share = file; return; }
            }
            RQ.toast('Rummet är sparat. <a href="#mitt-hem">Se dina rum</a>');
          } catch (e) { RQ.toast("Bilden gick inte att spara i den här webbläsaren."); }
        });
        const onRoom = (e) => { if (e.detail === "scene" && R._quiet) return; if (e.detail === "scene") { touched = true; const sw = R._swapped; R._swapped = null; if (sw) { if (sel === sw.from) sel = sw.to; if (swap.h === sw.from) swap.h = sw.to; seen.add(sw.to); } if (sel && !R.inScene(sel)) sel = null; if (swap.h && !R.inScene(swap.h)) swap.h = null; draw(); paintSwap(); paintSugg(); }
          if (e.detail === "known" || e.detail === "palette") { draw(); if (e.detail === "palette") fits(); }
          if (e.detail === "picker" && view.on) { stage.classList.add("resize"); layout(); setTimeout(() => stage.classList.remove("resize"), 450); } }; // the room makes space for the drawer, and takes it back
        document.addEventListener("rq-room", onRoom); R._readOld();
        const onCookie = () => { if (view.on) layout(true); toastAt(); }; document.addEventListener("rq-cookie", onCookie); // the cookie strip moved the room
        // the room first; the cards under it (Passar rummet) a moment later, so opening a room is one short task (studio2 review minor 10)
        // (a set that went in just before this mount: the whole room first)
        layout(); draw(); toastAt(); if (R._whole && Date.now() - R._whole < 6000 && !mapOf() && view.on) { R._whole = 0; wholeRoom(); }
        $("#rmCols", root).innerHTML = colsHtml(); const fitsLater = () => { if (document.contains(root) && $("#rmCols", root)) fits(); }; /* the customer may have left the page meanwhile */ if (window.requestIdleCallback) requestIdleCallback(fitsLater, { timeout: 600 }); else setTimeout(fitsLater, 120);
        // back from signing in that started at Skapa AI-bild: the AI sheet opens again (within half an hour)
        { const t = +((RQ.ss && RQ.ss.get("rumiq-ai-after")) || 0); if (t && S.customer()) { RQ.ss.set("rumiq-ai-after", ""); if (Date.now() - t < 18e5 && RQ.openAI) setTimeout(() => { if (root.isConnected) RQ.openAI(); }, 500); } }
        if (sel) { const it = R.scene().find((x) => x.h === sel); if (it) lookAt([it]); }
        R._swapLive = (h, colour) => { if (!root.isConnected || !R.inScene(h)) return; const it = R.scene().find((x) => x.h === h); if (it) lookAt([it]); openSwap(h, colour ? "[data-swv][aria-pressed=true]" : ".rm-alt"); };
        { const sw0 = RQ.ss && RQ.ss.get("rumiq-room-swap"); if (sw0) { RQ.ss.set("rumiq-room-swap", ""); const [sw, c] = sw0.split("|"); if (R.inScene(sw)) setTimeout(() => R._swapLive(sw, c === "c"), 300); } }
        // a short phone (iPhone SE): at the start the toolbar (Lägg till, Inred åt mig, Spara, Mer) comes up above the room's bar at the bottom,
        // as far as the picture's top stays under the header (D4)
        setTimeout(() => { if (scrollY > 4 || !document.contains(root)) return; const t = $(".rm-tools", root), bar = document.querySelector(".rm-bar"); if (!t || !bar || !bar.getClientRects().length) return;
          const need = t.getBoundingClientRect().bottom - bar.getBoundingClientRect().top + 8, nav = $("#nav"), up = stage.getBoundingClientRect().top - (nav ? nav.getBoundingClientRect().bottom : 0) - 4;
          const by = Math.min(need, up); if (need > 0 && by > 0) window.scrollBy(0, by); }, 450);
        return () => { if (window.visualViewport) visualViewport.removeEventListener("resize", onVV); tObs.disconnect(); R._swapLive = null; document.removeEventListener("keydown", escCmp, true); cmpEl.remove(); document.removeEventListener("rq-cookie", onCookie); document.removeEventListener("keydown", escMeasure); document.removeEventListener("rq-room", onRoom); document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", undoKey); removeEventListener("resize", onResize); removeEventListener("scroll", onScroll); ["--rm-toast-top", "--rm-toast-l", "--rm-toast-r"].forEach((k) => rootS.removeProperty(k)); R.closePicker(); document.body.classList.remove("on-room", "room-empty"); };
      },
    };
  };
  document.addEventListener("click", (e) => { const a = e.target.closest("[data-room-undo]"); if (!a) return; e.preventDefault(); RQ.toast(R.undo() ? a.dataset.roomUndo || "Ångrat. Den står kvar." : "Det finns inget att ångra."); });
  document.addEventListener("click", async (e) => { const a = e.target.closest("[data-share-room]"); if (!a || !R._share) return; e.preventDefault(); try { await navigator.share({ files: [R._share], title: "Mitt rum" }); } catch (x) {} });

  /* ---------------------------------------------------------------- product picker
     A drawer that leaves the room in view (under it on a phone, beside it on a computer), so you see each
     thing land when you choose it. */
  /* founder 29 nov: the shop's own categories (the names from Butik), each with how many things it has; twelve at a time */
  const PAGE = 12;
  /* things first (founder 29 nov): chosen before there is a room, kept for this visit, put in once the room is there */
  const PRE = "rumiq-room-prelist";
  const preList = () => { try { return (JSON.parse((RQ.ss && RQ.ss.get(PRE)) || "[]") || []).filter((it) => it && itemOf(it)).slice(0, PLACE_MAX); } catch (e) { return []; } };
  const setPre = (l) => { if (RQ.ss) RQ.ss.set(PRE, l.length ? JSON.stringify(l.slice(0, PLACE_MAX)) : ""); };
  const preTotal = (l) => l.reduce((t, it) => t + (itemOf(it).price || 0), 0);
  R.preList = preList;
  /* search that forgives: word stems ("kudde" finds kuddfodral), one wrong or missing letter ("lmpa"), everyday words */
  const ALSO = { gron: "salvia", gront: "salvia", beige: "havre sand", tavla: "affisch", tavlor: "affisch", poster: "affisch", filt: "plad", ljus: "doftljus ljusstake lampa", gardiner: "gardin", kruka: "kruka", vaxt: "kruka", sang: "paslakan", sangklader: "paslakan", burk: "burkar", korg: "korg", lada: "lada", spegel: "" };
  const near = (a, b) => { if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, d = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } } return d + (a.length - i) + (b.length - j) <= 1; };
  const plain = (t) => S.norm(t).normalize("NFD").replace(/[̀-ͯ]/g, "");
  const hit = (p, q, loose) => { const text = plain(S.searchText(p) + " " + (p.variants || []).join(" ")), words = text.split(/[^a-z0-9]+/).filter(Boolean);
    return plain(q).split(/\s+/).filter(Boolean).every((t) => { const alts = [t, ...(ALSO[t] != null ? ALSO[t].split(" ") : [])].filter(Boolean);
      return alts.some((a) => text.includes(a) || (loose && a.length > 3 && (text.includes(a.replace(/(arna|orna|erna|ar|or|er|en|et|e|a)$/, "")) || words.some((w) => { for (let i = 0; i + a.length - 1 <= w.length; i++) { if (w[i] !== a[0]) continue; if (near(a, w.slice(i, i + a.length + 1)) && a.length < w.length - i + 1 || (a.length > 4 && near(a, w.slice(i, i + a.length)))) return true; } return false; })))); }); };
  const picker = document.createElement("div");
  picker.className = "sheet rmpick"; picker.setAttribute("role", "dialog"); picker.setAttribute("aria-labelledby", "pickTitle");
  picker.innerHTML = `<div class="sheet-scrim" data-pick-close></div><div class="sheet-card wide"><span class="sheet-grip" aria-hidden="true"></span>
    <button class="iconbtn sheet-x" type="button" data-pick-close aria-label="Stäng"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <div class="pick-h"><h2 id="pickTitle">Ställ in i rummet</h2><p class="small pick-count" id="pickCount" role="status"></p></div>
    <div class="pickbar"><div class="chips" id="pickGroups" role="group" aria-label="Kategori"></div>
      <label class="sr" for="pickQ">Sök</label><input type="search" id="pickQ" placeholder="Sök, till exempel lampa" autocomplete="off" enterkeyhint="search"></div>
    <div class="pickgrid" id="pickGrid"></div>
    <div class="pickfoot"><p class="small pick-sum" id="pickSum" hidden></p><button class="btn block" type="button" data-pick-close id="pickDone">Klar</button><button class="btn block" type="button" id="pickRoom" hidden>Välj rum</button></div></div>`;
  document.body.appendChild(picker);
  let pickG = "", pickBack = null, pickN = PAGE, preMode = false; const pickV = {};
  const chosenIn = (h) => (preMode ? preList().some((it) => it.h === h) : R.inScene(h));
  const vOf = (h) => { if (preMode) { const it = preList().find((x) => x.h === h); return it ? it.v || 0 : pickV[h] != null ? pickV[h] : firstV(h); } const it = R.scene().find((x) => x.h === h); return it ? it.v || 0 : pickV[h] != null ? pickV[h] : firstV(h); };
  const pickCount = () => { const n = preMode ? preList().length : Math.min(R.scene().length, PLACE_MAX), c = $("#pickCount", picker), sum = $("#pickSum", picker);
    c.textContent = preMode || R.way() === "place" ? `${n} av ${PLACE_MAX} valda` : ""; const l = preMode ? preList() : [];
    sum.hidden = !preMode || !l.length; if (l.length) sum.textContent = `${l.map((it) => itemOf(it).name).join(", ")} · ${kr(preTotal(l))}`;
    $("#pickRoom", picker).hidden = !preMode; $("#pickDone", picker).hidden = preMode; $("#pickRoom", picker).disabled = preMode && !l.length;
    $("#pickRoom", picker).textContent = l.length ? `Välj rum · ${l.length} ${l.length === 1 ? "sak" : "saker"}` : "Välj rum"; };
  const renderPicker = () => {
    const q = $("#pickQ", picker).value.trim(), t = room && room.type;
    const cats = RQ.CATEGORIES.map((c) => ({ c, n: RQ.PRODUCTS.filter((p) => p.cat === c.id).length })).filter((x) => x.n);
    $("#pickGroups", picker).innerHTML = `<button type="button" class="chip" data-g="" aria-pressed="${!pickG}">Allt <span>${RQ.PRODUCTS.length}</span></button>` + cats.map(({ c, n }) => `<button type="button" class="chip" data-g="${c.id}" aria-pressed="${pickG === c.id}">${esc(c.name)} <span>${n}</span></button>`).join("");
    const inG = RQ.PRODUCTS.filter((p) => !pickG || p.cat === pickG); let found = inG.filter((p) => !q || hit(p, q)); if (!found.length) found = inG.filter((p) => hit(p, q, true)); // exact words first; only when nothing is found do stems and one wrong letter count
    const list = found.map((p) => ({ p, m: match(p) })).sort((a, b) => (t ? p2(b.p, t) - p2(a.p, t) : 0) || (b.m || 0) - (a.m || 0));
    const shown = list.slice(0, pickN), left = list.length - shown.length;
    $("#pickGrid", picker).innerHTML = list.length ? shown.map(({ p, m }) => { const on = chosenIn(p.handle), cv = vOf(p.handle), vs = p.variants || [];
      return `<div class="pg-it"><button type="button" class="pg-b" data-room-btn="${p.handle}" aria-pressed="${on}"><span class="pg-cut"><img src="${RQ.cut(p, cv)}" alt="" loading="lazy"></span><b>${esc(p.name)}</b><span>${S.priceText(p)}${m >= 60 ? `<em> · ${m} % färgmatch</em>` : ""}</span><i aria-hidden="true"></i></button>${vs.length > 1 && S.dot(p, 0) ? `<div class="pg-sw" role="group" aria-label="Färg på ${esc(p.name)}">${vs.slice(0, 6).map((v, i) => `<button type="button" data-pick-v="${i}" data-h="${p.handle}" aria-pressed="${i === cv}" aria-label="${esc(v)}" title="${esc(v)}"><i style="background:${esc(p.tone[i] || p.tone[0])}"></i></button>`).join("")}</div>` : ""}</div>`; }).join("")
      + (left > 0 ? `<button type="button" class="btn ghost sm pick-more" id="pickMore">Visa fler (${left} till)</button>` : "")
      : `<p class="pick-none">Inget i sortimentet heter så. Prova ett annat ord eller välj en kategori här ovanför.</p>`;
    pickCount();
  };
  const p2 = (p, t) => (p.rooms.includes(t) ? 1 : 0);
  R.openPicker = (o) => { pickBack = document.activeElement; preMode = !!(o && o.pre) && !room; picker.classList.toggle("pre", preMode); pickN = PAGE;
    $("#pickTitle", picker).textContent = preMode ? "Välj saker" : room && R.way() === "place" ? "Lägg till en sak" : "Ställ in i rummet"; $("#pickQ", picker).value = ""; pickG = ""; $$("[data-g]", picker).forEach((b) => b.setAttribute("aria-pressed", b.dataset.g === "")); renderPicker(); picker.classList.add("open"); document.body.classList.add("picking-room"); emit("picker"); if (matchMedia("(pointer:fine)").matches) setTimeout(() => $("#pickQ", picker).focus({ preventScroll: true }), 80); else setTimeout(() => $(".sheet-x", picker).focus({ preventScroll: true }), 80); };
  const closePicker = () => { const wasPre = preMode; preMode = false; picker.classList.remove("open", "pre"); if (wasPre && RQ.currentRoute && RQ.currentRoute() === "mitt-rum" && !room) RQ.router(); document.body.classList.remove("picking-room"); emit("picker"); if (pickBack && pickBack.focus && document.contains(pickBack)) pickBack.focus({ preventScroll: true }); pickBack = null; };
  picker.addEventListener("click", (e) => { if (e.target.closest("[data-pick-close]")) return closePicker(); const g = e.target.closest("[data-g]"); if (g) { pickG = g.dataset.g; pickN = PAGE; renderPicker(); $("#pickGrid", picker).scrollTo(0, 0); return; }
    if (e.target.closest("#pickMore")) { pickN += PAGE; renderPicker(); return; }
    if (e.target.closest("#pickRoom")) { const its = preList(); if (!its.length) return; closePicker(); R.goPre(); return; }
    /* a colour on the card: the thing in that colour (chosen, or in the room already: its colour changes) */
    const sw = e.target.closest("[data-pick-v]"); if (sw) { const h = sw.dataset.h, v = +sw.dataset.pickV; pickV[h] = v;
      if (preMode) { const l = preList(), it = l.find((x) => x.h === h); if (it) { it.v = v; setPre(l); } else if (l.length < PLACE_MAX) { l.push({ h, v }); setPre(l); } else RQ.toast(`Du kan välja ${PLACE_MAX} saker. Ta bort en först.`); renderPicker(); return; }
      if (R.inScene(h)) { const l = R.scene(), it = l.find((x) => x.h === h); if ((it.v || 0) !== v) R.swapWith(h, h, v); renderPicker(); return; }
      const b = $(`[data-room-btn="${h}"]`, picker); if (b) b.click(); return; } });
  /* searching looks in every category (founder 29 nov, Lovable's flow): a word finds the thing wherever it is */
  $("#pickQ", picker).addEventListener("input", () => { if ($("#pickQ", picker).value.trim()) pickG = ""; pickN = PAGE; renderPicker(); });
  /* the things chosen first go into the room once there is one: a sample room or your own photo (signing in on the way) */
  R.goPre = () => { R.setWay("place"); R.openSetup(() => { const l = preList(); setPre([]); R._resume({ items: l }); }); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && picker.classList.contains("open")) { e.stopImmediatePropagation(); closePicker(); } }, true);
  R.closePicker = () => { if (picker.classList.contains("open")) closePicker(); };
  R.pickerHeight = () => $(".sheet-card", picker).offsetHeight;

  /* ---------------------------------------------------------------- colours, before the whole room goes into the cart */
  const vsheet = document.createElement("div");
  vsheet.className = "sheet"; vsheet.setAttribute("role", "dialog"); vsheet.setAttribute("aria-modal", "true"); vsheet.setAttribute("aria-labelledby", "varTitle");
  vsheet.innerHTML = `<div class="sheet-scrim" data-var-close></div><div class="sheet-card"><span class="sheet-grip" aria-hidden="true"></span>
    <button class="iconbtn sheet-x" type="button" data-var-close aria-label="Stäng"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <h2 id="varTitle">Vilken färg vill du ha?</h2><p class="lead">Välj den färg du vill köpa.</p>
    <div class="varlist" id="varList"></div>
    <div class="pickfoot"><button class="btn block" type="button" id="varGo">Lägg allt i varukorgen</button></div></div>`;
  document.body.appendChild(vsheet);
  let varThen = null, varBack = null;
  const closeVar = () => { vsheet.classList.remove("open"); document.documentElement.style.overflow = ""; if (varBack && varBack.focus && document.contains(varBack)) varBack.focus({ preventScroll: true }); };
  R.openVariants = (handles, then, lead) => { varThen = then; varBack = document.activeElement; const A = S.ask(handles.map(RQ.byHandle)); $("#varTitle", vsheet).textContent = A.q; $(".lead", vsheet).textContent = lead || A.lead; // lead: when the things come from elsewhere than the room picture
    { const t = document.getElementById("toast"); if (t) t.classList.remove("show"); } // nothing left lying on top of the dimmed page
    $("#varList", vsheet).innerHTML = handles.map((h) => { const p = RQ.byHandle(h), vs = S.variantsOf(p), on = Math.max(0, vs.findIndex((v) => !v.soldOut)), far = S.kind(p) === "farg"; return `<div class="var-row" data-h="${h}"><img src="${RQ.cut(p)}" alt="" data-tall><div><b>${esc(p.name)}</b>${lead || !far ? "" : `<small class="var-shown">Bilden visar ${esc(p.variants[0])}</small>`}<div class="chips" role="group" aria-label="${far ? "Färg på" : S.kind(p) === "storlek" ? "Storlek på" : "Välj"} ${esc(p.name)}">${vs.map((v, i) => `<button type="button" class="chip" data-v="${i}" aria-pressed="${i === on}"${v.soldOut ? " disabled" : ""}>${S.dot(p, i) ? `<i style="background:${esc(S.dot(p, i))}"></i>` : ""}${esc(v.title)}${p.vinfo && S.priceRange(p).varies ? ` <small>${kr(v.price)}</small>` : ""}${v.soldOut ? " <small>slut</small>" : ""}</button>`).join("")}</div></div></div>`; }).join("");
    vsheet.classList.add("open"); document.documentElement.style.overflow = "hidden"; setTimeout(() => $(".sheet-x", vsheet).focus(), 60); };
  vsheet.addEventListener("click", (e) => { if (e.target.closest("[data-var-close]")) return closeVar();
    const c = e.target.closest("[data-v]"); if (c) { $$("[data-v]", c.parentElement).forEach((b) => b.setAttribute("aria-pressed", b === c)); return; }
    if (e.target.closest("#varGo")) { const pick = {}; $$(".var-row", vsheet).forEach((r) => { pick[r.dataset.h] = +($("[aria-pressed=true]", r) || { dataset: { v: 0 } }).dataset.v; }); const t = varThen; varThen = null; closeVar(); if (t) t(pick); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && vsheet.classList.contains("open")) { e.stopImmediatePropagation(); closeVar(); } }, true);

  /* ---------------------------------------------------------------- shell: header pill, counts */
  const paint = () => {
    const n = R.scene().length;
    $$("[data-count=scene]").forEach((b) => { if (+b.dataset.n < n) { b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); } b.textContent = n || ""; b.dataset.n = n; });
    $$("[data-room-thumb]").forEach((el) => { el.innerHTML = room ? `<img src="${R.url()}" alt="">` : el.dataset.empty || ""; el.classList.toggle("has", !!room); });
    $$("[data-room-btn]").forEach((b) => { if (preMode && b.closest(".rmpick")) return; const on = R.inScene(b.dataset.roomBtn); b.setAttribute("aria-pressed", on); });
  };
  R.paint = paint;
  document.addEventListener("rq-room", (e) => {
    paint();
    // room photo or mode changed: redraw views that show products
    // (not while openWith is on its way to Mitt rum: that page is drawn once, there; studio3 review minor 11)
    if (e.detail === "room" && !R._going) { const h = (RQ.currentRoute && RQ.currentRoute()) || ""; if (!/^(mitt-rum|studio-rum|kassa|konto)/.test(h)) RQ.router(); }
  });
  document.addEventListener("DOMContentLoaded", paint);

  /* clicks anywhere on the page: put a product in the room, open the setup */
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-room-btn],[data-room-setup],[data-room-sample-now],[data-room-all],[data-room-prepick],[data-room-pregp],[data-room-suggestgo]"); if (!b) return;
    e.preventDefault();
    if (b.matches("[data-room-prepick]")) { R.openPicker({ pre: true }); return; }
    if (b.matches("[data-room-pregp]")) { R.goPre(); return; }
    /* Få ett förslag: a room first (the free sample room or your own photo), then the suggestion opens by itself */
    if (b.matches("[data-room-suggestgo]")) { if (RQ.ss) RQ.ss.set("rumiq-room-suggest", "1"); R.setWay("place"); R.openSetup(() => { if (RQ.currentRoute && RQ.currentRoute() === "mitt-rum") RQ.router(); else location.hash = "#mitt-rum"; }); mode("main", ["Välj rummet du vill ha förslag till", "Ett exempelrum eller ett foto av ditt eget. Sedan föreslår vi saker som passar rummets färger."]); return; }
    if (b.matches("[data-room-all]")) { // several things at once (a saved look, a wish list): into the room, then open it
      const hs = b.dataset.roomAll.split(",").map((x) => x.split("::")).filter(([h]) => RQ.byHandle(h)); if (!hs.length) return; /* "ullmatta-fjord::1" is that size of it */
      const put = () => { hs.forEach(([h, v]) => R.add(h, true, v == null ? null : +v)); if (RQ.currentRoute && /^mitt-rum/.test(RQ.currentRoute())) RQ.router(); else location.hash = "#mitt-rum"; };
      if (room) put(); else R.openSetup(put); return;
    }
    if (b.matches("[data-room-setup]")) { const to = b.dataset.roomSetup; R.openSetup(to ? () => (location.hash = to) : null); return; }
    if (b.matches("[data-room-sample-now]")) { const to = b.dataset.roomSampleNow || "#butik", im = new Image(); b.setAttribute("aria-busy", "true");
      im.onload = () => R.saveImage(im, { sample: true, map: "vardagsrum", type: "vardagsrum", name: "Vardagsrum", src: "assets/img/rum/vardagsrum-tomt-1600.webp" }).then((ok) => { b.removeAttribute("aria-busy"); if (!ok) return;
        // already on that page (the empty Mitt rum): a new hash would change nothing, so the page is drawn again here
        if (RQ.currentRoute && RQ.currentRoute() === to.replace(/^#/, "")) { RQ.router(); scrollTo(0, 0); if (R.scene().length && R.way() !== "place") RQ.toast("Klart. Här är exempelrummet."); } else location.hash = to; });
      im.onerror = () => { b.removeAttribute("aria-busy"); RQ.toast("Exempelrummet gick inte att hämta. Kontrollera uppkopplingen och försök igen."); };
      im.src = "assets/img/rum/vardagsrum-tomt-1600.webp"; return; }
    const h = b.dataset.roomBtn;
    const inPick = !!b.closest(".sheet.rmpick");
    const go = () => { if (!R.inScene(h) && inPick && R.way() === "place" && R.scene().length >= PLACE_MAX) { RQ.toast(`Bilden tar ${PLACE_MAX} saker. Ta bort en först.`); b.setAttribute("aria-pressed", "false"); return; }
      if (R.inScene(h)) { R.remove(h); b.setAttribute("aria-pressed", false); RQ.toast(document.getElementById("rmUndo") ? "Borttagen ur rummet." : 'Borttagen ur rummet. <a href="#" data-room-undo>Ångra</a>'); return; } // in Mitt rum the Ångra button is on the room
      const ok = R.add(h, inPick, inPick ? pickV[h] : null); b.setAttribute("aria-pressed", ok); if (inPick) pickCount();
      if (ok && inPick && R.way() === "place") { const l = R.scene(), i = l.findIndex((x) => x.h === h); if (i >= PLACE_MAX) { const out = l[PLACE_MAX - 1]; const [it] = l.splice(i, 1); l.splice(PLACE_MAX - 1, 0, it); R.saveScene(l, true);
        RQ.toast(`${esc(RQ.byHandle(h).name)} är med i bilden. ${esc(RQ.byHandle(out.h).name)} väntar, bilden tar fem saker åt gången.`); return; } } /* review P2: never "dra den" about a thing that has no pin */
      if (ok && inPick && R.lastMoved === h) RQ.toast(R.way() === "place" ? "Det fanns ingen ledig plats, så den står på golvet. Peka ut var den ska stå." : "Där var det fullt, så den står på golvet. Dra den dit du vill."); };
    if (!room && inPick && preMode) { const l = preList(), i = l.findIndex((it) => it.h === h); if (i >= 0) l.splice(i, 1); else if (l.length >= PLACE_MAX) { RQ.toast(`Du kan välja ${PLACE_MAX} saker. Ta bort en först.`); return; } else l.push({ h, v: pickV[h] != null ? pickV[h] : firstV(h) }); setPre(l); b.setAttribute("aria-pressed", i < 0); pickCount(); return; }
    if (!room) R.openSetup(() => { R.add(h); }); else go();
  });
  /* a sample room kept in this browser from before its new picture: the same things, each on its place in the new one */
  if (room && room.sample && !room.pic) { room.pic = 2; if (NEWPIC.includes(room.map)) room.img = String(room.img).replace(/rum\/(vardagsrum|sovrum)-(\d)/, "rum/$1-tomt-$2"); ls.set(KEY, room);
    if (NEWPIC.includes(room.map)) { const to = []; R.scene().forEach((it) => { const sp = spotFor(itemOf(it), to, false), n = { h: it.h, ...(it.v ? { v: it.v } : {}), x: sp.x, y: sp.y, w: sp.w, w0: sp.w, ...(sp.sy && sp.sy !== 1 ? { sy: sp.sy } : {}), ...(sp.moved ? { on: sp.moved } : {}), flip: false, light: 100 }, tw = trueW(n); if (tw) { n.w = tw; n.real = true; } to.push(n); }); if (to.length) ls.set(SCENE, to); } }
})();
