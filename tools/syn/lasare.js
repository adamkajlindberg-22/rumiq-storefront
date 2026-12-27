/* The worker that recognises surfaces and furniture in a photo, on the customer's own device. Nothing is sent anywhere.
   DeepLab v3+ with MobileNet v2, trained on ADE20K by Google (Apache 2.0), run with TensorFlow.js (Apache 2.0). */
import * as tf from "@tensorflow/tfjs-core";
import { setWasmPaths } from "@tensorflow/tfjs-backend-wasm";
const N = 151;
let model = null, base = "";
async function load(b) {
  base = b; setWasmPaths({ "tfjs-backend-wasm.wasm": b + "syn.wasm", "tfjs-backend-wasm-simd.wasm": b + "syn-simd.wasm", "tfjs-backend-wasm-threaded-simd.wasm": b + "syn-simd.wasm" });
  try { tf.env().set("WASM_HAS_MULTITHREAD_SUPPORT", false); } catch (e) {}
  const get = async (u) => { const r = await fetch(b + u); if (!r.ok) throw new Error("syn " + r.status); return r; };
  const [list, bin] = await Promise.all([get("syn.json").then((r) => r.json()), get("syn.bin").then((r) => r.arrayBuffer()), tf.setBackend("wasm")]); await tf.ready();
  model = {};
  for (const l of list) { const [a, c, i, o] = l.s, n = a * c * i * o, ch = l.d ? i : o, q = new Int8Array(bin, l.w, n), k = new Float32Array(bin, l.q, ch), w = new Float32Array(n);
    for (let p = 0; p < n; p++) w[p] = q[p] * k[p % ch];
    model[l.n] = { ...l, W: tf.tensor4d(w, l.s), B: tf.tensor1d(new Float32Array(bin, l.b, ch).slice()) }; }
}
const run = (n, x, act) => { const l = model[n];
  return l.d ? tf.fused.depthwiseConv2d({ x, filter: l.W, strides: l.st, pad: "same", dilations: l.dl, bias: l.B, activation: act }) : tf.fused.conv2d({ x, filter: l.W, strides: l.st, pad: "same", bias: l.B, activation: act }); };
function infer(rgb, h, w) {
  return tf.tidy(() => {
    let x = tf.sub(tf.div(tf.tensor4d(rgb, [1, h, w, 3]), 127.5), 1), skip = null;
    x = run("Conv", x, "relu6"); x = run("b/project", run("b/depthwise", x, "relu6"), "linear");
    for (let i = 1; i <= 16; i++) { const e = run(`b_${i}/expand`, x, "relu6"); const d = run(`b_${i}/depthwise`, e, "relu6"); if (i === 2) skip = d; const y = run(`b_${i}/project`, d, "linear"); x = y.shape[3] === x.shape[3] && y.shape[1] === x.shape[1] ? tf.add(x, y) : y; }
    const [, fh, fw] = x.shape, p = run("image_pooling", tf.avgPool(x, [fh, fw], 1, "valid"), "relu");
    x = run("concat_projection", tf.concat([tf.tile(p, [1, fh, fw, 1]), run("aspp0", x, "relu")], 3), "relu");
    const s = run("decoder/feature_projection0", skip, "relu"); x = tf.image.resizeBilinear(x, [s.shape[1], s.shape[2]], true); x = tf.concat([x, s], 3);
    x = run("decoder/decoder_conv0_pointwise", run("decoder/decoder_conv0_depthwise", x, "relu"), "relu"); x = run("decoder/decoder_conv1_pointwise", run("decoder/decoder_conv1_depthwise", x, "relu"), "relu");
    return run("logits/semantic", x, "linear");
  });
}
self.onmessage = async (e) => { const m = e.data;
  try {
    if (!model) await load(m.base);
    const t0 = Date.now(), t = infer(m.rgb, m.h, m.w), [, h, w] = t.shape, d = await t.data(); t.dispose();
    const G = m.groups, K = m.k, out = new Float32Array(h * w * K), arg = new Uint8Array(h * w);
    for (let i = 0, j = 0; i < h * w; i++, j += N) { let mx = -1e9, a = 0, s = 0; for (let c = 0; c < N; c++) if (d[j + c] > mx) { mx = d[j + c]; a = c; } arg[i] = a; for (let c = 0; c < N; c++) { const v = Math.exp(d[j + c] - mx); s += v; out[i * K + G[c]] += v; } for (let c = 0; c < K; c++) out[i * K + c] /= s; }
    self.postMessage({ id: m.id, h, w, arg, p: out, ms: Date.now() - t0 }, [arg.buffer, out.buffer]);
  } catch (err) { self.postMessage({ id: m.id, error: String((err && err.message) || err) }); }
};
