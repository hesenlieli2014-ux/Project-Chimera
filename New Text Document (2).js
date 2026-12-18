// ==UserScript==
// @name         AMNESIS
// @namespace    https://www.clutcher.io/
// @version      6.7.0
// @description  AGENT CHANGER UBDATE!
// @icon         https://i.ibb.co/2YnYg7Ps/aasaf.png
// @match        https://www.clutcher.io/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(() => {
  'use strict';

  // The loader can evaluate this file without applying its userscript metadata.
  const liveSite = /^https:\/\/(?:www\.)?clutcher\.io(?:\/|$)/.test(location.href);
  if (!liveSite) return;
  if (window.__amnesisGUI) return;
  window.__amnesisGUI = true;

  // The live bundle publishes its real game object only when the hostname
  // looks local: `hf.test(location.hostname) && (window.game = d$)`. On
  // www.clutcher.io that leaves window.game pointing at <div id="game">, so
  // the ESP/aim hooks never see allEntities(), botMgr, kx7, etc. Let that one
  // local-host matcher succeed until the real object is published, then go
  // straight back to the native RegExp#test.
  if (!window.__amnesisGameShim) {
    window.__amnesisGameShim = true;
    const nativeTest = RegExp.prototype.test;
    const localHostMatchers = new WeakMap();
    const isLocalHostMatcher = re => {
      try {
        if (!(re instanceof RegExp)) return false;
        let match = localHostMatchers.get(re);
        if (match === undefined) {
          match = re.source.includes('\\.local') && re.source.includes('localhost');
          localHostMatchers.set(re, match);
        }
        return match;
      } catch { return false; }
    };
    const gameExposed = () =>
      !!window.game && typeof window.game.allEntities === 'function';
    RegExp.prototype.test = function (value) {
      try {
        if (typeof value === 'string' && isLocalHostMatcher(this) &&
          !gameExposed()) return true;
      } catch {}
      return nativeTest.call(this, value);
    };
    try {
      // If this script was injected after the DOM was parsed, window.game is
      // the <div id="game"> named property until the bundle publishes d$.
      // Hide it so hooks don't mistake the element for the game object.
      if (window.game instanceof HTMLDivElement) {
        Object.defineProperty(window, 'game', {
          value: undefined, writable: true, configurable: true
        });
      }
    } catch {}
  }

  // Character rig property changed in the October game bundle.
  const characterAgent = entity => entity?.kx7Agent || entity?.cs2Agent ||
    entity?.agent || entity?.character || null;
  const agentBoneCaches=new WeakMap();
  const normalizedAgentBones=agent=>{
    const bones=agent?.bones;
    if (!bones) return new Map();
    let cached=agentBoneCaches.get(agent);
    if (!cached||cached.bones!==bones) {
      cached={bones,normalized:new Map(Object.entries(bones).map(
        ([name,bone])=>[name.toLowerCase(),bone]))};
      agentBoneCaches.set(agent,cached);
    }
    return cached.normalized;
  };
  // Multiple visual/combat modules request the same entity list in one frame.
  // Cache only the list (the entity objects themselves stay live) to avoid
  // repeatedly expanding generators and allocating filtered arrays.
  const characterEntityCaches = new WeakMap();
  const characterEntities = g => {
    if (!g || (typeof g !== 'object' && typeof g !== 'function')) return [];
    const now = performance.now();
    const cached = characterEntityCaches.get(g);
    if (cached && now - cached.at < 12) return cached.entities;
    let raw;
    try {
      raw = typeof g.allEntities === 'function' ? [...g.allEntities()] :
        (Array.isArray(g?.botMgr?.bots) ? g.botMgr.bots : Object.values(g?.botMgr?.bots || {}));
    } catch { raw = []; }
    const isCharacter = entity => {
      if (!entity || entity === g.player) return false;
      const team = String(entity.team ?? '').toLowerCase();
      if (team === 't' || team === 'ct') return true;
      // Online builds can label teams differently; accept anything that
      // carries a real character rig and combat state.
      return !!((characterAgent(entity)?.bones || entity.bones) &&
        (entity.alive !== undefined || entity.health !== undefined));
    };
    const entities = raw.filter(isCharacter);
    characterEntityCaches.set(g, {at:now, raw, entities});
    return entities;
  };
  const allGameEntities = g => {
    if (!g || (typeof g !== 'object' && typeof g !== 'function')) return [];
    const cached=characterEntityCaches.get(g);
    if(cached&&performance.now()-cached.at<12)return cached.raw;
    characterEntities(g);
    return characterEntityCaches.get(g)?.raw||[];
  };

  const KEY = 'clutcher.darkgui.heldskin.v1';
  const SKIN_KNIFE_MODELS = [
    'knife_bayonet','knife_bowie','knife_butterfly','knife_canis','knife_cord',
    'knife_css','knife_falchion','knife_flip','knife_gut','knife_karambit',
    'knife_kukri','knife_m9','knife_navaja','knife_nomad','knife_push',
    'knife_skeleton','knife_stiletto','knife_huntsman','knife_talon','knife_ursus'
  ];
  const SKIN_GLOVE_MODELS = [
    'handwrap','motorcycle','slick','specialist','sporty','bloodhound','brokenfang','hydra'
  ];
  const SKIN_FIREARM_IDS = [
    'glock','usps','p2000','dualies','p250','fiveseven','tec9','cz75','deagle','r8',
    'mac10','mp9','mp7','mp5sd','ump45','p90','bizon','nova','xm1014','sawedoff',
    'mag7','m249','negev','galil','famas','ak47','m4a4','m4a1s','sg553','aug',
    'ssg08','awp','g3sg1','scar20'
  ];

  const defaults = {
    x: null, y: null, tab: 'Visuals',
    compact: false,
    accent: '#ff3b4a',
    boneESP: false, boneESPTeam: false, arrowESP: false,
    espHealth: false, espName: false, espWeapon: false, espTracers: false,
    boxESP: false, cornerBoxESP: false, boxFill: false, boxFillOpacity: 12,
    boxVisibleColor: '#ff3b4a', boxHiddenColor: '#a62936',
    boxTeamColor: '#3d8bff', boxFillColor: '#ff3b4a',
    headDotESP: false, headDotSize: 3, espDistance: false, espArmor: false,
    rainbowESP: false, rainbowSpeed: 60,
    espMaxDistance: 0, espOpacity: 100, espFontSize: 12, boxThickness: 2,
    espHealthColor: '#4dff6a', espArmorColor: '#6aa7d8', espHelmetColor: '#79c7ff',
    espHighlight: false, espHighlightColor: '#ff3b4a', espHighlightStrength: 12,
    espHighlightOpacity: 65, espHighlightThroughWalls: true,
    espHighlightPulse: false, espHighlightPulseSpeed: 2,
    espCrosshairLines: false,
    espHealthText: false, arrowDistance: false,
    radarESP: false, radarRange: 60, radarSize: 130,
    espEnemyColor: '#ff3b4a', espTeamColor: '#3d8bff', espTextColor: '#f5f5f8',
    espStaleMs: 3000,
    espLineWidth: 2, espJointSize: 0,
    arrowVisibleColor: '#ff3548', arrowHiddenColor: '#e4e4ed',
    arrowRadiusPercent: 54, arrowSize: 15,
    silentAim: false, silentFov: 120, silentCircle: true, silentHitbox: 'head',
    legitAimbot: false, legitAimMode: 'fire', legitAimBone: 'head',
    legitAimFov: 5, legitSmooth: 8, legitMaxSpeed: 180,
    legitAimMaxDistance: 150, legitCheckSmoke: true,
    legitDeadzone: false, legitDeadzoneFov: .3,
    legitTargetLock: false, legitPriority: 'crosshair',
    legitSwitchHysteresis: false, legitSwitchTolerance: 5,
    legitHumanize: false, legitHumanizeAmount: .15,
    legitRcs: false, legitRcsPercent: 70,
    triggerDelay: false, triggerDelayMs: 80,
    legitAimCircle: false, legitDynamicSmooth: false,
    legitReactionDelay: false, legitReactionMs: 120,
    legitWeaponFilter: 'all', legitScopedOnly: false,
    silentCircleColor: '#ff3b4a', silentCircleOpacity: 85, silentCircleWidth: 1.25,
    crosshairEnabled: false, crosshairColor: '#f5f5f8',
    crosshairSize: 8, crosshairGap: 4, crosshairWidth: 2,
    crosshairDot: false, crosshairDotSize: 2, crosshairOutline: false,
    customSkybox: false,
    customSkyboxUrl: 'https://cdn.sillyhack.com/assets/sky_oasis_new_night_fixed.jpg',
    screenVignette: false, vignetteColor: '#000000', vignetteOpacity: 45,
    worldSaturation: false, saturationPercent: 130,
    forceHitmarkers: false, customHitmarker: false,
    hitmarkerColor: '#ffffff', hitmarkerSize: 10, hitmarkerDuration: 220,
    hitmarkerGap: 4, localTracers: false, watermark: false,
    velocityHud: false, keybindList: false, ammoHud: false,
    keystrokesHud: false, keystrokesShowMouse: true,
    fovOverride: false, cameraFov: 90,
    autoBhop: false, superBhop: false, superBhopSpeedPercent: 250,
    autoStrafe: false, strafeMode: 'wasd',
    groundSpeed: false, groundSpeedPercent: 150,
    crouchBoost: false, crouchSpeedPercent: 180,
    jumpBoost: false, jumpBoostPercent: 140,
    lowGravity: false, gravityPercent: 50, autoWalk: false,
    airBrake: false, airBrakeStrength: 85,
    edgeJump: false, momentumPreserve: false,
    bhopNoStamina: false, autoLandingHop: false,
    ladderBoost: false, ladderSpeedPercent: 160,
    airAccelBoost: false, airAccelPercent: 160, autoAirCrouch: false,
    fallSpeedLimiter: false, maxFallSpeed: 8,
    reverseMovement: false, autoLandCrouch: false, landCrouchTime: 250,
    quickStop: false, quickStopStrength: 85,
    movementSpeedCap: false, movementSpeedCapPercent: 100,
    strafeCustomSpeed: false, strafeSpeedPercent: 100, rageSpeedPercent: 100, thirdPerson: false, thirdDistance: 3.30,
    fakeLag: false, fakeLagLimit: 120, fakeLagMode: 'always', fakeFreeze: false,
    antiAim: false,
    aaBase: 'target', aaYawMode: 'backward', aaYawOffset: 0,
    aaPitch: 'down', aaSpinSpeed: 90,
    aaJitter: 'off', aaJitterRange: 60, aaInterval: 120,
    aaDesync: 'off', aaDesyncAmount: 35, aaInvert: false,
    aaFreestand: false, aaOnShot: false,
    rageBot: false, rageResolver: true, rageFullMapWallbang: false,
    rageOnline: true, rageSilent: true, rageSnapAim: false, ragePrediction: true, ragePredictionMs: 80,
    rageAutoCrouch: false, rageAutoStop: false, ragePriority: 'crosshair',
    rageForceHead: false, rageDamageBoost: false, rageDamagePercent: 150,
    rageMinDamage: 1,
    rageTargetLock: false, rageBodyAimLowHp: false, rageBodyHp: 35,
    rageAutoJump: false,
    rageAutoScope: false, ragePreferWallbang: false, ragePreferFewestWalls: false,
    noSpread: false, noRecoil: false, infiniteAmmo: false, lethalShots: false,
    triggerBot: false, triggerRadius: 8,
    autoReload: false, autoReloadThreshold: 0,
    rageAutoFire: true, rageFov: 180, rageAreaHead: true, rageAreaNeckChest: true, rageAreaArms: false, rageAreaTorso: true, rageAreaLegs: false, rapidFire: false, hitsounds: false, hitsoundVolume: 100,
    vmChams: false, vmArms: true, vmWeapon: true, vmArmOpacity: 85, vmWeaponOpacity: 90, vmArmBrightness: 100,
    vmCustom: false, vmFov: 60, vmOffsetX: 0, vmOffsetY: 0, vmOffsetZ: 0,
    vmPitch: 0, vmYaw: 0, vmRoll: 0, vmBobPercent: 100, vmSwayPercent: 100,
    vmTint: '#ff3b4a', vmTintStrength: 35, worldEnabled: false, performanceMode: false,
    modelChanger: false, modelChangerUrl: '', modelChangerName: '',
    modelChangerScope: 'self', modelChangerHeight: 1.83, modelChangerForce: false,
    modelChangerMarker: true, modelChangerFirstPerson: false,
    modelChangerScale: 1, modelChangerOffset: 0, modelChangerAnim: true,
    fullbright: false, fullbrightStrength: 170,
    removeFlash: false, hideViewmodel: false, noSmoke: false, noScopeOverlay: false,
    killCounter: false, damageCounter: false, hideNativeHud: false,
    noHitbox: false,
    sessionStatsScope: 'page', objectiveProgressHud: false,
    noBlood: false, autoInspectKill: false,
    clockHud: false, fpsHud: false, coordinatesHud: false,
    fastPlant: false, fastDefuse: false, infiniteMoney: false,
    buyAnywhere: false, buyAnytime: false, bombTimerHud: false,
    lagSpike: false, lagSpikeDuration: 800, lagSpikeInterval: 5000,
    lagSpikeRoundStart: false, lagSpikeRoundDuration: 1200,
    skinChanger: false, skinCurrentMode: 'native', skinEditorTarget: 'knife',
    skinChangerNew: false, skinSlotNew: '', skinProfiles: {},
    skinKnifeModel: 'native', skinGloveModel: 'native',
    skinKnifeFinish: 'native', skinKnifeTextureUrl: '',
    skinWeaponFinish: 'native', skinWeaponTextureUrl: '',
    skinPerWeaponTextures: false, skinWeaponProfiles: {},
    skinProfileWeapon: 'awp', skinProfileFinish: 'fade', skinProfileUrl: '',
    skinTextureRepeatX: 1, skinTextureRepeatY: 1,
    skinTextureOffsetX: 0, skinTextureOffsetY: 0,
    skinTextureRotation: 0, skinTextureFlipY: false,
    skinRandomFinish: false, skinTextureScroll: false,
    skinScrollSpeedX: .2, skinScrollSpeedY: 0,
    skinRandomKnife: false, skinRandomGloves: false, skinBareHands: false,
    skinPbrOverride: false, skinRoughness: 50, skinMetalness: 25,
    skinFinishGlow: false, skinGlowStrength: 100,
    uiBlur: false, uiAnimations: true, uiTransparency: false, uiOpacity: 92,
    uiCompactRows: false, uiHighContrast: false, uiColumns: 'auto', uiIconTabs: false,
    funEmoteLoop: false, funEmote: 'flashed', funEmoteDuration: 2,
    funSpinCharacter: false, funSpinSpeed: 180,
    funBigHead: false, funHeadScale: 2,
    funGiantBody: false, funBodyScale: 1.6,
    funFovPulse: false, funFovAmount: 15, funFovSpeed: 2,
    funCameraShake: false, funShakeIntensity: 4,
    funDisco: false, funConfettiAura: false, funKillConfetti: false,
    funFreezeEnemies: false, funMagnetAura: false, funMagnetStrength: 8,
    funOrbitEnemies: false, funOrbitRadius: 4, funOrbitSpeed: 90,
    funKnifeAura: false, funKnifeAuraRange: 2.3, funKnifeHeavy: false,
    funDamageAura: false, funDamageAuraRange: 10,
    funDamageAuraDamage: 100, funDamageAuraRate: 250,
    funHueCycle: false, funHueSpeed: 60,
    funEnemyBigHeads: false, funEnemyHeadScale: 2,
    funEnemyBodyScale: false, funEnemyScale: 1.5,
    funEnemyBounce: false, funEnemyBouncePower: 10, funEnemyBounceInterval: 750,
    funFlatWorld: false, funMapPreset: 'flat', funFlatGroundY: 0,
    funFlatPlateSize: 400, funFlatPlateColor: '#696969',
    gunModifierEnabled: false, gunModifierProfiles: {}, gunEditorWeapon: 'awp',
    gunEditorX: 0, gunEditorY: 0, gunEditorZ: 0,
    gunEditorDamage: 100, gunEditorSpread: 100, gunEditorRecoil: 100,
    gunEditorFireRate: 100, gunEditorPenetration: 100,
    worldMode: 'day', worldNightStrength: 100,
    worldRain: false, worldRainIntensity: 55, worldRainSpeed: 65,
    worldRainColor: '#a9c4de', worldRainOpacity: 65,
    worldFog: false, worldFogMode: 'distance', worldFogNear: 18, worldFogFar: 125, worldFogDensity: 15, worldFogColor: '#b1c1d1',
    motionBlur: false, motionBlurStrength: 55,
    postfxGrade: false, gradeSaturation: 107, gradeContrast: 104, gradeVignette: 20,
    enableBloom: false, bloomStrength: 16,
    infiniteCredits: false, economyHud: false,
    autoBuyEnabled: false, autoBuyPreset: 'full', autoBuyArmor: true,
    autoBuyKit: false, autoBuyGrenades: true,
    autoBuyFlash: 1, autoBuyHE: 1, autoBuySmoke: 1,
    consoleEnabled: false,
    acBypass: false, acEspBypass: false, acScreenshotGuard: false,
    acDomCloak: false, acKickBypass: false, acCloseGuard: false,
    acAntiTamper: false, acPacketSanitizer: false,
    acKickPattern: 'kick|kicked|ban|banned|disconnect|anticheat|violation|cheat|suspend|blocked'
  };
  const colorKeys = new Set([
    'accent', 'vmTint', 'worldFogColor', 'worldRainColor', 'espEnemyColor',
    'espTeamColor', 'espTextColor', 'espHealthColor', 'espArmorColor',
    'espHelmetColor', 'espHighlightColor', 'arrowVisibleColor', 'arrowHiddenColor',
    'silentCircleColor', 'crosshairColor', 'vignetteColor','funFlatPlateColor',
    'boxVisibleColor','boxHiddenColor','boxTeamColor','boxFillColor','hitmarkerColor'
  ]);

  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {}

  const cfg = Object.fromEntries(Object.keys(defaults).map(key => {
    const fallback = defaults[key];
    const value = saved[key];
    const validPosition = (key === 'x' || key === 'y') &&
      (value === null || (typeof value === 'number' && Number.isFinite(value)));
    const validValue = value != null && typeof value === typeof fallback &&
      (typeof value !== 'number' || Number.isFinite(value)) &&
      (!colorKeys.has(key) || /^#[0-9a-f]{6}$/i.test(value)) &&
      (!['skinWeaponProfiles','gunModifierProfiles'].includes(key)||!Array.isArray(value));
    return [key, validPosition || validValue ? value : fallback];
  }));
  const tabs = ['Legit','Rage','Visuals','Movement','Misc','Skins','Fun','AC BYPASS','Settings'];

  // Module binds are stored separately so older exported configs remain compatible.
  const BIND_KEY = 'amnesis.module-keybinds.v1';
  const LEGACY_BIND_KEY = 'silly-v2.module-keybinds.v1';
  const bindable = new Set([
    'antiAim', 'aaFreestand', 'fakeLag', 'rageBot', 'rapidFire', 'silentAim', 'rageSilent',
    'legitAimbot',
    'legitRcs', 'triggerDelay', 'legitAimCircle', 'legitReactionDelay',
    'legitScopedOnly', 'noSpread',
    'autoBhop', 'superBhop', 'autoStrafe', 'vmChams', 'worldEnabled', 'boneESP', 'arrowESP',
    'thirdPerson', 'hitsounds', 'crosshairEnabled', 'boxESP', 'cornerBoxESP',
    'groundSpeed', 'crouchBoost', 'airBrake', 'triggerBot', 'autoReload',
    'velocityHud', 'keybindList', 'rainbowESP', 'fullbright', 'removeFlash',
    'hideViewmodel', 'vmCustom', 'noSmoke', 'noScopeOverlay', 'radarESP',
    'edgeJump', 'momentumPreserve', 'ladderBoost', 'airAccelBoost',
    'autoAirCrouch', 'fallSpeedLimiter', 'reverseMovement', 'autoLandCrouch',
    'bhopNoStamina', 'autoLandingHop',
    'hideNativeHud', 'noBlood', 'clockHud', 'fpsHud', 'coordinatesHud',
    'fastPlant', 'fastDefuse', 'infiniteMoney', 'buyAnywhere', 'buyAnytime',
    'lagSpike', 'lagSpikeRoundStart',
    'skinChanger', 'customSkybox', 'screenVignette', 'worldSaturation',
    'funEmoteLoop','funSpinCharacter','funFovPulse','funCameraShake',
    'funDisco','funConfettiAura','funFreezeEnemies','funMagnetAura',
    'funOrbitEnemies','funKnifeAura','funDamageAura','funHueCycle','funFlatWorld',
    'gunModifierEnabled',
    'acBypass', 'acEspBypass', 'acScreenshotGuard', 'acDomCloak',
    'acKickBypass', 'acCloseGuard', 'acAntiTamper', 'acPacketSanitizer'
  ]);
  let binds = {};
  try {
    const stored = JSON.parse(localStorage.getItem(BIND_KEY) ||
      localStorage.getItem(LEGACY_BIND_KEY) || '{}');
    if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
      for (const [key, code] of Object.entries(stored)) {
        if (bindable.has(key) && typeof code === 'string' && /^([A-Za-z0-9]+)$/.test(code) && code.length < 30 && code !== 'ShiftRight') binds[key] = code;
      }
    }
  } catch {}
  const saveBinds = () => { try { localStorage.setItem(BIND_KEY, JSON.stringify(binds)); } catch {} };
  let awaitingBind = null;
  const keyName = code => {
    if (!code) return '---';
    if (/^Key[A-Z]$/.test(code)) return code.slice(3);
    if (/^Digit[0-9]$/.test(code)) return code.slice(5);
    return ({Space:'SPACE',ShiftLeft:'L SHIFT',ControlLeft:'L CTRL',ControlRight:'R CTRL',
      AltLeft:'L ALT',AltRight:'R ALT',Mouse0:'MOUSE1',ArrowUp:'UP',ArrowDown:'DOWN',
      ArrowLeft:'LEFT',ArrowRight:'RIGHT'})[code] || code.replace(/^(Numpad)/,'NUM ' ).toUpperCase();
  };
  const refreshBindButtons = () => {
    if (!page) return;
    page.querySelectorAll('[data-bind-key]').forEach(button => {
      const key = button.dataset.bindKey;
      const listening = awaitingBind?.key === key;
      button.classList.toggle('listening', listening);
      button.textContent = listening ? 'PRESS KEY' : keyName(binds[key]);
      button.title = listening ? 'Press a key to bind, or ESC to clear / cancel' :
        ('Bind ' + key + '. ESC removes the current bind.');
    });
  };
  function bindButton(key, isHeader = false) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'amnesis-bind' + (isHeader ? ' bind-header' : '');
    button.dataset.bindKey = key;
    button.setAttribute('aria-label', 'Set keybind for ' + key);
    button.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      awaitingBind = {key};
      refreshBindButtons();
      button.focus();
    });
    return button;
  }
  // Install before game/menu key listeners. Never toggle while menu is open.
  window.addEventListener('keydown', e => {
    if (!e.isTrusted) return;
    if (awaitingBind) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      const key = awaitingBind.key;
      awaitingBind = null;
      if (e.code === 'Escape') delete binds[key];
      else if (e.code && e.code !== 'ShiftRight' && !/^(Meta|OS)/.test(e.code)) {
        // One key controls one module; rebinding removes an old assignment.
        for (const name of Object.keys(binds)) if (binds[name] === e.code) delete binds[name];
        binds[key] = e.code;
      }
      saveBinds(); refreshBindButtons();
      return;
    }
    if (e.repeat || uiOpen || e.code === 'ShiftRight' || e.code === 'Escape' ||
        e.ctrlKey || e.altKey || e.metaKey ||
        /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') ||
        document.activeElement?.isContentEditable) return;
    const key = Object.keys(binds).find(name => binds[name] === e.code && bindable.has(name));
    if (!key) return;
    cfg[key] = !cfg[key];
    save();
    if (page) {
      page.querySelectorAll('input[data-setting-key]').forEach(input => {
        if (input.dataset.settingKey === key) input.checked = !!cfg[key];
      });
    }
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);


  // Console key handling runs in the capture phase *before* the GUI/console
  // suppression listener so Enter/Escape/history keys reach the console while
  // ordinary characters still stay out of the game.
  window.addEventListener('keydown', e => {
    if (e.code === 'Backquote' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
      const active = document.activeElement;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(active?.tagName || '') ||
        !!active?.isContentEditable;
      if (cfg.consoleEnabled && !uiOpen && (!typing || isConsoleInput(active))) {
        e.preventDefault();
        e.stopImmediatePropagation();
        toggleConsole();
        return;
      }
    }
    if (!consoleState.open) return;
    if (!isConsoleInput(e.target) && !isConsoleInput(document.activeElement)) return;
    if (e.key === 'Enter') {
      e.preventDefault(); e.stopImmediatePropagation();
      const value = consoleInputEl ? consoleInputEl.value : '';
      if (consoleInputEl) consoleInputEl.value = '';
      runConsoleCommand(value);
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeConsole(); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); e.stopImmediatePropagation(); navigateConsoleHistory(-1); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); e.stopImmediatePropagation(); navigateConsoleHistory(1); return; }
    // Ordinary character: let it type, but keep it away from the game.
    e.stopImmediatePropagation();
  }, true);

  if (!tabs.includes(cfg.tab)) cfg.tab = 'Visuals';

  // Range/color inputs can emit dozens of events per second. Coalesce their
  // storage writes, then force the final value out when the page is left.
  let saveTimer = 0;
  const writeConfig = () => {
    saveTimer = 0;
    try {
      localStorage.setItem(KEY, JSON.stringify(cfg));
    } catch {}
  };
  const save = () => {
    if (!saveTimer) saveTimer = setTimeout(writeConfig, 120);
  };
  const flushSave = () => {
    if (!saveTimer) return;
    clearTimeout(saveTimer);
    writeConfig();
  };

  const configKeys = Object.keys(defaults).filter(key =>
    !['x','y','tab','compact'].includes(key)
  );

  const configEnums = {
    tab: tabs, strafeMode: ['wasd','legit','rage'], fakeLagMode: ['always','move','random'],
    legitAimMode: ['always','fire'], legitAimBone: ['head','chest','nearest'],
    legitPriority: ['crosshair','distance','health'],
    funEmote: ['flashed','flashed_crouch','knife_swing','knife_stab',
      'throw_underhand','throw_overhand','plant_crouch','death_chest_a',
      'death_gut_a','breathing'],
    funMapPreset: ['flat','arena','sky','parkour','pillars','custom'],
    gunEditorWeapon: SKIN_FIREARM_IDS,
    legitWeaponFilter: ['all','pistols','rifles','snipers'],
    ragePriority: ['crosshair','distance','health','damage'],
    skinCurrentMode: ['native','default'], skinEditorTarget: ['knife','global','profile'],
    skinKnifeModel: ['native','default',...SKIN_KNIFE_MODELS],
    skinGloveModel: ['native','default',...SKIN_GLOVE_MODELS],
    skinKnifeFinish: ['native','crimson','emerald','sapphire','gold','carbon',
      'fade','neon','ice','obsidian','tiger','damascus','digital','galaxy',
      'toxic','lava','arctic','sunset','ruby','amethyst','cobalt','jade',
      'pearl','holographic','circuit','woodland','desert','ocean','bloodmoon',
      'monochrome','lightning','graffiti','checker','rainbow','custom'],
    skinWeaponFinish: ['native','crimson','emerald','sapphire','gold','carbon',
      'fade','neon','ice','obsidian','tiger','damascus','digital','galaxy',
      'toxic','lava','arctic','sunset','ruby','amethyst','cobalt','jade',
      'pearl','holographic','circuit','woodland','desert','ocean','bloodmoon',
      'monochrome','lightning','graffiti','checker','rainbow','custom'],
    skinProfileWeapon: SKIN_FIREARM_IDS,
    skinProfileFinish: ['native','crimson','emerald','sapphire','gold','carbon',
      'fade','neon','ice','obsidian','tiger','damascus','digital','galaxy',
      'toxic','lava','arctic','sunset','ruby','amethyst','cobalt','jade',
      'pearl','holographic','circuit','woodland','desert','ocean','bloodmoon',
      'monochrome','lightning','graffiti','checker','rainbow','custom'],
    aaBase: ['target','view'], aaYawMode: ['backward','forward','spin'],
    aaPitch: ['down','up','level','view'], aaJitter: ['off','center','offset','three','random'],
    aaDesync: ['off','static','alternate','sway'], worldMode: ['day','night'], worldFogMode: ['distance','exponential'],
    autoBuyPreset: ['off','full','rifle','smg','sniper','pistol','armor'],
    sessionStatsScope: ['page','match','round'], uiColumns: ['auto','1','2','3']
  };
  const configRanges = {
    silentFov:[20,500], legitAimFov:[0.5,30], legitSmooth:[1,30],
    legitMaxSpeed:[30,720], legitAimMaxDistance:[10,300],
    legitDeadzoneFov:[0,5], legitHumanizeAmount:[0,2], legitRcsPercent:[0,100],
    legitSwitchTolerance:[0,25],
    triggerDelayMs:[0,500], legitReactionMs:[0,1000],
    triggerRadius:[2,40], autoReloadThreshold:[0,15],
    superBhopSpeedPercent:[100,500],
    strafeSpeedPercent:[50,1000], rageSpeedPercent:[50,1000],
    thirdDistance:[.02,5], fakeLagLimit:[0,400], rageFov:[1,180],
    aaYawOffset:[-180,180], aaSpinSpeed:[-360,360], aaJitterRange:[0,180],
    aaInterval:[40,1000], aaDesyncAmount:[0,60], hitsoundVolume:[0,100],
    silentCircleOpacity:[10,100], silentCircleWidth:[0.5,5],
    crosshairSize:[2,30], crosshairGap:[0,20], crosshairWidth:[1,6],
    crosshairDotSize:[1,6], cameraFov:[60,130],
    vignetteOpacity:[0,100], saturationPercent:[0,300],
    boxFillOpacity:[1,50], headDotSize:[1,8], rainbowSpeed:[10,200],
    hitmarkerSize:[2,40],hitmarkerDuration:[50,2000],hitmarkerGap:[0,20],
    espMaxDistance:[0,300], espOpacity:[10,100], espFontSize:[8,24], boxThickness:[0.5,6],
    espHighlightStrength:[0,30], espHighlightOpacity:[10,100],
    espHighlightPulseSpeed:[0.2,10],
    radarRange:[10,200], radarSize:[80,220],
    espLineWidth:[0.5,6], espJointSize:[0,6], arrowRadiusPercent:[25,90], arrowSize:[8,30],
    groundSpeedPercent:[100,300], crouchSpeedPercent:[100,300],
    jumpBoostPercent:[100,300], gravityPercent:[0,100], airBrakeStrength:[10,100],
    ladderSpeedPercent:[100,300], airAccelPercent:[100,300],
    maxFallSpeed:[2,30], landCrouchTime:[50,1000],
    quickStopStrength:[10,100], movementSpeedCapPercent:[25,300],
    lagSpikeDuration:[100,5000], lagSpikeInterval:[500,20000],
    lagSpikeRoundDuration:[100,5000],
    vmArmOpacity:[0,100], vmWeaponOpacity:[0,100], vmTintStrength:[0,100], vmArmBrightness:[0,300],
    vmFov:[54,80], vmOffsetX:[-3,3], vmOffsetY:[-3,3], vmOffsetZ:[-3,3],
    vmPitch:[-30,30], vmYaw:[-30,30], vmRoll:[-45,45],
    vmBobPercent:[0,200], vmSwayPercent:[0,200],
    skinTextureRepeatX:[0.1,5], skinTextureRepeatY:[0.1,5],
    skinTextureOffsetX:[-1,1], skinTextureOffsetY:[-1,1],
    skinTextureRotation:[-180,180],
    skinScrollSpeedX:[-2,2], skinScrollSpeedY:[-2,2],
    skinRoughness:[0,100], skinMetalness:[0,100], skinGlowStrength:[0,300],
    funEmoteDuration:[0.5,10],funSpinSpeed:[-720,720],
    funHeadScale:[0.5,5],funBodyScale:[0.3,4],
    funFovAmount:[1,60],funFovSpeed:[0.2,10],funShakeIntensity:[0,16],
    funMagnetStrength:[1,30],funOrbitRadius:[1,15],funOrbitSpeed:[-360,360],
    funKnifeAuraRange:[1,3],funDamageAuraRange:[1,50],
    funDamageAuraDamage:[1,500],funDamageAuraRate:[50,2000],
    funHueSpeed:[10,360],funEnemyHeadScale:[0.5,5],funEnemyScale:[0.3,4],
    funEnemyBouncePower:[2,20],funEnemyBounceInterval:[200,3000],
    funFlatGroundY:[-50,100],funFlatPlateSize:[100,1000],
    gunEditorX:[-5,5],gunEditorY:[-5,5],gunEditorZ:[-5,5],
    gunEditorDamage:[0,1000],gunEditorSpread:[0,500],gunEditorRecoil:[0,500],
    gunEditorFireRate:[10,1000],gunEditorPenetration:[0,1000],
    rageDamagePercent:[10,500], rageMinDamage:[1,200], rageBodyHp:[1,100],
    ragePredictionMs:[0,400],
    uiOpacity:[40,100], fullbrightStrength:[100,250], worldNightStrength:[0,100], worldRainIntensity:[0,100], worldRainSpeed:[10,100], worldRainOpacity:[10,100],
    worldFogDensity:[0,100], worldFogNear:[0,250], worldFogFar:[10,500],
    motionBlurStrength:[0,100], gradeSaturation:[0,300], gradeContrast:[50,200],
    gradeVignette:[0,100], bloomStrength:[0,100],
    autoBuyFlash:[0,4], autoBuyHE:[0,4], autoBuySmoke:[0,4]
  };

  function parseConfig(text) {
    const data = JSON.parse(text.replace(/^\uFEFF/, ''));
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Config must contain a settings object.');
    if (data.format !== undefined && !['amnesis','silly-v2'].includes(data.format)) throw Error('Unsupported config format.');
    if (data.version !== undefined && ['amnesis','silly-v2'].includes(data.format) && data.version !== 1) throw Error('Unsupported config version.');
    const settings = data.settings ?? data;
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) throw Error('Missing settings object.');
    const result = {};
    for (const key of configKeys) {
      if (!Object.prototype.hasOwnProperty.call(settings, key)) continue;
      const value = settings[key];
      if (key === 'x' || key === 'y') {
        if (value !== null && (typeof value !== 'number' || !Number.isFinite(value))) throw Error('Invalid ' + key);
      } else if (typeof value !== typeof defaults[key]) throw Error('Invalid type for ' + key);
      if (['skinWeaponProfiles','gunModifierProfiles'].includes(key)&&Array.isArray(value))
        throw Error('Invalid weapon profiles.');
      if (typeof value === 'number' && !Number.isFinite(value)) throw Error('Invalid number for ' + key);
      if (configEnums[key] && !configEnums[key].includes(value)) throw Error('Invalid option for ' + key);
      if (colorKeys.has(key) &&
          !/^#[0-9a-f]{6}$/i.test(value)) throw Error('Invalid color for ' + key);
      if (configRanges[key] && (value < configRanges[key][0] || value > configRanges[key][1])) throw Error('Out-of-range value for ' + key);
      result[key] = value;
    }
    if (!Object.keys(result).length) throw Error('No recognized settings found.');
    return result;
  }

  function exportConfig() {
    const settings = Object.fromEntries(configKeys.map(key => [key, cfg[key]]));
    const blob = new Blob([JSON.stringify({format:'amnesis', version:1, settings}, null, 2)], {type:'application/json'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'AMNESIS.cfg';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function configControls() {
    const panel = section('Configs', 'Import or export module settings and colors as a .cfg file. Imports apply immediately. Missing settings keep their current values.');
    const message = elem('p', 'note');
    message.setAttribute('role', 'status');
    const exportButton = elem('button', 'action', 'Export .cfg');
    exportButton.onclick = exportConfig;
    const importButton = elem('button', 'action', 'Import .cfg');
    const picker = elem('input');
    picker.type = 'file';
    picker.accept = '.cfg,application/json';
    picker.hidden = true;
    importButton.onclick = () => picker.click();
    picker.onchange = async () => {
      const file = picker.files?.[0];
      if (!file) return;
      try {
        if (file.size > 128 * 1024) throw Error('Config exceeds 128 KB.');
        const settings = parseConfig(await file.text());
        Object.assign(cfg, settings);
        save();
        box.style.setProperty('--accent', cfg.accent);
        renderNav();
        renderPage();
        const notice = elem('p', 'note', 'Imported ' + file.name + ' (' + Object.keys(settings).length + ' settings).');
        notice.setAttribute('role', 'status');
        page.prepend(notice);
      } catch (error) {
        message.textContent = 'Import failed: ' + error.message;
      } finally { picker.value = ''; }
    };
    panel.append(exportButton, importButton, picker, message);
  }

  // Artemis-compatible player_state transport. Local physics stays untouched.
  const fakeNet = new WeakMap();
  let lagSpikeUntil=0,nextLagSpikeAt=0,lagSpikeWasEnabled=false;
  let lagRoundGame=null,lagRoundNumber=null,lagRoundState='';

  function updateLagSpikeSchedule(g) {
    if(!cfg.lagSpike&&!cfg.lagSpikeRoundStart){
      lagSpikeWasEnabled=false;nextLagSpikeAt=0;
      lagRoundGame=null;lagRoundNumber=null;lagRoundState='';
      return;
    }
    const now=performance.now();
    if (cfg.lagSpike) {
      if (!lagSpikeWasEnabled) {nextLagSpikeAt=now;lagSpikeWasEnabled=true;}
      if (now>=nextLagSpikeAt) {
        lagSpikeUntil=Math.max(lagSpikeUntil,now+
          Math.max(100,Math.min(5000,Number(cfg.lagSpikeDuration)||800)));
        nextLagSpikeAt=now+
          Math.max(500,Math.min(20000,Number(cfg.lagSpikeInterval)||5000));
      }
    } else {
      lagSpikeWasEnabled=false;nextLagSpikeAt=0;
    }
    const round=g?.modeCtl?.roundNum??null;
    const state=g?.modeCtl?.state||'';
    if (g!==lagRoundGame) {
      lagRoundGame=g;lagRoundNumber=round;lagRoundState=state;
    } else {
      const started=state==='live'&&(lagRoundState==='freeze'||
        (round!==null&&round!==lagRoundNumber));
      if (cfg.lagSpikeRoundStart&&started) {
        lagSpikeUntil=Math.max(lagSpikeUntil,now+
          Math.max(100,Math.min(5000,Number(cfg.lagSpikeRoundDuration)||1200)));
      }
      lagRoundNumber=round;lagRoundState=state;
    }
  }
  const fakeSnapshotKeys = ['x', 'y', 'z', 'yaw', 'pitch', 'crouch', 'crouching', 'onGround'];
  const snapshotState = state => Object.fromEntries(
    fakeSnapshotKeys.filter(key => key in state).map(key => [key, state[key]])
  );
  const nativeSocketSend = window.WebSocket?.prototype.send;
  if (nativeSocketSend) {
    window.WebSocket.prototype.send = function(data) {
      if (typeof data !== 'string') return nativeSocketSend.call(this, data);
      let packet;
      try { packet = JSON.parse(data); } catch { return nativeSocketSend.call(this, data); }
      if (packet?.type !== 'player_state' || !packet.state ||
          !['x', 'y', 'z'].every(key => Number.isFinite(packet.state[key]))) {
        return nativeSocketSend.call(this, data);
      }
      let net = fakeNet.get(this);
      if (!net) {
        net = { freeze: null, lag: null, spike: null, last: null, at: 0, interval: 0, mode: '' };
        fakeNet.set(this, net);
      }
      const state = packet.state;
      const now = performance.now();
      const rawLimit = Number(cfg.fakeLagLimit);
      const limit = Number.isFinite(rawLimit) ? Math.max(0, Math.min(400, rawLimit)) : 120;
      const mode = ['always', 'move', 'random'].includes(cfg.fakeLagMode) ? cfg.fakeLagMode : 'always';
      const active = state.alive !== false && window.game?.player?.alive !== false;
      const moved = net.last && Math.hypot(state.x-net.last.x, state.z-net.last.z) > 0.015;
      const moving = Math.hypot(Number(state.vx)||0, Number(state.vz)||0) > 0.5 || moved;
      const teleported = net.last && Math.hypot(state.x-net.last.x, state.y-net.last.y, state.z-net.last.z) > 5;
      net.last = { x: state.x, y: state.y, z: state.z };
      if (!active || teleported) { net.freeze = null; net.lag = null; }
      if (!cfg.fakeFreeze || !active) net.freeze = null;
      if (!cfg.fakeLag || !active || (mode === 'move' && !moving)) net.lag = null;
      const spikeActive=active&&now<lagSpikeUntil;
      if (!spikeActive) net.spike=null;
      let snap = null;
      if (cfg.fakeFreeze && active) {
        if (!net.freeze) net.freeze = snapshotState(state);
        snap = net.freeze;
        net.lag = null;
        net.spike = null;
      } else if (spikeActive) {
        if (!net.spike) net.spike=snapshotState(state);
        snap=net.spike;net.lag=null;
      } else if (cfg.fakeLag && active && limit > 0 && (mode !== 'move' || moving)) {
        if (!net.lag || now-net.at >= net.interval || net.mode !== mode || net.limit !== limit) {
          net.lag = snapshotState(state);
          net.at = now;
          net.interval = mode === 'random' ? Math.max(0, limit+(Math.random()*2-1)*Math.min(80,limit*0.25)) : limit;
          net.limit = limit;
          net.mode = mode;
        }
        snap = net.lag;
      }
      if (!snap) return nativeSocketSend.call(this, data);
      const reported = { ...state, ...snap, vx: 0, vy: 0, vz: 0, walking: false };
      // Preserve any live anti-aim angles already applied by the multiplayer client.
      if (cfg.antiAim) { reported.yaw = state.yaw; reported.pitch = state.pitch; }
      // Rage bot: mirror the snapped view angles the server will validate the
      // shot against, even if the game serializes state before weapons update.
      if (cfg.rageOnline && cfg.rageSnapAim && rageAimSnapshot &&
          performance.now() - rageAimSnapshot.at < 350) {
        reported.yaw = rageAimSnapshot.yaw;
        reported.pitch = rageAimSnapshot.pitch;
      }
      return nativeSocketSend.call(this, JSON.stringify({ ...packet, state: reported }));
    };
  }

  // =====================================================
  // AC BYPASS
  // =====================================================
  // Client-side evasion layer. Hooks are installed once at document-start so
  // the game's own listeners see them as native; each module checks its config
  // flag live, so toggling never requires a reload.
  const acProtectedCanvases = new WeakSet();
  const acCloakedNodes = new WeakSet();
  const acMaskedFunctions = new WeakSet();
  const acBlankCache = new Map();
  const acStats = {kicks:0, closes:0, captures:0, last:''};
  let acGuiHost = null;
  let acHidden = false;
  // Only a server kick may block a socket close. Blocking every close that
  // happens to mention "left"/"timeout" strands the client in a dead match.
  let acKickedAt = 0;
  let rageAimSnapshot = null;

  const acEspOn = () => !!(cfg.acBypass || cfg.acEspBypass);
  const acKickOn = () => !!(cfg.acBypass || cfg.acKickBypass);
  const acCloakOn = () => !!(cfg.acBypass || cfg.acDomCloak);
  const acTamperOn = () => !!(cfg.acBypass || cfg.acAntiTamper);
  const acGuardOn = () => !!(cfg.acBypass || cfg.acScreenshotGuard);
  const acSanitizeOn = () => !!(cfg.acBypass || cfg.acPacketSanitizer);

  const acMask = fn => {
    if (typeof fn === 'function') acMaskedFunctions.add(fn);
    return fn;
  };
  // Tag the hooks installed earlier in this file so Anti-Tamper covers them.
  try { acMaskedFunctions.add(RegExp.prototype.test); } catch {}
  const acProtectCanvas = canvas => {
    if (canvas && typeof canvas.getContext === 'function') acProtectedCanvases.add(canvas);
    return canvas;
  };
  const acCloakNode = node => {
    if (node && node.nodeType === 1) acCloakedNodes.add(node);
    return node;
  };
  // The cloak must never reallocate or de-live a NodeList unless one of our
  // own nodes is actually inside it. querySelectorAll/getElementsByTagName are
  // called by the game's own UI code every frame, and returning a static copy
  // (or allocating a spread on every call) showed up as visible stutter.
  const acFilterNodes = list => {
    try {
      const length = list?.length;
      if (!length) return list;
      let cloaked = false;
      for (let index = 0; index < length; index++) {
        if (acCloakedNodes.has(list[index])) { cloaked = true; break; }
      }
      if (!cloaked) return list;
      const filtered = [];
      for (let index = 0; index < length; index++) {
        const node = list[index];
        if (!acCloakedNodes.has(node)) filtered.push(node);
      }
      filtered.item = index => filtered[index] ?? null;
      return filtered;
    } catch { return list; }
  };

  const acNativeToDataURL = HTMLCanvasElement.prototype.toDataURL;
  const acNativeToBlob = HTMLCanvasElement.prototype.toBlob;
  const acNativeGetImageData = CanvasRenderingContext2D.prototype.getImageData;
  const acNativeDrawImage = CanvasRenderingContext2D.prototype.drawImage;
  const acNativeDocQS = Document.prototype.querySelector;
  const acNativeDocQSA = Document.prototype.querySelectorAll;
  const acNativeDocByTag = Document.prototype.getElementsByTagName;
  const acNativeElementsFromPoint = Document.prototype.elementsFromPoint;
  const acNativeFuncToString = Function.prototype.toString;

  function acBlankCanvasURL(width, height) {
    const w = Math.max(1, Math.min(16384, Math.floor(Number(width) || 1)));
    const h = Math.max(1, Math.min(16384, Math.floor(Number(height) || 1)));
    const key = w + 'x' + h;
    let url = acBlankCache.get(key);
    if (url) return url;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    url = acNativeToDataURL.call(canvas);
    acBlankCache.set(key, url);
    return url;
  }

  // Screenshots / canvas mirrors of the ESP overlay come back empty.
  HTMLCanvasElement.prototype.toDataURL = acMask(function (...args) {
    if (acEspOn() && acProtectedCanvases.has(this)) {
      acStats.captures++;
      return acBlankCanvasURL(this.width, this.height);
    }
    return acNativeToDataURL.apply(this, args);
  });
  HTMLCanvasElement.prototype.toBlob = acMask(function (callback, type, quality) {
    if (acEspOn() && acProtectedCanvases.has(this)) {
      acStats.captures++;
      const blank = document.createElement('canvas');
      blank.width = Math.max(1, this.width || 1);
      blank.height = Math.max(1, this.height || 1);
      return acNativeToBlob.call(blank, callback, type, quality);
    }
    return acNativeToBlob.call(this, callback, type, quality);
  });
  CanvasRenderingContext2D.prototype.getImageData = acMask(function (...args) {
    const data = acNativeGetImageData.apply(this, args);
    try {
      if (acEspOn() && acProtectedCanvases.has(this.canvas)) {
        acStats.captures++;
        data.data.fill(0);
      }
    } catch {}
    return data;
  });
  CanvasRenderingContext2D.prototype.drawImage = acMask(function (source, ...args) {
    if (acEspOn() && acProtectedCanvases.has(source)) {
      acStats.captures++;
      return;
    }
    return acNativeDrawImage.call(this, source, ...args);
  });

  // Hide the overlay + menu from DOM enumeration while still rendering them.
  Document.prototype.querySelector = acMask(function (selector) {
    const found = acNativeDocQS.call(this, selector);
    return acCloakOn() && found && acCloakedNodes.has(found) ? null : found;
  });
  Document.prototype.querySelectorAll = acMask(function (selector) {
    const found = acNativeDocQSA.call(this, selector);
    return acCloakOn() ? acFilterNodes(found) : found;
  });
  Document.prototype.getElementsByTagName = acMask(function (tag) {
    const found = acNativeDocByTag.call(this, tag);
    return acCloakOn() ? acFilterNodes(found) : found;
  });
  if (typeof acNativeElementsFromPoint === 'function') {
    Document.prototype.elementsFromPoint = acMask(function (...args) {
      const found = acNativeElementsFromPoint.apply(this, args);
      return acCloakOn() ? acFilterNodes(found) : found;
    });
  }

  // Native-looking toString for every function this script replaces.
  Function.prototype.toString = acMask(function () {
    if (acTamperOn() && acMaskedFunctions.has(this)) {
      return 'function ' + (typeof this.name === 'string' && this.name ? this.name : '') +
        '() { [native code] }';
    }
    return acNativeFuncToString.call(this);
  });

  // Kick / ban packet suppression. The listener is attached inside the
  // constructor, so it always runs before the game's own message handlers.
  const acNativeWebSocket = window.WebSocket;
  if (typeof acNativeWebSocket === 'function') {
    const acKickPattern = () => {
      try {
        return new RegExp(String(cfg.acKickPattern || defaults.acKickPattern), 'i');
      } catch { return /kick|kicked|ban|banned|disconnect|anticheat|violation|cheat|suspend|blocked/i; }
    };
    const acIsKickPacket = text => {
      if (!text || text.length > 16384) return false;
      try {
        const packet = JSON.parse(text);
        const type = String(packet?.type ?? packet?.op ?? packet?.action ?? '');
        if (/^(?:player_state|state|input|ping|pong|heartbeat|frame|snapshot|chat|voice)$/i.test(type))
          return false;
        if (/kick|ban|disconnect|anticheat|violation|suspend|block/i.test(type)) return true;
        if (packet?.reason && /kick|ban|anticheat|violation|cheat|suspend/i.test(String(packet.reason)))
          return true;
        if (packet?.banned === true || packet?.kicked === true) return true;
      } catch {}
      return acKickPattern().test(text);
    };
    function ACWebSocket(...args) {
      const socket = new acNativeWebSocket(...args);
      try {
        socket.addEventListener('message', event => {
          if (!acKickOn() || typeof event.data !== 'string') return;
          if (!acIsKickPacket(event.data)) return;
          acStats.kicks++;
          acStats.last = event.data.slice(0, 160);
          event.stopImmediatePropagation();
          if (typeof event.preventDefault === 'function') event.preventDefault();
        }, true);
      } catch {}
      return socket;
    }
    ACWebSocket.prototype = acNativeWebSocket.prototype;
    Object.setPrototypeOf(ACWebSocket, acNativeWebSocket);
    acMask(ACWebSocket);
    try { window.WebSocket = ACWebSocket; } catch {}

    const acNativeClose = acNativeWebSocket.prototype.close;
    if (typeof acNativeClose === 'function') {
      acNativeWebSocket.prototype.close = acMask(function (...args) {
        if (cfg.acCloseGuard && performance.now() - acKickedAt < 2500) {
          const reason = String(args[1] ?? '');
          if (reason && acKickPattern().test(reason)) {
            acStats.closes++; return;
          }
        }
        return acNativeClose.apply(this, args);
      });
    }
  }

  // The live protocol is binary, so packet-type filtering has to happen on the
  // decoded object after the client parses it. KICKED is 0x6f and REFUSED is
  // 0x74 in the server message table.
  const acHookedOnline = new WeakSet();
  function ensureAcOnlineHook() {
    const online = window.game?.online;
    if (!online || typeof online._in !== 'function') return;
    if (acHookedOnline.has(online) || online._in.__amnesisAc) return;
    acHookedOnline.add(online);
    const nativeIn = online._in;
    const wrapper = function (msg) {
      try {
        if (acKickOn() && msg && typeof msg === 'object') {
          const type = Number(msg.t);
          if (type === 0x6f || type === 0x74) {
            acStats.kicks++;
            acStats.last = (type === 0x6f ? 'kicked: ' : 'refused: ') +
              String(msg.reason ?? msg.code ?? '').slice(0, 140);
            return;
          }
        }
      } catch {}
      return nativeIn.call(this, msg);
    };
    Object.defineProperty(wrapper, '__amnesisAc', { value: true });
    try { online._in = wrapper; } catch {}
  }

  // Outgoing packet sanitizer: clamps aim angles and strips suspicious keys.
  if (window.WebSocket?.prototype?.send) {
    const acSendInner = window.WebSocket.prototype.send;
    acMaskedFunctions.add(acSendInner);
    window.WebSocket.prototype.send = acMask(function (data) {
      if (typeof data === 'string' &&
          cfg.rageOnline && cfg.rageSnapAim && rageAimSnapshot &&
          performance.now() - rageAimSnapshot.at < 200) {
        try {
          const packet = JSON.parse(data);
          const type = String(packet?.type ?? packet?.op ?? packet?.action ?? '');
          if (/shoot|fire|shot|attack|bullet|hit/i.test(type)) {
            if ('yaw' in packet) packet.yaw = rageAimSnapshot.yaw;
            if ('pitch' in packet) packet.pitch = rageAimSnapshot.pitch;
            if (packet.aim && typeof packet.aim === 'object') {
              packet.aim.yaw = rageAimSnapshot.yaw;
              packet.aim.pitch = rageAimSnapshot.pitch;
            }
            data = JSON.stringify(packet);
          }
        } catch {}
      }
      if (acSanitizeOn() && typeof data === 'string') {
        try {
          const packet = JSON.parse(data);
          const state = packet?.state;
          if (state && typeof state === 'object') {
            if (Number.isFinite(state.pitch))
              state.pitch = Math.max(-89, Math.min(89, state.pitch));
            for (const key of Object.keys(state))
              if (/^(?:cheat|hack|bypass|ac[A-Z_]|anticheat)/i.test(key)) delete state[key];
            data = JSON.stringify(packet);
          }
        } catch {}
      }
      return acSendInner.call(this, data);
    });
  }

  function acApplyVisibility() {
    const hide = acGuardOn() && (acHidden || document.visibilityState === 'hidden');
    if (overlay) overlay.style.visibility = hide ? 'hidden' : '';
    if (acGuiHost) acGuiHost.style.visibility = hide ? 'hidden' : '';
  }
  window.addEventListener('blur', () => { acHidden = true; acApplyVisibility(); });
  window.addEventListener('focus', () => { acHidden = false; acApplyVisibility(); });
  document.addEventListener('visibilitychange', acApplyVisibility);
  window.addEventListener('keydown', e => {
    if (e.code !== 'PrintScreen') return;
    acHidden = true; acApplyVisibility();
    setTimeout(() => { acHidden = false; acApplyVisibility(); }, 700);
  }, true);

  const norm = s => String(s || '').toLowerCase().trim().replace(/^weapon_/, '');
  const titlecase = s => String(s || '').replace(/[_-]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

  const knifeRE = /knife|bayonet|karambit|dagger|falchion|bowie|huntsman|navaja|nomad|paracord|skeleton|stiletto|survival|talon|ursus|kukri/i;
  const isKnife = s => knifeRE.test(norm(s));
  let uiOpen = false;
  let root, box, nav, page, pageBody, sectionList, contextPanel, menuSearch;
  let lockEl, hadLock = false, drag = null;
  const activeSectionByTab=new Map();

  // Unofficial local console state (toggled from Misc, opened with ~).
  const consoleState = {
    open:false, noclip:false, god:false, noclipSpeed:14,
    history:[], histIndex:-1
  };
  let consoleEl=null, consoleLogEl=null, consoleInputEl=null;
  // Runtime references for the visual / economy modules.
  const noclipState={player:null,pos:null};
  const gradeOriginals=new WeakMap();
  const gradeApplyKeys=new WeakMap();
  const bloomState=new WeakMap();
  const bloomApplyKeys=new WeakMap();
  const motionPostHooks=new WeakSet();
  let motionCanvas=null, motionCtx=null;
  let motionBoundsCanvas=null,motionBounds=null,motionBoundsAt=0,motionBoundsKey='';
  let economyHudEl=null;
  let economyHudNext=0,economyHudSignature='';
  const INV_KEY='clutcher_inv_v1';
  const VIRTUAL_CREDITS=999999999;
  let creditsVirtualized=false, creditsStorageOriginals=null;

  // =====================================================
  // HITSOUNDS: custom local audio on confirmed kills
  // =====================================================
  let hitsoundURL = null;
  let hitsoundName = '';
  const hitsoundPlayers = new Set();
  const sessionStats = {kills:0, damage:0};
  const hitmarkerState={started:0,until:0};
  let pendingInspect = null;

  function playHitsound() {
    if (!cfg.hitsounds || !hitsoundURL) return;
    const audio = new Audio(hitsoundURL);
    audio.volume = Math.max(0, Math.min(1, Number(cfg.hitsoundVolume) / 100));
    hitsoundPlayers.add(audio);
    const cleanup = () => hitsoundPlayers.delete(audio);
    audio.addEventListener('ended', cleanup, {once:true});
    audio.addEventListener('error', cleanup, {once:true});
    audio.play().catch(cleanup);
  }

  function hitsoundDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('SillyV2Hitsounds', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('audio');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function storeHitsound(file) {
    const db = await hitsoundDatabase();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction('audio', 'readwrite');
        tx.objectStore('audio').put({blob:file, name:file.name}, 'selected');
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  }

  async function loadHitsound() {
    try {
      const db = await hitsoundDatabase();
      let item;
      try {
        item = await new Promise((resolve, reject) => {
          const tx = db.transaction('audio', 'readonly');
          const req = tx.objectStore('audio').get('selected');
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
      } finally { db.close(); }
      if (item?.blob) setHitsound(item.blob, item.name);
    } catch (error) { console.warn('[Hitsounds] Could not restore audio:', error); }
  }

  function setHitsound(blob, name) {
    const previous = hitsoundURL;
    hitsoundURL = URL.createObjectURL(blob);
    hitsoundName = name || 'Custom audio';
    if (previous) URL.revokeObjectURL(previous);
  }

  function hitsoundControls() {
    const panel = section('Hitsounds', 'Play your own audio file whenever you kill an enemy.');
    check(panel, 'Enable Hitsounds', 'hitsounds');
    aaRange(panel, 'Volume', 'hitsoundVolume', 0, 100, 1, '%');
    const fileRow = elem('div', 'field');
    const filename = elem('span', '', hitsoundName || 'No audio selected');
    const picker = elem('input');
    picker.type = 'file';
    picker.accept = 'audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.opus';
    picker.hidden = true;
    const importButton = elem('button', 'action', 'Import audio');
    const previewButton = elem('button', 'action', 'Preview');
    const notice = elem('p', 'note');
    importButton.onclick = () => picker.click();
    picker.onchange = async () => {
      const file = picker.files?.[0];
      if (!file) return;
      try {
        if (file.size > 25 * 1024 * 1024) throw Error('Audio must be under 25 MB.');
        if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|flac|m4a|aac|opus)$/i.test(file.name))
          throw Error('Choose an audio file.');
        setHitsound(file, file.name);
        filename.textContent = hitsoundName;
        await storeHitsound(file);
        notice.textContent = 'Saved ' + file.name + ' for future visits.';
      } catch (error) { notice.textContent = 'Import: ' + error.message; }
      finally { picker.value = ''; }
    };
    previewButton.onclick = () => {
      if (!hitsoundURL) { notice.textContent = 'Import an audio file first.'; return; }
      const audio = new Audio(hitsoundURL);
      audio.volume = Math.max(0, Math.min(1, Number(cfg.hitsoundVolume) / 100));
      audio.play().catch(error => { notice.textContent = 'Preview failed: ' + error.message; });
    };
    fileRow.append(filename, importButton, previewButton, picker);
    panel.append(fileRow, notice);
  }

  loadHitsound().then(() => {
    if (cfg.tab === 'Misc' && page) renderPage();
  });

  // =====================================================
  // LOCAL VIEWMODEL CHAMS + WORLD VISUAL SETTINGS
  // =====================================================
  // Only traverse the local first-person viewmodel scene. Never alter
  // game.scene materials, enemy entities, or shared source materials.
  const vmOriginals = new Map();
  let vmTrackedScene = null;
  let vmActiveMeshCache=null;
  const vmSceneMeshes = new WeakMap();
  const vmMeshKinds = new WeakMap();
  const vmTintColors = new WeakMap();
  const worldOriginals = new WeakMap();
  const worldLightOriginals = new Map();
  const worldRendererOriginals = new Map();
  let worldActiveScene = null;
  let worldCachedScene=null,worldCacheAt=0;
  let worldCachedLights=[],worldCachedSkyMaterials=[];
  let worldApplyKey='',worldApplyAt=0;
  const clamp01 = value => Math.max(0, Math.min(1, Number(value) || 0));

  // Match actual viewmodel parts, rather than broad ancestor names like
  // "skin" (which also appears in weapon/skin hierarchies).
  const vmArmName = /(?:^|[^a-z])(?:arms?|hands?|gloves?|sleeves?|wrists?|fingers?|forearms?)(?:$|[^a-z])/i;
  const vmWeaponName = /(?:^|[^a-z])(?:weapon|gun|rifle|pistol|sniper|shotgun|smg|knife|blade|magazine|receiver|barrel|stock|scope|sight|slide|trigger|grip|silencer|suppressor|muzzle|bullet|shell|bolt|optic|ak47|m4a1|m4|awp|glock|usp|deagle|famas|galil|aug|sg553|mp5|mp7|mp9|ump|p90|nova|xm1014|m249|negev)(?:$|[^a-z])/i;

  function classifyViewMesh(mesh) {
    const material=mesh.material,userName=mesh.userData?.name;
    const cached=vmMeshKinds.get(mesh);
    if(cached&&cached.material===material&&cached.name===mesh.name&&
        cached.userName===userName)return cached.kind;
    const remember = kind => {
      vmMeshKinds.set(mesh,{material,name:mesh.name,userName,kind});
      return kind;
    };
    // A weapon's own mesh/material name wins over a generic named parent.
    // Without confident evidence of arms, leave it categorized as weapon:
    // when Weapon Chams is OFF it must never receive arm opacity.
    const own = [mesh.name, mesh.material?.name, mesh.userData?.name]
      .filter(v => typeof v === 'string').join(' ');
    if (vmWeaponName.test(own)) return remember('weapon');
    if (vmArmName.test(own)) return remember('arms');
    let node = mesh.parent;
    for (let depth = 0; node && depth < 7; node = node.parent, depth++) {
      const name = String(node.name || '');
      if (vmWeaponName.test(name)) return remember('weapon');
      if (vmArmName.test(name)) return remember('arms');
    }
    // Some viewmodel meshes use unnamed geometries, but arm skinned meshes
    // commonly expose an armature. Do not infer arms from generic "skin".
    const boneNames = mesh.skeleton?.bones?.map(b => b.name).join(' ') || '';
    if (vmWeaponName.test(boneNames)) return remember('weapon');
    if (vmArmName.test(boneNames)) return remember('arms');
    return remember('weapon');
  }

  function cachedViewmodelTint(color) {
    const Ctor = color?.constructor;
    if (typeof Ctor !== 'function') return null;
    let cached = vmTintColors.get(Ctor);
    if (!cached || cached.hex !== cfg.vmTint) {
      try { cached = {hex:cfg.vmTint, color:new Ctor(cfg.vmTint)}; }
      catch { return null; }
      vmTintColors.set(Ctor, cached);
    }
    return cached.color;
  }

  function cachedViewmodelMeshes(scene, g, now) {
    const gunRoot = g?.kx7?.rig?.gun;
    const currentRoot = g?.viewmodel?.current?.children?.[0];
    const cached = vmSceneMeshes.get(scene);
    if (cached && now - cached.at < 250 && cached.gunRoot === gunRoot &&
        cached.currentRoot === currentRoot) return cached;
    const meshes = [];
    scene.traverse?.(mesh => {
      if (mesh?.isMesh && mesh.material) meshes.push(mesh);
    });
    const state={at:now, gunRoot, currentRoot, meshes};
    vmSceneMeshes.set(scene,state);
    return state;
  }

  const knifeFinishImages=new Map();
  let customKnifeImage=null,customKnifeUrl='',customKnifeLoading=false;
  let customWeaponImage=null,customWeaponUrl='',customWeaponLoading=false;
  let uploadedKnifeTextureImage=null,uploadedKnifeTextureName='';
  let uploadedWeaponTextureImage=null,uploadedWeaponTextureName='';
  const uploadedWeaponProfileImages=new Map();
  let knifeTextureVersion=0;
  const MAX_BUILT_IN_FINISHES=12;

  function loadTextureFile(file,kind) {
    return new Promise((resolve,reject)=>{
      if (!file||file.size>16*1024*1024) return reject(Error('Image must be under 16 MB.'));
      if (!file.type.startsWith('image/')&&!/\.(png|jpe?g|webp)$/i.test(file.name))
        return reject(Error('Choose a PNG, JPG, or WebP image.'));
      const url=URL.createObjectURL(file),image=new Image();
      image.onload=()=>{
        URL.revokeObjectURL(url);
        if(kind==='knife'){uploadedKnifeTextureImage=image;uploadedKnifeTextureName=file.name;}
        else if(String(kind).startsWith('weapon:'))
          uploadedWeaponProfileImages.set(String(kind).slice(7),{image,name:file.name});
        else{uploadedWeaponTextureImage=image;uploadedWeaponTextureName=file.name;}
        knifeTextureVersion++;resolve(image);
      };
      image.onerror=()=>{URL.revokeObjectURL(url);reject(Error('Could not decode image.'));};
      image.src=url;
    });
  }

  function builtInKnifeFinish(name) {
    if (knifeFinishImages.has(name)) {
      const cached=knifeFinishImages.get(name);
      // Refresh insertion order so the generated canvases form a small LRU.
      knifeFinishImages.delete(name);knifeFinishImages.set(name,cached);
      return cached;
    }
    const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
    const c=canvas.getContext('2d');
    const gradients={
      crimson:['#170307','#7d0c1b','#ff334d'],emerald:['#02140d','#087846','#5dffb0'],
      sapphire:['#030b1d','#124fa5','#63bdff'],gold:['#241500','#a76b08','#ffe58a'],
      fade:['#ff58c8','#745cff','#48d9ff'],ice:['#dffaff','#6bdcff','#ffffff'],
      obsidian:['#020204','#171022','#5c2d78'],toxic:['#071400','#48c000','#d7ff32'],
      lava:['#120000','#d62b00','#ffd04d'],arctic:['#071728','#5dbfe8','#eaffff'],
      sunset:['#301047','#f23f74','#ffbd5b'],galaxy:['#050018','#391b70','#d458ff'],
      ruby:['#250006','#a00020','#ff6077'],amethyst:['#10001e','#7020a0','#db8cff'],
      cobalt:['#010d28','#144fbd','#72a8ff'],jade:['#001b13','#098661','#7affc5'],
      pearl:['#777b86','#fffdf2','#b5c7dd'],holographic:['#ff62b7','#67f5ff','#ceff70','#aa71ff'],
      ocean:['#001224','#006c8c','#55e7e0'],bloodmoon:['#080000','#6d0000','#ff3b21'],
      monochrome:['#050505','#777','#f5f5f5'],rainbow:['#ff3434','#ffdf38','#35f079','#34bfff','#984cff','#ff4fc5']
    };
    if (name==='carbon') {
      c.fillStyle='#111';c.fillRect(0,0,512,512);
      for(let y=0;y<512;y+=32)for(let x=0;x<512;x+=32){
        c.fillStyle=(x/32+y/32)%2?'#262626':'#090909';c.fillRect(x,y,30,30);
      }
    } else if (name==='neon') {
      c.fillStyle='#020205';c.fillRect(0,0,512,512);
      c.lineWidth=8;
      for(let i=-512;i<1024;i+=52){
        c.strokeStyle=i%104?'#ff1f78':'#21e6ff';c.beginPath();
        c.moveTo(i,0);c.lineTo(i-512,512);c.stroke();
      }
    } else if (name==='tiger') {
      c.fillStyle='#d96a00';c.fillRect(0,0,512,512);c.strokeStyle='#17100a';c.lineWidth=22;
      for(let i=-400;i<900;i+=70){c.beginPath();c.moveTo(i,0);c.bezierCurveTo(i+130,150,i-80,350,i+80,512);c.stroke();}
    } else if (name==='damascus') {
      c.fillStyle='#59626b';c.fillRect(0,0,512,512);
      for(let y=0;y<512;y+=12){c.strokeStyle=y%24?'#c7d0d5':'#252b30';c.beginPath();
        for(let x=0;x<=512;x+=8){const py=y+Math.sin(x/24+y/31)*9;x?c.lineTo(x,py):c.moveTo(x,py);}c.stroke();}
    } else if (name==='digital') {
      c.fillStyle='#18231c';c.fillRect(0,0,512,512);
      let seed=1337;for(let y=0;y<512;y+=16)for(let x=0;x<512;x+=16){
        seed=(seed*1664525+1013904223)>>>0;c.fillStyle=['#233a2a','#47604a','#75816f','#111915'][seed%4];
        c.fillRect(x,y,16*(1+(seed>>3)%3),16);
      }
    } else if (name==='galaxy') {
      const gradient=c.createRadialGradient(180,220,10,256,256,430);
      gradient.addColorStop(0,'#db4fff');gradient.addColorStop(.35,'#442080');gradient.addColorStop(1,'#02000d');
      c.fillStyle=gradient;c.fillRect(0,0,512,512);
      let seed=42;for(let i=0;i<180;i++){seed=(seed*1103515245+12345)>>>0;
        const x=seed%512;seed=(seed*1103515245+12345)>>>0;const y=seed%512;
        c.fillStyle='#fff';c.globalAlpha=.3+(seed%70)/100;c.fillRect(x,y,1+(seed%3),1+(seed%3));}
      c.globalAlpha=1;
    } else if (name==='circuit') {
      c.fillStyle='#06110d';c.fillRect(0,0,512,512);c.strokeStyle='#28f59a';c.lineWidth=4;
      for(let y=28;y<512;y+=52){c.beginPath();c.moveTo(0,y);c.lineTo(110,y);
        c.lineTo(140,y+22);c.lineTo(290,y+22);c.lineTo(320,y);c.lineTo(512,y);c.stroke();}
      c.fillStyle='#b6ffe2';for(let y=28;y<512;y+=52)for(let x=32;x<512;x+=128)c.fillRect(x,y-5,10,10);
    } else if (name==='woodland'||name==='desert') {
      const palette=name==='woodland'?['#10180e','#304126','#596044','#1d2618']:
        ['#49351f','#96724a','#cfad72','#665037'];
      c.fillStyle=palette[0];c.fillRect(0,0,512,512);let seed=name==='woodland'?77:91;
      for(let i=0;i<180;i++){seed=(seed*1664525+1013904223)>>>0;
        const x=seed%512;seed=(seed*1664525+1013904223)>>>0;const y=seed%512;
        c.fillStyle=palette[(seed>>5)%palette.length];c.beginPath();
        c.ellipse(x,y,18+(seed%55),10+((seed>>7)%32),(seed%628)/100,0,Math.PI*2);c.fill();}
    } else if (name==='lightning') {
      c.fillStyle='#020817';c.fillRect(0,0,512,512);c.strokeStyle='#8cecff';c.lineWidth=9;
      c.shadowColor='#30bfff';c.shadowBlur=22;
      for(let x=40;x<520;x+=105){c.beginPath();c.moveTo(x,0);let px=x;
        for(let y=0;y<540;y+=55){px+=((x+y)%3-1)*32;c.lineTo(px,y);}c.stroke();}
      c.shadowBlur=0;
    } else if (name==='graffiti') {
      c.fillStyle='#171717';c.fillRect(0,0,512,512);
      const colors=['#ff275d','#ffe22f','#22e6ff','#8aff42','#a95cff'];
      c.lineWidth=14;c.lineCap='round';
      for(let i=0;i<24;i++){c.strokeStyle=colors[i%colors.length];c.beginPath();
        c.moveTo((i*83)%512,(i*47)%512);c.quadraticCurveTo((i*137)%512,(i*199)%512,(i*239)%512,(i*71)%512);c.stroke();}
    } else if (name==='checker') {
      for(let y=0;y<512;y+=48)for(let x=0;x<512;x+=48){
        c.fillStyle=((x/48+y/48)%2)?'#e6e6e6':'#161616';c.fillRect(x,y,48,48);}
    } else {
      const colors=gradients[name]||['#444','#aaa','#fff'];
      const gradient=c.createLinearGradient(0,512,512,0);
      colors.forEach((color,index)=>gradient.addColorStop(index/(colors.length-1),color));
      c.fillStyle=gradient;c.fillRect(0,0,512,512);
      c.globalAlpha=.18;c.fillStyle='#fff';
      for(let i=0;i<18;i++)c.fillRect(-200+i*55,0,18,720);
      c.globalAlpha=1;
    }
    knifeFinishImages.set(name,canvas);
    while(knifeFinishImages.size>MAX_BUILT_IN_FINISHES)
      knifeFinishImages.delete(knifeFinishImages.keys().next().value);
    return canvas;
  }

  const skinWeaponAliases={usp:'usps',hkp2000:'p2000',elite:'dualies',
    cz75a:'cz75',revolver:'r8',galilar:'galil'};
  const normalizeSkinWeapon=id=>skinWeaponAliases[norm(id)]||norm(id);

  function resolveSkinIntent(g) {
    const weaponId=normalizeSkinWeapon(g?.weapons?.current);
    const weaponClass=g?.weapons?.def?.()?.class;
    if(!cfg.skinChanger) return {enabled:false,weaponId,weaponClass};
    if(weaponClass==='knife'||weaponId==='knife') {
      const finish=cfg.skinRandomFinish?(randomFinish||='crimson'):cfg.skinKnifeFinish;
      return {enabled:finish!=='native',scope:'knife',weaponId,weaponClass,finish,
        url:String(cfg.skinKnifeTextureUrl||'').trim(),upload:uploadedKnifeTextureImage};
    }
    if(!['pistol','rifle','smg','shotgun','sniper','mg'].includes(weaponClass))
      return {enabled:false,weaponId,weaponClass};
    const rawProfiles=cfg.skinWeaponProfiles||{};
    const profile=cfg.skinPerWeaponTextures?
      (rawProfiles[weaponId]||rawProfiles[g?.weapons?.current]):null;
    const scope=cfg.skinPerWeaponTextures?'profile':'global';
    const finish=cfg.skinRandomFinish?(randomFinish||='crimson'):
      (scope==='profile'?(profile?.finish||'native'):cfg.skinWeaponFinish);
    const upload=scope==='profile'?uploadedWeaponProfileImages.get(weaponId)?.image:
      uploadedWeaponTextureImage;
    const url=scope==='profile'?String(profile?.url||'').trim():
      String(cfg.skinWeaponTextureUrl||'').trim();
    return {enabled:finish!=='native',scope,weaponId,weaponClass,finish,url,upload};
  }

  function resolveSkinIntentImage(intent) {
    if(!intent?.enabled||intent.finish==='native') return null;
    if(intent.finish!=='custom') return builtInKnifeFinish(intent.finish);
    if(intent.upload) return intent.upload;
    const url=intent.url;
    if(!url) return null;
    const knife=intent.scope==='knife';
    if(knife){
      if(url!==customKnifeUrl&&!customKnifeLoading){
        customKnifeUrl=url;customKnifeImage=null;customKnifeLoading=true;
        const image=new Image();image.crossOrigin='anonymous';
        image.onload=()=>{if(customKnifeUrl===url){customKnifeImage=image;knifeTextureVersion++;}
          customKnifeLoading=false;};
        image.onerror=()=>{if(customKnifeUrl===url)customKnifeLoading=false;};image.src=url;
      }
      return customKnifeUrl===url?customKnifeImage:null;
    }
    if(url!==customWeaponUrl&&!customWeaponLoading){
      customWeaponUrl=url;customWeaponImage=null;customWeaponLoading=true;
      const image=new Image();image.crossOrigin='anonymous';
      image.onload=()=>{if(customWeaponUrl===url){customWeaponImage=image;knifeTextureVersion++;}
        customWeaponLoading=false;};
      image.onerror=()=>{if(customWeaponUrl===url)customWeaponLoading=false;};image.src=url;
    }
    return customWeaponUrl===url?customWeaponImage:null;
  }

  function currentHeldWeaponTextureImage(g) {
    return resolveSkinIntentImage(resolveSkinIntent(g));
  }

  function isHeldWeaponMesh(g,mesh,knownRoots) {
    const roots=knownRoots||[g.kx7?.rig?.gun,g.viewmodel?.current?.children?.[0]].filter(Boolean);
    for(let node=mesh;node;node=node.parent) if(roots.includes(node)) return true;
    return false;
  }

  function configureSkinTexture(texture) {
    texture.repeat?.set?.(
      Math.max(.1,Math.min(5,Number(cfg.skinTextureRepeatX)||1)),
      Math.max(.1,Math.min(5,Number(cfg.skinTextureRepeatY)||1))
    );
    texture.offset?.set?.(
      Math.max(-1,Math.min(1,Number(cfg.skinTextureOffsetX)||0)),
      Math.max(-1,Math.min(1,Number(cfg.skinTextureOffsetY)||0))
    );
    texture.rotation=Math.max(-180,Math.min(180,
      Number(cfg.skinTextureRotation)||0))*Math.PI/180;
    texture.flipY=!!cfg.skinTextureFlipY;
    texture.needsUpdate=true;
  }

  function skinTextureAnimationState() {
    return {
      time:performance.now()/1000,
      baseX:Math.max(-1,Math.min(1,Number(cfg.skinTextureOffsetX)||0)),
      baseY:Math.max(-1,Math.min(1,Number(cfg.skinTextureOffsetY)||0)),
      sx:Math.max(-2,Math.min(2,Number(cfg.skinScrollSpeedX)||0)),
      sy:Math.max(-2,Math.min(2,Number(cfg.skinScrollSpeedY)||0))
    };
  }

  function animateSkinTexture(texture, animation) {
    if (!animation) return;
    texture.offset?.set?.((animation.baseX+animation.time*animation.sx)%1,
      (animation.baseY+animation.time*animation.sy)%1);
  }

  function applySkinMaterialFinish(mat,source,textureTarget) {
    if(!mat) return;
    if('roughness' in mat) mat.roughness=textureTarget&&cfg.skinPbrOverride?
      Math.max(0,Math.min(1,(Number(cfg.skinRoughness)||0)/100)):
      (source?.roughness??mat.roughness);
    if('metalness' in mat) mat.metalness=textureTarget&&cfg.skinPbrOverride?
      Math.max(0,Math.min(1,(Number(cfg.skinMetalness)||0)/100)):
      (source?.metalness??mat.metalness);
    if(mat.emissive){
      if(textureTarget&&cfg.skinFinishGlow){
        mat.emissive.set?.(0xffffff);mat.emissiveMap=mat.map||null;
        mat.emissiveIntensity=Math.max(0,Math.min(3,
          (Number(cfg.skinGlowStrength)||0)/100));
      } else {
        if(source?.emissive) mat.emissive.copy?.(source.emissive);
        mat.emissiveMap=source?.emissiveMap||null;
        mat.emissiveIntensity=source?.emissiveIntensity??1;
      }
    }
  }

  function disposeVmEntry(entry) {
    entry.textures?.forEach(texture=>texture.dispose?.());
    const originals=Array.isArray(entry.original)?entry.original:[entry.original];
    entry.owned.forEach((mat,index)=>{if(mat&&mat!==originals[index])mat.dispose?.();});
  }

  function restoreViewmodel() {
    for (const [mesh, entry] of vmOriginals) {
      if (mesh.material === entry.cloned) mesh.material = entry.original;
      disposeVmEntry(entry);
    }
    vmOriginals.clear();
    if (vmTrackedScene) vmSceneMeshes.delete(vmTrackedScene);
    vmActiveMeshCache=null;
    vmTrackedScene = null;
  }
  function updateViewmodelChams(g) {
    const scene = g?.viewmodel?.scene;
    const heldTextureImage=cfg.skinChanger?currentHeldWeaponTextureImage(g):null;
    const heldTextureActive=!!heldTextureImage;
    if ((!cfg.vmChams&&!heldTextureActive) || !scene) {
      if (vmOriginals.size) restoreViewmodel(); return;
    }
    if (vmTrackedScene && vmTrackedScene !== scene) restoreViewmodel();
    vmTrackedScene = scene;
    const now=performance.now();
    const meshCache=cachedViewmodelMeshes(scene,g,now);
    const meshes=meshCache.meshes;
    const cacheChanged=meshCache!==vmActiveMeshCache;
    vmActiveMeshCache=meshCache;
    const present=cacheChanged?new Set():null;
    const heldRoots=heldTextureActive?
      [g.kx7?.rig?.gun,g.viewmodel?.current?.children?.[0]].filter(Boolean):[];
    const transformKey=[cfg.skinTextureRepeatX,cfg.skinTextureRepeatY,
      cfg.skinTextureOffsetX,cfg.skinTextureOffsetY,cfg.skinTextureRotation,
      cfg.skinTextureFlipY,cfg.skinTextureScroll].join('|');
    const textureAnimation=cfg.skinTextureScroll?skinTextureAnimationState():null;
    const chamArmOpacity=clamp01(Number(cfg.vmArmOpacity)/100);
    const chamWeaponOpacity=clamp01(Number(cfg.vmWeaponOpacity)/100);
    const armBrightness=Math.max(0,Math.min(300,
      Number(cfg.vmArmBrightness)||0))/100;
    const tintStrength=clamp01(Number(cfg.vmTintStrength)/100);
    for (const mesh of meshes) {
      if (!mesh?.material) continue;
      present?.add(mesh);
      let entry = vmOriginals.get(mesh);
      if (entry && mesh.material !== entry.cloned) {
        disposeVmEntry(entry);
        vmOriginals.delete(mesh);
        entry = null;
      }
      const arms = classifyViewMesh(mesh) === 'arms';
      const chamEnabled=cfg.vmChams&&(arms?cfg.vmArms:cfg.vmWeapon);
      const textureTarget=heldTextureActive&&isHeldWeaponMesh(g,mesh,heldRoots)&&
        !!mesh.geometry?.attributes?.uv;
      const enabled = chamEnabled||textureTarget;
      if (!enabled) {
        if (entry) {
          mesh.material = entry.original;
          disposeVmEntry(entry);
          vmOriginals.delete(mesh);
        }
        continue;
      }
      if (!entry) {
        const original = mesh.material;
        const owned = (Array.isArray(original) ? original : [original]).map(m => m?.clone?.() || m);
        const cloned = Array.isArray(original) ? owned : owned[0];
        entry = {original, owned, cloned, textures:[], knifeImage:null,
          materialFeatureKey:'', materialDirty:true};
        vmOriginals.set(mesh, entry);
        mesh.material = cloned;
      }
      const sources=Array.isArray(entry.original)?entry.original:[entry.original];
      if (entry.knifeImage!==(textureTarget?heldTextureImage:null)) {
        entry.textures.forEach(texture=>texture.dispose?.());entry.textures=[];
        entry.textureTransformKey='';
        entry.owned.forEach((mat,index)=>{if(mat)mat.map=sources[index]?.map||null;});
        if (textureTarget) entry.owned.forEach((mat,index)=>{
          const source=sources[index];
          if (!mat||!source?.map?.clone) return;
          const texture=source.map.clone();texture.image=heldTextureImage;texture.needsUpdate=true;
          mat.map=texture;entry.textures.push(texture);
        });
        entry.knifeImage=textureTarget?heldTextureImage:null;
        entry.materialDirty=true;
      }
      if (textureTarget&&entry.textureTransformKey!==transformKey)
        entry.textures.forEach(configureSkinTexture);
      if (textureTarget&&textureAnimation)
        for(const texture of entry.textures)animateSkinTexture(texture,textureAnimation);
      entry.textureTransformKey=textureTarget?transformKey:'';
      const opacity = chamEnabled?
        (arms?chamArmOpacity:chamWeaponOpacity):
        undefined;
      const materialFeatureKey=[chamEnabled,textureTarget,
        opacity===undefined?'native':opacity<.999?'transparent':'opaque',
        !!(textureTarget&&cfg.skinFinishGlow),
        !!(chamEnabled&&arms&&armBrightness>1)].join('|');
      const materialDirty=entry.materialDirty||
        entry.materialFeatureKey!==materialFeatureKey;
      for (let index=0;index<entry.owned.length;index++) {
        const mat=entry.owned[index];
        if (!mat) continue;
        const source=sources[index];
        mat.opacity = opacity===undefined?(source?.opacity??1):opacity;
        mat.transparent = opacity===undefined?!!source?.transparent:
          (opacity<.999?true:!!source?.transparent);
        mat.depthWrite = opacity===undefined?(source?.depthWrite??true):
          (opacity<.999?false:(source?.depthWrite??true));
        // Keep all client-selected maps, skins, and textures. Blend only
        // the cloned material tint to preserve the user's appearance.
        if (mat.color && source?.color) {
          if (textureTarget) mat.color.set(0xffffff);
          else mat.color.copy(source.color);
          if (chamEnabled&&tintStrength>0) {
            const tint=cachedViewmodelTint(mat.color);
            if (tint) mat.color.lerp(tint,tintStrength);
          }
        }
        applySkinMaterialFinish(mat,source,textureTarget);
        // Arms-only brightness: 100% is original; up to 300% adds
        // stronger emissive illumination for very dark night scenes.
        // Restore the source material values each frame (no cumulative glow).
        // Preserve skin textures by using the original diffuse map as emissive.
        if (chamEnabled&&arms) {
          const brightness = armBrightness;
          if (brightness < 1 && mat.color) mat.color.multiplyScalar(brightness);
          if (mat.emissive && source?.emissive) {
            mat.emissive.copy(source.emissive);
            mat.emissiveIntensity = source.emissiveIntensity ?? 1;
            mat.emissiveMap = source.emissiveMap || null;
            if (brightness > 1) {
              const lift = brightness - 1;
              // Mimic the base color's hue without adding a fullscreen filter.
              const glow = mat.color || source.color;
              if (glow) {
                const amount=lift*1.8;
                mat.emissive.r+=glow.r*amount;
                mat.emissive.g+=glow.g*amount;
                mat.emissive.b+=glow.b*amount;
              }
              mat.emissiveMap = source.emissiveMap || source.map || null;
              mat.emissiveIntensity = Math.max(1, 1 + lift * 1.5);
            }
          }
        }
        if (materialDirty) mat.needsUpdate = true;
      }
      entry.materialFeatureKey=materialFeatureKey;
      entry.materialDirty=false;
    }
    if(present){
      for (const [mesh, entry] of vmOriginals) {
        if (!present.has(mesh)) {
          if (mesh.material === entry.cloned) mesh.material = entry.original;
          disposeVmEntry(entry);
          vmOriginals.delete(mesh);
        }
      }
    }
  }

  const playerHighlightEntries=new Map();
  const playerHighlightAgents=new WeakMap();
  let playerHighlightGame=null,playerHighlightNextUpdate=0;
  let playerHighlightStaticKey='';

  function disposePlayerHighlight(mesh,entry) {
    if (mesh.material===entry.cloned) mesh.material=entry.original;
    mesh.renderOrder=entry.renderOrder;
    const sources=Array.isArray(entry.original)?entry.original:[entry.original];
    entry.owned.forEach((mat,index)=>{if(mat&&mat!==sources[index])mat.dispose?.();});
  }

  function restorePlayerHighlights() {
    for (const [mesh,entry] of playerHighlightEntries) disposePlayerHighlight(mesh,entry);
    playerHighlightEntries.clear();
    playerHighlightNextUpdate=0;
    playerHighlightStaticKey='';
  }

  function updatePlayerHighlights(g) {
    if (!cfg.espHighlight||g?.state!=='playing'||!g.player?.alive) {
      if (playerHighlightEntries.size) restorePlayerHighlights();
      return;
    }
    const now=performance.now();
    if (playerHighlightGame!==g) {
      playerHighlightGame=g;
      playerHighlightNextUpdate=0;
      playerHighlightStaticKey='';
    }
    const staticKey=[cfg.espHighlightColor,cfg.espTeamColor,
      cfg.espHighlightStrength,cfg.espHighlightOpacity,
      cfg.espHighlightThroughWalls,cfg.boneESPTeam,cfg.espMaxDistance,
      g.player?.team].join('|');
    if (!cfg.espHighlightPulse&&staticKey===playerHighlightStaticKey&&
        now<playerHighlightNextUpdate) return;
    playerHighlightStaticKey=staticKey;
    playerHighlightNextUpdate=now+100;
    const present=new Set();
    const maxDistance=Math.max(0,Math.min(300,Number(cfg.espMaxDistance)||0));
    let highlightGlow=Math.max(0,Math.min(30,
      Number(cfg.espHighlightStrength)||12))/10;
    if (cfg.espHighlightPulse) {
      const speed=Math.max(.2,Math.min(10,Number(cfg.espHighlightPulseSpeed)||2));
      highlightGlow*=.55+.45*(Math.sin(now/1000*speed*Math.PI*2)*.5+.5);
    }
    const highlightOpacity=Math.max(.1,Math.min(1,
      Number(cfg.espHighlightOpacity)/100||.65));
    const highlightThrough=!!cfg.espHighlightThroughWalls;
    const highlightMaterialKey=highlightThrough?'through':'depth';
    for (const entity of characterEntities(g)) {
      if (!entity?.alive||(!cfg.boneESPTeam&&entity.team===g.player.team)) continue;
      const distance=Math.hypot(Number(entity.x)-Number(g.player.x),
        Number(entity.y)-Number(g.player.y),Number(entity.z)-Number(g.player.z));
      if (!Number.isFinite(distance)||(maxDistance>0&&distance>maxDistance)) continue;
      const agent=characterAgent(entity),root=agent?.root;
      if (!root) continue;
      let cached=playerHighlightAgents.get(agent);
      if (!cached||cached.root!==root||now-cached.at>1000) {
        const meshes=[];root.traverse?.(node=>{if(node?.isMesh&&node.material)meshes.push(node);});
        cached={root,meshes,at:now};playerHighlightAgents.set(agent,cached);
      }
      for (const mesh of cached.meshes) {
        present.add(mesh);
        let entry=playerHighlightEntries.get(mesh);
        if (entry&&mesh.material!==entry.cloned) {
          disposePlayerHighlight(mesh,entry);playerHighlightEntries.delete(mesh);entry=null;
        }
        if (!entry) {
          const original=mesh.material;
          const sources=Array.isArray(original)?original:[original];
          const owned=sources.map(mat=>mat?.clone?.());
          if (owned.some((mat,index)=>!mat||mat===sources[index])) {
            owned.forEach((mat,index)=>{if(mat&&mat!==sources[index])mat.dispose?.();});
            continue;
          }
          const cloned=Array.isArray(original)?owned:owned[0];
          entry={original,owned,cloned,renderOrder:mesh.renderOrder,
            materialKey:''};
          playerHighlightEntries.set(mesh,entry);mesh.material=cloned;
        }
        const color=entity.team===g.player.team?cfg.espTeamColor:cfg.espHighlightColor;
        const materialDirty=entry.materialKey!==highlightMaterialKey;
        for (const mat of entry.owned) {
          mat.map=null;
          mat.color?.set?.(color);mat.color?.multiplyScalar?.(1+highlightGlow*.4);
          mat.emissive?.set?.(color);mat.emissive?.multiplyScalar?.(1.5+highlightGlow*1.4);
          if ('emissiveIntensity' in mat) mat.emissiveIntensity=1+highlightGlow;
          if ('toneMapped' in mat) mat.toneMapped=false;
          if ('blending' in mat) mat.blending=2;
          mat.opacity=highlightOpacity;mat.transparent=true;
          mat.depthTest=!highlightThrough;mat.depthWrite=false;
          if(materialDirty)mat.needsUpdate=true;
        }
        entry.materialKey=highlightMaterialKey;
        mesh.renderOrder=highlightThrough?999:entry.renderOrder;
      }
    }
    for (const [mesh,entry] of playerHighlightEntries) if(!present.has(mesh)) {
      disposePlayerHighlight(mesh,entry);playerHighlightEntries.delete(mesh);
    }
  }

  const customViewmodelHooks = new WeakSet();
  const customViewmodelStates = new WeakMap();

  function applyCustomViewmodel(g, vm) {
    let state = customViewmodelStates.get(vm);
    if (!state) {
      state = {active:false,cameraFov:vm.camera?.fov,key:''};
      customViewmodelStates.set(vm,state);
    }
    const kx = g.kx7;
    const gunMod=currentGunModifier(g);
    if (!cfg.vmCustom&&!gunMod) {
      if (state.active) {
        g.hud?.applyViewmodel?.();
        kx?.root?.rotation?.set?.(0,0,0);
        if (vm.camera && Number.isFinite(state.cameraFov)) {
          vm.camera.fov=state.cameraFov;
          vm.camera.updateProjectionMatrix?.();
        }
        state.active=false;
        state.key='';
      }
      return;
    }
    if (!state.active) state.cameraFov=vm.camera?.fov;
    state.active=true;
    const native=g.hud?.vm||{};
    const fov=Math.max(54,Math.min(80,cfg.vmCustom?(Number(cfg.vmFov)||60):
      (Number(native.fov)||60)));
    const ox=Math.max(-5,Math.min(5,(cfg.vmCustom?Number(cfg.vmOffsetX)||0:0)+
      (Number(gunMod?.x)||0)));
    const oy=Math.max(-5,Math.min(5,(cfg.vmCustom?Number(cfg.vmOffsetY)||0:0)+
      (Number(gunMod?.y)||0)));
    const oz=Math.max(-5,Math.min(5,(cfg.vmCustom?Number(cfg.vmOffsetZ)||0:0)+
      (Number(gunMod?.z)||0)));
    const bob=Math.max(0,Math.min(200,cfg.vmCustom?Number(cfg.vmBobPercent)||0:100))/100;
    const sway=Math.max(0,Math.min(200,cfg.vmCustom?Number(cfg.vmSwayPercent)||0:100))/100;
    const pitch=(cfg.vmCustom?Math.max(-30,Math.min(30,Number(cfg.vmPitch)||0)):0)*Math.PI/180;
    const yaw=(cfg.vmCustom?Math.max(-30,Math.min(30,Number(cfg.vmYaw)||0)):0)*Math.PI/180;
    const roll=(cfg.vmCustom?Math.max(-45,Math.min(45,Number(cfg.vmRoll)||0)):0)*Math.PI/180;
    const kxVisible=!!(kx?.root && kx.root.visible!==false);

    if (kxVisible) {
      const px=(Number(native.x)||0)+ox;
      const py=(Number(native.y)||0)+oy;
      const pz=(Number(native.z)||0)+oz;
      const bobBase=native.bob===0?0:(Number(native.bobAmt??60)/100);
      const swayBase=native.sway===0?0:(Number(native.swayAmt??45)/100);
      const key=[fov,px,py,pz,bobBase*bob,swayBase*sway].join('|');
      if (state.key!==key) {
        kx.setPlacement?.(fov,px,py,pz);
        kx.setMotion?.(bobBase*bob,swayBase*sway);
        state.key=key;
      }
      kx.root.rotation?.set?.(pitch,yaw,roll);
      const converted=2*Math.atan(Math.tan(fov*Math.PI/360)*.75)*180/Math.PI;
      if (vm.camera && Math.abs(vm.camera.fov-converted)>.001) {
        vm.camera.fov=converted;
        vm.camera.updateProjectionMatrix?.();
      }
    } else {
      const root=vm.root;
      if (root?.position) {
        root.position.x+=ox*.0254;
        root.position.y+=oz*.0254;
        root.position.z-=oy*.0254;
        const bobX=Math.cos(Number(vm.bobT)||0)*.009*(Number(vm.bobAmt)||0);
        const bobY=Math.sin((Number(vm.bobT)||0)*2)*.012*(Number(vm.bobAmt)||0);
        root.position.x+=bobX*(bob-1)+(Number(vm.swayX)||0)*(sway-1);
        root.position.y+=bobY*(bob-1)+(Number(vm.swayY)||0)*(sway-1);
      }
      if (root?.rotation) {
        root.rotation.x+=pitch; root.rotation.y+=yaw; root.rotation.z+=roll;
      }
      if (vm.camera && Math.abs(vm.camera.fov-fov)>.001) {
        vm.camera.fov=fov;
        vm.camera.updateProjectionMatrix?.();
      }
    }
  }

  function ensureCustomViewmodelHook() {
    const g=window.game, vm=g?.viewmodel;
    if (!vm || typeof vm.update!=='function' || customViewmodelHooks.has(vm)) return;
    const original=vm.update;
    vm.update=function(...args) {
      const result=original.apply(this,args);
      applyCustomViewmodel(g,this);
      return result;
    };
    customViewmodelHooks.add(vm);
  }


  // Day/Night is binary. Never draw an HTML overlay over the player or HUD.
  const worldNightAmount = () => cfg.worldMode === 'night' ? 1 : 0;

  const skyMaterialOriginals = new Map();
  let worldBackgroundOriginal = null;
  function restoreSkyMaterials() {
    for (const [mat, data] of skyMaterialOriginals) {
      if (data.color && mat.color) mat.color.copy(data.color);
      if (data.opacity !== undefined) mat.opacity = data.opacity;
      mat.needsUpdate = true;
    }
    skyMaterialOriginals.clear();
  }
  // Oasis and Dune share the proven Oasis CDN night skybox while
  // keeping the game's native projection/UV mapping.
  const OASIS_NIGHT_SKY = 'https://cdn.sillyhack.com/assets/sky_oasis_new_night_fixed.jpg';
  const oasisSkyOriginals = new Map();
  const duneSkyOriginals = new Map();
  let oasisNightImage = null;
  let oasisSkyLoadStarted = false;
  let oasisSkyFailed = false;
  let oasisSkyLastScan = 0;
  const oasisSource = /sky_oasis_new_(?:low|env_mobile)\.jpg/i;
  const duneSource = /sky_(?:dune_new|dust2?|dust_2)_(?:low|env_mobile)\.jpg/i;
  const customSkyOriginals = new Map();
  let customSkyImage=null,customSkyUrl='',customSkyLoading=false;

  function restoreCustomSkybox() {
    for (const [texture,saved] of customSkyOriginals) {
      const original=saved.image||saved.data;
      if (original&&texture.image!==original) {
        texture.image=original;texture.needsUpdate=true;
      }
    }
    customSkyOriginals.clear();
  }

  function updateCustomSkyboxImage() {
    const url=String(cfg.customSkyboxUrl||'').trim();
    if (!cfg.customSkybox||!url) {
      if (customSkyOriginals.size) restoreCustomSkybox();
      customSkyImage=null;customSkyUrl='';customSkyLoading=false;return;
    }
    if (url===customSkyUrl&&(customSkyImage||customSkyLoading)) return;
    restoreCustomSkybox();customSkyImage=null;customSkyUrl=url;customSkyLoading=true;
    const image=new Image();image.crossOrigin='anonymous';
    image.onload=()=>{
      if (customSkyUrl===url) customSkyImage=image;
      customSkyLoading=false;
    };
    image.onerror=()=>{if(customSkyUrl===url)customSkyLoading=false;};
    image.src=url;
  }

  function applyCustomSkybox(texture) {
    if (!cfg.customSkybox||!customSkyImage||!texture?.isTexture||texture.isCubeTexture) return;
    if (!customSkyOriginals.has(texture)) {
      const source=oasisTextureSource(texture);
      if (!/sky|environment|cubemap/i.test(source)&&
          !oasisSkyOriginals.has(texture)&&!duneSkyOriginals.has(texture)) return;
      customSkyOriginals.set(texture,{image:texture.image,data:texture.source?.data});
    }
    if (texture.image!==customSkyImage) {
      texture.image=customSkyImage;texture.needsUpdate=true;
    }
  }

  function applyDuneTexture(texture, night) {
    if (!texture?.isTexture) return;
    let saved = duneSkyOriginals.get(texture);
    if (!saved) {
      if (!duneSource.test(oasisTextureSource(texture))) return;
      saved = {image:texture.image, data:texture.source?.data};
      duneSkyOriginals.set(texture, saved);
    }
    const next = night && oasisNightImage ? oasisNightImage : (saved.image || saved.data);
    if (!next || texture.image === next) return;
    texture.image = next;
    texture.needsUpdate = true;
  }

  function restoreDuneSky() {
    for (const [texture, saved] of duneSkyOriginals) {
      const original = saved.image || saved.data;
      if (original && texture.image !== original) {
        texture.image = original;
        texture.needsUpdate = true;
      }
    }
    duneSkyOriginals.clear();
  }


  function loadOasisNightSky() {
    if (oasisNightImage || oasisSkyLoadStarted || oasisSkyFailed) return;
    oasisSkyLoadStarted = true;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      oasisNightImage = image;
      console.info('[AMNESIS World] Oasis nighttime skybox loaded');
    };
    image.onerror = () => {
      oasisSkyFailed = true;
      console.warn('[AMNESIS World] Night skybox failed to load; check CDN URL and CORS:', OASIS_NIGHT_SKY);
    };
    image.src = OASIS_NIGHT_SKY;
  }

  function oasisTextureSource(texture) {
    const image = texture?.image || texture?.source?.data;
    return String(image?.currentSrc || image?.src || texture?.userData?.url || '');
  }

  function applyOasisTexture(texture, night) {
    if (!texture?.isTexture) return;
    let saved = oasisSkyOriginals.get(texture);
    if (!saved) {
      if (!oasisSource.test(oasisTextureSource(texture))) return;
      saved = {image:texture.image, data:texture.source?.data};
      oasisSkyOriginals.set(texture, saved);
    }
    const next = night && oasisNightImage ? oasisNightImage : (saved.image || saved.data);
    if (!next || texture.image === next) return;
    texture.image = next;
    texture.needsUpdate = true;
  }

  function restoreOasisSky() {
    for (const [texture, saved] of oasisSkyOriginals) {
      if (saved.image || saved.data) {
        texture.image = saved.image || saved.data;
        texture.needsUpdate = true;
      }
    }
    oasisSkyOriginals.clear();
  }

  function updateOasisSky(g, night) {
    updateCustomSkyboxImage();
    if (night) loadOasisNightSky();
    // This avoids unnecessarily walking the entire scene every rendered frame.
    const now = performance.now();
    if (now - oasisSkyLastScan < 500) return;
    oasisSkyLastScan = now;
    const seen = new Set();
    const visitTexture = texture => {
      if (!texture || seen.has(texture)) return;
      seen.add(texture);
      applyOasisTexture(texture, night);
      applyDuneTexture(texture, night);
      applyCustomSkybox(texture);
    };
    const visitMaterial = material => {
      if (!material) return;
      for (const mat of (Array.isArray(material) ? material : [material])) {
        if (!mat) continue;
        for (const key of ['map','envMap','backgroundMap','emissiveMap','alphaMap']) visitTexture(mat[key]);
        for (const uniform of Object.values(mat.uniforms || {})) {
          if (uniform?.value?.isTexture) visitTexture(uniform.value);
        }
      }
    };
    // Some maps put their sky in a separate scene; never touch other textures.
    for (const scene of [g.scene,g.skyScene,g._skyScene,g.backgroundScene,g.sky?.scene]) {
      if (!scene) continue;
      visitTexture(scene.background);
      scene.traverse?.(node => visitMaterial(node.material));
    }
    visitMaterial(g.sky?.material);
    visitTexture(g.sky?.texture);
    visitTexture(g.skybox?.texture);
  }

  function restoreWorld() {
    restoreCustomSkybox();
    restoreOasisSky();
    restoreDuneSky();
    restoreSkyMaterials();
    if (worldActiveScene) {
      const original = worldOriginals.get(worldActiveScene);
      if (original) {
        worldActiveScene.fog = original.fog;
        if (original.backgroundColor && worldActiveScene.background?.isColor)
          worldActiveScene.background.copy(original.backgroundColor);
        if (original.backgroundIntensity !== undefined)
          worldActiveScene.backgroundIntensity = original.backgroundIntensity;
      }
    }
    for (const [light, state] of worldLightOriginals) {
      light.intensity = state.intensity;
      if (state.color && light.color) light.color.copy(state.color);
    }
    worldLightOriginals.clear();
    for (const [renderer, state] of worldRendererOriginals) {
      if (state.toneMappingExposure !== undefined && Number.isFinite(state.toneMappingExposure))
        renderer.toneMappingExposure = state.toneMappingExposure;
    }
    worldRendererOriginals.clear();
    worldActiveScene = null;
    worldCachedScene=null;worldCachedLights=[];worldCachedSkyMaterials=[];
    worldApplyKey='';worldApplyAt=0;
  }
  function updateWorldVisuals(g) {
    const scene = g?.scene;
    const renderer = g?.renderer;
    const worldEnabled = !!cfg.worldEnabled;
    if ((!worldEnabled && !cfg.fullbright && !cfg.customSkybox) || !scene) {
      if (worldActiveScene) restoreWorld();
      return;
    }
    if (worldActiveScene && worldActiveScene !== scene) restoreWorld();
    worldActiveScene = scene;
    const cacheNow=performance.now();
    if (worldCachedScene!==scene||cacheNow-worldCacheAt>1000) {
      const lights=[],skyMaterials=[],seen=new Set();
      scene.traverse?.(node=>{
        if (node?.isLight&&Number.isFinite(node.intensity)) lights.push(node);
        if (!node?.isMesh||!/(?:^|[_ .-])(sky|skydome|skybox|clouds?|atmosphere|sun|stars?)(?:$|[_ .-])/.test(String(node.name||'').toLowerCase())) return;
        for (const mat of (Array.isArray(node.material)?node.material:[node.material])) {
          if (mat&&!seen.has(mat)) {seen.add(mat);skyMaterials.push(mat);}
        }
      });
      worldCachedScene=scene;worldCacheAt=cacheNow;
      worldCachedLights=lights;worldCachedSkyMaterials=skyMaterials;
    }
    if (!worldOriginals.has(scene)) worldOriginals.set(scene, {
      fog:scene.fog,
      backgroundColor:scene.background?.isColor ? scene.background.clone() : null,
      backgroundIntensity:scene.backgroundIntensity
    });
    if (renderer && !worldRendererOriginals.has(renderer)) {
      worldRendererOriginals.set(renderer, {
        toneMappingExposure:Number.isFinite(renderer.toneMappingExposure) ? renderer.toneMappingExposure : undefined
      });
    }
    const original = worldOriginals.get(scene);
    const nightEnabled = worldEnabled && worldNightAmount() === 1;
    const night = nightEnabled
      ? clamp01(Number(cfg.worldNightStrength) / 100)
      : 0;
    updateOasisSky(g, nightEnabled);
    // Static world settings do not need to rewrite every light/material on
    // every rendered frame. A short refresh still catches native scene edits.
    const applyKey=[worldEnabled,cfg.worldMode,cfg.worldNightStrength,
      cfg.fullbright,cfg.fullbrightStrength,cfg.worldFog,cfg.worldFogMode,
      cfg.worldFogColor,cfg.worldFogNear,cfg.worldFogFar,
      cfg.worldFogDensity].join('|');
    if (applyKey===worldApplyKey&&cacheNow-worldApplyAt<200) return;
    worldApplyKey=applyKey;worldApplyAt=cacheNow;
    // Both maps use the same original stronger night exposure and light curve.

    // Darken actual scene output at night instead of drawing an HTML overlay.
    if (renderer && Number.isFinite(worldRendererOriginals.get(renderer)?.toneMappingExposure)) {
      const base = worldRendererOriginals.get(renderer).toneMappingExposure;
      renderer.toneMappingExposure = Math.max(0.35, base * (1 - 0.62 * night));
      if (cfg.fullbright) {
        const strength = Math.max(100, Math.min(250,
          Number(cfg.fullbrightStrength) || 170)) / 100;
        renderer.toneMappingExposure = Math.max(renderer.toneMappingExposure,
          base * strength);
      }
    }

    // Prefer native sky/background changes. If the background is a Color,
    // strongly darken it and bias it cooler at night.
    if (scene.background?.isColor && original.backgroundColor) {
      scene.background.copy(original.backgroundColor);
      scene.background.r *= Math.max(0.01, 1 - 0.985 * night);
      scene.background.g *= Math.max(0.02, 1 - 0.955 * night);
      scene.background.b *= Math.max(0.08, 1 - 0.78 * night);
    }
    if ('backgroundIntensity' in scene && Number.isFinite(original.backgroundIntensity)) {
      scene.backgroundIntensity = Math.max(0.04, original.backgroundIntensity * (1 - 0.94 * night));
    }

    for (const mat of worldCachedSkyMaterials) {
        // Do not double-darken the custom nighttime sky textures.
        if (night && [mat?.map, mat?.envMap].some(t => t && (oasisSkyOriginals.has(t) || duneSkyOriginals.has(t)))) continue;
        if (!mat?.color) continue;
        if (!skyMaterialOriginals.has(mat)) skyMaterialOriginals.set(mat, {color:mat.color.clone()});
        const base = skyMaterialOriginals.get(mat).color;
        mat.color.copy(base);
        mat.color.r *= Math.max(0.01, 1 - 0.985 * night);
        mat.color.g *= Math.max(0.02, 1 - 0.955 * night);
        mat.color.b *= Math.max(0.08, 1 - 0.78 * night);

    }

    // Lighting affects level surfaces and makes midnight actually look dark.
    for (const node of worldCachedLights) {
      if (!worldLightOriginals.has(node))
        worldLightOriginals.set(node, {intensity:node.intensity, color:node.color?.clone?.()});
      const state = worldLightOriginals.get(node);
      node.intensity = Math.max(0, state.intensity * (1 - 0.9 * night));
      if (cfg.fullbright) {
        const strength = Math.max(100, Math.min(250,
          Number(cfg.fullbrightStrength) || 170)) / 100;
        node.intensity = Math.max(node.intensity, state.intensity * strength);
      }
      if (state.color && node.color) {
        node.color.copy(state.color);
        node.color.r *= Math.max(0.25, 1 - 0.55 * night);
        node.color.g *= Math.max(0.35, 1 - 0.42 * night);
        node.color.b *= Math.max(0.60, 1 - 0.12 * night);
      }
    }

    // If there is no usable sky object, the stronger exposure and lighting
    // curve still provide a visible night-time scene.

    // Three.js native fog uniforms/shader path. Does not need window.THREE:
    // Fog and FogExp2 are property-based types in the renderer.
    // This is real depth-based scene fog, NOT a canvas/HTML overlay.
    if (worldEnabled && cfg.worldFog) {
      if (!scene.fog?.__amnesisFog || scene.fog.__amnesisMode !== cfg.worldFogMode) {
        let color = null;
        if (original.fog?.color?.clone) color = original.fog.color.clone();
        else if (scene.background?.isColor) color = scene.background.clone();
        else {
          scene.traverse?.(node => {
            if (!color && node?.isLight && node.color?.clone) color = node.color.clone();
          });
        }
        if (color && typeof color.set === 'function') {
          color.set(cfg.worldFogColor);
          scene.fog = cfg.worldFogMode === 'exponential'
            ? {isFogExp2:true, color, density:0.005, __amnesisFog:true, __amnesisMode:'exponential'}
            : {isFog:true, color, near:20, far:125, __amnesisFog:true, __amnesisMode:'distance'};
        } else if (!updateWorldVisuals.fogWarned) {
          console.warn('[AMNESIS World] Unable to derive renderer Color for native fog.');
          updateWorldVisuals.fogWarned = true;
        }
      }
      if (scene.fog?.__amnesisFog) {
        const fog = scene.fog;
        fog.color.set(cfg.worldFogColor);
        if (fog.isFog) {
          fog.near = Number(cfg.worldFogNear);
          fog.far = Math.max(fog.near + 1, Number(cfg.worldFogFar));
        } else {
          // Exponential density is in inverse world units, lower is gentler.
          const percent = Number(cfg.worldFogDensity) / 100;
          fog.density = 0.0001 + 0.045 * percent * percent;
        }
      }
    } else if (scene.fog?.__amnesisFog || scene.fog !== original.fog) {
      scene.fog = original.fog;
    }
  }
  // GPU animated world-space rain. The falling motion happens in the vertex
  // shader: no CPU geometry uploads or static point sprites are involved.
  // Weather collision uses the game's world geometry, not a screen overlay.
  const rainFX = {lib:null, loading:false, failed:false, scene:null,
    lines:null, geo:null, mat:null, count:0, fall:0, last:0, scanAt:0,
    tex:null, data:null, cursor:0, refreshCursor:0, cellX:null, cellZ:null,
    scanOrder:null, centerX:null, centerY:null, centerZ:null, warnedNoPhysics:false};
  const RAIN_GRID = 64, RAIN_CELL = 0.5, RAIN_SCANS = 32;
  const RAIN_SCAN_INTERVAL = 75;
  // The rain is born 20 world units above the local player, and ends
  // eight units below them. Roofing/ground scans begin within this column.
  const RAIN_TOP = 20, RAIN_BOTTOM = -8;
  const RAIN_COLUMN = RAIN_TOP - RAIN_BOTTOM;

  async function rainLibrary(g) {
    if (rainFX.lib || rainFX.loading || rainFX.failed) return;
    const t = window.THREE || g?.THREE;
    if (t?.ShaderMaterial && t?.LineSegments && t?.BufferGeometry &&
        t?.Float32BufferAttribute) {rainFX.lib=t;return;}
    rainFX.loading=true;
    try {
      rainFX.lib=await import('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js');
    } catch(error) {
      rainFX.failed=true;
      console.warn('[AMNESIS Rain] Unable to load Three.js:',error);
    } finally {rainFX.loading=false;}
  }
  function rainDispose() {
    rainFX.lines?.parent?.remove(rainFX.lines);
    rainFX.geo?.dispose?.();
    rainFX.mat?.dispose?.();
    rainFX.tex?.dispose?.();
    Object.assign(rainFX, {scene:null,lines:null,geo:null,mat:null,count:0,
      tex:null,data:null,cursor:0,refreshCursor:0,cellX:null,cellZ:null,scanOrder:null,
      centerX:null,centerY:null,centerZ:null,last:0,scanAt:0});
  }

  // Build a center-out scan order so rain appears around the player first.
  function rainScanOrder() {
    const offsets=[];
    for(let dz=-RAIN_GRID/2; dz<RAIN_GRID/2; dz++) {
      for(let dx=-RAIN_GRID/2; dx<RAIN_GRID/2; dx++) {
        offsets.push({dx,dz,r2:dx*dx+dz*dz});
      }
    }
    offsets.sort((a,b)=>a.r2-b.r2 || a.dz-b.dz || a.dx-b.dx);
    return offsets;
  }

  function rainCreate(g) {
    const T=rainFX.lib;
    if(!T || !g?.scene) return;
    const intensity=Math.max(0,Math.min(100,Number(cfg.worldRainIntensity)||0))/100;
    const count=Math.round(220+2000*Math.pow(intensity,1.2));
    if(rainFX.lines && rainFX.scene===g.scene && rainFX.count===count) return;
    rainDispose();
    if(!intensity) return;
    const positions=new Float32Array(count*6);
    const tips=new Float32Array(count*2);
    for(let i=0;i<count;i++) {
      const a=i*6, k=i*2;
      // Distribute the rain seeds within the 28-unit player-relative column.
      const x=(Math.random()-.5)*32, y=Math.random()*RAIN_COLUMN, z=(Math.random()-.5)*32;
      positions[a]=x; positions[a+1]=y; positions[a+2]=z;
      positions[a+3]=x; positions[a+4]=y; positions[a+5]=z;
      tips[k]=0; tips[k+1]=1;
    }
    // Packed height RG, valid B. Unknown cells start hidden to prevent
    // rain showing through unscanned building roofs. 1/64m precision.
    // height = (R*256 + G)/64 - 256; B=255 is scanned/valid.
    const total=RAIN_GRID*RAIN_GRID;
    const data=new Uint8Array(total*4);
    for(let i=0;i<total;i++) data[i*4+3]=255;
    const tex=new T.DataTexture(data,RAIN_GRID,RAIN_GRID);
    tex.magFilter=T.NearestFilter; tex.minFilter=T.NearestFilter;
    tex.generateMipmaps=false; tex.flipY=false; tex.needsUpdate=true;

    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('aTip',new T.Float32BufferAttribute(tips,1));
    const material=new T.ShaderMaterial({
      uniforms:{
        uOrigin:{value:new T.Vector3()},
        uFall:{value:0},
        uLength:{value:0.8},
        uRainTop:{value:0},
        uRainBottom:{value:0},
        uCeil:{value:tex},
        uColor:{value:new T.Color(cfg.worldRainColor)},
        uOpacity:{value:clamp01(Number(cfg.worldRainOpacity) / 100)}
      },
      vertexShader:`
        attribute float aTip;
        uniform vec3 uOrigin;
        uniform float uFall;
        uniform float uLength;
        uniform float uRainTop;
        uniform float uRainBottom;
        uniform sampler2D uCeil;
        varying float vTip;
        varying float vFade;
        void main() {
          vTip = aTip;
          vec3 p = position;
          p.x = uOrigin.x + mod(position.x - uOrigin.x + 16.0, 32.0) - 16.0;
          p.z = uOrigin.z + mod(position.z - uOrigin.z + 16.0, 32.0) - 16.0;
          // Spawn from player Y + 20, falling to player Y - 8.
          float column = max(uRainTop - uRainBottom, 1.0);
          float h = mod(position.y - uFall - uRainBottom, column);
          float yTop = uRainBottom + h;
          p.y = yTop - aTip * uLength;
          float d = length(p.xz - uOrigin.xz) / 16.0;
          float edge = min(2.0, column * 0.15);
          vFade = smoothstep(0.0, edge, h) * (1.0 - smoothstep(column - edge, column, h))
                * (1.0 - smoothstep(0.7, 1.0, d));
          // Sample the same world cell for both endpoints. Data is a circular
          // world-coordinate grid; never based on screen/camera position.
          vec2 cell = mod(floor(p.xz / ${RAIN_CELL.toFixed(2)}), ${RAIN_GRID.toFixed(1)});
          vec4 t = texture2D(uCeil, (cell + 0.5) / ${RAIN_GRID.toFixed(1)});
          if (t.b < 0.5) {
            // Until this cell is scanned, don't allow roof leakage.
            vFade = 0.0;
          } else {
            float hi = floor(t.r * 255.0 + 0.5);
            float lo = floor(t.g * 255.0 + 0.5);
            // First solid surface encountered by rain from above.
            float stopY = (hi * 256.0 + lo) / 64.0 - 256.0 + 0.06;
            if (yTop <= stopY) vFade = 0.0;
            p.y = max(p.y, stopY);
          }
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader:`
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vTip;
        varying float vFade;
        void main() {
          if (vFade <= 0.001) discard;
          gl_FragColor = vec4(uColor, uOpacity * vFade * (1.0 - 0.35 * vTip));
        }`,
      transparent:true, depthTest:true, depthWrite:false
    });
    const lines=new T.LineSegments(geometry,material);
    lines.frustumCulled=false;
    lines.renderOrder=5;
    g.scene.add(lines);
    const cellX=new Int32Array(total),cellZ=new Int32Array(total);
    cellX.fill(-2147483648);cellZ.fill(-2147483648);
    Object.assign(rainFX,{scene:g.scene,lines,geo:geometry,mat:material,count,
      tex,data,cellX,cellZ,cursor:0,refreshCursor:0,centerX:null,centerZ:null,
      scanOrder:rainScanOrder()});
    console.info('[AMNESIS Rain] Player-relative world rain active:',count,'streaks; spawn Y = player Y + 20');
  }

  // Trace rain against visible, upward-facing bullet geometry, not player
  // clips/sky shell brushes. Continue beyond skipped obstructions.
  const RAIN_TRACE_MASK = 2;      // Bullet collision: world surfaces.
  const RAIN_MIN_FACING = 0.35;   // Upward-facing surface threshold.
  const RAIN_TRACE_STEPS = 6;     // Maximum rejected hits per column.
  const RAIN_NONVISUAL =
    /(^|[^a-z])(clip|sky|skybox|nodraw|blockbullets?|trigger|hint|skip|areaportal|portal|occluder|invisible|bounds|barrier)([^a-z]|$)/i;
  const rainSkippedMats = new Set();

  function rainIsNonVisual(mat) {
    const name = String(mat || '');
    if (!name || !RAIN_NONVISUAL.test(name)) return false;
    if (!rainSkippedMats.has(name)) {
      rainSkippedMats.add(name);
      console.info('[AMNESIS Rain] Ignoring collision-only rain surface:', name);
    }
    return true;
  }

  // First visible upward-facing surface between top and bottom, or null.
  function rainSurfaceY(physics, x, z, top, bottom) {
    let from = top;
    for (let step = 0; step < RAIN_TRACE_STEPS; step++) {
      const span = from - bottom;
      if (!(span > 0.02)) return null;
      const hit = physics.raycast(x, from, z, 0, -1, 0, span, RAIN_TRACE_MASK);
      if (!hit || !Number.isFinite(hit.t) || hit.t < 0 || hit.t > span) return null;
      const y = from - hit.t;
      const facing = Number.isFinite(hit.ny) ? hit.ny : 1;
      const mat = hit.mat || hit.b?.mat;
      if (facing >= RAIN_MIN_FACING && !rainIsNonVisual(mat)) return y;
      // The engine skips a box/hull when a ray starts inside it.
      from = y - 0.02;
    }
    return null;
  }

  // Scan downward from player Y + 20, using the first collision as the
  // rain cutoff (roof, overhang, ground). Unknown cells stay hidden.
  // Collision-only surfaces and side/back faces are intentionally skipped.
  function rainScanCeiling(g, player) {
    const physics=g.physics;
    if(!rainFX.data || typeof physics?.raycast!=='function') return;
    const px=Number(player.x)||0, py=Number(player.y)||0, pz=Number(player.z)||0;
    const cx=Math.floor(px/RAIN_CELL), cz=Math.floor(pz/RAIN_CELL);
    const half=RAIN_GRID/2,total=RAIN_GRID*RAIN_GRID;
    const wrap=v=>((v%RAIN_GRID)+RAIN_GRID)%RAIN_GRID;
    let changed=false;
    if(cx!==rainFX.centerX || cz!==rainFX.centerZ) {
      for(let j=0;j<total;j++) {
        const x=rainFX.cellX[j], z=rainFX.cellZ[j];
        if(x<cx-half || x>=cx+half || z<cz-half || z>=cz+half) {
          if(rainFX.data[j*4+2]) {rainFX.data[j*4+2]=0;changed=true;}
          rainFX.cellX[j]=-2147483648;
          rainFX.cellZ[j]=-2147483648;
        }
      }
      rainFX.centerX=cx;rainFX.centerZ=cz;
    }
    const top=py+RAIN_TOP-0.08;
    const bottom=py+RAIN_BOTTOM-5;
    const forceLocal=rainFX.centerY===null||Math.abs(py-rainFX.centerY)>2;
    if(forceLocal)rainFX.centerY=py;
    const encode=y=>Math.round(Math.max(0,Math.min(65535,(y+256)*64)));
    const scan=(dx,dz,force=false)=>{
      const wx=cx+dx,wz=cz+dz;
      const i=wrap(wx),j=wrap(wz);
      const index=j*RAIN_GRID+i,o=index*4;
      if(!force&&rainFX.cellX[index]===wx&&rainFX.cellZ[index]===wz&&
          rainFX.data[o+2]) return;
      if(rainFX.cellX[index]!==wx || rainFX.cellZ[index]!==wz) {
        if(rainFX.data[o+2]){rainFX.data[o+2]=0;changed=true;}
      }
      const x=(wx+0.5)*RAIN_CELL,z=(wz+0.5)*RAIN_CELL;
      let cutoff=bottom-1,valid=false;
      try {
        const surface=rainSurfaceY(physics,x,z,top,bottom);
        if(surface!==null) cutoff=surface;
        valid=true;
      } catch(error) {
        if(!rainFX.warnedNoPhysics) {
          rainFX.warnedNoPhysics=true;
          console.warn('[AMNESIS Rain] Surface collision query failed:',error);
        }
      }
      if(valid) {
        const h=encode(cutoff);
        const hi=h>>8,lo=h&255;
        if(rainFX.data[o]!==hi||rainFX.data[o+1]!==lo||rainFX.data[o+2]!==255){
          rainFX.data[o]=hi;rainFX.data[o+1]=lo;rainFX.data[o+2]=255;changed=true;
        }
        rainFX.cellX[index]=wx;rainFX.cellZ[index]=wz;
      }
    };
    // Keep local cover responsive before the staggered full-area scan.
    for(let dz=-1;dz<=1;dz++) for(let dx=-1;dx<=1;dx++) scan(dx,dz,forceLocal);
    // Refresh a tiny rotating subset for dynamic geometry. A significant
    // vertical move refreshes a larger batch without returning to hundreds
    // of raycasts per second during ordinary movement.
    const refreshCount=forceLocal?RAIN_SCANS:2;
    for(let n=0;n<refreshCount;n++){
      const next=rainFX.scanOrder[rainFX.refreshCursor++];
      if(rainFX.refreshCursor>=total)rainFX.refreshCursor=0;
      scan(next.dx,next.dz,true);
    }
    for(let n=0;n<RAIN_SCANS;n++) {
      const next=rainFX.scanOrder[rainFX.cursor++];
      if(rainFX.cursor>=total) rainFX.cursor=0;
      scan(next.dx,next.dz);
    }
    if(changed) rainFX.tex.needsUpdate=true;
  }

  function updateWorldRain(g) {
    if(!cfg.worldEnabled || !cfg.worldRain || !g?.scene || !g?.player ||
        Number(cfg.worldRainIntensity)<=0) {
      if(rainFX.lines) rainDispose();
      rainFX.last=0;
      rainFX.scanAt=0;
      return;
    }
    if(!rainFX.lib) {rainLibrary(g);return;}
    rainCreate(g);
    if(!rainFX.lines) return;
    const player=g.player;
    const speed=Math.max(10,Math.min(100,Number(cfg.worldRainSpeed)||65));
    const now=performance.now();
    const dt=rainFX.last ? Math.min(0.1,(now-rainFX.last)/1000) : 0;
    rainFX.last=now;
    const u=rainFX.mat.uniforms;
    rainFX.lines.visible=true;
    u.uColor.value.set(cfg.worldRainColor);
    u.uOpacity.value=clamp01(Number(cfg.worldRainOpacity) / 100);
    const py=Number(player.y)||0;
    const bottom=py+RAIN_BOTTOM;
    const top=py+RAIN_TOP;
    const column=RAIN_COLUMN;
    // CPU double-precision accumulation; wrap by the active column length.
    // Slider changes never reset the fall distance.
    rainFX.fall=(rainFX.fall+dt*(20+speed*0.6))%column;
    u.uFall.value=rainFX.fall;
    u.uOrigin.value.set(Number(player.x)||0,Number(player.y)||0,Number(player.z)||0);
    u.uRainTop.value=top;
    u.uRainBottom.value=bottom;
    u.uLength.value=0.45+speed*0.013;
    rainFX.lines.position.set(0,0,0);
    if(now-rainFX.scanAt>=RAIN_SCAN_INTERVAL) {
      rainFX.scanAt=now;
      rainScanCeiling(g,player);
    }
  }

  const runtimeFovOriginals = new WeakMap();
  const runtimeTracerOriginals = new WeakMap();
  const runtimeHitmarkerOriginals = new WeakMap();
  const skinStateBackups = new Map();
  const skinLastSignatures = new WeakMap();
  // Separate from skinLastSignatures: the rewritten skin changer keys off its
  // own per-slot profiles, and sharing one map would clobber the old changer's
  // state tracking when switching between them.
  const skinNewSignatures = new WeakMap();
  // Per-slot picks staged by the rewritten picker. They live outside cfg so
  // switching weapons in the dropdown cannot lose a pick in progress; only the
  // Apply button writes them into cfg.skinProfiles.
  const skinPending = {};
  const skinRecords = new Map();
  let skinAppliedState = null;
  let randomKnifeModel=null,randomGloveModel=null,randomFinish=null,skinRandomNonce=0;
  let watermarkEl = null;
  let keybindListEl = null;
  let sessionStatsEl = null;
  let infoHudEl = null, vignetteEl = null, keystrokesHudEl=null;
  const keystrokeCells=new Map();
  let keystrokesLayoutKey='',vignetteStyleKey='',uiAppearanceKey='';
  const sessionScopeState={game:null,controller:null,round:null,initialized:false};
  let fpsFrames=0,fpsValue=0,fpsLast=performance.now(),runtimeHudNext=0;
  const saturationOriginals=new WeakMap();
  const saturationApplied=new WeakMap();

  const pickDifferent=(items,current)=>{
    const choices=items.filter(item=>item!==current);
    return choices[Math.floor(Math.random()*choices.length)]||items[0];
  };
  const effectiveKnifeModel=()=>cfg.skinRandomKnife?
    (randomKnifeModel||=pickDifferent(SKIN_KNIFE_MODELS,null)):cfg.skinKnifeModel;
  const effectiveGloveModel=()=>cfg.skinBareHands?'default':cfg.skinRandomGloves?
    (randomGloveModel||=pickDifferent(SKIN_GLOVE_MODELS,null)):cfg.skinGloveModel;
  function rerollRuntimeSkins() {
    if (cfg.skinRandomKnife) randomKnifeModel=pickDifferent(SKIN_KNIFE_MODELS,randomKnifeModel);
    if (cfg.skinRandomGloves) randomGloveModel=pickDifferent(SKIN_GLOVE_MODELS,randomGloveModel);
    if (cfg.skinRandomFinish) randomFinish=pickDifferent([
      'crimson','emerald','sapphire','gold','carbon','fade','neon','ice',
      'obsidian','tiger','damascus','digital','galaxy','toxic','lava','arctic','sunset',
      'ruby','amethyst','cobalt','jade','pearl','holographic','circuit',
      'woodland','desert','ocean','bloodmoon','monochrome','lightning',
      'graffiti','checker','rainbow'
    ],randomFinish);
    skinRandomNonce++;
  }

  // The catalogue is fetched over the network, so a record built before it
  // lands would carry an empty kit and the game would drop the paint entirely.
  // Rebuild the cache whenever the catalogue size changes.
  let skinRecordsStamp = -1;
  function skinRecord(model) {
    const stamp = skinCatalogue.skins.length;
    if (skinRecordsStamp !== stamp) {
      skinRecords.clear();
      skinRecordsStamp = stamp;
    }
    if (!skinRecords.has(model)) {
      // A real catalogue entry for this model, so the kit the game resolves is
      // the game's own ("our:<id>"). Models the catalogue has no skin for can
      // only change the model, never the paint.
      const real = skinCatalogue.skins.find(s => s.slot === model && s.kind === 'knife');
      skinRecords.set(model, real ? {
        id: real.id, name: real.label, weapon: model, slot: model,
        kind: 'knife', kit: skinPaintKit(real), vanilla: false,
        rarity: 'gold', wmin: real.wmin, wmax: real.wmax,
        phase: '', seed: real.seed || 0
      } : {
        id: 'amnesis_' + model, name: titlecase(model.replace(/^knife_/, '')),
        weapon: model, slot: model, kind: 'knife', kit: '', vanilla: true,
        rarity: 'gold', wmin: 0, wmax: 0, phase: '', seed: 0
      });
    }
    return skinRecords.get(model);
  }

  // =====================================================
  // SKIN CHANGER (rewritten)
  // =====================================================
  // The old Skin Studio could only flip paint on/off and pick a knife model.
  // The rewrite reads the game's own skin catalogue out of the live bundle and
  // lets every slot get its own skin, wear and seed - what _povLoadout's
  // paintOpts.kit/item actually expect.
  const skinCatalogue = {
    loaded: false, loading: false, error: '', skins: [], bySlot: new Map()
  };

  function skinCatalogueUrl() {
    try {
      const entry = (performance.getEntriesByType('resource') || [])
        .find(name => /\/src\/main\.js/.test(name.name || ''));
      if (entry) return entry.name;
    } catch {}
    return '/src/main.js';
  }

  // The catalogue is minified with bracket-quoted keys and string values:
  //   {["id"]:"ak47_aurora_sky",["slot"]:"ak47",["kind"]:"weapon",
  //    ["rarity"]:"covert",["wmin"]:0x0,["wmax"]:.7,...}
  // so scan for ["id"]:"..." and brace-match the enclosing object.
// The catalogue is minified, e.g.
  //   {["id"]:"ak47_aurora_sky",["name"]:STR,["slot"]:"ak47",["kind"]:"weapon",
  //    ["rarity"]:"covert",["wmin"]:0x0,["wmax"]:.7,...}
  // Fields are read with indexOf, never a regex: the minified keys contain
  // characters that are awkward to escape reliably through every layer here.
  function skinParseCatalogue(text) {
    const Q = String.fromCharCode(34);
    const KEY = '[' + Q + 'id' + Q + ']:' + Q;
    const out = [];
    let i = -1;
    while ((i = text.indexOf(KEY, i + 1)) >= 0) {
      const nameStart = i + KEY.length;
      const nameEnd = text.indexOf(Q, nameStart);
      if (nameEnd < 0) continue;
      const id = text.slice(nameStart, nameEnd);
      if (!id) continue;
      // The enclosing object's opening brace, scanning backwards.
      let start = -1;
      let depth = 0;
      const min = Math.max(0, i - 300);
      for (let j = i; j >= min; j--) {
        const c = text[j];
        if (c === '}') { depth++; continue; }
        if (c === '{') { if (depth === 0) { start = j; break; } depth--; }
      }
      if (start < 0) continue;
      // Its matching closing brace.
      let d = 0;
      let k = start;
      let inStr = false;
      const bs = String.fromCharCode(92);
      for (; k < text.length; k++) {
        const c = text[k];
        if (inStr) { if (c === Q && text[k - 1] !== bs) inStr = false; continue; }
        if (c === Q) { inStr = true; continue; }
        if (c === '{') d++;
        else if (c === '}') { d--; if (d === 0) break; }
      }
      const body = text.slice(start, k + 1);
      // Read ["name"]:"value" from a body, honouring string bounds.
      const f = name => {
        const key = '[' + Q + name + Q + ']:' + Q;
        const p = body.indexOf(key);
        if (p < 0) return null;
        const from = p + key.length;
        const to = body.indexOf(Q, from);
        return to < 0 ? null : body.slice(from, to);
      };
      // Read ["name"]:<number>, including the minifier's 0x hex literals.
      const n = name => {
        const key = '[' + Q + name + Q + ']:';
        const p = body.indexOf(key);
        if (p < 0) return null;
        const m = body.slice(p + key.length).match(/^[+-]?(?:0x[0-9a-f]+|\d*\.?\d+)/i);
        return m ? Number(m[0]) : null;
      };
      const slot = f('slot');
      const kind = f('kind');
      if (slot && kind) {
        out.push({
          id, slot, kind,
          // null  -> no kit field: a game skin from Md, whose real kit id is
          //          "our:" + id (jd + e.id in the bundle).
          // ''    -> a vanilla knife, which paints with no kit at all.
          kit: f('kit'),
          wmin: n('wmin') != null ? n('wmin') : 0,
          wmax: n('wmax') != null ? n('wmax') : 1,
          label: String(id).replace(/^[a-z0-9]+_/, '').replace(/_/g, ' ')
            .replace(/\b\w/g, c => c.toUpperCase())
        });
        i = k;
      }
    }
    return out;
  }
  function skinCatalogueBuild(skins) {
    skinCatalogue.skins = skins;
    skinCatalogue.bySlot = new Map();
    for (const skin of skins) {
      if (!skinCatalogue.bySlot.has(skin.slot)) {
        skinCatalogue.bySlot.set(skin.slot, []);
      }
      skinCatalogue.bySlot.get(skin.slot).push(skin);
    }
    skinCatalogue.loaded = true;
    // The section is rendered before the fetch lands, so repaint it now or the
    // panel stays empty until the user leaves the tab and comes back.
    try { renderPage(); } catch {}
  }

  function skinCatalogueLoad(force) {
    if (skinCatalogue.loading || (skinCatalogue.loaded && !force)) return;
    skinCatalogue.loading = true;
    skinCatalogue.error = '';
    fetch(skinCatalogueUrl())
      .then(response => {
        if (!response.ok) throw Error('HTTP ' + response.status);
        return response.text();
      })
      .then(text => {
        // Clear the loading flag first: skinCatalogueBuild repaints the panel,
        // and while this is still true the repaint would re-add the "Loading
        // skin catalogue..." note and nothing would remove it afterwards.
        skinCatalogue.loading = false;
        skinCatalogueBuild(skinParseCatalogue(text));
      })
      .catch(error => {
        skinCatalogue.error = String(error?.message || error).slice(0, 160);
        skinCatalogue.loading = false;
        // Repaint so the error is visible without leaving the tab.
        try { renderPage(); } catch {}
      });
  }

  // A pretty, stable name for any slot: knife slots keep their own labels.
  const skinSlotLabel = slot => {
    if (slot === 'knife') return 'Knife';
    if (slot.startsWith('knife_')) return titlecase(slot.replace('knife_', '')) + ' Knife';
    return (weaponNames[slot] || titlecase(slot));
  };

  // Slots the picker offers. Guns use their own catalogue slot; knives are
  // collapsed into one 'knife' entry because the hook keys them by the logical
  // weapon id, not by knife_t/knife_ct.
  function skinPickerSlots() {
    const slots = [];
    const knives = [];
    for (const [slot, list] of skinCatalogue.bySlot) {
      if (!list.length) continue;
      if (list.every(skin => skin.kind === 'knife')) knives.push(...list);
      else slots.push([slot, list]);
    }
    if (knives.length) slots.push(['knife', knives]);
    return slots;
  }

  // The kit string the painter actually expects. Game skins (Md) are registered
  // as kit: "our:" + id, vanilla knives as kit: "" which means no paint.
  function skinPaintKit(skin) {
    if (!skin) return null;
    if (skin.kit == null) return 'our:' + skin.id;
    return skin.kit || null;
  }

  function skinProfileFor(weaponId) {
    if (!cfg.skinChangerNew || !weaponId) return null;
    return cfg.skinProfiles?.[weaponId] || null;
  }

  function backupSkinState(state) {
    if (skinStateBackups.has(state)) return;
    const backup={};
    for (const key of ['skinOverride','skinItem','shownSkin','shownSet']) {
      backup[key]={had:Object.prototype.hasOwnProperty.call(state,key),value:state[key]};
    }
    skinStateBackups.set(state,backup);
  }

  function restoreSkinStates() {
    for (const [state,backup] of skinStateBackups) {
      for (const [key,data] of Object.entries(backup)) {
        if (data.had) state[key]=data.value;
        else delete state[key];
      }
    }
    skinStateBackups.clear();
    skinAppliedState=null;
  }

  function installSkinChangerHooks(g) {
    if (g.__amnesisSkinHook || typeof g._povLoadout!=='function' ||
        typeof g._ownGloves!=='function') return;
    const originalPov=g._povLoadout;
    const originalGloves=g._ownGloves;
    g._povLoadout=function(entity,...args) {
      const base=originalPov.call(this,entity,...args);
      // Rewritten skin changer first: it replaces the paint for the weapon the
      // player is actually holding, per slot, with the game's own skin ids.
      if (cfg.skinChangerNew&&(entity==null||entity===this.player)) {
        // Keyed by the LOGICAL weapon id ('ak47', 'knife', 'glock'...) so the
        // profiles the UI writes line up with what the hook reads.
        const logical=this.weapons?.current;
        const profile = logical ? skinProfileFor(logical) : null;
        if (profile) {
          const out = { ...base, paintOpts: { ...(base.paintOpts || {}) } };
          if (profile.id) {
            // The kit id the painter resolves, not the raw skin id.
            const skin = skinCatalogue.skins.find(s => s.id === profile.id);
            const kit = skinPaintKit(skin);
            out.paintOpts.kit = kit;
            out.paintOpts.item = {
              wear: Math.max(0, Math.min(1, Number(profile.wear) || 0)),
              seed: profile.seed == null ? 0 : Math.max(0, Number(profile.seed) | 0),
              // The game caches painted textures under kit|uid||seed. Without a
              // wear-derived uid, changing only the float reuses the cached
              // texture and the new wear never reaches the skin.
              uid: 'w' + Math.max(0, Math.min(1, Number(profile.wear) || 0)).toFixed(3)
            };
          } else {
            delete out.paintOpts.kit;
            delete out.paintOpts.item;
          }
          // Knife skins paint only on the knife's own slot model. The paint
          // driven through the generic knife_ct/knife_t model never lands, so
          // a butterfly/karambit/m9 skin must also swap the model id. The
          // default ids are restored when no skin is applied.
          if (logical === 'knife') {
            const knifeSkin = profile.id
              ? skinCatalogue.skins.find(s => s.id === profile.id) : null;
            const slot = knifeSkin && knifeSkin.kind === 'knife'
              ? knifeSkin.slot : null;
            out.wid = slot || (base && base.wid) ||
              (this.player?.team === 'T' ? 'knife_t' : 'knife_ct');
          }
          // Gloves are left alone: the game resolves them through _ownGloves
          // and dropping them here would make equipped gloves vanish.
          return out;
        }
      }
      if (!cfg.skinChanger||(entity&&entity!==this.player)||!base) return base;
      const out={...base,paintOpts:{...(base.paintOpts||{})}};
      const logical=this.weapons?.current;
      const knifeModel=effectiveKnifeModel();
      if (cfg.skinCurrentMode==='default') {
        delete out.paintOpts.kit;delete out.paintOpts.item;
      }
      if (logical==='knife') {
        if (knifeModel==='default') {
          out.wid=this.player?.team==='T'?'knife_t':'knife_ct';
        } else if (SKIN_KNIFE_MODELS.includes(knifeModel)) {
          out.wid=knifeModel;
        }
      }
      return out;
    };
    g._ownGloves=function(...args) {
      const gloveModel=effectiveGloveModel();
      if (!cfg.skinChanger||gloveModel==='native') {
        return originalGloves.apply(this,args);
      }
      if (gloveModel==='default') return null;
      return {model:gloveModel,kit:'',item:{wear:0,seed:0}};
    };
    g.__amnesisSkinHook={originalPov,originalGloves};
  }

  function refreshSkinChanger(g) {
    g._kx7Weapon=null;g._kx7Paint=null;
    // Each step is independent: one throwing step must not abort the rest of
    // the refresh (and, inside the frame loop, the whole frame).
    const safe=(fn)=>{try{fn();}catch{}};
    const current=g.weapons?.current;
    safe(()=>{ if (current) g.viewmodel?.setWeapon?.(current); });
    safe(()=>g.syncOwnGloves?.());
    safe(()=>g.hud?.updateWeapon?.());
    safe(()=>{ if (typeof tp!=='undefined') { tp.weapon=null;tp.paint=null;tp.glove=null; } });
  }

  function updateRuntimeSkinChanger(g) {
    const previousSignature=skinLastSignatures.get(g);
    // The rewritten skin changer drives the same _povLoadout hook, so it must
    // be installed even when the old changer is disabled.
    installSkinChangerHooks(g);
    // A changed profile has to repaint the current weapon.
    if (cfg.skinChangerNew) {
      // The catalogue is fetched over the network, so a skin saved from a
      // previous session would sit unpainted until the fetch lands. Including
      // the catalogue size in the key makes the arrival repaint the weapon
      // instead of waiting for the user to touch something.
      const key = Object.keys(cfg.skinProfiles||{})
        .map(slot => slot + ':' + (cfg.skinProfiles[slot]?.id || '') +
          ':' + (cfg.skinProfiles[slot]?.wear || 0) +
          ':' + (cfg.skinProfiles[slot]?.seed || 0)).join('|') +
        '#' + skinCatalogue.skins.length;
      if (skinNewSignatures.get(g) !== key) {
        skinNewSignatures.set(g, key);
        refreshSkinChanger(g);
      }
      return;
    }
    if(!cfg.skinChanger){
      if(previousSignature==='disabled'&&!skinAppliedState)return;
      const hadActive=!!skinAppliedState||
        (previousSignature!==undefined&&previousSignature!=='disabled');
      restoreSkinStates();
      skinLastSignatures.set(g,'disabled');
      if(hadActive)refreshSkinChanger(g);
      return;
    }
    const current=g.weapons?.current;
    // The game resolves the weapon id before it reads per-weapon state:
    // _povLoadout does co(current, team) -> 'knife_ct', while weapons.current
    // is the logical 'knife'. Writing the override to the logical key leaves
    // the paint invisible, so resolve the id the game actually reads.
    let resolvedWid=null;
    try {
      const originalPov=g.__amnesisSkinHook&&g.__amnesisSkinHook.originalPov;
      const base=originalPov?originalPov.call(g,g.player):null;
      resolvedWid=base&&base.wid;
    } catch {}
    const state=(resolvedWid||current)?g.weapons?.state?.(resolvedWid||current):null;
    const knifeModel=effectiveKnifeModel();
    const gloveModel=effectiveGloveModel();
    const signature=[cfg.skinChanger,cfg.skinCurrentMode,
      knifeModel,gloveModel,current,skinRandomNonce,
      // Re-apply once the catalogue arrives: skinRecord needs it to build a
      // kit the game will actually resolve.
      skinCatalogue.skins.length].join('|');
    const needsState=cfg.skinChanger&&
      (cfg.skinCurrentMode==='default'||
       (current==='knife'&&SKIN_KNIFE_MODELS.includes(knifeModel)));
    if (previousSignature===signature&&
        (!needsState||skinAppliedState===state)) return;
    restoreSkinStates();
    if (needsState&&state) {
      backupSkinState(state);
      if (current==='knife'&&SKIN_KNIFE_MODELS.includes(knifeModel)) {
        const skin=skinRecord(knifeModel);
        state.skinOverride=skin;state.skinItem={wear:0,seed:0};
        state.shownSkin=skin;state.shownSet=true;
      } else {
        state.skinOverride='default';state.skinItem=null;
        state.shownSkin=null;state.shownSet=true;
      }
      skinAppliedState=state;
    }
    skinLastSignatures.set(g,signature);
    refreshSkinChanger(g);
  }

  // =====================================================
  // MODEL / AGENT CHANGER
  // =====================================================
  // Replaces the rendered character with any glTF/GLB the user supplies while
  // leaving the engine's own rig (bones, hitboxes, weapon mount, animation
  // state) intact, so aim, ESP and hitboxes keep working.
  // The bundle never exposes its THREE or GLTFLoader, so a matching build is
  // pulled from a CDN; the loaded scene is grafted onto the agent root.
  const MODEL_SOURCES = {
    three: [
      'https://cdn.jsdelivr.net/npm/three@0.170.0/+esm',
      'https://esm.sh/three@0.170.0',
      'https://unpkg.com/three@0.170.0/build/three.module.js'
    ],
    loader: [
      'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js/+esm',
      'https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js',
      'https://unpkg.com/three@0.170.0/examples/jsm/loaders/GLTFLoader.js'
    ]
  };

  const MODEL_LIBRARY = [
    { name: 'Soldier', url: 'https://threejs.org/examples/models/gltf/Soldier.glb' },
    { name: 'Robot', url: 'https://threejs.org/examples/models/gltf/RobotExpressive/RobotExpressive.glb' },
    { name: 'Xbot', url: 'https://threejs.org/examples/models/gltf/Xbot.glb' },
    { name: 'Michelle', url: 'https://threejs.org/examples/models/gltf/Michelle.glb' }
  ];

  // Runtime state. 'applied' is keyed by the game's own agent object, so a
  // recycled or replaced rig is re-detected by the sweep instead of leaking.
  const modelChanger = {
    three: null, loader: null, gltf: null, name: '',
    error: '', loading: false, mixer: null,
    applied: new Map(), sweepAt: 0, lastFrame: 0, url: '', fit: null, debug: null,
    synth: new Map()
  };

  // Load a module from the first source that answers, so a single CDN outage
  // never takes the model changer down.
  async function modelChangerImport(sources, pick) {
    let lastError;
    for (const source of sources) {
      try {
        const mod = await import(source);
        if (mod && mod[pick]) return mod;
      } catch (error) { lastError = error; }
    }
    throw lastError || Error('No source responded.');
  }

  async function modelChangerPrepare() {
    if (modelChanger.three && modelChanger.loader) return true;
    modelChanger.loading = true;
    modelChanger.error = '';
    try {
      modelChanger.three = await modelChangerImport(MODEL_SOURCES.three, 'Object3D');
      modelChanger.loader =
        (await modelChangerImport(MODEL_SOURCES.loader, 'GLTFLoader')).GLTFLoader;
    } catch (error) {
      modelChanger.error = 'GLTF runtime unavailable: ' + String(error?.message || error);
    } finally { modelChanger.loading = false; }
    return !!(modelChanger.three && modelChanger.loader);
  }

  // Short on-screen confirmation so a load failure is visible in game, not
  // only in the menu.
  function modelChangerNotice(text, color) {
    let node = modelChangerNoticeNode;
    if (!node) {
      node = modelChangerNoticeNode = document.createElement('div');
      node.style.cssText = 'position:fixed;left:50%;top:72px;transform:translateX(-50%);' +
        'z-index:2147483645;pointer-events:none;padding:8px 14px;border-radius:6px;' +
        'font:600 13px/1.3 Inter,system-ui,sans-serif;letter-spacing:.2px;' +
        'background:rgba(8,10,14,.92);border:1px solid rgba(255,255,255,.16);color:#eaeaf0';
    }
    node.textContent = 'AMNESIS Model Changer: ' + text;
    node.style.borderColor = color || cfg.accent;
    node.style.display = text ? 'block' : 'none';
    clearTimeout(modelChangerNoticeTimer);
    if (text) {
      modelChangerNoticeTimer = setTimeout(() => {
        if (modelChangerNoticeNode) modelChangerNoticeNode.style.display = 'none';
      }, 6000);
    }
  }
  let modelChangerNoticeNode = null;
  let modelChangerNoticeTimer = 0;

  // Measure a loaded glTF scene and work out the scale/offset that makes it a
  // human character standing on the agent root's origin. Handles models
  // authored in centimetres or at scene scale by normalising when the raw
  // height is implausible.
  function modelChangerFit(host, scale, offset) {
    const three = modelChanger.three;
    if (!three) return { scale, position: [0, offset, 0] };
    try {
      const box = new three.Box3().setFromObject(host);
      const size = new three.Vector3();
      box.getSize(size);
      const center = box.getCenter(new three.Vector3());
      const rawHeight = size.y;
      const span = Math.max(size.x, size.y, size.z) || 1;
      const targetHeight = Math.max(.3, Math.min(4, Number(cfg.modelChangerHeight) || 1.83));
      const auto = rawHeight > .001 && rawHeight < 500 ? targetHeight / rawHeight :
        targetHeight / span;
      const finalScale = scale *
        (Number.isFinite(auto) && auto > 0 ? auto : 1 / span);
      modelChanger.fit = {
        raw: [size.x, size.y, size.z].map(v => +v.toFixed(2)),
        height: +(rawHeight * finalScale).toFixed(2)
      };
      return {
        scale: finalScale,
        position: [-center.x * finalScale, -box.min.y * finalScale + offset, -center.z * finalScale]
      };
    } catch {
      modelChanger.fit = { raw: null, height: null };
      return { scale, position: [0, offset, 0] };
    }
  }

  function modelChangerClear(reveal = true) {
    const { applied } = modelChanger;
    for (const [agent, state] of applied) {
      try { state.host.parent?.remove(state.host); } catch {}
      try { state.marker?.parent?.remove(state.marker); } catch {}
      if (reveal) for (const mesh of state.hidden) { try { mesh.visible = true; } catch {} }
    }
    applied.clear();
    modelChanger.mixer = null;
  }

  function modelChangerLoad(url, label) {
    const target = String(url || '').trim();
    if (!target) return;
    if (target === modelChanger.url && modelChanger.gltf) return;
    modelChanger.error = '';
    modelChanger.loading = true;
    modelChangerPrepare()
      .then(ready => {
        if (!ready) { modelChanger.loading = false; return; }
        return new modelChanger.loader().loadAsync(target);
      })
      .then(gltf => {
        if (!gltf) return;
        modelChanger.url = target;
        modelChanger.gltf = gltf;
        modelChanger.name = String(label || decodeURIComponent(
          target.split('/').pop() || target)).slice(0, 64);
        modelChangerClear();
        modelChanger.loading = false;
        modelChangerNotice(modelChanger.name + ' loaded - be in a live match to see it',
          '#4dff6a');
      })
      .catch(error => {
        modelChanger.gltf = null;
        modelChanger.name = '';
        modelChanger.error = String(error?.message || error).slice(0, 180);
        modelChanger.loading = false;
        modelChangerNotice('load failed - ' + modelChanger.error, '#ff3b4a');
      });
  }

  // Which entities receive the replacement model.
  function modelChangerWants(entity, game) {
    const player = game?.player;
    if (!player) return false;
    const scope = cfg.modelChangerScope;
    if (entity === player) return scope !== 'enemies';
    if (scope === 'all') return true;
    const teammates = player.team != null && entity.team === player.team;
    if (scope === 'team') return teammates;
    if (scope === 'enemies') return !teammates;
    return false;
  }

  // Hide the stock character's own geometry - never meshes mounted on a bone, so
  // weapons, gloves and the C4 keep rendering. The game re-shows rig meshes on
  // revive(), LOD switches and corpse hand-over, so this runs every sweep and
  // every mesh ever hidden is remembered so it can be restored on release.
  function modelChangerHideStock(agent, hiddenSet) {
    const isMountedOnBone = object => {
      let parent = object.parent;
      while (parent) {
        if (parent.isBone) return true;
        parent = parent.parent;
      }
      return false;
    };
    let count = 0;
    agent.model?.traverse(object => {
      const isCharacterGeometry = object.isSkinnedMesh === true ||
        (object.isMesh === true && !isMountedOnBone(object));
      if (!isCharacterGeometry) return;
      hiddenSet.add(object);
      if (object.visible) {
        object.visible = false;
        count++;
      }
    });
    return count;
  }

  function modelChangerApply(agent, isLocal) {
    const { three, gltf, applied } = modelChanger;
    if (!three || !gltf || !agent?.root) return;

    let state = applied.get(agent);
    if (state) {
      // Re-assert the hide and the transform; the game can re-show the rig at
      // any time, and an applied model must never fall behind its character.
      modelChangerHideStock(agent, state.hidden);
      modelChangerFollow(state);
      state.mixer = modelChanger.mixer;
      return;
    }

    const host = gltf.scene.clone(true);
    host.name = 'amnesis-model-changer';
    // glTF packets often carry lights and cameras (env probes, rig cams). A
    // foreign light inside the game's scene would change its whole lighting
    // pass, and a GLB camera can hijack nothing but adds draw calls.
    const trimmed = [];
    host.traverse(object => {
      if (object.isCamera || object.isLight) trimmed.push(object);
    });
    for (const object of trimmed) object.parent?.remove(object);
    // Some exporters ship nodes pre-hidden, which would render nothing at all.
    host.traverse(object => {
      object.visible = true;
      object.frustumCulled = false;
    });
    // Scale and offset the replacement so a human character stands on the agent root
    // origin: feet on the ground, correct height, centred on the body.
    const offset = Math.max(-2, Math.min(2, Number(cfg.modelChangerOffset) || 0));
    const fit = modelChangerFit(host,
      Math.max(.05, Math.min(20, Number(cfg.modelChangerScale) || 1)), offset);
    const local = new three.Matrix4().compose(
      new three.Vector3(fit.position[0], fit.position[1], fit.position[2]),
      new three.Quaternion(),
      new three.Vector3(fit.scale, fit.scale, fit.scale));
    host.matrixAutoUpdate = false;
    host.matrix.copy(local);
    host.matrixWorldNeedsUpdate = true;
    host.visible = true;

    // Parent ownership is decided in modelChangerFollow: it keeps the host next to
    // the agent root in the scene (the game re-culls agent.root.visible every
    // frame, so a child of the root would be hidden along with it).
    state = {
      host, hidden: new Set(), model: agent.model, mixer: null, agent, local,
      temp: new three.Matrix4(), identity: new three.Matrix4(),
      isLocal: !!isLocal,
      marker: cfg.modelChangerMarker ? modelChangerMarker(three, window.game) : null
    };
    modelChangerHideStock(agent, state.hidden);
    applied.set(agent, state);
    modelChangerFollow(state);

    try {
      modelChanger.mixer = new three.AnimationMixer(host);
      state.mixer = modelChanger.mixer;
      if (cfg.modelChangerAnim && gltf.animations?.length) {
        const clips = gltf.animations.filter(clip =>
          !/t_?pose|tpose|bind|neutr/i.test(clip.name || ''));
        const clip = clips.find(entry => /idle|walk|run|dance|move/i.test(entry.name || '')) ||
          clips[0] || gltf.animations[0];
        modelChanger.mixer.clipAction(clip).play();
      }
    } catch { /* Models without animations just pose. */ }
  }

  // A bright wireframe at the character's feet. matrixAutoUpdate is off on it so
  // the copied matrix survives the renderer's pass, and it proves whether the
  // transform is right and whether anything of the model draws at all.
  function modelChangerMarker(three, game) {
    const group = new three.Group();
    const body = new three.Mesh(
      new three.BoxGeometry(.55, 1.83, .4),
      new three.MeshBasicMaterial({ color: 0xff3b4a, wireframe: true }));
    body.position.y = .915;
    const fill = new three.Mesh(
      new three.BoxGeometry(.55, 1.83, .4),
      new three.MeshBasicMaterial({
        color: 0xff3b4a, transparent: true, opacity: .12, depthTest: false
      }));
    fill.position.y = .915;
    group.add(body, fill);
    group.traverse(object => {
      object.frustumCulled = false;
      object.renderOrder = 999;
    });
    group.matrixAutoUpdate = false;
    group.visible = true;
    if (game?.scene) game.scene.add(group);
    return group;
  }

  function modelChangerFollow(state) {
    const agent = state.agent, root = agent?.root;
    if (!root) return;
    const isLocalAgent = state.isLocal;
    // Our own root for the local player: position it from the entity every
    // frame, using the game's own setTransform convention (yaw + PI).
    if (agent.synthetic) {
      const p = agent.entity;
      if (!p) return;
      root.position.set(
        Number(p.x) || 0, Number(p.y) || 0, Number(p.z) || 0);
      root.rotation.y = (Number(p.yaw) || 0) + Math.PI;
    }
    // Your own body is invisible to you in first person, so the local player's
    // model must not fill the camera either. Distance from the camera is the
    // reliable signal: the eye sits about 1.6 m above the feet root in first
    // person, and roughly 3 m behind it in third person.
    if (isLocalAgent) {
      const cam = window.game?.camera;
      if (cam) {
        const dx = (Number(root.position.x) || 0) - cam.position.x;
        const dy = (Number(root.position.y) || 0) - cam.position.y;
        const dz = (Number(root.position.z) || 0) - cam.position.z;
        const inside = Math.sqrt(dx * dx + dy * dy + dz * dz) < 2.1;
        state.host.visible = !inside || !!cfg.modelChangerFirstPerson;
        if (state.marker) state.marker.visible = state.host.visible;
      }
    }
    const parent = root.parent;
    // Which world matrix to compose against. Normally the root's parent, but
    // the local player's rig is often detached from the scene while you are
    // alive and in first person, so fall back to identity there - the game
    // still keeps root.matrix current from its own setTransform(), and
    // identity is exactly the scene's world matrix.
    let parentWorld;
    if (parent) {
      if (state.host.parent && state.host.parent !== parent) {
        state.host.parent.remove(state.host);
      }
      if (state.host.parent !== parent) parent.add(state.host);
      parentWorld = parent.matrixWorld;
    } else {
      // Pooled or detached agent: park the host on the game scene and keep
      // following via the root's own matrix instead of dropping it.
      const fallback = window.game?.scene;
      if (fallback && state.host.parent !== fallback) fallback.add(state.host);
      parentWorld = state.identity;
    }
    try { root.updateMatrix(); } catch {}
    // Compose the current frame's transform ourselves: updateMatrixWorld() on
    // the root would walk the whole rig every frame, and matrixWorld is only
    // refreshed by the renderer after this callback runs.
    state.temp.multiplyMatrices(parentWorld, root.matrix).multiply(state.local);
    state.host.matrix.copy(state.temp);
    state.host.matrixWorldNeedsUpdate = true;
    // The marker sits on the character's feet with no fit transform applied, so
    // a correct box plus an invisible model points at the model file.
    if (state.marker) {
      state.marker.matrix.copy(parentWorld).multiply(root.matrix);
      state.marker.matrixWorldNeedsUpdate = true;
    }
  }

  function modelChangerRelease(agent) {
    const state = modelChanger.applied.get(agent);
    if (!state) return;
    try { state.host.parent?.remove(state.host); } catch {}
    try { state.marker?.parent?.remove(state.marker); } catch {}
    for (const mesh of state.hidden) { try { mesh.visible = true; } catch {} }
    modelChanger.applied.delete(agent);
  }

  // The local player never gets a character rig on the live build (the game
  // only queues one for bodies it intends to draw), so a replacement has
  // nothing to graft onto. Drive one from the player's own transform instead:
  // a root we own, positioned from x/y/z/yaw every frame. Nothing in the game
  // is modified, so no stock body can appear either.
  function modelChangerSynthetic(three, entity) {
    const existing = modelChanger.synth.get(entity);
    if (existing?.root) return existing;
    const root = new three.Group();
    root.name = 'amnesis-model-changer-root';
    const agent = { root, model: null, bones: {}, synthetic: true, entity };
    modelChanger.synth.set(entity, agent);
    return agent;
  }

  // Find a player's real character rig. The property is kx7Agent in this build,
  // but the local player's rig can live under a different name, so fall back to
  // scanning the entity's own properties for anything that looks like a rig.
  // The hit is cached per entity so the scan costs one Object.keys() once.
  const modelChangerRigKeys = new WeakMap();
  function modelChangerFindRig(entity) {
    if (!entity) return null;
    // Only positive hits are cached: a player can gain a rig at any time
    // (the game builds the local player's lazily), so a miss must be retried.
    const cachedKey = modelChangerRigKeys.get(entity);
    if (cachedKey !== undefined) {
      const rig = entity[cachedKey];
      return rig?.root ? rig : null;
    }
    const known = characterAgent(entity) || entity?.kx7Agent;
    if (known?.root) {
      modelChangerRigKeys.set(entity, 'kx7Agent');
      return known;
    }
    let found = null;
    try {
      for (const key of Object.keys(entity)) {
        const value = entity[key];
        // A rig is an object with a scene root and a bone map.
        if (value && typeof value === 'object' &&
            value.root && typeof value.root === 'object' &&
            value.bones && typeof value.bones === 'object') {
          found = { key, rig: value };
          break;
        }
      }
    } catch {}
    if (found) {
      modelChangerRigKeys.set(entity, found.key);
      return found.rig?.root ? found.rig : null;
    }
    return null;
  }

  function modelChangerSweep(game) {
    const agents = [game.player, ...characterEntities(game)];
    const live = new Set();
    let seen = 0, withModel = 0, rootHidden = 0, detached = 0;
    let mine = false;
    for (const entity of agents) {
      if (!entity) continue;
      // The real rig first, so the stock body gets hidden and replaced the same
      // way as every other player. Only the local player can end up with none.
      let agent = modelChangerFindRig(entity);
      if (!agent && entity === game.player) {
        agent = modelChangerSynthetic(modelChanger.three, entity);
      }
      if (!agent?.root) continue;
      live.add(agent);
      seen++;
      if (agent.model) withModel++;
      if (agent.root.visible === false) rootHidden++;
      // A detached root means the game is not drawing this rig, so the model
      // keeps following via the root matrix instead of the scene matrix.
      if (!agent.root.parent) detached++;
      if (entity === game.player) mine = true;
      if (cfg.modelChanger && modelChangerWants(entity, game)) {
        modelChangerApply(agent, entity === game.player);
        // The game re-culls every agent root each frame, so a build that hides
        // the player's own body (first person, specating, occlusion) would also
        // hide the replacement. Re-assert it from the agent's own update, which
        // runs after cullAgents.
        if (cfg.modelChangerForce && typeof agent.update === 'function' &&
            !agent.__amnesisModelVisible) {
          agent.__amnesisModelVisible = true;
          const nativeUpdate = agent.update;
          agent.update = function (...args) {
            const result = nativeUpdate.apply(this, args);
            if (cfg.modelChanger && cfg.modelChangerForce) {
              try { this.root.visible = true; } catch {}
            }
            return result;
          };
        }
      } else if (modelChanger.applied.has(agent)) {
        modelChangerRelease(agent);
      }
    }
    // Agents are recycled between matches and dead players are removed from the
    // entity list, so release anything that is no longer part of this match.
    for (const agent of [...modelChanger.applied.keys()]) {
      if (!live.has(agent)) modelChangerRelease(agent);
    }
    // A synthetic root is only a stand-in. If the game ever builds a real rig
    // for that player (death cam, spectating), drop ours so they don't overlap.
    for (const [entity, synth] of [...modelChanger.synth]) {
      const real = modelChangerFindRig(entity);
      if (real?.root) {
        modelChanger.realRig = real;   // remembered for the handover
        modelChangerRelease(synth);
        modelChanger.synth.delete(entity);
      } else if (!game.player || entity !== game.player) {
        modelChangerRelease(synth);
        modelChanger.synth.delete(entity);
      }
    }
    modelChanger.debug = {
      seen, withModel, rootHidden, applied: modelChanger.applied.size,
      detached, mine, scope: cfg.modelChangerScope,
      state: String(game.state), alive: !!game.player?.alive
    };
    if (cfg.modelChanger && modelChanger.gltf && seen === 0) {
      modelChangerNotice('no characters in this screen - join a match and spawn',
        '#ffb347');
    } else if (cfg.modelChanger && modelChanger.gltf && seen > 0 &&
        modelChanger.applied.size === 0) {
      modelChangerNotice('model loaded but scope excludes these characters', '#ffb347');
    }
  }

  let modelChangerFrame;
  (modelChangerFrame = function frame(now) {
    requestAnimationFrame(modelChangerFrame);
    const game = window.game;
    if (!game) return;
    try {
      if (!cfg.modelChanger || !modelChanger.gltf) {
        if (modelChanger.applied.size) modelChangerClear();
        modelChanger.lastFrame = now;
        return;
      }
      if (now - modelChanger.sweepAt > 200) {
        modelChanger.sweepAt = now;
        modelChangerSweep(game);
      }
      // Mirror the agent transform every frame so the model tracks the character
      // even while the game keeps the agent root culled.
      for (const state of modelChanger.applied.values()) {
        try { modelChangerFollow(state); } catch {}
      }
      const delta = Math.max(0, Math.min(.1, (now - (modelChanger.lastFrame || now)) / 1000));
      if (cfg.modelChangerAnim && modelChanger.mixer) modelChanger.mixer.update(delta);
    } catch (error) {
      console.warn('[AMNESIS Model Changer]', error);
    }
    modelChanger.lastFrame = now;
  })(0);

  // =====================================================
  // NO HITBOX
  // =====================================================
  // Clears the local player's own collision capsules so bullets this client
  // simulates pass straight through. The engine reads a fixed field name off
  // the entity (kx7Agent), so that is the one that has to be emptied; an empty
  // array also survives the engine's lazy rebuild ([]||=build() keeps []).
  // Scope, stated plainly: the bullet loop skips the shooter and walks the
  // shooter's own entity list, so a shot that hits you is simulated on the
  // other client and validated by the server. This therefore only removes
  // hitboxes for locally simulated shooters - i.e. bots in a practice match.
  // It cannot make you unhittable to real players online.
  const noHitboxState = new WeakMap();
  function noHitboxRig(entity) {
    // The field the bullet engine actually reads first; a fallback scan keeps
    // working if a build moves the local player's rig to another key.
    const direct = entity && entity.kx7Agent;
    if (direct && direct.bones) return direct;
    const scanned = modelChangerFindRig(entity);
    return scanned && scanned.bones ? scanned : null;
  }
  function updateNoHitbox(g) {
    const player = g?.player;
    if (!player) return;
    const rig = noHitboxRig(player);
    if (!rig) return;
    const st = noHitboxState.get(player) || { on: false, original: undefined };
    if (cfg.noHitbox) {
      if (!st.on) {
        // Save whatever the engine built the first time, then gut it.
        st.original = Array.isArray(rig._hitboxes) && rig._hitboxes.length
          ? rig._hitboxes : undefined;
        st.on = true;
        noHitboxState.set(player, st);
      }
      // The engine also caches world-space capsules per entity; drop those so a
      // stale cache can't keep answering hit tests.
      player._hbCaps = undefined;
      player._hbSerial = undefined;
      rig._hitboxes = [];
    } else if (st.on) {
      st.on = false;
      noHitboxState.set(player, st);
      // Restore the engine's own collection; undefined makes it rebuild lazily.
      rig._hitboxes = st.original;
      player._hbCaps = undefined;
      player._hbSerial = undefined;
    }
  }

  function updateRuntimeFeatures(g) {
    updateRuntimeSkinChanger(g);
    updateNoHitbox(g);
    updateLagSpikeSchedule(g);
    const ctl=g.modeCtl;
    const round=ctl?.roundNum??ctl?.round;
    if(!sessionScopeState.initialized){
      Object.assign(sessionScopeState,{game:g,controller:ctl,round,initialized:true});
    } else {
      const matchChanged=cfg.sessionStatsScope==='match'&&
        (sessionScopeState.game!==g||(ctl&&sessionScopeState.controller&&
         sessionScopeState.controller!==ctl));
      const roundChanged=cfg.sessionStatsScope==='round'&&round!=null&&
        sessionScopeState.round!=null&&round!==sessionScopeState.round;
      if(matchChanged||roundChanged){sessionStats.kills=0;sessionStats.damage=0;}
      sessionScopeState.game=g;if(ctl)sessionScopeState.controller=ctl;
      if(round!=null)sessionScopeState.round=round;
    }
    fpsFrames++;
    const fpsNow=performance.now();
    if (fpsNow-fpsLast>=500) {
      fpsValue=Math.round(fpsFrames*1000/(fpsNow-fpsLast));
      fpsFrames=0;fpsLast=fpsNow;
    }
    const hudTick=fpsNow>=runtimeHudNext;
    if (hudTick) runtimeHudNext=fpsNow+200;
    if (cfg.localTracers) {
      if (!runtimeTracerOriginals.has(g)) runtimeTracerOriginals.set(g, g.fpTracers);
      g.fpTracers = true;
    } else if (runtimeTracerOriginals.has(g)) {
      g.fpTracers = runtimeTracerOriginals.get(g);
      runtimeTracerOriginals.delete(g);
    }

    const xh = g.hud?.xh;
    if (xh && cfg.forceHitmarkers) {
      if (!runtimeHitmarkerOriginals.has(xh)) runtimeHitmarkerOriginals.set(xh, xh.hit);
      xh.hit = 1;
    } else if (xh && runtimeHitmarkerOriginals.has(xh)) {
      xh.hit = runtimeHitmarkerOriginals.get(xh);
      runtimeHitmarkerOriginals.delete(xh);
    }

    const camera = g.camera;
    if (camera && cfg.fovOverride) {
      if (!runtimeFovOriginals.has(g)) runtimeFovOriginals.set(g, g.baseFov);
      const fov = Math.max(60, Math.min(130, Number(cfg.cameraFov) || 90));
      g.baseFov = fov;
      if (!g.scoped && camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix?.();
      }
    } else if (camera && runtimeFovOriginals.has(g)) {
      const fov = runtimeFovOriginals.get(g);
      g.baseFov = fov;
      if (!g.scoped) {
        camera.fov = fov;
        camera.updateProjectionMatrix?.();
      }
      runtimeFovOriginals.delete(g);
    }

    if (cfg.removeFlash && g.player) {
      const p = g.player;
      p.flashStart = 0; p.flashDur = 0; p.flashUntil = 0;
      p.flashBlindUntil = 0; p.flashRamp = false;
      g._flashSnap = null;
      if (g.hud?.flashEl) g.hud.flashEl.style.opacity = 0;
      if (g.hud?.flashImg) g.hud.flashImg.style.opacity = 0;
    }

    const smokeOv = g.hud?.smokeOv;
    if (smokeOv) {
      const visibility=cfg.noSmoke?'hidden':'';
      if(smokeOv.style.visibility!==visibility)smokeOv.style.visibility=visibility;
    }
    if (cfg.noSmoke && Array.isArray(g.grenadeMgr?.smokes)) {
      for (const smoke of g.grenadeMgr.smokes) {
        smoke.handle?.stop?.();
        if (smoke.cloud) g.grenadeMgr._releaseCloud?.(smoke.cloud);
        smoke.cloud = null; smoke.sprites = null; smoke.job = null;
        smoke.until = g.time;
      }
    }

    const scopeEl = g.hud?.scopeEl;
    if (scopeEl) {
      const visibility=cfg.noScopeOverlay?'hidden':'';
      if(scopeEl.style.visibility!==visibility)scopeEl.style.visibility=visibility;
    }

    const hudRoot=g.hud?.root;
    if (hudRoot) {
      const hidden=cfg.hideNativeHud&&g.state==='playing'&&
        !(hudRoot.classList?.contains('inmenu')||g.hud?.pauseMode||g.hud?.buyOpen);
      const visibility=hidden?'hidden':'';
      if(hudRoot.style.visibility!==visibility)hudRoot.style.visibility=visibility;
    }

    if (pendingInspect) {
      const weapons=g.weapons,now=performance.now();
      if (!cfg.autoInspectKill||now>pendingInspect.expires||!g.player?.alive||
          weapons?.current!==pendingInspect.weapon) pendingInspect=null;
      else if (!weapons.reloading&&(Number(weapons.drawT)||0)<=0&&
          !(Number(weapons.scopeLevel)>0)&&
          !weapons.grenadeCooking&&!weapons.charging&&
          g.time>=(weapons.nextFire||0)&&!g.viewmodel?.action) {
        g.viewmodel?.inspect?.();
        g.kx7?.inspect?.({deploying:false});
        pendingInspect=null;
      }
    }

    if (cfg.watermark) {
      if (!watermarkEl) {
        watermarkEl = document.createElement('div');
        watermarkEl.id = 'amnesis-watermark';
        watermarkEl.style.cssText =
          'position:fixed;top:12px;right:12px;z-index:2147483644;pointer-events:none;' +
          'padding:7px 10px;background:#101215e8;border:1px solid #30343a;' +
          'border-top:2px solid #ff3b4a;color:#f2f3f5;font:700 10px Consolas,monospace;' +
          'letter-spacing:1px;box-shadow:0 8px 24px #0008';
        document.documentElement.append(watermarkEl);
      }
      const state = g.state === 'playing' ? 'ACTIVE' : 'IDLE';
      if (hudTick) watermarkEl.textContent = 'AMNESIS  /  '+state;
      watermarkEl.style.borderTopColor = cfg.accent;
      watermarkEl.style.display = 'block';
    } else if (watermarkEl) {
      watermarkEl.remove();
      watermarkEl = null;
    }

    if (cfg.keybindList) {
      if (!keybindListEl) {
        keybindListEl = document.createElement('div');
        keybindListEl.id = 'amnesis-keybinds';
        keybindListEl.style.cssText =
          'position:fixed;top:50px;right:12px;z-index:2147483644;pointer-events:none;' +
          'min-width:150px;padding:8px 10px;background:#101215e8;border:1px solid #30343a;' +
          'color:#dfe2e7;font:700 10px Consolas,monospace;line-height:1.65;' +
          'white-space:pre;box-shadow:0 8px 24px #0008';
        document.documentElement.append(keybindListEl);
      }
      if (hudTick) {
        const active = Object.entries(binds)
          .filter(([key]) => cfg[key] === true)
          .map(([key, code]) => key.toUpperCase() + '  [' + keyName(code) + ']');
        keybindListEl.textContent = active.length ? active.join('\n') : 'NO ACTIVE BINDS';
      }
      keybindListEl.style.top = cfg.watermark ? '52px' : '12px';
      keybindListEl.style.borderTop = '2px solid ' + cfg.accent;
    } else if (keybindListEl) {
      keybindListEl.remove();
      keybindListEl = null;
    }

    if (cfg.killCounter||cfg.damageCounter) {
      if (!sessionStatsEl) {
        sessionStatsEl=document.createElement('div');
        sessionStatsEl.id='amnesis-session-stats';
        sessionStatsEl.style.cssText=
          'position:fixed;left:50%;top:78px;transform:translateX(-50%);' +
          'z-index:2147483644;pointer-events:none;padding:6px 12px;' +
          'background:#101215d9;border:1px solid #30343a;color:#f2f3f5;' +
          'font:700 11px Consolas,monospace;letter-spacing:1px;box-shadow:0 6px 20px #0008';
        document.documentElement.append(sessionStatsEl);
      }
      if (hudTick) {
        const parts=[];
        if (cfg.killCounter) parts.push('KILLS '+sessionStats.kills);
        if (cfg.damageCounter) parts.push('DAMAGE '+Math.round(sessionStats.damage));
        sessionStatsEl.textContent=parts.join('  /  ');
      }
      sessionStatsEl.style.borderTop='2px solid '+cfg.accent;
    } else if (sessionStatsEl) {
      sessionStatsEl.remove();sessionStatsEl=null;
    }

    if (cfg.clockHud||cfg.fpsHud||cfg.coordinatesHud||cfg.bombTimerHud||
        cfg.ammoHud||cfg.objectiveProgressHud) {
      if (!infoHudEl) {
        infoHudEl=document.createElement('div');
        infoHudEl.id='amnesis-info-hud';
        infoHudEl.style.cssText=
          'position:fixed;left:14px;bottom:14px;z-index:2147483644;pointer-events:none;' +
          'padding:7px 10px;background:#101215d9;border:1px solid #30343a;' +
          'color:#f2f3f5;font:700 10px Consolas,monospace;line-height:1.6;' +
          'letter-spacing:.8px;white-space:pre;box-shadow:0 6px 20px #0008';
        document.documentElement.append(infoHudEl);
      }
      if (hudTick) {
        const lines=[];
        if (cfg.clockHud) lines.push(new Date().toLocaleTimeString());
        if (cfg.fpsHud) lines.push('FPS  '+fpsValue);
        if (cfg.coordinatesHud&&g.player) lines.push('XYZ  '+
          [g.player.x,g.player.y,g.player.z].map(v=>(Number(v)||0).toFixed(1)).join('  '));
        if (cfg.bombTimerHud&&g.modeCtl?.state==='planted') {
          lines.push('BOMB  '+Math.max(0,Number(g.modeCtl.bombT)||0).toFixed(1)+'s');
        }
        if(cfg.ammoHud){
          const current=g.weapons?.current,state=current?g.weapons?.state?.(current):null;
          const definition=g.weapons?.def?.();
          if(state&&firearmClasses.has(definition?.class)) lines.push(
            'AMMO  '+Math.max(0,Number(state.ammo)||0)+' / '+
            Math.max(0,Number(state.reserve)||0));
        }
        if(cfg.objectiveProgressHud){
          const mode=g.modeCtl;
          const planting=mode?.carrier===g.player?Number(mode.plantProgress):0;
          const defusing=mode?.defuser===g.player?Number(mode.defuseProgress):0;
          if(Number.isFinite(planting)&&planting>0&&planting<1)
            lines.push('PLANT  '+Math.round(planting*100)+'%');
          if(Number.isFinite(defusing)&&defusing>0&&defusing<1)
            lines.push('DEFUSE  '+Math.round(defusing*100)+'%');
        }
        infoHudEl.textContent=lines.join('\n');
      }
      infoHudEl.style.borderLeft='2px solid '+cfg.accent;
    } else if (infoHudEl) {infoHudEl.remove();infoHudEl=null;}

    if(cfg.keystrokesHud){
      if(!keystrokesHudEl){
        keystrokesHudEl=document.createElement('div');
        keystrokesHudEl.id='amnesis-keystrokes';
        keystrokesHudEl.style.cssText='position:fixed;right:16px;bottom:16px;z-index:2147483644;'+
          'pointer-events:none;display:grid;grid-template-columns:repeat(3,28px);gap:4px;'+
          'font:700 10px Consolas,monospace;text-align:center;';
        document.documentElement.append(keystrokesHudEl);
      }
      const input=g.input,usable=!!input&&!uiOpen&&!!input.locked;
      const down=action=>usable&&typeof input.downA==='function'&&input.downA(action);
      const crouch=usable&&typeof input.downKey==='function'&&input.downKey('crouch');
      const keys=[['W',down('forward')],['A',down('left')],['S',down('back')],
        ['D',down('right')],['SP',down('jump')],['C',crouch]];
      if(cfg.keystrokesShowMouse)keys.push(['M1',usable&&!!input.mouse1]);
      const layoutKey=keys.map(([label])=>label).join('|');
      if(layoutKey!==keystrokesLayoutKey){
        keystrokesLayoutKey=layoutKey;keystrokeCells.clear();
        const cells=keys.map(([label])=>{
          const cell=document.createElement('span');cell.textContent=label;
          keystrokeCells.set(label,cell);return cell;
        });
        keystrokesHudEl.replaceChildren(...cells);
      }
      for(const [label,active] of keys){
        const cell=keystrokeCells.get(label);if(!cell)continue;
        const styleKey=(active?'1':'0')+'|'+cfg.accent;
        if(cell.dataset.styleKey===styleKey)continue;
        cell.dataset.styleKey=styleKey;
        cell.style.cssText='padding:7px 3px;border:1px solid '+
          (active?cfg.accent:'#35505f')+';background:'+
          (active?cfg.accent:'#08151ddd')+';color:'+(active?'#fff':'#78909c')+';';
      }
    } else if(keystrokesHudEl){
      keystrokesHudEl.remove();keystrokesHudEl=null;
      keystrokeCells.clear();keystrokesLayoutKey='';
    }

    if (cfg.screenVignette) {
      if (!vignetteEl) {
        vignetteEl=document.createElement('div');
        vignetteEl.id='amnesis-vignette';
        vignetteEl.style.cssText='position:fixed;inset:0;z-index:8;pointer-events:none';
        document.documentElement.append(vignetteEl);
      }
      const color=String(cfg.vignetteColor||'#000000');
      const alpha=Math.max(0,Math.min(100,Number(cfg.vignetteOpacity)||0))/100;
      const styleKey=color+'|'+alpha;
      if(styleKey!==vignetteStyleKey){
        vignetteStyleKey=styleKey;
        vignetteEl.style.background=`radial-gradient(circle,transparent 42%,color-mix(in srgb,${color} ${alpha*100}%,transparent) 100%)`;
      }
    } else if (vignetteEl) {vignetteEl.remove();vignetteEl=null;vignetteStyleKey='';}

    const canvas=g.renderer?.domElement;
    if (canvas&&(cfg.worldSaturation||cfg.funHueCycle)) {
      if (!saturationOriginals.has(canvas)) saturationOriginals.set(canvas,canvas.style.filter);
      const filters=[];
      if(cfg.worldSaturation)filters.push(`saturate(${Math.max(0,Math.min(300,
        Number(cfg.saturationPercent)||100))}%)`);
      if(cfg.funHueCycle)filters.push(`hue-rotate(${performance.now()/1000*
        Math.max(10,Math.min(360,Number(cfg.funHueSpeed)||60))%360}deg)`);
      const nextFilter=[saturationOriginals.get(canvas),...filters].filter(Boolean).join(' ');
      if(saturationApplied.get(canvas)!==nextFilter){
        canvas.style.filter=nextFilter;saturationApplied.set(canvas,nextFilter);
      }
    } else if (canvas&&saturationOriginals.has(canvas)) {
      canvas.style.filter=saturationOriginals.get(canvas);saturationOriginals.delete(canvas);
      saturationApplied.delete(canvas);
    }

    if (box) {
      const appearanceKey=[cfg.uiBlur,cfg.uiAnimations,cfg.uiCompactRows,
        cfg.uiHighContrast,cfg.uiIconTabs,cfg.uiColumns,cfg.uiTransparency,
        cfg.uiOpacity].join('|');
      if(appearanceKey!==uiAppearanceKey){
        uiAppearanceKey=appearanceKey;
        box.classList.toggle('ui-blur',!!cfg.uiBlur);
        box.classList.toggle('no-ui-animation',!cfg.uiAnimations);
        box.classList.toggle('compact-rows',!!cfg.uiCompactRows);
        box.classList.toggle('high-contrast',!!cfg.uiHighContrast);
        box.classList.toggle('icon-tabs',!!cfg.uiIconTabs);
        for(const value of ['1','2','3'])
          box.classList.toggle('panel-width-'+value,cfg.uiColumns===value);
        box.style.opacity=cfg.uiTransparency?
          String(Math.max(.4,Math.min(1,(Number(cfg.uiOpacity)||92)/100))):'1';
      }
    }
  }

  // Background modules must never be the reason the match stutters. Measure
  // what this loop actually costs and pause it when the frame rate says we
  // are the problem; re-enable automatically once the game is smooth again.
  const perfState = { frames: 0, cost: 0, paused: false, lastTs: 0, probe: 0 };

  function perfSample(cost, ts) {
    const frameMs = perfState.lastTs ? ts - perfState.lastTs : 16.7;
    perfState.lastTs = ts;
    perfState.frames++;
    perfState.cost += cost;
    if (perfState.frames < 20) return;
    const avg = perfState.cost / perfState.frames;
    perfState.frames = 0; perfState.cost = 0;
    const fps = 1000 / Math.max(1, frameMs);
    if (!perfState.paused && fps < 45 && avg > 3) {
      perfState.paused = true;
      console.warn('[AMNESIS] Low frame rate detected - background visuals paused. ' +
        'Enable "Performance mode" in Settings to keep them off.');
      return;
    }
    if (perfState.paused) {
      perfState.probe++;
      if (perfState.probe >= 40 && fps > 58) {
        perfState.paused = false; perfState.probe = 0;
      }
    }
  }

  function visualSettingsFrame(ts) {
    requestAnimationFrame(visualSettingsFrame);
    const g = window.game;
    if (!g) return;
    if (perfState.paused || cfg.performanceMode) {
      // Skin application is cheap and correctness-critical. Pausing the visual
      // loop must not stop skins from applying, so keep driving it here; the
      // signature diff makes this a no-op when nothing changed.
      try { updateRuntimeSkinChanger(g); updateNoHitbox(g); } catch {}
      return;
    }
    const started = performance.now();
    try {
      updateRuntimeFeatures(g);
      updateFunFeatures(g);
      updateViewmodelChams(g);updatePlayerHighlights(g);
      updateWorldVisuals(g);updateWorldRain(g);
      updateMotionBlur(g);
      applyNativeGrade(g);
      applyBloomPref(g);
      syncEconomyCredits();
      updateEconomyHud(g);
      autoBuyTick(g);
      applyGodMode(g);
      if(!cfg.consoleEnabled&&consoleState.open) closeConsole();
      if(cfg.consoleEnabled&&!consoleState.bindCleared){
        let changed=false;
        for(const name of Object.keys(binds)){
          if(binds[name]==='Backquote'){delete binds[name];changed=true;}
        }
        if(changed){saveBinds();refreshBindButtons();}
        consoleState.bindCleared=true;
      } else if(!cfg.consoleEnabled){
        consoleState.bindCleared=false;
      }
    }
    catch (err) { console.warn('[AMNESIS Visual Settings]', err); }
    perfSample(performance.now() - started, ts || 0);
  }
  requestAnimationFrame(visualSettingsFrame);

  // =====================================================
  // SILENT AIM
  // =====================================================

  let hookedGame = null;

  // =====================================================
  // RAGE BOT / HITBOX RESOLVER
  // =====================================================
  // This game's bullet engine intersects animated world-space capsules,
  // NOT the rendered silhouette or CS:GO-style network desync angles.
  // These definitions mirror the updated game's ci(bones) hitbox profile.
  // The resolver follows the SAME collision capsules fireBullet uses.
  const rageProfiles = [
    ['head_0',       4.3, [-1,1.8,0],      [3.5,.2,0],      'head'],
    ['neck_0',       3.5, [0,-.4,0],       [1.4,-.2,0],     'neck'],
    ['spine_1',      6.5, [3.8,.8,-2.4],   [3.8,.4,2.4],    'chest'],
    ['spine_2',      6.2, [4.8,.15,-4.1],  [4.8,.15,4.1],   'chest'],
    ['spine_3',      5.0, [2.5,-.6,-6],    [2.5,-.6,6],     'chest'],
    ['spine_0',      6.0, [1.4,.8,3.1],    [1.4,.8,-3.1],   'stomach'],
    ['pelvis',       6.0, [-2.7,1.1,-3.2],[-2.7,1.1,3.2], 'stomach'],
    ['arm_upper_l',  3.3, [0,0,0],          [11.2,0,0],      'arms'],
    ['arm_lower_l',  3.0, [0,0,0],          [10,0,0],        'arms'],
    ['hand_l',       2.3, [0,.3,0],         [3.59,1.15,.11], 'arms'],
    ['arm_upper_r',  3.3, [0,0,0],          [-11.2,0,0],     'arms'],
    ['arm_lower_r',  3.0, [0,0,0],          [-10,0,-.5],     'arms'],
    ['hand_r',       2.3, [0,-.3,.02],      [-3.44,-1.17,-.09], 'arms'],
    ['leg_upper_l',  5.0, [1.3,-.2,0],      [16.5,-.7,0],    'legs'],
    ['leg_lower_l',  4.0, [.1,-.4,.2],      [17,-.4,.7],     'legs'],
    ['ankle_l',      2.6, [0,-3.43,-.52],   [8,.74,.33],     'legs'],
    ['leg_upper_r',  5.0, [-1.3,0,-.6],     [-16.5,0,-.7],   'legs'],
    ['leg_lower_r',  4.0, [-.1,0,-.2],      [-17,.4,-.7],    'legs'],
    ['ankle_r',      2.6, [-7.98,-.75,-.27],[-.02,3.44,.58], 'legs']
  ];
  const rageRigProfiles = new WeakMap();
  let rageLastTarget = null;
  let rageLockedEnemy = null;
  let rageHookedWeapons = null;
  let rageStateGame=null,rageRoundToken=null;

  function rageCombatActive(g,requireInput=true) {
    if (!g||g.state!=='playing'||g.roundActive===false||!g.player?.alive||
        g.frozen||g._joining||document.hidden) return false;
    // Online matches do not always publish modeCtl; only reject explicit
    // non-combat phases, never an unknown one.
    if (g.modeCtl&&typeof g.modeCtl.state==='string'&&
        (cfg.rageOnline
          ? ['ended','over','post','intermission'].includes(g.modeCtl.state)
          : ['freeze','waiting','ended','over','post','intermission'].includes(g.modeCtl.state)))
      return false;
    if (requireInput&&(uiOpen||!g.input?.locked||g.hud?.pauseMode||
        g.hud?.buyOpen||g.hud?.howToOpen)) return false;
    return true;
  }

  function resetRageTransient() {
    rageLastTarget=null;rageLockedEnemy=null;
  }

  function syncRageLifecycle(g) {
    const token=g?.modeCtl?.roundNum??g?.modeCtl?.round??
      (g?.roundActive?1:0);
    if (g!==rageStateGame||token!==rageRoundToken) {
      resetRageTransient();rageStateGame=g;rageRoundToken=token;
    }
    if (!cfg.rageBot||!rageCombatActive(g,false)) resetRageTransient();
    if (!cfg.rageBot) rageAimSnapshot=null;
    if (rageLockedEnemy&&(!rageLockedEnemy.alive||
        rageLockedEnemy.team===g?.player?.team)) rageLockedEnemy=null;
  }

  function forcedFireInput(input) {
    return new Proxy(input,{get(target,key,receiver) {
      if (key==='mouse1'||key==='mouse1Pressed') return true;
      return Reflect.get(target,key,receiver);
    }});
  }

  function rageWorldPoint(m, p) {
    return {
      x: m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],
      y: m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],
      z: m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]
    };
  }

  function rageBuildCapsules(agent) {
    // The native hitboxes are initialized lazily by the bullet engine.
    // Before the first shot, build an equivalent subset for targeting,
    // without modifying the engine's own internal hitbox collection.
    if (agent?._hitboxes?.length) return agent._hitboxes;
    const bones = agent?.bones;
    if (!bones) return [];
    let boxes = rageRigProfiles.get(agent);
    if (!boxes) {
      const normalized = normalizedAgentBones(agent);
      boxes = rageProfiles.map(([name, size, p0, p1, region]) => ({
        bone: bones[name] || normalized.get(name),
        p0, p1, r: size * 0.0254, region
      })).filter(item => item.bone);
      rageRigProfiles.set(agent, boxes);
    }
    return boxes;
  }

  // =====================================================
  // NATIVE WALLBANG / BREAKABLE PATH TEST
  // =====================================================
  // This reproduces main.js fireBullet world-collision rules:
  //  - bullet mask 2; 4 world penetrations maximum
  //  - penetration inches = weapon.penetration * 30
  //  - each material scales max thickness AND remaining damage
  //  - physics.traceExit uses a 4-inch step, so mirror it exactly
  //  - triangles stop bullets, though damageable map entities still take damage
  //  - blocked paths are rejected, including destructible map entities
  // Copying the material table makes this independent of game bundle minification.
  const rageMaterialFactors = {
    "armorflesh": [0.5, 0.3],
    "asphalt": [0.55, 0.3],
    "blockbullets": [0.01, 0.001],
    "brick": [0.47, 0.3],
    "cardboard": [0.95, 0.99],
    "carpet": [0.75, 0.5],
    "chainlink": [0.99, 0.99],
    "clay": [0.95, 0.6],
    "computer": [0.4, 0.45],
    "concrete": [0.5, 0.25],
    "default": [0.5, 0.5],
    "dirt": [0.6, 0.3],
    "flesh": [0.9, 0.5],
    "foliage": [0.95, 0.5],
    "fruit": [0.9, 0.5],
    "glass": [0.99, 0.5],
    "glassbottle": [0.99, 0.5],
    "glassfloor": [0.99, 0.5],
    "gravel": [0.4, 0.5],
    "ice": [0.75, 0.5],
    "metal": [0.4, 0.5],
    "metal_barrel": [0.01, 0.01],
    "metal_box": [0.5, 0.5],
    "metal_sand_barrel": [0.01, 0.01],
    "metaldogtags": [0.4, 0.5],
    "metalgrate": [0.95, 0.99],
    "metalpanel": [0.5, 0.45],
    "metalvehicle": [0.5, 0.5],
    "metalvent": [0.6, 0.45],
    "plaster": [0.7, 0.6],
    "plastic_barrel": [0.7, 0.5],
    "plastic_box": [0.75, 0.5],
    "plastic_solid": [0, 0.5],
    "player_control_clip": [0.5, 1],
    "porcelain": [0.95, 0.5],
    "pottery": [0.95, 0.6],
    "potterylarge": [0.95, 0.6],
    "quicksand": [0.2, 0.5],
    "rock": [0.5, 0.25],
    "rubber": [0.85, 0.5],
    "sand": [0.3, 0.25],
    "sheetrock": [0.85, 0.6],
    "snow": [0.85, 0.5],
    "solidmetal": [0.27, 0.3],
    "tile": [0.7, 0.3],
    "upholstery": [0.75, 0.5],
    "water": [0.3, 0.5],
    "watermelon": [0.95, 0.6],
    "wood": [0.9, 0.6],
    "wood_basket": [0.9, 0.5],
    "wood_box": [0.9, 0.5],
    "wood_crate": [0.9, 0.5],
    "wood_dense": [0.5, 0.3],
    "wood_ladder": [0.9, 0.5],
    "wood_plank": [0.85, 0.5],
    "wood_solid": [0.8, 0.5],
  };
  const rageMaterialAliases = {
    "crate": "wood_crate",
    "curb": "concrete",
    "fabric": "carpet",
    "paved": "asphalt",
    "plank": "wood_plank",
    "plaster2": "plaster",
    "plastic": "plastic_box",
    "tarp": "carpet",
  };
  const rageMaterialProperties = mat => {
    const key = String(mat ?? 'default').toLowerCase();
    return rageMaterialFactors[rageMaterialAliases[key] || key] ||
      rageMaterialFactors.default;
  };

  const rageProbeCache=new WeakMap();

  function rageBulletPath(g, origin, p, enemy) {
    const vx = p.x-origin.x, vy = p.y-origin.y, vz = p.z-origin.z;
    const dist = Math.hypot(vx,vy,vz);
    if (!(dist > 0.0001) || !Number.isFinite(dist)) return null;
    const physics = g.physics;
    const dx=vx/dist, dy=vy/dist, dz=vz/dist;
    const weapon=g.weapons?.def?.();
    if (!weapon) return null;

    if (cfg.rageFullMapWallbang) {
      let blocked=false;
      try {
        const hit=physics?.raycast?.(origin.x,origin.y,origin.z,
          dx,dy,dz,Math.max(0,dist-.003),2);
        blocked=!!hit;
      } catch {}
      return {mode:blocked?'wallbang':'clear',walls:blocked?1:0,
        damageScale:1,pathDamage:Number(weapon.dmg)||1,bypassWorld:blocked};
    }

    const Ctor=g._bulletPath?.constructor;
    if (typeof Ctor!=='function'||typeof Ctor.prototype?.trace!=='function'||
        typeof g._hitboxIntervals!=='function') {
      if (typeof physics?.lineClear==='function') {
        try {
          return physics.lineClear(origin.x,origin.y,origin.z,p.x,p.y,p.z)
            ? {mode:'clear',walls:0,damageScale:1,pathDamage:Number(weapon.dmg)||1}
            : null;
        } catch {return null;}
      }
      // Minimal online fallback: a solid ray hit blocks, an empty ray is clear.
      try {
        const hit=physics?.raycast?.(origin.x,origin.y,origin.z,dx,dy,dz,
          Math.max(0,dist-.003),2);
        return hit?null:{mode:'clear',walls:0,damageScale:1,
          pathDamage:Number(weapon.dmg)||1};
      } catch {return null;}
    }

    let cached=rageProbeCache.get(g);
    if (!cached||cached.Ctor!==Ctor) {
      cached={Ctor,probe:new Ctor(physics,g._hitboxIntervals.bind(g))};
      rageProbeCache.set(g,cached);
    }
    const probe=cached.probe;
    probe.phys=physics;
    const hadShooter=Object.prototype.hasOwnProperty.call(g,'_bulletShooter');
    const oldShooter=g._bulletShooter;
    const range=Math.min(300,Number(weapon.maxRange)||300);
    try {
      g._bulletShooter=g.player;
      g._hbSerial=(g._hbSerial|0)+1;
      probe.trace(origin.x,origin.y,origin.z,dx,dy,dz,range,weapon);
    } catch (error) {
      console.warn('[Rage Bot] native path probe:',error);
      return null;
    } finally {
      if (hadShooter) g._bulletShooter=oldShooter;
      else delete g._bulletShooter;
    }

    let solidCount=0,wallCount=0;
    const end=Number(probe.end)||range;
    for (let i=0;i<(probe.segs?.length||0);i++) {
      const seg=probe.segs[i];
      if (seg.solid) {
        const boundary=probe.recs?.[seg.b];
        if (seg.stopped||i===probe.segs.length-1) return null;
        solidCount++;
        if (boundary?.b) wallCount++;
        continue;
      }
      if (seg.t1>=end-1e-6) break;
      const rec=probe.recs?.[seg.b];
      if (!rec||rec.b||!rec.ent) continue;
      if (!g.friendlyFire&&rec.ent.team===g.player.team) return null;
      if (rec.ent===enemy) {
        const damage=Number(seg.dmg)||0;
        if (damage<Math.max(1,Number(cfg.rageMinDamage)||1)) return null;
        return {mode:wallCount?'wallbang':'clear',walls:wallCount,
          solidCount,pathDamage:damage,
          damageScale:damage/Math.max(1,Number(weapon.dmg)||1)};
      }
    }
    return null;
  }

  function rageAimCandidate(g, origin, p, region, fwd, cosFov, enemy, tracePoint) {
    if (![p.x,p.y,p.z].every(Number.isFinite)) return null;
    const dx=p.x-origin.x, dy=p.y-origin.y, dz=p.z-origin.z;
    const length=Math.hypot(dx,dy,dz);
    if (length<0.05) return null;
    const dir={x:dx/length,y:dy/length,z:dz/length};
    const dot=dir.x*fwd.x+dir.y*fwd.y+dir.z*fwd.z;
    if (dot < cosFov-1e-7) return null;
    const path=rageBulletPath(g,origin,tracePoint||p,enemy);
    if (!path) return null;
    return {
      dir,point:p,length,angle:Math.acos(Math.max(-1,Math.min(1,dot))),
      region,path
    };
  }

  function rageTarget(g, origin) {
    syncRageLifecycle(g);
    if (!cfg.rageTargetLock) rageLockedEnemy=null;
    if (!cfg.rageBot || !rageCombatActive(g,false)) return null;
    const local=g.player;
    const pitch=Number(local.pitch), yaw=Number(local.yaw);
    if (!Number.isFinite(pitch)||!Number.isFinite(yaw)) return null;
    const cs=Math.cos(pitch);
    const fwd={x:-Math.sin(yaw)*cs,y:Math.sin(pitch),z:-Math.cos(yaw)*cs};
    const fov=Math.max(1,Math.min(180,Number(cfg.rageFov)||180));
    const cosFov=Math.cos(fov*Math.PI/180);
    const entities=characterEntities(g);
    let chosen=null, bestKey=null,lockedChosen=null,lockedKey=null;
    const betterKey=(a,b)=>{
      if(!b)return true;
      for(let index=0;index<a.length;index++){
        if(a[index]!==b[index])return a[index]<b[index];
      }
      return false;
    };
    const bodyAim=cfg.rageBodyAimLowHp&&Number(local.health)<=
      Math.max(1,Math.min(100,Number(cfg.rageBodyHp)||35));
    const allowedRegions = cfg.rageForceHead ? new Set(['head']) :
      bodyAim?new Set(['chest','stomach']):new Set([
        ...(cfg.rageAreaHead ? ['head'] : []),
        ...(cfg.rageAreaNeckChest ? ['neck','chest'] : []),
        ...(cfg.rageAreaArms ? ['arms'] : []),
        ...(cfg.rageAreaTorso ? ['stomach'] : []),
        ...(cfg.rageAreaLegs ? ['legs'] : [])
      ]);
    if(!allowedRegions.size)return null;
    const priority=(cfg.rageForceHead?['head']:
      ['head','neck','chest','arms','stomach','legs'])
      .filter(region => allowedRegions.has(region));
    const modes=['clear','wallbang'];

    for (const enemy of entities) {
      if (!enemy || enemy===local || !enemy.alive ||
          (local.team!=null && enemy.team===local.team) ||
          Number(enemy.spawnProt)>0) continue;
      if (![enemy.x,enemy.y,enemy.z].every(Number.isFinite)) continue;

      const agent=characterAgent(enemy)||(enemy?.bones?enemy:null);
      const possibilities=[];
      if (agent?.bones) {
        agent.root?.updateMatrixWorld?.(true);
        if (cfg.rageResolver) {
          // Convert the bullet engine's actual hitbox offsets into world
          // coordinates, accounting for animation and fake model rotations.
          for (const capsule of rageBuildCapsules(agent)) {
            const bone=capsule.bone;
            bone?.updateWorldMatrix?.(true,false);
            const m=bone?.matrixWorld?.elements;
            if (!m) continue;
            const a=rageWorldPoint(m,capsule.p0);
            const b=rageWorldPoint(m,capsule.p1);
            const region=capsule.region === 'arm' ? 'arms' :
              capsule.region === 'leg' ? 'legs' : capsule.region;
            if (!allowedRegions.has(region)) continue;
            // Center first; endpoint-biased samples support partial peeks.
            for (const t of [.5,.25,.75]) {
              possibilities.push({
                point:{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t},
                region
              });
            }
          }
        } else {
          // Visual-only reference, deliberately NOT called a resolver.
          for (const [name,region] of [['head_0','head'],['neck_0','neck'],['spine_2','chest'],['pelvis','stomach'],['arm_upper_l','arms'],['arm_upper_r','arms'],['leg_upper_l','legs'],['leg_upper_r','legs']]) {
            if (!allowedRegions.has(region)) continue;
            const bone=agent.bones[name];
            bone?.updateWorldMatrix?.(true,false);
            const m=bone?.matrixWorld?.elements;
            if (m) possibilities.push({point:{x:m[12],y:m[13],z:m[14]},region});
          }
        }
      }
      // Game engine falls back to a standing cylinder when there is
      // no valid character rig. Don't invent a 'resolved' head in that case.
      if (!possibilities.length && !agent?.bones && allowedRegions.has('chest')) {
        const ey=Number(enemy._visY ?? enemy.y);
        const h=Number(enemy.height)||1.8;
        possibilities.push({point:{x:enemy.x,y:ey+h*.65,z:enemy.z},region:'chest'});
      }

      // Online targets are interpolated one server tick behind. Extrapolate
      // every sampled bone point by the enemy velocity so the shot lands on
      // the server's current position, not the rendered ghost.
      if (cfg.rageOnline && cfg.ragePrediction && possibilities.length) {
        const ping=Math.max(0,Math.min(400,Number(
          g.net?.ping??g.player?.ping??g.latency??0)||0));
        const window=Math.max(0,Math.min(400,Number(cfg.ragePredictionMs)||0));
        const predict=Math.min(.5,(window+ping*.5)/1000);
        const evx=Number(enemy.vx??enemy.velX??enemy._vx)||0,
          evy=Number(enemy.vy??enemy.velY??enemy._vy)||0,
          evz=Number(enemy.vz??enemy.velZ??enemy._vz)||0;
        if (predict>0&&(evx||evy||evz)) {
          for (const item of possibilities) {
            item.aim={x:item.point.x+evx*predict,
              y:item.point.y+evy*predict,z:item.point.z+evz*predict};
          }
        }
      }

      let candidate=null;
      for (const mode of modes) {
        for (const region of priority) {
          let bestRegion=null;
          for (const item of possibilities) {
            if (item.region!==region) continue;
            const hit=rageAimCandidate(g,origin,item.aim||item.point,region,fwd,cosFov,enemy,item.point);
            if (!hit || hit.path.mode!==mode) continue;
            if (!bestRegion || hit.angle<bestRegion.angle) bestRegion=hit;
          }
          if (bestRegion) { candidate=bestRegion; break; }
        }
        if (candidate) break;
      }
      if (!candidate) continue;
      // Preserve visible-enemy priority: a target behind a wall near the
      // crosshair must not steal focus from a plainly visible opponent.
      // Only accept paths that reach an enemy; never shoot to clear obstacles.
      const modeRank=cfg.ragePreferWallbang?
        {wallbang:0,clear:1}[candidate.path.mode]:
        {clear:0,wallbang:1}[candidate.path.mode];
      const primary=cfg.ragePriority==='distance'?candidate.length:
        cfg.ragePriority==='health'?Math.max(0,Number(enemy.health)||0):
        cfg.ragePriority==='damage'?-Math.max(0,Number(candidate.path.pathDamage)||0):
        candidate.angle;
      const walls=Number.isFinite(Number(candidate.path.walls))?
        Math.max(0,Number(candidate.path.walls)):(candidate.path.mode==='clear'?0:999);
      const key=cfg.ragePreferFewestWalls?
        [modeRank,walls,primary,candidate.angle,candidate.length]:
        [modeRank,primary,candidate.angle,candidate.length,walls];
      if (betterKey(key,bestKey)) {
        bestKey=key;
        chosen={enemy,...candidate};
      }
      if (cfg.rageTargetLock&&enemy===rageLockedEnemy&&betterKey(key,lockedKey)) {
        lockedKey=key;lockedChosen={enemy,...candidate};
      }
    }
    if (lockedChosen) chosen=lockedChosen;
    if (cfg.rageTargetLock&&chosen) rageLockedEnemy=chosen.enemy;
    return chosen;
  }

  // Keep the reported view and the network shot vector aligned. Online
  // servers simulate the shot from the direction the client sends, so the
  // view angle has to describe the same ray for the hit to be accepted.
  //
  // Two behaviours share this helper:
  //   rageSnapAim - leave the camera turned towards the resolved target.
  //   rageSilent   - report the target angles only for the duration of the
  //                 shot packet, then restore the player's real view so the
  //                 aim bends silently, like classic silent aim.
  let rageAnglesRestore = null;

  const rageAnglesFor = dir => ({
    yaw: Math.atan2(-dir.x, -dir.z),
    pitch: Math.max(-Math.PI / 2 + .02, Math.min(Math.PI / 2 - .02,
      Math.atan2(dir.y, Math.hypot(dir.x, dir.z))))
  });

  function snapRageAngles(shooter, dir) {
    if (!shooter || !dir || (!cfg.rageSnapAim && !cfg.rageSilent)) return null;
    const { yaw, pitch } = rageAnglesFor(dir);
    if (!rageAnglesRestore) {
      rageAnglesRestore = {
        shooter,
        yaw: shooter.yaw, pitch: shooter.pitch,
        aimYaw: shooter.aimYaw, aimPitch: shooter.aimPitch,
        hasAimYaw: 'aimYaw' in shooter, hasAimPitch: 'aimPitch' in shooter
      };
    }
    shooter.yaw = yaw;
    shooter.pitch = pitch;
    if ('aimYaw' in shooter) shooter.aimYaw = yaw;
    if ('aimPitch' in shooter) shooter.aimPitch = pitch;
    rageAimSnapshot = { yaw, pitch, at: performance.now() };
    return { yaw, pitch };
  }

  // Called once the shot (state + pellet vectors) has left the client.
  function restoreRageAngles() {
    if (!cfg.rageSilent) { rageAnglesRestore = null; return; }
    const restore = rageAnglesRestore;
    rageAnglesRestore = null;
    if (!restore) return;
    const shooter = restore.shooter;
    if (!shooter) return;
    shooter.yaw = restore.yaw;
    shooter.pitch = restore.pitch;
    if (restore.hasAimYaw) shooter.aimYaw = restore.aimYaw;
    if (restore.hasAimPitch) shooter.aimPitch = restore.aimPitch;
  }

  // The shot packet (and the state packet that must agree with it) is written
  // inside weapons.update, before the camera renders the frame. So the undo
  // has to happen synchronously as soon as the packet left the client.
  function scheduleRageAngleRestore() {
    restoreRageAngles();
  }

  const firearmClasses = new Set(['pistol','rifle','smg','shotgun','sniper','mg']);
  let triggerTargetSince=0;
  const targetingCanvasBounds=new WeakMap();

  function cachedTargetingBounds(canvas) {
    const now=performance.now();
    const cached=targetingCanvasBounds.get(canvas);
    if(cached&&now-cached.at<100)return cached.bounds;
    const bounds=canvas.getBoundingClientRect();
    targetingCanvasBounds.set(canvas,{at:now,bounds});
    return bounds;
  }

  function currentGunModifier(g) {
    if (!cfg.gunModifierEnabled) return null;
    const id=g?.weapons?.current;
    const profile=id?cfg.gunModifierProfiles?.[id]:null;
    return profile&&typeof profile==='object'?profile:null;
  }

  function applyWeaponModifiers(weapons) {
    if (cfg.noRecoil) {
      const punch = weapons.punch;
      if (punch) {
        punch.aimPitch = 0; punch.aimYaw = 0;
        punch.velPitch = 0; punch.velYaw = 0;
        punch.viewPitch = 0; punch.viewYaw = 0;
      }
      weapons.punchP = 0; weapons.punchY = 0;
      weapons.shkP = 0; weapons.shkY = 0;
    }
    if (cfg.infiniteAmmo) {
      const def = weapons.def?.();
      const state = weapons.state?.();
      if (def && state && firearmClasses.has(def.class)) {
        if (Number.isFinite(def.mag) && def.mag > 0) state.ammo = def.mag;
        if (Number.isFinite(def.reserve)) {
          state.reserve = Math.max(Number(state.reserve) || 0, def.reserve);
        }
        weapons._autoReload = null;
      }
    }
  }

  function maybeAutoReload(weapons, game, input) {
    if (!cfg.autoReload || cfg.infiniteAmmo) return;
    const def = weapons.def?.();
    const state = weapons.state?.();
    if (!def || !state || !firearmClasses.has(def.class)) return;
    const mag = Number(def.mag);
    if (!(mag > 1)) return;
    const threshold = Math.max(0, Math.min(mag - 1,
      Math.floor(Number(cfg.autoReloadThreshold) || 0)));
    if (state.ammo > threshold || state.ammo >= mag || !(state.reserve > 0) ||
        weapons.reloading || weapons.drawT > 0 || weapons.grenadeCooking ||
        weapons.charging || (weapons._burstLeft || 0) > 0 || game.frozen ||
        game.time < (weapons.nextFire || 0) || input?.mouse1) return;
    weapons.startReload?.();
  }

  function ensureRageFireHook() {
    const g=window.game, w=g?.weapons;
    if (!g||!w || typeof w.update!=='function') return;
    if (w===rageHookedWeapons && w.update.__amnesisRageBot) return;
    const original=w.update;
    // This runs inside the game's own frame. A throw here would break the
    // weapon update for the whole match, and re-running the native update
    // would double-fire, so failures fall back to the original exactly once.
    const wrapper=function(...args) {
      const ran={done:false};
      try { return wrapperBody.call(this,args,ran); }
      catch (error) {
        console.warn('[AMNESIS Rage] weapons update:',error);
        if (!ran.done) {
          try { return original.apply(this,args); } catch {}
        }
        return undefined;
      } finally { scheduleRageAngleRestore(); }
    };
    const wrapperBody=function(args,ran) {
      syncRageLifecycle(g);
      applyWeaponModifiers(this);
      const frameInput = args[1] || g.input;
      maybeAutoReload(this, g, frameInput);
      const runOriginal = (callArgs=args) => {
        if (ran) ran.done=true;
        applyWeaponModifiers(this);
        try { return original.apply(this,callArgs); }
        finally { applyWeaponModifiers(this); }
      };
      const runForcedFire=()=>{
        if (frameInput!==g.input) return runOriginal();
        const forcedArgs=args.slice();forcedArgs[1]=forcedFireInput(frameInput);
        const pullBefore=this._pull;let completed=false;
        try {
          this._pull=true;
          const result=runOriginal(forcedArgs);completed=true;return result;
        } finally {if(!completed)this._pull=pullBefore;}
      };
      rageLastTarget=null;

      // RAPID FIRE: bypass the game's nextFire/cycleTime cooldown for
      // firearms only. Retain its native ammo, draw, reload and shot code.
      // One shot is issued per game update while the fire button is held.
      const activeRapid = cfg.rapidFire && rageCombatActive(g,true) &&
        ['pistol', 'rifle', 'smg', 'shotgun', 'sniper', 'mg']
          .includes(this.def?.()?.class);
      if (activeRapid) {
        // Weapons.fire() schedules nextFire after every shot. The next
        // update clears that scheduled delay, but never creates ammo.
        this.nextFire = g.time;
        // Semi-auto guns ordinarily require a fresh mouse press each shot.
        // Holding fire should keep cycling without synthetic DOM events.
        if (frameInput?.mouse1 && !this.reloading && !this.charging) {
          this._pull = true;
        }
      }

      let triggerOnTarget=false;
      if (cfg.triggerBot && (!cfg.rageBot || !cfg.rageAutoFire) &&
          rageCombatActive(g,true) && frameInput===g.input) {
        const def = this.def?.();
        const ammo = this.state?.();
        const p = g.player;
        const origin = {x:p.x,y:p.y+Number(p.eyeH??1.55)-(p._stepLift||0),z:p.z};
        triggerOnTarget=!!(def && firearmClasses.has(def.class) && ammo?.ammo > 0 &&
            this.drawT <= 0 && !this.reloading && !this.charging &&
            g.time >= (this.nextFire || 0) && triggerTarget(g, origin));
        if (triggerOnTarget) {
          if (!triggerTargetSince) triggerTargetSince=performance.now();
          const delay=cfg.triggerDelay?Math.max(0,Math.min(500,
            Number(cfg.triggerDelayMs)||0)):0;
          if (performance.now()-triggerTargetSince<delay) return runOriginal();
          return runForcedFire();
        }
      }
      if (!triggerOnTarget) triggerTargetSince=0;

      if (!cfg.rageBot || !cfg.rageAutoFire ||
          !rageCombatActive(g,true) || frameInput!==g.input) {
        return runOriginal();
      }
      const def=this.def?.();
      const ammo=this.state?.();
      // Let the native fire/reload scheduler handle cadence and ammo;
      // do not trigger grenade throws, knife swings, or objective actions.
      if (!def || ['knife','grenade','c4','zeus'].includes(def.class) ||
          !ammo || !(ammo.ammo>0) || this.drawT>0 ||
          this.reloading || this.grenadeCooking || this.charging ||
          g.time < (this.nextFire||0)) {
        return runOriginal();
      }
      const p=g.player;
      const origin={x:p.x,y:p.y+Number(p.eyeH??1.55)-(p._stepLift||0),z:p.z};
      const target=rageTarget(g,origin);
      if (!target) return runOriginal();
      rageLastTarget=target;
      snapRageAngles(p, target.dir);
      if (cfg.rageAutoScope&&def.class==='sniper'&&!(Number(this.scopeLevel)>0)) {
        this.setScope?.(1);return runOriginal();
      }
      if (cfg.rageAutoStop && p.onGround && !p.onLadder) {
        p.vx=0; p.vz=0;
      }
      return runForcedFire();
    };
    // eslint-disable-next-line no-unreachable
    Object.defineProperty(wrapper,'__amnesisRageBot',{value:true});
    w.update=wrapper;
    rageHookedWeapons=w;
  }

  // The online client records each pellet direction before fireBullet runs and
  // ships those unit vectors to the server. Hooking fireBullet only redirects
  // the local simulation; the server still receives the old ray. Redirect the
  // pellet itself so the authoritative shot points at the resolved target.
  // Resolve the direction the AUTHORITATIVE online shot must use. Rage first,
  // silent aim as fallback when the ragebot is off.
  function onlineAimDirection(g) {
    if (!g||!rageCombatActive(g,true)) return null;
    const p=g.player;
    if (!p?.alive) return null;
    const origin={x:p.x,y:p.y+Number(p.eyeH??1.55)-(p._stepLift||0),z:p.z};

    if (cfg.rageBot) {
      let target=rageLastTarget?.enemy?.alive?rageLastTarget:null;
      if (!target) {
        target=rageTarget(g,origin);
        if (target) rageLastTarget=target;
      }
      if (!target?.dir) return null;
      snapRageAngles(p,target.dir);
      return target.dir;
    }

    if (cfg.silentAim) {
      const dir=aimTarget(g,origin.x,origin.y,origin.z);
      if (!dir) return null;
      snapRageAngles(p,{x:dir[0],y:dir[1],z:dir[2]});
      return {x:dir[0],y:dir[1],z:dir[2]};
    }

    return null;
  }

  function ensureOnlineRageHook() {
    const g=window.game, online=g?.online;
    if (!g||!online) return;

    if (typeof online.pellet==='function'&&
        !online.pellet.__amnesisOnlineRage) {
      const nativePellet=online.pellet;
      const wrapper=function(dx,dy,dz) {
        try {
          const dir=onlineAimDirection(g);
          if (dir) { dx=dir.x;dy=dir.y;dz=dir.z; }
        } catch (error) {
          console.warn('[Rage Bot] online pellet:',error);
        }
        return nativePellet.call(this,dx,dy,dz);
      };
      Object.defineProperty(wrapper,'__amnesisOnlineRage',{value:true});
      try { online.pellet=wrapper; } catch {}
    }

    // Some builds collect the pellet vectors through another path. Rewriting
    // them again right before serialization covers those and keeps every
    // pellet of a shotgun spread on the resolved target.
    if (typeof online.shotDone==='function'&&
        !online.shotDone.__amnesisOnlineRageShot) {
      const nativeShot=online.shotDone;
      const wrapper=function(weapon) {
        try {
          const dir=onlineAimDirection(g);
          const pellets=this?._pellets;
          if (dir&&Array.isArray(pellets)) {
            for (const pellet of pellets) {
              if (!Array.isArray(pellet)||pellet.length<3) continue;
              pellet[0]=dir.x;pellet[1]=dir.y;pellet[2]=dir.z;
            }
          }
        } catch (error) {
          console.warn('[Rage Bot] online shot:',error);
        }
        try { return nativeShot.call(this,weapon); }
        finally { scheduleRageAngleRestore(); }
      };
      Object.defineProperty(wrapper,'__amnesisOnlineRageShot',{value:true});
      try { online.shotDone=wrapper; } catch {}
    }
  }



  // Silent Aim target resolution. Deliberately independent of the rage bot:
  // it walks the same animated capsules the bullet engine hits, picks the
  // world point closest to the crosshair inside the FOV radius, and returns a
  // unit direction from the eye that world point. It never moves the view.
  function aimTarget(g, sx, sy, sz) {
    const canvas = g.renderer?.domElement || document.querySelector('#game canvas');
    const camera = (cfg.thirdPerson && g.__amnesisThirdCamera) || g.camera;

    if (!canvas || !camera ||
        !(g.botMgr?.bots || typeof g.allEntities === 'function')) return null;

    const rect = cachedTargetingBounds(canvas);
    if (!rect.width || !rect.height) return null;

    camera.updateMatrixWorld?.(true);

    const view = camera.matrixWorldInverse?.elements;
    const projection = camera.projectionMatrix?.elements;

    if (!view || !projection) return null;

    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const radius = Number(cfg.silentFov) || 120;

    // Which hitbox groups the user prefers. 'head' keeps it a genuine
    // headshot-only silent aim; the wider modes fall back progressively when
    // nothing of the preferred kind is inside the FOV.
    const preference = String(cfg.silentHitbox || 'head');
    const allowedRegions = {
      head: new Set(['head']),
      head_chest: new Set(['head', 'neck', 'chest', 'stomach']),
      head_chest_arms: new Set(['head', 'neck', 'chest', 'stomach', 'arms']),
      any: new Set(['head', 'neck', 'chest', 'stomach', 'arms', 'legs'])
    }[preference] || new Set(['head']);

    const bots = characterEntities(g);
    let best = null;
    let bestDistance = radius;

    for (const bot of bots) {
      if (!bot?.alive || bot.team === g.player?.team) continue;
      if (bot.spawnProt > 0) continue;

      const agent = characterAgent(bot) || (bot?.bones ? bot : null);
      if (!agent?.bones) continue;
      agent.root?.updateMatrixWorld?.(true);

      const capsules = rageBuildCapsules(agent);
      if (!capsules.length) continue;

      for (const capsule of capsules) {
        const bone = capsule.bone;
        bone?.updateWorldMatrix?.(true, false);
        const m = bone?.matrixWorld?.elements;
        if (!m) continue;

        const region = capsule.region === 'arm' ? 'arms' :
          capsule.region === 'leg' ? 'legs' : capsule.region;
        if (!allowedRegions.has(region)) continue;

        const a = rageWorldPoint(m, capsule.p0);
        const b = rageWorldPoint(m, capsule.p1);
        const points = [
          { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 },
          { x: a.x, y: a.y, z: a.z },
          { x: b.x, y: b.y, z: b.z }
        ];
        // Neighbouring capsules share a few millimetres; those points would
        // otherwise split the FOV budget across the same pixel twice.
        const seen = new Set();

        for (const p of points) {
          const key = Math.round(p.x * 4) + '_' +
            Math.round(p.y * 4) + '_' + Math.round(p.z * 4);
          if (seen.has(key)) continue;
          seen.add(key);

          const dx = p.x - sx;
          const dy = p.y - sy;
          const dz = p.z - sz;
          const length = Math.hypot(dx, dy, dz);
          if (length < 0.01) continue;

          const projected = projectCoordinates(
            p.x, p.y, p.z, view, projection, rect.width, rect.height);
          if (!projected) continue;

          const distance = Math.hypot(projected[0] - centerX, projected[1] - centerY);
          if (distance >= bestDistance) continue;

          best = [dx / length, dy / length, dz / length];
          bestDistance = distance;
        }
      }
    }

    return best;
  }

  function triggerTarget(g, origin) {
    const canvas = g.renderer?.domElement || document.querySelector('#game canvas');
    const camera = g.camera;
    if (!canvas || !camera) return false;
    const rect = cachedTargetingBounds(canvas);
    if (!rect.width || !rect.height) return false;
    camera.updateMatrixWorld?.(true);
    const view = camera.matrixWorldInverse?.elements;
    const projection = camera.projectionMatrix?.elements;
    if (!view || !projection) return false;
    const radius = Math.max(2, Math.min(40, Number(cfg.triggerRadius) || 8));
    const cx = rect.width / 2, cy = rect.height / 2;
    for (const enemy of characterEntities(g)) {
      if (!enemy?.alive || enemy.team === g.player?.team || enemy.spawnProt > 0) continue;
      const agent = characterAgent(enemy);
      const head = agent?.bones?.head_0 || agent?.bones?.head;
      if (!head) continue;
      head.updateWorldMatrix?.(true, false);
      const m = head.matrixWorld?.elements;
      const projected = point(head, view, projection, rect.width, rect.height);
      if (!m || !projected || Math.hypot(projected[0]-cx, projected[1]-cy) > radius) continue;
      let visible = false;
      try {
        visible = g.physics?.lineClear?.(origin.x,origin.y,origin.z,m[12],m[13],m[14]) === true;
        if (visible && !cfg.noSmoke && typeof g.grenadeMgr?.lineBlockedBySmoke === 'function') {
          visible = !g.grenadeMgr.lineBlockedBySmoke(
            origin.x,origin.y,origin.z,m[12],m[13],m[14]
          );
        }
      } catch { visible = false; }
      if (visible) return true;
    }
    return false;
  }

  function ensureFireHook() {
    const g = window.game;
    if (!g || typeof g.fireBullet !== 'function') return;
    if (g === hookedGame && g.fireBullet.__clutcherSilentAim) return;

    const original = g.fireBullet;

    const wrapper = function(shooter, x, y, z, dx, dy, dz, weapon) {
      let bypassWorld = false, rageResolved = false;
      if (shooter === this.player && this.state === 'playing') {
        if (cfg.rageBot && rageCombatActive(this,true)) {
          try {
            const resolved = rageLastTarget?.enemy?.alive?
              rageLastTarget:rageTarget(this, {x,y,z});
            if (resolved) {
              [dx,dy,dz]=[resolved.dir.x,resolved.dir.y,resolved.dir.z];
              // Online servers re-simulate the shot from the reported view
              // angles. Snap them to the resolved direction so client and
              // server agree on where the bullet went.
              snapRageAngles(shooter, resolved.dir);
              bypassWorld = !!cfg.rageFullMapWallbang;
              rageResolved = true;
            }
          } catch (error) {
            console.warn('[Rage Bot] targeting:', error);
          }
        } else if (cfg.silentAim) {
          try {
            const target = aimTarget(this, x, y, z);
            if (target) [dx, dy, dz] = target;
          } catch (error) {
            console.warn('[Silent Aim] targeting:', error);
          }
        }
      }
      if (rageResolved && cfg.rageDamageBoost && weapon) {
        const percent=Math.max(10,Math.min(500,Number(cfg.rageDamagePercent)||150));
        weapon={...weapon,dmg:(Number(weapon.dmg)||0)*percent/100};
      }
      const gunMod=currentGunModifier(this);
      if (gunMod&&weapon&&firearmClasses.has(weapon.class)) {
        weapon={...weapon,
          dmg:(Number(weapon.dmg)||0)*Math.max(0,Math.min(1000,
            Number(gunMod.damage)||100))/100,
          penetration:(Number(weapon.penetration)||0)*Math.max(0,Math.min(1000,
            Number(gunMod.penetration)||100))/100
        };
      }
      const fire = () => original.call(this, shooter, x, y, z, dx, dy, dz, weapon);
      const physics = this.physics;
      if (!bypassWorld || typeof physics?.castIntervals !== 'function') return fire();
      const nativeCastIntervals = physics.castIntervals;
      const ownDescriptor=Object.getOwnPropertyDescriptor(physics,'castIntervals');
      const bulletGame=this;
      const bypassCastIntervals = function(...args) {
        if (this===physics&&args[7]===2&&Array.isArray(args[8])&&
            args[8]===bulletGame._bulletPath?._w) {
          args[8].length = 0;
          return args[8];
        }
        return nativeCastIntervals.apply(this, args);
      };
      try { physics.castIntervals = bypassCastIntervals; }
      catch { return fire(); }
      if (physics.castIntervals !== bypassCastIntervals) return fire();
      try {
        return fire();
      } finally {
        if (ownDescriptor) Object.defineProperty(physics,'castIntervals',ownDescriptor);
        else delete physics.castIntervals;
      }
    };

    Object.defineProperty(wrapper, '__clutcherSilentAim', { value: true });

    g.fireBullet = wrapper;
    hookedGame = g;
  }


  const smokeHookedManagers = new WeakSet();
  const bloodHookedEffects = new WeakSet();
  const objectiveHookedControllers=new WeakSet();
  const moneyHookedGames=new WeakSet();
  const moneyHookedHuds=new WeakSet();

  function withVirtualMoney(g,callback) {
    if (!cfg.infiniteMoney||!g.player) return callback();
    const real=Number(g.player.money)||0;
    g.player.money=Number(g.modeCtl?.maxMoney)||16000;
    try {return callback();}
    finally {g.player.money=real;}
  }

  function ensureObjectiveHooks() {
    const g=window.game;
    if (!g) return;
    const ctl=g.modeCtl;
    if (ctl&&!objectiveHookedControllers.has(ctl)) {
      if (typeof ctl.update==='function') {
        const original=ctl.update;
        ctl.update=function(dt,...args) {
          if (cfg.fastPlant&&this.state==='live'&&this.carrier===g.player&&
              this.plantProgress>0) this.plantProgress=1;
          if (cfg.fastDefuse&&this.state==='planted'&&this.defuser===g.player&&
              this.defuseProgress>0) this.defuseProgress=1;
          return original.call(this,dt,...args);
        };
      }
      if (typeof ctl.inBuyZone==='function') {
        const original=ctl.inBuyZone;
        ctl.inBuyZone=function(entity,...args) {
          if (cfg.buyAnywhere&&entity===g.player) return true;
          return original.call(this,entity,...args);
        };
      }
      if (typeof ctl.buyTimeOk==='function') {
        const original=ctl.buyTimeOk;
        ctl.buyTimeOk=function(...args) {
          if (cfg.buyAnytime&&['freeze','live'].includes(this.state)) return true;
          return original.apply(this,args);
        };
      }
      objectiveHookedControllers.add(ctl);
    }
    if (typeof g.tryBuy==='function'&&!moneyHookedGames.has(g)) {
      const original=g.tryBuy;
      g.tryBuy=function(...args) {
        if (!cfg.infiniteMoney) return original.apply(this,args);
        this._buyLogRoll?.();
        const buys=Array.isArray(this._roundBuys)?this._roundBuys:null;
        const before=buys?.length||0;
        let result;
        try {result=withVirtualMoney(this,()=>original.apply(this,args));}
        finally {
          const removed=buys?buys.splice(before):[];
          for (const state of Object.values(this.weapons?.states||{})) {
            if (removed.includes(state?.buy)) state.buy=null;
          }
          this.hud?.updateMoney?.();this.hud?.refreshBuyMoney?.(true);
        }
        return result;
      };
      moneyHookedGames.add(g);
    }
    const hud=g.hud;
    if (hud&&!moneyHookedHuds.has(hud)) {
      for (const name of ['updateMoney','refreshBuyMoney']) {
        if (typeof hud[name]!=='function') continue;
        const original=hud[name];
        hud[name]=function(...args) {
          return withVirtualMoney(g,()=>original.apply(this,args));
        };
      }
      moneyHookedHuds.add(hud);
    }
  }

  // =====================================================
  // MOTION BLUR (frame accumulation overlay)
  // =====================================================
  // The native pipeline has no velocity blur, so we accumulate recent
  // frames on a 2D canvas stacked over the game canvas. Capture happens
  // synchronously inside the post-processing render call so the WebGL
  // drawing buffer is still valid.
  function ensureMotionCanvas(canvas) {
    const now=performance.now();
    if(canvas!==motionBoundsCanvas||!motionBounds||now-motionBoundsAt>200){
      motionBoundsCanvas=canvas;motionBounds=canvas.getBoundingClientRect();motionBoundsAt=now;
    }
    const rect=motionBounds;
    if(!motionCanvas){
      motionCanvas=document.createElement('canvas');
      motionCanvas.id='amnesis-motion-blur';
      motionCanvas.style.cssText='position:fixed;pointer-events:none;z-index:9;';
      document.documentElement.append(motionCanvas);
      motionCtx=motionCanvas.getContext('2d');
    }
    const w=Math.max(1,canvas.width||Math.round(rect.width));
    const h=Math.max(1,canvas.height||Math.round(rect.height));
    if(motionCanvas.width!==w||motionCanvas.height!==h){motionCanvas.width=w;motionCanvas.height=h;}
    const key=[rect.left,rect.top,rect.width,rect.height,w,h].join('|');
    if(key!==motionBoundsKey){
      motionBoundsKey=key;
      motionCanvas.style.left=rect.left+'px';
      motionCanvas.style.top=rect.top+'px';
      motionCanvas.style.width=rect.width+'px';
      motionCanvas.style.height=rect.height+'px';
    }
  }
  function removeMotionCanvas(){
    if(!motionCanvas&&!motionBoundsCanvas&&!motionBounds)return;
    if(motionCanvas){motionCanvas.remove();motionCanvas=null;motionCtx=null;}
    motionBoundsCanvas=null;motionBounds=null;motionBoundsAt=0;motionBoundsKey='';
  }
  function captureMotionFrame(g){
    if(!motionCanvas||!motionCtx||!cfg.motionBlur) return;
    const canvas=g?.renderer?.domElement;
    if(!canvas) return;
    const ctx=motionCtx;
    const strength=Math.max(0,Math.min(100,Number(cfg.motionBlurStrength)||55))/100;
    const decay=0.35+0.6*strength;
    ctx.globalCompositeOperation='destination-in';
    ctx.fillStyle='rgba(0,0,0,'+decay.toFixed(3)+')';
    ctx.fillRect(0,0,motionCanvas.width,motionCanvas.height);
    ctx.globalCompositeOperation='source-over';
    ctx.globalAlpha=Math.max(0.05,1-decay);
    try{ctx.drawImage(canvas,0,0,motionCanvas.width,motionCanvas.height);}catch{}
    ctx.globalAlpha=1;
  }
  function ensureMotionHook(g){
    const post=g?.postfx;
    if(!post||typeof post.render!=='function'||motionPostHooks.has(post)) return;
    const previous=post.render;
    post.render=function(...args){
      const result=previous.apply(this,args);
      try{captureMotionFrame(g);}catch{}
      return result;
    };
    motionPostHooks.add(post);
  }
  function updateMotionBlur(g){
    const canvas=g?.renderer?.domElement;
    if(cfg.motionBlur&&canvas){
      ensureMotionHook(g);
      ensureMotionCanvas(canvas);
    } else removeMotionCanvas();
  }

  // =====================================================
  // NATIVE POST-FX GRADING + BLOOM
  // =====================================================
  function applyNativeGrade(g){
    const uniforms=g?.postfx?.grade?.uniforms;
    if(!uniforms) return;
    const key=[cfg.postfxGrade,cfg.gradeSaturation,cfg.gradeContrast,
      cfg.gradeVignette].join('|');
    if(gradeApplyKeys.get(uniforms)===key)return;
    gradeApplyKeys.set(uniforms,key);
    const apply=(uniform,raw,min,max,fallback)=>{
      if(!uniform||typeof uniform.value!=='number') return;
      if(!gradeOriginals.has(uniform)) gradeOriginals.set(uniform,uniform.value);
      const base=gradeOriginals.get(uniform);
      const n=Number(raw);
      uniform.value=cfg.postfxGrade
        ? Math.max(min,Math.min(max,Number.isFinite(n)?n:fallback))/100
        : base;
    };
    apply(uniforms.uSat,cfg.gradeSaturation,0,300,107);
    apply(uniforms.uContrast,cfg.gradeContrast,50,200,104);
    apply(uniforms.uVig,cfg.gradeVignette,0,100,20);
  }
  function applyBloomPref(g){
    const post=g?.postfx;
    if(!post||typeof post.setBloom!=='function') return;
    const highlightBloom=!!cfg.espHighlight&&g?.state==='playing';
    const wanted=!!cfg.enableBloom||highlightBloom;
    const key=[wanted,cfg.enableBloom,cfg.bloomStrength,highlightBloom,
      cfg.espHighlightStrength].join('|');
    if(bloomApplyKeys.get(post)===key)return;
    bloomApplyKeys.set(post,key);
    if(wanted){
      if(!bloomState.has(post)){
        bloomState.set(post,{
          nativeOn:post.bloomOn===true,
          nativeStrength:post.bloom&&typeof post.bloom.strength==='number'?post.bloom.strength:null,
          nativeRadius:post.bloom&&typeof post.bloom.radius==='number'?post.bloom.radius:null,
          nativeThreshold:post.bloom&&typeof post.bloom.threshold==='number'?post.bloom.threshold:null
        });
        try{post.setBloom(true);}catch{}
      }
      const state=bloomState.get(post);
      if(state.nativeStrength!==null&&post.bloom&&typeof post.bloom.strength==='number'){
        const n=Number(cfg.bloomStrength);
        const manual=cfg.enableBloom?Math.max(0,Math.min(1,
          (Number.isFinite(n)?n:16)/100)):0;
        const glow=highlightBloom ? .25+Math.max(0,Math.min(30,
          Number(cfg.espHighlightStrength)||12))/30*1.15 : 0;
        post.bloom.strength=Math.max(manual,glow);
      }
      if(post.bloom&&state.nativeRadius!==null)
        post.bloom.radius=highlightBloom?Math.max(state.nativeRadius,.72):state.nativeRadius;
      if(post.bloom&&state.nativeThreshold!==null)
        post.bloom.threshold=highlightBloom?Math.min(state.nativeThreshold,.42):state.nativeThreshold;
    } else if(bloomState.has(post)){
      const state=bloomState.get(post);
      bloomState.delete(post);
      try{post.setBloom(state.nativeOn);}catch{}
      if(state.nativeStrength!==null&&post.bloom&&typeof post.bloom.strength==='number')
        post.bloom.strength=state.nativeStrength;
      if(state.nativeRadius!==null&&post.bloom)post.bloom.radius=state.nativeRadius;
      if(state.nativeThreshold!==null&&post.bloom)post.bloom.threshold=state.nativeThreshold;
    }
  }

  // =====================================================
  // ECONOMY: VIRTUAL INFINITE CREDITS + HUD + AUTO-BUY
  // =====================================================
  const DEFAULT_REAL_CREDITS=600;
  const defaultInventory=()=>({coins:DEFAULT_REAL_CREDITS,items:[],equipped:{},
    equippedT:{},stats:{games:0,kills:0,wins:0}});
  function isInventoryStorage(store,key){
    try{return store===window.localStorage&&String(key)===INV_KEY;}catch{return false;}
  }
  function dispatchCreditsStorageEvent(){
    try{
      window.dispatchEvent(new StorageEvent('storage',{key:INV_KEY,oldValue:null,
        newValue:null,url:location.href}));return;
    }catch{}
    try{
      const event=new Event('storage');
      Object.defineProperty(event,'key',{value:INV_KEY});window.dispatchEvent(event);
    }catch{}
  }
  function notifyCreditsChanged(){
    const notify=()=>{
      dispatchCreditsStorageEvent();
      try{window.game?.hud?.refreshMenuChrome?.();}catch{}
    };
    notify();setTimeout(notify,0);setTimeout(notify,100);
  }
  function enableCreditsVirtualization(){
    if(creditsVirtualized) return;
    const proto=Storage.prototype;
    const state={proto,getItem:proto.getItem,setItem:proto.setItem,
      virtualCoins:null,virtualGet:null,virtualSet:null};
    state.virtualGet=function(key){
      const raw=state.getItem.call(this,key);
      if(!isInventoryStorage(this,key)) return raw;
      let data;
      try{data=JSON.parse(raw);}catch{}
      if(!data||typeof data!=='object'||Array.isArray(data)) data=defaultInventory();
      data.coins=VIRTUAL_CREDITS;state.virtualCoins=VIRTUAL_CREDITS;
      return JSON.stringify(data);
    };
    state.virtualSet=function(key,value){
      if(!isInventoryStorage(this,key)) return state.setItem.call(this,key,value);
      let realCoins=DEFAULT_REAL_CREDITS;
      try{
        const real=JSON.parse(state.getItem.call(this,INV_KEY));
        if(real&&Number.isFinite(Number(real.coins)))realCoins=Number(real.coins);
      }catch{}
      try{
        const next=JSON.parse(String(value));
        if(next&&typeof next==='object'&&!Array.isArray(next)){
          const submitted=Number(next.coins);
          if(Number.isFinite(submitted)&&Number.isFinite(state.virtualCoins)&&
              submitted>state.virtualCoins)realCoins+=submitted-state.virtualCoins;
          if(Number.isFinite(submitted))state.virtualCoins=submitted;
          next.coins=realCoins;
          return state.setItem.call(this,key,JSON.stringify(next));
        }
      }catch{}
      return state.setItem.call(this,key,value);
    };
    try{
      proto.getItem=state.virtualGet;proto.setItem=state.virtualSet;
      if(proto.getItem!==state.virtualGet||proto.setItem!==state.virtualSet){
        proto.getItem=state.getItem;proto.setItem=state.setItem;return;
      }
    }catch{
      try{proto.getItem=state.getItem;}catch{}
      try{proto.setItem=state.setItem;}catch{}
      return;
    }
    creditsStorageOriginals=state;
    creditsVirtualized=true;
    notifyCreditsChanged();
  }
  function disableCreditsVirtualization(){
    const state=creditsStorageOriginals;
    if(!creditsVirtualized||!state) return;
    if(state.proto.getItem===state.virtualGet)state.proto.getItem=state.getItem;
    if(state.proto.setItem===state.virtualSet)state.proto.setItem=state.setItem;
    creditsVirtualized=false;
    creditsStorageOriginals=null;
    notifyCreditsChanged();
  }
  function syncEconomyCredits(){
    if(cfg.infiniteCredits&&!creditsVirtualized) enableCreditsVirtualization();
    else if(!cfg.infiniteCredits&&creditsVirtualized) disableCreditsVirtualization();
  }
  syncEconomyCredits();
  function readCredits(){
    if(creditsVirtualized) return VIRTUAL_CREDITS;
    try{
      const data=JSON.parse(localStorage.getItem(INV_KEY)||'null');
      return data&&typeof data.coins==='number'?data.coins:0;
    }catch{return 0;}
  }
  function updateEconomyHud(g){
    if(!cfg.economyHud||!g?.player){
      if(economyHudEl||economyHudNext||economyHudSignature){
        economyHudEl?.remove();economyHudEl=null;
        economyHudNext=0;economyHudSignature='';
      }
      return;
    }
    if(!economyHudEl){
      economyHudEl=document.createElement('div');
      economyHudEl.id='amnesis-economy-hud';
      document.documentElement.append(economyHudEl);
    }
    const now=performance.now();
    if(now<economyHudNext)return;
    economyHudNext=now+200;
    const money=Math.round(Number(g.player.money)||0);
    const credits=readCredits();
    const round=Number.isFinite(Number(g.modeCtl?.roundNum))?g.modeCtl.roundNum:'-';
    const signature=[money,credits,round,cfg.infiniteCredits,cfg.accent].join('|');
    if(signature===economyHudSignature)return;
    economyHudSignature=signature;
    economyHudEl.style.cssText='position:fixed;left:14px;bottom:14px;z-index:2147483644;'+
      'pointer-events:none;font:12px/1.4 Consolas,"Courier New",monospace;color:#eaeaf0;'+
      'background:#0b0b0ddd;border-left:2px solid '+cfg.accent+';padding:6px 10px;';
    economyHudEl.innerHTML=
      '<b style="color:'+cfg.accent+'">ECONOMY</b><br>'+
      'Money: $'+money+'<br>'+
      'Credits: '+(cfg.infiniteCredits?'&#8734;':credits)+'<br>'+
      'Round: '+round;
  }
  function tryBuyId(g,id){
    if(!id||typeof g?.tryBuy!=='function') return false;
    try{return !!g.tryBuy(id,{quiet:true});}catch{return false;}
  }
  const autoBuyState={round:null,done:false,nextAt:0};
  function runAutoBuyPurchases(g){
    const preset=cfg.autoBuyPreset;
    const team=g.player?.team;
    if(preset==='off') return;
    const rifle=team==='CT'?'m4a1s':'ak47';
    const smg=team==='CT'?'mp9':'mac10';
    if(preset==='rifle') tryBuyId(g,rifle);
    else if(preset==='smg') tryBuyId(g,smg);
    else if(preset==='sniper') tryBuyId(g,'awp');
    else if(preset==='pistol') tryBuyId(g,'deagle');
    else if(preset==='full'){tryBuyId(g,rifle);tryBuyId(g,'p250');}
    if(cfg.autoBuyArmor) tryBuyId(g,'kevlarhelmet');
    if(cfg.autoBuyKit&&team==='CT') tryBuyId(g,'defkit');
    if(cfg.autoBuyGrenades){
      for(let i=0;i<Math.min(4,Number(cfg.autoBuyFlash)||0);i++) tryBuyId(g,'flash');
      for(let i=0;i<Math.min(4,Number(cfg.autoBuyHE)||0);i++) tryBuyId(g,'he');
      for(let i=0;i<Math.min(4,Number(cfg.autoBuySmoke)||0);i++) tryBuyId(g,'smoke');
    }
  }
  function autoBuyTick(g){
    if(!cfg.autoBuyEnabled||cfg.autoBuyPreset==='off'){
      autoBuyState.round=null;autoBuyState.done=false;return;
    }
    if(!g||g.state!=='playing'||!g.player?.alive) return;
    const ctl=g.modeCtl;
    if(!ctl) return;
    const round=ctl.roundNum??ctl.round??null;
    if(round!==autoBuyState.round){
      autoBuyState.round=round;autoBuyState.done=false;
      autoBuyState.nextAt=(Number(g.time)||0)+0.25;
    }
    if(autoBuyState.done) return;
    if(ctl.state!=='freeze'){autoBuyState.done=true;return;}
    if((Number(g.time)||0)<autoBuyState.nextAt) return;
    if(typeof ctl.buyTimeOk==='function'&&!ctl.buyTimeOk()) return;
    if(typeof ctl.inBuyZone==='function'&&!ctl.inBuyZone(g.player)) return;
    try{runAutoBuyPurchases(g);}catch(error){console.warn('[AMNESIS AutoBuy]',error);}
    autoBuyState.done=true;
  }
  function applyGodMode(g){
    if(!consoleState.god||!g?.player?.alive) return;
    const p=g.player;
    p.health=Math.max(Number(p.health)||0,100);
    if('armor' in p) p.armor=Math.max(Number(p.armor)||0,100);
  }

  // =====================================================
  // UNOFFICIAL CONSOLE
  // =====================================================
  function isConsoleInput(el){return !!(consoleEl&&el===consoleInputEl);}
  function consoleTyping(){
    return consoleState.open&&isConsoleInput(document.activeElement);
  }
  function ensureConsole(){
    if(consoleEl) return;
    consoleEl=document.createElement('div');
    consoleEl.id='amnesis-console';
    consoleEl.style.cssText='position:fixed;left:0;right:0;top:0;height:46vh;min-height:220px;'+
      'z-index:2147483646;display:none;flex-direction:column;background:#050507f2;'+
      'border-bottom:1px solid #ff3b4a;font:12px/1.45 Consolas,"Courier New",monospace;'+
      'color:#d9d9e2;box-shadow:0 10px 40px #000a;';
    consoleLogEl=document.createElement('div');
    consoleLogEl.style.cssText='flex:1;overflow:auto;padding:8px 12px;white-space:pre-wrap;word-break:break-word;';
    consoleInputEl=document.createElement('input');
    consoleInputEl.type='text';consoleInputEl.spellcheck=false;consoleInputEl.autocomplete='off';
    consoleInputEl.style.cssText='border:0;border-top:1px solid #3a1418;background:#0b0b0e;'+
      'color:#fff;padding:9px 12px;font:12px Consolas,monospace;outline:none;';
    consoleInputEl.placeholder='Command (type "help"). Esc to close.';
    consoleInputEl.addEventListener('input',()=>{consoleState.histIndex=-1;});
    consoleInputEl.addEventListener('keydown',event=>{
      event.stopPropagation();
      if(event.key==='Enter'){
        event.preventDefault();
        const value=consoleInputEl.value;
        consoleInputEl.value='';
        runConsoleCommand(value);
      } else if(event.key==='Escape'){event.preventDefault();closeConsole();}
      else if(event.key==='ArrowUp'){event.preventDefault();navigateConsoleHistory(-1);}
      else if(event.key==='ArrowDown'){event.preventDefault();navigateConsoleHistory(1);}
    });
    consoleEl.append(consoleLogEl,consoleInputEl);
    document.documentElement.append(consoleEl);
  }
  function navigateConsoleHistory(direction){
    const history=consoleState.history;
    if(!history.length) return;
    let index=consoleState.histIndex;
    if(index<0) index=history.length;
    index+=direction;
    if(index<0) index=0;
    if(index>=history.length){
      consoleState.histIndex=-1;
      consoleInputEl.value='';
      return;
    }
    consoleState.histIndex=index;
    consoleInputEl.value=history[index]||'';
  }
  function consolePrint(text,color){
    ensureConsole();
    if(!consoleLogEl) return;
    const line=document.createElement('div');
    if(color) line.style.color=color;
    line.textContent=String(text);
    consoleLogEl.append(line);
    consoleLogEl.scrollTop=consoleLogEl.scrollHeight;
  }
  function openConsole(){
    if(!cfg.consoleEnabled) return;
    ensureConsole();
    consoleState.open=true;
    consoleEl.style.display='flex';
    consoleState.lockEl=document.pointerLockElement;
    if(consoleState.lockEl){try{document.exitPointerLock();}catch{}}
    document.body.style.cursor='default';
    try{consoleInputEl.focus();}catch{}
  }
  function closeConsole(){
    consoleState.open=false;
    if(consoleEl) consoleEl.style.display='none';
    document.body.style.cursor='';
    const target=consoleState.lockEl?.isConnected?consoleState.lockEl:document.querySelector('#game canvas');
    if(consoleState.lockEl&&target&&!document.pointerLockElement){
      try{Promise.resolve(target.requestPointerLock()).catch(()=>{});}catch{}
    }
    consoleState.lockEl=null;
  }
  function toggleConsole(){if(consoleState.open) closeConsole();else openConsole();}
  function runConsoleCommand(raw){
    const text=String(raw||'').trim();
    const g=window.game;
    consolePrint('> '+text,'#ff8090');
    if(!text) return;
    consoleState.history.push(text);
    if(consoleState.history.length>100) consoleState.history.shift();
    consoleState.histIndex=-1;
    const parts=text.split(/\s+/);
    const command=parts[0].toLowerCase();
    const args=parts.slice(1);
    const onOff=value=>{
      if(value==null) return null;
      const s=value.toLowerCase();
      if(['on','1','true','yes'].includes(s)) return true;
      if(['off','0','false','no'].includes(s)) return false;
      return null;
    };
    const flag=(current,value)=>{const parsed=onOff(value);return parsed==null?current:parsed;};
    switch(command){
      case 'help':
        consolePrint([
          'help - this list','clear - clear output',
          'noclip [on|off] - fly through walls',
          'god [on|off] - never take damage',
          'speed <n> - noclip fly speed','tp <x y z> | tp spawn - teleport',
          'pos - print position',
          'map <flat|arena|sky|parkour|pillars> - set map preset',
          'credits [on|off] - infinite shop credits',
          'thirdperson [on|off]','esp [on|off] - box ESP','fov <n> - camera FOV',
          'bloom [on|off] / grade [on|off] / motionblur [on|off]',
          'give <weapon id>','buy <buy id>','heal','close'
        ].join('\n'));
        break;
      case 'clear':
        if(consoleLogEl) consoleLogEl.replaceChildren();
        break;
      case 'close': case 'exit':
        closeConsole();
        break;
      case 'noclip':
        consoleState.noclip=flag(consoleState.noclip,args[0]);
        if(!consoleState.noclip) noclipState.pos=null;
        consolePrint('noclip '+(consoleState.noclip?'ON':'OFF'),consoleState.noclip?'#7dff9a':'#ff9a9a');
        break;
      case 'god':
        consoleState.god=flag(consoleState.god,args[0]);
        consolePrint('god '+(consoleState.god?'ON':'OFF'),consoleState.god?'#7dff9a':'#ff9a9a');
        break;
      case 'speed':{
        const n=Number(args[0]);
        if(Number.isFinite(n)) consoleState.noclipSpeed=Math.max(1,Math.min(200,n));
        consolePrint('noclip speed = '+consoleState.noclipSpeed);
        break;}
      case 'tp':{
        if(!g?.player){consolePrint('no player');break;}
        if((args[0]||'').toLowerCase()==='spawn'){
          const spawn=flatWorldState?.spawn||{x:0,y:2,z:0};
          g.player.x=spawn.x;g.player.y=spawn.y;g.player.z=spawn.z;
        } else {
          const coords=args.map(Number);
          if(coords.length>=3&&coords.slice(0,3).every(Number.isFinite)){
            g.player.x=coords[0];g.player.y=coords[1];g.player.z=coords[2];
          } else {consolePrint('usage: tp <x y z> | tp spawn');break;}
        }
        g.player.vx=g.player.vy=g.player.vz=0;
        noclipState.pos=null;
        consolePrint('teleported');
        break;}
      case 'pos': case 'where':{
        if(!g?.player){consolePrint('no player');break;}
        const p=g.player;
        consolePrint('pos '+[p.x,p.y,p.z].map(v=>(Number(v)||0).toFixed(2)).join(', ')+
          '  yaw '+((Number(p.yaw)||0)*180/Math.PI).toFixed(1)+'  team '+(p.team||'?'));
        break;}
      case 'map':{
        const preset=(args[0]||'').toLowerCase();
        if(['flat','arena','sky','parkour','pillars'].includes(preset)){
          cfg.funMapPreset=preset;save();
          consolePrint('map preset = '+preset+' (enable Custom Map to apply)');
        } else consolePrint('presets: flat, arena, sky, parkour, pillars');
        break;}
      case 'credits':
        cfg.infiniteCredits=flag(cfg.infiniteCredits,args[0]);save();
        syncEconomyCredits();
        consolePrint('infinite credits '+(cfg.infiniteCredits?'ON':'OFF'));
        break;
      case 'thirdperson':
        cfg.thirdPerson=flag(cfg.thirdPerson,args[0]);save();
        consolePrint('third person '+(cfg.thirdPerson?'ON':'OFF'));
        break;
      case 'esp':
        cfg.boxESP=flag(cfg.boxESP,args[0]);save();
        consolePrint('box ESP '+(cfg.boxESP?'ON':'OFF'));
        break;
      case 'fov':{
        const n=Number(args[0]);
        if(Number.isFinite(n)){cfg.fovOverride=true;cfg.cameraFov=Math.max(60,Math.min(130,n));save();}
        consolePrint('fov = '+(g?.camera?.fov??cfg.cameraFov));
        break;}
      case 'bloom':
        cfg.enableBloom=flag(cfg.enableBloom,args[0]);save();
        consolePrint('bloom '+(cfg.enableBloom?'ON':'OFF'));
        break;
      case 'grade':
        cfg.postfxGrade=flag(cfg.postfxGrade,args[0]);save();
        consolePrint('grading '+(cfg.postfxGrade?'ON':'OFF'));
        break;
      case 'motionblur': case 'mblur':
        cfg.motionBlur=flag(cfg.motionBlur,args[0]);save();
        consolePrint('motion blur '+(cfg.motionBlur?'ON':'OFF'));
        break;
      case 'give': case 'buy':{
        const id=(args[0]||'').toLowerCase();
        if(!id){consolePrint('usage: '+command+' <id>');break;}
        consolePrint((tryBuyId(g,id)?'bought ':'could not buy ')+id);
        break;}
      case 'heal':{
        if(!g?.player){consolePrint('no player');break;}
        g.player.health=100;
        if('armor' in g.player) g.player.armor=100;
        consolePrint('healed');
        break;}
      default:
        consolePrint('unknown command: '+command+' (try "help")','#ff9a9a');
    }
  }
  function noclipActive(){return consoleState.noclip&&!!window.game?.player;}
  function runNoclipUpdate(player,nativeUpdate,g,dt,input,rest){
    if(!noclipState.pos||noclipState.player!==player){
      noclipState.player=player;
      noclipState.pos={x:Number(player.x)||0,y:Number(player.y)||0,z:Number(player.z)||0};
    }
    player.x=noclipState.pos.x;player.y=noclipState.pos.y;player.z=noclipState.pos.z;
    player.vx=player.vy=player.vz=0;
    // Run the native update so mouse look, weapon state and timers stay exact.
    try{nativeUpdate.call(player,dt,input,...rest);}catch{}
    const speed=Math.max(1,Math.min(200,Number(consoleState.noclipSpeed)||14));
    let forward=0,right=0,up=0;
    if(typeof input?.downA==='function'){
      forward=Number(!!input.downA('forward'))-Number(!!input.downA('back'));
      right=Number(!!input.downA('right'))-Number(!!input.downA('left'));
      if(input.downA('jump')) up+=1;
    }
    if(typeof input?.downKey==='function'&&input.downKey('crouch')) up-=1;
    const yaw=Number(player.yaw)||0;
    const sin=Math.sin(yaw),cos=Math.cos(yaw);
    let dx=-sin*forward+cos*right;
    let dz=-cos*forward-sin*right;
    const length=Math.hypot(dx,dz,up);
    if(length>0){dx/=length;dz/=length;up/=length;}
    const step=speed*Math.max(0,Number(dt)||0);
    noclipState.pos.x+=dx*step;
    noclipState.pos.y+=up*step;
    noclipState.pos.z+=dz*step;
    player.x=noclipState.pos.x;
    player.y=noclipState.pos.y;
    player.z=noclipState.pos.z;
    player.vx=player.vy=player.vz=0;
    player.onGround=false;
    player.onLadder=false;
    player.jumpBuffer=0;
    player._behind=null;
  }

  function ensureGameplayFeatureHooks() {
    const g = window.game;
    if (!g) return;
    if (typeof g.playerShoot === 'function' && !g.playerShoot.__amnesisNoSpread) {
      const original = g.playerShoot;
      const wrapper = function(weapon, spreadX, spreadY, ...rest) {
        const mod=currentGunModifier(this);
        if (cfg.noSpread) { spreadX = 0; spreadY = 0; }
        else if(mod){const factor=Math.max(0,Math.min(500,
          Number(mod.spread)||100))/100;spreadX*=factor;spreadY*=factor;}
        const weapons=this.weapons;
        const punchP=weapons?.punchP,punchY=weapons?.punchY;
        if(mod&&weapons){const recoil=Math.max(0,Math.min(500,
          Number(mod.recoil)||100))/100;weapons.punchP=(Number(punchP)||0)*recoil;
          weapons.punchY=(Number(punchY)||0)*recoil;}
        try{return original.call(this, weapon, spreadX, spreadY, ...rest);}
        finally{if(weapons){weapons.punchP=punchP;weapons.punchY=punchY;}}
      };
      Object.defineProperty(wrapper, '__amnesisNoSpread', {value:true});
      g.playerShoot = wrapper;
    }
    if (typeof g.flashPlayer === 'function' && !g.flashPlayer.__amnesisNoFlash) {
      const original = g.flashPlayer;
      const wrapper = function(...args) {
        if (cfg.removeFlash) return;
        return original.apply(this, args);
      };
      Object.defineProperty(wrapper, '__amnesisNoFlash', {value:true});
      g.flashPlayer = wrapper;
    }
    const smoke = g.grenadeMgr;
    if (smoke && !smokeHookedManagers.has(smoke)) {
      for (const [name, disabledValue] of [
        ['bloomSmoke', undefined], ['lineBlockedBySmoke', false],
        ['smokeGrey', 0], ['smokeCover', 0]
      ]) {
        if (typeof smoke[name] !== 'function') continue;
        const original = smoke[name];
        smoke[name] = function(...args) {
          if (cfg.noSmoke) return disabledValue;
          return original.apply(this, args);
        };
      }
      smokeHookedManagers.add(smoke);
    }
    const effects=g.effects;
    if (effects&&!bloodHookedEffects.has(effects)) {
      for (const name of ['blood','bloodSplat']) {
        if (typeof effects[name]!=='function') continue;
        const original=effects[name];
        effects[name]=function(...args) {
          if (cfg.noBlood) return;
          return original.apply(this,args);
        };
      }
      bloodHookedEffects.add(effects);
    }
  }


  // =====================================================
  // AUTO BHOP
  // =====================================================

  // Tracks the real (trusted) Space key, then re-sends a fresh Space keydown
  // every frame while it's held so a jump registers the moment you land.
  let spaceHeld = false;

  window.addEventListener('keydown', e => {
    if (e.isTrusted && e.code === 'Space') spaceHeld = true;
  }, true);

  window.addEventListener('keyup', e => {
    if (e.isTrusted && e.code === 'Space') spaceHeld = false;
  }, true);

  window.addEventListener('blur', () => { spaceHeld = false; });

  function bhopFrame() {
    requestAnimationFrame(bhopFrame);

    if (!(cfg.autoBhop || cfg.superBhop) || !spaceHeld || uiOpen) return;
    if (window.game?.state !== 'playing') return;

    const target = window.game?.renderer?.domElement ||
      document.querySelector('#game canvas') || document.body;
    if (!target) return;

    try {
      target.dispatchEvent(new KeyboardEvent('keydown', {
        key: ' ', code: 'Space', keyCode: 32, which: 32,
        repeat: false, bubbles: true, cancelable: true
      }));
    } catch (error) {
      console.warn('[Auto Bhop]', error);
    }
  }

  requestAnimationFrame(bhopFrame);

  function applySuperBhopBoost(player, g) {
    if (!cfg.superBhop || !spaceHeld || uiOpen || g?.state !== 'playing' ||
        !player?.alive || player.onGround || player.onLadder) return;
    const baseSpeed = Number(g.weapons?.maxSpeed?.());
    if (!(baseSpeed > 0)) return;
    const percent = Math.max(100, Math.min(500,
      Number(cfg.superBhopSpeedPercent) || 250));
    const targetSpeed = baseSpeed * percent / 100;
    const currentSpeed = Math.hypot(Number(player.vx) || 0, Number(player.vz) || 0);
    if (currentSpeed >= targetSpeed) return;
    if (currentSpeed > 0.01) {
      const scale = targetSpeed / currentSpeed;
      player.vx *= scale;
      player.vz *= scale;
      return;
    }
    player.vx = -Math.sin(Number(player.yaw) || 0) * targetSpeed;
    player.vz = -Math.cos(Number(player.yaw) || 0) * targetSpeed;
  }

  // =====================================================
  // THIRD PERSON
  // =====================================================
  // Clutcher has two independent renders: the world camera and a
  // first-person weapon scene. Shift only the WORLD render so mouse,
  // movement, bullet origins, audio and the viewmodel rig stay native.
  // The game's existing animated lobby character provides the body.

  const tp = {
    game: null, agent: null, weapon: null, paint: null, glove: null, lastAt: 0,
    visualCamera: null, inRender: false, pendingActions: [], deathUntil: 0
  };
  const aaState={game:null,round:null,wasAlive:false,startedAt:0,
    shotFlip:false,freeSide:1,freeUntil:0};
  const tpKnifeTextureEntries=new Map();
  let tpKnifeTextureRoot=null,tpKnifeTextureImage=null;

  function restoreThirdPersonKnifeTexture() {
    for (const [mesh,entry] of tpKnifeTextureEntries) {
      if (mesh.material===entry.cloned) mesh.material=entry.original;
      entry.textures.forEach(texture=>texture.dispose?.());
      const originals=Array.isArray(entry.original)?entry.original:[entry.original];
      entry.owned.forEach((mat,index)=>{if(mat!==originals[index])mat.dispose?.();});
    }
    tpKnifeTextureEntries.clear();tpKnifeTextureRoot=null;tpKnifeTextureImage=null;
  }

  function updateThirdPersonKnifeTexture(agent,image) {
    const root=agent?.heldWeapon;
    if (!root||!image) {if(tpKnifeTextureEntries.size)restoreThirdPersonKnifeTexture();return;}
    if (tpKnifeTextureRoot!==root||tpKnifeTextureImage!==image) {
      restoreThirdPersonKnifeTexture();tpKnifeTextureRoot=root;tpKnifeTextureImage=image;
    }
    const transformKey=[cfg.skinTextureRepeatX,cfg.skinTextureRepeatY,
      cfg.skinTextureOffsetX,cfg.skinTextureOffsetY,cfg.skinTextureRotation,
      cfg.skinTextureFlipY,cfg.skinTextureScroll].join('|');
    const finishKey=cfg.skinFinishGlow?'glow':'normal';
    const textureAnimation=cfg.skinTextureScroll?skinTextureAnimationState():null;
    for (const entry of tpKnifeTextureEntries.values()){
      if(entry.transformKey!==transformKey){entry.textures.forEach(configureSkinTexture);
        entry.transformKey=transformKey;}
      if(textureAnimation)
        for(const texture of entry.textures)animateSkinTexture(texture,textureAnimation);
      const sources=Array.isArray(entry.original)?entry.original:[entry.original];
      entry.owned.forEach((mat,index)=>{applySkinMaterialFinish(mat,sources[index],true);
        if(mat&&entry.finishKey!==finishKey)mat.needsUpdate=true;});
      entry.finishKey=finishKey;
    }
    root.traverse?.(mesh=>{
      if (!mesh?.isMesh||!mesh.material||!mesh.geometry?.attributes?.uv||
          tpKnifeTextureEntries.has(mesh)) return;
      const original=mesh.material;
      const sources=Array.isArray(original)?original:[original];
      const owned=sources.map(mat=>mat?.clone?.()||mat);
      const textures=[];
      owned.forEach((mat,index)=>{
        const source=sources[index];if(!mat||!source?.map?.clone)return;
        const texture=source.map.clone();texture.image=image;configureSkinTexture(texture);
        mat.map=texture;mat.color?.set?.(0xffffff);
        applySkinMaterialFinish(mat,source,true);mat.needsUpdate=true;textures.push(texture);
      });
      const cloned=Array.isArray(original)?owned:owned[0];
      mesh.material=cloned;tpKnifeTextureEntries.set(mesh,{original,owned,cloned,textures,
        transformKey,finishKey:''});
    });
  }

  function syncAntiAimState(g) {
    const round=g?.modeCtl?.roundNum??(g?.roundActive?1:0);
    const alive=!!g?.player?.alive;
    if (!cfg.antiAim||g!==aaState.game||round!==aaState.round||
        (alive&&!aaState.wasAlive)) {
      aaState.game=g;aaState.round=round;aaState.startedAt=performance.now();
      aaState.shotFlip=false;aaState.freeSide=1;aaState.freeUntil=0;
    }
    aaState.wasAlive=alive;
  }

  const funState={emoteNext:0,emoteAction:null,shakeNext:0,discoNext:0,
    confettiNext:0,knifeNext:0,damageNext:0,bounceNext:0};
  const flatWorldState={scene:null,physics:null,plates:[],resources:[],bodies:[],
    floorY:null,groundDescriptor:null,groundHeight:null,key:'',origin:null,spawn:null,
    infinitePlate:null,queryFloor:-100};
  let uploadedCustomMap=null,uploadedCustomMapName='',customMapVersion=0;
  const funFovOriginals=new WeakMap();
  const funEnemyHeadOriginals=new Map();
  const funEnemyBodyOriginals=new Map();
  let funHeadBone=null,funHeadScale=null,funBodyRoot=null,funBodyScale=null;
  let funLaunchRequested=false,funConfettiRequested=false,funShakeRequested=false;

  function funBots(g) {
    return Array.isArray(g?.botMgr?.bots)?g.botMgr.bots.filter(bot=>bot?.alive):[];
  }

  function validateCustomMap(data) {
    if (!data||typeof data!=='object'||!Array.isArray(data.platforms))
      throw Error('Map JSON needs a platforms array.');
    if (data.platforms.length>200) throw Error('Map exceeds 200 platforms.');
    const platforms=data.platforms.map((part,index)=>{
      const x=Number(part.x)||0,y=Number(part.y)||0,z=Number(part.z)||0;
      const width=Number(part.width??part.w),depth=Number(part.depth??part.d);
      const height=Math.max(.05,Math.min(50,Number(part.height??part.h)||.5));
      if (!(width>0&&depth>0&&width<=500&&depth<=500)||
          ![x,y,z].every(Number.isFinite)) throw Error('Invalid platform '+(index+1));
      const color=/^#[0-9a-f]{6}$/i.test(part.color||'')?part.color:'#696969';
      return {x,y,z,width,depth,height,color};
    });
    const spawn=data.spawn&&typeof data.spawn==='object'?{
      x:Number(data.spawn.x)||0,y:Number(data.spawn.y)||2,z:Number(data.spawn.z)||0
    }:{x:0,y:2,z:0};
    return {name:String(data.name||'Custom Map').slice(0,64),platforms,spawn,
      floorY:Number.isFinite(Number(data.floorY))?
        Math.max(-100,Math.min(100,Number(data.floorY))):-50};
  }

  async function loadCustomMapFile(file) {
    if (!file||file.size>512*1024) throw Error('Map JSON must be under 512 KB.');
    if (!/\.json$/i.test(file.name)&&file.type!=='application/json')
      throw Error('Choose a JSON map file.');
    uploadedCustomMap=validateCustomMap(JSON.parse(await file.text()));
    uploadedCustomMapName=file.name;customMapVersion++;
    return uploadedCustomMap;
  }

  function funMapDefinition(preset,groundY,size,color) {
    const platform=(x,y,z,width,depth,height=.5,c=color)=>
      ({x,y,z,width,depth,height,color:c});
    if (preset==='custom'&&uploadedCustomMap) return uploadedCustomMap;
    if (preset==='arena') return {floorY:groundY-25,spawn:{x:0,y:groundY+2,z:0},platforms:[
      platform(0,groundY,0,120,120,1),platform(0,groundY+3,0,18,18,3,'#8b2731'),
      platform(-38,groundY+2,-38,16,16,2),platform(38,groundY+2,-38,16,16,2),
      platform(-38,groundY+2,38,16,16,2),platform(38,groundY+2,38,16,16,2)
    ]};
    if (preset==='sky') return {floorY:groundY-60,spawn:{x:0,y:groundY+12,z:0},platforms:[
      platform(0,groundY+10,0,24,24,1,'#7188a8'),
      platform(35,groundY+15,0,18,18,1,'#8ca8c8'),platform(-35,groundY+18,5,16,16,1,'#8ca8c8'),
      platform(0,groundY+23,40,20,20,1,'#a7bdd8'),platform(5,groundY+29,-42,14,14,1,'#a7bdd8'),
      platform(48,groundY+34,38,12,12,1,'#d0e4f4'),platform(-48,groundY+38,-35,12,12,1,'#d0e4f4')
    ]};
    if (preset==='parkour') {const platforms=[];
      for(let i=0;i<24;i++)platforms.push(platform(i*8,groundY+i*.9,
        Math.sin(i*.8)*12,5+(i%3),5+(i%2),.6,i%2?'#a92c3a':'#555a64'));
      return {floorY:groundY-30,spawn:{x:0,y:groundY+2,z:0},platforms};}
    if (preset==='pillars') {const platforms=[platform(0,groundY,0,120,120,1)];
      for(let x=-40;x<=40;x+=20)for(let z=-40;z<=40;z+=20){const h=2+((x*x+z*z)/400)%8;
        platforms.push(platform(x,groundY+h,z,7,7,h,'#65525f'));}
      return {floorY:groundY-25,spawn:{x:0,y:groundY+12,z:0},platforms};}
    return {infinite:true,floorY:groundY,spawn:{x:0,y:groundY+2,z:0},
      platforms:[platform(0,groundY,0,size,size,.5)]};
  }

  function cleanupFlatWorld() {
    flatWorldState.plates.forEach(plate=>plate?.parent?.remove?.(plate));
    flatWorldState.resources.forEach(resource=>resource?.dispose?.());
    const physics=flatWorldState.physics;
    if (physics) {
      for(const body of flatWorldState.bodies){const index=physics.boxes?.indexOf(body);
        if(index>=0)physics.boxes.splice(index,1);}
      if(flatWorldState.bodies.length)physics.finalize?.();
      if (flatWorldState.floorY!==null) physics.floorY=flatWorldState.floorY;
      if (flatWorldState.groundDescriptor)
        Object.defineProperty(physics,'groundHeight',flatWorldState.groundDescriptor);
      else if (flatWorldState.groundHeight) delete physics.groundHeight;
    }
    Object.assign(flatWorldState,{scene:null,physics:null,plates:[],resources:[],bodies:[],
      floorY:null,groundDescriptor:null,groundHeight:null,key:'',origin:null,spawn:null,
      infinitePlate:null,queryFloor:-100});
  }

  function updateFlatWorld(g) {
    if (!cfg.funFlatWorld||!g?.scene||!g.physics) {
      if(flatWorldState.scene)cleanupFlatWorld();return;
    }
    const size=Math.max(100,Math.min(1000,Number(cfg.funFlatPlateSize)||400));
    const groundY=Math.max(-50,Math.min(100,Number(cfg.funFlatGroundY)||0));
    const preset=cfg.funMapPreset;
    const key=[preset,size,cfg.funFlatPlateColor,groundY,customMapVersion].join('|');
    if (flatWorldState.scene!==g.scene||flatWorldState.physics!==g.physics||
        flatWorldState.key!==key) {
      cleanupFlatWorld();
      const physics=g.physics;
      flatWorldState.scene=g.scene;flatWorldState.physics=physics;
      flatWorldState.floorY=physics.floorY;flatWorldState.key=key;
      flatWorldState.origin={x:Number(g.player?.x)||0,z:Number(g.player?.z)||0};
      flatWorldState.groundDescriptor=Object.getOwnPropertyDescriptor(physics,'groundHeight');
      flatWorldState.groundHeight=physics.groundHeight;
      const nativeGround=physics.groundHeight;
      physics.groundHeight=function(x,startY,z) {
        const native=typeof nativeGround==='function'?nativeGround.call(this,x,startY,z):-100;
        const floor=Number(flatWorldState.queryFloor);
        return Number.isFinite(native)&&native>floor?native:floor;
      };
      let donor=g.viewmodel?._puffs?.[0]?.mesh;
      if (!donor) g.scene.traverse?.(node=>{
        if(!donor&&node?.isMesh&&!node.isSkinnedMesh&&!Array.isArray(node.material)&&
            node.geometry&&node.material)donor=node;
      });
      const definition=funMapDefinition(preset,groundY,size,cfg.funFlatPlateColor);
      flatWorldState.queryFloor=Number(definition.floorY);
      flatWorldState.spawn={x:flatWorldState.origin.x+definition.spawn.x,
        y:definition.spawn.y,z:flatWorldState.origin.z+definition.spawn.z};
      physics.floorY=Number(definition.floorY);
      for(const part of definition.platforms) {
        const x=flatWorldState.origin.x+part.x,z=flatWorldState.origin.z+part.z;
        try {
          if (donor?.constructor&&donor.geometry?.constructor&&donor.material?.constructor) {
            const geometry=new donor.geometry.constructor(part.width,part.depth,1,1);
            const color=parseInt(String(part.color||'#696969').slice(1),16);
            const material=new donor.material.constructor({color,roughness:1,metalness:0});
            const plate=new donor.constructor(geometry,material);
            plate.name='AMNESIS_Map_Platform';plate.rotation.x=-Math.PI/2;
            plate.position.set(x,part.y+.002,z);plate.receiveShadow=true;plate.frustumCulled=false;
            g.scene.add(plate);flatWorldState.plates.push(plate);
            flatWorldState.resources.push(geometry,material);
            if(definition.infinite)flatWorldState.infinitePlate=plate;
          }
        } catch(error){console.warn('[AMNESIS Fun] Map platform visual:',error);}
        if(!definition.infinite&&typeof physics.addBox==='function'){
          const before=physics.boxes.length;
          physics.addBox(x-part.width/2,part.y-part.height,z-part.depth/2,
            x+part.width/2,part.y,z+part.depth/2,'concrete',7);
          const body=physics.boxes[before];if(body)flatWorldState.bodies.push(body);
        }
      }
      if(flatWorldState.bodies.length)physics.finalize?.();
    }
    if (flatWorldState.infinitePlate&&g.player) {
      flatWorldState.infinitePlate.position.set(
        Math.round(Number(g.player.x)||0),groundY+.002,
        Math.round(Number(g.player.z)||0));
    }
  }

  function spawnFunConfetti(g,x,y,z,count=24) {
    if (typeof g?.effects?.spawn!=='function') return;
    const colors=[0xff2f65,0xffdc3b,0x31e8ff,0x77ff48,0xaa55ff,0xffffff];
    for(let i=0;i<count;i++) {
      const angle=Math.random()*Math.PI*2,speed=1.5+Math.random()*4;
      g.effects.spawn(x,y,z,{life:.7+Math.random()*1.2,
        vx:Math.cos(angle)*speed,vy:2+Math.random()*5,vz:Math.sin(angle)*speed,
        grav:5,drag:.4,s0:.035+Math.random()*.04,s1:.005,
        color:colors[i%colors.length],a0:1,a1:0,flicker:true});
    }
  }

  function restoreFunScales() {
    if (funHeadBone&&funHeadScale) funHeadBone.scale?.copy?.(funHeadScale);
    if (funBodyRoot&&funBodyScale) funBodyRoot.scale?.copy?.(funBodyScale);
    funHeadBone=null;funHeadScale=null;funBodyRoot=null;funBodyScale=null;
    for(const [bone,scale] of funEnemyHeadOriginals) bone.scale?.copy?.(scale);
    funEnemyHeadOriginals.clear();
    for(const [root,scale] of funEnemyBodyOriginals) root.scale?.copy?.(scale);
    funEnemyBodyOriginals.clear();
  }

  function updateFunFeatures(g) {
    updateFlatWorld(g);
    if(!cfg.funEnemyBounce)funState.bounceNext=0;
    const active=cfg.funEmoteLoop||cfg.funBigHead||cfg.funGiantBody||
      cfg.funEnemyBigHeads||cfg.funEnemyBodyScale||cfg.funFovPulse||
      cfg.funCameraShake||cfg.funDisco||cfg.funConfettiAura||
      cfg.funEnemyBounce||cfg.funMagnetAura||cfg.funOrbitEnemies||
      cfg.funKnifeAura||cfg.funDamageAura||funLaunchRequested||
      funConfettiRequested||funShakeRequested||funState.emoteAction||
      funHeadBone||funBodyRoot||funEnemyHeadOriginals.size||
      funEnemyBodyOriginals.size||funFovOriginals.has(g);
    if(!active)return;
    const now=performance.now(),agent=tp.agent;
    if (cfg.funEmoteLoop&&thirdPersonActive(g)&&agent?.loco) {
      if (now>=funState.emoteNext) {
        const name=cfg.funEmote,duration=Math.max(.5,Math.min(10,
          Number(cfg.funEmoteDuration)||2));
        let played=0;
        if (agent.loco.hasAction?.(name)) played=agent.loco.playAction?.(name,duration)||duration;
        else if (agent.play?.(name,{loop:true})) played=duration;
        if (played) {funState.emoteAction=name;funState.emoteNext=now+played*1000;}
        else funState.emoteNext=now+1000;
      }
    } else if (funState.emoteAction) {
      if (agent?.loco?._action?.name===funState.emoteAction) agent.loco.stopAction?.();
      funState.emoteAction=null;funState.emoteNext=0;
    }

    const head=agent?.bones?.head_0||agent?.bones?.head;
    if (cfg.funBigHead&&head?.scale) {
      if (funHeadBone!==head) {
        if(funHeadBone&&funHeadScale)funHeadBone.scale.copy(funHeadScale);
        funHeadBone=head;funHeadScale=head.scale.clone();
      }
      head.scale.copy(funHeadScale).multiplyScalar(
        Math.max(.5,Math.min(5,Number(cfg.funHeadScale)||2)));
    } else if(funHeadBone&&funHeadScale){funHeadBone.scale.copy(funHeadScale);funHeadBone=null;funHeadScale=null;}

    const body=agent?.root;
    if (cfg.funGiantBody&&body?.scale) {
      if(funBodyRoot!==body){if(funBodyRoot&&funBodyScale)funBodyRoot.scale.copy(funBodyScale);
        funBodyRoot=body;funBodyScale=body.scale.clone();}
      body.scale.copy(funBodyScale).multiplyScalar(
        Math.max(.3,Math.min(4,Number(cfg.funBodyScale)||1.6)));
    } else if(funBodyRoot&&funBodyScale){funBodyRoot.scale.copy(funBodyScale);funBodyRoot=null;funBodyScale=null;}

    if (cfg.funEnemyBigHeads) {
      const enemyHeads=new Set();
      for(const bot of funBots(g)) {
        const botAgent=characterAgent(bot);
        const bone=botAgent?.bones?.head_0||botAgent?.bones?.head;
        if(!bone?.scale)continue;enemyHeads.add(bone);
        if(!funEnemyHeadOriginals.has(bone))funEnemyHeadOriginals.set(bone,bone.scale.clone());
        bone.scale.copy(funEnemyHeadOriginals.get(bone)).multiplyScalar(
          Math.max(.5,Math.min(5,Number(cfg.funEnemyHeadScale)||2)));
      }
      for(const [bone,scale] of funEnemyHeadOriginals)if(!enemyHeads.has(bone)){
        bone.scale.copy(scale);funEnemyHeadOriginals.delete(bone);}
    } else if(funEnemyHeadOriginals.size) {
      for(const [bone,scale] of funEnemyHeadOriginals)bone.scale.copy(scale);
      funEnemyHeadOriginals.clear();
    }

    if(cfg.funEnemyBodyScale){
      const enemyBodies=new Set();
      for(const bot of funBots(g)){
        const bodyRoot=characterAgent(bot)?.root;
        if(!bodyRoot?.scale)continue;enemyBodies.add(bodyRoot);
        if(!funEnemyBodyOriginals.has(bodyRoot))
          funEnemyBodyOriginals.set(bodyRoot,bodyRoot.scale.clone());
        bodyRoot.scale.copy(funEnemyBodyOriginals.get(bodyRoot)).multiplyScalar(
          Math.max(.3,Math.min(4,Number(cfg.funEnemyScale)||1.5)));
      }
      for(const [bodyRoot,scale] of funEnemyBodyOriginals)if(!enemyBodies.has(bodyRoot)){
        bodyRoot.scale.copy(scale);funEnemyBodyOriginals.delete(bodyRoot);}
    } else if(funEnemyBodyOriginals.size) {
      for(const [bodyRoot,scale] of funEnemyBodyOriginals)bodyRoot.scale.copy(scale);
      funEnemyBodyOriginals.clear();
    }

    if (cfg.funFovPulse&&!g.scoped&&g.camera) {
      if(!funFovOriginals.has(g))funFovOriginals.set(g,g.camera.fov);
      const base=cfg.fovOverride?Number(cfg.cameraFov)||90:Number(g.baseFov)||73.74;
      const amount=Math.max(1,Math.min(60,Number(cfg.funFovAmount)||15));
      const speed=Math.max(.2,Math.min(10,Number(cfg.funFovSpeed)||2));
      g.camera.fov=base+Math.sin(now/1000*speed*Math.PI*2)*amount;
      g.camera.updateProjectionMatrix?.();
    } else if(funFovOriginals.has(g)&&g.camera){
      g.camera.fov=funFovOriginals.get(g);g.camera.updateProjectionMatrix?.();funFovOriginals.delete(g);}

    if ((cfg.funCameraShake&&now>=funState.shakeNext)||funShakeRequested) {
      const amount=Math.max(0,Math.min(16,Number(cfg.funShakeIntensity)||4));
      g.effects?.screenShake?.(amount,12,.18);funState.shakeNext=now+180;funShakeRequested=false;
    }
    if (cfg.funDisco&&now>=funState.discoNext&&g.player) {
      const colors=[0xff2055,0x25d9ff,0x8cff32,0xffd633,0xae4cff];
      g.effects?.flashLight?.(g.player.x,g.player.y+1.2,g.player.z,
        colors[Math.floor(now/120)%colors.length],12,.12);funState.discoNext=now+90;
    }
    if ((cfg.funConfettiAura&&now>=funState.confettiNext)||funConfettiRequested) {
      if(g.player)spawnFunConfetti(g,g.player.x,g.player.y+1,g.player.z,
        funConfettiRequested?80:8);
      funState.confettiNext=now+140;funConfettiRequested=false;
    }

    const botFeatureActive=cfg.funEnemyBounce||cfg.funMagnetAura||
      cfg.funOrbitEnemies||cfg.funKnifeAura||cfg.funDamageAura||funLaunchRequested;
    const bots=botFeatureActive?funBots(g):[];
    const p=g.player,funCombat=botFeatureActive&&rageCombatActive(g,false);
    if(cfg.funEnemyBounce&&funCombat&&!cfg.funFreezeEnemies&&!cfg.funOrbitEnemies&&
        now>=funState.bounceNext){
      const power=Math.max(2,Math.min(20,Number(cfg.funEnemyBouncePower)||10));
      for(const bot of bots)if(bot.onGround){bot.vy=power;bot.onGround=false;}
      funState.bounceNext=now+Math.max(200,Math.min(3000,
        Number(cfg.funEnemyBounceInterval)||750));
    } else if(!cfg.funEnemyBounce) funState.bounceNext=0;
    if (p&&funCombat&&cfg.funMagnetAura) for(const bot of bots) {
      const dx=p.x-bot.x,dz=p.z-bot.z,length=Math.hypot(dx,dz)||1;
      const speed=Math.max(1,Math.min(30,Number(cfg.funMagnetStrength)||8));
      bot.vx=dx/length*speed;bot.vz=dz/length*speed;
    }
    if (p&&funCombat&&cfg.funOrbitEnemies) {
      const radius=Math.max(1,Math.min(15,Number(cfg.funOrbitRadius)||4));
      const speed=Math.max(-360,Math.min(360,Number(cfg.funOrbitSpeed)||90))*Math.PI/180;
      bots.forEach((bot,index)=>{
        const angle=now/1000*speed+index*Math.PI*2/Math.max(1,bots.length);
        bot.x=p.x+Math.cos(angle)*radius;bot.z=p.z+Math.sin(angle)*radius;
        const ground=g.physics?.groundHeight?.(bot.x,p.y+4,bot.z);
        if(Number.isFinite(ground))bot.y=g.map?.visualGround?.(bot.x,bot.z,ground)??ground;
        bot._visY=bot.y;bot.vx=bot.vy=bot.vz=0;bot.yaw=-angle+Math.PI;
        characterAgent(bot)?.setTransform?.(bot.x,bot.y,bot.z,bot.yaw);
      });
    }
    if (funLaunchRequested&&p&&funCombat) {
      for(const bot of bots){const dx=bot.x-p.x,dz=bot.z-p.z,l=Math.hypot(dx,dz)||1;
        bot.vx=dx/l*12;bot.vy=14;bot.vz=dz/l*12;bot.onGround=false;}
      funLaunchRequested=false;
    }

    if (cfg.funKnifeAura&&funCombat&&now>=funState.knifeNext&&p?.alive&&
        g.weapons?.def?.()?.class==='knife') {
      const range=Math.max(1,Math.min(3,Number(cfg.funKnifeAuraRange)||2.3));
      let target=null,best=range;
      for(const bot of bots){const dx=bot.x-p.x,dy=bot.y+1.1-(p.y+p.eyeH),dz=bot.z-p.z;
        const d=Math.hypot(dx,dy,dz);if(d<best&&g.physics?.lineClear?.(p.x,p.y+p.eyeH,p.z,bot.x,bot.y+1.1,bot.z)){best=d;target={bot,dx,dy,dz,d};}}
      if(target){const heavy=!!cfg.funKnifeHeavy,def=g.weapons.def();
        g.meleeAttack?.(p,heavy?65:40,def,heavy?180:90,heavy,
          target.dx/target.d,target.dy/target.d,target.dz/target.d);
        thirdPersonAction(g,'knife',{heavy});funState.knifeNext=now+(heavy?1000:500);}
    }
    if (cfg.funDamageAura&&funCombat&&now>=funState.damageNext&&p?.alive) {
      const range=Math.max(1,Math.min(50,Number(cfg.funDamageAuraRange)||10));
      const damage=Math.max(1,Math.min(500,Number(cfg.funDamageAuraDamage)||100));
      const def=g.weapons?.def?.()||{class:'rifle',id:'amnesis_aura',armorPen:1};
      for(const bot of bots){const d=Math.hypot(bot.x-p.x,bot.y-p.y,bot.z-p.z);
        if(d<=range&&g.physics?.lineClear?.(p.x,p.y+p.eyeH,p.z,bot.x,bot.y+1,bot.z))
          g.dealDamage?.(bot,damage,p,false,def,'chest',0,false);}
      funState.damageNext=now+Math.max(50,Math.min(2000,Number(cfg.funDamageAuraRate)||250));
    }
  }

  const tpPostHooks = new WeakSet();
  const tpRendererHooks = new WeakSet();
  const tpWeaponHooks = new WeakSet();
  const tpGameHooks = new WeakSet();
  const tpViewmodelHooks = new WeakSet();

  function thirdPersonActive(g) {
    return !!(
      cfg.thirdPerson && g && g.state === 'playing' &&
      g.player && (g.player.alive || performance.now() < tp.deathUntil) &&
      g.camera && g.scene &&
      !g._topCam && !g._skinView && !g._buyPreview &&
      !g._caseView && !g.scoped
    );
  }

  function returnThirdPersonBody(g) {
    restoreThirdPersonKnifeTexture();
    const agent = tp.agent;
    if (agent?.root) {
      // Only move the character back if the game is still using it
      // as its menu/buy preview. It may have loaded a replacement.
      if (g?.previewAgent === agent && g.previewScene) {
        if (agent.root.parent !== g.previewScene) {
          g.previewScene.add(agent.root);
        }
        agent.root.position.set(0.35, 0, 0);
      } else if (agent.root.parent === g?.scene) {
        g.scene.remove(agent.root);
      }
    }
    tp.agent = null;
    tp.weapon = null;
    tp.paint = null;
    tp.glove = null;
    tp.lastAt = 0;
    tp.pendingActions.length = 0;
    tp.deathUntil = 0;
    if (g) g.__amnesisThirdCamera = null;
  }

  function thirdPersonWeaponType(id) {
    if (isKnife(id)) return 'knife';
    if (/^(?:glock|usp|p2000|p250|fiveseven|tec9|cz75|deagle|revolver|dual|elite)/i.test(id)) {
      return 'pistol';
    }
    if (/^(?:mac10|mp5|mp7|mp9|ump|p90|bizon)/i.test(id)) return 'smg';
    if (/^(?:nova|mag7|xm1014|sawedoff)/i.test(id)) return 'shotgun';
    if (/^(?:m249|negev)/i.test(id)) return 'machinegun';
    if (/^(?:he|hegrenade|flash|flashbang|smoke|smokegrenade|molotov|incend|incgrenade|decoy)$/i.test(id)) return 'grenade';
    if (id === 'c4') return 'c4';
    return 'rifle';
  }

  // Resolve the exact third-person weapon ID, including the team's knife
  // (knife_ct / knife_t) and any equipped knife model. The game exposes
  // this through _povLoadout; using 'knife' directly can fail to load a
  // world model and prevents the correct action clips from being selected.
  function thirdPersonHeldWeapon(g) {
    const current = g.weapons?.current;
    if (!current) return null;
    let loadout,id;
    try { loadout = g._povLoadout?.(g.player); id=loadout?.wid; } catch {}
    if (!id) {
      id = current === 'knife'
        ? (g.player?.team === 'T' ? 'knife_t' : 'knife_ct')
        : current;
    }
    return {
      id,
      type: g.weapons?.def?.()?.class || thirdPersonWeaponType(current),
      paintOpts:loadout?.paintOpts||{}
    };
  }

  // The world player rig has its own animation controller (unlike the
  // first-person viewmodel). Apply actions only after setWeapon has
  // finished loading its world model, not while it still has the lobby gun.
  function thirdPersonDispatchAction(g, action) {
    const agent = tp.agent;
    if (!agent?.loco || agent._weaponId !== action.weaponId ||
        !thirdPersonActive(g)) return false;
    if (funState.emoteAction&&agent.loco?._action?.name===funState.emoteAction) {
      agent.loco.stopAction?.();funState.emoteAction=null;funState.emoteNext=0;
    }
    try {
      if (action.kind === 'knife') {
        agent.knifeAttack?.(action.heavy ? 'stab' : 'swing');
      } else if (action.kind === 'reload') {
        const elapsed = (performance.now() - action.at) / 1000;
        const remaining = Math.max(0.3, action.duration - elapsed);
        agent.reload?.(action.weaponId, remaining, {
          empty: action.empty, crouched: action.crouched
        });
      } else if (action.kind === 'shoot') {
        agent.shoot?.(action.weaponId, { crouched: action.crouched });
      } else if (action.kind === 'pin') {
        agent.pullPin?.(action.weaponId);
      } else if (action.kind === 'throw') {
        agent.throwGrenade?.({
          under: action.under, crouched: action.crouched
        });
      }
      return true;
    } catch (error) {
      console.warn('[Third Person] action:', error);
      return true;
    }
  }

  function thirdPersonAction(g, kind, details = {}) {
    if (!thirdPersonActive(g)) return;
    const weapon = thirdPersonHeldWeapon(g);
    if (!weapon) return;
    const event = {
      kind, weaponId: weapon.id, at: performance.now(), ...details
    };
    if (!thirdPersonDispatchAction(g, event)) {
      // A new weapon model loads asynchronously. Permit a brief delay for
      // the action to reach the right rig without replaying old swings.
      tp.pendingActions.push(event);
      if (tp.pendingActions.length > 12) tp.pendingActions.shift();
    }
  }

  function thirdPersonFlushActions(g, currentId) {
    const now = performance.now();
    tp.pendingActions = tp.pendingActions.filter(action => {
      const ttl = action.kind === 'reload' ? 1200 :
        action.kind === 'pin' ? 900 : 450;
      if (action.weaponId !== currentId || now - action.at > ttl) {
        return false;
      }
      return !thirdPersonDispatchAction(g, action);
    });
  }

  function ensureThirdPersonActionHooks(g) {
    const weapons = g?.weapons;
    if (!weapons || tpWeaponHooks.has(weapons)) return;

    // Native gameplay remains unchanged; these wrappers only send visual
    // animation events to the separate third-person world character.
    if (typeof weapons.knifeAttack === 'function') {
      const original = weapons.knifeAttack;
      weapons.knifeAttack = function(heavy, ...args) {
        const result = original.call(this, heavy, ...args);
        if (this.current === 'knife') {
          thirdPersonAction(g, 'knife', { heavy: !!heavy });
        }
        return result;
      };
    }

    if (typeof weapons.startReload === 'function') {
      const original = weapons.startReload;
      weapons.startReload = function(...args) {
        const definition = this.def?.();
        const state = this.state?.();
        const empty = Number(state?.ammo) <= 0;
        const amount = Math.max(0, Math.min(
          (definition?.mag || 0) - (state?.ammo || 0),
          state?.reserve || 0
        ));
        const duration = definition?.shellReload
          ? Math.max(definition.reload || 0, amount * (definition.reload || 0))
          : (definition?.reload || 1);
        const result = original.apply(this, args);
        if (this.reloading) {
          thirdPersonAction(g, 'reload', {
            duration, empty,
            crouched: !!g.player?.crouching
          });
        }
        return result;
      };
    }

    if (typeof weapons.fire === 'function') {
      const original = weapons.fire;
      weapons.fire = function(...args) {
        const current = this.current;
        const ammoBefore=Number(this.state?.()?.ammo);
        const result = original.apply(this, args);
        const ammoAfter=Number(this.state?.()?.ammo);
        if (cfg.antiAim&&cfg.aaOnShot&&this.current===current&&
            firearmClasses.has(this.def?.()?.class)&&
            Number.isFinite(ammoBefore)&&ammoAfter<ammoBefore) {
          aaState.shotFlip=!aaState.shotFlip;
        }
        const gunMod=currentGunModifier(g);
        if (gunMod&&this.current===current&&Number.isFinite(ammoBefore)&&
            ammoAfter<ammoBefore&&Number(this.nextFire)>Number(g.time)) {
          const rate=Math.max(10,Math.min(1000,Number(gunMod.fireRate)||100));
          this.nextFire=g.time+(this.nextFire-g.time)*100/rate;
        }
        if (this.current === current) {
          thirdPersonAction(g, 'shoot', {
            crouched: !!g.player?.crouching
          });
        }
        return result;
      };
    }

    // Weapon release produces the third-person overhand / underhand
    // grenade clip. Capture the throw direction before the game clears it.
    if (typeof weapons.throwGrenade === 'function') {
      const original = weapons.throwGrenade;
      weapons.throwGrenade = function(...args) {
        const id = this.current;
        const under = !!this.grenadeUnder;
        const wasCooking = !!this.grenadeCooking;
        const result = original.apply(this, args);
        if (wasCooking && thirdPersonWeaponType(id) === 'grenade') {
          thirdPersonAction(g, 'throw', {
            under, crouched: !!g.player?.crouching
          });
        }
        return result;
      };
    }

    tpWeaponHooks.add(weapons);
  }

  function ensureThirdPersonExtraHooks(g) {
    // The weapon system calls viewmodel.pullPin once when cooking starts.
    // Mirror it to the separate third-person rig, keeping native controls.
    const vm = g?.viewmodel;
    if (vm && !tpViewmodelHooks.has(vm)) {
      if (typeof vm.pullPin === 'function') {
        const original = vm.pullPin;
        vm.pullPin = function(...args) {
          const result = original.apply(this, args);
          if (g.weapons?.grenadeCooking &&
              thirdPersonWeaponType(g.weapons?.current) === 'grenade') {
            thirdPersonAction(g, 'pin');
          }
          return result;
        };
      }
      tpViewmodelHooks.add(vm);
    }
    if (tpGameHooks.has(g)) return;

    // The game only applies these reactions to bot world rigs. Apply the
    // same hit-group and direction to the player's third-person rig.
    function reactToHit(victim, attacker, headshot, weapon, hitgroup, hitSide) {
      if (victim !== g.player || !victim?.alive ||
          !thirdPersonActive(g) || !tp.agent) return;
      let zone = weapon && /molotov|incend/i.test(weapon.id || weapon.name || '')
        ? 'molotov'
        : headshot || /head|neck/i.test(String(hitgroup || ''))
          ? 'head'
          : /stomach|leg|arm/i.test(String(hitgroup || ''))
            ? String(hitgroup).toLowerCase() : 'chest';
      let side = 'f';
      if (zone === 'leg' || zone === 'arm') {
        side = hitSide === 4 || hitSide === 6 ? 'l' : 'r';
      } else if (attacker && attacker !== victim &&
                 Number.isFinite(attacker.x) && Number.isFinite(attacker.z)) {
        const dx = attacker.x - victim.x;
        const dz = attacker.z - victim.z;
        const sin = Math.sin(victim.yaw || 0);
        const cos = Math.cos(victim.yaw || 0);
        const front = dx * -sin + dz * -cos;
        const lateral = dx * cos - dz * sin;
        side = Math.abs(lateral) > Math.abs(front)
          ? (lateral > 0 ? 'r' : 'l') : (front < 0 ? 'b' : 'f');
      }
      try { tp.agent.flinch?.(zone, side); }
      catch (error) { console.warn('[Third Person] flinch:', error); }
    }

    if (typeof g.dealDamage === 'function') {
      const original = g.dealDamage;
      g.dealDamage = function(victim, amount, attacker, headshot, weapon,
                               hitgroup, hitSide, ...rest) {
        const before = victim?.health;
        const dealtBefore=Number(this.player?._dmgDealt)||0;
        if (cfg.lethalShots && attacker === this.player && victim !== attacker &&
            victim?.alive && victim.team !== attacker?.team &&
            firearmClasses.has(weapon?.class)) {
          const health = Math.max(0, Number(victim.health) || 0);
          const armor = Math.max(0, Number(victim.armor) || 0);
          amount = Math.max(Number(amount) || 0, health + armor * 2 + 1);
        }
        const result = original.call(this, victim, amount, attacker, headshot,
          weapon, hitgroup, hitSide, ...rest);
        if (attacker===this.player) {
          const dealt=Math.max(0,(Number(this.player?._dmgDealt)||0)-dealtBefore);
          sessionStats.damage+=dealt;
          const healthDamage=Number.isFinite(before)?
            Math.max(0,Number(before)-Math.max(0,Number(victim?.health)||0)):0;
          if(victim!==this.player&&victim?.team!==this.player?.team&&
              Math.max(dealt,healthDamage)>0&&cfg.customHitmarker){
            hitmarkerState.started=performance.now();
            hitmarkerState.until=hitmarkerState.started+
              Math.max(50,Math.min(2000,Number(cfg.hitmarkerDuration)||220));
          }
        }
        if (Number.isFinite(before) && victim?.health < before) {
          reactToHit(victim, attacker, headshot, weapon, hitgroup, hitSide);
        }
        return result;
      };
    }
    if (typeof g.damagePlayer === 'function') {
      const original = g.damagePlayer;
      g.damagePlayer = function(...args) {
        const before = this.player?.health;
        const result = original.apply(this, args);
        if (Number.isFinite(before) && this.player?.health < before) {
          reactToHit(this.player, args[1], false, null, 'chest', 0);
        }
        return result;
      };
    }

    // Keep the third-person body in view briefly on death so the game's
    // real ragdoll-style death clip can play before the usual spectator view.
    if (typeof g.killEntity === 'function') {
      const original = g.killEntity;
      g.killEntity = function(victim, attacker, weapon, headshot, hitgroup, ...rest) {
        const killsBefore=Number(this.player?.kills)||0;
        if (victim === this.player && victim?.alive && cfg.thirdPerson &&
            tp.agent?.loco && this.state === 'playing') {
          try {
            const region = headshot ? 'head' :
              hitgroup === 'stomach' || hitgroup === 'leg' ? hitgroup : 'chest';
            const duration = Number(tp.agent.die?.(
              region, !!victim.crouching, !!headshot
            ));
            tp.deathUntil = performance.now() +
              Math.min(2800, Math.max(950, (duration || 1.8) * 1000));
          } catch (error) {
            console.warn('[Third Person] death:', error);
          }
        }
        const wasAlive = !!victim?.alive;
        const result = original.call(this, victim, attacker, weapon, headshot,
          hitgroup, ...rest);
        sessionStats.kills+=Math.max(0,(Number(this.player?.kills)||0)-killsBefore);
        // Fire only for the local player's confirmed enemy kill, not every hit.
        const local = this.player;
        const creditedToLocal = attacker === local ||
          (attacker != null && local != null &&
           (attacker === local.id || attacker?.id === local.id && local.id != null));
        if (wasAlive && victim !== local && victim?.alive === false &&
            creditedToLocal && (victim.team == null || victim.team !== local?.team)) {
          playHitsound();
          if (cfg.funKillConfetti) spawnFunConfetti(this,
            Number(victim.x)||0,(Number(victim.y)||0)+1,Number(victim.z)||0,60);
          if (cfg.skinRandomKnife||cfg.skinRandomGloves||cfg.skinRandomFinish)
            rerollRuntimeSkins();
          if (cfg.autoInspectKill) pendingInspect={
            weapon:this.weapons?.current,
            expires:performance.now()+1500
          };
        }
        return result;
      };
    }
    tpGameHooks.add(g);
  }

  // =====================================================
  // RAGE: ANTI AIM (VISUAL THIRD-PERSON MODEL)
  // =====================================================
  // Only the visible character rig changes. Changing player.yaw/pitch
  // would redirect shots, input, and the actual first-person camera.
  // Recompute from the physical eye: visible crosshair target first,
  // then nearest visible enemy, then nearest hidden enemy.
  const aaNumber = (value, min, max, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
  };

  function antiAimOffsets(settings, now) {
    const radians = Math.PI / 180;
    const interval = aaNumber(settings.aaInterval, 40, 1000, 120);
    const step = Math.floor(Math.max(0, now) / interval);
    const side = step % 2 ? 1 : -1;
    const range = aaNumber(settings.aaJitterRange, 0, 180, 60);
    let jitter = 0;
    if (settings.aaJitter === 'center') jitter = side * range / 2;
    if (settings.aaJitter === 'offset') jitter = step % 2 ? range : 0;
    if (settings.aaJitter === 'three') jitter = [-range / 2, 0, range / 2][step % 3];
    // Deterministic per interval: drawing more frames never speeds up jitter.
    if (settings.aaJitter === 'random') {
      const random = Math.sin((step + 1) * 12.9898) * 43758.5453;
      jitter = ((random - Math.floor(random)) - .5) * range;
    }
    const amount = aaNumber(settings.aaDesyncAmount, 0, 60, 35);
    let body = 0;
    if (settings.aaDesync === 'static') body = amount;
    if (settings.aaDesync === 'alternate') body = side * amount;
    if (settings.aaDesync === 'sway') body = Math.sin(now / interval * Math.PI) * amount;
    if (settings.aaFreestand) body=aaState.freeSide*amount;
    const inverted=!!settings.aaInvert !== (!!settings.aaOnShot&&aaState.shotFlip);
    if (inverted) body = -body;
    const spin = settings.aaYawMode === 'spin' ?
      now / 1000 * aaNumber(settings.aaSpinSpeed, -360, 360, 90) : 0;
    return (aaNumber(settings.aaYawOffset, -180, 180, 0) + jitter + body + spin) * radians;
  }

  function updateAntiAimFreestand(g,p,selected,baseYaw) {
    if (!cfg.aaFreestand||!selected?.enemy||performance.now()<aaState.freeUntil) return;
    aaState.freeUntil=performance.now()+180;
    const enemy=selected.enemy;
    const ex=Number(enemy.x),ey=Number(enemy.y)+Number(enemy.eyeH??1.6256),ez=Number(enemy.z);
    if (![ex,ey,ez].every(Number.isFinite)) return;
    const rightX=Math.cos(baseYaw),rightZ=-Math.sin(baseYaw);
    const scoreSide=side=>{
      let score=0;
      for (const height of [.55,1.05,1.55]) {
        const tx=Number(p.x)+rightX*.35*side;
        const ty=Number(p.y)+height;
        const tz=Number(p.z)+rightZ*.35*side;
        const dx=tx-ex,dy=ty-ey,dz=tz-ez,dist=Math.hypot(dx,dy,dz);
        if (!(dist>.01)) continue;
        try {
          const hit=g.physics?.raycast?.(ex,ey,ez,dx/dist,dy/dist,dz/dist,dist-.01,2);
          if (hit) score++;
        } catch {}
      }
      return score;
    };
    const left=scoreSide(-1),right=scoreSide(1);
    if (left!==right) aaState.freeSide=right>left?1:-1;
  }

  function antiAimModelPose(g) {
    const p = g?.player;
    syncAntiAimState(g);
    if (!cfg.antiAim || !p?.alive || !rageCombatActive(g,false)) return null;

    // Use the REAL player eye/head position and aim angles, never the
    // offset third-person chase camera or an Anti-Aim-rotated skeleton.
    const hx = Number(p.x);
    const hy = Number(p.y) + Number(p.eyeH ?? 1.6256);
    const hz = Number(p.z);
    const yaw = Number(p.yaw);
    const pitch = Number(p.pitch);
    if (![hx, hy, hz, yaw, pitch].every(Number.isFinite)) return null;

    const enemies = cfg.aaBase === 'view' ? [] : characterEntities(g);

    // Native forward direction, matching Clutcher's player/camera code.
    const cosPitch = Math.cos(pitch);
    const forwardX = -Math.sin(yaw) * cosPitch;
    const forwardY = Math.sin(pitch);
    const forwardZ = -Math.cos(yaw) * cosPitch;
    const cosCrosshairCone = Math.cos(12 * Math.PI / 180);
    const physics = g.physics;
    const smoke = g.grenadeMgr;

    let bestCrosshair = null;
    let bestCrosshairDot = -Infinity;
    let bestCrosshairDistSq = Infinity;
    let nearestVisible = null;
    let nearestVisibleDistSq = Infinity;
    let nearestOverall = null;
    let nearestOverallDistSq = Infinity;

    for (const enemy of enemies) {
      if (!enemy?.alive || enemy === p || enemy.team === p.team) continue;

      const ex = Number(enemy.x);
      const ey = Number(enemy.y);
      const ez = Number(enemy.z);
      const enemyEye = Number(enemy.eyeH ?? 1.6256);
      const enemyHeight = Number(enemy.height ?? 1.8);
      if (![ex, ey, ez, enemyEye, enemyHeight].every(Number.isFinite)) continue;

      const dx = ex - hx;
      const dy = ey + enemyEye - hy;
      const dz = ez - hz;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (!(distSq > 0.0001)) continue;

      const result = { dx, dz, enemy };
      if (distSq < nearestOverallDistSq) {
        nearestOverallDistSq = distSq;
        nearestOverall = result;
      }

      // Sample the physical head and upper/lower torso. This allows
      // partial exposure (e.g., peeking a wall) to count as visible,
      // while targets fully behind world geometry do not.
      const samples = [
        ey + enemyEye,
        ey + enemyHeight * 0.70,
        ey + enemyHeight * 0.43
      ];
      let visible = false;
      let bestDot = -Infinity;

      for (const sy of samples) {
        let clear = false;
        try {
          clear = typeof physics?.lineClear === 'function' &&
            physics.lineClear(hx, hy, hz, ex, sy, ez);
          if (clear && typeof smoke?.lineBlockedBySmoke === 'function') {
            clear = !smoke.lineBlockedBySmoke(hx, hy, hz, ex, sy, ez);
          }
        } catch { clear = false; }
        if (!clear) continue;
        visible = true;

        const vx = ex - hx;
        const vy = sy - hy;
        const vz = ez - hz;
        const length = Math.hypot(vx, vy, vz);
        if (length <= 0.0001) continue;
        const dot = (forwardX * vx + forwardY * vy + forwardZ * vz) / length;
        if (dot > bestDot) bestDot = dot;
      }

      if (!visible) continue;

      if (distSq < nearestVisibleDistSq) {
        nearestVisibleDistSq = distSq;
        nearestVisible = result;
      }

      // Crosshair priority ONLY applies to visible targets near the
      // actual aim direction. Within the cone, prefer the closest
      // alignment to the crosshair, then the shorter distance.
      if (bestDot >= cosCrosshairCone &&
          (bestDot > bestCrosshairDot + 0.00001 ||
           (Math.abs(bestDot - bestCrosshairDot) <= 0.00001 &&
            distSq < bestCrosshairDistSq))) {
        bestCrosshair = result;
        bestCrosshairDot = bestDot;
        bestCrosshairDistSq = distSq;
      }
    }

    // PRIORITY: visible crosshair target -> nearest visible enemy ->
    // nearest enemy (only when every enemy is hidden/occluded).
    // Thus a wall-hidden crosshair target cannot override a guy who
    // walks up behind the player in clear sight.
    const selected = bestCrosshair || nearestVisible || nearestOverall;
    const base = selected ? Math.atan2(-selected.dx, -selected.dz) : yaw;
    updateAntiAimFreestand(g,p,selected,base);
    const backward = cfg.aaYawMode === 'backward' ? Math.PI : 0;
    const elapsed=Math.max(0,performance.now()-aaState.startedAt);
    const angle = base + backward + antiAimOffsets(cfg, elapsed);
    const pitchModes = {down: -Math.PI / 2 + .07, up: Math.PI / 2 - .07, level: 0, view: pitch};
    return {
      yaw: Math.atan2(Math.sin(angle), Math.cos(angle)),
      pitch: pitchModes[cfg.aaPitch] ?? pitchModes.down
    };
  }

  function renderThirdPersonBody(g) {
    const p = g.player;
    // The lobby preview defaults to CT; load the player's actual side.
    if (p.team && g.previewCharTeam !== p.team) {
      g.setPreviewTeam?.(p.team);
    }
    const agent = g.previewAgent;
    if (tp.game !== g) {
      returnThirdPersonBody(tp.game);
      tp.game = g;
    }
    if (!agent?.root) {
      returnThirdPersonBody(g);
      return;
    }
    if (tp.agent && tp.agent !== agent) {
      if (tp.agent.root?.parent === g.scene) g.scene.remove(tp.agent.root);
      tp.weapon = null;
      tp.paint = null;
      tp.glove = null;
      tp.pendingActions.length = 0;
    }
    tp.agent = agent;
    if (agent.root.parent !== g.scene) g.scene.add(agent.root);

    let floorY = p.y;
    try {
      const ground = g.physics?.groundHeight?.(p.x, p.y + 1.2, p.z);
      if (p.onGround && Number.isFinite(ground) && ground > -20) {
        floorY = g.map?.visualGround?.(p.x, p.z, ground) ?? ground;
      }
    } catch {}

    // The rendered body looks away from the dynamically selected enemy.
    // Player yaw/pitch, hitboxes, camera, and shooting remain native.
    const antiPose = antiAimModelPose(g);
    let bodyYaw=antiPose?.yaw??p.yaw;
    if (cfg.funSpinCharacter) bodyYaw+=performance.now()/1000*
      Math.max(-720,Math.min(720,Number(cfg.funSpinSpeed)||180))*Math.PI/180;
    agent.setTransform?.(p.x, floorY, p.z, bodyYaw);
    agent.root.visible = true;

    // A respawn restores the normal locomotion state after a death clip.
    if (p.alive && agent.dead) {
      agent.revive?.();
      tp.deathUntil = 0;
    }

    const now = performance.now();
    const dt = tp.lastAt ? Math.min(0.05, Math.max(0, (now - tp.lastAt) / 1000)) : 0;
    tp.lastAt = now;
    // These are the same input flags Clutcher passes to bot animation rigs.
    // Loco blends idle, walk/run, strafe, crouch, jumping, and landing.
    const mode = g.modeCtl;
    const planting = !!(mode &&
      (mode._planting === p ||
       (mode.carrier === p && mode.plantProgress > 0)));
    const defusing = !!(mode && mode.defuser === p &&
      mode.defuseProgress > 0);
    const flash = Math.max(0, Math.min(1,
      ((p.flashUntil || 0) - (g.time || 0)) / 1.2
    ));
    agent.update?.(dt, {
      vx: p.vx || 0, vz: p.vz || 0,
      crouch: p.crouching || p.crouchT > 0 ? 1 : 0,
      pitch: antiPose?.pitch ?? (p.pitch || 0), airborne: !p.onGround,
      planting, defusing, flashed: flash
    });

    // Freeze the weapon while the death clip is playing.
    if (!p.alive) return;
    const heldWeapon=thirdPersonHeldWeapon(g);
    const weapon = planting
      ? { id: 'c4', type: 'c4', paintOpts:heldWeapon?.paintOpts||{} }
      : heldWeapon;
    const glove=weapon?.paintOpts?.glove;
    const gloveKey=glove?[glove.model,glove.kit||'',glove.item?.seed||0,
      glove.item?.wear||0].join('|'):'default';
    if (tp.glove!==gloveKey) {
      tp.glove=gloveKey;
      agent._gloveReq=null;
      agent.setGloves?.(glove?.model||null,
        glove?.kit?{kit:glove.kit,item:glove.item}:null,{size:512});
    }
    const paint=weapon?.paintOpts?.kit?
      {kit:weapon.paintOpts.kit,item:weapon.paintOpts.item}:null;
    const paintKey=weapon?[weapon.id,paint?.kit||'',paint?.item?.uid||
      paint?.item?.seed||'',paint?.item?.wear??''].join('|'):'';
    if (weapon && (tp.weapon !== weapon.id ||
        tp.paint !== paintKey ||
        agent._carryId !== weapon.id)) {
      tp.weapon = weapon.id;
      tp.paint = paintKey;
      try {
        agent._weaponReq=null;
        const load = agent.setWeapon?.(weapon.id, weapon.type, paint);
        load?.then?.(ready => {
          if (ready && tp.agent === agent && tp.weapon === weapon.id &&
              thirdPersonActive(g)) {
            // Game bots use this same draw action when swapping weapons.
            agent.draw?.(weapon.id, { crouched: !!p.crouching });
            thirdPersonFlushActions(g, weapon.id);
          }
        })?.catch?.(err => console.warn('[Third Person] weapon:', err));
      } catch (err) {
        console.warn('[Third Person] weapon:', err);
      }
    }
    if (weapon) thirdPersonFlushActions(g, weapon.id);
    updateThirdPersonKnifeTexture(agent,
      cfg.skinChanger&&weapon&&agent._weaponId===weapon.id?
        currentHeldWeaponTextureImage(g):null);
  }

  function thirdPersonWorldRender(g, render) {
    if (tp.inRender) return render();
    const weaponScene = g.viewmodel?.scene;
    if (!thirdPersonActive(g)) {
      if (tp.agent) returnThirdPersonBody(tp.game || g);
      g.__amnesisThirdCamera = null;
      if (!cfg.hideViewmodel || !weaponScene) return render();
      const visible = weaponScene.visible;
      try {
        weaponScene.visible = false;
        return render();
      } finally {
        weaponScene.visible = visible;
      }
    }

    const camera = g.camera;
    const originalPosition = camera.position.clone();
    const originalQuaternion = camera.quaternion.clone();
    const originalVisibility = weaponScene?.visible;
    tp.inRender = true;

    try {
      renderThirdPersonBody(g);

      // True centered chase camera: pivot around the middle of the player.
      // Both yaw and pitch orbit this pivot, instead of leaving the body
      // off to one side like an over-the-shoulder aiming camera.
      camera.updateMatrixWorld(true);
      const m = camera.matrixWorld.elements;
      const dirLength = Math.hypot(m[8], m[9], m[10]) || 1;
      // Backward is the positive camera-Z axis in Three.js.
      const backX = m[8] / dirLength;
      const backY = m[9] / dirLength;
      const backZ = m[10] / dirLength;
      const player = g.player;
      const pivotX = player.x;
      // Keep the pivot at neck/head height, just below the player's eyes.
      // This follows crouching naturally without changing the camera offset.
      const eyeHeight = Number.isFinite(player.eyeH) ? player.eyeH : 1.55;
      const pivotY = (tp.agent?.root?.position?.y ?? player.y) +
        Math.max(0.72, eyeHeight - 0.10);
      const pivotZ = player.z;
      // Live-adjustable chase distance; never exceeds the slider's range.
      const rawDistance = Number(cfg.thirdDistance);
      const desiredDistance = Number.isFinite(rawDistance)
        ? Math.max(0.02, Math.min(5, rawDistance))
        : 3.30;

      // Check from the character's center outwards along the entire camera
      // orbit path. This also works when looking sharply up or down.
      let distance = desiredDistance;
      try {
        const hit = g.physics?.raycast?.(
          pivotX, pivotY, pivotZ, backX, backY, backZ,
          desiredDistance
        );
        if (Number.isFinite(hit?.t) && hit.t >= 0) {
          const clearance = Math.min(0.2, desiredDistance * 0.25);
          distance = Math.max(0.02,
            Math.min(desiredDistance, hit.t - clearance));
        }
      } catch {}

      camera.position.set(
        pivotX + backX * distance,
        pivotY + backY * distance,
        pivotZ + backZ * distance
      );
      camera.lookAt(pivotX, pivotY, pivotZ);
      camera.updateMatrixWorld(true);

      // Store the actual third-person projection so ESP/FOV overlays
      // stay aligned with what appears on screen.
      if (!tp.visualCamera) tp.visualCamera = camera.clone();
      else tp.visualCamera.copy(camera);
      tp.visualCamera.updateMatrixWorld(true);
      g.__amnesisThirdCamera = tp.visualCamera;

      // Suppress just the floating first-person gun/arms.
      if (weaponScene) weaponScene.visible = false;
      return render();
    } catch (err) {
      console.warn('[Third Person] render:', err);
      return render();
    } finally {
      camera.position.copy(originalPosition);
      camera.quaternion.copy(originalQuaternion);
      camera.updateMatrixWorld(true);
      if (weaponScene) weaponScene.visible = originalVisibility;
      tp.inRender = false;
    }
  }

  function ensureThirdPersonHooks() {
    const g = window.game;
    if (!g) return;

    ensureThirdPersonActionHooks(g);
    ensureThirdPersonExtraHooks(g);

    if (g.postfx && typeof g.postfx.render === 'function' &&
        !tpPostHooks.has(g.postfx)) {
      const post = g.postfx;
      const original = post.render;
      post.render = function(...args) {
        return thirdPersonWorldRender(g, () => original.apply(this, args));
      };
      tpPostHooks.add(post);
    }

    // Fallback for a build where post-processing is disabled.
    if (g.renderer && typeof g.renderer.render === 'function' &&
        !tpRendererHooks.has(g.renderer)) {
      const renderer = g.renderer;
      const original = renderer.render;
      renderer.render = function(scene, camera, ...args) {
        if (!tp.inRender && cfg.hideViewmodel && scene === g.viewmodel?.scene) return;
        if (!tp.inRender && !g.postfx && scene === g.scene && camera === g.camera) {
          return thirdPersonWorldRender(g,
            () => original.call(this, scene, camera, ...args));
        }
        return original.call(this, scene, camera, ...args);
      };
      tpRendererHooks.add(renderer);
    }
  }


  // =====================================================
  // AUTO STRAFE - NATIVE MOVEMENT / AIR ACCELERATION
  // =====================================================

  // The game's player.update() reads its action binds with input.downA(),
  // consumes mouse deltas with input.consumeMouse(), and accelerates with
  // player.accelerate(wishX, wishZ, wishSpeed, acceleration, deltaTime).
  // Wrap these only DURING the player's own update: ground movement, ladders,
  // custom keybinds, camera input and unrelated systems stay untouched.
  // Original SillyHack WASD Autostrafe v1.2 steering math.
  // Compare both acceleration headings against the actual WASD target
  // and choose the one that makes the resulting velocity point closest
  // to the player's desired movement direction.
  let autoStrafeLastSide = 1;

  function strafeDirection(player, input, cap, acceleration, delta) {
    const forward = Number(!!input.downA('forward')) -
      Number(!!input.downA('back'));
    const right = Number(!!input.downA('right')) -
      Number(!!input.downA('left'));
    if (!forward && !right) return null;

    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    let targetX = -sin * forward + cos * right;
    let targetZ = -cos * forward - sin * right;
    const targetLength = Math.hypot(targetX, targetZ);
    if (!(targetLength > 0) || !(cap > 0) ||
        !(acceleration > 0) || !(delta > 0)) return null;

    targetX /= targetLength;
    targetZ /= targetLength;

    const vx = Number(player.vx) || 0;
    const vz = Number(player.vz) || 0;
    const speed = Math.hypot(vx, vz);
    if (speed < 0.05) return [targetX, targetZ];

    const step = Math.min(acceleration * delta, cap);
    const dot = Math.max(0, cap - step);
    const angle = Math.acos(Math.min(1, dot / speed));
    const velocityAngle = Math.atan2(vz, vx);
    const targetAngle = Math.atan2(targetZ, targetX);

    let best = null;
    for (const sign of [autoStrafeLastSide, -autoStrafeLastSide]) {
      const heading = velocityAngle + sign * angle;
      const x = Math.cos(heading);
      const z = Math.sin(heading);
      const amount = Math.max(0, Math.min(
        acceleration * delta, cap - (vx * x + vz * z)
      ));
      const nextAngle = Math.atan2(vz + z * amount, vx + x * amount);
      const error = Math.abs(Math.atan2(
        Math.sin(nextAngle - targetAngle),
        Math.cos(nextAngle - targetAngle)
      ));

      if (!best || error < best.error - 1e-9) {
        best = { x, z, side: sign, error };
      }
    }

    if (!best) return null;
    autoStrafeLastSide = best.side;
    return [best.x, best.z];
  }

  // Match the old WASD module's default 100% air speed limiter.
  // This applies only to WASD Autostrafe; Legit mode remains untouched.
  // Optional WASD-only speed cap. With the custom adjustment disabled,
  // the old 100% cap remains in effect exactly as in v1.6.5.
  function limitWASDAirSpeed(player, game) {
    let limit = game.weapons?.maxSpeed?.();
    if (!Number.isFinite(limit) || !(limit > 0)) return;

    const rawPercent = Number(cfg.strafeSpeedPercent);
    const customPercent = Number.isFinite(rawPercent)
      ? Math.max(50, Math.min(1000, rawPercent)) : 100;
    limit *= (cfg.strafeCustomSpeed ? customPercent : 100) / 100;

    if (player.crouching) limit *= 0.34;
    else if (player.walking) limit *= 0.52;

    if (Number.isFinite(player.tagFactor)) {
      limit *= Math.max(0, Math.min(1, player.tagFactor));
    }

    const speed = Math.hypot(player.vx, player.vz);
    if (speed > limit && speed > 0) {
      const scale = limit / speed;
      player.vx *= scale;
      player.vz *= scale;
    }
  }

  let legitLockedEnemy=null,legitPreferredEnemy=null;
  let legitReactionEnemy=null,legitReactionAt=0;
  const legitRcsStates=new WeakMap();

  function applyLegitRcs(player,game,input) {
    const weapons=game.weapons;
    if (!weapons) return;
    let state=legitRcsStates.get(player);
    if (!state) {state={pitch:0,yaw:0};legitRcsStates.set(player,state);}
    const punchPitch=(Number(weapons.punchP)||0)*Math.PI/180;
    const punchYaw=(Number(weapons.punchY)||0)*Math.PI/180;
    if (cfg.legitRcs && !cfg.noRecoil && input?.mouse1 &&
        game.state==='playing' && player.alive && !uiOpen) {
      const amount=Math.max(0,Math.min(100,Number(cfg.legitRcsPercent)||0))/100;
      player.pitch-=(punchPitch-state.pitch)*amount;
      player.yaw-=(punchYaw-state.yaw)*amount;
    }
    state.pitch=punchPitch;
    state.yaw=punchYaw;
  }

  function applyLegitAimbot(player, game, dt, input) {
    if (!cfg.legitTargetLock) legitLockedEnemy=null;
    if (!cfg.legitAimbot || cfg.rageBot || cfg.silentAim || uiOpen ||
        game.state !== 'playing' || !player.alive || game.frozen ||
        (cfg.legitAimMode === 'fire' && !input?.mouse1)) return;
    const def = game.weapons?.def?.();
    if (!firearmClasses.has(def?.class)) return;
    if (cfg.legitScopedOnly&&!game.scoped) return;
    const filter=cfg.legitWeaponFilter;
    if ((filter==='pistols'&&def.class!=='pistol')||
        (filter==='snipers'&&def.class!=='sniper')||
        (filter==='rifles'&&!['rifle','smg','mg'].includes(def.class))) return;

    const eye = {
      x:Number(player.x),
      y:Number(player.y)+Number(player.eyeH??1.6256)-Number(player._stepLift||0),
      z:Number(player.z)
    };
    const pitch=Number(player.pitch), yaw=Number(player.yaw);
    if (![eye.x,eye.y,eye.z,pitch,yaw].every(Number.isFinite)) return;
    const cp=Math.cos(pitch);
    const forward={x:-Math.sin(yaw)*cp,y:Math.sin(pitch),z:-Math.cos(yaw)*cp};
    const fov=Math.max(.5,Math.min(30,Number(cfg.legitAimFov)||5))*Math.PI/180;
    const maxDistance=Math.max(10,Math.min(300,Number(cfg.legitAimMaxDistance)||150));
    let best=null,lockedBest=null,preferredBest=null;
    const better=(candidate,current)=>{
      if(!current) return true;
      const priority=cfg.legitPriority;
      if(priority==='distance'&&candidate.distance!==current.distance)
        return candidate.distance<current.distance;
      if(priority==='health'&&candidate.health!==current.health)
        return candidate.health<current.health;
      return candidate.angle<current.angle;
    };

    for (const enemy of characterEntities(game)) {
      if (!enemy?.alive || enemy.team===player.team || enemy.spawnProt>0) continue;
      const agent=characterAgent(enemy);
      if (!agent?.bones) continue;
      agent.root?.updateMatrixWorld?.(true);
      const normalized=normalizedAgentBones(agent);
      const pointFor=(name,localPoint)=>{
        const bone=agent.bones[name]||normalized.get(name.toLowerCase());
        bone?.updateWorldMatrix?.(true,false);
        const m=bone?.matrixWorld?.elements;
        if (!m) return null;
        return localPoint ? rageWorldPoint(m,localPoint) : {x:m[12],y:m[13],z:m[14]};
      };
      let points;
      if (cfg.legitAimBone==='chest') points=[pointFor('spine_2',[4.8,.15,0])];
      else if (cfg.legitAimBone==='nearest') points=[
        pointFor('head_0',[1.25,1,0]), pointFor('neck_0'),
        pointFor('spine_1'), pointFor('spine_2',[4.8,.15,0]),
        pointFor('spine_3'), pointFor('spine_0'), pointFor('pelvis')
      ];
      else points=[pointFor('head_0',[1.25,1,0])];

      for (const target of points) {
        if (!target) continue;
        const dx=target.x-eye.x,dy=target.y-eye.y,dz=target.z-eye.z;
        const distance=Math.hypot(dx,dy,dz);
        if (!(distance>.01) || distance>maxDistance) continue;
        let visible=false;
        try {
          visible=game.physics?.lineClear?.(eye.x,eye.y,eye.z,target.x,target.y,target.z)===true;
          if (visible && cfg.legitCheckSmoke &&
              typeof game.grenadeMgr?.lineBlockedBySmoke==='function') {
            visible=!game.grenadeMgr.lineBlockedBySmoke(
              eye.x,eye.y,eye.z,target.x,target.y,target.z
            );
          }
        } catch { visible=false; }
        if (!visible) continue;
        const inv=1/distance;
        const dot=Math.max(-1,Math.min(1,
          forward.x*dx*inv+forward.y*dy*inv+forward.z*dz*inv));
        const angle=Math.acos(dot);
        if (angle>fov) continue;
        const health=Number.isFinite(Number(enemy.health))?
          Math.max(0,Number(enemy.health)):100;
        const candidate={target,angle,distance,health,enemy};
        if (better(candidate,best)) best=candidate;
        if (cfg.legitTargetLock && enemy===legitLockedEnemy &&
            better(candidate,lockedBest)) lockedBest=candidate;
        if (cfg.legitSwitchHysteresis&&!cfg.legitTargetLock&&
            enemy===legitPreferredEnemy&&better(candidate,preferredBest))
          preferredBest=candidate;
      }
    }
    if (lockedBest) best=lockedBest;
    else if (preferredBest&&best&&cfg.legitSwitchHysteresis) {
      const normalized=candidate=>cfg.legitPriority==='distance'?
        candidate.distance/maxDistance:cfg.legitPriority==='health'?
        candidate.health/100:candidate.angle/fov;
      const tolerance=Math.max(0,Math.min(25,
        Number(cfg.legitSwitchTolerance)||0))/100;
      if(normalized(preferredBest)<=normalized(best)+tolerance) best=preferredBest;
    }
    if (!best) {
      legitPreferredEnemy=null;
      if (cfg.legitReactionDelay) {legitReactionEnemy=null;legitReactionAt=0;}
      return;
    }
    if (cfg.legitTargetLock) legitLockedEnemy=best.enemy;
    else legitPreferredEnemy=cfg.legitSwitchHysteresis?best.enemy:null;
    if (cfg.legitReactionDelay) {
      if (legitReactionEnemy!==best.enemy) {
        legitReactionEnemy=best.enemy;legitReactionAt=performance.now();return;
      }
      const delay=Math.max(0,Math.min(1000,Number(cfg.legitReactionMs)||0));
      if (performance.now()-legitReactionAt<delay) return;
    } else {
      legitReactionEnemy=null;legitReactionAt=0;
    }
    const deadzone=cfg.legitDeadzone
      ? Math.max(0,Math.min(5,Number(cfg.legitDeadzoneFov)||0))*Math.PI/180
      : 0;
    if (best.angle<=deadzone) return;
    const dx=best.target.x-eye.x,dy=best.target.y-eye.y,dz=best.target.z-eye.z;
    let targetYaw=Math.atan2(-dx,-dz);
    let targetPitch=Math.atan2(dy,Math.hypot(dx,dz));
    if (cfg.legitHumanize) {
      const amount=Math.max(0,Math.min(2,Number(cfg.legitHumanizeAmount)||0))*Math.PI/180;
      const phase=performance.now()/700+(Number(best.enemy?.x)||0);
      targetYaw+=Math.sin(phase)*amount;
      targetPitch+=Math.cos(phase*.83)*amount*.65;
    }
    const yawDelta=Math.atan2(Math.sin(targetYaw-player.yaw),Math.cos(targetYaw-player.yaw));
    const pitchDelta=targetPitch-player.pitch;
    const frame=Math.min(.05,Math.max(0,Number(dt)||0));
    let smooth=Math.max(1,Math.min(30,Number(cfg.legitSmooth)||8));
    if (cfg.legitDynamicSmooth) {
      smooth=Math.min(30,smooth+(1-Math.min(1,best.angle/fov))*12);
    }
    const alpha=1-Math.exp(-(31-smooth)*frame);
    const maxStep=Math.max(30,Math.min(720,
      Number(cfg.legitMaxSpeed)||180))*Math.PI/180*frame;
    player.yaw+=Math.max(-maxStep,Math.min(maxStep,yawDelta*alpha));
    player.pitch+=Math.max(-maxStep,Math.min(maxStep,pitchDelta*alpha));
    const limit=Math.PI/2-.01;
    player.pitch=Math.max(-limit,Math.min(limit,player.pitch));
  }

  function applyMovementFeatures(player, game, dt, input, wasGrounded, wasLadder) {
    if (cfg.lowGravity && !player.onGround && !player.onLadder && Number.isFinite(dt)) {
      const gravity = Math.max(0, Math.min(100, Number(cfg.gravityPercent) || 0));
      player.vy += 20.32 * (1 - gravity / 100) * dt;
    }
    if (cfg.jumpBoost && wasGrounded && !wasLadder &&
        !player.onGround && !player.onLadder && player.vy > 0) {
      const jump = Math.max(100, Math.min(300, Number(cfg.jumpBoostPercent) || 140));
      player.vy *= jump / 100;
    }
    if ((cfg.groundSpeed || (cfg.crouchBoost && player.crouching)) &&
        player.onGround && !player.onLadder &&
        typeof input?.downA === 'function') {
      const moving = input.downA('forward') || input.downA('back') ||
        input.downA('left') || input.downA('right');
      if (moving) {
        const base = Number(game.weapons?.maxSpeed?.()) || 6.35;
        let target = base;
        if (cfg.groundSpeed) {
          target *= Math.max(100, Math.min(300,
            Number(cfg.groundSpeedPercent) || 150)) / 100;
        }
        if (player.crouching) {
          const nativeCrouch = target * .34;
          const boostedCrouch = cfg.crouchBoost
            ? base * Math.max(100, Math.min(300,
              Number(cfg.crouchSpeedPercent) || 180)) / 100
            : 0;
          target = Math.max(nativeCrouch, boostedCrouch);
        }
        else if (player.walking) target *= .52;
        if (Number.isFinite(player.tagFactor)) {
          target *= Math.max(.35, Math.min(1, player.tagFactor));
        }
        const speed = Math.hypot(Number(player.vx) || 0, Number(player.vz) || 0);
        if (speed > .01 && speed < target) {
          const scale = target / speed;
          player.vx *= scale;
          player.vz *= scale;
        }
      }
    }
  }

  function ensureAutoStrafeHook() {
    const g = window.game;
    const player = g?.player;
    if (!player || typeof player.update !== 'function') return;
    if (player.update.__amnesisAutoStrafe) return;
    const originalUpdate = player.update;

    function patchedPlayerUpdate(dt, input, ...rest) {
      syncRageLifecycle(g);
      if (noclipActive() && this.alive && g.state==='playing' && !uiOpen) {
        return runNoclipUpdate(this, originalUpdate, g, dt, input, rest);
      }
      const rageMoveTarget=rageCombatActive(g,true)&&rageLastTarget?.enemy?.alive&&
        rageLastTarget.enemy.team!==this.team;
      const runUpdate = () => {
        const wasGrounded = !!this.onGround;
        const wasLadder = !!this.onLadder;
        const beforeVx=Number(this.vx)||0,beforeVz=Number(this.vz)||0;
        const oldForceCrouch=this.forceCrouch;
        const oldDownA = input?.downA;
        const hadDownA = !!input && Object.prototype.hasOwnProperty.call(input, 'downA');
        const oldLadderMove=this.ladderMove;
        const hadLadderMove=Object.prototype.hasOwnProperty.call(this,'ladderMove');
        const oldAccelerate=this.accelerate;
        const hadAccelerate=Object.prototype.hasOwnProperty.call(this,'accelerate');
        let inputDirectionWrapped = false;
        if ((cfg.autoAirCrouch && !this.onGround && !this.onLadder) ||
            (cfg.rageAutoCrouch && cfg.rageBot && rageMoveTarget) ||
            (cfg.autoLandCrouch&&Number(g.time)<Number(this._amnesisLandCrouchUntil||0))) {
          this.forceCrouch=true;
        }
        if (cfg.rageAutoJump&&cfg.rageBot&&rageMoveTarget&&this.onGround&&
            !this.onLadder) this.jumpBuffer=.12;
        if (cfg.bhopNoStamina&&(cfg.autoBhop||cfg.superBhop)&&spaceHeld) {
          this.stamina=0;
        }
        if (cfg.reverseMovement&&typeof oldDownA==='function') {
          const swaps={forward:'back',back:'forward',left:'right',right:'left'};
          input.downA=function(action,...args) {
            return oldDownA.call(this,swaps[action]||action,...args);
          };
          inputDirectionWrapped=true;
        }
        if (cfg.autoWalk && typeof input?.downA === 'function') {
          const activeDownA=input.downA;
          input.downA = function(action, ...args) {
            if (action === 'forward' && !activeDownA.call(this, 'back')) return true;
            return activeDownA.call(this, action, ...args);
          };
          inputDirectionWrapped = true;
        }
        if (cfg.ladderBoost && typeof oldLadderMove==='function') {
          this.ladderMove=function(...args) {
            const active=oldLadderMove.apply(this,args);
            if (active&&this.onLadder) {
              const factor=Math.max(1,Math.min(3,
                Number(cfg.ladderSpeedPercent)||160)/100);
              this.vx*=factor;this.vy*=factor;this.vz*=factor;
            }
            return active;
          };
        }
        if (cfg.airAccelBoost && typeof oldAccelerate==='function') {
          this.accelerate=function(x,z,wishSpeed,acceleration,delta) {
            if (!this.onGround&&!this.onLadder) {
              acceleration*=Math.max(1,Math.min(3,
                Number(cfg.airAccelPercent)||160)/100);
            }
            return oldAccelerate.call(this,x,z,wishSpeed,acceleration,delta);
          };
        }
        try {
          const result = originalUpdate.call(this, dt, input, ...rest);
          applyLegitRcs(this,g,input);
          applyLegitAimbot(this, g, dt, input);
          if (cfg.edgeJump&&wasGrounded&&!wasLadder&&!this.onGround&&
              !this.onLadder&&this.vy<=0) {
            this.vy=7.6706317758*((80-(Number(this.stamina)||0))/80);
            this.stamina=Math.min(80,(Number(this.stamina)||0)+6.4);
            this._jumpSnapAt=(Number(g.time)||0)+.1;
            this._jumpSnap=null;
          }
          if (cfg.momentumPreserve&&!wasGrounded&&this.onGround) {
            const beforeSpeed=Math.hypot(beforeVx,beforeVz);
            const afterSpeed=Math.hypot(Number(this.vx)||0,Number(this.vz)||0);
            const dot=beforeSpeed>.01&&afterSpeed>.01?
              (beforeVx*this.vx+beforeVz*this.vz)/(beforeSpeed*afterSpeed):0;
            if (dot>.9&&afterSpeed<beforeSpeed) {
              const scale=beforeSpeed/afterSpeed;
              this.vx*=scale;this.vz*=scale;
            }
          }
          if (cfg.autoLandCrouch&&!wasGrounded&&this.onGround) {
            this._amnesisLandCrouchUntil=(Number(g.time)||0)+
              Math.max(50,Math.min(1000,Number(cfg.landCrouchTime)||250))/1000;
          }
          if (cfg.autoLandingHop&&!wasGrounded&&this.onGround&&!this.onLadder) {
            this.jumpBuffer=.12;
          }
          applyMovementFeatures(this, g, dt, input, wasGrounded, wasLadder);
          applySuperBhopBoost(this, g);
          if (cfg.fallSpeedLimiter&&!this.onGround&&!this.onLadder) {
            this.vy=Math.max(Number(this.vy)||0,-Math.max(2,Math.min(30,
              Number(cfg.maxFallSpeed)||8)));
          }
          if (cfg.airBrake && !this.onGround && !this.onLadder) {
            const moving = typeof input?.downA === 'function' &&
              (input.downA('forward') || input.downA('back') ||
               input.downA('left') || input.downA('right'));
            if (!moving) {
              const strength = Math.max(10, Math.min(100,
                Number(cfg.airBrakeStrength) || 85)) / 100;
              const factor = Math.pow(1 - strength, Math.max(0, Number(dt) || 0) * 60);
              this.vx *= factor;
              this.vz *= factor;
            }
          }
          if(cfg.quickStop&&this.onGround&&!this.onLadder&&
              typeof input?.downA==='function'){
            const moving=input.downA('forward')||input.downA('back')||
              input.downA('left')||input.downA('right');
            if(!moving){
              const strength=Math.max(10,Math.min(100,
                Number(cfg.quickStopStrength)||85))/100;
              const frame=Math.min(.05,Math.max(0,Number(dt)||0));
              const factor=Math.pow(1-strength,frame*60);
              this.vx*=factor;this.vz*=factor;
              if(Math.hypot(this.vx,this.vz)<.02)this.vx=this.vz=0;
            }
          }
          if(cfg.movementSpeedCap&&!this.onLadder){
            const base=Number(g.weapons?.maxSpeed?.());
            if(Number.isFinite(base)&&base>0){
              let cap=base*Math.max(25,Math.min(300,
                Number(cfg.movementSpeedCapPercent)||100))/100;
              if(this.crouching)cap*=.34;else if(this.walking)cap*=.52;
              if(Number.isFinite(this.tagFactor))cap*=Math.max(.35,Math.min(1,this.tagFactor));
              const speed=Math.hypot(Number(this.vx)||0,Number(this.vz)||0);
              if(speed>cap&&speed>0){const scale=cap/speed;this.vx*=scale;this.vz*=scale;}
            }
          }
          return result;
        } finally {
          this.forceCrouch=oldForceCrouch;
          if (cfg.ladderBoost) {
            if (hadLadderMove) this.ladderMove=oldLadderMove;
            else delete this.ladderMove;
          }
          if (cfg.airAccelBoost) {
            if (hadAccelerate) this.accelerate=oldAccelerate;
            else delete this.accelerate;
          }
          if (inputDirectionWrapped) {
            if (hadDownA) input.downA = oldDownA;
            else delete input.downA;
          }
        }
      };
      const mode = ['legit', 'rage'].includes(cfg.strafeMode) ? cfg.strafeMode : 'wasd';
      if (!cfg.autoStrafe || !input || !this.alive ||
          g.state !== 'playing' || g.frozen || uiOpen ||
          this.onLadder) {
        return runUpdate();
      }

      if (mode === 'legit' &&
          typeof input.downA === 'function' &&
          typeof input.consumeMouse === 'function') {
        const oldDownA = input.downA;
        const oldConsumeMouse = input.consumeMouse;
        const hadDownA = Object.prototype.hasOwnProperty.call(input, 'downA');
        const hadConsume = Object.prototype.hasOwnProperty.call(input, 'consumeMouse');
        let mouseSide = 0;

        input.consumeMouse = function(...args) {
          const motion = oldConsumeMouse.apply(this, args);
          const dx = Number(motion?.dx) || 0;
          mouseSide = dx > 0.1 ? 1 : dx < -0.1 ? -1 : 0;
          return motion;
        };
        input.downA = function(action, ...args) {
          // The game already consumed the same mouse delta for actual look.
          // Only synthesize A/D during airborne movement; ground stays native.
          if (!player.onGround && !player.onLadder && mouseSide &&
              (action === 'left' || action === 'right')) {
            return action === 'right' ? mouseSide > 0 : mouseSide < 0;
          }
          return oldDownA.call(this, action, ...args);
        };
        try {
          return runUpdate();
        } finally {
          if (hadDownA) input.downA = oldDownA;
          else delete input.downA;
          if (hadConsume) input.consumeMouse = oldConsumeMouse;
          else delete input.consumeMouse;
        }
      }

      if (mode === 'rage' && g.input?.locked && spaceHeld &&
          typeof this.accelerate === 'function' &&
          typeof input.downA === 'function') {
        const oldAccelerate = this.accelerate;
        const hadAccelerate = Object.prototype.hasOwnProperty.call(this, 'accelerate');
        this.accelerate = function(x, z, wishSpeed, accel, delta) {
          if (this.onGround || this.onLadder) {
            return oldAccelerate.call(this, x, z, wishSpeed, accel, delta);
          }
          const baseSpeed = g.weapons?.maxSpeed?.();
          if (!Number.isFinite(baseSpeed) || !(baseSpeed > 0)) {
            return oldAccelerate.call(this, x, z, wishSpeed, accel, delta);
          }
          const rawPercent = Number(cfg.rageSpeedPercent);
          const percent = Number.isFinite(rawPercent)
            ? Math.max(50, Math.min(1000, rawPercent)) : 100;
          const speed = baseSpeed * percent / 100;
          const forward = Number(!!input.downA('forward')) - Number(!!input.downA('back'));
          const right = Number(!!input.downA('right')) - Number(!!input.downA('left'));
          // No steering oscillation or acceleration: snap to the requested heading.
          // With no directional input, keep the existing heading at the selected speed.
          let dx = -Math.sin(this.yaw) * forward + Math.cos(this.yaw) * right;
          let dz = -Math.cos(this.yaw) * forward - Math.sin(this.yaw) * right;
          if (!forward && !right) {
            dx = Number(this.vx) || 0;
            dz = Number(this.vz) || 0;
          }
          const length = Math.hypot(dx, dz);
          if (length > 0) {
            this.vx = dx / length * speed;
            this.vz = dz / length * speed;
          }
        };
        try {
          return runUpdate();
        } finally {
          if (hadAccelerate) this.accelerate = oldAccelerate;
          else delete this.accelerate;
        }
      }

      if (mode === 'wasd' && g.input?.locked &&
          typeof this.accelerate === 'function' &&
          typeof input.downA === 'function') {
        const oldAccelerate = this.accelerate;
        const hadAccelerate = Object.prototype.hasOwnProperty.call(this, 'accelerate');
        this.accelerate = function(x, z, wishSpeed, accel, delta) {
          if (!this.onGround && !this.onLadder) {
            const desired = strafeDirection(this, input, wishSpeed, accel, delta);
            if (desired) [x, z] = desired;
          }
          const result = oldAccelerate.call(this, x, z, wishSpeed, accel, delta);
          if (!this.onGround && !this.onLadder) {
            limitWASDAirSpeed(this, g);
          }
          return result;
        };
        try {
          return runUpdate();
        } finally {
          if (hadAccelerate) this.accelerate = oldAccelerate;
          else delete this.accelerate;
        }
      }
      return runUpdate();
    }

    Object.defineProperty(patchedPlayerUpdate, '__amnesisAutoStrafe', {
      value: true
    });
    player.update = patchedPlayerUpdate;
  }

  const funHookedBots=new WeakSet();
  function ensureFunBotHooks() {
    if(!cfg.funFreezeEnemies)return;
    const g=window.game;
    for(const bot of funBots(g)) {
      if(funHookedBots.has(bot)||typeof bot.update!=='function')continue;
      const original=bot.update;
      bot.update=function(...args) {
        if(!cfg.funFreezeEnemies||!rageCombatActive(g,false))return original.apply(this,args);
        const position={x:this.x,y:this.y,z:this.z,yaw:this.yaw};
        const oldFrozen=g.frozen;g.frozen=true;
        try{return original.apply(this,args);}
        finally{g.frozen=oldFrozen;this.x=position.x;this.y=position.y;this.z=position.z;
          this._visY=position.y;this.yaw=position.yaw;this.vx=this.vy=this.vz=0;
          characterAgent(this)?.setTransform?.(this.x,this.y,this.z,this.yaw);}
      };
      funHookedBots.add(bot);
    }
  }

  function ensureAllHooks() {
    // The live bundle is not byte-identical to the offline one, so keep one
    // unexpected shape from stopping every later hook in the same sweep.
    for (const hook of [
      ensureCustomViewmodelHook,
      ensureRageFireHook,
      ensureOnlineRageHook,
      ensureFireHook,
      ensureAcOnlineHook,
      ensureGameplayFeatureHooks,
      ensureThirdPersonHooks,
      ensureAutoStrafeHook,
      ensureObjectiveHooks,
      ensureFunBotHooks,
    ]) {
      try { hook(); } catch {}
    }
  }
  ensureAllHooks();
  setInterval(ensureAllHooks,250);

  // =====================================================
  // SKELETON ESP - UNCAPPED
  // =====================================================

  const skeleton = [
    ['head_0', 'neck_0'],
    ['neck_0', 'spine_3'],
    ['spine_3', 'spine_2'],
    ['spine_2', 'spine_1'],
    ['spine_1', 'spine_0'],
    ['spine_0', 'pelvis'],

    ['spine_3', 'clavicle_L'],
    ['clavicle_L', 'arm_upper_L'],
    ['arm_upper_L', 'arm_lower_L'],
    ['arm_lower_L', 'hand_L'],

    ['spine_3', 'clavicle_R'],
    ['clavicle_R', 'arm_upper_R'],
    ['arm_upper_R', 'arm_lower_R'],
    ['arm_lower_R', 'hand_R'],

    ['pelvis', 'leg_upper_L'],
    ['leg_upper_L', 'leg_lower_L'],
    ['leg_lower_L', 'ankle_L'],

    ['pelvis', 'leg_upper_R'],
    ['leg_upper_R', 'leg_lower_R'],
    ['leg_lower_R', 'ankle_R']
  ];

  const fallback = {
    spine_0: ['spine_1'],
    clavicle_L: ['arm_upper_L'],
    clavicle_R: ['arm_upper_R'],
    ankle_L: ['foot_L'],
    ankle_R: ['foot_R']
  };
  const skeletonBoneNames=[...new Set(skeleton.flat())];
  const espResolvedBoneCaches=new WeakMap();

  function resolvedEspBones(agent) {
    const bones=agent?.bones;
    if(!bones)return null;
    const cached=espResolvedBoneCaches.get(agent);
    if(cached?.bones===bones&&cached.root===agent.root&&
        cached.head===bones.head_0&&cached.pelvis===bones.pelvis)return cached.resolved;
    const normalized=normalizedAgentBones(agent);
    const resolved=Object.create(null);
    for(const name of skeletonBoneNames){
      let bone=bones[name]||normalized.get(name.toLowerCase());
      if(!bone)for(const alternate of fallback[name]||[]){
        bone=bones[alternate]||normalized.get(alternate.toLowerCase());
        if(bone)break;
      }
      resolved[name]=bone||null;
    }
    espResolvedBoneCaches.set(agent,{bones,root:agent.root,head:bones.head_0,
      pelvis:bones.pelvis,resolved});
    return resolved;
  }

  let overlay, ctx, espBoundsCanvas=null, espBounds=null, espBoundsAt=0;
  let espLayoutKey='',espVisible=false;

  // =====================================================
  // ARROW ESP - ENEMY BEARING + TRUE WORLD LINE OF SIGHT
  // =====================================================
  // Show enemy bearings on a small ring around the crosshair, including
  // enemies outside the view. Neutral = occluded, red = unobstructed.
  // Do not use the rendered skeleton orientation: Anti Aim may rotate it.
  const arrowSightCache = new WeakMap();

  function arrowEnemies(g) {
    // allEntities() also includes multiplayer players, not only bots.
    return allGameEntities(g);
  }

  function arrowVisible(g, enemy, now) {
    const old = arrowSightCache.get(enemy);
    if (old && now - old.time < 80) return old.visible;

    const p = g.player;
    const physics = g.physics;
    let visible = false;
    if (typeof physics?.lineClear === 'function') {
      // Use physical player eye coordinates, not the chase-camera offset.
      const sx = Number(p.x);
      const sy = Number(p.y) + Number(p.eyeH ?? 1.6256) -
        Number(p._stepLift || 0);
      const sz = Number(p.z);
      const ex = Number(enemy.x);
      const ez = Number(enemy.z);
      const ey = Number(enemy.y);
      const eye = Number(enemy.eyeH ?? (enemy.crouching ? 1.1 : 1.6256));
      const height = Number(enemy.height ?? (enemy.crouching ? 1.15 : 1.8));
      const smoke = g.grenadeMgr;

      if ([sx, sy, sz, ex, ez, ey, eye, height].every(Number.isFinite)) {
        // A partial peek counts as visible if any head/torso point is clear.
        for (const ty of [ey + eye, ey + height * .68, ey + height * .40]) {
          try {
            if (!physics.lineClear(sx, sy, sz, ex, ty, ez)) continue;
            if (typeof smoke?.lineBlockedBySmoke === 'function' &&
                smoke.lineBlockedBySmoke(sx, sy, sz, ex, ty, ez)) continue;
            visible = true;
            break;
          } catch { /* Unknown trace is not assumed visible. */ }
        }
      }
    }
    arrowSightCache.set(enemy, {time:now, visible});
    return visible;
  }

  // Ghost guard. Online matches keep an entity in the list with its last known
  // transform after the server stops sending it snapshots (player gone, in
  // limbo, or out of the update set), and the overlay happily draws that
  // corpse forever. An entity whose network state has not been refreshed for
  // espStaleMs is a ghost: no box, no skeleton, no arrow. Only networked
  // entities are checked - offline bots are simulated locally and a camping
  // one must never disappear.
  const espStaleEntities = new WeakMap();
  const espStaleKey = bot => {
    const snaps = bot?.snaps;
    if (Array.isArray(snaps) && snaps.length) {
      const last = snaps[snaps.length - 1];
      return 'n' + (last?.t ?? '') + '|' + (last?.x ?? '') + '|' +
        (last?.y ?? '') + '|' + (last?.z ?? '');
    }
    return 'p' + bot?.x + '|' + bot?.y + '|' + bot?.z + '|' + (bot?.age ?? '');
  };
  function espEntityStale(bot, now) {
    if (!bot || bot.isNet !== true) return false;
    const limit = Math.max(0, Math.min(10000, Number(cfg.espStaleMs) || 0));
    if (!limit) return false;
    const key = espStaleKey(bot);
    const entry = espStaleEntities.get(bot);
    if (!entry || entry.key !== key) {
      espStaleEntities.set(bot, { key, at: now });
      return false;
    }
    return now - entry.at > limit;
  }

  function drawArrowESP(g, w, h) {
    const p = g.player;
    const yaw = Number(p?.yaw);
    if (!p?.alive || !Number.isFinite(yaw) || !ctx) return;

    const half = Math.min(w, h) / 2;
    const radiusPercent = Math.max(25, Math.min(90,
      Number(cfg.arrowRadiusPercent) || 54));
    const radius = Math.min(Math.max(30, half - 20),
      Math.max(30, half * radiusPercent / 100));
    const size = Math.max(8, Math.min(30, Number(cfg.arrowSize) || 15));
    const cx = w / 2, cy = h / 2;
    const sinYaw = Math.sin(yaw), cosYaw = Math.cos(yaw);
    const now = performance.now();
    const targets = [];

    for (const enemy of arrowEnemies(g)) {
      if (!enemy || enemy === p || !enemy.alive ||
          (p.team != null && enemy.team === p.team)) continue;
      if (espEntityStale(enemy, now)) continue;
      const dx = Number(enemy.x) - Number(p.x);
      const dz = Number(enemy.z) - Number(p.z);
      const distance = Math.hypot(dx, dz);
      if (!Number.isFinite(distance) || distance < .04) continue;

      // yaw=0 faces -Z: forward -> top, right -> right, back -> bottom.
      const forward = -sinYaw * dx - cosYaw * dz;
      const right = cosYaw * dx - sinYaw * dz;
      const angle = Math.atan2(right, forward);
      targets.push({enemy, distance, angle});
    }

    // Nearest arrows render last when multiple enemies share one bearing.
    targets.sort((a, b) => b.distance - a.distance);
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0,0,0,.92)';
    ctx.shadowColor = 'rgba(0,0,0,.75)';
    ctx.shadowBlur = 4;

    for (const target of targets) {
      const {angle, enemy, distance} = target;
      const vx = Math.sin(angle), vy = -Math.cos(angle);
      const tipX = cx + vx * radius;
      const tipY = cy + vy * radius;
      const baseX = tipX - vx * size;
      const baseY = tipY - vy * size;
      const perpendicularX = -vy, perpendicularY = vx;

      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(baseX + perpendicularX * size * .47, baseY + perpendicularY * size * .47);
      ctx.lineTo(baseX - perpendicularX * size * .47, baseY - perpendicularY * size * .47);
      ctx.closePath();
      ctx.fillStyle = arrowVisible(g, enemy, now)
        ? cfg.arrowVisibleColor : cfg.arrowHiddenColor;
      ctx.fill();
      ctx.stroke();
      if (cfg.arrowDistance) {
        ctx.save();
        ctx.font='bold 9px Consolas,monospace';
        ctx.textAlign='center';
        ctx.textBaseline='middle';
        ctx.lineWidth=3;
        const tx=baseX-vx*8,ty=baseY-vy*8;
        ctx.strokeStyle='rgba(0,0,0,.9)';
        ctx.strokeText(Math.round(distance)+'m',tx,ty);
        ctx.fillStyle=cfg.espTextColor;
        ctx.fillText(Math.round(distance)+'m',tx,ty);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawRadarESP(g) {
    const player=g.player;
    if (!player?.alive||!ctx) return;
    const size=Math.max(80,Math.min(220,Number(cfg.radarSize)||130));
    const range=Math.max(10,Math.min(200,Number(cfg.radarRange)||60));
    const x=16,y=16,cx=x+size/2,cy=y+size/2,r=size/2-8;
    const yaw=Number(player.yaw)||0,sin=Math.sin(yaw),cos=Math.cos(yaw);
    ctx.save();
    ctx.fillStyle='rgba(8,10,13,.72)';
    ctx.strokeStyle='rgba(255,255,255,.16)';
    ctx.lineWidth=1;
    ctx.fillRect(x,y,size,size);ctx.strokeRect(x,y,size,size);
    ctx.beginPath();ctx.moveTo(cx,y+5);ctx.lineTo(cx,y+size-5);
    ctx.moveTo(x+5,cy);ctx.lineTo(x+size-5,cy);ctx.stroke();
    ctx.fillStyle=cfg.accent;
    ctx.beginPath();ctx.moveTo(cx,cy-5);ctx.lineTo(cx-4,cy+4);ctx.lineTo(cx+4,cy+4);ctx.closePath();ctx.fill();
    for (const enemy of characterEntities(g)) {
      if (!enemy?.alive) continue;
      if (espEntityStale(enemy, performance.now())) continue;
      const dx=Number(enemy.x)-Number(player.x),dz=Number(enemy.z)-Number(player.z);
      if (![dx,dz].every(Number.isFinite)) continue;
      const right=cos*dx-sin*dz,forward=-sin*dx-cos*dz;
      const scale=r/range;
      let rx=right*scale,ry=-forward*scale;
      const length=Math.hypot(rx,ry);
      if (length>r) {rx*=r/length;ry*=r/length;}
      ctx.fillStyle=enemy.team===player.team?cfg.espTeamColor:cfg.espEnemyColor;
      ctx.beginPath();ctx.arc(cx+rx,cy+ry,3,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }

  function projectCoordinates(x,y,z,view,projection,w,h) {
    const ex=view[0]*x+view[4]*y+view[8]*z+view[12];
    const ey=view[1]*x+view[5]*y+view[9]*z+view[13];
    const ez=view[2]*x+view[6]*y+view[10]*z+view[14];
    const ew=view[3]*x+view[7]*y+view[11]*z+view[15];
    const cx=projection[0]*ex+projection[4]*ey+projection[8]*ez+projection[12]*ew;
    const cy=projection[1]*ex+projection[5]*ey+projection[9]*ez+projection[13]*ew;
    const cz=projection[2]*ex+projection[6]*ey+projection[10]*ez+projection[14]*ew;
    const cw=projection[3]*ex+projection[7]*ey+projection[11]*ez+projection[15]*ew;
    if (cw<=.001||cz < -cw||cz > cw) return null;
    const sx=(cx/cw*.5+.5)*w,sy=(.5-cy/cw*.5)*h;
    return Number.isFinite(sx)&&Number.isFinite(sy)?[sx,sy]:null;
  }

  function point(bone, view, projection, w, h) {
    const m = bone?.matrixWorld?.elements;
    if (!m) return null;

    return projectCoordinates(m[12],m[13],m[14],view,projection,w,h);
  }

  function drawCustomHitmarker(w,h,now) {
    if(!cfg.customHitmarker||now>=hitmarkerState.until||!ctx) return;
    const duration=Math.max(50,Math.min(2000,Number(cfg.hitmarkerDuration)||220));
    const progress=Math.max(0,Math.min(1,(now-hitmarkerState.started)/duration));
    const gap=Math.max(0,Math.min(20,Number(cfg.hitmarkerGap)||0));
    const size=Math.max(2,Math.min(40,Number(cfg.hitmarkerSize)||10));
    const cx=w/2,cy=h/2;
    ctx.save();ctx.globalAlpha=1-progress;ctx.strokeStyle=cfg.hitmarkerColor;
    ctx.lineWidth=2;ctx.lineCap='round';ctx.shadowColor='rgba(0,0,0,.9)';ctx.shadowBlur=3;
    ctx.beginPath();
    ctx.moveTo(cx-gap-size,cy-gap-size);ctx.lineTo(cx-gap,cy-gap);
    ctx.moveTo(cx+gap,cy-gap);ctx.lineTo(cx+gap+size,cy-gap-size);
    ctx.moveTo(cx-gap-size,cy+gap+size);ctx.lineTo(cx-gap,cy+gap);
    ctx.moveTo(cx+gap,cy+gap);ctx.lineTo(cx+gap+size,cy+gap+size);
    ctx.stroke();ctx.restore();
  }

  function espFrame() {
    // No 16 ms throttle. Render on every browser animation frame.
    requestAnimationFrame(espFrame);

    const g = window.game;
    const entityOverlay = !!(cfg.boneESP || cfg.espCrosshairLines ||
      cfg.boxESP || cfg.cornerBoxESP || cfg.boxFill ||
      cfg.headDotESP || cfg.espDistance || cfg.espArmor || cfg.espHealth ||
      cfg.espHealthText || cfg.espName || cfg.espWeapon || cfg.espTracers);
    const hitmarkerActive=cfg.customHitmarker&&performance.now()<hitmarkerState.until;
    const active = !!(entityOverlay || cfg.arrowESP || cfg.radarESP || cfg.crosshairEnabled || cfg.velocityHud || hitmarkerActive ||
        (cfg.legitAimbot && cfg.legitAimCircle) ||
        (cfg.silentAim && cfg.silentCircle)) &&
      g?.state === 'playing' &&
      g?.camera &&
      (g?.botMgr?.bots || typeof g?.allEntities === 'function');

    if (!overlay) return;

    if(active!==espVisible){
      espVisible=active;
      overlay.style.display=active?'block':'none';
    }
    if (!active) return;

    const canvas = g.renderer?.domElement || document.querySelector('#game canvas');
    if (!canvas) return;

    const boundsNow=performance.now();
    if (canvas!==espBoundsCanvas||!espBounds||boundsNow-espBoundsAt>250) {
      if(canvas!==espBoundsCanvas)espLayoutKey='';
      espBoundsCanvas=canvas;espBounds=canvas.getBoundingClientRect();espBoundsAt=boundsNow;
    }
    const bounds=espBounds;
    if (bounds.width <= 0 || bounds.height <= 0) return;

    const layoutKey=[bounds.left,bounds.top,bounds.width,bounds.height].join('|');
    if(layoutKey!==espLayoutKey){
      espLayoutKey=layoutKey;
      overlay.style.left = `${bounds.left}px`;
      overlay.style.top = `${bounds.top}px`;
      overlay.style.width = `${bounds.width}px`;
      overlay.style.height = `${bounds.height}px`;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(bounds.width * dpr);
    const ph = Math.round(bounds.height * dpr);

    if (overlay.width !== pw || overlay.height !== ph) {
      overlay.width = pw;
      overlay.height = ph;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, bounds.width, bounds.height);

    if (cfg.velocityHud && g.player) {
      const speed = Math.hypot(Number(g.player.vx) || 0, Number(g.player.vz) || 0);
      const text = Math.round(speed / .0254) + ' u/s  |  ' + speed.toFixed(1) + ' m/s';
      ctx.save();
      ctx.font = 'bold 13px Consolas,monospace';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,.9)';
      ctx.strokeText(text, bounds.width / 2, bounds.height - 42);
      ctx.fillStyle = cfg.accent;
      ctx.fillText(text, bounds.width / 2, bounds.height - 42);
      ctx.restore();
    }

    if (cfg.crosshairEnabled) {
      const cx = bounds.width / 2;
      const cy = bounds.height / 2;
      const size = Math.max(2, Math.min(30, Number(cfg.crosshairSize) || 8));
      const gap = Math.max(0, Math.min(20, Number(cfg.crosshairGap) || 0));
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - gap - size, cy); ctx.lineTo(cx - gap, cy);
      ctx.moveTo(cx + gap, cy); ctx.lineTo(cx + gap + size, cy);
      ctx.moveTo(cx, cy - gap - size); ctx.lineTo(cx, cy - gap);
      ctx.moveTo(cx, cy + gap); ctx.lineTo(cx, cy + gap + size);
      ctx.strokeStyle = cfg.crosshairColor;
      ctx.lineWidth = Math.max(1, Math.min(6, Number(cfg.crosshairWidth) || 2));
      ctx.lineCap = 'square';
      ctx.shadowColor = 'rgba(0,0,0,.9)';
      ctx.shadowBlur = 2;
      if (cfg.crosshairOutline) {
        ctx.strokeStyle='rgba(0,0,0,.95)';
        ctx.lineWidth=Math.max(1,Math.min(6,Number(cfg.crosshairWidth)||2))+2;
        ctx.stroke();
        ctx.strokeStyle=cfg.crosshairColor;
        ctx.lineWidth=Math.max(1,Math.min(6,Number(cfg.crosshairWidth)||2));
      }
      ctx.stroke();
      if (cfg.crosshairDot) {
        ctx.fillStyle=cfg.crosshairColor;
        ctx.strokeStyle='rgba(0,0,0,.95)';
        ctx.lineWidth=cfg.crosshairOutline?2:0;
        ctx.beginPath();
        ctx.arc(cx,cy,Math.max(1,Math.min(6,Number(cfg.crosshairDotSize)||2)),0,Math.PI*2);
        ctx.fill();
        if (cfg.crosshairOutline) ctx.stroke();
      }
      ctx.restore();
    }

    if (cfg.silentAim && cfg.silentCircle) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(
        bounds.width / 2,
        bounds.height / 2,
        Number(cfg.silentFov) || 120,
        0,
        Math.PI * 2
      );
      ctx.strokeStyle = cfg.silentCircleColor;
      ctx.globalAlpha = Math.max(.1, Math.min(1,
        Number(cfg.silentCircleOpacity) / 100 || .85));
      ctx.lineWidth = Math.max(.5, Math.min(5,
        Number(cfg.silentCircleWidth) || 1.25));
      ctx.shadowBlur = 0;
      ctx.stroke();
      ctx.restore();
    }

    if (cfg.legitAimbot && cfg.legitAimCircle) {
      const cameraFov=Math.max(1,Number(g.camera?.fov)||73.74)*Math.PI/180;
      const aimFov=Math.max(.5,Math.min(30,Number(cfg.legitAimFov)||5))*Math.PI/180;
      const radius=Math.tan(aimFov)*bounds.height/(2*Math.tan(cameraFov/2));
      ctx.save();
      ctx.beginPath();ctx.arc(bounds.width/2,bounds.height/2,radius,0,Math.PI*2);
      ctx.setLineDash([4,4]);ctx.strokeStyle=cfg.accent;ctx.globalAlpha=.72;
      ctx.lineWidth=1;ctx.stroke();ctx.restore();
    }

    if (cfg.arrowESP) drawArrowESP(g, bounds.width, bounds.height);
    if (cfg.radarESP) drawRadarESP(g);
    drawCustomHitmarker(bounds.width,bounds.height,performance.now());

    if (!entityOverlay) return;

    const camera = (cfg.thirdPerson && g.__amnesisThirdCamera) || g.camera;
    camera.updateMatrixWorld?.(true);

    const view = camera.matrixWorldInverse?.elements;
    const projection = camera.projectionMatrix?.elements;
    if (!view || !projection) return;

    ctx.lineWidth = Math.max(.5, Math.min(6, Number(cfg.espLineWidth) || 2));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 3;

    const bots = characterEntities(g);
    const frameNow=performance.now();
    const maxDistance=Math.max(0,Math.min(300,Number(cfg.espMaxDistance)||0));
    const entityAlpha=Math.max(.1,Math.min(1,Number(cfg.espOpacity)/100||1));
    const jointSize=Math.max(0,Math.min(6,Number(cfg.espJointSize)||0));
    const boxWidth=Math.max(.5,Math.min(6,Number(cfg.boxThickness)||2));
    const crosshairBoxWidth=Math.max(.5,Math.min(3,Number(cfg.boxThickness)||1));
    const fontSize=Math.max(8,Math.min(24,Number(cfg.espFontSize)||12));
    const headDotSize=Math.max(1,Math.min(8,Number(cfg.headDotSize)||3));
    const wantsBoxColor=cfg.boxESP||cfg.cornerBoxESP||cfg.boxFill;
    const rainbowSpeed=Math.max(10,Math.min(200,Number(cfg.rainbowSpeed)||60));
    const maxBoneSegment=Math.max(bounds.width,bounds.height)*.65;
    const playerX=Number(g.player?.x),playerY=Number(g.player?.y),
      playerZ=Number(g.player?.z);

    for (const bot of bots) {
      if (!bot?.alive) continue;
      if (espEntityStale(bot, frameNow)) continue;
      const agent = characterAgent(bot);
      if (!agent?.bones) continue;
      if (!cfg.boneESPTeam &&
          g.player?.team != null &&
          bot.team === g.player.team) continue;

      const entityDistance=Math.hypot(
        Number(bot.x)-playerX,
        Number(bot._visY??bot.y)-playerY,
        Number(bot.z)-playerZ
      );
      if (!Number.isFinite(entityDistance) ||
          (maxDistance>0 && entityDistance>maxDistance)) continue;

      agent.root?.updateMatrixWorld?.(true);

      const coords = Object.create(null);
      const resolved=resolvedEspBones(agent);
      for(const name of skeletonBoneNames)
        coords[name]=point(resolved?.[name],view,projection,bounds.width,bounds.height);

      const teammate = g.player?.team != null && bot.team === g.player.team;
      let espColor = teammate ? cfg.espTeamColor : cfg.espEnemyColor;
      if (cfg.rainbowESP && !teammate) {
        const hue = (frameNow * rainbowSpeed / 100 + (Number(bot.x) || 0) * 17) % 360;
        espColor = `hsl(${hue} 100% 58%)`;
      }
      const boxVisible=!teammate&&wantsBoxColor?
        arrowVisible(g,bot,frameNow):false;
      const boxColor=teammate?cfg.boxTeamColor:
        boxVisible?cfg.boxVisibleColor:cfg.boxHiddenColor;
      ctx.globalAlpha=entityAlpha;
      if (cfg.boneESP) {
        ctx.strokeStyle = espColor;
        ctx.beginPath();
        let count = 0;
        for (const [a, b] of skeleton) {
          const p = coords[a];
          const q = coords[b];
          if (!p || !q) continue;
          if (Math.hypot(p[0] - q[0], p[1] - q[1]) > maxBoneSegment) continue;
          ctx.moveTo(p[0], p[1]);
          ctx.lineTo(q[0], q[1]);
          count++;
        }
        if (count) ctx.stroke();

        if (jointSize > 0) {
          ctx.fillStyle = espColor;
          for (const name of skeletonBoneNames) {
            const p=coords[name];
            if (!p) continue;
            ctx.beginPath();
            ctx.arc(p[0], p[1], jointSize, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      let jointCount=0,left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      for(const name of skeletonBoneNames){
        const p=coords[name];
        if(!p||p[0]<-bounds.width||p[0]>bounds.width*2||
            p[1]<-bounds.height||p[1]>bounds.height*2)continue;
        jointCount++;
        if(p[0]<left)left=p[0];if(p[0]>right)right=p[0];
        if(p[1]<top)top=p[1];if(p[1]>bottom)bottom=p[1];
      }

      if (jointCount < 3) {
        ctx.globalAlpha=1;ctx.shadowColor='#000';ctx.shadowBlur=3;continue;
      }

      const width = right - left;
      const height = bottom - top;

      if (height < 5 ||
          height > bounds.height * 1.5 ||
          width > bounds.width) {
        ctx.globalAlpha=1;ctx.shadowColor='#000';ctx.shadowBlur=3;continue;
      }

      const center = (left + right) / 2;

      if (cfg.espCrosshairLines) {
        ctx.save();ctx.strokeStyle=espColor;ctx.globalAlpha=entityAlpha*.55;
        ctx.lineWidth=crosshairBoxWidth;
        ctx.beginPath();ctx.moveTo(bounds.width/2,bounds.height/2);
        ctx.lineTo(center,top);ctx.stroke();ctx.restore();
      }

      if (cfg.boxFill || cfg.boxESP) {
        ctx.save();
        if (cfg.boxFill) {
          ctx.fillStyle = cfg.boxFillColor;
          ctx.globalAlpha = entityAlpha*Math.max(.01, Math.min(.5,
            Number(cfg.boxFillOpacity) / 100 || .12));
          ctx.fillRect(left, top, width, height);
        }
        if (cfg.boxESP) {
          ctx.globalAlpha = entityAlpha;
          ctx.lineWidth = boxWidth+2;
          ctx.strokeStyle = 'rgba(0,0,0,.85)';
          ctx.strokeRect(left, top, width, height);
          ctx.lineWidth = boxWidth;
          ctx.strokeStyle = boxColor;
          ctx.strokeRect(left, top, width, height);
        }
        ctx.restore();
      }

      if (cfg.cornerBoxESP) {
        const corner = Math.max(4, Math.min(width, height) * .22);
        const drawCorners = () => {
          ctx.beginPath();
          ctx.moveTo(left, top + corner); ctx.lineTo(left, top); ctx.lineTo(left + corner, top);
          ctx.moveTo(right - corner, top); ctx.lineTo(right, top); ctx.lineTo(right, top + corner);
          ctx.moveTo(left, bottom - corner); ctx.lineTo(left, bottom); ctx.lineTo(left + corner, bottom);
          ctx.moveTo(right - corner, bottom); ctx.lineTo(right, bottom); ctx.lineTo(right, bottom - corner);
          ctx.stroke();
        };
        ctx.save();
        ctx.lineCap = 'square';
        ctx.lineWidth = boxWidth+2;
        ctx.strokeStyle = 'rgba(0,0,0,.9)';
        drawCorners();
        ctx.lineWidth = boxWidth;
        ctx.strokeStyle = boxColor;
        drawCorners();
        ctx.restore();
      }

      if (cfg.headDotESP && coords.head_0) {
        ctx.save();
        ctx.fillStyle = espColor;
        ctx.strokeStyle = 'rgba(0,0,0,.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(coords.head_0[0], coords.head_0[1],
          headDotSize, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      if (cfg.espTracers) {
        ctx.save();
        ctx.strokeStyle = espColor;
        ctx.globalAlpha = entityAlpha*.8;
        ctx.beginPath();
        ctx.moveTo(bounds.width / 2, bounds.height);
        ctx.lineTo(center, bottom);
        ctx.stroke();
        ctx.restore();
      }

      // HEALTH BAR
      if (cfg.espHealth) {
        const health = Number(
          bot.health ?? bot.hp ?? bot.stats?.health ?? bot.player?.health
        );
        const maxHealth = Number(
          bot.maxHealth ?? bot.maxHp ?? bot.stats?.maxHealth ?? 100
        );

        if (Number.isFinite(health) &&
            Number.isFinite(maxHealth) &&
            maxHealth > 0) {
          const fraction = Math.max(0, Math.min(1, health / maxHealth));
          const barHeight = Math.max(12, bottom - top);
          const x = left - 10;
          const y = top;

          ctx.shadowBlur = 0;
          ctx.fillStyle = 'rgba(0,0,0,.8)';
          ctx.fillRect(x - 1, y - 1, 6, barHeight + 2);

          ctx.fillStyle = cfg.espHealthColor;
          ctx.fillRect(
            x,
            y + barHeight * (1 - fraction),
            4,
            barHeight * fraction
          );
          ctx.shadowBlur = 3;
        }
      }

      if (cfg.espArmor) {
        const armor = Math.max(0, Math.min(100, Number(bot.armor) || 0));
        const barHeight = Math.max(12, bottom - top);
        const x = right + 6;
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(0,0,0,.8)';
        ctx.fillRect(x - 1, top - 1, 6, barHeight + 2);
        ctx.fillStyle = bot.helmet ? cfg.espHelmetColor : cfg.espArmorColor;
        ctx.fillRect(x, top + barHeight * (1 - armor / 100), 4,
          barHeight * armor / 100);
        ctx.restore();
      }

      // PLAYER NAME / HELD WEAPON
      if (cfg.espName || cfg.espWeapon || cfg.espDistance || cfg.espHealthText) {
        ctx.save();
        ctx.shadowBlur = 3;
        ctx.font = `bold ${fontSize}px Arial,sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';

        let y = bottom + 5;

        const label = value => {
          const text = String(value).slice(0, 48);
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#101010';
          ctx.strokeText(text, center, y);
          ctx.fillStyle = cfg.espTextColor;
          ctx.fillText(text, center, y);
          y += fontSize+3;
        };

        if (cfg.espName) {
          label(bot.name ?? bot.displayName ??
            bot.playerName ?? bot.nick ?? 'Bot');
        }

        if (cfg.espDistance) label(Math.round(entityDistance)+' m');

        if (cfg.espHealthText) {
          label(Math.max(0,Math.round(Number(bot.health)||0))+' HP');
        }

        if (cfg.espWeapon) {
          const weapon = heldWeaponInfo(bot);
          drawWeaponIcon(weapon.id, center, y);
          y += 25;
          label(weapon.name);
        }

        ctx.restore();
      }
      ctx.globalAlpha=1;ctx.shadowColor='#000';ctx.shadowBlur=3;
    }
  }

  const weaponIcons = new Map();
  const weaponNames = {ak47:'AK-47',m4a1:'M4A1',m4a1s:'M4A1-S',awp:'AWP',ssg08:'SSG 08',deagle:'Desert Eagle',glock:'Glock-18',usp:'USP-S',usps:'USP-S',p250:'P250',mp9:'MP9',mp7:'MP7',mac10:'MAC-10',ump45:'UMP-45',p90:'P90',famas:'FAMAS',galil:'Galil AR',galilar:'Galil AR',aug:'AUG',sg553:'SG 553',scar20:'SCAR-20',g3sg1:'G3SG1',xm1014:'XM1014',mag7:'MAG-7',sawedoff:'Sawed-Off',nova:'Nova',negev:'Negev',m249:'M249',tec9:'Tec-9',fiveseven:'Five-SeveN',elite:'Dual Berettas',hkp2000:'P2000',cz75a:'CZ75-Auto',revolver:'R8 Revolver',he:'HE Grenade',flash:'Flashbang',smoke:'Smoke Grenade',molotov:'Molotov',incend:'Incendiary Grenade',decoy:'Decoy',knife:'Knife',c4:'C4',zeus:'Zeus x27'};

  function heldWeaponInfo(entity) {
    const raw = entity.weapon ?? entity.weapons?.current ?? entity.currentWeapon ??
      entity.activeWeapon ?? entity.gun ?? entity.weaponName;
    const id = norm(typeof raw === 'object' ? raw?.id ?? raw?.name : raw);
    return {id, name: weaponNames[id] || (id ? titlecase(id) : 'Unknown')};
  }

  function drawWeaponIcon(id, x, y) {
    let entry = weaponIcons.get(id);
    if (!entry && /^[a-z0-9_]+$/.test(id)) {
      const image = new Image();
      entry = {image, ready:false};
      weaponIcons.set(id, entry);
      // Use native game artwork, with a local-file fallback to the live asset host.
      const base = location.protocol === 'file:' ? 'https://www.clutcher.io/' : document.baseURI;
      const urls = ['ui/weaponicons/' + id + '.svg', 'wpn/' + id + '.svg'];
      let attempt = 0;
      image.onload = () => { entry.ready = image.naturalWidth > 0; };
      image.onerror = () => { if (++attempt < urls.length) image.src = new URL(urls[attempt], base).href; };
      image.src = new URL(urls[0], base).href;
    }
    ctx.save();
    if (entry?.ready) {
      const scale = Math.min(58 / entry.image.naturalWidth, 21 / entry.image.naturalHeight);
      const width = entry.image.naturalWidth * scale, height = entry.image.naturalHeight * scale;
      ctx.drawImage(entry.image, x - width / 2, y + (22 - height) / 2, width, height);
    } else {
      // Keep an icon visible while artwork loads or when an asset is unavailable.
      ctx.translate(x - 26, y + 4);
      ctx.fillStyle = cfg.accent;
      const pistol = /glock|usp|p250|deagle|tec9|five|elite|p2000|cz75|revolver/.test(id);
      const path = isKnife(id) ? 'M3 13 L34 0 L48 1 L20 15 L15 12 L8 19 Z' :
        pistol ? 'M10 0 H43 V7 H31 L27 18 H18 L20 7 H10 Z' :
        'M0 5 H13 V2 H35 V4 H52 V7 H35 L30 11 L32 18 H26 L23 10 H16 L10 15 H0 Z';
      ctx.fill(new Path2D(path));
    }
    ctx.restore();
  }

  function initESP() {
    overlay = document.createElement('canvas');
    overlay.style.cssText =
      'position:fixed;pointer-events:none;z-index:2147483645;display:none;';

    document.documentElement.appendChild(overlay);
    acProtectCanvas(overlay);
    acCloakNode(overlay);
    ctx = overlay.getContext('2d');
    requestAnimationFrame(espFrame);
  }

  // =====================================================
  // GUI
  // =====================================================

  const svg = d => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';

  const ICONS = {
    Legit: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4"/>'),
    Rage: svg('<path d="M13 3v7h6l-8 11v-7H5z"/>'),
    Visuals: svg('<circle cx="12" cy="12" r="2"/><path d="M22 12c-2.7 4.7-6 7-10 7s-7.3-2.3-10-7c2.7-4.7 6-7 10-7s7.3 2.3 10 7"/>'),
    Movement: svg('<path d="M4 17l5-5 4 3 7-8"/><path d="M15 7h5v5"/>'),
    Misc: svg('<path d="M6 4v4M6 12v8M12 4v10M12 18v2M18 4v1M18 9v11"/><circle cx="6" cy="10" r="2"/><circle cx="12" cy="16" r="2"/><circle cx="18" cy="7" r="2"/>'),
    Skins: svg('<path d="M4 4h10l6 6-10 10-6-6z"/><circle cx="9" cy="9" r="1.5"/>'),
    Fun: svg('<circle cx="12" cy="12" r="9"/><path d="M8 10h.01M16 10h.01M8 15c2.5 2 5.5 2 8 0"/>'),
    'AC BYPASS': svg('<path d="M12 2l8 3v6c0 5-3.4 8.6-8 11-4.6-2.4-8-6-8-11V5z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>'),
    Settings: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/>')
  };

  const ACCENTS = ['#ff3b4a', '#35e0b0', '#8b7bff', '#3d8bff', '#ffc25c'];

  const elem = (tag, className, text) => {
    const x = document.createElement(tag);
    if (className) x.className = className;
    if (text != null) x.textContent = text;
    return x;
  };

  function section(name, description) {
    const panel = elem('section', 'section');
    const id = cfg.tab + ':' + name;
    panel.dataset.sectionKey=id;
    panel.dataset.sectionName=name;
    panel.dataset.sectionDescription=description||'';
    panel.__bindPrimary = null;
    const heading = elem('strong', 'section-title', name);
    panel.append(heading);
    if (description) panel.append(elem('p', 'desc', description));
    (pageBody || page).append(panel);
    return panel;
  }

  function renderEspPreviewCanvas(canvas) {
    let initialized=false;
    const draw=()=>{
      if(initialized&&!canvas.isConnected) return;
      initialized=true;
      const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
      c.clearRect(0,0,w,h);
      const left=54,right=156,top=35,bottom=247,cx=(left+right)/2;
      const pulse=cfg.espHighlightPulse?
        .55+.45*(Math.sin(performance.now()/1000*Math.max(.2,
          Number(cfg.espHighlightPulseSpeed)||2)*Math.PI*2)*.5+.5):1;
      c.fillStyle='#07131c';c.fillRect(0,0,w,h);
      c.strokeStyle='rgba(50,117,145,.22)';c.lineWidth=1;
      for(let x=0;x<w;x+=21){c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke();}
      for(let y=0;y<h;y+=21){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();}

      if(cfg.boxFill){c.save();c.globalAlpha=Math.max(.01,Math.min(.5,
        Number(cfg.boxFillOpacity)/100||.12));c.fillStyle=cfg.boxFillColor;
        c.fillRect(left,top,right-left,bottom-top);c.restore();}
      const boxColor=cfg.boxVisibleColor;
      if(cfg.boxESP){c.lineWidth=Math.max(1,Math.min(5,Number(cfg.boxThickness)||2));
        c.strokeStyle='rgba(0,0,0,.9)';c.strokeRect(left-2,top-2,right-left+4,bottom-top+4);
        c.strokeStyle=boxColor;c.strokeRect(left,top,right-left,bottom-top);}
      if(cfg.cornerBoxESP){const l=25;c.lineWidth=Math.max(1,Math.min(5,Number(cfg.boxThickness)||2));
        c.strokeStyle=boxColor;c.beginPath();
        c.moveTo(left,top+l);c.lineTo(left,top);c.lineTo(left+l,top);
        c.moveTo(right-l,top);c.lineTo(right,top);c.lineTo(right,top+l);
        c.moveTo(left,bottom-l);c.lineTo(left,bottom);c.lineTo(left+l,bottom);
        c.moveTo(right-l,bottom);c.lineTo(right,bottom);c.lineTo(right,bottom-l);c.stroke();}

      c.save();
      if(cfg.espHighlight){c.shadowColor=cfg.espHighlightColor;
        c.shadowBlur=Math.max(4,Math.min(48,Number(cfg.espHighlightStrength)||12))*pulse;
        c.globalAlpha=Math.max(.1,Math.min(1,Number(cfg.espHighlightOpacity)/100||.65));}
      c.strokeStyle=cfg.espHighlight?cfg.espHighlightColor:'#396579';
      c.fillStyle=cfg.espHighlight?cfg.espHighlightColor:'#183646';
      c.lineCap='round';c.lineJoin='round';c.lineWidth=12;
      c.beginPath();c.arc(cx,66,17,0,Math.PI*2);c.fill();
      c.beginPath();c.moveTo(cx,91);c.lineTo(cx,166);
      c.moveTo(cx,105);c.lineTo(75,145);c.moveTo(cx,105);c.lineTo(135,145);
      c.moveTo(cx,165);c.lineTo(79,226);c.moveTo(cx,165);c.lineTo(131,226);c.stroke();c.restore();

      if(cfg.boneESP){c.strokeStyle=cfg.espEnemyColor;c.lineWidth=Math.max(1,
        Math.min(5,Number(cfg.espLineWidth)||2));c.beginPath();
        c.moveTo(cx,82);c.lineTo(cx,164);c.moveTo(75,145);c.lineTo(cx,105);c.lineTo(135,145);
        c.moveTo(79,226);c.lineTo(cx,164);c.lineTo(131,226);c.stroke();}
      if(cfg.headDotESP){c.fillStyle=cfg.espEnemyColor;c.beginPath();c.arc(cx,66,
        Math.max(1,Math.min(8,Number(cfg.headDotSize)||3)),0,Math.PI*2);c.fill();}
      if(cfg.espHealth){c.fillStyle='#05090c';c.fillRect(left-10,top,5,bottom-top);
        c.fillStyle=cfg.espHealthColor;c.fillRect(left-9,top+36,3,bottom-top-37);}
      if(cfg.espArmor){c.fillStyle='#05090c';c.fillRect(right+5,top,5,bottom-top);
        c.fillStyle=cfg.espArmorColor;c.fillRect(right+6,top+78,3,bottom-top-79);}
      c.font='bold 10px Arial';c.textAlign='center';c.fillStyle=cfg.espTextColor;
      let labelY=bottom+14;
      if(cfg.espName){c.fillText('ENEMY',cx,labelY);labelY+=13;}
      if(cfg.espWeapon){c.fillText('AK-47',cx,labelY);labelY+=13;}
      if(cfg.espDistance)c.fillText('24m',cx,labelY);
      if(cfg.espTracers){c.strokeStyle=cfg.espEnemyColor;c.globalAlpha=.65;c.beginPath();
        c.moveTo(w/2,h);c.lineTo(cx,bottom);c.stroke();c.globalAlpha=1;}
      if(cfg.espCrosshairLines){c.strokeStyle=cfg.espEnemyColor;c.globalAlpha=.45;
        c.beginPath();c.moveTo(w/2,h/2);c.lineTo(cx,top);c.stroke();c.globalAlpha=1;}
      if(cfg.espHighlightPulse)requestAnimationFrame(draw);
    };
    draw();
  }

  function renderContext(panel) {
    if(!contextPanel) return;
    contextPanel.replaceChildren();
    if(!panel){
      contextPanel.append(elem('div','context-empty','Select a section to inspect it.'));
      return;
    }
    const name=panel.dataset.sectionName||panel.querySelector('.section-title')?.textContent||cfg.tab;
    const description=panel.dataset.sectionDescription||'Configure this module.';
    const icon=elem('div','context-icon');
    icon.innerHTML=ICONS[cfg.tab]||'';
    const eyebrow=elem('div','context-eyebrow',cfg.tab.toUpperCase()+' / MODULE');
    const title=elem('div','context-title',name);
    const copy=elem('p','context-description',description);
    const preview=elem('div','context-preview');
    const controls=panel.querySelectorAll('input,select,button').length;
    const primary=panel.__bindPrimary;
    const enabled=primary?!!cfg[primary]:null;
    preview.append(icon,elem('div','context-preview-name',name));
    if(cfg.tab==='Visuals'){
      preview.classList.add('esp-preview');preview.replaceChildren();
      const canvas=elem('canvas','esp-preview-canvas');canvas.width=210;canvas.height=285;
      preview.append(canvas);renderEspPreviewCanvas(canvas);
    }
    if(cfg.tab==='Skins'){
      preview.classList.add('skin-preview');
      preview.style.setProperty('--skin-accent',cfg.accent);
      preview.append(elem('div','skin-preview-weapon',
        titlecase(cfg.skinProfileWeapon||window.game?.weapons?.current||'weapon')));
    }
    const stats=elem('div','context-stats');
    const addStat=(label,value)=>{
      const row=elem('div','context-stat');
      row.append(elem('span','',label),elem('b','',value));stats.append(row);
    };
    addStat('CONTROLS',String(controls));
    addStat('STATE',enabled===null?'CONFIG':enabled?'ENABLED':'DISABLED');
    addStat('BIND',primary?keyName(binds[primary]):'---');
    contextPanel.append(eyebrow,title,copy,preview,stats);
  }

  function selectSection(key) {
    if(!pageBody||!sectionList) return;
    const sections=[...pageBody.children].filter(node=>node.classList?.contains('section'));
    let selected=sections.find(panel=>panel.dataset.sectionKey===key)||sections[0]||null;
    if(!selected){renderContext(null);return;}
    activeSectionByTab.set(cfg.tab,selected.dataset.sectionKey);
    for(const panel of sections)
      panel.classList.toggle('is-active-section',panel===selected);
    sectionList.querySelectorAll('.section-link').forEach(button=>{
      const active=button.dataset.sectionKey===selected.dataset.sectionKey;
      button.classList.toggle('is-active',active);
      button.setAttribute('aria-current',active?'true':'false');
    });
    renderContext(selected);
  }

  function finalizePage() {
    if(!pageBody||!sectionList) return;
    sectionList.replaceChildren();
    const sections=[...pageBody.children].filter(node=>node.classList?.contains('section'));
    for(const panel of sections){
      const name=panel.dataset.sectionName||panel.querySelector('.section-title')?.textContent||'Module';
      const key=panel.dataset.sectionKey||cfg.tab+':'+name;
      panel.dataset.sectionKey=key;
      panel.dataset.sectionName=name;
      const button=elem('button','section-link');
      button.type='button';button.dataset.sectionKey=key;
      button.append(elem('span','section-link-marker'),elem('span','section-link-name',name));
      button.onclick=()=>selectSection(key);
      sectionList.append(button);
    }
    selectSection(activeSectionByTab.get(cfg.tab)||sections[0]?.dataset.sectionKey);
    filterSections(menuSearch?.value||'');
  }

  function filterSections(value) {
    if(!sectionList||!pageBody) return;
    const query=String(value||'').trim().toLowerCase();
    let first=null,count=0;
    sectionList.querySelector('.section-search-empty')?.remove();
    sectionList.querySelectorAll('.section-link').forEach(button=>{
      const panel=[...pageBody.children].find(node=>
        node.dataset?.sectionKey===button.dataset.sectionKey);
      const haystack=((button.textContent||'')+' '+(panel?.textContent||'')).toLowerCase();
      const match=!query||haystack.includes(query);
      button.hidden=!match;
      if(match){first||=button;count++;}
    });
    if(!count){
      sectionList.append(elem('div','section-search-empty','No matching settings.'));
      [...pageBody.children].forEach(node=>node.classList?.remove('is-active-section'));
      renderContext(null);return;
    }
    const active=sectionList.querySelector('.section-link.is-active');
    if((!active||active.hidden)&&first)selectSection(first.dataset.sectionKey);
  }

  let contextRefreshPending=false;
  function refreshContext() {
    if(contextRefreshPending)return;
    contextRefreshPending=true;
    requestAnimationFrame(()=>{
      contextRefreshPending=false;
      renderContext(pageBody?.querySelector('.section.is-active-section')||null);
    });
  }

  function check(parent, label, key) {
    const row = elem('label', 'field');
    row.append(document.createTextNode(label));

    const input = elem('input');
    input.type = 'checkbox';
    input.checked = !!cfg[key];
    input.dataset.settingKey = key;

    input.onchange = () => {
      cfg[key] = input.checked;
      save();
      if(key==='infiniteCredits')syncEconomyCredits();
      refreshContext();
    };

    row.append(input);
    // Only the primary control of a module receives a header bind.
    // Secondary controls (arms, weapon, fog, dropdown settings, etc.)
    // never get individual bind buttons.
    if (bindable.has(key) && parent.classList?.contains('section') && !parent.__bindPrimary) {
      parent.__bindPrimary = key;
      const heading = parent.querySelector('.section-title');
      if (heading) {
        const group = elem('span', 'bind-title-actions');
        group.append(bindButton(key, true));
        heading.append(group);
      }
    }
    parent.append(row);
    refreshBindButtons();
  }

  function aaSelect(parent, label, key, options, rerender = false) {
    const row = elem('label', 'field');
    row.append(elem('span', '', label));
    const input = elem('select');
    for (const [value, text] of options) {
      const option = elem('option', '', text);
      option.value = value;
      input.append(option);
    }
    input.value = cfg[key];
    input.onchange = () => {
      cfg[key] = input.value; save();
      if (rerender) renderPage();
      else refreshContext();
    };
    row.append(input);
    parent.append(row);
  }

  function aaRange(parent, label, key, min, max, step, unit) {
    const row = elem('label', 'field');
    const text = elem('span');
    const input = elem('input');
    Object.assign(input, {type:'range', min:String(min), max:String(max), step:String(step), value:String(cfg[key])});
    input.style.width = '150px';
    const update = () => {
      cfg[key] = aaNumber(input.value, min, max, defaults[key]);
      text.textContent = label + ': ' + cfg[key] + unit;
    };
    update();
    input.oninput = () => { update(); save(); refreshContext(); };
    row.append(text, input);
    parent.append(row);
  }

  function colorField(parent, label, key) {
    const row = elem('label', 'field');
    row.append(elem('span', '', label));
    const input = elem('input');
    input.type = 'color';
    input.value = cfg[key];
    input.oninput = () => { cfg[key] = input.value; save(); refreshContext(); };
    row.append(input);
    parent.append(row);
  }

  function textField(parent,label,key,placeholder='') {
    const row=elem('label','field');
    row.append(elem('span','',label));
    const input=elem('input');
    input.type='text';input.value=cfg[key]||'';input.placeholder=placeholder;
    input.onchange=()=>{cfg[key]=input.value.trim();save();refreshContext();};
    row.append(input);parent.append(row);
  }

  function renderNav() {
    nav.replaceChildren();

    tabs.forEach(name => {
      const b = elem('button', 'nav' + (cfg.tab === name ? ' active' : ''));
      b.type='button';b.title=name;b.setAttribute('aria-label',name);
      b.innerHTML = ICONS[name] + '<span></span>';
      b.lastChild.textContent = name;

      b.onclick = () => {
        cfg.tab = name;
        if(menuSearch)menuSearch.value='';
        save();
        renderNav();
        renderPage();
      };

      nav.append(b);
    });
  }

  function renderPage() {
    page.replaceChildren();
    pageBody = elem('div', 'panel-grid');
    page.append(elem('h2', '', cfg.tab), pageBody);

    if (cfg.tab === 'Rage') {
      const aa = section('Anti Aim', 'Third-person model angles.');
      check(aa, 'Enable Anti Aim', 'antiAim');
      aaSelect(aa, 'Yaw base', 'aaBase', [['target','At targets'],['view','View direction']]);
      aaSelect(aa, 'Yaw mode', 'aaYawMode', [['backward','Backward'],['forward','Forward'],['spin','Spin']]);
      aaRange(aa, 'Yaw offset', 'aaYawOffset', -180, 180, 1, ' deg');
      aaSelect(aa, 'Pitch', 'aaPitch', [['down','Down'],['up','Up'],['level','Level'],['view','View pitch']]);
      aaRange(aa, 'Spin speed', 'aaSpinSpeed', -360, 360, 5, ' deg/s');
      aaSelect(aa, 'Jitter', 'aaJitter', [['off','Off'],['center','Center'],['offset','Offset'],['three','Three-way'],['random','Random']]);
      aaRange(aa, 'Jitter range', 'aaJitterRange', 0, 180, 1, ' deg');
      aaRange(aa, 'Angle interval', 'aaInterval', 40, 1000, 10, ' ms');
      aaSelect(aa, 'Simulated desync', 'aaDesync', [['off','Off'],['static','Static'],['alternate','Alternating'],['sway','Sway']]);
      aaRange(aa, 'Body offset', 'aaDesyncAmount', 0, 60, 1, ' deg');
      check(aa, 'Invert body offset', 'aaInvert');
      check(aa, 'Freestanding Side', 'aaFreestand');
      check(aa, 'Invert on Shot', 'aaOnShot');

      const network = section('Fake Lag / Freeze',
        'Hold your reported multiplayer position while local movement stays active.');
      check(network, 'Enable Fake Lag', 'fakeLag');
      const lagRow = elem('label', 'field');
      const lagLabel = elem('span', '', `Lag interval: ${cfg.fakeLagLimit} ms`);
      const lagSlider = elem('input');
      Object.assign(lagSlider, { type: 'range', min: '0', max: '400', step: '5', value: String(cfg.fakeLagLimit) });
      lagSlider.style.width = '170px';
      lagSlider.oninput = () => {
        cfg.fakeLagLimit = Number(lagSlider.value);
        lagLabel.textContent = `Lag interval: ${cfg.fakeLagLimit} ms`;
        save();
      };
      lagRow.append(lagLabel, lagSlider);
      network.append(lagRow);
      const modeRow = elem('label', 'field');
      modeRow.append(elem('span', '', 'Lag mode'));
      const lagMode = elem('select');
      for (const [value, label] of [['always', 'Always'], ['move', 'On move'], ['random', 'Random']]) {
        const option = elem('option', '', label);
        option.value = value;
        lagMode.append(option);
      }
      lagMode.value = cfg.fakeLagMode;
      lagMode.onchange = () => { cfg.fakeLagMode = lagMode.value; save(); };
      modeRow.append(lagMode);
      network.append(modeRow);
      check(network, 'Enable Fake Freeze', 'fakeFreeze');

      const rage = section(
        'Rage Bot',
        'Automatically target enemies using damageable collision hitboxes.'
      );
      check(rage, 'Enable Rage Bot', 'rageBot');
      check(rage, 'Hitbox resolver', 'rageResolver');
      check(rage, 'Online angle sync', 'rageOnline');
      check(rage, 'Silent aim (no camera snap)', 'rageSilent');
      check(rage, 'Snap view angles on shot', 'rageSnapAim');
      check(rage, 'Latency prediction', 'ragePrediction');
      aaRange(rage, 'Prediction window', 'ragePredictionMs', 0, 400, 10, ' ms');
      check(rage, 'Full-map wall penetration', 'rageFullMapWallbang');
      check(rage, 'Auto Crouch on Target', 'rageAutoCrouch');
      check(rage, 'Auto Stop on Target', 'rageAutoStop');
      aaSelect(rage, 'Target priority', 'ragePriority', [
        ['crosshair','Crosshair'],['distance','Distance'],['health','Lowest health'],
        ['damage','Highest path damage']
      ]);
      check(rage, 'Force Head Targeting', 'rageForceHead');
      check(rage, 'Rage Damage Boost', 'rageDamageBoost');
      aaRange(rage, 'Damage scale', 'rageDamagePercent', 10, 500, 10, '%');
      aaRange(rage, 'Minimum path damage', 'rageMinDamage', 1, 200, 1, '');
      check(rage, 'Sticky Rage Target', 'rageTargetLock');
      check(rage, 'Body Aim on Low HP', 'rageBodyAimLowHp');
      aaRange(rage, 'Body aim health', 'rageBodyHp', 1, 100, 1, ' HP');
      check(rage, 'Auto Jump on Target', 'rageAutoJump');
      check(rage, 'Auto Scope', 'rageAutoScope');
      check(rage, 'Prefer Wallbang Targets', 'ragePreferWallbang');
      check(rage, 'Prefer Fewer Wall Penetrations', 'ragePreferFewestWalls');
      // Multi-select target area: independent checkboxes inside a dropdown.
      const area = elem('div', 'rage-area-picker');
      const areaButton = elem('button', 'action', 'Target Area v');
      areaButton.type = 'button';
      areaButton.setAttribute('aria-expanded', 'false');
      const areaOptions = elem('div', 'rage-area-options');
      areaOptions.hidden = true;
      for (const [key, label] of [
        ['rageAreaHead','Head'], ['rageAreaNeckChest','Neck/Chest'],
        ['rageAreaArms','Arms'], ['rageAreaTorso','Torso'], ['rageAreaLegs','Legs']
      ]) {
        const row = elem('label', 'field');
        row.append(document.createTextNode(label));
        const input = elem('input');
        input.type = 'checkbox';
        input.checked = cfg[key];
        input.onchange = () => { cfg[key] = input.checked; save(); };
        row.append(input);
        areaOptions.append(row);
      }
      areaButton.onclick = () => {
        areaOptions.hidden = !areaOptions.hidden;
        areaButton.setAttribute('aria-expanded', String(!areaOptions.hidden));
      };
      area.append(areaButton, areaOptions);
      rage.append(area);
      check(rage, 'Auto fire', 'rageAutoFire');

      const rageRow = elem('label', 'field');
      const rageLabel = elem('span', '', `Aim FOV: ${cfg.rageFov} deg`);
      const rageSlider = elem('input');
      rageSlider.type = 'range';
      rageSlider.min = '1';
      rageSlider.max = '180';
      rageSlider.step = '1';
      rageSlider.value = String(cfg.rageFov);
      rageSlider.style.width = '170px';
      rageSlider.oninput = () => {
        cfg.rageFov = Number(rageSlider.value);
        rageLabel.textContent = `Aim FOV: ${cfg.rageFov} deg`;
        save();
      };
      rageRow.append(rageLabel, rageSlider);
      rage.append(rageRow);

      const rapid = section(
        'Rapid Fire',
        'Remove the delay between shots while firing; semi-auto weapons keep firing while held.'
      );
      check(rapid, 'Enable Rapid Fire', 'rapidFire');

      const combat = section('Weapon Modifiers', 'Direct local weapon behavior controls.');
      check(combat, 'No Spread', 'noSpread');
      check(combat, 'No Recoil', 'noRecoil');
      check(combat, 'Infinite Ammo', 'infiniteAmmo');
      check(combat, 'Lethal Shots', 'lethalShots');

    } else if (cfg.tab === 'Legit') {
      const s = section(
        'Silent Aim',
        'Redirect locally fired bullets toward enemy head bones within the crosshair FOV without moving your camera.'
      );

      check(s, 'Enable Silent Aim', 'silentAim');
      check(s, 'Show FOV circle', 'silentCircle');
      aaSelect(s, 'Preferred target part', 'silentHitbox', [
        ['head', 'Head only'],
        ['head_chest', 'Head + chest'],
        ['head_chest_arms', 'Head + chest + arms'],
        ['any', 'Any part (closest)']
      ], true);
      s.append(elem('p', 'note',
        'Aims at the closest enemy inside the FOV radius and bends the bullet to that hitbox without moving your camera. Works in online matches because it rewrites the pellet direction the server receives.'));

      const row = elem('label', 'field');
      const label = elem('span', '', `FOV radius: ${cfg.silentFov} px`);
      const slider = elem('input');

      slider.type = 'range';
      slider.min = '20';
      slider.max = '500';
      slider.step = '5';
      slider.value = String(cfg.silentFov);
      slider.style.width = '170px';

      slider.oninput = () => {
        cfg.silentFov = Number(slider.value);
        label.textContent = `FOV radius: ${cfg.silentFov} px`;
        save();
      };

      row.append(label, slider);
      s.append(row);
      colorField(s, 'FOV circle color', 'silentCircleColor');
      aaRange(s, 'FOV circle opacity', 'silentCircleOpacity', 10, 100, 1, '%');
      aaRange(s, 'FOV circle width', 'silentCircleWidth', .5, 5, .25, ' px');

      const legitAim = section(
        'Legit Aimbot',
        'Smooth visible aiming with configurable targeting and speed limits.'
      );
      check(legitAim, 'Enable Legit Aimbot', 'legitAimbot');
      aaSelect(legitAim, 'Activation', 'legitAimMode', [['fire','While firing'],['always','Always']]);
      aaSelect(legitAim, 'Target bone', 'legitAimBone', [['head','Head'],['chest','Chest'],['nearest','Nearest core bone']]);
      aaSelect(legitAim, 'Target priority', 'legitPriority', [
        ['crosshair','Crosshair'],['distance','Nearest distance'],['health','Lowest health']
      ]);
      aaRange(legitAim, 'Aim FOV', 'legitAimFov', .5, 30, .5, ' deg');
      aaRange(legitAim, 'Smoothing', 'legitSmooth', 1, 30, .5, '');
      aaRange(legitAim, 'Max aim speed', 'legitMaxSpeed', 30, 720, 10, ' deg/s');
      aaRange(legitAim, 'Max distance', 'legitAimMaxDistance', 10, 300, 5, ' m');
      check(legitAim, 'Check smoke visibility', 'legitCheckSmoke');
      aaSelect(legitAim,'Weapon filter','legitWeaponFilter',[
        ['all','All firearms'],['pistols','Pistols'],['rifles','Rifles / SMGs'],['snipers','Snipers']
      ]);
      check(legitAim,'Scoped Weapons Only','legitScopedOnly');
      check(legitAim, 'Aim Deadzone', 'legitDeadzone');
      aaRange(legitAim, 'Deadzone', 'legitDeadzoneFov', 0, 5, .1, ' deg');
      check(legitAim, 'Sticky Target Lock', 'legitTargetLock');
      check(legitAim, 'Soft Target Switching', 'legitSwitchHysteresis');
      aaRange(legitAim, 'Switch tolerance', 'legitSwitchTolerance', 0, 25, 1, '%');
      check(legitAim, 'Humanized Aim Drift', 'legitHumanize');
      aaRange(legitAim, 'Humanize amount', 'legitHumanizeAmount', 0, 2, .05, ' deg');
      check(legitAim, 'Show Legit FOV Circle', 'legitAimCircle');
      check(legitAim, 'Dynamic Smoothing', 'legitDynamicSmooth');
      check(legitAim, 'Aim Reaction Delay', 'legitReactionDelay');
      aaRange(legitAim, 'Reaction time', 'legitReactionMs', 0, 1000, 10, ' ms');

      const legitHelpers=section('Legit Helpers','Trigger, recoil and reload assistance.');
      check(legitHelpers, 'Legit Recoil Control', 'legitRcs');
      aaRange(legitHelpers, 'RCS amount', 'legitRcsPercent', 0, 100, 5, '%');
      check(legitHelpers, 'Triggerbot', 'triggerBot');
      aaRange(legitHelpers, 'Trigger radius', 'triggerRadius', 2, 40, 1, ' px');
      check(legitHelpers, 'Trigger Delay', 'triggerDelay');
      aaRange(legitHelpers, 'Trigger delay', 'triggerDelayMs', 0, 500, 10, ' ms');
      check(legitHelpers, 'Auto Reload', 'autoReload');
      aaRange(legitHelpers, 'Reload at ammo', 'autoReloadThreshold', 0, 15, 1, '');

    } else if (cfg.tab === 'Movement') {
      const bhop = section(
        'Auto Bhop',
        'Automatically jump again when you land while holding Space.'
      );
      check(bhop, 'Enable Auto Bhop', 'autoBhop');

      const superBhop = section(
        'Super Bhop',
        'Automatically bunny hop while holding Space and boost airborne movement speed.'
      );
      check(superBhop, 'Enable Super Bhop', 'superBhop');
      aaRange(superBhop, 'Air speed', 'superBhopSpeedPercent', 100, 500, 5, '%');

      const strafe = section(
        'Auto Strafe',
        'Air strafe with WASD, mouse movement, or Rage mode.'
      );
      check(strafe, 'Enable Auto Strafe', 'autoStrafe');

      const strafeModes = elem('div', 'modes');
      [['wasd', 'WASD'], ['legit', 'Legit'], ['rage', 'Rage']].forEach(([id, label]) => {
        const button = elem('button',
          'mode' + (cfg.strafeMode === id ? ' selected' : ''), label);
        button.onclick = () => {
          cfg.strafeMode = id;
          save();
          renderPage();
        };
        strafeModes.append(button);
      });
      strafe.append(strafeModes);

      if (cfg.strafeMode === 'wasd' || cfg.strafeMode === 'rage') {
        const rageMode = cfg.strafeMode === 'rage';
        const speedKey = rageMode ? 'rageSpeedPercent' : 'strafeSpeedPercent';
        // Reuse the existing switch, field, number, and slider styling.
        if (!rageMode) check(strafe, 'Custom WASD speed limit', 'strafeCustomSpeed');

        const speedRow = elem('div', 'field');
        const speedLabel = elem('span', '', 'Speed limit: 100.00%');
        const speedControls = elem('div');
        speedControls.style.cssText = 'display:flex;align-items:center;gap:10px;';

        const speedSlider = elem('input');
        speedSlider.type = 'range';
        speedSlider.min = '50';
        speedSlider.max = '1000';
        speedSlider.step = '0.01';
        speedSlider.style.width = '160px';
        speedSlider.setAttribute('aria-label', rageMode ? 'Rage speed percent' : 'WASD speed limit percent');

        const speedNumber = elem('input');
        speedNumber.type = 'number';
        speedNumber.min = '50';
        speedNumber.max = '1000';
        speedNumber.step = '0.01';
        speedNumber.style.width = '85px';
        speedNumber.setAttribute('aria-label', rageMode ? 'Exact Rage speed percent' : 'Exact WASD speed limit percent');

        const speedInitial = Number(cfg[speedKey]);
        cfg[speedKey] = Number.isFinite(speedInitial)
          ? Math.round(Math.max(50, Math.min(1000, speedInitial)) * 100) / 100
          : 100;

        const refreshSpeed = () => {
          const text = cfg[speedKey].toFixed(2);
          speedLabel.textContent = `${rageMode ? 'Rage speed' : 'Speed limit'}: ${text}%`;
          speedSlider.value = String(cfg[speedKey]);
          speedNumber.value = text;
        };
        const changeSpeed = value => {
          if (value === '' || !Number.isFinite(Number(value))) return;
          cfg[speedKey] = Math.round(
            Math.max(50, Math.min(1000, Number(value))) * 100
          ) / 100;
          refreshSpeed();
          save();
        };
        speedSlider.oninput = () => changeSpeed(speedSlider.value);
        speedNumber.onchange = () => changeSpeed(speedNumber.value);
        speedControls.append(speedSlider, speedNumber);
        speedRow.append(speedLabel, speedControls);
        strafe.append(speedRow);
        refreshSpeed();
      }

      const movementMods = section('Movement Modifiers', 'Tune grounded and airborne movement.');
      check(movementMods, 'Ground Speed Boost', 'groundSpeed');
      aaRange(movementMods, 'Ground speed', 'groundSpeedPercent', 100, 300, 5, '%');
      check(movementMods, 'Crouch Speed Boost', 'crouchBoost');
      aaRange(movementMods, 'Crouch speed', 'crouchSpeedPercent', 100, 300, 5, '%');
      check(movementMods, 'Jump Boost', 'jumpBoost');
      aaRange(movementMods, 'Jump power', 'jumpBoostPercent', 100, 300, 5, '%');
      check(movementMods, 'Low Gravity', 'lowGravity');
      aaRange(movementMods, 'Gravity', 'gravityPercent', 0, 100, 5, '%');
      check(movementMods, 'Auto Walk', 'autoWalk');
      check(movementMods, 'Air Brake', 'airBrake');
      aaRange(movementMods, 'Brake strength', 'airBrakeStrength', 10, 100, 5, '%');
      check(movementMods, 'Edge Jump', 'edgeJump');
      check(movementMods, 'Preserve Landing Momentum', 'momentumPreserve');
      check(movementMods, 'Ladder Speed Boost', 'ladderBoost');
      aaRange(movementMods, 'Ladder speed', 'ladderSpeedPercent', 100, 300, 5, '%');
      check(movementMods, 'Air Acceleration Boost', 'airAccelBoost');
      aaRange(movementMods, 'Air acceleration', 'airAccelPercent', 100, 300, 5, '%');
      check(movementMods, 'Auto Crouch in Air', 'autoAirCrouch');
      check(movementMods, 'Fall Speed Limiter', 'fallSpeedLimiter');
      aaRange(movementMods, 'Maximum fall speed', 'maxFallSpeed', 2, 30, .5, ' m/s');
      check(movementMods, 'Reverse Movement', 'reverseMovement');
      check(movementMods, 'Auto Crouch on Landing', 'autoLandCrouch');
      aaRange(movementMods, 'Landing crouch time', 'landCrouchTime', 50, 1000, 25, ' ms');
      check(movementMods,'Bhop Stamina Bypass','bhopNoStamina');
      check(movementMods,'Automatic Landing Hop','autoLandingHop');
      check(movementMods,'Ground Quick Stop','quickStop');
      aaRange(movementMods,'Quick stop strength','quickStopStrength',10,100,5,'%');
      check(movementMods,'Horizontal Speed Cap','movementSpeedCap');
      aaRange(movementMods,'Speed cap','movementSpeedCapPercent',25,300,5,'%');


    } else if (cfg.tab === 'Visuals') {
      const chams = section('Viewmodel Chams', 'Only your local first-person arms and held weapon. Keeps existing client skin textures.');
      check(chams, 'Enable Viewmodel Chams', 'vmChams');
      check(chams, 'Apply to arms / gloves', 'vmArms');
      aaRange(chams, 'Arm opacity', 'vmArmOpacity', 0, 100, 1, '%');
      aaRange(chams, 'Arm brightness', 'vmArmBrightness', 0, 300, 1, '%');
      check(chams, 'Apply to held weapon', 'vmWeapon');
      aaRange(chams, 'Weapon opacity', 'vmWeaponOpacity', 0, 100, 1, '%');
      aaRange(chams, 'Tint strength', 'vmTintStrength', 0, 100, 1, '%');
      const tintRow = elem('label', 'field');
      tintRow.append(elem('span', '', 'Tint color'));
      const tintInput = elem('input');
      tintInput.type = 'color'; tintInput.value = cfg.vmTint;
      tintInput.oninput = () => { cfg.vmTint = tintInput.value; save(); };
      tintRow.append(tintInput); chams.append(tintRow);

      const viewmodel = section('Viewmodel Positioning', 'Customize weapon placement and motion without changing native settings.');
      check(viewmodel, 'Enable Custom Viewmodel', 'vmCustom');
      aaRange(viewmodel, 'Viewmodel FOV', 'vmFov', 54, 80, 1, ' deg');
      aaRange(viewmodel, 'Horizontal offset', 'vmOffsetX', -3, 3, .05, '');
      aaRange(viewmodel, 'Depth offset', 'vmOffsetY', -3, 3, .05, '');
      aaRange(viewmodel, 'Vertical offset', 'vmOffsetZ', -3, 3, .05, '');
      aaRange(viewmodel, 'Pitch', 'vmPitch', -30, 30, 1, ' deg');
      aaRange(viewmodel, 'Yaw', 'vmYaw', -30, 30, 1, ' deg');
      aaRange(viewmodel, 'Roll', 'vmRoll', -45, 45, 1, ' deg');
      aaRange(viewmodel, 'Bob amount', 'vmBobPercent', 0, 200, 5, '%');
      aaRange(viewmodel, 'Sway amount', 'vmSwayPercent', 0, 200, 5, '%');

      const world = section('World Settings', 'Client-side atmospheric effects. Does not affect other players.');
      check(world, 'Enable World Settings', 'worldEnabled');
      const modeRow = elem('label', 'field');
      const modeLabel = elem('span', '', 'Time of day');
      const mode = elem('select');
      for (const [value, label] of [['day','Day'], ['night','Night']]) {
        const option = elem('option', '', label);
        option.value = value;
        mode.append(option);
      }
      mode.value = cfg.worldMode;
      mode.onchange = () => { cfg.worldMode = mode.value; save(); };
      modeRow.append(modeLabel, mode);
      world.append(modeRow);
      aaRange(world, 'Night strength', 'worldNightStrength', 0, 100, 1, '%');
      check(world, 'Custom fog', 'worldFog');
      const fogModeRow = elem('label', 'field');
      fogModeRow.append(elem('span', '', 'Fog type'));
      const fogModeSelect = elem('select');
      for (const [value, label] of [['distance','Distance (linear)'],['exponential','Atmospheric (exponential)']]) {
        const option = elem('option', '', label); option.value = value; fogModeSelect.append(option);
      }
      fogModeSelect.value = cfg.worldFogMode;
      fogModeSelect.onchange = () => { cfg.worldFogMode = fogModeSelect.value; save(); renderPage(); };
      fogModeRow.append(fogModeSelect); world.append(fogModeRow);
      if (cfg.worldFogMode === 'distance') {
        aaRange(world, 'Fog starts', 'worldFogNear', 0, 250, 1, ' m');
        aaRange(world, 'Fog fully opaque', 'worldFogFar', 10, 500, 1, ' m');
      } else {
        aaRange(world, 'Fog density', 'worldFogDensity', 0, 100, 1, '%');
      }
      const fogRow = elem('label', 'field');
      fogRow.append(elem('span', '', 'Fog color'));
      const fogInput = elem('input');
      fogInput.type = 'color'; fogInput.value = cfg.worldFogColor;
      fogInput.oninput = () => { cfg.worldFogColor = fogInput.value; save(); };
      fogRow.append(fogInput); world.append(fogRow);
      // Weather belongs inside World Settings rather than a separate module card.
      world.append(elem('div', 'world-subheading', 'Weather / Rain'));
      world.append(elem('p', 'desc', 'Animated 3D rain that works alongside Day/Night and fog.'));
      check(world, 'Enable Rain', 'worldRain');
      aaRange(world, 'Rain intensity', 'worldRainIntensity', 0, 100, 1, '%');
      aaRange(world, 'Rain fall speed', 'worldRainSpeed', 10, 100, 1, '%');
      aaRange(world, 'Rain opacity', 'worldRainOpacity', 10, 100, 1, '%');
      colorField(world, 'Rain color', 'worldRainColor');

      const sceneFx=section('Scene Effects','Custom sky and screen post-processing controls.');
      check(sceneFx,'Custom Skybox','customSkybox');
      textField(sceneFx,'Skybox image URL','customSkyboxUrl','https://.../sky.jpg');
      check(sceneFx,'Screen Vignette','screenVignette');
      aaRange(sceneFx,'Vignette opacity','vignetteOpacity',0,100,5,'%');
      colorField(sceneFx,'Vignette color','vignetteColor');
      check(sceneFx,'World Saturation','worldSaturation');
      aaRange(sceneFx,'Saturation','saturationPercent',0,300,5,'%');
      check(sceneFx,'Motion Blur','motionBlur');
      aaRange(sceneFx,'Motion blur strength','motionBlurStrength',0,100,1,'%');
      check(sceneFx,'Cinematic Grading','postfxGrade');
      aaRange(sceneFx,'Saturation (grade)','gradeSaturation',0,300,1,'%');
      aaRange(sceneFx,'Contrast (grade)','gradeContrast',50,200,1,'%');
      aaRange(sceneFx,'Vignette (grade)','gradeVignette',0,100,1,'%');
      check(sceneFx,'Bloom','enableBloom');
      aaRange(sceneFx,'Bloom strength','bloomStrength',0,100,1,'%');

      const s = section(
        'Player ESP',
        'Configurable player overlays using the animated game model.'
      );

      check(s, 'Enable Bone ESP', 'boneESP');
      check(s, 'Player Glow Highlight', 'espHighlight');
      aaRange(s,'Glow strength','espHighlightStrength',0,30,1,'');
      aaRange(s,'Highlight opacity','espHighlightOpacity',10,100,5,'%');
      check(s,'Highlight Through Walls','espHighlightThroughWalls');
      check(s,'Pulsing Glow','espHighlightPulse');
      aaRange(s,'Glow pulse speed','espHighlightPulseSpeed',.2,10,.2,' Hz');
      colorField(s,'Glow color','espHighlightColor');
      check(s, 'Crosshair Enemy Lines', 'espCrosshairLines');
      check(s, 'Box ESP', 'boxESP');
      check(s, 'Corner Box ESP', 'cornerBoxESP');
      check(s, 'Filled Boxes', 'boxFill');
      aaRange(s, 'Fill opacity', 'boxFillOpacity', 1, 50, 1, '%');
      colorField(s, 'Visible box color', 'boxVisibleColor');
      colorField(s, 'Hidden box color', 'boxHiddenColor');
      colorField(s, 'Team box color', 'boxTeamColor');
      colorField(s, 'Box fill color', 'boxFillColor');
      check(s, 'Head Dot ESP', 'headDotESP');
      aaRange(s, 'Head dot size', 'headDotSize', 1, 8, .5, ' px');
      check(s, 'Rainbow Enemy ESP', 'rainbowESP');
      aaRange(s, 'Rainbow speed', 'rainbowSpeed', 10, 200, 5, '%');

      const cols = elem('div', 'cols');
      check(cols, 'Show teammates', 'boneESPTeam');
      check(cols, 'Health bar (left)', 'espHealth');
      check(cols, 'Health text', 'espHealthText');
      check(cols, 'Armor bar (right)', 'espArmor');
      check(cols, 'Player name (below)', 'espName');
      check(cols, 'Distance (below)', 'espDistance');
      check(cols, 'Held weapon icon + name', 'espWeapon');
      s.append(cols);
      check(s, 'Bottom tracers', 'espTracers');
      aaRange(s, 'Skeleton width', 'espLineWidth', .5, 6, .25, ' px');
      aaRange(s, 'Box thickness', 'boxThickness', .5, 6, .25, ' px');
      aaRange(s, 'Joint dot size', 'espJointSize', 0, 6, .25, ' px');
      aaRange(s, 'Maximum distance', 'espMaxDistance', 0, 300, 5, ' m');
      aaRange(s, 'Ghost removal delay', 'espStaleMs', 0, 10000, 250, ' ms');
      s.append(elem('p','note',
        'Online only: drop a box/arrow once a player has received no network update for this long (0 = keep ghosts).'));
      aaRange(s, 'Global opacity', 'espOpacity', 10, 100, 5, '%');
      aaRange(s, 'Text size', 'espFontSize', 8, 24, 1, ' px');
      colorField(s, 'Enemy color', 'espEnemyColor');
      colorField(s, 'Teammate color', 'espTeamColor');
      colorField(s, 'Text color', 'espTextColor');
      colorField(s, 'Health bar color', 'espHealthColor');
      colorField(s, 'Armor bar color', 'espArmorColor');
      colorField(s, 'Helmet armor color', 'espHelmetColor');


      const arrows = section(
        'Arrow ESP',
        'Triangles around the crosshair show the direction of every living enemy, including behind you.'
      );
      check(arrows, 'Enable Arrow ESP', 'arrowESP');
      check(arrows, 'Show Arrow Distance', 'arrowDistance');
      aaRange(arrows, 'Ring radius', 'arrowRadiusPercent', 25, 90, 1, '%');
      aaRange(arrows, 'Arrow size', 'arrowSize', 8, 30, 1, ' px');
      colorField(arrows, 'Visible enemy color', 'arrowVisibleColor');
      colorField(arrows, 'Hidden enemy color', 'arrowHiddenColor');

      const crosshair = section(
        'Crosshair',
        'A clean overlay crosshair independent of the game HUD.'
      );
      check(crosshair, 'Enable Crosshair', 'crosshairEnabled');
      check(crosshair, 'Center Dot', 'crosshairDot');
      aaRange(crosshair, 'Dot size', 'crosshairDotSize', 1, 6, .5, ' px');
      check(crosshair, 'Crosshair Outline', 'crosshairOutline');
      aaRange(crosshair, 'Line size', 'crosshairSize', 2, 30, 1, ' px');
      aaRange(crosshair, 'Center gap', 'crosshairGap', 0, 20, 1, ' px');
      aaRange(crosshair, 'Line width', 'crosshairWidth', 1, 6, .5, ' px');
      colorField(crosshair, 'Crosshair color', 'crosshairColor');

      const hud = section('HUD / Camera', 'Local feedback and camera controls.');
      check(hud, 'Force Native Hitmarker', 'forceHitmarkers');
      check(hud, 'Custom Damage Hitmarker', 'customHitmarker');
      colorField(hud, 'Hitmarker color', 'hitmarkerColor');
      aaRange(hud, 'Hitmarker size', 'hitmarkerSize', 2, 40, 1, ' px');
      aaRange(hud, 'Hitmarker gap', 'hitmarkerGap', 0, 20, 1, ' px');
      aaRange(hud, 'Hitmarker duration', 'hitmarkerDuration', 50, 2000, 25, ' ms');
      check(hud, 'Force Bullet Tracers', 'localTracers');
      check(hud, 'AMNESIS Watermark', 'watermark');
      check(hud, 'Velocity HUD', 'velocityHud');
      check(hud, 'Ammo HUD', 'ammoHud');
      check(hud, 'Keystrokes HUD', 'keystrokesHud');
      check(hud, 'Show Mouse Input', 'keystrokesShowMouse');
      check(hud, 'Active Keybind List', 'keybindList');
      check(hud, 'Override Camera FOV', 'fovOverride');
      aaRange(hud, 'Camera FOV', 'cameraFov', 60, 130, 1, ' deg');

      const radar=section('Radar ESP','Player-relative radar independent of the native HUD.');
      check(radar, 'Enable Radar ESP', 'radarESP');
      aaRange(radar, 'Radar range', 'radarRange', 10, 200, 5, ' m');
      aaRange(radar, 'Radar size', 'radarSize', 80, 220, 5, ' px');

      const third = section(
        'Third Person',
        'Follow your character from behind instead of using the first-person camera.'
      );
      check(third, 'Enable Third Person', 'thirdPerson');

      // Reuse the menu's field, slider, and number-input styling.
      // The slider updates the chase camera immediately, no reload required.
      const distanceRow = elem('label', 'field');
      const initialDistance = Number(cfg.thirdDistance);
      cfg.thirdDistance = Number.isFinite(initialDistance)
        ? Math.max(0.02, Math.min(5, initialDistance))
        : 3.30;
      const distanceLabel = elem('span', '',
        `Camera distance: ${cfg.thirdDistance.toFixed(2)}`);
      const distanceSlider = elem('input');
      distanceSlider.type = 'range';
      distanceSlider.min = '0.02';
      distanceSlider.max = '5.00';
      distanceSlider.step = '0.01';
      distanceSlider.value = String(cfg.thirdDistance);
      distanceSlider.style.width = '170px';

      const exactRow = elem('label', 'field');
      exactRow.append(document.createTextNode('Precise distance'));
      const distanceNumber = elem('input');
      distanceNumber.type = 'number';
      distanceNumber.min = '0.02';
      distanceNumber.max = '5.00';
      distanceNumber.step = '0.01';
      distanceNumber.value = cfg.thirdDistance.toFixed(2);

      function setThirdDistance(value, fromSlider) {
        if (!Number.isFinite(value)) return;
        const rounded = Math.round(Math.max(0.02, Math.min(5, value)) * 100) / 100;
        cfg.thirdDistance = rounded;
        distanceLabel.textContent = `Camera distance: ${rounded.toFixed(2)}`;
        distanceSlider.value = String(rounded);
        if (fromSlider) distanceNumber.value = rounded.toFixed(2);
        save();
      }

      distanceSlider.oninput = () =>
        setThirdDistance(Number(distanceSlider.value), true);
      distanceNumber.oninput = () => {
        if (distanceNumber.value !== '') {
          setThirdDistance(Number(distanceNumber.value), false);
        }
      };
      distanceNumber.onblur = () => {
        distanceNumber.value = cfg.thirdDistance.toFixed(2);
      };
      distanceRow.append(distanceLabel, distanceSlider);
      exactRow.append(distanceNumber);
      third.append(distanceRow, exactRow);

    } else if (cfg.tab === 'Misc') {
      hitsoundControls();

      const utility = section('Utility', 'World and first-person quality-of-life controls.');
      check(utility, 'Fullbright', 'fullbright');
      aaRange(utility, 'Fullbright strength', 'fullbrightStrength', 100, 250, 5, '%');
      check(utility, 'Remove Flash', 'removeFlash');
      check(utility, 'Remove Smoke', 'noSmoke');
      check(utility, 'Hide Scope Overlay', 'noScopeOverlay');
      check(utility, 'Hide Viewmodel', 'hideViewmodel');
      check(utility, 'No Hitbox', 'noHitbox');
      utility.append(elem('p','note',
        'Empties your own collision capsules. Locally simulated shooters only ' +
        '(bots in practice): a shot that reaches you is simulated on the other ' +
        'client and checked by the server, so this cannot make you unhittable ' +
        'to real players.'));

      const session=section('Session / Interface','Local session statistics and presentation controls.');
      check(session, 'Session Kill Counter', 'killCounter');
      check(session, 'Session Damage Counter', 'damageCounter');
      aaSelect(session,'Statistics reset','sessionStatsScope',[
        ['page','Page session'],['match','New match'],['round','Every round']
      ]);
      check(session, 'Hide Native HUD', 'hideNativeHud');
      check(session, 'Remove Blood Effects', 'noBlood');
      check(session, 'Auto Inspect After Kill', 'autoInspectKill');

      const info=section('Information HUD','Optional local utility readouts.');
      check(info,'Clock HUD','clockHud');
      check(info,'FPS HUD','fpsHud');
      check(info,'Coordinates HUD','coordinatesHud');
      check(info,'Bomb Timer HUD','bombTimerHud');
      check(info,'Plant / Defuse Progress HUD','objectiveProgressHud');

      const economy=section('Bomb / Economy','Native-safe objective and buy helpers.');
      check(economy,'Fast Plant','fastPlant');
      check(economy,'Fast Defuse','fastDefuse');
      check(economy,'Infinite Buy Money','infiniteMoney');
      check(economy,'Buy Anywhere','buyAnywhere');
      check(economy,'Buy Anytime','buyAnytime');
      check(economy,'Periodic Lag Spikes','lagSpike');
      aaRange(economy,'Spike duration','lagSpikeDuration',100,5000,100,' ms');
      aaRange(economy,'Spike interval','lagSpikeInterval',500,20000,250,' ms');
      check(economy,'Round Start Lag Spike','lagSpikeRoundStart');
      aaRange(economy,'Round spike duration','lagSpikeRoundDuration',100,5000,100,' ms');
      check(economy,'Infinite Shop Credits','infiniteCredits');
      check(economy,'Economy HUD','economyHud');
      check(economy,'Auto-Buy On Round Start','autoBuyEnabled');
      aaSelect(economy,'Auto-Buy preset','autoBuyPreset',[
        ['off','Off'],['full','Full rifle + pistol'],['rifle','Rifle'],['smg','SMG'],
        ['sniper','Sniper (AWP)'],['pistol','Pistol only'],['armor','Armor only']
      ]);
      check(economy,'Auto-Buy armor + helmet','autoBuyArmor');
      check(economy,'Auto-Buy defuse kit (CT)','autoBuyKit');
      check(economy,'Auto-Buy grenades','autoBuyGrenades');
      aaRange(economy,'Flashbangs','autoBuyFlash',0,4,1,'');
      aaRange(economy,'HE grenades','autoBuyHE',0,4,1,'');
      aaRange(economy,'Smoke grenades','autoBuySmoke',0,4,1,'');

      const dev=section('Developer Console','Unofficial local console. Opens with ~ (backquote).');
      check(dev,'Turn on console (unofficial)','consoleEnabled');
      dev.append(elem('p','note',
        'Commands: help, clear, noclip, god, speed, tp, pos, map, credits, '+
        'thirdperson, esp, fov, bloom, grade, motionblur, give, buy, heal, close.'));

    } else if (cfg.tab === 'Skins') {
      const finishOptions=configEnums.skinProfileFinish.map(id=>[id,
        id==='native'?'Native texture':id==='custom'?'Custom image':titlecase(id)]);
      // ---- SKIN CHANGER (rewritten) ----
      const sc=section('Skin Changer',
        'Give every weapon its own skin, wear and seed. Reads the game\'s own live skin catalogue.');
      check(sc,'Enable Skin Changer','skinChangerNew');
      const reloadCat=elem('button','action','Reload skin catalogue');
      reloadCat.onclick=()=>{skinCatalogueLoad(true);renderPage();};
      sc.append(reloadCat);
      if (skinCatalogue.loading) sc.append(elem('p','note','Loading skin catalogue...'));
      else if (skinCatalogue.error) {
        sc.append(elem('p','note','Catalogue failed: '+skinCatalogue.error));
        sc.append(elem('p','note','Press "Reload skin catalogue" to try again.'));
      } else if (!skinCatalogue.loaded) {
        // Not fetched yet: skinCatalogueBuild repaints once it lands.
        sc.append(elem('p','note','Skin catalogue not loaded yet - reloading.'));
      }
      // Kick off the read the first time the tab is opened. The section is
      // rebuilt by skinCatalogueBuild when the fetch resolves, so the picker
      // appears without leaving the tab.
      if (!skinCatalogue.loaded && !skinCatalogue.loading) {
        skinCatalogueLoad(false);
      }
const skinSlots=skinPickerSlots();
      if (skinSlots.length) {
        // Overrides are applied to the weapon the player is actually holding,
        // so the picker opens on that weapon. Without this the user can sit in
        // the menu configuring the AK while the game reports a knife in hand
        // and conclude nothing happened.
        const holding=skinSlotLabel(normalizeSkinWeapon(window.game?.weapons?.current));
        if (holding) sc.append(elem('p','note','Currently holding: '+holding+
          '  (skins apply to the weapon in your hands)'));
        if (!cfg.skinSlotNew||!skinSlots.some(([s])=>s===cfg.skinSlotNew)) {
          cfg.skinSlotNew=skinSlots[0][0];save();
        }
        // Per-slot picks are staged, never applied implicitly: the Weapon
        // dropdown rebuilds only the controls below it, so switching weapons
        // must not throw away what was chosen for another slot.
        aaSelect(sc,'Weapon','skinSlotNew',
          skinSlots.map(([s,list])=>[s,skinSlotLabel(s)+' ('+list.length+')']));
        // Rebuild the per-slot controls instead of the whole page.
        const panel=elem('div');
        const buildPanel=()=>{
          panel.textContent='';
          const slot=cfg.skinSlotNew;
          const options=skinSlots.find(([s])=>s===slot)?.[1]||[];
          const stage=skinPending[slot]||
            (skinPending[slot]={id:'',wear:0,seed:0});
          const applied=cfg.skinProfiles?.[slot];
          const pickRow=elem('div','field');
          const pick=elem('select');
          const noneOption=elem('option','','None (keep game skin)');
          noneOption.value='';
          pick.append(noneOption);
          for (const skin of options) {
            const o=elem('option','',skin.label+'  ('+skin.id+')');
            o.value=skin.id;pick.append(o);
          }
          pick.value=stage.id||'';
          pick.onchange=()=>{stage.id=pick.value;buildPanel();};
          pickRow.append(elem('span','','Skin'),pick);
          panel.append(pickRow);
          const wearRow=elem('label','field');
          const wearLabel=elem('span','','Float: '+Number(stage.wear).toFixed(3));
          const wear=elem('input');
          Object.assign(wear,{type:'range',min:'0',max:'1',step:'0.001',
            value:String(stage.wear)});
          wear.style.width='150px';
          wear.oninput=()=>{
            stage.wear=Math.max(0,Math.min(1,Number(wear.value)||0));
            wearLabel.textContent='Float: '+Number(stage.wear).toFixed(3);
          };
          wearRow.append(wearLabel,wear);
          panel.append(wearRow);
          const seedRow=elem('label','field');
          const seedLabel=elem('span','','Pattern seed: '+stage.seed);
          const seed=elem('input');
          Object.assign(seed,{type:'number',min:'0',max:'9999',
            value:String(stage.seed)});
          seed.oninput=()=>{
            stage.seed=Math.max(0,Number(seed.value)||0);
            seedLabel.textContent='Pattern seed: '+stage.seed;
          };
          seedRow.append(seedLabel,seed);
          panel.append(seedRow);
          const stagedSkin=options.find(s=>s.id===stage.id);
          const lo=stagedSkin?stagedSkin.wmin:0, hi=stagedSkin?stagedSkin.wmax:1;
          panel.append(elem('p','note','Float range for this skin: '+lo+' to '+hi));
          const applyRow=elem('div','field');
          const applySkin=elem('button','action','Apply Skin');
          applySkin.onclick=()=>{
            const profiles={...(cfg.skinProfiles||{})};
            if (stage.id) {
              profiles[slot]={id:stage.id,wear:stage.wear,seed:stage.seed};
            } else {
              delete profiles[slot];
            }
            cfg.skinProfiles=profiles;
            cfg.skinChangerNew=true;
            save();buildPanel();
            refreshSkinChanger(window.game||{});
          };
          applyRow.append(applySkin);
          panel.append(applyRow);
          panel.append(elem('p','note',applied?
            'Applied: '+applied.id+'  float '+Number(applied.wear||0).toFixed(3)+
            '  seed '+(applied.seed||0):
            'Nothing applied for this weapon yet.'));
          // Lives in the panel so Apply/Clear refresh it without a full repaint.
          const configured=Object.keys(cfg.skinProfiles||{}).length;
          panel.append(elem('p','note',configured+' weapon'+(configured===1?'':'s')+
            ' overridden. Overrides apply to your own view; other players see the game skin.'));
        };
        buildPanel();
        // Rebuild only these controls when the weapon changes.
        const weaponRow=sc.lastElementChild;
        const weaponSelect=weaponRow&&weaponRow.querySelector('select');
        if (weaponSelect) {
          weaponSelect.onchange=()=>{
            cfg.skinSlotNew=weaponSelect.value;save();
            buildPanel();
          };
        }
        sc.append(panel);
        const clearAll=elem('button','action','Clear all skin overrides');
        clearAll.onclick=()=>{
          cfg.skinProfiles={};
          for (const key of Object.keys(skinPending)) {
            skinPending[key]={id:'',wear:0,seed:0};
          }
          save();buildPanel();
        };
        sc.append(clearAll);
      }

      // ---- OLD SKIN CHANGER ----
      const studio=section('Old Skin Changer','The previous editor: global paint mode, knife and glove models, texture finishes.');
      check(studio,'Enable Old Skin Changer','skinChanger');
      const detected=normalizeSkinWeapon(window.game?.weapons?.current)||'none';
      studio.append(elem('p','note','Detected weapon: '+titlecase(detected)));
      check(studio,'Random Knife After Kill','skinRandomKnife');
      check(studio,'Random Gloves After Kill','skinRandomGloves');
      check(studio,'Random Finish After Kill','skinRandomFinish');
      const reroll=elem('button','action','Reroll Now');
      reroll.onclick=()=>{rerollRuntimeSkins();refreshSkinChanger(window.game||{});refreshContext();};
      studio.append(reroll);

      const models=section('Models','Choose local knife and glove models independently.');
      aaSelect(models,'Knife model','skinKnifeModel',[
        ['native','Native equipped'],['default','Team default'],
        ...SKIN_KNIFE_MODELS.map(id=>[id,titlecase(id.replace(/^knife_/,''))])
      ]);
      aaSelect(models,'Glove model','skinGloveModel',[
        ['native','Native equipped'],['default','Team default'],
        ...SKIN_GLOVE_MODELS.map(id=>[id,titlecase(id)])
      ]);
      check(models,'Bare Hands','skinBareHands');
      aaSelect(models,'Native paint mode','skinCurrentMode',[
        ['native','Keep native paint'],['default','Remove native paint']
      ]);

      const editor=section('Finish Editor','Select a target, finish, and optional custom image.');
      aaSelect(editor,'Edit target','skinEditorTarget',[
        ['knife','Knife'],['global','All firearms'],['profile','Weapon profile']
      ],true);
      const target=cfg.skinEditorTarget;
      if(target==='profile'){
        check(editor,'Use Per-Weapon Profiles','skinPerWeaponTextures');
        aaSelect(editor,'Profile weapon','skinProfileWeapon',
          SKIN_FIREARM_IDS.map(id=>[id,weaponNames[id]||titlecase(id)]),true);
      }
      const finishKey=target==='knife'?'skinKnifeFinish':
        target==='global'?'skinWeaponFinish':'skinProfileFinish';
      aaSelect(editor,'Finish',finishKey,finishOptions,true);
      const finish=cfg[finishKey];
      if(finish==='custom'){
        const urlKey=target==='knife'?'skinKnifeTextureUrl':
          target==='global'?'skinWeaponTextureUrl':'skinProfileUrl';
        textField(editor,'Direct image URL',urlKey,'https://.../texture.png');
        const profileAsset=uploadedWeaponProfileImages.get(cfg.skinProfileWeapon);
        const loadedName=target==='knife'?uploadedKnifeTextureName:
          target==='global'?uploadedWeaponTextureName:profileAsset?.name||'';
        const picker=elem('input');picker.type='file';picker.accept='image/png,image/jpeg,image/webp';picker.hidden=true;
        const upload=elem('button','action','Upload Local Image');
        const clear=elem('button','action','Clear Local Image');
        const status=elem('p','note',loadedName?'Loaded: '+loadedName:'No local image loaded.');
        const kind=target==='knife'?'knife':target==='global'?'weapon':
          'weapon:'+cfg.skinProfileWeapon;
        upload.onclick=()=>picker.click();
        clear.onclick=()=>{
          if(target==='knife'){uploadedKnifeTextureImage=null;uploadedKnifeTextureName='';}
          else if(target==='global'){uploadedWeaponTextureImage=null;uploadedWeaponTextureName='';}
          else uploadedWeaponProfileImages.delete(cfg.skinProfileWeapon);
          knifeTextureVersion++;status.textContent='No local image loaded.';
        };
        picker.onchange=async()=>{const file=picker.files?.[0];if(!file)return;
          try{await loadTextureFile(file,kind);status.textContent='Loaded: '+file.name;}
          catch(error){status.textContent='Upload failed: '+error.message;}
          finally{picker.value='';}};
        editor.append(upload,clear,picker,status);
      }
      if(target==='profile'){
        const saveProfile=elem('button','action','Save Profile');
        saveProfile.onclick=()=>{const id=normalizeSkinWeapon(cfg.skinProfileWeapon);
          cfg.skinWeaponProfiles={...(cfg.skinWeaponProfiles||{}),
            [id]:{finish:cfg.skinProfileFinish,url:cfg.skinProfileUrl}};
          cfg.skinPerWeaponTextures=true;save();renderPage();};
        const clearProfile=elem('button','action','Delete Profile');
        clearProfile.onclick=()=>{const id=normalizeSkinWeapon(cfg.skinProfileWeapon);
          const profiles={...(cfg.skinWeaponProfiles||{})};delete profiles[id];
          cfg.skinWeaponProfiles=profiles;uploadedWeaponProfileImages.delete(id);
          save();renderPage();};
        editor.append(saveProfile,clearProfile);
        const summary=Object.entries(cfg.skinWeaponProfiles||{}).map(([id,data])=>
          (weaponNames[id]||titlecase(id))+': '+titlecase(data.finish||'native'));
        editor.append(elem('p','note',summary.length?'Profiles: '+summary.join(' | '):
          'No weapon profiles saved.'));
      }

      const textureTransform=section('Texture Transform','Adjust UV placement for every image finish.');
      aaRange(textureTransform,'Repeat X','skinTextureRepeatX',.1,5,.1,'x');
      aaRange(textureTransform,'Repeat Y','skinTextureRepeatY',.1,5,.1,'x');
      aaRange(textureTransform,'Offset X','skinTextureOffsetX',-1,1,.05,'');
      aaRange(textureTransform,'Offset Y','skinTextureOffsetY',-1,1,.05,'');
      aaRange(textureTransform,'Rotation','skinTextureRotation',-180,180,5,' deg');
      check(textureTransform,'Flip Texture Vertically','skinTextureFlipY');
      check(textureTransform,'Animated Texture Scroll','skinTextureScroll');
      aaRange(textureTransform,'Scroll speed X','skinScrollSpeedX',-2,2,.05,'');
      aaRange(textureTransform,'Scroll speed Y','skinScrollSpeedY',-2,2,.05,'');

      const material=section('Finish Material','Tune physically based surface response and glow.');
      check(material,'Override PBR Material','skinPbrOverride');
      aaRange(material,'Roughness','skinRoughness',0,100,1,'%');
      aaRange(material,'Metalness','skinMetalness',0,100,1,'%');
      check(material,'Emissive Finish Glow','skinFinishGlow');
      aaRange(material,'Glow strength','skinGlowStrength',0,300,5,'%');

      const advanced=section('Reset / Advanced','Clear generated finishes without touching native inventory data.');
      const resetSkins=elem('button','action','Reset Skin Overrides');
      resetSkins.onclick=()=>{
        cfg.skinCurrentMode='native';cfg.skinKnifeModel='native';
        cfg.skinGloveModel='native';cfg.skinRandomKnife=false;
        cfg.skinRandomGloves=false;cfg.skinRandomFinish=false;cfg.skinBareHands=false;
        cfg.skinKnifeFinish='native';cfg.skinKnifeTextureUrl='';
        cfg.skinWeaponFinish='native';cfg.skinWeaponTextureUrl='';
        cfg.skinWeaponProfiles={};cfg.skinPerWeaponTextures=false;
        cfg.skinEditorTarget='knife';
        cfg.skinProfileWeapon='awp';cfg.skinProfileFinish='fade';cfg.skinProfileUrl='';
        cfg.skinTextureRepeatX=1;cfg.skinTextureRepeatY=1;
        cfg.skinTextureOffsetX=0;cfg.skinTextureOffsetY=0;
        cfg.skinTextureRotation=0;cfg.skinTextureFlipY=false;
        cfg.skinTextureScroll=false;cfg.skinScrollSpeedX=.2;cfg.skinScrollSpeedY=0;
        cfg.skinPbrOverride=false;cfg.skinRoughness=50;cfg.skinMetalness=25;
        cfg.skinFinishGlow=false;cfg.skinGlowStrength=100;
        uploadedKnifeTextureImage=null;uploadedKnifeTextureName='';
        uploadedWeaponTextureImage=null;uploadedWeaponTextureName='';
        uploadedWeaponProfileImages.clear();knifeTextureVersion++;
        save();renderPage();
      };
      advanced.append(resetSkins,elem('p','note',
        'All overrides are local. Uploaded images take priority over direct URLs and are session-only.'));

      const mdc=section('Model / Agent Changer',
        'Replace the rendered character with any .glb / .gltf. The engine keeps its own rig, so hitboxes, aim and your equipped weapon stay intact.');
      check(mdc,'Enable Model Changer','modelChanger');
      aaSelect(mdc,'Who wears it','modelChangerScope',[
        ['self','Only me'],['team','My team'],['enemies','Enemies'],['all','Everyone']
      ],true);
      aaRange(mdc,'Stand height','modelChangerHeight',.8,2.4,.01,' m');
      aaRange(mdc,'Extra scale','modelChangerScale',.25,3,.05,'x');
      aaRange(mdc,'Height offset','modelChangerOffset',-.5,.5,.01,' m');
      check(mdc,'Play model animations','modelChangerAnim');
      check(mdc,'Keep my body visible (first person)','modelChangerForce');
      check(mdc,'Show marker where model goes','modelChangerMarker');
      check(mdc,'Show my model in first person','modelChangerFirstPerson');
      mdc.append(elem('p','note',
        'Your own body is normally invisible in first person; leaving this off keeps the model from filling the camera. It always shows in third person.'));

      for (const entry of MODEL_LIBRARY) {
        const button=elem('button','action','Load '+entry.name);
        button.onclick=()=>{
          cfg.modelChangerUrl=entry.url;
          modelChangerLoad(entry.url);
          refreshContext();
        };
        mdc.append(button);
      }

      textField(mdc,'Direct .glb URL','modelChangerUrl','https://.../model.glb');
      const urlRow=elem('div','field');
      const loadUrl=elem('button','action','Load URL');
      loadUrl.onclick=()=>{modelChangerLoad(cfg.modelChangerUrl);refreshContext();};
      const clearUrl=elem('button','action','Reset Model');
      clearUrl.onclick=()=>{
        cfg.modelChangerUrl='';cfg.modelChangerName='';
        modelChangerClear();modelChanger.gltf=null;modelChanger.url='';
        save();refreshContext();
      };
      urlRow.append(loadUrl,clearUrl);
      mdc.append(urlRow);

      const picker=elem('input');
      picker.type='file';
      picker.accept='.glb,.gltf,.vrm,model/gltf-binary,model/gltf+json';
      picker.hidden=true;
      const fileButton=elem('button','action','Load Model From File (.glb / .vrm)');
      fileButton.onclick=()=>picker.click();
      mdc.append(fileButton);
      picker.onchange=()=>{
        const file=picker.files?.[0];
        if(!file)return;
        try{
          const url=URL.createObjectURL(file);
          cfg.modelChangerName=file.name;
          cfg.modelChanger=true;
          modelChangerLoad(url,file.name);
          cfg.modelChangerUrl='';
          save();refreshContext();
        }catch(error){ console.warn('[AMNESIS Model Changer]',error); }
      };

      const mdcStatus=elem('p','note');
      const mdcDebug=elem('p','note');
      const mdcRefresh=()=>{
        if(modelChanger.loading) { mdcStatus.textContent='Loading model...'; return; }
        if(modelChanger.error) { mdcStatus.textContent='Failed: '+modelChanger.error; return; }
        if(!modelChanger.gltf) { mdcStatus.textContent='No model loaded. Load a built-in, paste a URL, or open a .glb file.'; return; }
        const d=modelChanger.debug||{};
        mdcStatus.textContent='Loaded: '+(modelChanger.name||cfg.modelChangerName||'custom model')+
          ' ('+(modelChanger.gltf.animations?.length||0)+' clips, applied to '+
          modelChanger.applied.size+' character'+(modelChanger.applied.size===1?'':'s')+')';
        mdcDebug.textContent='Match: '+(d.state||'?')+(d.alive?' (alive)':' (not spawned)')+
          ' | scope: '+(d.scope||'?')+
          ' | Agents seen: '+(d.seen??'-')+
          ' | with rig: '+(d.withModel??'-')+
          ' | hidden roots: '+(d.rootHidden??'-')+
          ' | detached roots: '+(d.detached??'-')+
          ' | my agent found: '+(d.mine?'yes':'no')+
          ' | applied: '+(d.applied??0)+
          ' | fit: '+(modelChanger.fit?.raw?modelChanger.fit.raw.join('x')+'m -> '+
            modelChanger.fit.height+'m':'-')+
          ' | three: '+(modelChanger.three?'ready':'missing');
      };
      const mdcTimer=setInterval(()=>{
        if(!mdcStatus.isConnected){clearInterval(mdcTimer);return;}
        mdcRefresh();
      },500);
      mdc.append(mdcStatus);
      mdc.append(mdcDebug);
      mdc.append(elem('p','note',
        'For Hatsune Miku: no CORS-friendly public Miku .glb exists (Miku ships as PMX/PMD or on Sketchfab), so load your own file - Sketchfab "glTF (binary)" download, a VRoid .vrm, or a converted PMX - via Load Model From File. URLs only work from CORS-friendly hosts (threejs.org, raw.githubusercontent.com, jsdelivr, esm.sh).'));
      mdc.append(elem('p','note',
        'Models need their own rig; a rig-less model still renders but will not animate.'));

    } else if (cfg.tab === 'Fun') {
      const emotes=section('Emotes / Avatar','Third-person action loops and character mutations.');
      check(emotes,'Loop Emote','funEmoteLoop');
      aaSelect(emotes,'Emote action','funEmote',[
        ['flashed','Flashed Panic'],['flashed_crouch','Crouched Panic'],
        ['knife_swing','Knife Dance'],['knife_stab','Knife Stab'],
        ['throw_underhand','Underhand Throw'],['throw_overhand','Overhand Throw'],
        ['plant_crouch','Plant Pose'],['death_chest_a','Dramatic Fall'],
        ['death_gut_a','Gut Fall'],['breathing','Breathing']
      ]);
      aaRange(emotes,'Loop duration','funEmoteDuration',.5,10,.5,' s');
      const playEmote=elem('button','action','Play Emote Now');
      playEmote.onclick=()=>{funState.emoteNext=0;cfg.funEmoteLoop=true;save();};
      const stopEmote=elem('button','action','Stop Emote');
      stopEmote.onclick=()=>{cfg.funEmoteLoop=false;funState.emoteNext=0;
        tp.agent?.loco?.stopAction?.();save();};
      emotes.append(playEmote,stopEmote);
      check(emotes,'Spin Character','funSpinCharacter');
      aaRange(emotes,'Spin speed','funSpinSpeed',-720,720,10,' deg/s');
      check(emotes,'Big Head','funBigHead');
      aaRange(emotes,'Head scale','funHeadScale',.5,5,.1,'x');
      check(emotes,'Giant / Tiny Body','funGiantBody');
      aaRange(emotes,'Body scale','funBodyScale',.3,4,.1,'x');
      check(emotes,'Enemy Big Heads','funEnemyBigHeads');
      aaRange(emotes,'Enemy head scale','funEnemyHeadScale',.5,5,.1,'x');
      check(emotes,'Enemy Body Scaling','funEnemyBodyScale');
      aaRange(emotes,'Enemy body scale','funEnemyScale',.3,4,.1,'x');
      emotes.append(elem('p','note','Emotes and local body mutations require Third Person.'));

      const aura=section('Aura Farm / Enemy Toys','Local bot-only aura and movement experiments.');
      check(aura,'Freeze Enemies','funFreezeEnemies');
      check(aura,'Enemy Magnet Aura','funMagnetAura');
      aaRange(aura,'Magnet strength','funMagnetStrength',1,30,1,'');
      check(aura,'Orbit Enemies','funOrbitEnemies');
      aaRange(aura,'Orbit radius','funOrbitRadius',1,15,.5,' m');
      aaRange(aura,'Orbit speed','funOrbitSpeed',-360,360,10,' deg/s');
      check(aura,'Bouncing Enemies','funEnemyBounce');
      aaRange(aura,'Bounce power','funEnemyBouncePower',2,20,1,'');
      aaRange(aura,'Bounce interval','funEnemyBounceInterval',200,3000,50,' ms');
      const launch=elem('button','action','Launch Every Enemy');
      launch.onclick=()=>{funLaunchRequested=true;};aura.append(launch);
      check(aura,'Knife Aura','funKnifeAura');
      aaRange(aura,'Knife aura range','funKnifeAuraRange',1,3,.1,' m');
      check(aura,'Heavy Knife Aura','funKnifeHeavy');
      check(aura,'Damage Farm Aura','funDamageAura');
      aaRange(aura,'Damage aura range','funDamageAuraRange',1,50,1,' m');
      aaRange(aura,'Aura damage','funDamageAuraDamage',1,500,5,'');
      aaRange(aura,'Aura interval','funDamageAuraRate',50,2000,50,' ms');

      const flat=section('AMNESIS Custom Maps','Generated maps and uploaded JSON platform maps.');
      check(flat,'Enable Custom Map','funFlatWorld');
      aaSelect(flat,'Map preset','funMapPreset',[
        ['flat','Infinite Flat Plate'],['arena','Arena'],['sky','Sky Islands'],
        ['parkour','Parkour Run'],['pillars','Pillar Grid'],['custom','Uploaded JSON Map']
      ],true);
      aaRange(flat,'Ground height','funFlatGroundY',-50,100,.5,' m');
      aaRange(flat,'Visual plate size','funFlatPlateSize',100,1000,25,' m');
      colorField(flat,'Plate color','funFlatPlateColor');
      if (cfg.funMapPreset==='custom') {
        const mapPicker=elem('input');mapPicker.type='file';mapPicker.accept='.json,application/json';mapPicker.hidden=true;
        const uploadMap=elem('button','action','Upload Map JSON');
        const mapNotice=elem('p','note',uploadedCustomMapName?
          'Loaded: '+uploadedCustomMapName:'No custom map uploaded.');
        uploadMap.onclick=()=>mapPicker.click();
        mapPicker.onchange=async()=>{const file=mapPicker.files?.[0];if(!file)return;
          try{const map=await loadCustomMapFile(file);mapNotice.textContent=
            'Loaded '+map.name+' ('+map.platforms.length+' platforms).';}
          catch(error){mapNotice.textContent='Map import failed: '+error.message;}
          finally{mapPicker.value='';}};
        flat.append(uploadMap,mapPicker,mapNotice);
        flat.append(elem('p','note',
          'JSON: {name, floorY, spawn:{x,y,z}, platforms:[{x,y,z,width,depth,height,color}]}'));
      }
      const teleportPlate=elem('button','action','Teleport to Plate');
      teleportPlate.onclick=()=>{const p=window.game?.player;if(!p)return;
        const spawn=flatWorldState.spawn||{x:p.x,y:Number(cfg.funFlatGroundY)+2,z:p.z};
        p.x=spawn.x;p.y=spawn.y;p.z=spawn.z;p.vx=p.vy=p.vz=0;p.onGround=false;};
      flat.append(teleportPlate);

      const gunLab=section('Gun Lab','Create independent modifiers for each firearm.');
      check(gunLab,'Enable Gun Modifiers','gunModifierEnabled');
      aaSelect(gunLab,'Weapon','gunEditorWeapon',
        SKIN_FIREARM_IDS.map(id=>[id,weaponNames[id]||titlecase(id)]));
      aaRange(gunLab,'Viewmodel X','gunEditorX',-5,5,.05,'');
      aaRange(gunLab,'Viewmodel Y','gunEditorY',-5,5,.05,'');
      aaRange(gunLab,'Viewmodel Z','gunEditorZ',-5,5,.05,'');
      aaRange(gunLab,'Damage','gunEditorDamage',0,1000,10,'%');
      aaRange(gunLab,'Spread','gunEditorSpread',0,500,5,'%');
      aaRange(gunLab,'Recoil','gunEditorRecoil',0,500,5,'%');
      aaRange(gunLab,'Fire rate','gunEditorFireRate',10,1000,10,'%');
      aaRange(gunLab,'Penetration','gunEditorPenetration',0,1000,10,'%');
      const loadGun=elem('button','action','Load Selected Profile');
      loadGun.onclick=()=>{const profile=cfg.gunModifierProfiles?.[cfg.gunEditorWeapon];
        if(!profile)return;cfg.gunEditorX=profile.x??0;cfg.gunEditorY=profile.y??0;
        cfg.gunEditorZ=profile.z??0;cfg.gunEditorDamage=profile.damage??100;
        cfg.gunEditorSpread=profile.spread??100;cfg.gunEditorRecoil=profile.recoil??100;
        cfg.gunEditorFireRate=profile.fireRate??100;
        cfg.gunEditorPenetration=profile.penetration??100;save();renderPage();};
      const saveGun=elem('button','action','Save Gun Profile');
      saveGun.onclick=()=>{
        cfg.gunModifierProfiles={...(cfg.gunModifierProfiles||{}),
          [cfg.gunEditorWeapon]:{x:cfg.gunEditorX,y:cfg.gunEditorY,z:cfg.gunEditorZ,
            damage:cfg.gunEditorDamage,spread:cfg.gunEditorSpread,
            recoil:cfg.gunEditorRecoil,fireRate:cfg.gunEditorFireRate,
            penetration:cfg.gunEditorPenetration}};
        save();renderPage();
      };
      const clearGun=elem('button','action','Clear Gun Profile');
      clearGun.onclick=()=>{const profiles={...(cfg.gunModifierProfiles||{})};
        delete profiles[cfg.gunEditorWeapon];cfg.gunModifierProfiles=profiles;
        save();renderPage();};
      gunLab.append(loadGun,saveGun,clearGun);
      const gunProfiles=Object.entries(cfg.gunModifierProfiles||{}).map(([id,data])=>
        (weaponNames[id]||titlecase(id))+': '+(data.damage||100)+'% dmg / '+
        (data.spread||100)+'% spread');
      gunLab.append(elem('p','note',gunProfiles.length?
        'Saved: '+gunProfiles.join(' | '):'No gun modifier profiles saved.'));

      const chaos=section('Camera / Chaos','Visual chaos and celebration effects.');
      check(chaos,'FOV Pulse','funFovPulse');
      aaRange(chaos,'FOV pulse amount','funFovAmount',1,60,1,' deg');
      aaRange(chaos,'FOV pulse speed','funFovSpeed',.2,10,.2,' Hz');
      check(chaos,'Camera Shake','funCameraShake');
      aaRange(chaos,'Shake intensity','funShakeIntensity',0,16,.5,'');
      const shake=elem('button','action','Shake Camera Now');
      shake.onclick=()=>{funShakeRequested=true;};chaos.append(shake);
      check(chaos,'Disco Lights','funDisco');
      check(chaos,'Confetti Aura','funConfettiAura');
      const confetti=elem('button','action','Confetti Explosion');
      confetti.onclick=()=>{funConfettiRequested=true;};chaos.append(confetti);
      check(chaos,'Kill Confetti','funKillConfetti');
      check(chaos,'World Hue Cycle','funHueCycle');
      aaRange(chaos,'Hue cycle speed','funHueSpeed',10,360,10,' deg/s');

    } else if (cfg.tab === 'AC BYPASS') {
      const core = section('Bypass Core',
        'Master layer for client-side anti-cheat evasion. Individual modules below can also run alone.');
      check(core, 'Enable AC Bypass', 'acBypass');
      core.append(elem('p', 'note',
        'Hooks install at document-start as native functions. Toggles apply instantly.'));

      // The whole cheat depends on seeing the real game object, which the
      // live bundle only publishes when the loader is evaluated before the
      // bundle. Surface that here so a late injection is obvious instead of
      // silently looking like "nothing works".
      const link = elem('p', 'note');
      const linkTimer = setInterval(() => {
        if (!link.isConnected) { clearInterval(linkTimer); return; }
        const g = window.game;
        const attached = !!(g && typeof g.allEntities === 'function');
        let extra = '';
        if (attached) {
          const online = g.online;
          const parts = [];
          if (online?.pellet?.__amnesisOnlineRage) parts.push('pellet:yes');
          if (online?.shotDone?.__amnesisOnlineRageShot) parts.push('shot:yes');
          if (online?._in?.__amnesisAc) parts.push('kick:yes');
          if (g.fireBullet?.__clutcherSilentAim) parts.push('fire:yes');
          extra = parts.length ? ' | ' + parts.join(' ') : ' | not in a match yet';
        }
        link.textContent = (attached ? 'Game link: attached' : 'Game link: NOT ATTACHED' +
          ' - reload with the AMNESIS Loader (document-start) or install AMNESIS directly') + extra;
        link.style.color = attached ? '' : '#ff3b4a';
      }, 1000);
      core.append(link);

      const esp = section('ESP Protection',
        'Keep the overlay invisible to screenshots, canvas mirrors, and DOM scans.');
      check(esp, 'ESP Bypass', 'acEspBypass');
      check(esp, 'Screenshot Guard', 'acScreenshotGuard');
      check(esp, 'DOM Cloak', 'acDomCloak');

      const kick = section('Kick / Ban Protection',
        'Drop incoming kick, ban, and anticheat violation packets before the game reads them.');
      check(kick, 'Kick Bypass', 'acKickBypass');
      check(kick, 'Block Forced Disconnect', 'acCloseGuard');
      textField(kick, 'Packet pattern', 'acKickPattern', 'kick|ban|disconnect');
      const status = elem('p', 'note');
      const refresh = () => {
        status.textContent =
          'Blocked: ' + acStats.kicks + ' kick packets, ' +
          acStats.closes + ' disconnect calls, ' +
          acStats.captures + ' canvas captures.' +
          (acStats.last ? ' Last: ' + acStats.last : '');
      };
      const buttons = elem('div', 'field');
      const refreshButton = elem('button', 'action', 'Refresh stats');
      refreshButton.onclick = refresh;
      const resetButton = elem('button', 'action', 'Reset counters');
      resetButton.onclick = () => {
        acStats.kicks = 0; acStats.closes = 0; acStats.captures = 0; acStats.last = '';
        refresh();
      };
      buttons.append(refreshButton, resetButton);
      kick.append(status, buttons);
      refresh();
      const statsTimer = setInterval(() => {
        if (!status.isConnected) { clearInterval(statsTimer); return; }
        refresh();
      }, 1000);

      const evasion = section('Detection Evasion',
        'Mask injected functions and clean outgoing packets before they leave the client.');
      check(evasion, 'Anti-Tamper', 'acAntiTamper');
      check(evasion, 'Packet Sanitizer', 'acPacketSanitizer');

    } else if (cfg.tab === 'Settings') {
      configControls();
      const s = section('Appearance', 'Configure the menu.');

      const compact = elem('label', 'field');
      compact.append(document.createTextNode('Compact window'));

      const cb = elem('input');
      cb.type = 'checkbox';
      cb.checked = cfg.compact;

      cb.onchange = () => {
        cfg.compact = cb.checked;
        box.classList.toggle('compact', cfg.compact);
        position();
        save();
      };

      compact.append(cb);
      s.append(compact);
      check(s,'Blurred Interface','uiBlur');
      check(s,'Interface Animations','uiAnimations');
      check(s,'Transparent Interface','uiTransparency');
      aaRange(s,'Interface opacity','uiOpacity',40,100,1,'%');
      check(s,'Compact Setting Rows','uiCompactRows');
      check(s,'High Contrast Interface','uiHighContrast');
      aaSelect(s,'Settings panel width','uiColumns',[
        ['auto','Automatic'],['1','Compact'],['2','Standard'],['3','Wide']
      ]);
      check(s,'Icon-Only Top Tabs','uiIconTabs');
      check(s,'Performance mode','performanceMode');
      s.append(elem('p','note',
        'Disables all per-frame background modules (skins, world, chams, fun) so the game runs untouched. Aim, ESP and toggles keep working.'));

      const colorRow = elem('div', 'field');
      colorRow.append(elem('span', '', 'Accent color'));

      const dots = elem('div', 'dots');
      const picker = elem('input');
      picker.type = 'color';
      picker.value = cfg.accent;

      const setAccent = color => {
        cfg.accent = color;
        box.style.setProperty('--accent', color);
        picker.value = color;
        dots.querySelectorAll('.dot').forEach(d =>
          d.classList.toggle('on', d.dataset.c === color));
        save();
      };

      ACCENTS.forEach(color => {
        const d = elem('button', 'dot' + (cfg.accent === color ? ' on' : ''));
        d.dataset.c = color;
        d.style.background = color;
        d.title = color;
        d.onclick = () => setAccent(color);
        dots.append(d);
      });

      picker.oninput = () => setAccent(picker.value);

      dots.append(picker);
      colorRow.append(dots);
      s.append(colorRow);

      const reset = elem('button', 'action', 'Reset window position');

      reset.onclick = () => {
        cfg.x = null;
        cfg.y = null;
        position();
        save();
      };

      s.append(reset);

    } else {
      const s = elem('section', 'section');
      const empty = elem('div', 'empty');
      empty.innerHTML = ICONS[cfg.tab] || '';
      empty.append(
        elem('b', '', 'No modules yet'),
        elem('span', '', 'New options will show up here.')
      );
      s.append(empty);
      pageBody.append(s);
    }
    finalizePage();
  }

  function position() {
    const width = Math.min(1180, innerWidth - 20);
    const height = Math.min(cfg.compact ? 500 : 680, innerHeight - 20);

    cfg.x = Math.max(10, Math.min(
      cfg.x ?? (innerWidth - width) / 2,
      innerWidth - width - 10
    ));

    cfg.y = Math.max(10, Math.min(
      cfg.y ?? (innerHeight - height) / 2,
      innerHeight - height - 10
    ));

    box.style.left = cfg.x + 'px';
    box.style.top = cfg.y + 'px';
  }

  function openMenu(show) {
    if (!show && awaitingBind) { awaitingBind = null; refreshBindButtons(); }
    if (!box) return;

    uiOpen = show;
    box.classList.toggle('open', show);

    if (show) {
      lockEl = document.pointerLockElement;
      hadLock = !!lockEl;

      if (hadLock) {
        try { document.exitPointerLock(); } catch {}
      }

      document.body.style.cursor = 'default';
    } else {
      document.body.style.cursor = '';

      if (hadLock) {
        const target = lockEl?.isConnected
          ? lockEl
          : document.querySelector('#game canvas');

        if (target && !document.pointerLockElement) {
          try {
            Promise.resolve(target.requestPointerLock()).catch(() => {});
          } catch {}
        }
      }

      hadLock = false;
      lockEl = null;
    }
  }

  const focused = event => {
    if(!uiOpen)return false;
    const target=event?.composedPath?.()[0];
    return !!(target?.matches?.('input,textarea,select,[contenteditable="true"]')||
      root?.activeElement?.matches?.('input,textarea,select,[contenteditable="true"]'));
  };

  for (const type of ['keydown', 'keyup', 'keypress']) {
    window.addEventListener(type, e => {
      if (focused(e) || consoleTyping()) e.stopImmediatePropagation();
    }, true);
  }

  for (const type of ['keydown', 'keyup']) {
    window.addEventListener(type, e => {
      if (e.code !== 'ShiftRight') return;

      e.preventDefault();
      e.stopImmediatePropagation();

      if (type === 'keydown' && !e.repeat && !focused() && !consoleTyping()) {
        openMenu(!uiOpen);
      }
    }, true);
  }

  function initialize() {
    if (!document.body || document.getElementById('amnesis-gui-host')) return;

    const host = elem('div');
    host.id = 'amnesis-gui-host';
    host.style.cssText =
      'position:fixed;inset:0;pointer-events:none;z-index:2147483647';

    document.documentElement.append(host);
    acGuiHost = host;
    acCloakNode(host);
    root = host.attachShadow({ mode: 'open' });

    root.innerHTML = `
      <style>
        *,*::before,*::after{box-sizing:border-box}
        :host{font:12px Tahoma,"Segoe UI",Arial,sans-serif;color:#dedede}
        button,input,select{font:inherit}

        #window{position:fixed;width:1180px;height:680px;max-width:calc(100vw - 20px);max-height:calc(100vh - 20px);display:none;overflow:hidden;pointer-events:auto;isolation:isolate;--accent:#d52232;--cyan:#24c7e7;--bg0:#06111b;--bg1:#091824;--bg2:#0c2030;--line:#173a4e;--muted:#7890a0;background:var(--bg0);border:1px solid #1f5067;border-radius:2px;box-shadow:0 24px 70px #000d}
        #window::before{content:"";position:absolute;z-index:5;left:0;right:0;top:0;height:1px;background:var(--cyan);pointer-events:none}
        #window.open{display:flex;flex-direction:column;animation:amnesis-open .16s ease-out}
        #window.compact{height:500px}
        #window.ui-blur{background:#101010ed;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
        #window.no-ui-animation,#window.no-ui-animation *{animation:none!important;transition:none!important}
        #window.compact-rows .field{min-height:22px;padding:2px 0}
        #window.high-contrast{background:#050505;border-color:#ff4050}
        #window.high-contrast .section{background:#0b0b0b;border-color:#a82b37}
        #window.high-contrast .field{color:#fff;border-top-color:#3a2023}
        @keyframes amnesis-open{from{opacity:0;transform:translateY(8px) scale(.988)}to{opacity:1;transform:none}}

        #header{height:58px;flex:none;display:grid;grid-template-columns:190px minmax(0,1fr) 142px;align-items:stretch;padding:0;background:#050f19;border-bottom:1px solid #1b4a60;cursor:grab;user-select:none}
        #brand{display:flex;align-items:center;gap:10px;padding:0 14px;border-right:1px solid #17384a}
        #brand .mark{position:relative;width:31px;height:31px;display:block;overflow:hidden;border:1px solid #257e9d;border-radius:50%;background:#07151f;box-shadow:0 0 18px #24c7e733}
        #brand .mark img{display:block;width:100%;height:100%;object-fit:cover}
        #brand div{display:flex;flex-direction:column;gap:2px}
        #brand strong{font:700 14px/1 Tahoma,Arial,sans-serif;letter-spacing:2px;color:#fff}
        #brand small{font:400 8px/1 Consolas,monospace;letter-spacing:1px;color:#607d8e}
        #status{display:flex;align-items:center;justify-content:center;gap:7px;border-left:1px solid #17384a;background:#06131e;color:#7895a6;font:400 9px/1 Consolas,monospace;letter-spacing:.5px}
        #status b{width:6px;height:6px;border-radius:50%;background:var(--cyan);box-shadow:0 0 10px var(--cyan)}

        #body{display:grid;grid-template-columns:176px minmax(0,1fr) 238px;flex:1;min-height:0;background:var(--bg0)}
        #sidebar{min-width:0;height:57px;display:flex;align-items:stretch;overflow-x:auto;background:#050f19}
        #sidebar::before,#sidebar::after{display:none}
        #section-rail{min-width:0;min-height:0;overflow:auto;background:var(--bg1);border-right:1px solid var(--line)}
        .rail-heading{padding:16px 14px 9px;color:#3dbbd8;font:700 9px/1 Consolas,monospace;letter-spacing:1.5px}
        .rail-search{position:sticky;z-index:2;top:0;padding:0 10px 10px;background:var(--bg1)}
        .rail-search input[type=search]{width:100%;max-width:none!important;height:30px!important;margin:0!important;padding:0 9px;border:1px solid #1b536b;background:#06131d;color:#dff7ff}
        #section-list{display:flex;flex-direction:column}
        .section-link{position:relative;width:100%;min-height:40px;display:grid;grid-template-columns:3px minmax(0,1fr);align-items:center;gap:11px;padding:0 13px 0 0;border:0;border-bottom:1px solid #102b3a;background:transparent;color:#7790a0;text-align:left;cursor:pointer}
        .section-link-marker{align-self:stretch;background:transparent}
        .section-link-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .section-link:hover{background:#0c2230;color:#cce1eb}
        .section-link.is-active{background:#0d2939;color:#eefaff}
        .section-link.is-active .section-link-marker{background:var(--cyan);box-shadow:0 0 12px #24c7e777}
        .section-search-empty{padding:16px 12px;color:#668292;font:10px/1.45 Consolas,monospace;text-align:center}
        #content{min-width:0;min-height:0;padding:14px 16px 24px;overflow:auto;background:radial-gradient(circle at 50% 0,#0b2636 0,transparent 48%),var(--bg0)}
        #context-panel{min-width:0;min-height:0;overflow:auto;padding:18px 16px;background:var(--bg1);border-left:1px solid var(--line)}
        .panel-grid{display:block;column-count:initial}
        .panel-grid>.section{display:none}
        .panel-grid>.section.is-active-section{display:block}
        #window.panel-width-1 .section.is-active-section{max-width:520px}
        #window.panel-width-2 .section.is-active-section{max-width:680px}
        #window.panel-width-3 .section.is-active-section{max-width:860px}
        #window.icon-tabs .nav{min-width:54px}
        #window.icon-tabs .nav span{display:none}

        ::-webkit-scrollbar{width:6px;height:6px}
        ::-webkit-scrollbar-thumb{background:#19506a;border-radius:0}
        ::-webkit-scrollbar-thumb:hover{background:var(--accent)}
        ::-webkit-scrollbar-track{background:transparent}

        .nav{display:flex;align-items:center;justify-content:center;gap:7px;min-width:82px;height:57px;border:0;border-right:1px solid #102c3c;background:#050f19;color:#a4b7c2;text-align:center;padding:0 10px;margin:0;font:600 10px/1 Tahoma,Arial,sans-serif;cursor:pointer;transition:background .12s,color .12s}
        .nav svg{width:14px;height:14px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:square;stroke-linejoin:miter}
        .nav:hover{color:#fff;background:#0b2130}
        .nav.active{color:#fff;background:#0b2230;box-shadow:inset 0 -2px 0 var(--cyan)}
        .nav.active svg{color:var(--cyan);filter:drop-shadow(0 0 6px #24c7e766)}

        h2{font:700 14px/1 Tahoma,Arial,sans-serif;color:var(--cyan);margin:0 0 12px;padding:10px 12px;background:#091a27;border:1px solid #164055;border-left:3px solid var(--cyan);letter-spacing:.3px}
        h2::before,h2::after{display:none}

        .section{position:relative;width:100%;max-width:680px;margin:0 auto;padding:14px 16px 16px;background:#0b1d2aeb;border:1px solid #1a475d;border-radius:2px;box-shadow:0 14px 36px #0005;overflow:visible}
        .section::before{display:none}
        .section strong{font-size:12px;font-weight:700;letter-spacing:.2px;text-transform:none;color:#dff6ff}
        .rage-area-options[hidden]{display:none!important}
        .rage-area-picker{margin:8px 0}
        .rage-area-options{padding:6px 10px;border:1px solid #303641;background:#0c0f14;border-radius:5px;margin-top:6px}
        .section .section-title{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:24px}
        .bind-title-actions{display:flex;align-items:center;margin-left:auto;margin-right:7px}
        .amnesis-bind{font:400 8px/1 Consolas,monospace;letter-spacing:.3px;background:#111;border:1px solid #75222b;border-radius:0;color:#ccc;padding:4px 6px;min-width:42px;max-width:105px;cursor:pointer!important;white-space:nowrap;box-shadow:none}
        .amnesis-bind:hover{background:#211417;color:#fff;border-color:var(--accent)}
        .amnesis-bind.listening{background:color-mix(in srgb,var(--accent) 20%,#15181e);border-color:var(--accent);color:#fff;animation:amnesis-pulse .8s infinite alternate}
        @keyframes amnesis-pulse{from{opacity:.55}to{opacity:1}}
        .section-title .amnesis-bind{font-size:9px}

        .section label,.section button,.section input,.section select{cursor:pointer}
        .desc{color:#6f8b9b;font-size:10px;line-height:1.45;margin:5px 0 10px;max-width:98%}
        .context-eyebrow{color:var(--cyan);font:700 9px/1 Consolas,monospace;letter-spacing:1.4px;margin-bottom:10px}
        .context-title{color:#edfaff;font:700 16px/1.2 Tahoma,Arial,sans-serif;margin-bottom:8px}
        .context-description{color:#7590a1;font-size:10px;line-height:1.55;margin:0 0 16px}
        .context-preview{position:relative;min-height:180px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;overflow:hidden;background:linear-gradient(160deg,#0d2b3c,#07141e 70%);border:1px solid #1a4b61;box-shadow:inset 0 0 50px #153d5033}
        .context-preview::after{content:"";position:absolute;inset:10px;border:1px solid #1e526855;pointer-events:none}
        .context-icon{color:var(--cyan);filter:drop-shadow(0 0 14px #24c7e777)}
        .context-icon svg{width:66px;height:66px;fill:none;stroke:currentColor;stroke-width:1.2}
        .context-preview-name{color:#cceaf5;font:700 10px Consolas,monospace;letter-spacing:1px;text-transform:uppercase}
        .skin-preview{background:radial-gradient(circle at 50% 38%,color-mix(in srgb,var(--skin-accent) 35%,#102b3d),#07131c 70%)}
        .skin-preview-weapon{z-index:1;padding:5px 9px;border:1px solid #2b6177;color:#fff;background:#07141ecc;font:700 9px Consolas,monospace;text-transform:uppercase}
        .esp-preview{min-height:300px;padding:0;background:#07131c}
        .esp-preview-canvas{display:block;width:100%;height:auto}
        .context-stats{margin-top:14px;border-top:1px solid #17394b}
        .context-stat{display:flex;justify-content:space-between;gap:12px;padding:9px 2px;border-bottom:1px solid #102b39;color:#688394;font:9px Consolas,monospace}
        .context-stat b{color:#d7edf6;font-weight:600}
        .context-empty{color:#698493;font:10px Consolas,monospace}
        .coming-soon{min-height:330px;display:flex;align-items:center;justify-content:center;color:var(--cyan);font:700 24px/1 Tahoma,Arial,sans-serif;letter-spacing:1px;text-shadow:0 0 24px #24c7e766}
        .world-subheading{margin:16px 0 6px;padding-top:12px;border-top:1px solid #282d37;color:#dde1e9;font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase}
        .note{color:#626976;font-size:10px;line-height:1.5;margin:7px 0 0;padding-top:9px;border-top:1px solid #242933}
        p{color:#717887;line-height:1.5;font-size:11px}

        .field{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:27px;padding:4px 0;color:#ddd;border-top:1px solid #272727;font-size:10px}
        .cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:12px}

        input[type=checkbox]{-webkit-appearance:none;appearance:none;width:14px;height:14px;border-radius:0;background:#07141d;border:1px solid #28657c;position:relative;cursor:pointer;flex:none;margin:0;outline:none}
        input[type=checkbox]::after{content:"";position:absolute;inset:3px;background:transparent}
        input[type=checkbox]:checked{background:#0b202c;border-color:var(--cyan)}
        input[type=checkbox]:checked::after{background:var(--accent);box-shadow:none}

        input[type=range]{-webkit-appearance:none;appearance:none;height:7px;border:1px solid #28657c;border-radius:0;background:#07151f;outline:none;cursor:pointer;margin:0}
        input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:8px;height:13px;border-radius:0;background:var(--accent);border:1px solid #55d9f0;cursor:pointer;box-shadow:none}
        input[type=range]::-moz-range-thumb{width:10px;height:14px;border-radius:2px;background:#f4f6fa;border:2px solid var(--accent);cursor:pointer}

        select{appearance:none;-webkit-appearance:none;min-width:105px;max-width:190px;height:23px;padding:0 24px 0 7px;border:1px solid #7c232d;border-radius:0;background-color:#111;color:#eee;font:400 10px Tahoma,Arial,sans-serif;outline:none;cursor:pointer;color-scheme:dark;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='m1 1 5 5 5-5' fill='none' stroke='%23d52232' stroke-width='1.6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 7px center}
        select:hover{border-color:#535b69;background-color:#12161d}
        select:focus-visible{border-color:var(--accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--accent) 20%,transparent)}
        select option{background:#11141a;color:#eceff4}
        .field>span:first-child{min-width:0;overflow-wrap:anywhere}
        .field>select,.field>input[type=range]{flex-shrink:0}
        input[type=number],input[type=search],input[type=text]{background:#111;color:#eee;border:1px solid #75222b;border-radius:0;outline:none;font:10px Consolas,monospace;padding:0 6px;height:23px}
        input[type=number]{width:82px;text-align:right}
        input[type=search]{width:100%;height:34px;margin:4px 0 0}
        input[type=number]:focus,input[type=search]:focus,input[type=text]:focus{border-color:var(--accent)}
        input[type=text]{width:210px;max-width:58%}
        input[type=color]{width:22px;height:18px;padding:1px;border:1px solid #8b2731;border-radius:0;background:#111;cursor:pointer;margin-left:4px}

        .modes{display:inline-flex;margin-top:4px;background:#111;border:1px solid #75222b;border-radius:0;padding:1px}
        .mode{background:transparent;border:0;color:#999;padding:5px 11px;border-radius:0;font:400 9px Tahoma,Arial,sans-serif;letter-spacing:0;cursor:pointer}
        .mode:hover{color:#c8ced8}
        .mode.selected{background:var(--accent);color:#fff;box-shadow:none}

        .dots{display:flex;gap:9px;align-items:center}
        .dot{width:15px;height:15px;border-radius:0;border:1px solid #7c232d;padding:0;cursor:pointer;transform:none}
        .dot.on{outline:1px solid #fff;outline-offset:1px}

        .action{background:#161616;color:#ddd;border:1px solid #75222b;border-radius:0;padding:5px 10px;margin:7px 5px 0 0;cursor:pointer;font:400 9px Tahoma,Arial,sans-serif;letter-spacing:.2px;text-transform:none}
        .action:hover{background:#261519;border-color:var(--accent);color:#fff}
        .action:disabled{opacity:.42;cursor:not-allowed;filter:grayscale(.55)}
        .action:disabled:hover{background:#161616;border-color:#75222b;color:#ddd}

        .empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;padding:32px 10px;color:#626976;font-size:11px;text-align:center}
        .empty svg{width:28px;height:28px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;color:var(--accent)}
        .empty b{font-weight:650;color:#aeb4c0}

        @media(max-width:1050px){#body{grid-template-columns:150px minmax(0,1fr) 210px}#context-panel{padding:14px 11px}}
        @media(max-width:820px){#body{grid-template-columns:160px minmax(0,1fr)}#context-panel{display:none}}
        @media(max-width:680px){
          #header{height:52px;padding:0}
          #brand small{display:none}
          #status span{font-size:0}
          #status span::after{content:"RSHIFT";font-size:9px}
          #header{grid-template-columns:145px minmax(0,1fr) 74px}
          #brand{padding:0 8px}.nav{min-width:42px}
          .nav{width:auto;height:46px;margin:0;padding:0 10px}
          .nav span{display:none}
          #body{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr)}
          #section-rail{overflow-x:auto;overflow-y:hidden;border-right:0;border-bottom:1px solid var(--line)}
          .rail-heading,.rail-search{display:none}#section-list{flex-direction:row;min-width:max-content}
          .section-link{width:auto;min-width:132px;border-bottom:0;border-right:1px solid #15384a}
          #content{padding:12px 10px 18px}
          .cols{grid-template-columns:1fr}
          .field{flex-wrap:wrap}.field input[type=range]{width:min(170px,52vw)!important}
        }

      </style>
      <div id="window">
        <div id="header">
          <div id="brand">
            <span class="mark"><img src="https://i.ibb.co/2YnYg7Ps/aasaf.png" alt="AMNESIS"></span>
            <div><strong>AMNESIS</strong><small>CONTROL MATRIX</small></div>
          </div>
          <nav id="sidebar" aria-label="Main categories"></nav>
          <div id="status"><b></b><span>RIGHT SHIFT / MENU</span></div>
        </div>
        <div id="body">
          <aside id="section-rail" aria-label="Sections">
            <div class="rail-heading">SECTIONS</div>
            <label class="rail-search"><input id="menu-search" type="search" placeholder="Search settings..." aria-label="Search settings"></label>
            <nav id="section-list"></nav>
          </aside>
          <main id="content"></main>
          <aside id="context-panel" aria-label="Section preview"></aside>
        </div>
      </div>
    `;

    box = root.getElementById('window');
    nav = root.getElementById('sidebar');
    page = root.getElementById('content');
    sectionList = root.getElementById('section-list');
    contextPanel = root.getElementById('context-panel');
    menuSearch = root.getElementById('menu-search');
    menuSearch.oninput=()=>filterSections(menuSearch.value);

    box.style.setProperty('--accent', cfg.accent);
    box.classList.toggle('compact', cfg.compact);
    box.classList.toggle('icon-tabs',!!cfg.uiIconTabs);
    for(const value of ['1','2','3'])
      box.classList.toggle('panel-width-'+value,cfg.uiColumns===value);

    const bar = root.getElementById('header');

    bar.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('button,input,select')) return;

      drag = {
        x: e.clientX,
        y: e.clientY,
        left: cfg.x,
        top: cfg.y
      };

      bar.setPointerCapture(e.pointerId);
      e.preventDefault();
    });

    bar.addEventListener('pointermove', e => {
      if (!drag) return;
      cfg.x = drag.left + e.clientX - drag.x;
      cfg.y = drag.top + e.clientY - drag.y;
      position();
    });

    const end = () => {
      drag = null;
      save();
    };

    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);

    root.addEventListener('wheel', e => e.stopPropagation(), {
      passive: true
    });

    renderNav();
    renderPage();
    position();
    initESP();

  }

  window.addEventListener('resize', () => {
    if (box) {
      position();
      save();
    }
  });
  window.addEventListener('pagehide', flushSave, {once:true});

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, {
      once: true
    });
  } else {
    initialize();
  }
})();

