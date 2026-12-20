// chaseCamera: a smoothed follow camera that sits behind and above the plane,
// lags a touch in turns so the valley swings instead of snapping, and never
// fights the pilot — the plane stays readable in frame at all times.

export function createCamera() {
  return { x: 0, alt: 132, z: -46, roll: 0, shake: 0 };
}

export function updateCamera(cam, plane, dt, gustShake = 0) {
  const k = 1 - Math.pow(0.0015, dt);       // ~fast but not rigid
  const kSlow = 1 - Math.pow(0.02, dt);
  cam.x += (plane.x * 0.82 - cam.x) * kSlow;
  cam.alt += (plane.alt + 13 - cam.alt) * k;
  cam.z = plane.z - 46;                      // fixed chase distance, no rubber-banding
  cam.roll += (plane.roll * 0.38 - cam.roll) * kSlow; // horizon tilts less than the plane
  cam.shake = Math.max(0, cam.shake - dt * 2.4) + gustShake * dt;
  return cam;
}

// Project a world point to screen. Returns null behind the camera.
export function project(cam, view, wx, wy, wz) {
  const dz = wz - cam.z;
  if (dz < 6) return null;
  const f = view.focal;
  return {
    x: view.cx + ((wx - cam.x) * f) / dz,
    y: view.horizon + ((cam.alt - wy) * f) / dz,
    scale: f / dz,
    dz,
  };
}
