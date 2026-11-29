import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeConfig, rewardIds, transformHtml } from '../tools/build-playgama.mjs';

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
