// Sea Swimming, Walkable Harbor Piers, Interactive Sailable Voxel Ships, Wake Foam, and Coastal Swimmers.

import * as THREE from "three";
import { Vox, buildVoxelMesh } from "./vox.js";
import {
  buildCharacterAvatarRig,
  createSpeechBubbleSprite,
  sanitizeAppearance,
} from "./character_system.js";

export const SEA_WATER_Y = -0.56;
export const SEA_MAX_OFFSHORE = 148.0;
export const SWIM_DEPTH_THRESHOLD = 0.68;
export const WADE_DEPTH_THRESHOLD = 0.14;

function wrapPi(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(from, to, alpha) {
  return from + wrapPi(to - from) * alpha;
}

/**
 * Gentle deterministic ocean swell height offset at world (x, z, t).
 * Calms smoothly near the dry beach waterline so waves never clip through dry sand.
 */
export function getSeaWaveOffset(x, z, t, inlandMargin = -20) {
  const offshore = Math.max(0, -inlandMargin - 5.2);
  const ampScale = Math.min(1, offshore / 12.0);
  const w1 = Math.sin(x * 0.085 + z * 0.045 + t * 1.48) * 0.055;
  const w2 = Math.cos(z * 0.092 - x * 0.052 - t * 1.18) * 0.042;
  const w3 = Math.sin((x - z) * 0.14 + t * 2.05) * 0.018;
  return (w1 + w2 + w3) * ampScale;
}

/**
 * Find the exact (x, z) along radial angle `theta` where `getIslandInlandMargin(x, z) === targetMargin`.
 */
function findCoastPointAtAngle(theta, targetMargin, getIslandInlandMargin) {
  const ux = Math.cos(theta);
  const uz = Math.sin(theta);
  let lo = 80;
  let hi = 340;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) * 0.5;
    if (getIslandInlandMargin(ux * mid, uz * mid) >= targetMargin) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return { x: ux * lo, z: uz * lo, r: lo };
}

/**
 * Locate 4 sandy beach coves around the island (lowest cliff factor in each quadrant),
 * with Cove 0 placed along the sunlit south-southeast coast for the main GeminIsland Harbor.
 */
function findSandyCoves(getIslandInlandMargin, getIslandCliffFactor) {
  // Search windows in radians: South-East (main harbor), South-West, North-West, North-East
  const windows = [
    [0.55, 1.55],
    [2.05, 3.05],
    [-2.75, -1.75],
    [-1.15, -0.15],
  ];
  const names = [
    "Sunlit Harbor",
    "Coral Cove",
    "Lagoon Pier",
    "Breeze Bay",
  ];

  return windows.map(([a0, a1], idx) => {
    let bestTheta = (a0 + a1) * 0.5;
    let bestCliff = Infinity;
    for (let s = 0; s <= 40; s++) {
      const th = a0 + ((a1 - a0) * s) / 40;
      const c = getIslandCliffFactor(th);
      if (c < bestCliff) {
        bestCliff = c;
        bestTheta = th;
      }
    }

    // Compute exact outward coastal normal via finite difference around bestTheta
    const pCrest = findCoastPointAtAngle(bestTheta, 0.0, getIslandInlandMargin);
    const pLeft = findCoastPointAtAngle(bestTheta - 0.035, 0.0, getIslandInlandMargin);
    const pRight = findCoastPointAtAngle(bestTheta + 0.035, 0.0, getIslandInlandMargin);
    const tx = pRight.x - pLeft.x;
    const tz = pRight.z - pLeft.z;
    const tLen = Math.hypot(tx, tz) || 1;
    // Outward normal pointing toward the sea
    let nx = tz / tLen;
    let nz = -tx / tLen;
    if (nx * Math.cos(bestTheta) + nz * Math.sin(bestTheta) < 0) {
      nx = -nx;
      nz = -nz;
    }

    // Pier extends from inland margin +2.0m out to -15.5m (into clear turquoise water)
    const startX = pCrest.x - nx * 2.0;
    const startZ = pCrest.z - nz * 2.0;
    const pierLength = idx === 0 ? 20.0 : 17.0;
    const pierHalfWidth = idx === 0 ? 2.4 : 1.9;
    // Local -Z points straight out to sea along (nx, nz)
    const yaw = Math.atan2(-nx, -nz);

    return {
      id: `cove_${idx}`,
      name: names[idx],
      theta: bestTheta,
      crestX: pCrest.x,
      crestZ: pCrest.z,
      nx,
      nz,
      yaw,
      startX,
      startZ,
      endX: startX + nx * pierLength,
      endZ: startZ + nz * pierLength,
      pierLength,
      pierHalfWidth,
      deckY: 0.22,
    };
  });
}

/**
 * Build a walkable micro-voxel wooden harbor pier with pilings, warm brass lanterns,
 * rope bollards, and mooring cleats. Local origin is at the landward start; extends along -Z!
 */
function buildHarborPierGroup(cove, isMainHarbor) {
  const group = new THREE.Group();
  const s = 0.25;
  const v = new Vox(isMainHarbor ? 811 : 823 + Math.round(Math.abs(cove.theta * 100)));

  const lenVox = Math.round(cove.pierLength / s);
  const hwVox = Math.round(cove.pierHalfWidth / s);
  const deckY = 1; // top surface ~ 0.25m

  // Timber deck planks extending along -Z from z=0 to z=-lenVox
  for (let z = 0; z >= -lenVox; z--) {
    const isGap = z % 3 === 0;
    const plankCol = isGap ? "oak" : z % 2 === 0 ? "wood" : "woodLight";
    v.box(-hwVox, 0, z, hwVox, deckY, z + 1, plankCol);
    // Side stringer rails
    v.box(-hwVox, -1, z, -hwVox + 1, 0, z + 1, "woodDark");
    v.box(hwVox - 1, -1, z, hwVox, 0, z + 1, "woodDark");
  }

  // T-head mooring platform at the seaward tip of the main harbor pier
  if (isMainHarbor) {
    const tHalf = hwVox + 10;
    for (let z = -lenVox + 8; z >= -lenVox; z--) {
      const col = z % 2 === 0 ? "wood" : "woodLight";
      v.box(-tHalf, 0, z, tHalf, deckY, z + 1, col);
      v.box(-tHalf, -1, z, tHalf, 0, z + 1, "woodDark");
    }
    // Pilings under T-head wings
    for (const px of [-tHalf + 1, -hwVox - 4, hwVox + 4, tHalf - 2]) {
      v.box(px, -11, -lenVox + 1, px + 2, 4, -lenVox + 3, "woodDark");
      v.box(px, 4, -lenVox + 1, px + 2, 5, -lenVox + 3, "brass");
    }
    // Extra pilings on landward edge of T-head
    for (const px of [-tHalf + 1, tHalf - 2]) {
      v.box(px, -11, -lenVox + 7, px + 2, 3, -lenVox + 9, "woodDark");
    }
  }

  // Sturdy oak pilings & mooring posts every 14 voxels down to seabed
  for (let z = -6; z >= -lenVox; z -= 14) {
    const postTop = z <= -lenVox + 4 ? 4 : 3;
    v.box(-hwVox - 1, -11, z - 1, -hwVox + 1, postTop, z + 1, "woodDark");
    v.box(hwVox - 1, -11, z - 1, hwVox + 1, postTop, z + 1, "woodDark");
    // Brass mooring cleat cap
    v.box(-hwVox - 1, postTop, z - 1, -hwVox + 1, postTop + 1, z + 1, "brass");
    v.box(hwVox - 1, postTop, z - 1, hwVox + 1, postTop + 1, z + 1, "brass");
  }

  // Warm harbor lantern posts near the seaward end
  const lampZ = -lenVox + 2;
  for (const side of [-1, 1]) {
    const lx = side * (hwVox - 1);
    v.box(lx, 1, lampZ, lx + 1, 11, lampZ + 1, "iron");
    v.box(lx - 1, 11, lampZ - 1, lx + 2, 13, lampZ + 2, "warmGlow", 1.35);
    v.box(lx - 1, 13, lampZ - 1, lx + 2, 14, lampZ + 2, "iron");
  }

  // Life preserver ring hung on a pier post
  v.ringAxis("z", -hwVox, 2, -lenVox + 16, -lenVox + 17, 2.2, 1.0, "red");
  v.put(-hwVox, 4, -lenVox + 16, "white");
  v.put(-hwVox, 0, -lenVox + 16, "white");

  const pierMesh = buildVoxelMesh(v, { scale: s, castShadow: true, receiveShadow: true });
  pierMesh.matrixAutoUpdate = false;
  pierMesh.updateMatrix();
  group.add(pierMesh);

  // Charming beach umbrellas & towel on the sandy beach next to the main harbor!
  if (isMainHarbor) {
    const beachDefs = [
      { lx: -9.5, lz: -5.5, col1: "#df5246", col2: "#fcfaf5", towel: "#5ce6db" },
      { lx: 10.2, lz: -6.2, col1: "#4c82d4", col2: "#f6d55c", towel: "#ec8db0" },
      { lx: -15.0, lz: -6.0, col1: "#47b0a3", col2: "#fcfaf5", towel: "#ffb642" },
    ];
    for (let i = 0; i < beachDefs.length; i++) {
      const bd = beachDefs[i];
      const bv = new Vox(860 + i * 19);
      // Striped beach umbrella
      bv.box(0, 0, 0, 1, 12, 1, "woodLight");
      for (let x = -5; x <= 5; x++) {
        for (let z = -5; z <= 5; z++) {
          const r = Math.hypot(x, z);
          if (r <= 5.4) {
            const drop = Math.floor(r * 0.42);
            const ang = Math.atan2(z, x);
            const stripe = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 8) % 2 === 0;
            bv.put(x, 12 - drop, z, stripe ? bd.col1 : bd.col2);
          }
        }
      }
      bv.put(0, 13, 0, "gold");
      // Beach towel beside umbrella
      bv.box(3, 0, -3, 8, 1, 4, bd.towel);
      bv.box(3, 0, -3, 8, 1, -2, "white");
      bv.box(3, 0, 3, 8, 1, 4, "white");

      const umb = buildVoxelMesh(bv, { scale: 0.2, castShadow: true, receiveShadow: true });
      umb.position.set(bd.lx, -0.28, bd.lz);
      umb.rotation.y = i * 0.9;
      umb.matrixAutoUpdate = false;
      umb.updateMatrix();
      group.add(umb);
    }
  }

  group.position.set(cove.startX, 0, cove.startZ);
  group.rotation.y = cove.yaw;
  group.updateMatrixWorld(true);
  return group;
}

/**
 * Build a composite, multi-part sailable voxel ship/boat (bow faces local -Z!).
 * Variants: "sloop" (sailboat), "schooner" (two-masted wooden ship), "cruiser" (coastal motorboat).
 */
function buildVoxelShipModel(spec) {
  const root = new THREE.Group();
  root.name = `sea-ship-${spec.id}`;
  const hullGroup = new THREE.Group();
  root.add(hullGroup);

  const s = spec.variant === "schooner" ? 0.24 : 0.22;
  const hullVox = new Vox(spec.seed || 701);

  const hullPrimary = spec.hullColor || "wood";
  const hullTrim = spec.trimColor || "white";
  const hullDark = spec.hullDark || "woodDark";
  const deckCol = spec.deckColor || "woodLight";
  const sailPrimary = spec.sailColor || "white";
  const sailStripe = spec.sailStripe || "red";

  let helmLocal = { x: 0, y: 0.65, z: 1.5 };
  let eyeLocal = { x: 0, y: 2.15, z: 1.55 };
  let sternZ = 2.6;
  let bowZ = -3.0;
  let halfWidth = 1.4;
  let boardRadius = 5.4;

  const animatedSails = [];
  const animatedFlags = [];
  let rudderPivot = null;
  let propPivot = null;

  if (spec.variant === "schooner") {
    // Grand two-masted wooden sailing ship (bow at -Z, stern at +Z)
    // Tapered carved voxel hull: length ~ 44 voxels (~10.5m), beam ~ 14 voxels (~3.4m)
    for (let z = -22; z <= 18; z++) {
      let halfW = 7;
      if (z < -10) {
        const t = (-z - 10) / 12;
        halfW = Math.max(1, Math.round(7 * (1 - t * t * 0.92)));
      } else if (z > 13) {
        const t = (z - 13) / 5;
        halfW = Math.max(4, Math.round(7 - t * 2.2));
      }
      // Keel & submerged belly
      hullVox.box(-Math.max(1, halfW - 2), -2, z, Math.max(1, halfW - 2), 0, z + 1, hullDark);
      // Lower hull
      hullVox.box(-halfW + 1, 0, z, halfW - 1, 2, z + 1, hullPrimary);
      // Upper hull walls + decorative stripe
      hullVox.box(-halfW, 2, z, halfW, 4, z + 1, hullPrimary);
      hullVox.box(-halfW, 3, z, halfW, 4, z + 1, hullTrim);
      // Recessed wooden deck interior
      if (halfW >= 3 && z > -18 && z < 16) {
        hullVox.clear(-halfW + 1, 3, z, halfW - 1, 5, z + 1);
        hullVox.box(-halfW + 1, 2, z, halfW - 1, 3, z + 1, deckCol);
      }
    }
    // Raised bowsprit spar at -Z
    hullVox.line(0, 4, -20, 0, 6, -28, 0.85, "woodDark");
    // Raised stern quarterdeck + railings
    hullVox.box(-6, 3, 9, 6, 5, 17, deckCol);
    hullVox.box(-6, 5, 9, -5, 7, 17, hullDark);
    hullVox.box(5, 5, 9, 6, 7, 17, hullDark);
    hullVox.box(-6, 5, 16, 6, 7, 17, hullDark);
    // Wooden ship's wheel & binnacle compass stand
    hullVox.box(-1, 5, 10, 1, 9, 11, "woodDark");
    hullVox.ringAxis("z", 0, 9, 10, 11, 2.3, 1.3, "brass");
    // Warm glowing stern & bow lanterns
    hullVox.box(-1, 7, 17, 1, 9, 19, "warmGlow", 1.35);
    hullVox.box(-1, 5, -21, 1, 6, -20, "warmGlow", 1.15);
    // Cozy deck cargo crates & benches
    hullVox.box(-4, 3, -6, -2, 5, -3, "crate");
    hullVox.box(2, 3, 2, 4, 4, 6, "wood");
    // Two tall wooden masts + crow's nest
    hullVox.box(-1, 3, -8, 1, 28, -6, "woodDark");
    hullVox.box(-1, 3, 4, 1, 25, 6, "woodDark");
    hullVox.box(-2, 22, -9, 2, 24, -5, "wood");
    hullVox.clear(-1, 23, -8, 1, 25, -6);

    const hullMesh = buildVoxelMesh(hullVox, { scale: s, castShadow: true, receiveShadow: true });
    hullGroup.add(hullMesh);

    // Two articulated billowing sails (fore & main) that swivel slightly with wind & rudder!
    for (const [mz, width, height, yBase] of [
      [-7, 10, 14, 7],
      [5, 9, 12, 7],
    ]) {
      const sailPivot = new THREE.Group();
      sailPivot.position.set(0, yBase * s, mz * s);
      const sv = new Vox(spec.seed + mz * 13);
      // Horizontal yardarm beams
      sv.box(-width - 1, height, 0, width + 1, height + 1, 1, "woodDark");
      sv.box(-width, 0, 0, width, 1, 1, "woodDark");
      // Billowing curved sail cloth
      for (let sy = 1; sy < height; sy++) {
        const belly = Math.round(Math.sin((sy / height) * Math.PI) * 2.2);
        const col = sy === Math.floor(height * 0.5) || sy === Math.floor(height * 0.5) + 1 ? sailStripe : sailPrimary;
        sv.box(-width, sy, -belly - 1, width, sy + 1, -belly, col);
      }
      sailPivot.add(buildVoxelMesh(sv, { scale: s, castShadow: true, receiveShadow: true }));
      hullGroup.add(sailPivot);
      animatedSails.push(sailPivot);
    }

    // Masthead pennant flag
    const flagPivot = new THREE.Group();
    flagPivot.position.set(0, 27.5 * s, -7 * s);
    const fv = new Vox(spec.seed + 55);
    fv.box(0, 0, 0, 1, 2, 6, sailStripe);
    fv.box(0, 0, 6, 1, 1, 9, "gold");
    flagPivot.add(buildVoxelMesh(fv, { scale: s, castShadow: false }));
    hullGroup.add(flagPivot);
    animatedFlags.push(flagPivot);

    helmLocal = { x: 0, y: 5 * s, z: 12.6 * s };
    eyeLocal = { x: 0, y: 5 * s + 1.56, z: 12.2 * s };
    sternZ = 18 * s;
    bowZ = -23 * s;
    halfWidth = 7.5 * s;
    boardRadius = 7.2;
  } else if (spec.variant === "cruiser") {
    // Sleek coastal motor cruiser / runabout (bow at -Z, stern at +Z)
    for (let z = -14; z <= 12; z++) {
      let halfW = 6;
      if (z < -5) {
        const t = (-z - 5) / 9;
        halfW = Math.max(1, Math.round(6 * (1 - t * t * 0.92)));
      }
      hullVox.box(-Math.max(1, halfW - 1), -1, z, Math.max(1, halfW - 1), 1, z + 1, hullDark);
      hullVox.box(-halfW, 1, z, halfW, 3, z + 1, hullPrimary);
      hullVox.box(-halfW, 3, z, halfW, 4, z + 1, hullTrim);
      if (halfW >= 3 && z > -10 && z < 10) {
        hullVox.clear(-halfW + 1, 2, z, halfW - 1, 5, z + 1);
        hullVox.box(-halfW + 1, 1, z, halfW - 1, 2, z + 1, deckCol);
      }
    }
    // Foredeck + curved wraparound glass windshield
    hullVox.box(-5, 3, -10, 5, 4, -4, hullTrim);
    hullVox.box(-5, 4, -5, 5, 6, -4, "glass");
    hullVox.box(-5, 4, -4, -4, 6, -1, "glass");
    hullVox.box(4, 4, -4, 5, 6, -1, "glass");
    // Helm dashboard & steering wheel
    hullVox.box(-3, 2, -4, 3, 5, -2, "slate");
    hullVox.ringAxis("z", 0, 5, -2, -1, 1.5, 0.8, "charcoal");
    // Cushioned bench seats
    hullVox.box(-4, 2, 5, 4, 4, 9, sailStripe);
    hullVox.box(-4, 4, 8, 4, 5, 9, "white");
    // Navigation lights & outboard motor cowl
    hullVox.put(-5, 4, -7, "red", 1.1);
    hullVox.put(4, 4, -7, "screenGreen", 1.1);
    hullVox.box(-2, 1, 12, 2, 5, 14, "slate");
    hullVox.box(-2, 4, 12, 2, 5, 14, hullTrim);

    hullGroup.add(buildVoxelMesh(hullVox, { scale: s, castShadow: true, receiveShadow: true }));

    // Spinning outboard propeller at stern
    propPivot = new THREE.Group();
    propPivot.position.set(0, 0.2 * s, 14.3 * s);
    const pv = new Vox(spec.seed + 77);
    pv.box(-2, -1, 0, 2, 1, 1, "brass");
    pv.box(-1, -2, 0, 1, 2, 1, "brass");
    propPivot.add(buildVoxelMesh(pv, { scale: s * 0.75, castShadow: false }));
    hullGroup.add(propPivot);

    helmLocal = { x: 0, y: 2.1 * s, z: 1.5 * s };
    eyeLocal = { x: 0, y: 2.1 * s + 1.54, z: 1.2 * s };
    sternZ = 14 * s;
    bowZ = -14.5 * s;
    halfWidth = 6.2 * s;
    boardRadius = 5.6;
  } else {
    // Classic sunlit coastal sloop sailboat (bow at -Z, stern at +Z)
    for (let z = -15; z <= 13; z++) {
      let halfW = 6;
      if (z < -5) {
        const t = (-z - 5) / 10;
        halfW = Math.max(1, Math.round(6 * (1 - t * t * 0.92)));
      } else if (z > 8) {
        const t = (z - 8) / 5;
        halfW = Math.max(3, Math.round(6 - t * 2.2));
      }
      hullVox.box(-Math.max(1, halfW - 1), -1, z, Math.max(1, halfW - 1), 1, z + 1, hullDark);
      hullVox.box(-halfW, 1, z, halfW, 3, z + 1, hullPrimary);
      hullVox.box(-halfW, 3, z, halfW, 4, z + 1, hullTrim);
      if (halfW >= 3 && z > -10 && z < 11) {
        hullVox.clear(-halfW + 1, 2, z, halfW - 1, 5, z + 1);
        hullVox.box(-halfW + 1, 1, z, halfW - 1, 2, z + 1, deckCol);
      }
    }
    // Foredeck & cozy side benches
    hullVox.box(-4, 3, -11, 4, 4, -5, deckCol);
    hullVox.box(-4, 2, -2, -3, 3, 6, "wood");
    hullVox.box(3, 2, -2, 4, 3, 6, "wood");
    // Wooden mast & lantern
    hullVox.box(-1, 2, -4, 1, 22, -2, "woodDark");
    hullVox.box(-1, 4, -12, 1, 5, -11, "warmGlow", 1.15);

    hullGroup.add(buildVoxelMesh(hullVox, { scale: s, castShadow: true, receiveShadow: true }));

    // Articulated triangular gaff/Bermuda mainsail
    const sailPivot = new THREE.Group();
    sailPivot.position.set(0, 4.5 * s, -3 * s);
    const sv = new Vox(spec.seed + 31);
    // Horizontal boom extending aft (+Z)
    sv.box(0, 0, 0, 1, 1, 13, "woodDark");
    // Triangular billowing striped sail
    for (let sy = 1; sy <= 16; sy++) {
      const zLen = Math.max(1, Math.round(13 * (1 - sy / 17.5)));
      const curveX = Math.round(Math.sin((sy / 16) * Math.PI) * 1.4);
      const col = sy % 4 === 0 ? sailStripe : sailPrimary;
      sv.box(curveX, sy, 0, curveX + 1, sy + 1, zLen, col);
    }
    sailPivot.add(buildVoxelMesh(sv, { scale: s, castShadow: true, receiveShadow: true }));
    hullGroup.add(sailPivot);
    animatedSails.push(sailPivot);

    // Rudder + tiller handle at stern
    rudderPivot = new THREE.Group();
    rudderPivot.position.set(0, 3 * s, 11.5 * s);
    const rv = new Vox(spec.seed + 41);
    rv.box(0, -4, 1, 1, 1, 3, "woodDark");
    rv.box(0, 0, -4, 1, 1, 2, "brass");
    rudderPivot.add(buildVoxelMesh(rv, { scale: s, castShadow: false }));
    hullGroup.add(rudderPivot);

    // Masthead burgee flag
    const flagPivot = new THREE.Group();
    flagPivot.position.set(0, 21.5 * s, -3 * s);
    const fv = new Vox(spec.seed + 61);
    fv.box(0, 0, 0, 1, 2, 5, sailStripe);
    flagPivot.add(buildVoxelMesh(fv, { scale: s, castShadow: false }));
    hullGroup.add(flagPivot);
    animatedFlags.push(flagPivot);

    helmLocal = { x: 0, y: 2.0 * s, z: 5.2 * s };
    eyeLocal = { x: 0, y: 2.0 * s + 1.54, z: 4.8 * s };
    sternZ = 13.5 * s;
    bowZ = -15 * s;
    halfWidth = 6.2 * s;
    boardRadius = 5.6;
  }

  return {
    root,
    hullGroup,
    animatedSails,
    animatedFlags,
    rudderPivot,
    propPivot,
    helmLocal,
    eyeLocal,
    sternZ,
    bowZ,
    halfWidth,
    boardRadius,
  };
}

/**
 * Build a colorful voxel swim floatie / inner tube mesh attached around playful swimmers.
 */
function buildSwimRingMesh(colorHex, seed) {
  const v = new Vox(seed);
  v.ringAxis("y", 0, 0, 0, 2, 5.2, 2.7, colorHex);
  // Crisp white swim-ring stripes
  v.box(-5, 0, -1, -3, 2, 1, "white");
  v.box(3, 0, -1, 5, 2, 1, "white");
  return buildVoxelMesh(v, { scale: 0.11, castShadow: false, receiveShadow: true });
}

export function createSeaSystem({
  scene,
  getIslandInlandMargin,
  getIslandCliffFactor,
  getIslandGroundHeight,
  ogMode = false,
}) {
  const seaGroup = new THREE.Group();
  seaGroup.name = "sea-system-group";
  scene.add(seaGroup);

  // 1. Discover 4 sandy coves & build walkable timber piers
  const coves = findSandyCoves(getIslandInlandMargin, getIslandCliffFactor);
  const piers = [];
  for (let i = 0; i < coves.length; i++) {
    const cove = coves[i];
    const isMain = i === 0;
    const meshGroup = buildHarborPierGroup(cove, isMain);
    seaGroup.add(meshGroup);
    piers.push({
      ...cove,
      isMain,
      group: meshGroup,
      tHeadHalfW: isMain ? cove.pierHalfWidth + 2.5 : cove.pierHalfWidth,
      tHeadStartAlong: isMain ? cove.pierLength - 2.0 : cove.pierLength,
    });
  }

  // 2. Pooled Seafoam Wake & Splash Ring VFX (zero per-frame GC allocations!)
  const MAX_RIPPLES = 72;
  const rippleGeo = new THREE.RingGeometry(0.45, 0.92, 12);
  rippleGeo.rotateX(-Math.PI / 2);
  const ripplePool = [];
  const rippleGroup = new THREE.Group();
  rippleGroup.name = "sea-ripples";
  seaGroup.add(rippleGroup);

  for (let i = 0; i < MAX_RIPPLES; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf4fcff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(rippleGeo, mat);
    mesh.visible = false;
    mesh.raycast = () => {};
    rippleGroup.add(mesh);
    ripplePool.push({
      mesh,
      mat,
      active: false,
      age: 0,
      maxAge: 1.4,
      startScale: 0.5,
      endScale: 2.2,
      baseOpacity: 0.65,
      x: 0,
      z: 0,
    });
  }
  let rippleCursor = 0;

  function spawnRipple(x, z, startScale = 0.45, endScale = 2.1, maxAge = 1.45, baseOpacity = 0.62) {
    if (ogMode) return;
    const r = ripplePool[rippleCursor];
    rippleCursor = (rippleCursor + 1) % MAX_RIPPLES;
    r.active = true;
    r.age = 0;
    r.maxAge = maxAge;
    r.startScale = startScale;
    r.endScale = endScale;
    r.baseOpacity = baseOpacity;
    r.x = x;
    r.z = z;
    r.mesh.position.set(x, SEA_WATER_Y + 0.035, z);
    r.mesh.scale.setScalar(startScale);
    r.mat.opacity = baseOpacity;
    r.mesh.visible = true;
  }

  // 3. Build 6 Interactive Voxel Ships (moored at piers & cruising scenic sea lanes!)
  const ships = [];
  const shipsById = new Map();

  function makeShipSpawnAtPier(cove, sideSign, offshoreExtra = 4.2) {
    // Tangent along pier width (right of seaward normal)
    const tx = -cove.nz;
    const tz = cove.nx;
    const along = cove.pierLength + offshoreExtra;
    const lateral = sideSign * (cove.pierHalfWidth + 4.4);
    const x = cove.startX + cove.nx * along + tx * lateral;
    const z = cove.startZ + cove.nz * along + tz * lateral;
    // Point bow gently outward toward the open sea
    const yaw = wrapPi(cove.yaw + sideSign * 0.25);
    return { x, z, yaw };
  }

  function makeCruisingSpawn(theta, offshoreDist, clockwise = 1) {
    const pt = findCoastPointAtAngle(theta, -offshoreDist, getIslandInlandMargin);
    const ptNext = findCoastPointAtAngle(theta + clockwise * 0.06, -offshoreDist, getIslandInlandMargin);
    const dx = ptNext.x - pt.x;
    const dz = ptNext.z - pt.z;
    // Local -Z is bow => yaw = atan2(-dx, -dz)
    const yaw = Math.atan2(-dx, -dz);
    return { x: pt.x, z: pt.z, yaw };
  }

  const shipDefinitions = [
    {
      id: "ship_sunbeam",
      name: "Sunbeam Sloop",
      variant: "sloop",
      hullColor: "#f2eadb",
      hullDark: "#8f5e36",
      trimColor: "#df5246",
      deckColor: "#deb07c",
      sailColor: "#fcfaf5",
      sailStripe: "#df5246",
      maxSpeed: 13.5,
      turnRate: 1.55,
      minOffshore: 10.5,
      autoCruise: false,
      seed: 701,
      spawn: makeShipSpawnAtPier(coves[0], -1, 1.5),
    },
    {
      id: "ship_lagoon",
      name: "Lagoon Cruiser",
      variant: "cruiser",
      hullColor: "#47b0a3",
      hullDark: "#2d7d74",
      trimColor: "#fcfaf5",
      deckColor: "#e8dfc8",
      sailColor: "#fcfaf5",
      sailStripe: "#f5b82e",
      maxSpeed: 17.5,
      turnRate: 1.95,
      minOffshore: 9.8,
      autoCruise: false,
      seed: 719,
      spawn: makeShipSpawnAtPier(coves[0], 1, 1.5),
    },
    {
      id: "ship_horizon",
      name: "GeminIsland Schooner",
      variant: "schooner",
      hullColor: "#a87444",
      hullDark: "#6e4328",
      trimColor: "#f4c44e",
      deckColor: "#deb07c",
      sailColor: "#fcfaf5",
      sailStripe: "#4c82d4",
      maxSpeed: 12.2,
      turnRate: 1.15,
      minOffshore: 16.5,
      autoCruise: true,
      cruiseDir: 1,
      cruiseOffshore: 34,
      cruiseTheta: coves[0].theta - 0.14,
      captainAppearance: {
        skin: "#eab586",
        hairStyle: "short",
        hairColor: "#4a3121",
        hatStyle: "cap",
        hatColor: "#2f5696",
        eyeStyle: "shades",
        accessory: "scarf",
        accessoryColor: "#df5246",
        topStyle: "striped",
        topColor: "#2f5696",
        bottomStyle: "shorts",
        bottomColor: "#f2eadb",
        shoeColor: "#8f5e36",
      },
      seed: 733,
      spawn: makeCruisingSpawn(coves[0].theta - 0.14, 34, 1),
    },
    {
      id: "ship_coral",
      name: "Coral Sloop",
      variant: "sloop",
      hullColor: "#4c82d4",
      hullDark: "#2f5696",
      trimColor: "#f6d55c",
      deckColor: "#deb07c",
      sailColor: "#fcfaf5",
      sailStripe: "#47b0a3",
      maxSpeed: 13.5,
      turnRate: 1.55,
      minOffshore: 10.5,
      autoCruise: false,
      seed: 747,
      spawn: makeShipSpawnAtPier(coves[1], -1, 2.0),
    },
    {
      id: "ship_emerald",
      name: "Emerald Schooner",
      variant: "schooner",
      hullColor: "#8f5e36",
      hullDark: "#5c3b22",
      trimColor: "#5ce6db",
      deckColor: "#d4a366",
      sailColor: "#faf3e3",
      sailStripe: "#47b0a3",
      maxSpeed: 12.2,
      turnRate: 1.15,
      minOffshore: 16.5,
      autoCruise: true,
      cruiseDir: -1,
      cruiseOffshore: 46,
      cruiseTheta: coves[2].theta + 0.3,
      captainAppearance: {
        skin: "#c27d4c",
        hairStyle: "ponytail",
        hairColor: "#242024",
        hatStyle: "sunhat",
        hatColor: "#df5246",
        eyeStyle: "happy",
        accessory: "none",
        topStyle: "tunic",
        topColor: "#47b0a3",
        bottomStyle: "cuffed",
        bottomColor: "#cbb894",
        shoeColor: "#262930",
      },
      seed: 761,
      spawn: makeCruisingSpawn(coves[2].theta + 0.3, 46, -1),
    },
    {
      id: "ship_starlight",
      name: "Starlight Cruiser",
      variant: "cruiser",
      hullColor: "#f5b82e",
      hullDark: "#c79428",
      trimColor: "#2f5696",
      deckColor: "#faf3e3",
      sailColor: "#fcfaf5",
      sailStripe: "#df5246",
      maxSpeed: 17.5,
      turnRate: 1.95,
      minOffshore: 9.8,
      autoCruise: true,
      cruiseDir: 1,
      cruiseOffshore: 26,
      cruiseTheta: coves[3].theta + 0.15,
      captainAppearance: {
        skin: "#fae0cb",
        hairStyle: "curly",
        hairColor: "#c9823b",
        hatStyle: "cowboy",
        hatColor: "#d9773b",
        eyeStyle: "classic",
        accessory: "none",
        topStyle: "tee",
        topColor: "#fcfaf5",
        bottomStyle: "shorts",
        bottomColor: "#364d73",
        shoeColor: "#fcfaf5",
      },
      seed: 779,
      spawn: makeCruisingSpawn(coves[3].theta + 0.15, 26, 1),
    },
  ];

  for (let i = 0; i < shipDefinitions.length; i++) {
    const def = shipDefinitions[i];
    const model = buildVoxelShipModel(def);

    // Optional NPC sailor captain who steers autonomous cruising ships when no human player is aboard
    let npcCaptain = null;
    if (def.autoCruise && def.captainAppearance) {
      npcCaptain = buildCharacterAvatarRig(sanitizeAppearance(def.captainAppearance), {
        isLocalPlayer: false,
        scale: 0.14,
        castShadow: true,
      });
      npcCaptain.root.position.set(model.helmLocal.x, model.helmLocal.y, model.helmLocal.z);
      model.hullGroup.add(npcCaptain.root);
    }

    const captainNames = {
      ship_horizon: "Captain Finn",
      ship_emerald: "Captain Vera",
      ship_starlight: "Captain Mateo",
    };

    const ship = {
      ...def,
      model,
      npcCaptain,
      captainId: npcCaptain ? `captain_${def.id}` : null,
      captainName: captainNames[def.id] || "Sea Captain",
      captainSpeechBubble: null,
      x: def.spawn.x,
      z: def.spawn.z,
      y: SEA_WATER_Y,
      yaw: def.spawn.yaw,
      speed: def.autoCruise ? 5.2 : 0,
      rudder: 0,
      roll: 0,
      pitch: 0,
      wakeTimer: i * 0.23,
      phase: i * 1.47,
      localPiloted: false,
      remoteCaptainId: null,
      remoteTarget: null,
      cruiseTheta: def.cruiseTheta ?? 0,
    };

    model.root.position.set(ship.x, ship.y, ship.z);
    model.root.rotation.y = ship.yaw;
    seaGroup.add(model.root);
    ships.push(ship);
    shipsById.set(ship.id, ship);
  }

  // 4. Build 10 Lively NPC Swimmers enjoying the turquoise coves!
  const swimmerPresets = [
    // 4 swimmers right around Main Sunlit Harbor Cove (visible immediately!)
    { coveIdx: 0, angleOff: -0.055, offshore: 12.5, hasRing: true, ringCol: "#ff7426", speed: 1.55, skin: "#f4cba6", hair: "#4a3121", hairStyle: "ponytail", hat: "sunhat", hatCol: "#f5b82e", top: "#47b0a3", bot: "#2f5696" },
    { coveIdx: 0, angleOff: 0.052, offshore: 15.8, hasRing: false, speed: 2.15, skin: "#c27d4c", hair: "#242024", hairStyle: "short", hat: "none", hatCol: "#df5246", top: "#df5246", bot: "#2b303a" },
    { coveIdx: 0, angleOff: -0.095, offshore: 19.2, hasRing: false, speed: 1.95, skin: "#eab586", hair: "#e8c468", hairStyle: "bob", hat: "none", hatCol: "#4c82d4", top: "#f5b82e", bot: "#4c82d4" },
    { coveIdx: 0, angleOff: 0.095, offshore: 13.0, hasRing: true, ringCol: "#ec8db0", speed: 1.35, skin: "#764226", hair: "#242024", hairStyle: "curly", hat: "none", hatCol: "#47b0a3", top: "#5ce6db", bot: "#3d6b5e" },
    // 2 swimmers at Cove 1 (Coral Cove)
    { coveIdx: 1, angleOff: 0.05, offshore: 14.5, hasRing: true, ringCol: "#f6d55c", speed: 1.45, skin: "#fae0cb", hair: "#c9823b", hairStyle: "buns", hat: "none", hatCol: "#ec8db0", top: "#ec8db0", bot: "#364d73" },
    { coveIdx: 1, angleOff: -0.06, offshore: 18.0, hasRing: false, speed: 2.05, skin: "#d99866", hair: "#242024", hairStyle: "spiky", hat: "none", hatCol: "#4c82d4", top: "#4c82d4", bot: "#2b303a" },
    // 2 swimmers at Cove 2 (Lagoon Pier)
    { coveIdx: 2, angleOff: 0.055, offshore: 15.0, hasRing: false, speed: 1.9, skin: "#9e5e36", hair: "#242024", hairStyle: "short", hat: "none", hatCol: "#58ad52", top: "#58ad52", bot: "#364d73" },
    { coveIdx: 2, angleOff: -0.05, offshore: 12.8, hasRing: true, ringCol: "#5ce6db", speed: 1.4, skin: "#f4cba6", hair: "#7a4b2a", hairStyle: "long", hat: "sunhat", hatCol: "#ec8db0", top: "#ec8438", bot: "#2f5696" },
    // 2 swimmers at Cove 3 (Breeze Bay)
    { coveIdx: 3, angleOff: 0.048, offshore: 14.2, hasRing: false, speed: 2.1, skin: "#eab586", hair: "#4a3121", hairStyle: "parted", hat: "none", hatCol: "#df5246", top: "#7a56b8", bot: "#2b303a" },
    { coveIdx: 3, angleOff: -0.06, offshore: 17.5, hasRing: true, ringCol: "#df5246", speed: 1.35, skin: "#fae0cb", hair: "#e8c468", hairStyle: "ponytail", hat: "none", hatCol: "#f5b82e", top: "#4c82d4", bot: "#a8443a" },
  ];

  const swimmerNames = ["Koa", "Mila", "Toby", "Zara", "Rico", "Nia", "Owen", "Luna", "Sami", "Cleo"];
  const swimmers = [];
  for (let i = 0; i < swimmerPresets.length; i++) {
    const sp = swimmerPresets[i];
    const cove = coves[sp.coveIdx % coves.length];
    const centerPt = findCoastPointAtAngle(cove.theta + sp.angleOff, -sp.offshore, getIslandInlandMargin);
    const rig = buildCharacterAvatarRig(
      sanitizeAppearance({
        skin: sp.skin,
        hairStyle: sp.hairStyle,
        hairColor: sp.hair,
        hatStyle: sp.hat,
        hatColor: sp.hatCol,
        eyeStyle: i % 3 === 0 ? "shades" : "happy",
        accessory: "none",
        topStyle: i % 2 === 0 ? "striped" : "tee",
        topColor: sp.top,
        bottomStyle: "shorts",
        bottomColor: sp.bot,
        shoeColor: sp.skin, // barefoot at the beach!
      }),
      { isLocalPlayer: false, scale: 0.14, castShadow: false },
    );

    if (sp.hasRing) {
      const floatRing = buildSwimRingMesh(sp.ringCol, 900 + i * 17);
      floatRing.position.set(0, 0.72, 0);
      rig.bodyPivot.add(floatRing);
    }

    seaGroup.add(rig.root);
    swimmers.push({
      id: `swimmer_${i + 1}`,
      name: swimmerNames[i % swimmerNames.length],
      rig,
      speechBubble: null,
      cove,
      homeX: centerPt.x,
      homeZ: centerPt.z,
      orbitRx: 4.8 + (i % 3) * 1.9,
      orbitRz: 3.4 + ((i + 1) % 3) * 1.6,
      orbitAngle: i * 1.15,
      orbitDir: i % 2 === 0 ? 1 : -1,
      speed: sp.speed,
      hasRing: sp.hasRing,
      x: centerPt.x,
      z: centerPt.z,
      yaw: 0,
      phase: i * 1.73,
      rippleTimer: i * 0.29,
      pauseTimer: 0,
    });
  }

  let activeShipId = null;

  /**
   * Check whether (x, z) is on any wooden harbor pier deck; returns deck surface height or null.
   */
  function getPierSurfaceHeight(x, z) {
    for (let i = 0; i < piers.length; i++) {
      const p = piers[i];
      const dx = x - p.startX;
      const dz = z - p.startZ;
      // Along pier seaward axis (nx, nz) and lateral axis (-nz, nx)
      const along = dx * p.nx + dz * p.nz;
      const lat = Math.abs(-dx * p.nz + dz * p.nx);
      if (along < -0.6 || along > p.pierLength + 0.35) continue;

      const allowedHalfW =
        p.isMain && along >= p.tHeadStartAlong - 0.3 ? p.tHeadHalfW + 0.15 : p.pierHalfWidth + 0.15;
      if (lat <= allowedHalfW) {
        // Gentle entry ramp on the first 1.2m from the island grass plateau
        if (along < 1.2) {
          const rampT = Math.max(0, Math.min(1, (along + 0.6) / 1.8));
          return p.deckY * rampT;
        }
        return p.deckY;
      }
    }
    return null;
  }

  function getWaterDepth(x, z) {
    return SEA_WATER_Y - getIslandGroundHeight(x, z);
  }

  function getSeaSurfaceY(x, z, t) {
    const m = getIslandInlandMargin(x, z);
    return SEA_WATER_Y + getSeaWaveOffset(x, z, t, m);
  }

  function clampPointToSeaBounds(x, z) {
    const m = getIslandInlandMargin(x, z);
    if (m >= -SEA_MAX_OFFSHORE) return [x, z];
    const r = Math.hypot(x, z);
    if (r < 0.001) return [0, 0];
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) * 0.5;
      if (getIslandInlandMargin(x * mid, z * mid) >= -SEA_MAX_OFFSHORE) lo = mid;
      else hi = mid;
    }
    return [x * lo, z * lo];
  }

  function clampShipPosition(ship, rawX, rawZ) {
    let x = rawX;
    let z = rawZ;

    // 1. Keep outside outer ocean horizon
    [x, z] = clampPointToSeaBounds(x, z);

    // 2. Prevent ship from sailing onto dry land or shallow beaches (keep offshore >= minOffshore)
    const minOff = ship.minOffshore;
    const m = getIslandInlandMargin(x, z);
    const maxAllowedMargin = -minOff;
    if (m > maxAllowedMargin) {
      const theta = Math.atan2(z, x);
      const safePt = findCoastPointAtAngle(theta, maxAllowedMargin, getIslandInlandMargin);
      x = safePt.x;
      z = safePt.z;
      ship.speed *= 0.65;
    }

    // 3. Softly keep hull from clipping straight through wooden piers
    for (let i = 0; i < piers.length; i++) {
      const p = piers[i];
      const dx = x - p.startX;
      const dz = z - p.startZ;
      const along = dx * p.nx + dz * p.nz;
      const latSigned = -dx * p.nz + dz * p.nx;
      const pierW = p.isMain && along >= p.tHeadStartAlong - 1.5 ? p.tHeadHalfW : p.pierHalfWidth;
      const clearW = pierW + ship.model.halfWidth + 0.65;
      const clearLen = p.pierLength + ship.model.halfWidth + 0.7;
      if (along > -1.0 && along < clearLen && Math.abs(latSigned) < clearW) {
        const pushOutTip = clearLen - along;
        const pushSide = clearW - Math.abs(latSigned);
        if (pushOutTip < pushSide) {
          x += p.nx * pushOutTip;
          z += p.nz * pushOutTip;
        } else {
          const sideSign = latSigned >= 0 ? 1 : -1;
          x += -p.nz * sideSign * pushSide;
          z += p.nx * sideSign * pushSide;
        }
        ship.speed *= 0.72;
      }
    }

    return [x, z];
  }

  function computeShipHelmPose(ship, t) {
    if (!ship) return null;
    const m = getIslandInlandMargin(ship.x, ship.z);
    const waveY = SEA_WATER_Y + getSeaWaveOffset(ship.x, ship.z, t, m);
    const sinY = Math.sin(ship.yaw);
    const cosY = Math.cos(ship.yaw);
    const lx = ship.model.helmLocal.x;
    const lz = ship.model.helmLocal.z;
    const wx = ship.x + lx * cosY + lz * sinY;
    const wz = ship.z - lx * sinY + lz * cosY;

    const ex = ship.model.eyeLocal.x;
    const ez = ship.model.eyeLocal.z;
    const eyeWorldX = ship.x + ex * cosY + ez * sinY;
    const eyeWorldZ = ship.z - ex * sinY + ez * cosY;

    return {
      shipId: ship.id,
      shipName: ship.name,
      x: wx,
      y: waveY + ship.model.helmLocal.y,
      z: wz,
      eyeX: eyeWorldX,
      eyeY: waveY + ship.model.eyeLocal.y,
      eyeZ: eyeWorldZ,
      yaw: ship.yaw,
      speed: ship.speed,
      rudder: ship.rudder,
    };
  }

  function findNearestBoardableShip(worldX, worldZ) {
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < ships.length; i++) {
      const ship = ships[i];
      if (ship.remoteCaptainId) continue; // Already helmed by another online player
      const d = Math.hypot(ship.x - worldX, ship.z - worldZ);
      if (d <= ship.model.boardRadius && d < bestDist) {
        bestDist = d;
        best = ship;
      }
    }
    return best;
  }

  function boardShip(shipId, t = 0) {
    const ship = shipsById.get(shipId);
    if (!ship || ship.remoteCaptainId) return null;
    if (activeShipId && activeShipId !== shipId) {
      const prev = shipsById.get(activeShipId);
      if (prev) prev.localPiloted = false;
    }
    activeShipId = ship.id;
    ship.localPiloted = true;
    ship.speed = Math.max(0, Math.min(ship.speed, 3.0));
    ship.rudder = 0;
    if (ship.npcCaptain) {
      ship.npcCaptain.root.visible = false;
    }
    return computeShipHelmPose(ship, t);
  }

  function disembarkShip(t = 0) {
    if (!activeShipId) return null;
    const ship = shipsById.get(activeShipId);
    activeShipId = null;
    if (!ship) return null;
    ship.localPiloted = false;
    ship.rudder = 0;

    // Check if near a wooden pier — if so, step neatly onto the pier! Otherwise splash into the sea beside the ship!
    let bestPierPoint = null;
    let bestPierDist = 7.5;
    for (const p of piers) {
      const dx = ship.x - p.startX;
      const dz = ship.z - p.startZ;
      const clampedAlong = Math.max(1.5, Math.min(p.pierLength - 0.8, dx * p.nx + dz * p.nz));
      const px = p.startX + p.nx * clampedAlong;
      const pz = p.startZ + p.nz * clampedAlong;
      const d = Math.hypot(ship.x - px, ship.z - pz);
      if (d < bestPierDist) {
        bestPierDist = d;
        bestPierPoint = { x: px, z: pz, onPier: true };
      }
    }

    let exitX;
    let exitZ;
    let onPier = false;
    if (bestPierPoint) {
      exitX = bestPierPoint.x;
      exitZ = bestPierPoint.z;
      onPier = true;
    } else {
      // Hop cleanly off starboard side into the water
      const sideDist = ship.model.halfWidth + 1.55;
      exitX = ship.x + Math.cos(ship.yaw) * sideDist;
      exitZ = ship.z - Math.sin(ship.yaw) * sideDist;
      [exitX, exitZ] = clampPointToSeaBounds(exitX, exitZ);
      spawnRipple(exitX, exitZ, 0.55, 2.8, 1.5, 0.78);
    }

    return {
      shipId: ship.id,
      shipState: {
        shipId: ship.id,
        x: ship.x,
        z: ship.z,
        yaw: ship.yaw,
        speed: ship.speed * 0.35,
        rudder: 0,
        active: false,
      },
      exitX,
      exitZ,
      exitYaw: ship.yaw,
      onPier,
      waterY: getSeaSurfaceY(exitX, exitZ, t),
    };
  }

  function applyRemoteShipState(remote) {
    if (!remote || !remote.shipId) return;
    const ship = shipsById.get(remote.shipId);
    if (!ship || ship.localPiloted) return;
    ship.remoteCaptainId = remote.captainId || null;
    ship.remoteTarget = {
      x: Number.isFinite(remote.x) ? remote.x : ship.x,
      z: Number.isFinite(remote.z) ? remote.z : ship.z,
      yaw: Number.isFinite(remote.yaw) ? remote.yaw : ship.yaw,
      speed: Number.isFinite(remote.speed) ? remote.speed : 0,
      rudder: Number.isFinite(remote.rudder) ? remote.rudder : 0,
    };
    if (ship.npcCaptain) {
      ship.npcCaptain.root.visible = !ship.remoteCaptainId && ship.autoCruise;
    }
  }

  function syncRemoteShips(list) {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      applyRemoteShipState(item);
    }
  }

  function getActiveShip() {
    return activeShipId ? shipsById.get(activeShipId) || null : null;
  }

  function getActiveShipSyncPayload() {
    const ship = getActiveShip();
    if (!ship) return null;
    return {
      shipId: ship.id,
      x: ship.x,
      z: ship.z,
      yaw: ship.yaw,
      speed: ship.speed,
      rudder: ship.rudder,
      active: true,
    };
  }

  function getHarborWaypoint() {
    const main = piers[0];
    return {
      // Focal point overlooking the main harbor pier, moored ships, and swimmers
      camTx: main.startX + main.nx * 14.0,
      camTz: main.startZ + main.nz * 14.0,
      camAz: wrapPi(main.yaw + Math.PI + 0.42),
      camEl: 0.48,
      // Walk spawn right on the sunny timber harbor pier looking straight out at the moored ships & sea!
      walkX: main.startX + main.nx * 10.5,
      walkZ: main.startZ + main.nz * 10.5,
      walkYaw: main.yaw,
      walkPitch: -0.06,
      deckY: main.deckY,
    };
  }

  /**
   * Advance all ships, player steering, NPC swimmers, and wake/splash ripples for one frame.
   */
  function step(dt, t, playerInput = null) {
    const safeDt = Math.max(0.001, Math.min(0.08, dt));
    let deltaShipYaw = 0;

    // A. Step all 6 ships
    for (let i = 0; i < ships.length; i++) {
      const ship = ships[i];

      if (ship.localPiloted && playerInput) {
        const throttle = Math.max(-1, Math.min(1, Number(playerInput.throttle) || 0));
        const steer = Math.max(-1, Math.min(1, Number(playerInput.steer) || 0));
        const boost = Boolean(playerInput.boost);
        const topFwd = ship.maxSpeed * (boost ? 1.32 : 1.0);
        const topRev = -4.2;

        const targetSpeed = throttle > 0.02 ? throttle * topFwd : throttle < -0.02 ? throttle * Math.abs(topRev) : 0;
        const accelRate = Math.abs(throttle) > 0.02 ? 2.8 : 1.15;
        ship.speed += (targetSpeed - ship.speed) * (1 - Math.exp(-safeDt * accelRate));
        if (Math.abs(throttle) <= 0.02 && Math.abs(ship.speed) < 0.08) {
          ship.speed = 0;
        }

        // Smooth rudder response; allow gentle bow-thruster turn even when stopped so undocking is effortless!
        ship.rudder += (steer - ship.rudder) * (1 - Math.exp(-safeDt * 8.5));
        const turnFactor = 0.52 + 0.48 * Math.min(1, Math.abs(ship.speed) / 6.0);
        const revSign = ship.speed < -0.5 ? -1 : 1;
        const yawStep = -ship.rudder * ship.turnRate * turnFactor * revSign * safeDt;
        ship.yaw = wrapPi(ship.yaw + yawStep);
        deltaShipYaw = yawStep;

        const fwdX = -Math.sin(ship.yaw);
        const fwdZ = -Math.cos(ship.yaw);
        const nextX = ship.x + fwdX * ship.speed * safeDt;
        const nextZ = ship.z + fwdZ * ship.speed * safeDt;
        const [cx, cz] = clampShipPosition(ship, nextX, nextZ);
        ship.x = cx;
        ship.z = cz;
      } else if (ship.remoteCaptainId && ship.remoteTarget) {
        // Smoothly interpolate remote multiplayer captain's ship
        const a = 1 - Math.exp(-safeDt * 10);
        ship.x += (ship.remoteTarget.x - ship.x) * a;
        ship.z += (ship.remoteTarget.z - ship.z) * a;
        ship.yaw = lerpAngle(ship.yaw, ship.remoteTarget.yaw, a);
        ship.speed += (ship.remoteTarget.speed - ship.speed) * a;
        ship.rudder += (ship.remoteTarget.rudder - ship.rudder) * a;
      } else if (ship.autoCruise && !ship.remoteTarget) {
        // Autonomous scenic island cruise with cheerful NPC captain
        const cruiseSpeed = ship.variant === "cruiser" ? 7.2 : 5.4;
        ship.speed += (cruiseSpeed - ship.speed) * (1 - Math.exp(-safeDt * 2.0));
        // Advance target azimuth smoothly around the island
        const approxR = 172 + ship.cruiseOffshore;
        ship.cruiseTheta = wrapPi(ship.cruiseTheta + (ship.cruiseDir * ship.speed * safeDt) / approxR);
        const targetPt = findCoastPointAtAngle(
          ship.cruiseTheta + ship.cruiseDir * 0.08,
          -ship.cruiseOffshore,
          getIslandInlandMargin,
        );
        const dx = targetPt.x - ship.x;
        const dz = targetPt.z - ship.z;
        const goalYaw = Math.atan2(-dx, -dz);
        const yawErr = wrapPi(goalYaw - ship.yaw);
        ship.rudder = Math.max(-1, Math.min(1, -yawErr * 1.4));
        ship.yaw = wrapPi(ship.yaw + Math.max(-1.1 * safeDt, Math.min(1.1 * safeDt, yawErr * 2.2 * safeDt)));

        const fwdX = -Math.sin(ship.yaw);
        const fwdZ = -Math.cos(ship.yaw);
        const [cx, cz] = clampShipPosition(
          ship,
          ship.x + fwdX * ship.speed * safeDt,
          ship.z + fwdZ * ship.speed * safeDt,
        );
        ship.x = cx;
        ship.z = cz;

        if (ship.npcCaptain) {
          ship.npcCaptain.root.visible = true;
          ship.npcCaptain.applyPose({
            dt: safeDt,
            t: t + ship.phase,
            yaw: 0,
            pitch: 0,
            speed: 0,
            anim: "sail",
            isFirstPerson: false,
          });
          ship.captainSpeechBubble?.userData?.step?.(safeDt);
        }
      } else {
        // Drifting / moored gently in the water
        ship.speed *= Math.exp(-safeDt * 1.6);
        ship.rudder *= Math.exp(-safeDt * 4.0);
        if (Math.abs(ship.speed) > 0.04) {
          const fwdX = -Math.sin(ship.yaw);
          const fwdZ = -Math.cos(ship.yaw);
          const [cx, cz] = clampShipPosition(
            ship,
            ship.x + fwdX * ship.speed * safeDt,
            ship.z + fwdZ * ship.speed * safeDt,
          );
          ship.x = cx;
          ship.z = cz;
        }
        if (ship.npcCaptain) {
          ship.npcCaptain.root.visible = false;
        }
      }
    }

    // Soft ship-to-ship separation so ships never overlap
    for (let i = 0; i < ships.length; i++) {
      for (let j = i + 1; j < ships.length; j++) {
        const a = ships[i];
        const b = ships[j];
        const minSep = (a.model.halfWidth + b.model.halfWidth) * 1.55 + 1.8;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d < minSep && d > 0.001) {
          const push = (minSep - d) * 0.5;
          const ux = dx / d;
          const uz = dz / d;
          if (!a.remoteCaptainId) {
            a.x -= ux * push;
            a.z -= uz * push;
          }
          if (!b.remoteCaptainId) {
            b.x += ux * push;
            b.z += uz * push;
          }
        }
      }
    }

    // Apply visual transforms, buoyancy roll/pitch, sail billowing, propellers, and wake foam
    for (let i = 0; i < ships.length; i++) {
      const ship = ships[i];
      const m = getIslandInlandMargin(ship.x, ship.z);
      const waveY = SEA_WATER_Y + getSeaWaveOffset(ship.x, ship.z, t, m);
      ship.y = waveY;

      const speedFrac = Math.min(1, Math.abs(ship.speed) / ship.maxSpeed);
      const targetRoll =
        Math.sin(t * 1.65 + ship.phase) * (ship.variant === "schooner" ? 0.038 : 0.055) +
        ship.rudder * speedFrac * 0.14;
      const targetPitch =
        Math.cos(t * 1.35 + ship.phase) * 0.028 +
        (ship.variant === "cruiser" ? speedFrac * 0.065 : speedFrac * 0.025);

      ship.roll += (targetRoll - ship.roll) * (1 - Math.exp(-safeDt * 7));
      ship.pitch += (targetPitch - ship.pitch) * (1 - Math.exp(-safeDt * 7));

      ship.model.root.position.set(ship.x, ship.y, ship.z);
      ship.model.root.rotation.y = ship.yaw;
      ship.model.hullGroup.rotation.z = ship.roll;
      ship.model.hullGroup.rotation.x = ship.pitch;

      // Animate billowing sails
      for (let sIdx = 0; sIdx < ship.model.animatedSails.length; sIdx++) {
        const sail = ship.model.animatedSails[sIdx];
        const windSwing =
          ship.variant === "sloop"
            ? 0.24 - ship.rudder * 0.28 + Math.sin(t * 1.8 + ship.phase) * 0.06
            : -ship.rudder * 0.18 + Math.sin(t * 1.5 + ship.phase + sIdx) * 0.05;
        sail.rotation.y = windSwing;
        const fill = 1 + speedFrac * 0.14 + Math.sin(t * 2.4 + ship.phase) * 0.03;
        sail.scale.set(ship.variant === "sloop" ? fill : 1, 1, ship.variant === "schooner" ? fill : 1);
      }

      // Animate masthead flags
      for (const flag of ship.model.animatedFlags) {
        flag.rotation.y = Math.sin(t * 5.2 + ship.phase) * 0.28 + ship.rudder * 0.2;
      }

      // Animate rudder & motor propeller
      if (ship.model.rudderPivot) {
        ship.model.rudderPivot.rotation.y = ship.rudder * 0.55;
      }
      if (ship.model.propPivot) {
        ship.model.propPivot.rotation.z += safeDt * (1.8 + Math.abs(ship.speed) * 2.4);
      }

      // Spawn crisp white seafoam wake behind moving ships
      if (Math.abs(ship.speed) > 0.6) {
        ship.wakeTimer -= safeDt;
        if (ship.wakeTimer <= 0) {
          ship.wakeTimer = Math.max(0.11, 0.34 - speedFrac * 0.2);
          const sinY = Math.sin(ship.yaw);
          const cosY = Math.cos(ship.yaw);
          const sx = ship.x + ship.model.sternZ * sinY;
          const sz = ship.z + ship.model.sternZ * cosY;
          const baseScale = ship.variant === "schooner" ? 0.95 : 0.65;
          spawnRipple(sx, sz, baseScale, baseScale * 3.1, 1.85, 0.58);
        }
      }
    }

    // B. Step 10 lively NPC swimmers in the coastal lagoons
    for (let i = 0; i < swimmers.length; i++) {
      const sw = swimmers[i];
      if (sw.pauseTimer > 0) {
        sw.pauseTimer -= safeDt;
      } else {
        sw.orbitAngle += (sw.orbitDir * sw.speed * safeDt) / Math.max(3.5, sw.orbitRx);
        // Occasional short tread-water pause
        if (Math.sin(t * 0.45 + sw.phase) > 0.96 && sw.pauseTimer <= -0.5) {
          sw.pauseTimer = 2.4;
        }
      }

      const prevX = sw.x;
      const prevZ = sw.z;
      const nx = sw.homeX + Math.cos(sw.orbitAngle) * sw.orbitRx;
      const nz = sw.homeZ + Math.sin(sw.orbitAngle) * sw.orbitRz;
      // Keep swimmer strictly in comfortable swimming depth (offshore 8.5m..28m)
      const m = getIslandInlandMargin(nx, nz);
      if (m <= -8.5) {
        sw.x = nx;
        sw.z = nz;
      } else {
        sw.orbitDir *= -1;
      }

      const dx = sw.x - prevX;
      const dz = sw.z - prevZ;
      const moveSpeed = Math.hypot(dx, dz) / safeDt;
      if (moveSpeed > 0.12) {
        const targetYaw = Math.atan2(-dx, -dz);
        sw.yaw = lerpAngle(sw.yaw, targetYaw, 1 - Math.exp(-safeDt * 6));
      }

      const waveY = SEA_WATER_Y + getSeaWaveOffset(sw.x, sw.z, t, m);
      const bobY = Math.sin(t * 2.8 + sw.phase) * 0.045;
      // Float so shoulders & head stay joyfully above the sparkling ocean surface!
      const feetY = waveY - (sw.hasRing ? 0.78 : 0.94) + bobY;

      sw.rig.root.position.set(sw.x, feetY, sw.z);
      sw.rig.applyPose({
        dt: safeDt,
        t: t + sw.phase,
        yaw: sw.yaw,
        pitch: 0,
        speed: sw.hasRing ? moveSpeed * 0.35 : moveSpeed,
        anim: "swim",
        waveTimer: sw.pauseTimer > 0.4 ? 0.4 : 0,
        isFirstPerson: false,
      });

      sw.rippleTimer -= safeDt;
      if (sw.rippleTimer <= 0) {
        sw.rippleTimer = moveSpeed > 0.3 ? 0.48 : 0.95;
        spawnRipple(sw.x, sw.z, 0.32, 1.45, 1.35, 0.48);
      }
      sw.speechBubble?.userData?.step?.(safeDt);
    }

    // C. Animate wake & splash ripples
    for (let i = 0; i < MAX_RIPPLES; i++) {
      const r = ripplePool[i];
      if (!r.active) continue;
      r.age += safeDt;
      if (r.age >= r.maxAge) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const u = r.age / r.maxAge;
      const ease = 1 - (1 - u) * (1 - u);
      const scale = r.startScale + (r.endScale - r.startScale) * ease;
      r.mesh.scale.setScalar(scale);
      r.mat.opacity = r.baseOpacity * (1 - u) * (1 - u);
    }

    const activeShip = getActiveShip();
    return {
      activeShipPose: activeShip ? computeShipHelmPose(activeShip, t) : null,
      deltaShipYaw,
    };
  }

  function getNpcPeople() {
    const out = [];
    for (const sw of swimmers) {
      out.push({
        id: sw.id,
        name: sw.name,
        role: sw.hasRing ? "Swimmer floating on a ring" : "Ocean swimmer",
        location: sw.cove?.name || "Sunlit Harbor Cove",
        x: sw.x,
        z: sw.z,
        isPlayer: false,
      });
    }
    for (const ship of ships) {
      if (ship.npcCaptain && ship.npcCaptain.root.visible && ship.captainId) {
        out.push({
          id: ship.captainId,
          name: ship.captainName,
          role: `Captain of the ${ship.name}`,
          location: "GeminIsland Sea",
          x: ship.x,
          z: ship.z,
          isPlayer: false,
        });
      }
    }
    return out;
  }

  function showNpcSpeech(personId, text, durationSec = 7.2) {
    const clean = String(text || "").trim();
    if (!clean) return false;
    for (const sw of swimmers) {
      if (sw.id === personId) {
        if (!sw.speechBubble) {
          const bubble = createSpeechBubbleSprite();
          if (!bubble) return false;
          bubble.position.set(0, 2.35, 0);
          sw.rig.root.add(bubble);
          sw.speechBubble = bubble;
        }
        sw.speechBubble.userData?.setText?.(clean, durationSec);
        return true;
      }
    }
    for (const ship of ships) {
      if (ship.captainId === personId && ship.npcCaptain) {
        if (!ship.captainSpeechBubble) {
          const bubble = createSpeechBubbleSprite();
          if (!bubble) return false;
          bubble.position.set(0, 2.55, 0);
          ship.npcCaptain.root.add(bubble);
          ship.captainSpeechBubble = bubble;
        }
        ship.captainSpeechBubble.userData?.setText?.(clean, durationSec);
        return true;
      }
    }
    return false;
  }

  function dispose() {
    rippleGeo.dispose();
    for (const r of ripplePool) {
      r.mat.dispose();
    }
    for (const sw of swimmers) {
      sw.speechBubble?.userData?.dispose?.();
      sw.rig.dispose();
    }
    for (const ship of ships) {
      ship.captainSpeechBubble?.userData?.dispose?.();
      ship.npcCaptain?.dispose();
    }
    seaGroup.traverse((obj) => {
      if (obj.isMesh && obj.geometry && obj.geometry !== rippleGeo) {
        obj.geometry.dispose();
      }
    });
    scene.remove(seaGroup);
  }

  return {
    group: seaGroup,
    coves,
    piers,
    ships,
    swimmers,
    getPierSurfaceHeight,
    getWaterDepth,
    getSeaSurfaceY,
    clampPointToSeaBounds,
    findNearestBoardableShip,
    boardShip,
    disembarkShip,
    getActiveShip,
    getActiveShipPose: (t = 0) => computeShipHelmPose(getActiveShip(), t),
    getActiveShipSyncPayload,
    applyRemoteShipState,
    syncRemoteShips,
    spawnRipple,
    getHarborWaypoint,
    getNpcPeople,
    showNpcSpeech,
    step,
    dispose,
  };
}
