/* RumIQ: "Kliv in i rummet". A look's photo cut into layers (wall, sofa, table, lamp, candle) that stand at their real
   distances, and a camera that glides into the room with the scroll and leans with the pointer or a finger.
   The first frame is the photo itself, to the pixel: the photo is there at once and the room fades in over it.
   Layers and distances: assets/img/djup/<look>/, made with tools/djup/ (see docs/overlamning/README.md, 2r). */
(() => {
  "use strict";
  const RQ = window.RQ, { esc } = RQ, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const mq = (q) => matchMedia(q).matches, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const W = 1600, H = 1600 * 1358 / 2400, F = 1900, FOCUS = 1.6, TAU = 0.13;
  /* from/to: which part of the photo a narrow screen shows at the start and at the end (0-100 % and px of 1600); on: the layer each dot sits on */
  const SCENES = { "mjuk-kvall": { from: 17, to: 1110, on: { "lysa-keramiklampa": "lampa", "glod-doftljus-keramik": "ljus" }, flame: [0.407, 0.578], lamp: [0.281, 0.32] } };
  const VS = "attribute vec2 a;attribute float z;uniform vec3 t;uniform vec2 v,c;uniform float k;uniform vec4 r;varying vec2 u;varying vec2 w;void main(){w=a/vec2(1600.,905.333);u=(a-r.xy)/(r.zw-r.xy);float d=1./z;vec2 X=(a-vec2(800.,452.667))/1900.*d;vec2 q=1900.*(X-t.xy)/max(d-t.z,.05)+1900.*t.xy/1.6;q=(q+c)*k;gl_Position=vec4(q.x/v.x*2.,-q.y/v.y*2.,0.,1.);}";
  const FS = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nuniform sampler2D i;uniform vec2 f,l;uniform float g;varying vec2 u;varying vec2 w;void main(){vec4 c=texture2D(i,u,-.6);float d=length((w-f)*vec2(1.767,1.));float e=length((w-l)*vec2(1.767,1.));gl_FragColor=vec4(c.rgb*(1.+g*(.13*exp(-d*d*30.)+.03*exp(-e*e*6.))),c.a);}";

  const slow = () => { const c = navigator.connection || {}; return c.saveData === true || /(^|-)[23]g$/.test(c.effectiveType || ""); };
  /* the scene is drawn only where the room can move; anyone else gets the look page with its still picture */
  const can = (id) => !!SCENES[id] && (!!window.RQ_BUILD || (!!window.WebGLRenderingContext && !mq("(prefers-reduced-motion: reduce)") && !slow()));

  const html = (l, room, pic) => `<section class="ld" id="ld" data-look="${esc(l.id)}" aria-label="${esc(l.name)}"><div class="ld-stick">${pic}
      <div class="ld-copy"><span class="eyebrow">Look · <span>${esc(room.name)}</span></span><h1 class="display">${esc(l.name)}</h1><p class="lead">${esc(l.lead)}</p><div class="ld-act" id="ldAct"></div><p class="ld-hint" aria-hidden="true"><i></i><span>Scrolla och kliv in i rummet</span></p></div>
    </div></section>`;

  const mount = (root) => {
    const sec = $("#ld", root); if (!sec) return () => {};
    const id = sec.dataset.look, S = SCENES[id], stick = $(".ld-stick", sec), stage = $(".hs-stage", sec), copy = $(".ld-copy", sec), dots = $$(".hs", stage), dir = `assets/img/djup/${id}/`;
    stage.style.setProperty("--pos", `${S.from}% 50%`); if (window.RQ_BUILD) return () => {}; /* the prerendered page: the photo and the words, no camera */
    let gl = null, cv = null, prog = null, layers = [], map = null, gone = false, raf = 0, last = 0, p = 0, mx = 0, my = 0, tx = 0, ty = 0, born = 0, awake = 0, seen = true, asked = false, U = {}, A = {};
    const live = () => !!gl && !gone && layers.length > 0;
    /* the sizes are read once and again when they change, not for every frame */
    let box = null; const sizes = () => { if (box) return box; const h = sec.offsetHeight; return (box = { room: h - stick.offsetHeight, top: parseFloat(getComputedStyle(stick).top) || 0, w: stage.clientWidth, h: stage.clientHeight, foot: parseFloat(getComputedStyle(stage).getPropertyValue("--ld-foot")) || 0 }); };
    const want = () => { const b = sizes(); return b.room > 0 ? clamp((b.top - sec.getBoundingClientRect().top) / b.room, 0, 1) : 0; };
    /* the camera: k scales the photo to cover the stage, c moves it to the part a narrow screen looks at */
    const cam = (q) => { const { w, h } = sizes(), k = Math.max(w / W, h / H), e = q * q * (3 - 2 * q), hw = w / (2 * k), hh = h / (2 * k);
      const x0 = hw + (S.from / 100) * (W - 2 * hw), x1 = clamp(S.to, hw, W - hw), narrow = clamp((W - 2 * hw) / 500, 0, 1);
      return { w, h, k, cx: W / 2 - (x0 + (x1 - x0) * e * narrow), cy: H / 2 - (hh + 0.5 * (H - 2 * hh)), t: [0.06 * e + mx * 0.03, -0.012 * e + my * 0.016, 0.18 * e] }; };
    const invZ = (n, x, y) => { const l = map && map.lager.find((v) => v.n === n); if (!l) return 0; const i = Math.round(clamp((x - l.r[0]) / (l.r[2] - l.r[0]), 0, 1) * l.c), j = Math.round(clamp((y - l.r[1]) / (l.r[3] - l.r[1]), 0, 1) * l.d); return l.z[j * (l.c + 1) + i] / 1000; };
    /* the dots stand on their things in the room, wherever the camera is */
    let lastO = "", lastShow = -1;
    const place = (m, q) => { const show = clamp((q - 0.14) * 5, 0, 1), foot = m.h - sizes().foot;
      const words = () => { const o = clamp(1 - (q - 0.06) * 4.5, 0, 1).toFixed(3); if (o === lastO) return; lastO = o; copy.style.opacity = o; copy.style.transform = `translate3d(0,${((1 - o) * -26).toFixed(1)}px,0)`; copy.classList.toggle("off", o < 0.05); };
      if (!show && lastShow === 0) return words(); lastShow = show;
      const pts = dots.map((b) => { const x = +b.dataset.x / 100 * W, y = +b.dataset.y / 100 * H, iz = invZ(S.on[b.dataset.hs] || "soffa", x, y); let X = x - W / 2, Y = y - H / 2;
        if (iz && live()) { const d = 1 / iz, n = Math.max(d - m.t[2], 0.05); X = F * (X / F * d - m.t[0]) / n + F * m.t[0] / FOCUS; Y = F * (Y / F * d - m.t[1]) / n + F * m.t[1] / FOCUS; }
        return { b, x: m.w / 2 + m.k * (X + m.cx), y: m.h / 2 + m.k * (Y + m.cy) }; });
      pts.forEach(({ b, x, y }) => { b.style.left = x.toFixed(1) + "px"; b.style.top = y.toFixed(1) + "px"; b.hidden = !(x > 22 && x < m.w - 22 && y > 22 && y < foot - 22); b.classList.toggle("flip", x > m.w * 0.6); });
      stage.style.setProperty("--dots", show.toFixed(3)); stage.classList.toggle("dots", show > 0.4);
      words(); };
    /* full sharpness for as long as the machine keeps up. One that does not (24 frames in a row slower than about 30 a second) gets a slightly smaller picture to draw, in two steps, and moves smoothly instead */
    let res = 1, fN = 0, fSum = 0;
    const pace = (ms) => { if (!live() || ms <= 0 || ms > 400) { fN = fSum = 0; return; } fSum += ms; if (++fN < 24) return; const mean = fSum / fN; fN = fSum = 0; if (mean > 34 && res > 0.6) res = res > 0.8 ? 0.75 : 0.56; };
    const draw = (m, s) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2) * res, cw = Math.round(m.w * dpr), ch = Math.round(m.h * dpr); if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
      gl.viewport(0, 0, cw, ch); gl.uniform3f(U.t, m.t[0], m.t[1], m.t[2]); gl.uniform2f(U.v, m.w, m.h); gl.uniform2f(U.c, m.cx, m.cy); gl.uniform1f(U.k, m.k);
      gl.uniform1f(U.g, (0.6 * Math.sin(s * 7.3) + 0.4 * Math.sin(s * 12.1 + 1.3)) * Math.min(1, s / 2));
      layers.forEach((l) => { gl.bindTexture(gl.TEXTURE_2D, l.tex); gl.uniform4f(U.r, l.r[0], l.r[1], l.r[2], l.r[3]); gl.bindBuffer(gl.ARRAY_BUFFER, l.pos); gl.vertexAttribPointer(A.a, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, l.dep); gl.vertexAttribPointer(A.z, 1, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, l.idx); gl.drawElements(gl.TRIANGLES, l.count, gl.UNSIGNED_SHORT, 0); });
    };
    /* one loop while the room is in sight; it rests 20 s after the last scroll or movement */
    const frame = (ts) => { raf = 0; if (gone || !seen) { last = 0; return; }
      const dt = last ? clamp((ts - last) / 1000, 0, 0.1) : 1 / 60, ease = 1 - Math.exp(-dt / TAU), q = want(); pace(last ? ts - last : 0); last = ts;
      const hello = born ? Math.max(0, (ts - born) / 1000) : 9, lean = hello < 2.8 ? Math.sin(hello / 2.8 * Math.PI * 2) * 0.5 * Math.sin(hello / 2.8 * Math.PI) : 0; /* a small lean when the room has opened, so the depth is seen without touching anything */
      p += (q - p) * ease; mx += (clamp(tx + lean, -1, 1) - mx) * ease * 0.6; my += (ty - my) * ease * 0.6; if (Math.abs(q - p) < 0.0004) p = q;
      const m = cam(p); if (live()) draw(m, born ? Math.max(0, (ts - born) / 1000) : 0); place(m, p);
      if (p !== q || (live() && ts - awake < 20000)) raf = requestAnimationFrame(frame); else last = 0; };
    const wake = () => { awake = performance.now(); if (!raf && !gone) raf = requestAnimationFrame(frame); };

    const drop = () => { box = null; if (gl) { const x = gl.getExtension("WEBGL_lose_context"); gl = null; if (x) x.loseContext(); } layers = []; if (cv) { cv.remove(); cv = null; } stage.classList.remove("on"); };
    const still = () => { drop(); map = null; sec.classList.add("still"); box = null; lastShow = -1; wake(); }; /* no 3D on this machine: the photo, its dots and the words, without the extra scroll */
    const shader = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("shader"); gl.attachShader(prog, s); };
    const buf = (type, data) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, data, gl.STATIC_DRAW); return b; };
    const image = (src) => new Promise((yes, no) => { const i = new Image(); i.onload = () => (i.decode ? i.decode().then(() => yes(i), () => yes(i)) : yes(i)); i.onerror = no; i.src = src; });
    const load = () => { if (asked || gone) return; asked = true;
      const o = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power" }; cv = document.createElement("canvas"); cv.className = "ld-cv"; cv.setAttribute("aria-hidden", "true");
      let two = true; gl = cv.getContext("webgl2", o); if (!gl) { two = false; gl = cv.getContext("webgl", o); } if (!gl) return still(); const mine = gl; gl = null;
      fetch(dir + "djup.json").then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => Promise.all(d.lager.map((l) => image(dir + l.n + ".webp"))).then(async (im) => {
        if (gone) return; gl = mine; map = d; prog = gl.createProgram(); shader(gl.VERTEX_SHADER, VS); shader(gl.FRAGMENT_SHADER, FS); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("link"); gl.useProgram(prog);
        ["t", "v", "c", "k", "r", "f", "l", "g"].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); }); ["a", "z"].forEach((n) => { A[n] = gl.getAttribLocation(prog, n); gl.enableVertexAttribArray(A[n]); });
        gl.uniform2f(U.f, S.flame[0], S.flame[1]); gl.uniform2f(U.l, S.lamp[0], S.lamp[1]); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        /* one layer at a time, with a drawn frame between them: the page scrolls on while the room is made */
        const made = []; for (let n = 0; n < d.lager.length; n++) { const l = d.lager[n]; await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 0))); if (gone || !gl) return;
          const pos = [], idx = [], w = l.c + 1; for (let j = 0; j <= l.d; j++) for (let i = 0; i <= l.c; i++) { pos.push(l.r[0] + (l.r[2] - l.r[0]) * i / l.c, l.r[1] + (l.r[3] - l.r[1]) * j / l.d); if (i < l.c && j < l.d) { const a = j * w + i; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); } }
          const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im[n]); if (two) gl.generateMipmap(gl.TEXTURE_2D);
          [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, two ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
          made.push({ r: l.r, tex, pos: buf(gl.ARRAY_BUFFER, new Float32Array(pos)), dep: buf(gl.ARRAY_BUFFER, new Float32Array(l.z.map((v) => v / 1000))), idx: buf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx)), count: idx.length }); }
        layers = made;
        cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (live()) still(); });
        /* the room opens on the photo itself and glides from there, also when the page is already scrolled */
        $(".hs-drift", stage).insertBefore(cv, $(".hs-layer", stage)); p = 0; born = performance.now(); draw(cam(0), 0); requestAnimationFrame(() => stage.classList.add("on")); wake();
      })).catch(() => { if (!gone) still(); }); };

    const lean = (x, y) => { const r = stage.getBoundingClientRect(); tx = clamp(((x - r.left) / r.width) * 2 - 1, -1, 1); ty = clamp(((y - r.top) / r.height) * 2 - 1, -1, 1); wake(); };
    const move = (e) => { if (e.pointerType === "mouse") lean(e.clientX, e.clientY); }, leave = () => { tx = ty = 0; wake(); };
    let fx = 0, f0 = 0; /* a finger that slides sideways leans the room; up and down is still the scroll */
    const tStart = (e) => { fx = e.touches[0].clientX; f0 = tx; }, tMove = (e) => { tx = clamp(f0 - (e.touches[0].clientX - fx) / (stage.clientWidth * 0.4), -1, 1); wake(); };
    const opt = { passive: true };
    stick.addEventListener("pointermove", move, opt); stick.addEventListener("pointerleave", leave); stick.addEventListener("touchstart", tStart, opt); stick.addEventListener("touchmove", tMove, opt); stick.addEventListener("touchend", leave, opt); stick.addEventListener("touchcancel", leave, opt);
    addEventListener("scroll", wake, opt); const resized = () => { box = null; lastShow = -1; wake(); }; addEventListener("resize", resized); const ro = "ResizeObserver" in window ? new ResizeObserver(resized) : null; if (ro) { ro.observe(stage); ro.observe(sec); }
    const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) wake(); }) : null; if (io) io.observe(stick);
    const onAct = (e) => { if (!e.target.closest("[data-ld-list]")) return; const t = $(".lp-grid", root); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); }; sec.addEventListener("click", onAct);
    const first = $(".hs-img", stage), begin = () => { idle = setTimeout(load, 250); }; let idle = 0; if (first && !first.complete) first.addEventListener("load", begin, { once: true }); else begin();
    p = want(); place(cam(p), p); wake();
    return () => { gone = true; clearTimeout(idle); cancelAnimationFrame(raf); if (io) io.disconnect(); removeEventListener("scroll", wake); removeEventListener("resize", resized); if (ro) ro.disconnect(); drop(); };
  };
  RQ.djup = { can, html, mount };
})();
