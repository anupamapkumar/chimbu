(function (g) {
  const PC = (g.PC = g.PC || {});
  PC.rand = (a, b) => a + Math.random() * (b - a);
  PC.randi = (a, b) => Math.floor(PC.rand(a, b + 1));
  PC.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  PC.lerp = (a, b, t) => a + (b - a) * t;
  PC.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  PC.ease = {
    inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    out: (t) => 1 - Math.pow(1 - t, 3),
    outBack: (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    sin01: (t) => Math.sin(Math.PI * PC.clamp(t, 0, 1)),
  };
  // weighted random pick: items = [{id, w}]
  PC.weighted = (items) => {
    let sum = 0; for (const i of items) sum += Math.max(0, i.w);
    if (sum <= 0) return items[0];
    let r = Math.random() * sum;
    for (const i of items) { r -= Math.max(0, i.w); if (r <= 0) return i; }
    return items[items.length - 1];
  };
})(typeof window !== 'undefined' ? window : globalThis);
