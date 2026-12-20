// campaignSorties: one dawn, six villages, the light going. Each sortie blows
// harder and pays better; between sorties you refit exactly one thing — bigger
// tank, stronger engine, or repairs — and live with the choice.

export const VILLAGES = ['Lower Mill', 'Stonebridge', 'Apricot Hollow', 'High Terrace', 'Fog Hollow', 'Last Light'];

export const SORTIES = VILLAGES.map((village, i) => ({
  index: i,
  village,
  rings: 3,
  windStrength: 0.22 + i * 0.16,          // 0.22 calm dawn -> 1.02 last-light gusts
  daySeconds: 210 - i * 14,               // the light budget shrinks
  startFuel: 100,
  payMultiplier: 1 + i * 0.25,
  brief: [
    'Calm air. Learn the valley, thread the rings, grease the strip.',
    'The river bends here and so does the wind. Watch the windsock.',
    'Apricot Hollow pays double for a doorstep drop. Mind the terraces.',
    'High Terrace sits in a downdraft bowl. Carry speed on final.',
    'Fog Hollow: the rings sit low and the gusts come sideways.',
    'Last Light. Everything you have learned, into a headwind, at dusk.',
  ][i],
}));

export const REFITS = [
  { id: 'tank', name: 'Long-range tank', detail: '+35 fuel every sortie. Heavy, but the villages stop mattering.' },
  { id: 'engine', name: 'Tuned engine', detail: 'Stronger climb and a faster cruise. Thirstier at full throttle.' },
  { id: 'repair', name: 'Full repair', detail: 'Damage wiped, gear straightened, paint touched up.' },
];

export function totalRings() { return SORTIES.reduce((n, s) => n + s.rings, 0); }
