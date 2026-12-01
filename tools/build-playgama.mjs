// Gera dist/playgama/<jogo>/ e dist/playgama/<jogo>.zip para publicar pela Playgama.
// Uso: node tools/build-playgama.mjs [jogo ...]   (sem argumentos: todos os jogos de GAMES)
// As pastas originais nao mudam: elas seguem sendo a versao YouTube direta.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT = fileURLToPath(new URL('..', import.meta.url));
const ASSETS = join(PROJECT, 'tools', 'playgama');
const OUT = join(PROJECT, 'dist', 'playgama');
const TAR = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
const GAMES = ['game', 'guardioes', 'cosmos', 'cristais', 'corrida', 'melodia', 'batida', 'cantiga', 'morro'];
const YT_SCRIPT = /\s*<!--[^>]*-->\s*\n?\s*<script src="https:\/\/www\.youtube\.com\/game_api\/v1"><\/script>|\s*<script src="https:\/\/www\.youtube\.com\/game_api\/v1"><\/script>/;
const MAIN_SCRIPT = '<script type="module" src="src/main.js"></script>';
const SAFE_NAME = /^[A-Za-z0-9._-]+$/;

export const rewardIds = (configSource) =>
  [...configSource.matchAll(/export const REWARD_ID_\w+\s*=\s*'([^']+)'/g)].map((m) => m[1]);

export const makeConfig = (ids) => ({
  advertisement: { rewarded: { placements: ids.map((id) => ({ id })) } },
  leaderboards: [{ id: 'main', isMain: true }],
});

// Na Playgama quem decide a frequencia do intersticial e o Bridge: o jogo pede em toda pausa natural.
export const everyPause = (configSource) =>
  configSource.replace(/(\binterstitialEvery\w+\s*:\s*)\d+/g, '$11');

export const transformHtml = (html) => {
  if (!YT_SCRIPT.test(html) || !html.includes(MAIN_SCRIPT)) throw new Error('index.html fora do padrao esperado');
  return html
    .replace(YT_SCRIPT, '')
    .replace(/<head>/, '<head>\n  <script src="playgama-bridge.js"></script>\n  <script src="pg-perf.js"></script>')
    .replace(MAIN_SCRIPT, '<script type="module" src="boot.js"></script>');
};

const listFiles = (dir, base = '') => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? listFiles(join(dir, e.name), `${base}${e.name}/`) : [`${base}${e.name}`]);

const build = (game) => {
  const src = join(PROJECT, game);
  const dest = join(OUT, game);
  const zip = join(OUT, `${game}.zip`);
  rmSync(dest, { recursive: true, force: true });
  rmSync(zip, { force: true });
  cpSync(src, dest, { recursive: true });
  cpSync(join(ASSETS, 'platform.js'), join(dest, 'src', 'platform.js'));
  cpSync(join(ASSETS, 'boot.js'), join(dest, 'boot.js'));
  cpSync(join(ASSETS, 'playgama-bridge.js'), join(dest, 'playgama-bridge.js'));
  cpSync(join(ASSETS, 'pg-perf.js'), join(dest, 'pg-perf.js'));
  writeFileSync(join(dest, 'index.html'), transformHtml(readFileSync(join(src, 'index.html'), 'utf8')));
  const configPath = join(dest, 'src', 'config.js');
  writeFileSync(configPath, everyPause(readFileSync(configPath, 'utf8')));
  const ids = rewardIds(readFileSync(join(src, 'src', 'config.js'), 'utf8'));
  writeFileSync(join(dest, 'playgama-bridge-config.json'), `${JSON.stringify(makeConfig(ids), null, 2)}\n`);

  const files = listFiles(dest);
  const bad = files.filter((f) => !f.split('/').every((part) => SAFE_NAME.test(part)));
  if (bad.length) throw new Error(`nomes de arquivo invalidos: ${bad.join(', ')}`);
  const external = files.filter((f) => /\.(html|js|css)$/.test(f) && f !== 'playgama-bridge.js')
    .filter((f) => /(src|href)=["']https?:|url\(["']?https?:|import\(["']https?:|from ["']https?:/.test(readFileSync(join(dest, f), 'utf8')));
  if (external.length) throw new Error(`recurso externo em: ${external.join(', ')}`);

  execFileSync(TAR, ['-a', '-c', '-f', zip, '-C', dest, ...readdirSync(dest)], { stdio: 'inherit' });
  console.log(`${game}: ${files.length} arquivos, recompensas [${ids.join(', ')}] -> ${zip}`);
};

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  try {
    mkdirSync(OUT, { recursive: true });
    const games = process.argv.slice(2).length ? process.argv.slice(2) : GAMES;
    for (const game of games) {
      if (!existsSync(join(PROJECT, game, 'index.html'))) throw new Error(`jogo nao encontrado: ${game}`);
      build(game);
    }
  } catch (error) {
    console.error(`Falha no build Playgama: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
}
