// main.js — inicialização: liga motor, bots e interface; salva configurações e estatísticas.
import { Partida, embaralhar } from './engine.js';
import { criarBot } from './bots.js';
import { UI, Cancelada, HumanoEliminado } from './ui.js';

const CHAVE_CONFIG = 'cacheta.config';
const CHAVE_STATS = 'cacheta.stats';
const NOMES = ['Ana', 'Beto', 'Carla', 'Dudu', 'Lia', 'Zeca', 'Rita', 'Tião', 'Nina', 'Juca', 'Bia', 'Léo'];
const CONFIG_PADRAO = { nBots: 3, mesmoNivel: true, nivelTodos: 2, niveis: [2, 2, 2, 2, 2], velocidade: 'normal' };
const STATS_PADRAO = {
  partidas: 0,
  vitorias: 0,
  empates: 0,
  porNivel: { 1: { p: 0, v: 0 }, 2: { p: 0, v: 0 }, 3: { p: 0, v: 0 } },
};

const copia = (o) => JSON.parse(JSON.stringify(o));

function ler(chave, padrao) {
  try {
    const salvo = JSON.parse(localStorage.getItem(chave));
    return salvo && typeof salvo === 'object' ? { ...copia(padrao), ...salvo } : copia(padrao);
  } catch {
    return copia(padrao);
  }
}

function gravar(chave, valor) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    /* armazenamento indisponível */
  }
}

const ui = new UI(document.getElementById('app'));
let idPartida = 0;

function menu() {
  idPartida++;
  ui.mostrarMenu({
    config: ler(CHAVE_CONFIG, CONFIG_PADRAO),
    stats: ler(CHAVE_STATS, STATS_PADRAO),
    aoJogar: (cfg) => {
      gravar(CHAVE_CONFIG, cfg);
      jogar(cfg);
    },
  });
}

async function jogar(cfg) {
  const meuId = ++idPartida;
  const niveis = Array.from({ length: cfg.nBots }, (_, i) => (cfg.mesmoNivel ? cfg.nivelTodos : cfg.niveis[i] || 2));
  const nomes = embaralhar(NOMES).slice(0, cfg.nBots);
  const escala = cfg.velocidade === 'rapida' ? 0.4 : 1;
  const jogadores = [
    { nome: 'Você', agente: ui.criarAgenteHumano() },
    // A velocidade só muda o ritmo das jogadas; o tempo de reação para furar é sempre o mesmo.
    ...niveis.map((n, i) => ({ nome: nomes[i], agente: criarBot(n, { escalaTempo: escala }) })),
  ];
  const partida = new Partida({ jogadores, aoEvento: (e, p) => ui.onEvento(e, p) });
  ui.iniciarMesa(partida, { niveis: [null, ...niveis], escala, aoSair: menu });

  let resultado;
  try {
    const vencedores = await partida.jogar();
    resultado = vencedores.includes(0) ? (vencedores.length === 1 ? 'vitoria' : 'empate') : 'derrota';
  } catch (err) {
    if (meuId !== idPartida || err instanceof Cancelada) return;
    if (err instanceof HumanoEliminado) {
      resultado = 'derrota';
    } else {
      console.error(err);
      alert('Erro inesperado: ' + err.message);
      menu();
      return;
    }
  }
  if (meuId !== idPartida) return;

  const stats = ler(CHAVE_STATS, STATS_PADRAO);
  const nivelMax = Math.max(...niveis);
  stats.porNivel[nivelMax] = stats.porNivel[nivelMax] || { p: 0, v: 0 };
  stats.partidas++;
  stats.porNivel[nivelMax].p++;
  if (resultado === 'vitoria') {
    stats.vitorias++;
    stats.porNivel[nivelMax].v++;
  }
  if (resultado === 'empate') stats.empates++;
  gravar(CHAVE_STATS, stats);

  const escolha = await ui.mostrarFim({ resultado, partida, stats });
  if (meuId !== idPartida) return;
  if (escolha === 'novamente') jogar(cfg);
  else menu();
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

menu();
