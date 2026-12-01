import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { everyPause, makeConfig, rewardIds, transformHtml } from '../tools/build-playgama.mjs';

test('le os ids de recompensa do config do jogo', () => {
  const src = "export const REWARD_ID_A = 'a-1';\nexport const OTHER = 'x';\nexport const REWARD_ID_B = 'b-2';";
  assert.deepEqual(rewardIds(src), ['a-1', 'b-2']);
});

test('config do Bridge tem as recompensas e um leaderboard principal', () => {
  const config = makeConfig(['a-1']);
  assert.deepEqual(config.advertisement.rewarded.placements, [{ id: 'a-1' }]);
  assert.deepEqual(config.leaderboards, [{ id: 'main', isMain: true }]);
});

test('index.html troca o SDK do YouTube pelo Bridge local e carrega o boot', () => {
  const html = transformHtml(readFileSync(new URL('../game/index.html', import.meta.url), 'utf8'));
  assert.ok(!html.includes('youtube.com'));
  assert.ok(!html.includes('src/main.js'));
  assert.ok(html.indexOf('playgama-bridge.js') < html.indexOf('<script type="module" src="boot.js">'));
  assert.equal(html.match(/<script/g)[0], '<script');
  assert.ok(/<head>\s*<script src="playgama-bridge.js"><\/script>/.test(html));
});

test('index.html fora do padrao falha em vez de gerar build errado', () => {
  assert.throws(() => transformHtml('<html><head></head><body></body></html>'));
});

test('intersticial em toda pausa: zera os contadores proprios, mantem o resto', () => {
  const src = 'export const CONFIG = { interstitialEveryRuns: 2, interstitialEveryLevels: 3, firstInterstitialLevel: 3 };';
  assert.equal(everyPause(src), 'export const CONFIG = { interstitialEveryRuns: 1, interstitialEveryLevels: 1, firstInterstitialLevel: 3 };');
});

test('adaptador: eventos de fase viram mensagem, o resto analytics, banner so fora do jogo', async () => {
  const calls = [];
  globalThis.bridge = {
    EVENT_NAME: { PAUSE_STATE_CHANGED: 'p', AUDIO_STATE_CHANGED: 'a' },
    platform: { id: 'mock', on: () => {}, sendMessage: (n) => calls.push(`msg:${n}`) },
    analytics: { send: (n, d) => calls.push(`an:${n}:${JSON.stringify(d)}`) },
    advertisement: {
      isBannerSupported: true,
      showBanner: () => calls.push('banner:show'),
      hideBanner: () => calls.push('banner:hide'),
    },
  };
  const { platform } = await import('../tools/playgama/platform.js');
  platform.event('level_started', { level: 1 });
  platform.event('level_completed', { level: 1 });
  platform.event('level_started', { level: 2 });
  platform.event('shop_opened', { source: 'menu', bad: { x: 1 } });
  assert.deepEqual(calls, [
    'msg:level_started', 'an:progression_started:{"level":1,"level_id":"level_1","step_index":1}',
    'msg:level_completed', 'an:progression_completed:{"level":1,"level_id":"level_1","step_index":1}', 'banner:show',
    'msg:level_started', 'an:progression_started:{"level":2,"level_id":"level_2","step_index":2}', 'banner:hide',
    'an:shop_opened:{"source":"menu"}',
  ]);
  delete globalThis.bridge;
});
