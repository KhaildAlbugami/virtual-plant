// Dummy live readings. Smooth, repeatable waves around each metric's typical value.
// Replace with a real data source later: keep the same sample() / history shape.

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}

export class DummyFeed {
  constructor(id, metrics, alarm) {
    this.metrics = metrics || [];
    this.alarm = alarm || null;
    this.phase = this.metrics.map((_, i) => hash(id + i) * Math.PI * 2);
    this.history = this.metrics.map(() => []);
  }

  value(i, t) {
    const [, , base, swing] = this.metrics[i];
    const p = this.phase[i];
    let v = base + swing * (0.65 * Math.sin(t * 0.21 + p) + 0.35 * Math.sin(t * 1.13 + p * 2.3));
    if (this.alarm && this.alarm.metric === i) v += this.alarm.offset;
    return v;
  }

  sample(t) {
    return this.metrics.map((m, i) => {
      const v = this.value(i, t);
      const h = this.history[i];
      h.push(v);
      if (h.length > 60) h.shift();
      return v;
    });
  }

  /** Fill the history so sparklines are not empty when a panel opens. */
  warm(t, step = 0.5) {
    this.history = this.metrics.map(() => []);
    for (let k = 59; k >= 0; k--) this.sample(t - k * step);
  }
}

export function format(v, decimals) {
  return v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}
