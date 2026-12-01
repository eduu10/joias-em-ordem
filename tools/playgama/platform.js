// Versao Playgama de src/platform.js (gerada por tools/build-playgama.mjs).
// Mesma API da versao YouTube, mas fala so com o Playgama Bridge (objeto global `bridge`),
// que ja foi inicializado por boot.js antes de o jogo carregar.
const sdk = typeof bridge !== 'undefined' ? bridge : null;
const SAVE_KEY = 'save';
const LEADERBOARD_ID = 'main';

const report = (label, error) => console.warn(`[platform] ${label}`, error);
const safe = (fn, fallback) => { try { return fn(); } catch (e) { report('read', e); return fallback; } };

const inPlayables = safe(() => sdk?.platform.id === 'youtube', false);

let loaded = false;
let adClock = null;

// Um anuncio que nunca responde nao pode travar o jogo. O relogio so anda com o jogo ativo.
const AD_TIMEOUT_MS = 20000;
const withTimeout = (promise, fallback) => {
  let timer = 0;
  let left = AD_TIMEOUT_MS;
  let startedAt = 0;
  let giveUp = () => {};
  const limit = new Promise((resolve) => { giveUp = () => resolve(fallback); });
  const arm = () => { clearTimeout(timer); startedAt = Date.now(); timer = setTimeout(giveUp, left); };
  const hold = () => {
    clearTimeout(timer);
    left = Math.max(0, left - (Date.now() - startedAt));
    startedAt = Date.now();
  };
  adClock = { arm, hold };
  arm();
  return Promise.race([promise, limit]).finally(() => { clearTimeout(timer); adClock = null; });
};

// Espera o anuncio terminar. Resolve true so se o estado `rewarded` aconteceu.
const watchAd = (eventName, start) => new Promise((resolve) => {
  let rewarded = false;
  const onState = (state) => {
    if (state === 'rewarded') rewarded = true;
    if (state === 'closed' || state === 'failed') {
      sdk.advertisement.off?.(eventName, onState);
      resolve(rewarded);
    }
  };
  sdk.advertisement.on(eventName, onState);
  try { start(); } catch (e) { report('showAd', e); sdk.advertisement.off?.(eventName, onState); resolve(false); }
});

const LEVEL_MESSAGES = new Set(['level_started', 'level_completed', 'level_failed']);
const PROGRESSION = {
  level_started: 'progression_started', level_completed: 'progression_completed', level_failed: 'progression_failed',
};
// Telemetria por fase: level_id e step_index sao o numero da fase (ou "run" nos jogos de partida sem fase).
const progression = (data) => {
  const out = flat(data);
  const level = Number.isFinite(data.level) ? data.level : null;
  return { ...out, level_id: level === null ? 'run' : `level_${level}`, ...(level === null ? {} : { step_index: level }) };
};
const perf = () => (typeof window !== 'undefined' ? window.__pgPerf : undefined);
const BANNER_SCREENS = new Set(['level_completed', 'level_failed', 'menu_opened']);
const flat = (data) => Object.fromEntries(Object.entries(data)
  .filter(([, v]) => ['string', 'number', 'boolean'].includes(typeof v)));
let bannerOn = false;
const showBanner = () => {
  if (bannerOn || !safe(() => sdk.advertisement.isBannerSupported, false)) return;
  bannerOn = true;
  try { sdk.advertisement.showBanner('bottom'); } catch (e) { report('showBanner', e); }
};
const hideBanner = () => {
  if (!bannerOn) return;
  bannerOn = false;
  try { sdk.advertisement.hideBanner(); } catch (e) { report('hideBanner', e); }
};

const pauseListeners = { pause: [], resume: [] };
if (sdk) {
  safe(() => sdk.platform.on(sdk.EVENT_NAME.PAUSE_STATE_CHANGED, (isPaused) => {
    perf()?.pause(isPaused);
    if (isPaused) { adClock?.hold(); pauseListeners.pause.forEach((cb) => cb()); }
    else { adClock?.arm(); pauseListeners.resume.forEach((cb) => cb()); }
  }));
}

export const platform = Object.freeze({
  inPlayables,

  // O Bridge ja avisa o primeiro quadro sozinho ao terminar initialize().
  firstFrameReady() {},

  gameReady() {
    try { sdk?.platform.sendMessage('game_ready'); } catch (e) { report('gameReady', e); }
  },

  // So existe na versao Playgama: os jogos chamam platform.event?.(nome, dados).
  // level_* vira mensagem da plataforma (o Bridge ja registra a analise junto); o resto vai para analytics.
  // Banner: so em tela parada (menu/resultado) e escondido ao comecar a jogar.
  event(name, data = {}) {
    if (!sdk) return;
    try {
      if (LEVEL_MESSAGES.has(name)) {
        sdk.platform.sendMessage(name);
        sdk.analytics.send(PROGRESSION[name], progression(data));
      } else sdk.analytics.send(name, flat(data));
      if (name === 'level_started') { hideBanner(); perf()?.start(); }
      if (name === 'level_completed' || name === 'level_failed') perf()?.stop();
      if (BANNER_SCREENS.has(name)) showBanner();
    } catch (e) { report(`event ${name}`, e); }
  },

  async loadData() {
    if (!sdk) { loaded = true; return ''; }
    try {
      const data = await sdk.storage.get([SAVE_KEY]);
      loaded = true;
      const raw = Array.isArray(data) ? data[0] : data?.[SAVE_KEY];
      return typeof raw === 'string' ? raw : (raw == null ? '' : JSON.stringify(raw));
    } catch (e) {
      report('loadData', e);
      return '';
    }
  },

  async saveData(data) {
    if (!loaded || !sdk) return;
    try { await sdk.storage.set([SAVE_KEY], [data]); } catch (e) { report('saveData', e); }
  },

  async sendScore(value) {
    if (!sdk || safe(() => sdk.leaderboards.type, 'not_available') === 'not_available') return;
    try { await sdk.leaderboards.setScore(LEADERBOARD_ID, value); } catch (e) { report('sendScore', e); }
  },

  async showInterstitial() {
    if (!sdk || !safe(() => sdk.advertisement.isInterstitialSupported, false)) return;
    try {
      await withTimeout(watchAd(sdk.EVENT_NAME.INTERSTITIAL_STATE_CHANGED,
        () => sdk.advertisement.showInterstitial()), false);
    } catch (e) { report('showInterstitial', e); }
  },

  async showRewarded(rewardId) {
    if (!sdk || !safe(() => sdk.advertisement.isRewardedSupported, false)) return false;
    try {
      return Boolean(await withTimeout(watchAd(sdk.EVENT_NAME.REWARDED_STATE_CHANGED,
        () => sdk.advertisement.showRewarded(rewardId)), false));
    } catch (e) {
      report('showRewarded', e);
      return false;
    }
  },

  async getLanguage() {
    return safe(() => sdk?.platform.language, '') || navigator.language || 'en';
  },

  isAudioEnabled() {
    return sdk ? safe(() => sdk.platform.isAudioEnabled !== false, true) : true;
  },

  onAudioEnabledChange(callback) {
    if (sdk) safe(() => sdk.platform.on(sdk.EVENT_NAME.AUDIO_STATE_CHANGED, callback));
  },

  onPause(callback) { pauseListeners.pause.push(callback); },
  onResume(callback) { pauseListeners.resume.push(callback); },
});
