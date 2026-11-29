// Inicializa o Playgama Bridge antes de carregar o jogo (main.js le o estado do audio ao carregar).
const start = () => import('./src/main.js');
const ready = typeof bridge !== 'undefined'
  ? bridge.initialize().catch((e) => console.warn('[boot] bridge.initialize falhou', e))
  : Promise.resolve();
ready.then(start);
