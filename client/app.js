import { createMeadowWorldEngine } from "./voxel/meadow_engine.js";
import { createCharacterBuilderController } from "./character_builder.js";
import { createMultiplayerClient } from "./multiplayer_client.js";

const urlParams = new URLSearchParams(location.search);
const isOgCapture = urlParams.get("og") === "1";
if (isOgCapture) {
  document.body.dataset.ogCapture = "1";
}

const worldCanvas = document.getElementById("world-canvas");

const addBtn = document.getElementById("add-btn");
const pickSpotPill = document.getElementById("pick-spot-pill");
const cancelPickBtn = document.getElementById("cancel-pick-btn");

const bottomBuilder = document.getElementById("bottom-builder");
const moveSpotBtn = document.getElementById("move-spot-btn");
const closeBuilderBtn = document.getElementById("close-builder-btn");

const dropZone = document.getElementById("drop-zone");
const imageInput = document.getElementById("image-input");
const dropEmpty = document.getElementById("drop-empty");
const dropPreviewWrap = document.getElementById("drop-preview-wrap");
const dropPreviewImg = document.getElementById("drop-preview-img");
const clearImageBtn = document.getElementById("clear-image-btn");
const promptInput = document.getElementById("prompt-input");
const sculptBtn = document.getElementById("sculpt-btn");
const formError = document.getElementById("form-error");

const buildingPill = document.getElementById("building-pill");
const buildingPillLabel = document.getElementById("building-pill-label");
const buildingPillSub = document.getElementById("building-pill-sub");
const readyGotoBtn = document.getElementById("ready-goto-btn");
const readyGotoLabel = document.getElementById("ready-goto-label");
const locateMineBtn = document.getElementById("locate-mine-btn");
const locateMineLabel = document.getElementById("locate-mine-label");

const hoverCard = document.getElementById("hover-card");
const hoverName = document.getElementById("hover-name");
const hoverFeed = document.getElementById("hover-feed");
const hoverStatus = document.getElementById("hover-status");
const weaveToast = document.getElementById("weave-toast");

const camPanBtn = document.getElementById("cam-pan-btn");
const camOrbitBtn = document.getElementById("cam-orbit-btn");
const camWalkBtn = document.getElementById("cam-walk-btn");
const recenterBtn = document.getElementById("recenter-btn");
const recenterCompass = document.getElementById("recenter-compass");
const placesBtn = document.getElementById("places-btn");
const placesMenu = document.getElementById("places-menu");
const talkBtn = document.getElementById("talk-btn");
const talkUnreadDot = document.getElementById("talk-unread-dot");
const talkPanel = document.getElementById("talk-panel");
const talkTargetSelect = document.getElementById("talk-target-select");
const talkSubtitle = document.getElementById("talk-subtitle");
const talkMessagesEl = document.getElementById("talk-messages");
const talkErrorEl = document.getElementById("talk-error");
const talkForm = document.getElementById("talk-form");
const talkInput = document.getElementById("talk-input");
const talkSendBtn = document.getElementById("talk-send-btn");
const talkCloseBtn = document.getElementById("talk-close-btn");
const avatarBtn = document.getElementById("avatar-btn");
const avatarSwatchDot = document.getElementById("avatar-swatch-dot");
const onlinePill = document.getElementById("online-pill");
const onlineCountEl = document.getElementById("online-count");
const interactPromptBtn = document.getElementById("interact-prompt");
const interactKeyEl = document.getElementById("interact-key");
const interactLabelEl = document.getElementById("interact-label");
const sportActionBtn = document.getElementById("sport-action-btn");
const sportActionLabel = document.getElementById("sport-action-label");
const seaHudHint = document.getElementById("sea-hud-hint");
const walkEscHintBtn = document.getElementById("walk-esc-hint");
const avatarDialog = document.getElementById("avatar-dialog");
const marketDialog = document.getElementById("market-dialog");

const walkJoystick = document.getElementById("walk-joystick");
const walkJoystickKnob = document.getElementById("walk-joystick-knob");
const walkJoyUp = document.getElementById("walk-joy-up");
const walkJoyDown = document.getElementById("walk-joy-down");
const walkJoyLeft = document.getElementById("walk-joy-left");
const walkJoyRight = document.getElementById("walk-joy-right");

// UI states: "idle" | "picking" | "composing" | "building" | "ready" | "placed"
let uiState = "idle";
let myCreationId = null;
let readyCreation = null;
let worldData = null;
let selectedImageDataUrl = null;
let chosenSpot = null;
let toastTimer = null;

// Live multi-user build queue state
let activeJob = null;
let jobPollInterval = null;
let jobPollInFlight = false;

const VISITOR_STORAGE_KEY = "geminisland_visitor_token_v1";
let cachedVisitorToken = (() => {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(VISITOR_STORAGE_KEY) : null;
  } catch {
    return null;
  }
})();

const CLIENT_TIMEZONE = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
})();

function storeVisitorToken(token) {
  if (typeof token !== "string" || !token.includes(".")) return;
  cachedVisitorToken = token;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(VISITOR_STORAGE_KEY, token);
    }
  } catch {
    // Sandboxed iframes without storage access fall back to in-memory cachedVisitorToken
  }
}

function buildVisitorHeaders(extra = {}) {
  const headers = { ...extra };
  if (cachedVisitorToken) {
    headers["x-meadow-visitor"] = cachedVisitorToken;
  }
  if (CLIENT_TIMEZONE) {
    headers["x-meadow-tz"] = CLIENT_TIMEZONE;
  }
  return headers;
}
window.__geminIslandVisitorHeaders = buildVisitorHeaders;

function showToast(text, durationMs = 4200) {
  if (!text || isOgCapture) return;
  weaveToast.textContent = text;
  weaveToast.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    weaveToast.hidden = true;
  }, durationMs);
}

function renderActiveJobLabel() {
  if (buildingPillSub) {
    buildingPillSub.textContent = "Being built with Gemini 4 Hydrogen";
  }
  if (!activeJob) {
    buildingPillLabel.textContent = "Approving query…";
    return;
  }
  if (activeJob.status === "queued" && activeJob.position >= 1) {
    buildingPillLabel.textContent =
      activeJob.position === 1 ? "Next in queue…" : `Waiting in queue (#${activeJob.position})…`;
  } else if (activeJob.phase === "approving") {
    buildingPillLabel.textContent = "Approving query…";
  } else if (activeJob.phase === "reviewing") {
    buildingPillLabel.textContent = "Reviewing 3D model…";
  } else if (activeJob.phase === "refining") {
    buildingPillLabel.textContent = "Polishing details…";
  } else if (activeJob.phase === "placing") {
    buildingPillLabel.textContent = "Placing on island…";
  } else {
    buildingPillLabel.textContent = "Sculpting voxels…";
  }
}

function stopJobTracking() {
  activeJob = null;
  if (jobPollInterval) {
    clearInterval(jobPollInterval);
    jobPollInterval = null;
  }
}

let engine = null;
let characterBuilder = null;
let mpClient = null;
let activeInteractionPrompt = null;
let lastSeaActivity = null;
let lastAvatarDialogCloseMs = -1000;
let currentCamMode = "pan";
let sawTouchInput = false;
let joyPointerId = null;

function renderSeaHudHint(info) {
  lastSeaActivity = info || null;
  if (!seaHudHint) return;
  if (!info || isOgCapture || currentCamMode !== "walk") {
    seaHudHint.hidden = true;
    if (sportActionBtn) sportActionBtn.hidden = true;
    return;
  }
  const mobile = isMobileWalkViewport();
  if (info.mode === "sailing") {
    const label = info.shipName ? `Sailing ${info.shipName}` : "Sailing";
    seaHudHint.textContent = mobile
      ? `${label} · Steer with stick`
      : `${label} · WASD steer · Shift boost · E leave`;
    seaHudHint.hidden = false;
    if (sportActionBtn) sportActionBtn.hidden = true;
  } else if (info.mode === "cricket") {
    const score = info.scoreText ? ` · ${info.scoreText}` : "";
    seaHudHint.textContent = mobile
      ? `${info.venueName}${score} · Tap Swing Bat`
      : `${info.venueName}${score} · Space / Click swing bat · E leave`;
    seaHudHint.hidden = false;
    if (sportActionBtn) {
      if (sportActionLabel) sportActionLabel.textContent = "Swing Bat";
      sportActionBtn.dataset.action = "cricket_swing";
      sportActionBtn.hidden = false;
    }
  } else if (info.mode === "football") {
    const score = info.scoreText ? ` · ${info.scoreText}` : "";
    seaHudHint.textContent = mobile
      ? `${info.venueName}${score} · Run to dribble · Tap Kick`
      : `${info.venueName}${score} · Walk into ball to dribble · Space / F kick`;
    seaHudHint.hidden = false;
    if (sportActionBtn) {
      if (sportActionLabel) sportActionLabel.textContent = "Kick Ball";
      sportActionBtn.dataset.action = "football_kick";
      sportActionBtn.hidden = false;
    }
  } else if (info.mode === "swimming") {
    seaHudHint.textContent = mobile
      ? "Swimming · Move with stick"
      : "Swimming · WASD swim · Shift fast · Space hop";
    seaHudHint.hidden = false;
    if (sportActionBtn) sportActionBtn.hidden = true;
  } else {
    seaHudHint.hidden = true;
    if (sportActionBtn) sportActionBtn.hidden = true;
  }
}

function syncAvatarSwatchDot(app) {
  if (!avatarSwatchDot || !app || typeof app !== "object") return;
  const swatchColor =
    (typeof app.topColor === "string" && app.topColor) ||
    (typeof app.hatColor === "string" && app.hatColor) ||
    "#4c82d4";
  avatarSwatchDot.style.backgroundColor = swatchColor;
}

function updateOnlinePill(count) {
  if (!onlinePill) return;
  if (isOgCapture || typeof count !== "number" || !Number.isFinite(count) || count < 1) {
    onlinePill.hidden = true;
    return;
  }
  const clean = Math.max(1, Math.trunc(count));
  if (onlineCountEl) {
    onlineCountEl.textContent = String(clean);
  }
  onlinePill.hidden = false;
}

function isMobileWalkViewport() {
  if (sawTouchInput) return true;
  if (window.matchMedia?.("(pointer: coarse)")?.matches) return true;
  return window.innerWidth <= 768;
}

function resetWalkJoystick() {
  joyPointerId = null;
  walkJoystick?.classList.remove("is-active");
  walkJoystickKnob?.setAttribute("transform", "translate(0 0)");
  walkJoyUp?.classList.remove("is-lit");
  walkJoyDown?.classList.remove("is-lit");
  walkJoyLeft?.classList.remove("is-lit");
  walkJoyRight?.classList.remove("is-lit");
  engine?.setJoystickInput(0, 0);
}

function syncWalkJoystickVisibility() {
  const show = !isOgCapture && currentCamMode === "walk" && isMobileWalkViewport();
  if (walkJoystick) {
    walkJoystick.hidden = !show;
  }
  if (show) {
    document.body.dataset.walkMobile = "1";
  } else {
    delete document.body.dataset.walkMobile;
    resetWalkJoystick();
  }
}

function syncCameraModeUI(mode) {
  currentCamMode = mode;
  const isPan = mode === "pan";
  const isOrbit = mode === "orbit";
  const isWalk = mode === "walk";
  if (camPanBtn) {
    camPanBtn.classList.toggle("is-active", isPan);
    camPanBtn.setAttribute("aria-pressed", isPan ? "true" : "false");
  }
  if (camOrbitBtn) {
    camOrbitBtn.classList.toggle("is-active", isOrbit);
    camOrbitBtn.setAttribute("aria-pressed", isOrbit ? "true" : "false");
  }
  if (camWalkBtn) {
    camWalkBtn.classList.toggle("is-active", isWalk);
    camWalkBtn.setAttribute("aria-pressed", isWalk ? "true" : "false");
  }
  syncWalkJoystickVisibility();
  if (walkEscHintBtn) {
    walkEscHintBtn.hidden = isOgCapture || !isWalk || isMobileWalkViewport();
  }
  renderSeaHudHint(isWalk ? lastSeaActivity : null);
}

const demoClickTimers = new WeakMap();

function triggerCameraButtonClickFX(mode) {
  syncCameraModeUI(mode);
  const btn = mode === "walk" ? camWalkBtn : mode === "orbit" ? camOrbitBtn : camPanBtn;
  if (!btn || isOgCapture) return;
  const prevTimer = demoClickTimers.get(btn);
  if (prevTimer) clearTimeout(prevTimer);
  btn.classList.remove("is-demo-click");
  void btn.offsetWidth;
  btn.classList.add("is-demo-click");
  demoClickTimers.set(
    btn,
    setTimeout(() => {
      btn.classList.remove("is-demo-click");
    }, 740),
  );
}

const lastIncidentSentByVehicle = new Map();

async function reportTrafficIncidentToObserver(incident) {
  if (isOgCapture || !incident || typeof incident.vehicleId !== "string") return;
  const nowMs = Date.now();
  const prevMs = lastIncidentSentByVehicle.get(incident.vehicleId) || 0;
  if (nowMs - prevMs < 25_000) return;
  lastIncidentSentByVehicle.set(incident.vehicleId, nowMs);
  try {
    await fetch("/api/traffic-incident", {
      method: "POST",
      headers: buildVisitorHeaders({
        "content-type": "application/json",
        "x-meadow-client": "1",
      }),
      body: JSON.stringify({
        vehicleId: incident.vehicleId,
        peerVehicleId: incident.peerVehicleId || null,
        x: incident.x,
        z: incident.z,
        reason: incident.reason || "self_restored",
      }),
    });
  } catch {
    // Ignore transient network errors during background telemetry
  }
}

engine = createMeadowWorldEngine(
  worldCanvas,
  {
    onHoverCreation(creation, clientX, clientY, reading) {
      if (
        !creation ||
        uiState === "picking" ||
        isOgCapture ||
        (activeInteractionPrompt && engine?.isFirstPerson?.())
      ) {
        hoverCard.hidden = true;
        return;
      }
      hoverName.textContent = creation.name;
      if (reading?.summary) {
        hoverFeed.textContent = reading.summary;
        hoverFeed.hidden = false;
      } else {
        hoverFeed.hidden = true;
      }
      hoverStatus.textContent = creation.description || creation.behavior?.statusLine || "";
      hoverCard.style.left = `${clientX}px`;
      hoverCard.style.top = `${clientY}px`;
      hoverCard.hidden = false;
    },
    onSelectCreation(creation, reading) {
      if (!creation || isOgCapture) return;
      const baseDesc = creation.description || creation.behavior?.statusLine || "";
      const detail = reading?.summary
        ? baseDesc
          ? `${reading.summary} · ${baseDesc}`
          : reading.summary
        : baseDesc;
      showToast(detail ? `${creation.name} — ${detail}` : creation.name);
    },
    onInteractiveEvent(_creation, message) {
      if (!message || isOgCapture) return;
      showToast(message);
    },
    onPickGroundSpot(x, z) {
      chosenSpot = { x, z };
      uiState = "composing";
      syncDockUI();
      if (window.innerWidth > 640) {
        promptInput.focus({ preventScroll: true });
      }
    },
    onAutoNudgeSpot(x, z) {
      if (chosenSpot) {
        chosenSpot = { x, z };
      }
    },
    onDragModeChange(mode) {
      syncCameraModeUI(mode);
    },
    onIntroDemoStep(mode) {
      triggerCameraButtonClickFX(mode);
    },
    onCameraChange(camState) {
      if (recenterCompass && typeof camState?.azDeltaFromHome === "number") {
        const deg = ((camState.azDeltaFromHome * 180) / Math.PI).toFixed(1);
        recenterCompass.setAttribute("transform", `rotate(${deg} 12 12)`);
      }
    },
    onInteractionPromptChange(promptInfo) {
      activeInteractionPrompt = promptInfo || null;
      if (!interactPromptBtn) return;
      if (!promptInfo || isOgCapture) {
        interactPromptBtn.hidden = true;
        return;
      }
      if (interactKeyEl) {
        interactKeyEl.textContent = promptInfo.keyHint || "E";
      }
      if (interactLabelEl) {
        interactLabelEl.textContent = promptInfo.label || "Interact";
      }
      interactPromptBtn.hidden = false;
      if (engine?.isFirstPerson?.()) {
        hoverCard.hidden = true;
      }
    },
    onLocalEmote(kind) {
      mpClient?.sendEmote(kind);
    },
    onLocalShipUpdate(shipState, force) {
      mpClient?.sendShipUpdate?.(shipState, force);
    },
    onLocalSportEvent(ev) {
      mpClient?.sendSportEvent?.(ev);
    },
    onCoinsEarned(amount) {
      if (typeof amount === "number" && amount > 0) {
        addIslandCoins(amount);
      }
    },
    onOpenMarket(market) {
      if (market && !isOgCapture) {
        openMarketDialog(market);
      }
    },
    onTalkToPerson(person) {
      if (person && !isOgCapture) {
        openTalkPanelForPerson(person);
      }
    },
    onSeaActivityChange(info) {
      renderSeaHudHint(info);
    },
    onInteriorChange(roomInfo) {
      if (roomInfo) {
        document.body.dataset.inInterior = "1";
        if (uiState === "picking" || uiState === "composing") {
          hideError();
          chosenSpot = null;
          uiState = "idle";
          syncDockUI();
        }
      } else {
        delete document.body.dataset.inInterior;
      }
      hoverCard.hidden = true;
      mpClient?.forcePoseSync();
    },
    onTrafficIncident(incident) {
      void reportTrafficIncidentToObserver(incident);
    },
  },
  { ogMode: isOgCapture },
);

window.__geminIslandCam = () => engine.getCameraState();
window.__geminIslandEngine = engine;

interactPromptBtn?.addEventListener("click", (e) => {
  e.stopPropagation();
  engine?.triggerActiveInteraction?.();
  interactPromptBtn.blur();
});

characterBuilder = createCharacterBuilderController({
  dialogEl: avatarDialog,
  onChange(app) {
    engine?.setLocalAppearance?.(app);
    syncAvatarSwatchDot(app);
  },
  onSave(app) {
    engine?.setLocalAppearance?.(app);
    syncAvatarSwatchDot(app);
    mpClient?.sendProfile(app);
  },
});

avatarDialog?.addEventListener("close", () => {
  lastAvatarDialogCloseMs = performance.now();
  avatarBtn?.blur();
  queueMicrotask(() => avatarBtn?.blur());
});

avatarDialog?.querySelector('[data-cb-action="wave"]')?.addEventListener("click", () => {
  engine?.triggerLocalWave?.();
  mpClient?.sendEmote("wave");
});

syncAvatarSwatchDot(engine?.getLocalAppearance?.() || characterBuilder?.getAppearance?.());

avatarBtn?.addEventListener("click", () => {
  if (isOgCapture) return;
  avatarBtn?.blur();
  hoverCard.hidden = true;
  resetWalkJoystick();
  engine?.releaseWalkPointerLock?.();
  characterBuilder?.open(engine?.getLocalAppearance?.());
});

walkEscHintBtn?.addEventListener("click", () => {
  hoverCard.hidden = true;
  engine?.setDragMode("pan");
  walkEscHintBtn.blur();
});

window.__geminIslandCharacterBuilder = characterBuilder;

camPanBtn?.addEventListener("click", () => {
  engine.setDragMode("pan");
});

camOrbitBtn?.addEventListener("click", () => {
  engine.setDragMode("orbit");
});

camWalkBtn?.addEventListener("click", () => {
  hoverCard.hidden = true;
  if (engine.isFirstPerson()) {
    engine.setDragMode("pan");
    return;
  }
  if (uiState === "picking" || uiState === "composing") {
    hideError();
    chosenSpot = null;
    uiState = "idle";
    syncDockUI();
  }
  engine.setDragMode("walk");
  camWalkBtn.blur();
});

recenterBtn?.addEventListener("click", () => {
  engine.recenterCamera();
  engine.setDragMode("pan");
});

sportActionBtn?.addEventListener("click", (e) => {
  e.stopPropagation();
  const act = sportActionBtn.dataset.action;
  if (act === "cricket_swing") {
    engine?.swingCricketBat?.();
  } else if (act === "football_kick") {
    engine?.kickNearestFootball?.();
  }
  sportActionBtn.blur();
});

// ── Wallet & Supermarket Shopping State ───────────────────────────────────
const WALLET_STORAGE_KEY = "geminisland_wallet_v1";
let walletState = (() => {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(WALLET_STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.coins === "number") {
        return { coins: Math.max(0, Math.round(parsed.coins)), bag: parsed.bag || {} };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { coins: 250, bag: {} };
})();

function saveWalletState() {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(walletState));
    }
  } catch {
    // ignore
  }
}

function addIslandCoins(amount) {
  walletState.coins = Math.max(0, walletState.coins + Math.round(amount));
  saveWalletState();
  if (marketDialog?.open && activeMarket) {
    renderMarketDialog();
  }
}

let activeMarket = null;
let activeMarketCat = "All";
let marketBasket = {};

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderMarketDialog() {
  if (!marketDialog || !activeMarket) return;
  const catalog = engine?.getMarketCatalog?.() || [];
  const categories = ["All", "Fruits", "Vegetables", "Bakery & Dairy", "Snacks & Drinks"];
  const visibleItems =
    activeMarketCat === "All" ? catalog : catalog.filter((item) => item.category === activeMarketCat);

  const basketEntries = Object.entries(marketBasket)
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => {
      const item = catalog.find((c) => c.id === id);
      return item ? { item, qty } : null;
    })
    .filter(Boolean);
  const basketTotal = basketEntries.reduce((sum, e) => sum + e.item.price * e.qty, 0);

  const bagEntries = Object.entries(walletState.bag || {})
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => {
      const item = catalog.find((c) => c.id === id);
      return item ? { item, qty } : null;
    })
    .filter(Boolean);

  marketDialog.innerHTML = `
    <div class="mkt-shell">
      <div class="mkt-header">
        <div class="mkt-title-wrap">
          <h2>${escapeHtml(activeMarket.name)}</h2>
          <p>${escapeHtml(activeMarket.tagline || "Fresh island groceries")} · Clerk: ${escapeHtml(activeMarket.keeper?.name || "Shopkeeper")}</p>
        </div>
        <div class="mkt-header-actions">
          <span class="mkt-coins-badge" title="Earn coins playing Football & Cricket">${walletState.coins} Coins</span>
          <button type="button" class="cb-chip" data-mkt-action="talk-keeper">Talk to ${escapeHtml(activeMarket.keeper?.name || "Keeper")}</button>
          <button type="button" class="icon-close-btn" data-mkt-action="close" aria-label="Close supermarket">&times;</button>
        </div>
      </div>
      <div class="mkt-tabs" role="tablist" aria-label="Supermarket aisles">
        ${categories
          .map(
            (cat) =>
              `<button type="button" class="cb-chip ${activeMarketCat === cat ? "is-active" : ""}" data-mkt-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`,
          )
          .join("")}
      </div>
      <div class="mkt-body">
        <div class="mkt-grid">
          ${visibleItems
            .map((item) => {
              const qty = marketBasket[item.id] || 0;
              return `
                <div class="mkt-card">
                  <div class="mkt-card-top">
                    <span class="mkt-swatch" style="background:${escapeHtml(item.color)}28;border-color:${escapeHtml(item.color)}66;">${escapeHtml(item.icon || "🍎")}</span>
                    <span class="mkt-price">${item.price} coins</span>
                  </div>
                  <div class="mkt-item-name">${escapeHtml(item.name)}</div>
                  <div class="mkt-item-unit">${escapeHtml(item.unit)} · ${escapeHtml(item.category)}</div>
                  <div class="mkt-qty-row">
                    ${
                      qty > 0
                        ? `<button type="button" class="mkt-qty-btn" data-mkt-dec="${escapeHtml(item.id)}" aria-label="Remove one">−</button>
                           <span>${qty}</span>
                           <button type="button" class="mkt-qty-btn" data-mkt-inc="${escapeHtml(item.id)}" aria-label="Add one">+</button>`
                        : `<button type="button" class="mkt-add-btn" data-mkt-inc="${escapeHtml(item.id)}">Add to Basket</button>`
                    }
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
        <aside class="mkt-sidebar">
          <h3 class="mkt-side-title">Basket</h3>
          <div class="mkt-basket-list">
            ${
              basketEntries.length
                ? basketEntries
                    .map(
                      ({ item, qty }) =>
                        `<div class="mkt-basket-row"><span>${qty}× ${escapeHtml(item.name)}</span><strong>${item.price * qty}</strong></div>`,
                    )
                    .join("")
                : `<div class="mkt-empty-note">Pick fresh fruits, vegetables, bakery or snacks to add to your basket.</div>`
            }
          </div>
          <div class="mkt-total-row">
            <span>Total</span>
            <span>${basketTotal} coins</span>
          </div>
          <button
            type="button"
            class="cb-btn cb-btn-primary"
            data-mkt-action="checkout"
            ${basketTotal === 0 || basketTotal > walletState.coins ? "disabled" : ""}
          >
            ${basketTotal > walletState.coins ? "Not enough coins" : "Buy Now"}
          </button>
          <h3 class="mkt-side-title" style="margin-top:8px;">My Shopping Bag (${bagEntries.reduce((s, e) => s + e.qty, 0)})</h3>
          <div class="mkt-bag-list">
            ${
              bagEntries.length
                ? bagEntries
                    .slice(0, 12)
                    .map(
                      ({ item, qty }) =>
                        `<div class="mkt-basket-row"><span>${escapeHtml(item.icon || "•")} ${escapeHtml(item.name)}</span><span>×${qty}</span></div>`,
                    )
                    .join("")
                : `<div class="mkt-empty-note">Your bag is empty.</div>`
            }
          </div>
        </aside>
      </div>
    </div>
  `;
}

function openMarketDialog(market) {
  if (!marketDialog || !market) return;
  activeMarket = market;
  activeMarketCat = "All";
  marketBasket = {};
  closePlacesMenu();
  hoverCard.hidden = true;
  resetWalkJoystick();
  engine?.releaseWalkPointerLock?.();
  renderMarketDialog();
  if (!marketDialog.open) {
    marketDialog.showModal();
  }
}

marketDialog?.addEventListener("click", (e) => {
  const btn = e.target?.closest?.("button");
  if (!btn) return;
  const cat = btn.dataset.mktCat;
  if (cat) {
    activeMarketCat = cat;
    renderMarketDialog();
    return;
  }
  const incId = btn.dataset.mktInc;
  if (incId) {
    marketBasket[incId] = (marketBasket[incId] || 0) + 1;
    renderMarketDialog();
    return;
  }
  const decId = btn.dataset.mktDec;
  if (decId) {
    marketBasket[decId] = Math.max(0, (marketBasket[decId] || 0) - 1);
    if (marketBasket[decId] === 0) delete marketBasket[decId];
    renderMarketDialog();
    return;
  }
  const action = btn.dataset.mktAction;
  if (action === "close") {
    marketDialog.close();
  } else if (action === "talk-keeper" && activeMarket?.keeper) {
    const keeper = {
      id: activeMarket.keeper.id,
      name: activeMarket.keeper.name,
      role: activeMarket.keeper.role,
      location: activeMarket.name,
      isPlayer: false,
    };
    marketDialog.close();
    openTalkPanelForPerson(keeper);
  } else if (action === "checkout") {
    const catalog = engine?.getMarketCatalog?.() || [];
    let total = 0;
    const boughtNames = [];
    for (const [id, qty] of Object.entries(marketBasket)) {
      const item = catalog.find((c) => c.id === id);
      if (item && qty > 0) {
        total += item.price * qty;
        boughtNames.push(`${qty} ${item.name}`);
      }
    }
    if (total > 0 && total <= walletState.coins) {
      walletState.coins -= total;
      for (const [id, qty] of Object.entries(marketBasket)) {
        if (qty > 0) {
          walletState.bag[id] = (walletState.bag[id] || 0) + qty;
        }
      }
      marketBasket = {};
      saveWalletState();
      renderMarketDialog();
      const keeperName = activeMarket?.keeper?.name || "Shopkeeper";
      const summary = boughtNames.slice(0, 2).join(" & ");
      engine?.showPersonSpeechBubble?.(
        activeMarket?.keeper?.id,
        `Thanks for shopping! Enjoy your ${summary}!`,
        7.0,
      );
      showToast(`Bought ${boughtNames.join(", ")} from ${keeperName} (-${total} coins)`, 4500);
    }
  }
});

// ── Places Quick-Jump Menu ────────────────────────────────────────────────
function closePlacesMenu() {
  if (!placesMenu || !placesBtn) return;
  placesMenu.hidden = true;
  placesBtn.setAttribute("aria-expanded", "false");
}

function renderPlacesMenu() {
  if (!placesMenu) return;
  const places = engine?.getPlacesCatalog?.() || [];
  const grouped = new Map();
  for (const p of places) {
    const cat = p.category || "Places";
    if (!grouped.has(cat)) grouped.set(cat, []);
    grouped.get(cat).push(p);
  }
  const parts = [];
  for (const [cat, items] of grouped.entries()) {
    parts.push(`<div class="places-group-title">${escapeHtml(cat)}</div>`);
    for (const item of items) {
      parts.push(
        `<button type="button" class="places-item" role="menuitem" data-place-id="${escapeHtml(item.id)}"><span>${escapeHtml(item.name)}</span></button>`,
      );
    }
  }
  placesMenu.innerHTML = parts.join("");
}

placesBtn?.addEventListener("click", (e) => {
  e.stopPropagation();
  if (!placesMenu) return;
  const opening = placesMenu.hidden;
  if (opening) {
    renderPlacesMenu();
    placesMenu.hidden = false;
    placesBtn.setAttribute("aria-expanded", "true");
  } else {
    closePlacesMenu();
  }
  placesBtn.blur();
});

placesMenu?.addEventListener("click", (e) => {
  const item = e.target?.closest?.("[data-place-id]");
  if (!item) return;
  const placeId = item.dataset.placeId;
  closePlacesMenu();
  hoverCard.hidden = true;
  if (uiState === "picking" || uiState === "composing") {
    hideError();
    chosenSpot = null;
    uiState = "idle";
    syncDockUI();
  }
  engine?.goToPlace?.(placeId);
  showToast(`Arrived at ${item.textContent.trim()}`, 2600);
});

document.addEventListener("click", (e) => {
  if (placesMenu && !placesMenu.hidden && !placesMenu.contains(e.target) && e.target !== placesBtn) {
    closePlacesMenu();
  }
});

// ── Universal "Everyone Can Speak to Anyone" Talk System ─────────────────
let activeTalkTargetId = "everyone";
let activeTalkPeopleMap = new Map();
const talkThreads = new Map(); // targetId -> [{ mine, senderName, text, ts }]
let talkPending = false;

function getTalkThread(targetId) {
  const key = targetId || "everyone";
  if (!talkThreads.has(key)) talkThreads.set(key, []);
  return talkThreads.get(key);
}

function appendTalkMessage(targetId, msg) {
  const thread = getTalkThread(targetId);
  thread.push(msg);
  if (thread.length > 40) thread.splice(0, thread.length - 40);
  if (talkPanel && !talkPanel.hidden && activeTalkTargetId === targetId) {
    renderTalkMessages();
  } else if (!msg.mine && talkUnreadDot) {
    talkUnreadDot.hidden = false;
  }
}

function refreshTalkTargetOptions(preferredTargetId = activeTalkTargetId) {
  if (!talkTargetSelect) return;
  const people = engine?.getAllTalkablePeople?.() || [];
  activeTalkPeopleMap = new Map();
  for (const p of people) {
    activeTalkPeopleMap.set(p.id, p);
  }

  const players = people.filter((p) => p.isPlayer);
  const keepers = people.filter((p) => p.kind === "shopkeeper");
  const athletes = people.filter((p) => p.kind === "footballer" || p.kind === "cricketer");
  const seaFolks = people.filter((p) => !p.isPlayer && !p.kind);
  const villagers = people.filter((p) => p.kind === "villager");

  const optGroup = (label, list) =>
    list.length
      ? `<optgroup label="${escapeHtml(label)}">${list
          .map(
            (p) =>
              `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} — ${escapeHtml(p.location || p.role)} (${p.distance}m)</option>`,
          )
          .join("")}</optgroup>`
      : "";

  talkTargetSelect.innerHTML = [
    `<option value="everyone">Everyone on Island (Live Chat)</option>`,
    optGroup("Online Players", players),
    optGroup("Supermarket Shopkeepers", keepers),
    optGroup("Football & Cricket Players", athletes),
    optGroup("Swimmers & Sea Captains", seaFolks),
    optGroup("Island Villagers", villagers.slice(0, 14)),
  ].join("");

  if (preferredTargetId === "everyone" || activeTalkPeopleMap.has(preferredTargetId)) {
    activeTalkTargetId = preferredTargetId;
  } else {
    activeTalkTargetId = "everyone";
  }
  talkTargetSelect.value = activeTalkTargetId;
  updateTalkSubtitle();
}

function updateTalkSubtitle() {
  if (!talkSubtitle) return;
  if (activeTalkTargetId === "everyone") {
    talkSubtitle.textContent = "Live island chat — everyone online sees your message & speech bubble";
    return;
  }
  const person = activeTalkPeopleMap.get(activeTalkTargetId);
  if (!person) {
    talkSubtitle.textContent = "Say anything to anyone on the island";
    return;
  }
  if (person.isPlayer) {
    talkSubtitle.textContent = `Direct live message to online player ${person.name}`;
  } else {
    talkSubtitle.textContent = `${person.role} · ${person.location || "GeminIsland"} — ask about anything!`;
  }
}

function renderTalkMessages() {
  if (!talkMessagesEl) return;
  const thread = getTalkThread(activeTalkTargetId);
  if (!thread.length) {
    const person = activeTalkPeopleMap.get(activeTalkTargetId);
    const hint =
      activeTalkTargetId === "everyone"
        ? "Say hi to everyone on GeminIsland — or pick any islander above to talk about anything!"
        : `Start a conversation with ${person?.name || "this islander"} about literally anything.`;
    talkMessagesEl.innerHTML = `<div class="talk-empty">${escapeHtml(hint)}</div>`;
    return;
  }
  talkMessagesEl.innerHTML = thread
    .map(
      (m) => `
        <div class="talk-msg ${m.mine ? "is-mine" : "is-theirs"}">
          <div class="talk-msg-meta">${escapeHtml(m.senderName)}</div>
          <div>${escapeHtml(m.text)}</div>
        </div>
      `,
    )
    .join("");
  talkMessagesEl.scrollTop = talkMessagesEl.scrollHeight;
}

function setTalkError(msg) {
  if (!talkErrorEl) return;
  if (!msg) {
    talkErrorEl.hidden = true;
    talkErrorEl.textContent = "";
  } else {
    talkErrorEl.textContent = msg;
    talkErrorEl.hidden = false;
  }
}

function openTalkPanel(targetId = activeTalkTargetId, personOverride = null) {
  if (!talkPanel || isOgCapture) return;
  closePlacesMenu();
  if (personOverride && personOverride.id) {
    activeTalkPeopleMap.set(personOverride.id, personOverride);
  }
  refreshTalkTargetOptions(targetId);
  if (personOverride && personOverride.id && !activeTalkPeopleMap.has(personOverride.id)) {
    activeTalkPeopleMap.set(personOverride.id, personOverride);
    const opt = document.createElement("option");
    opt.value = personOverride.id;
    opt.textContent = `${personOverride.name} — ${personOverride.location || personOverride.role}`;
    talkTargetSelect?.appendChild(opt);
    activeTalkTargetId = personOverride.id;
    if (talkTargetSelect) talkTargetSelect.value = personOverride.id;
    updateTalkSubtitle();
  }
  talkPanel.hidden = false;
  talkBtn?.setAttribute("aria-expanded", "true");
  if (talkUnreadDot) talkUnreadDot.hidden = true;
  setTalkError("");
  renderTalkMessages();
  engine?.releaseWalkPointerLock?.();
  if (window.innerWidth > 640) {
    talkInput?.focus({ preventScroll: true });
  }
}

function openTalkPanelForPerson(person) {
  if (!person) return;
  openTalkPanel(person.id, person);
}

function closeTalkPanel() {
  if (!talkPanel) return;
  talkPanel.hidden = true;
  talkBtn?.setAttribute("aria-expanded", "false");
  setTalkError("");
}

talkBtn?.addEventListener("click", () => {
  if (talkPanel?.hidden) {
    openTalkPanel(activeTalkTargetId);
  } else {
    closeTalkPanel();
  }
  talkBtn.blur();
});

talkCloseBtn?.addEventListener("click", () => {
  closeTalkPanel();
});

talkTargetSelect?.addEventListener("change", () => {
  activeTalkTargetId = talkTargetSelect.value || "everyone";
  setTalkError("");
  updateTalkSubtitle();
  renderTalkMessages();
  talkInput?.focus({ preventScroll: true });
});

talkForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (talkPending || !talkInput) return;
  const text = talkInput.value.trim();
  if (!text) return;
  setTalkError("");

  const myName = engine?.getLocalAppearance?.()?.name || "You";
  const targetId = activeTalkTargetId;
  const targetPerson = targetId === "everyone" ? null : activeTalkPeopleMap.get(targetId) || null;

  talkInput.value = "";
  engine?.showLocalSpeechBubble?.(text, 7.5);

  // Case 1: Live chat to Everyone or another online human player
  if (targetId === "everyone" || targetPerson?.isPlayer) {
    appendTalkMessage(targetId, {
      mine: true,
      senderName: targetPerson ? `${myName} → ${targetPerson.name}` : myName,
      text,
      ts: Date.now(),
    });
    mpClient?.sendChat?.(text, {
      targetId: targetPerson ? targetPerson.peerId : null,
      targetName: targetPerson ? targetPerson.name : null,
    });
    return;
  }

  // Case 2: Talking to any Island Person (shopkeeper, footballer, cricketer, swimmer, captain, villager)
  const history = getTalkThread(targetId)
    .slice(-8)
    .map((m) => ({ role: m.mine ? "user" : "model", text: m.text }));

  appendTalkMessage(targetId, {
    mine: true,
    senderName: myName,
    text,
    ts: Date.now(),
  });

  talkPending = true;
  if (talkSendBtn) {
    talkSendBtn.disabled = true;
    talkSendBtn.textContent = "…";
  }

  try {
    const res = await fetch("/api/talk", {
      method: "POST",
      headers: buildVisitorHeaders({
        "content-type": "application/json",
        "x-meadow-client": "1",
      }),
      body: JSON.stringify({
        personId: targetPerson?.id || targetId,
        personName: targetPerson?.name || "Islander",
        personRole: targetPerson?.role || "Island resident",
        personLocation: targetPerson?.location || "GeminIsland",
        message: text,
        history,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.reply) {
      throw new Error(data.error || `Conversation failed (${res.status})`);
    }
    appendTalkMessage(targetId, {
      mine: false,
      senderName: targetPerson?.name || "Islander",
      text: data.reply,
      ts: Date.now(),
    });
    engine?.showPersonSpeechBubble?.(targetPerson?.id || targetId, data.reply, 8.5);
  } catch (err) {
    setTalkError(err instanceof Error ? err.message : "Could not reach islander right now.");
  } finally {
    talkPending = false;
    if (talkSendBtn) {
      talkSendBtn.disabled = false;
      talkSendBtn.textContent = "Send";
    }
  }
});

// Press 'T' anywhere (when not typing in a field or modal) to open Talk quickly
window.addEventListener("keydown", (e) => {
  if (isOgCapture) return;
  const tag = e.target?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) return;
  if (document.querySelector("dialog[open]")) return;
  if (!e.repeat && (e.code === "KeyT" || String(e.key || "").toLowerCase() === "t")) {
    e.preventDefault();
    if (talkPanel?.hidden) {
      openTalkPanel(activeTalkTargetId);
    } else {
      talkInput?.focus();
    }
  } else if (e.key === "Escape" && talkPanel && !talkPanel.hidden) {
    closeTalkPanel();
  }
});

window.addEventListener(
  "pointerdown",
  (e) => {
    if (e.pointerType === "touch" && !sawTouchInput) {
      sawTouchInput = true;
      syncWalkJoystickVisibility();
      renderSeaHudHint(lastSeaActivity);
    }
  },
  { passive: true },
);

window.addEventListener("resize", () => {
  syncWalkJoystickVisibility();
  if (walkEscHintBtn) {
    walkEscHintBtn.hidden = isOgCapture || currentCamMode !== "walk" || isMobileWalkViewport();
  }
  renderSeaHudHint(lastSeaActivity);
});

window.addEventListener("blur", () => {
  if (joyPointerId !== null) resetWalkJoystick();
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" && joyPointerId !== null) {
    resetWalkJoystick();
  }
});

function updateWalkJoystickFromPoint(clientX, clientY) {
  if (!walkJoystick) return;
  const rect = walkJoystick.getBoundingClientRect();
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  const maxPx = Math.max(24, rect.width * 0.31);
  const dx = clientX - cx;
  const dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  const clampedPx = Math.min(maxPx, dist);
  const ux = dist > 1e-4 ? dx / dist : 0;
  const uy = dist > 1e-4 ? dy / dist : 0;

  const maxSvg = 34;
  const svgX = ux * (clampedPx / maxPx) * maxSvg;
  const svgY = uy * (clampedPx / maxPx) * maxSvg;
  walkJoystickKnob?.setAttribute("transform", `translate(${svgX.toFixed(1)} ${svgY.toFixed(1)})`);

  const rawMag = clampedPx / maxPx;
  const deadzone = 0.08;
  const eff = rawMag <= deadzone ? 0 : (rawMag - deadzone) / (1 - deadzone);
  const moveRight = ux * eff;
  const moveFwd = -uy * eff;

  walkJoyUp?.classList.toggle("is-lit", moveFwd > 0.28);
  walkJoyDown?.classList.toggle("is-lit", moveFwd < -0.28);
  walkJoyLeft?.classList.toggle("is-lit", moveRight < -0.28);
  walkJoyRight?.classList.toggle("is-lit", moveRight > 0.28);

  engine?.setJoystickInput(moveRight, moveFwd);
}

if (walkJoystick) {
  walkJoystick.addEventListener("contextmenu", (e) => e.preventDefault());

  walkJoystick.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (joyPointerId !== null) return;
    joyPointerId = e.pointerId;
    walkJoystick.classList.add("is-active");
    hoverCard.hidden = true;
    try {
      walkJoystick.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointer events in tests may omit active capture handles
    }
    updateWalkJoystickFromPoint(e.clientX, e.clientY);
  });

  walkJoystick.addEventListener("pointermove", (e) => {
    if (joyPointerId !== e.pointerId) return;
    e.stopPropagation();
    e.preventDefault();
    updateWalkJoystickFromPoint(e.clientX, e.clientY);
  });

  const endJoystickGesture = (e) => {
    if (joyPointerId !== e.pointerId) return;
    e.stopPropagation();
    resetWalkJoystick();
  };

  walkJoystick.addEventListener("pointerup", endJoystickGesture);
  walkJoystick.addEventListener("pointercancel", endJoystickGesture);
  walkJoystick.addEventListener("lostpointercapture", endJoystickGesture);
}

function syncDockUI() {
  if (isOgCapture) return;

  addBtn.hidden = true;
  pickSpotPill.hidden = true;
  bottomBuilder.hidden = true;
  buildingPill.hidden = true;
  readyGotoBtn.hidden = true;
  locateMineBtn.hidden = true;

  if (myCreationId && uiState !== "ready") {
    uiState = "placed";
  }

  switch (uiState) {
    case "picking":
      pickSpotPill.hidden = false;
      engine.setSpotPickerState({
        mode: "picking",
        ...(chosenSpot ? { x: chosenSpot.x, z: chosenSpot.z } : {}),
      });
      break;
    case "composing":
      bottomBuilder.hidden = false;
      engine.setPreviewPrompt(promptInput.value);
      engine.setSpotPickerState({
        mode: "staked",
        x: chosenSpot?.x ?? 16,
        z: chosenSpot?.z ?? 10,
      });
      break;
    case "building":
      buildingPill.hidden = false;
      renderActiveJobLabel();
      engine.setSpotPickerState({
        mode: "building",
        x: chosenSpot?.x ?? 16,
        z: chosenSpot?.z ?? 10,
      });
      break;
    case "ready": {
      readyGotoBtn.hidden = false;
      const name = readyCreation?.name || "your creation";
      readyGotoLabel.textContent = `Ready · Go to ${name}`;
      engine.setSpotPickerState({ mode: "hidden" });
      break;
    }
    case "placed": {
      locateMineBtn.hidden = false;
      const mine = worldData?.creations?.find((c) => c.id === myCreationId);
      locateMineLabel.textContent = mine ? `Locate · ${mine.name}` : "Locate yours";
      engine.setSpotPickerState({ mode: "hidden" });
      break;
    }
    default:
      addBtn.hidden = false;
      engine.setSpotPickerState({ mode: "hidden" });
      break;
  }
}

async function pollActiveJob() {
  if (!activeJob || jobPollInFlight) return;
  jobPollInFlight = true;
  try {
    const res = await fetch(`/api/job?id=${encodeURIComponent(activeJob.jobId)}`, {
      headers: buildVisitorHeaders(),
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data?.visitorToken) storeVisitorToken(data.visitorToken);
    if (!data.ok || !data.job) return;

    const job = data.job;
    if (job.status === "done") {
      stopJobTracking();
      sculptBtn.disabled = false;
      if (data.world) {
        worldData = data.world;
        engine.applyWorldSnapshot(worldData);
      }
      if (data.feeds) {
        engine.applyLiveFeeds(data.feeds);
      }
      myCreationId = job.creationId || data.world?.myCreationId || myCreationId;
      readyCreation =
        job.creation || worldData?.creations?.find((c) => c.id === myCreationId) || null;
      uiState = "ready";
      syncDockUI();
      return;
    }

    if (job.status === "failed") {
      stopJobTracking();
      sculptBtn.disabled = false;
      if (job.creationId) {
        myCreationId = job.creationId;
        uiState = "placed";
        syncDockUI();
        return;
      }
      uiState = "composing";
      syncDockUI();
      showFormError(job.error || "Could not build that right now — try again.");
      return;
    }

    activeJob = { ...job };
    renderActiveJobLabel();
  } catch {
    // ignore transient poll hiccups; next tick or WS broadcast will recover
  } finally {
    jobPollInFlight = false;
  }
}

function startTrackingJob(jobInfo) {
  stopJobTracking();
  activeJob = { ...jobInfo };
  uiState = "building";
  syncDockUI();

  jobPollInterval = setInterval(() => {
    if (uiState === "building" && activeJob) {
      pollActiveJob();
    }
  }, 2500);
}

// Dynamically resize the 3D staked plot on the island as the visitor describes tiny vs colossal subjects!
promptInput.addEventListener("input", () => {
  engine.setPreviewPrompt(promptInput.value);
});

// 1. Click "+ Add" -> pick where on the island it will go
addBtn.addEventListener("click", () => {
  if (engine.isFirstPerson()) {
    engine.setDragMode("pan");
  }
  if (myCreationId) {
    uiState = "placed";
    syncDockUI();
    return;
  }
  hoverCard.hidden = true;
  engine.setPreviewPrompt(promptInput.value);
  uiState = "picking";
  syncDockUI();
});

cancelPickBtn.addEventListener("click", () => {
  chosenSpot = null;
  uiState = "idle";
  syncDockUI();
});

moveSpotBtn.addEventListener("click", () => {
  uiState = "picking";
  syncDockUI();
});

closeBuilderBtn.addEventListener("click", () => {
  hideError();
  chosenSpot = null;
  uiState = "idle";
  syncDockUI();
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (
      characterBuilder?.isOpen?.() ||
      (avatarDialog &&
        (avatarDialog.open || (e.target instanceof Node && avatarDialog.contains(e.target)))) ||
      performance.now() - lastAvatarDialogCloseMs < 80
    ) {
      return;
    }
    if (uiState === "picking" || uiState === "composing") {
      e.preventDefault();
      hideError();
      chosenSpot = null;
      uiState = "idle";
      syncDockUI();
    } else if (engine.isFirstPerson()) {
      e.preventDefault();
      hoverCard.hidden = true;
      engine.setDragMode("pan");
    }
  }
});

worldCanvas.addEventListener("pointerleave", () => {
  hoverCard.hidden = true;
});

readyGotoBtn.addEventListener("click", () => {
  if (!myCreationId) return;
  hoverCard.hidden = true;
  uiState = "placed";
  syncDockUI();
  engine.focusCreationById(myCreationId);
  const mine = worldData?.creations?.find((c) => c.id === myCreationId) || readyCreation;
  if (mine) {
    const desc = mine.description || mine.behavior?.statusLine || "";
    showToast(desc ? `${mine.name} — ${desc}` : mine.name, 4600);
  }
});

locateMineBtn.addEventListener("click", () => {
  if (!myCreationId) return;
  hoverCard.hidden = true;
  engine.focusCreationById(myCreationId);
  const mine = worldData?.creations?.find((c) => c.id === myCreationId);
  if (mine) {
    const desc = mine.description || mine.behavior?.statusLine || "";
    showToast(desc ? `${mine.name} — ${desc}` : mine.name);
  }
});

async function resizeImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Unsupported image format"));
      img.onload = () => {
        const maxSide = 960;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width >= height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const c = document.createElement("canvas");
        c.width = Math.max(1, width);
        c.height = Math.max(1, height);
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.86));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function showFormError(msg) {
  formError.textContent = msg;
  formError.hidden = false;
}

function hideError() {
  formError.hidden = true;
}

async function handleSelectedFile(file) {
  if (!file || !file.type.startsWith("image/")) {
    showFormError("Choose a PNG, JPG, or WebP image.");
    return;
  }
  hideError();
  try {
    selectedImageDataUrl = await resizeImageFile(file);
    dropPreviewImg.src = selectedImageDataUrl;
    dropEmpty.hidden = true;
    dropPreviewWrap.hidden = false;
  } catch (err) {
    showFormError(err.message || "Could not process that image.");
  }
}

imageInput.addEventListener("change", () => {
  const file = imageInput.files?.[0];
  if (file) handleSelectedFile(file);
});

clearImageBtn.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();
  selectedImageDataUrl = null;
  imageInput.value = "";
  dropPreviewImg.removeAttribute("src");
  dropPreviewWrap.hidden = true;
  dropEmpty.hidden = false;
});

dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropZone.classList.add("dragover");
});
dropZone.addEventListener("dragleave", () => {
  dropZone.classList.remove("dragover");
});
dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("dragover");
  const file = e.dataTransfer?.files?.[0];
  if (file) handleSelectedFile(file);
});

window.addEventListener("paste", (e) => {
  if (uiState !== "composing") return;
  const items = e.clipboardData?.items || [];
  for (const item of items) {
    if (item.type.startsWith("image/")) {
      const f = item.getAsFile();
      if (f) handleSelectedFile(f);
      break;
    }
  }
});

// Enqueue build into the multi-user workshop queue -> close builder immediately so visitor can explore while watching live build stages!
sculptBtn.addEventListener("click", async () => {
  if (uiState === "building") return;
  hideError();
  const prompt = promptInput.value.trim();
  if (!prompt && !selectedImageDataUrl) {
    showFormError("Add a photo or short description first.");
    return;
  }

  engine.setPreviewPrompt(prompt);
  const spotX = chosenSpot?.x ?? null;
  const spotZ = chosenSpot?.z ?? null;

  uiState = "building";
  sculptBtn.disabled = true;
  buildingPillLabel.textContent = "Approving query…";
  if (buildingPillSub) {
    buildingPillSub.textContent = "Being built with Gemini 4 Hydrogen";
  }
  syncDockUI();

  try {
    const res = await fetch("/api/build", {
      method: "POST",
      headers: buildVisitorHeaders({
        "content-type": "application/json",
        "x-meadow-client": "1",
      }),
      body: JSON.stringify({
        prompt,
        imageDataUrl: selectedImageDataUrl || undefined,
        x: spotX,
        z: spotZ,
      }),
    });
    const data = await res.json();
    if (data?.visitorToken) storeVisitorToken(data.visitorToken);

    if (!res.ok || !data.ok) {
      sculptBtn.disabled = false;
      if (data.alreadyPlaced && data.myCreationId) {
        myCreationId = data.myCreationId;
        uiState = "placed";
        syncDockUI();
        return;
      }
      uiState = "composing";
      syncDockUI();
      showFormError(data.error || "Could not build that right now — try again.");
      return;
    }

    if (data.job) {
      startTrackingJob(data.job);
      return;
    }

    // Direct synchronous fallback if ever returned
    sculptBtn.disabled = false;
    worldData = data.world;
    myCreationId = data.creation.id;
    readyCreation = data.creation;
    if (data.feeds) engine.applyLiveFeeds(data.feeds);
    engine.applyWorldSnapshot(worldData);
    uiState = "ready";
    syncDockUI();
  } catch {
    sculptBtn.disabled = false;
    uiState = "composing";
    syncDockUI();
    showFormError("Network hiccup while building — try again.");
  }
});

promptInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sculptBtn.click();
  }
});

async function refreshLiveFeeds() {
  try {
    const res = await fetch("/api/feeds");
    if (!res.ok) return;
    const data = await res.json();
    if (data.ok && data.feeds) {
      engine.applyLiveFeeds(data.feeds);
    }
  } catch {
    // ignore transient feed errors
  }
}

async function refreshDailyEligibility() {
  if (isOgCapture || uiState === "building" || uiState === "ready") return;
  try {
    const res = await fetch("/api/world", {
      headers: buildVisitorHeaders(),
    });
    if (!res.ok) return;
    const latest = await res.json();
    if (latest?.visitorToken) storeVisitorToken(latest.visitorToken);
    worldData = latest;
    myCreationId = latest.myCreationId || null;
    engine.applyWorldSnapshot(worldData);
    if (latest.myActiveJob && !myCreationId) {
      startTrackingJob(latest.myActiveJob);
    } else if (!myCreationId && uiState === "placed") {
      uiState = "idle";
      syncDockUI();
    }
  } catch {
    // ignore transient network errors
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    if (uiState === "building" && activeJob) {
      pollActiveJob();
    } else {
      refreshDailyEligibility();
    }
  }
});

function handleWorldMessage(msg) {
  if (!msg || typeof msg !== "object") return;
  if (msg.type === "queue_tick" && activeJob && uiState === "building") {
    const qIdx = Array.isArray(msg.queuedIds) ? msg.queuedIds.indexOf(activeJob.jobId) : -1;
    const activeEntry = Array.isArray(msg.sculpting)
      ? msg.sculpting.find((s) => s.jobId === activeJob.jobId)
      : null;
    if (qIdx >= 0) {
      activeJob.status = "queued";
      activeJob.phase = "queued";
      activeJob.position = qIdx + 1;
      renderActiveJobLabel();
    } else if (activeEntry) {
      activeJob.status = "sculpting";
      if (activeEntry.phase) {
        activeJob.phase = activeEntry.phase;
      } else if (activeJob.phase === "queued") {
        activeJob.phase = "sculpting";
      }
      activeJob.position = 0;
      renderActiveJobLabel();
    }
    pollActiveJob();
    return;
  }

  if ((msg.type === "creation_placed" || msg.type === "world_updated") && msg.world) {
    worldData = {
      ...msg.world,
      myCreationId,
    };
    engine.applyWorldSnapshot(worldData);
    if (uiState === "building" && activeJob) {
      pollActiveJob();
    } else if (uiState === "placed" || uiState === "ready") {
      syncDockUI();
    }
    refreshLiveFeeds();

    if (
      msg.type === "creation_placed" &&
      msg.creation &&
      msg.creation.id !== myCreationId &&
      uiState !== "building"
    ) {
      showToast(`Someone added "${msg.creation.name}" to GeminIsland!`, 4200);
    }
  }
}

if (!isOgCapture) {
  mpClient = createMultiplayerClient({
    multiplayerEnabled: !isOgCapture,
    getLocalPose: () => engine?.getLocalMultiplayerPose?.(),
    getLocalProfile: () => engine?.getLocalAppearance?.(),
    getExtraHeaders: () => buildVisitorHeaders(),
    onWorldMessage: handleWorldMessage,
    onWelcome(msg) {
      engine?.syncMultiplayerWelcome?.(msg?.players || []);
      if (Array.isArray(msg?.ships)) {
        engine?.syncRemoteShips?.(msg.ships);
      }
      if (Array.isArray(msg?.recentChat)) {
        const myId = mpClient?.getSelfId?.();
        const existing = getTalkThread("everyone");
        if (existing.length === 0) {
          for (const cm of msg.recentChat) {
            if (!cm || !cm.text) continue;
            appendTalkMessage("everyone", {
              mine: Boolean(myId && cm.fromId === myId),
              senderName: cm.targetName ? `${cm.fromName} → ${cm.targetName}` : cm.fromName || "Visitor",
              text: cm.text,
              ts: cm.ts || Date.now(),
            });
          }
          if (talkUnreadDot) talkUnreadDot.hidden = true;
        }
      }
      if (typeof msg?.onlineCount === "number") {
        updateOnlinePill(msg.onlineCount);
      }
    },
    onPeerJoin(player, msg) {
      engine?.upsertRemotePlayer?.(player);
      if (typeof msg?.onlineCount === "number") {
        updateOnlinePill(msg.onlineCount);
      }
    },
    onPeerPose(poseMsg) {
      engine?.updateRemotePlayerPose?.(poseMsg);
    },
    onPeerProfile(profileMsg) {
      engine?.updateRemotePlayerProfile?.(profileMsg);
    },
    onPeerEmote(emoteMsg) {
      engine?.triggerRemotePlayerEmote?.(emoteMsg);
    },
    onShipUpdate(shipState) {
      engine?.applyRemoteShipUpdate?.(shipState);
    },
    onChatMessage(chatMsg) {
      if (!chatMsg || !chatMsg.text) return;
      const myId = mpClient?.getSelfId?.();
      if (myId && chatMsg.fromId === myId) return;
      engine?.showPeerSpeechBubble?.(chatMsg.fromId, chatMsg.text, 8.0);
      const label = chatMsg.targetName
        ? `${chatMsg.fromName} → ${chatMsg.targetName}`
        : chatMsg.fromName || "Player";
      appendTalkMessage("everyone", {
        mine: false,
        senderName: label,
        text: chatMsg.text,
        ts: chatMsg.ts || Date.now(),
      });
      if (chatMsg.targetId && myId && chatMsg.targetId === myId) {
        appendTalkMessage(`player:${chatMsg.fromId}`, {
          mine: false,
          senderName: chatMsg.fromName || "Player",
          text: chatMsg.text,
          ts: chatMsg.ts || Date.now(),
        });
        showToast(`${chatMsg.fromName}: "${chatMsg.text.slice(0, 64)}"`, 4200);
      }
    },
    onSportEvent(ev) {
      engine?.applyRemoteSportEvent?.(ev);
    },
    onPeerLeave(id, msg) {
      engine?.removeRemotePlayer?.(id);
      if (typeof msg?.onlineCount === "number") {
        updateOnlinePill(msg.onlineCount);
      }
    },
    onOnlineCountChange(count) {
      updateOnlinePill(count);
    },
  });
}

window.__geminIslandMp = mpClient;

async function initWorld() {
  try {
    const res = await fetch("/api/world", {
      headers: buildVisitorHeaders(),
    });
    if (res.ok) {
      worldData = await res.json();
      if (worldData?.visitorToken) storeVisitorToken(worldData.visitorToken);
      myCreationId = worldData.myCreationId || myCreationId || null;
      engine.applyWorldSnapshot(worldData);
      if (!isOgCapture) {
        if (myCreationId) {
          uiState = "placed";
          syncDockUI();
        } else if (worldData.myActiveJob) {
          startTrackingJob(worldData.myActiveJob);
        } else {
          uiState = "idle";
          syncDockUI();
        }
      }
    }
  } catch (err) {
    console.error("Failed to fetch initial world:", err);
  }

  refreshLiveFeeds();
  if (!isOgCapture) {
    setInterval(refreshLiveFeeds, 90_000);
    setInterval(refreshDailyEligibility, 10 * 60_000);
  }
}

initWorld();
