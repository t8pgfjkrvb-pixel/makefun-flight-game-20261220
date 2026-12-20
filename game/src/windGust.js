// windGust: valley wind. A steady crosswind plus travelling gusts that roll down
// from the terraces; the windsock and the HUD arrow read the same numbers the
// flight model feels, so a push never comes out of nowhere.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// strength 0..1 scales the whole field (later sorties blow harder).
export function createWind(seed, strength = 0.4) {
  const rand = mulberry32(seed);
  const gusts = Array.from({ length: 7 }, () => ({
    phase: rand() * Math.PI * 2,
    period: 5 + rand() * 9,          // seconds per gust cycle
    amp: 0.5 + rand() * 0.9,
    zBand: rand() * 2600,            // gusts live at a stretch of valley
  }));
  const baseCross = (rand() * 2 - 1) * 3.2 * strength;
  return {
    strength, baseCross,
    // Sample at a place and time: { cross: m/s sideways, sink: m/s downdraft }
    sample(z, t) {
      let cross = baseCross, sink = 0;
      for (const g of gusts) {
        const near = Math.exp(-Math.pow((z - g.zBand) / 420, 2));
        const wave = Math.sin(t * (Math.PI * 2 / g.period) + g.phase);
        cross += wave * g.amp * 4.6 * strength * near;
        sink += Math.max(0, wave) * g.amp * 1.9 * strength * near;
      }
      return { cross, sink };
    },
    describe() {
      const dir = baseCross >= 0 ? 'from the west terraces' : 'from the east terraces';
      const kt = Math.round(Math.abs(baseCross) * 1.94);
      return strength < 0.25 ? 'calm dawn air' : `crosswind ${kt} kt ${dir}, gusting`;
    },
  };
}
