// GeminIsland — 3 Open-Front Sunlit Micro-Voxel Supermarkets (Fruits, Vegetables, Bakery, Dairy & Drinks)
// with Animated Voxel Shopkeepers, 3D Speech Bubbles, Produce Stalls, and Walk-Up Shopping.

import * as THREE from "three";
import { Vox, buildVoxelMesh } from "./vox.js";
import {
  buildCharacterAvatarRig,
  createSpeechBubbleSprite,
  sanitizeAppearance,
} from "./character_system.js";

export const MARKET_CATALOG = [
  // Fruits
  { id: "apple", name: "Crisp Red Apples", category: "Fruits", price: 6, unit: "bag", color: "#df5246", desc: "Sweet orchard apples picked fresh this morning." },
  { id: "mango", name: "Golden Mangoes", category: "Fruits", price: 9, unit: "2 pcs", color: "#ffb642", desc: "Juicy tropical island mangoes." },
  { id: "banana", name: "Sunlit Bananas", category: "Fruits", price: 5, unit: "bunch", color: "#f6d55c", desc: "Ripe yellow bananas packed with energy." },
  { id: "orange", name: "Valencia Oranges", category: "Fruits", price: 7, unit: "bag", color: "#ec8438", desc: "Zesty sweet oranges for fresh juice." },
  { id: "watermelon", name: "Striped Watermelon", category: "Fruits", price: 14, unit: "whole", color: "#47b0a3", desc: "Chilled crisp watermelon for beach days." },
  { id: "grapes", name: "Purple Grapes", category: "Fruits", price: 8, unit: "bunch", color: "#9370cf", desc: "Seedless vineyard grapes." },
  { id: "strawberry", name: "Island Strawberries", category: "Fruits", price: 10, unit: "punnet", color: "#e04f6b", desc: "Fragrant ruby-red berries." },
  { id: "pineapple", name: "Honey Pineapple", category: "Fruits", price: 11, unit: "whole", color: "#f4c44e", desc: "Golden tropical sweetness." },

  // Vegetables
  { id: "carrots", name: "Garden Carrots", category: "Vegetables", price: 5, unit: "bunch", color: "#ec8438", desc: "Crunchy sweet farm carrots with greens." },
  { id: "tomatoes", name: "Vine Tomatoes", category: "Vegetables", price: 6, unit: "basket", color: "#df5246", desc: "Sun-ripened heirloom tomatoes." },
  { id: "broccoli", name: "Fresh Broccoli", category: "Vegetables", price: 7, unit: "head", color: "#3e853b", desc: "Crisp green florets straight from the valley." },
  { id: "lettuce", name: "Butter Lettuce", category: "Vegetables", price: 5, unit: "head", color: "#78c86c", desc: "Tender leafy greens for salads." },
  { id: "corn", name: "Sweet Corn", category: "Vegetables", price: 6, unit: "3 ears", color: "#f6d55c", desc: "Golden kernels ready for the grill." },
  { id: "peppers", name: "Bell Peppers", category: "Vegetables", price: 8, unit: "trio", color: "#e85d3f", desc: "Red, yellow, and green crunch." },
  { id: "potatoes", name: "Farm Potatoes", category: "Vegetables", price: 6, unit: "sack", color: "#c9935b", desc: "Earthy golden baking potatoes." },
  { id: "spinach", name: "Baby Spinach", category: "Vegetables", price: 6, unit: "pack", color: "#4b9645", desc: "Fresh washed tender spinach leaves." },

  // Bakery & Dairy
  { id: "sourdough", name: "Warm Sourdough Loaf", category: "Bakery & Dairy", price: 9, unit: "loaf", color: "#d4a366", desc: "Crusty artisan bread baked hourly." },
  { id: "croissant", name: "Butter Croissants", category: "Bakery & Dairy", price: 8, unit: "2 pcs", color: "#deb07c", desc: "Flaky golden pastries." },
  { id: "milk", name: "Fresh Island Milk", category: "Bakery & Dairy", price: 7, unit: "carton", color: "#fcfaf5", desc: "Cold creamy pasture-raised milk." },
  { id: "cheese", name: "Aged Cheddar Wheel", category: "Bakery & Dairy", price: 12, unit: "wedge", color: "#f5b82e", desc: "Rich meadow farmhouse cheddar." },
  { id: "cake", name: "Berry Cream Tart", category: "Bakery & Dairy", price: 15, unit: "box", color: "#ec8db0", desc: "Sweet pastry topped with fresh berries." },

  // Snacks & Drinks
  { id: "coconut", name: "Chilled Coconut Water", category: "Snacks & Drinks", price: 6, unit: "bottle", color: "#5ce6db", desc: "Refreshing coastal hydration." },
  { id: "smoothie", name: "Mango Berry Smoothie", category: "Snacks & Drinks", price: 9, unit: "cup", color: "#ffb642", desc: "Blended fresh right at the counter." },
  { id: "lemonade", name: "Sparkling Lemonade", category: "Snacks & Drinks", price: 5, unit: "bottle", color: "#f6d55c", desc: "Crisp citrus fizz with mint." },
  { id: "trailmix", name: "Explorer Trail Mix", category: "Snacks & Drinks", price: 8, unit: "pouch", color: "#a87444", desc: "Roasted nuts and dried island fruit." },
];

const MARKET_DEFINITIONS = [
  {
    id: "market_1",
    name: "Sunlit Fresh Market",
    x: -4,
    z: 104,
    yaw: Math.PI, // Faces north toward Town Square / main avenues
    wallColor: "#faf3e3",
    trimColor: "#df5246",
    awningA: "#df5246",
    awningB: "#fcfaf5",
    signBg: "#1f5f3c",
    signAccent: "#f6d55c",
    seed: 1201,
    keeper: {
      id: "npc_keeper_1",
      name: "Maya",
      role: "Friendly Supermarket Grocer at Sunlit Fresh Market",
      appearance: {
        skin: "#eab586",
        hairStyle: "ponytail",
        hairColor: "#4a3121",
        hatStyle: "cap",
        hatColor: "#2c7a4b",
        eyeStyle: "happy",
        accessory: "none",
        topStyle: "striped",
        topColor: "#2c7a4b",
        bottomStyle: "cuffed",
        bottomColor: "#364d73",
        shoeColor: "#fcfaf5",
      },
    },
  },
  {
    id: "market_2",
    name: "Meadow Valley Supermarket",
    x: -48,
    z: -112,
    yaw: 0, // Faces south toward island center
    wallColor: "#f2eadb",
    trimColor: "#2c7a4b",
    awningA: "#2c7a4b",
    awningB: "#fcfaf5",
    signBg: "#24486b",
    signAccent: "#5ce6db",
    seed: 1237,
    keeper: {
      id: "npc_keeper_2",
      name: "Leo",
      role: "Cheerful Produce Manager at Meadow Valley Supermarket",
      appearance: {
        skin: "#f4cba6",
        hairStyle: "curly",
        hairColor: "#7a4b2a",
        hatStyle: "beret",
        hatColor: "#df5246",
        eyeStyle: "classic",
        accessory: "scarf",
        accessoryColor: "#f5b82e",
        topStyle: "tunic",
        topColor: "#4c82d4",
        bottomStyle: "jeans",
        bottomColor: "#2b303a",
        shoeColor: "#8f5e36",
      },
    },
  },
  {
    id: "market_3",
    name: "Coastal Orchard Mart",
    x: 144,
    z: 0,
    yaw: -Math.PI * 0.5, // Faces west toward central island
    wallColor: "#faf3e3",
    trimColor: "#4c82d4",
    awningA: "#4c82d4",
    awningB: "#f6d55c",
    signBg: "#8a3c2f",
    signAccent: "#ffe29a",
    seed: 1279,
    keeper: {
      id: "npc_keeper_3",
      name: "Amina",
      role: "Warm Grocer & Fruit Specialist at Coastal Orchard Mart",
      appearance: {
        skin: "#8d5838",
        hairStyle: "buns",
        hairColor: "#181a20",
        hatStyle: "sunhat",
        hatColor: "#f5b82e",
        eyeStyle: "happy",
        accessory: "none",
        topStyle: "tee",
        topColor: "#ec8438",
        bottomStyle: "shorts",
        bottomColor: "#3d6b5e",
        shoeColor: "#fcfaf5",
      },
    },
  },
];

function createMarketSignMesh(title, bgHex, accentHex) {
  if (typeof document === "undefined") {
    const geo = new THREE.BoxGeometry(6.8, 1.05, 0.14);
    const mat = new THREE.MeshStandardMaterial({ color: bgHex, roughness: 0.5 });
    return new THREE.Mesh(geo, mat);
  }
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  ctx.fillStyle = "#ffffff";
  ctx.font = "800 46px -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(title.toUpperCase(), canvas.width / 2, 54);

  ctx.fillStyle = accentHex;
  ctx.font = "700 24px -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', sans-serif";
  ctx.fillText("FRESH FRUITS  ·  VEGETABLES  ·  BAKERY  ·  DRINKS", canvas.width / 2, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const frontMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.05 });
  const sideMat = new THREE.MeshStandardMaterial({ color: bgHex, roughness: 0.6 });
  const geo = new THREE.BoxGeometry(7.2, 1.15, 0.2);
  const mesh = new THREE.Mesh(geo, [sideMat, sideMat, sideMat, sideMat, frontMat, sideMat]);
  mesh.userData._signTex = tex;
  return mesh;
}

/**
 * Build a detailed open-front sunlit micro-voxel supermarket pavilion with fruit crates,
 * vegetable stands, bakery/dairy cooler, checkout register, shopping carts, and striped awning.
 * Local +Z is the welcoming front entrance plaza!
 */
function buildSupermarketGroup(spec) {
  const group = new THREE.Group();
  group.name = `supermarket-${spec.id}`;
  const s = 0.25;
  const v = new Vox(spec.seed);

  // 1. Wide stone-tiled market plaza floor (14m wide x 12m deep -> x: -28..28, z: -22..26)
  v.box(-28, 0, -22, 28, 1, 26, (x, _y, z) => ((Math.floor(x / 4) + Math.floor(z / 4)) % 2 === 0 ? "limestone" : "path"));
  // Curb trim
  v.box(-29, 0, -23, 29, 1, -22, "concreteDark");
  v.box(-29, 0, 26, 29, 1, 27, "concreteDark");
  v.box(-29, 0, -22, -28, 1, 26, "concreteDark");
  v.box(28, 0, -22, 29, 1, 26, "concreteDark");

  // 2. Main Supermarket Pavilion Structure (back & side walls + tall sunlit roof, open front at z = +8!)
  // Back wall (z = -20..-18), side walls (x = -24..-22 & 22..24, z = -20..8)
  v.box(-24, 1, -20, 24, 17, -18, spec.wallColor);
  v.box(-24, 1, -20, -22, 17, 8, spec.wallColor);
  v.box(22, 1, -20, 24, 17, 8, spec.wallColor);

  // Colored wainscot trim band along exterior walls
  v.box(-25, 1, -21, 25, 5, -20, spec.trimColor);
  v.box(-25, 1, -20, -24, 5, 8, spec.trimColor);
  v.box(24, 1, -20, 25, 5, 8, spec.trimColor);

  // Big bright side display windows
  v.box(-24, 6, -12, -22, 13, 2, "glass");
  v.box(22, 6, -12, 24, 13, 2, "glass");

  // Front wooden corner pillars flanking the wide open walk-in front
  v.box(-24, 1, 6, -21, 17, 9, "woodDark");
  v.box(21, 1, 6, 24, 17, 9, "woodDark");
  v.box(-10, 1, 6, -8, 17, 8, "woodDark");
  v.box(8, 1, 6, 10, 17, 8, "woodDark");

  // Roof deck + decorative parapet + warm interior ceiling lights
  v.box(-25, 17, -21, 25, 19, 10, "slate");
  v.box(-25, 19, -21, 25, 22, -19, spec.wallColor);
  v.box(-25, 19, 8, 25, 22, 10, spec.wallColor);
  v.box(-25, 19, -21, -23, 22, 10, spec.wallColor);
  v.box(23, 19, -21, 25, 22, 10, spec.wallColor);
  v.box(-25, 22, -21, 25, 23, 10, spec.trimColor);

  // Warm recessed ceiling shop lights
  for (const lx of [-14, 0, 14]) {
    for (const lz of [-11, -1]) {
      v.box(lx - 2, 16, lz - 1, lx + 2, 17, lz + 1, "warmGlow", 1.25);
    }
  }

  // Striped colorful storefront awning overhanging the outdoor fruit & veg stalls (z = 10..17)
  for (let x = -24; x < 24; x++) {
    const stripe = Math.floor((x + 24) / 3) % 2 === 0 ? spec.awningA : spec.awningB;
    for (let dz = 0; dz < 8; dz++) {
      const ay = 15 - Math.floor(dz * 0.45);
      v.box(x, ay, 10 + dz, x + 1, ay + 1, 11 + dz, stripe);
    }
    // Scalloped front valance edge
    v.put(x, 11, 17, stripe);
  }

  // 3. Outdoor & Indoor Overflowing Produce Stands!
  // Helper for angled wooden produce crates filled with colorful voxel fruits/vegetables
  const buildProduceCrate = (cx, cz, colors) => {
    v.box(cx - 3, 1, cz - 2, cx + 3, 4, cz + 2, "crate");
    v.box(cx - 3, 4, cz - 2, cx + 3, 5, cz - 1, "woodDark");
    v.box(cx - 3, 4, cz + 1, cx + 3, 5, cz + 2, "woodDark");
    // Heaped voxel produce inside crate
    for (let px = cx - 2; px <= cx + 2; px++) {
      for (let pz = cz - 1; pz <= cz + 1; pz++) {
        const c = colors[Math.abs(px * 3 + pz * 7) % colors.length];
        v.put(px, 4, pz, c);
        if (Math.abs(px - cx) <= 1 && pz === cz) {
          v.put(px, 5, pz, c);
        }
      }
    }
  };

  // Left outdoor fruit display under the sunny awning (Apples, Oranges, Bananas, Watermelons!)
  buildProduceCrate(-18, 13, ["red", "red", "crimson"]); // Apples
  buildProduceCrate(-11, 13, ["orange", "amber", "orange"]); // Oranges & Mangoes
  buildProduceCrate(-18, 19, ["yellow", "yellow", "gold"]); // Bananas
  // Watermelon bin
  v.box(-13, 1, 17, -8, 4, 21, "wood");
  v.box(-12, 4, 18, -10, 6, 20, "leafDark");
  v.put(-11, 5, 19, "lime");
  v.box(-10, 4, 18, -9, 6, 20, "tealDark");

  // Right outdoor vegetable display (Carrots, Broccoli, Tomatoes, Corn & Lettuce!)
  buildProduceCrate(11, 13, ["leaf", "leafDark", "leafLight"]); // Broccoli & Lettuce
  buildProduceCrate(18, 13, ["orange", "orange", "leaf"]); // Carrots with leafy tops
  buildProduceCrate(11, 19, ["red", "red", "leaf"]); // Vine Tomatoes
  buildProduceCrate(18, 19, ["yellow", "gold", "leafLight"]); // Sweet Corn

  // 4. Interior Supermarket Aisles & Refrigerated Dairy / Bakery Back Wall!
  // Left interior shelf (Snacks, Cereal & Fruit Jars)
  v.box(-20, 1, -16, -15, 10, -4, "wood");
  v.box(-19, 3, -15, -15, 4, -5, "amber");
  v.box(-19, 6, -15, -15, 7, -5, "purple");
  v.box(-19, 8, -15, -15, 9, -5, "pink");

  // Back wall chilled Dairy & Drinks Cooler with glowing glass doors
  v.box(-12, 1, -17, 12, 12, -14, "steelLight");
  v.box(-11, 2, -15, 11, 11, -14, "glass", 0.35);
  // Milk cartons, juice bottles & cheese inside cooler
  v.box(-10, 3, -16, -4, 5, -15, "white");
  v.box(-3, 3, -16, 3, 5, -15, "yellow");
  v.box(4, 3, -16, 10, 5, -15, "cyan");
  v.box(-10, 7, -16, -2, 9, -15, "orange");
  v.box(0, 7, -16, 10, 9, -15, "screenGreen");

  // Right interior Bakery Display Case (Sourdough loaves, croissants, berry cakes)
  v.box(15, 1, -16, 20, 5, -4, "woodLight");
  v.box(15, 5, -15, 19, 8, -5, "glass");
  v.box(16, 5, -14, 18, 6, -11, "crate"); // Bread loaves
  v.box(16, 5, -10, 18, 7, -7, "pink"); // Berry cake
  v.put(17, 7, -8, "red");

  // Center island grocery display table
  v.box(-5, 1, -6, 5, 4, -1, "oak");
  v.box(-4, 4, -5, -1, 5, -2, "purple"); // Grapes
  v.box(0, 4, -5, 4, 5, -2, "gold"); // Pineapples

  // 5. Welcoming Checkout Counter near front-left entrance (z = 2..5, x = -16..-8)
  v.box(-16, 1, 2, -8, 5, 5, "woodDark");
  v.box(-16, 5, 2, -8, 6, 5, "marble");
  // Cash register with glowing green price display
  v.box(-14, 6, 3, -11, 8, 5, "charcoal");
  v.box(-13, 8, 3, -12, 9, 4, "screenGreen", 1.2);
  // Paper grocery bag sitting on counter
  v.box(-10, 6, 3, -9, 8, 4, "crate");
  v.put(-10, 8, 3, "leaf");

  // 6. Two cute silver Voxel Shopping Carts parked neatly by the entrance plaza!
  for (const cartX of [-24, 22]) {
    const cz = 20;
    v.box(cartX, 2, cz, cartX + 3, 5, cz + 4, "silver");
    v.clear(cartX + 1, 3, cz + 1, cartX + 2, 5, cz + 3);
    v.box(cartX, 5, cz, cartX + 3, 6, cz + 1, "red"); // Handle bar
    v.put(cartX, 1, cz, "charcoal");
    v.put(cartX + 2, 1, cz, "charcoal");
    v.put(cartX, 1, cz + 3, "charcoal");
    v.put(cartX + 2, 1, cz + 3, "charcoal");
  }

  const buildingMesh = buildVoxelMesh(v, { scale: s, castShadow: true, receiveShadow: true });
  buildingMesh.matrixAutoUpdate = false;
  buildingMesh.updateMatrix();
  group.add(buildingMesh);

  // Rooftop Supermarket Signboard facing +Z
  const signMesh = createMarketSignMesh(spec.name, spec.signBg, spec.signAccent);
  signMesh.position.set(0, 20.5 * s, 10.3 * s);
  signMesh.matrixAutoUpdate = false;
  signMesh.updateMatrix();
  group.add(signMesh);

  // Friendly Animated Voxel Shopkeeper standing behind/beside the checkout counter
  const keeperRig = buildCharacterAvatarRig(sanitizeAppearance(spec.keeper.appearance), {
    isLocalPlayer: false,
    scale: 0.145,
    castShadow: true,
  });
  // Place shopkeeper in the open welcoming front plaza right beside the counter (z = +1.8m, x = -2.8m)
  const keeperLocalX = -2.8;
  const keeperLocalZ = 0.4;
  keeperRig.root.position.set(keeperLocalX, 0.25, keeperLocalZ);
  group.add(keeperRig.root);

  const speechBubble = createSpeechBubbleSprite();
  if (speechBubble) {
    speechBubble.position.set(0, 2.55, 0);
    keeperRig.root.add(speechBubble);
  }

  group.position.set(spec.x, 0, spec.z);
  group.rotation.y = spec.yaw;
  group.updateMatrixWorld(true);

  const cosY = Math.cos(spec.yaw);
  const sinY = Math.sin(spec.yaw);
  const toWorld = (lx, lz) => ({
    x: spec.x + lx * cosY + lz * sinY,
    z: spec.z - lx * sinY + lz * cosY,
  });

  const keeperWorld = toWorld(keeperLocalX, keeperLocalZ);
  const frontPlaza = toWorld(0, 6.2);
  const camFocus = toWorld(0, 1.5);

  return {
    ...spec,
    group,
    signMesh,
    keeperRig,
    speechBubble,
    keeperWorld,
    frontPlaza,
    camFocus,
    waveTimer: 0,
    phase: (spec.seed % 17) * 0.7,
    // Keep back building solid so players don't walk through back walls, while open front plaza stays walkable!
    backCenterWorld: toWorld(0, -3.6),
    backRadius: 3.4,
    // Waypoint for instant Places teleport
    waypoint: {
      id: spec.id,
      name: spec.name,
      category: "Supermarkets",
      camTx: camFocus.x,
      camTz: camFocus.z,
      camAz: spec.yaw + 0.35,
      camEl: 0.46,
      walkX: frontPlaza.x,
      walkZ: frontPlaza.z,
      // Look toward the market storefront (local -Z from front plaza)
      walkYaw: spec.yaw,
      walkPitch: -0.04,
    },
  };
}

export function createMarketSystem({ scene }) {
  const rootGroup = new THREE.Group();
  rootGroup.name = "supermarkets-system";
  scene.add(rootGroup);

  const markets = MARKET_DEFINITIONS.map((def) => {
    const m = buildSupermarketGroup(def);
    rootGroup.add(m.group);
    return m;
  });

  const marketsById = new Map(markets.map((m) => [m.id, m]));

  function findNearestMarket(x, z, maxDist = 7.6) {
    let best = null;
    let bestD = maxDist;
    for (const m of markets) {
      const d = Math.hypot(x - m.frontPlaza.x, z - m.frontPlaza.z);
      const dKeeper = Math.hypot(x - m.keeperWorld.x, z - m.keeperWorld.z);
      const eff = Math.min(d, dKeeper);
      if (eff < bestD) {
        bestD = eff;
        best = m;
      }
    }
    return best;
  }

  function getMarketById(id) {
    return marketsById.get(id) || null;
  }

  function getNpcPeople() {
    return markets.map((m) => ({
      id: m.keeper.id,
      name: m.keeper.name,
      role: m.keeper.role,
      location: m.name,
      marketId: m.id,
      x: m.keeperWorld.x,
      y: 0.25,
      z: m.keeperWorld.z,
      kind: "shopkeeper",
    }));
  }

  function showNpcSpeech(npcId, text, durationSec = 8.0) {
    for (const m of markets) {
      if (m.keeper.id === npcId || m.id === npcId) {
        m.speechBubble?.userData?.setText?.(text, durationSec);
        m.waveTimer = 2.1;
        return true;
      }
    }
    return false;
  }

  function getObstacleCircles() {
    // Back solid shelves & side wall anchors for walk collision, plus larger footprint for spot picker
    const walkObstacles = [];
    const placementExclusions = [];
    for (const m of markets) {
      walkObstacles.push({ x: m.backCenterWorld.x, z: m.backCenterWorld.z, r: m.backRadius });
      placementExclusions.push({ x: m.x, z: m.z, r: 9.8 });
    }
    return { walkObstacles, placementExclusions };
  }

  function getWaypoints() {
    return markets.map((m) => m.waypoint);
  }

  function step(dt, t, viewerX = 0, viewerZ = 0) {
    const safeDt = Math.max(0.001, Math.min(0.08, dt));
    for (const m of markets) {
      const dx = viewerX - m.keeperWorld.x;
      const dz = viewerZ - m.keeperWorld.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 7.0 && m.waveTimer <= 0 && Math.sin(t * 0.4 + m.phase) > 0.92) {
        m.waveTimer = 1.6;
      }
      if (m.waveTimer > 0) m.waveTimer = Math.max(0, m.waveTimer - safeDt);

      // Face gently toward nearby shopper in local group space (world yaw minus market yaw)
      let localYaw = Math.PI; // default facing +Z out toward entrance (applyPose adds PI)
      if (dist < 10.0) {
        const worldLookYaw = Math.atan2(-dx, -dz);
        localYaw = worldLookYaw - m.yaw;
      }

      m.keeperRig.applyPose({
        dt: safeDt,
        t: t + m.phase,
        yaw: localYaw,
        pitch: 0,
        speed: 0,
        anim: m.waveTimer > 0 ? "wave" : "idle",
        waveTimer: m.waveTimer,
        isFirstPerson: false,
      });
      m.speechBubble?.userData?.step?.(safeDt);
    }
  }

  function dispose() {
    for (const m of markets) {
      m.speechBubble?.userData?.dispose?.();
      m.keeperRig.dispose();
      m.signMesh.userData?._signTex?.dispose?.();
    }
    rootGroup.traverse((obj) => {
      if (obj.isMesh && obj.geometry) obj.geometry.dispose();
    });
    scene.remove(rootGroup);
  }

  return {
    group: rootGroup,
    markets,
    catalog: MARKET_CATALOG,
    findNearestMarket,
    getMarketById,
    getNpcPeople,
    showNpcSpeech,
    getObstacleCircles,
    getWaypoints,
    step,
    dispose,
  };
}
