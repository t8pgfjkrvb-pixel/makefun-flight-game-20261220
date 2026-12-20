// crashInvestigator: after every sortie the valley's one-man air-accident board
// (the postmaster, with a clipboard) reconstructs what happened from the flight
// recorder: a cause chain, not just a score. Clean flights get a clean report.

export function investigate(flight) {
  // flight: { outcome, minSpeed, stallSeconds, minFuel, maxSink, damage,
  //           ringsHit, ringsTotal, dropLabel, landing, windNote, refuelled }
  const chain = [];
  if (flight.stallSeconds > 0.4) chain.push(`Wing stalled for ${flight.stallSeconds.toFixed(1)} s (slowest ${Math.round(flight.minSpeed)} m/s) — height was traded to recover.`);
  if (flight.minFuel <= 0) chain.push('Tank ran dry; the last stretch was a glide with no go-around.');
  else if (flight.minFuel < 15) chain.push(`Fuel state got thin (${Math.round(flight.minFuel)}% at worst) — the village refuel was there for a reason.`);
  if (flight.refuelled) chain.push('Took a village refuel: safe, but the score paid for the stop.');
  if (flight.maxSink > 7) chain.push(`Sink rate peaked at ${flight.maxSink.toFixed(1)} m/s in a downdraft off the terraces.`);
  if (flight.damage >= 50) chain.push('Airframe damage is structural. The mechanic has been notified and is sighing.');
  else if (flight.damage > 0) chain.push(`Damage ${Math.round(flight.damage)}% — bent gear and a story for the hangar.`);
  if (flight.ringsHit < flight.ringsTotal) chain.push(`Threaded ${flight.ringsHit} of ${flight.ringsTotal} rings; the rest of the mail went by road.`);
  if (flight.dropLabel) chain.push(`Mail drop: ${flight.dropLabel}.`);
  if (flight.landing) chain.push(`Touchdown graded ${flight.landing.grade} (${flight.landing.verdict}).`);
  if (chain.length === 0) chain.push('Nothing to investigate. The postmaster stamped the form and went back to bed.');
  const headline = flight.outcome === 'crashed' ? 'WHAT HAPPENED — airframe lost'
    : flight.outcome === 'landed' ? 'WHAT HAPPENED — sortie complete'
    : 'WHAT HAPPENED — sortie ended early';
  return { headline, chain, windNote: flight.windNote || '' };
}
