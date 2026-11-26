// Dark mode for the 3D scene: the studio goes near-black and every grey material is remapped, keeping its order
// (light clay becomes dark charcoal, dark details stay darker), like a matte dark car on a night road.
// Colour that means something is left alone: green (your hand), the spectrum (model answers), textures.
// Pencil drawings (placeholders) turn into light lines on dark paper, like road markings.

import * as THREE from 'three';

const hsl = { h: 0, s: 0, l: 0 };
const SRGB = THREE.SRGBColorSpace;

function remember(m) {
  if (m.userData.themeLight) return m.userData.themeLight;
  const t = { color: m.color?.getHex(SRGB), opacity: m.opacity };
  m.userData.themeLight = t;
  return t;
}

/** Dark-mode colour of one material (or null = leave it). */
function darkHex(m, light) {
  if (m.userData.themeSkip || !m.color) return null;
  if (m.userData.themeDark != null) return m.userData.themeDark;
  const c = new THREE.Color().setHex(light.color, SRGB);
  c.getHSL(hsl, SRGB);
  if (hsl.s > 0.3) return null;                                        // green, spectrum colours, flame: keep
  if (m.isLineBasicMaterial) return 0xd9d9d9;                          // pencil lines -> light lines
  if (m.isMeshBasicMaterial && m.side === THREE.BackSide) return 0xd9d9d9; // pencil silhouettes
  if (m.isMeshBasicMaterial && m.map) return m.toneMapped === false && light.color === 0xffffff && m.polygonOffset ? 0x3c3c3c : null; // hatched paper only
  if (m.isMeshBasicMaterial && m.polygonOffset) return 0x262626;       // pencil paper
  if (m.isMeshBasicMaterial) return new THREE.Color().setHSL(hsl.h, hsl.s * 0.5, Math.max(0.16, 0.62 - 0.45 * hsl.l), SRGB).getHex(SRGB); // scale ticks etc.
  if (m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshLambertMaterial) {
    return new THREE.Color().setHSL(hsl.h, hsl.s * 0.15, 0.06 + 0.24 * hsl.l, SRGB).getHex(SRGB);
  }
  return null;
}

export function themeMaterial(m, dark) {
  if (!m || m.isShaderMaterial || m.userData.themeSkip) return;   // skipped ones set their own colours
  if (m.isShadowMaterial) { const l = remember(m); m.opacity = dark ? Math.min(0.6, l.opacity * 2.6) : l.opacity; return; }
  if (!m.color) return;
  const light = remember(m);
  const d = dark ? darkHex(m, light) : null;
  m.color.setHex(d ?? light.color, SRGB);
}

/** Apply to everything under `root` (visible or not). */
export function themeObject(root, dark) {
  const seen = new Set();
  root.traverse((o) => {
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) if (!seen.has(m)) { seen.add(m); themeMaterial(m, dark); }
  });
}
