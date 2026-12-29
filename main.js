// main.js — inicialização: escolhe o jogo, monta jogadores (pessoas, bots ou
// amigos online), liga motor e interface e guarda configurações e estatísticas.
import { Partida } from './engine.js';
import { criarBot } from './bots.js';
import { PartidaCopas, criarBotCopas } from './copas.js';
import { PartidaCanastra, criarBotCanastra } from './canastra.js';
import { Cancelada, FimDosHumanos, esc, desativarMesas } from './comum.js';
import { UICacheta, REGRAS_CACHETA } from './ui.js';
import { UICopas, REGRAS_COPAS } from './ui-copas.js';
import { UICanastra, REGRAS_CANASTRA } from './ui-canastra.js';
import { mostrarMenu, totalDeJogadores, botsDaPartida } from './menu.js';
import { Sala, Convidado, AgenteRemoto, PartidaEspelho, retrato } from './online.js';
import { Social } from './social.js';

const CHAVE_CONFIG = 'cacheta.config';
const NOMES_BOTS = ['Bolsonaro', 'Lula', 'Neymar', 'Trump', 'Putin'];
const CONFIG_PADRAO = {
  jogo: 'cacheta',
  humanos: ['Você'],
  nBots: 3,
  mesmoNivel: true,
  nivelTodos: 2,
  niveis: [2, 2, 2, 2, 2],
  velocidade: 'normal',
  tempo: 30,
  coringas: true,
  canastraModo: 4,
  juntos: true,
  nomeOnline: '',
};
const STATS_PADRAO = {
  partidas: 0,
  vitorias: 0,
  empates: 0,
  porNivel: { 1: { p: 0, v: 0 }, 2: { p: 0, v: 0 }, 3: { p: 0, v: 0 } },
};
// A Cacheta mantém a chave antiga, para não perder as estatísticas já salvas.
const CHAVE_STATS = { cacheta: 'cacheta.stats', copas: 'copas.stats', canastra: 'canastra.stats' };
const NOMES_JOGO = { cacheta: 'Cacheta', copas: 'Copas', canastra: 'Canastra' };

const JOGOS = {
  cacheta: { UI: UICacheta, regras: REGRAS_CACHETA, Partida, criarBot },
  copas: { UI: UICopas, regras: REGRAS_COPAS, Partida: PartidaCopas, criarBot: criarBotCopas },
  canastra: { UI: UICanastra, regras: REGRAS_CANASTRA, Partida: PartidaCanastra, criarBot: criarBotCanastra },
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

const lerConfig = () => {
  const c = ler(CHAVE_CONFIG, CONFIG_PADRAO);
  if (!Array.isArray(c.humanos) || !c.humanos.length) c.humanos = ['Você'];
  if (!JOGOS[c.jogo]) c.jogo = 'cacheta';
  return c;
};

const raiz = document.getElementById('app');
let idPartida = 0;
let sala = null; // sala online aberta por este aparelho
let convidado = null; // conexão com a sala de um amigo
let mesaAtual = null; // interface da partida na tela (para posicionar os balões)
let social = null; // chat, emojis e sons

function abrirSocial(ligacao, nome) {
  fecharSocial();
  const meuAssento = () => (mesaAtual ? mesaAtual.viewer : null);
  const rectDe = (i) => {
    try {
      return mesaAtual && mesaAtual.rectJogador(i);
    } catch {
      return null;
    }
  };
  // Só pessoas (sem nível de bot), menos eu.
  const alvos = () =>
    mesaAtual && mesaAtual.partida
      ? mesaAtual.partida.jogadores.map((p, i) => ({ assento: i, nome: p.nome })).filter((p) => mesaAtual.niveis[p.assento] === null && p.assento !== meuAssento())
      : [];
  social = new Social({ nome, enviar: (m) => ligacao.enviarSocial(m), rectDe, alvos, euSou: (i) => i === meuAssento() });
  const mostrar = social.mostrar.bind(social);
  social.mostrar = (m) => mostrar(m.meu ? { ...m, assento: meuAssento() } : m);
  ligacao.aoSocial = (m) => social && social.mostrar(m);
}

function fecharSocial() {
  if (social) social.fechar();
  social = null;
}

function menu() {
  idPartida++;
  mesaAtual = null;
  if (!sala && !convidado) fecharSocial();
  mostrarMenu(raiz, {
    config: lerConfig(),
    statsDe: (jogo) => ler(CHAVE_STATS[jogo], STATS_PADRAO),
    nomesBots: NOMES_BOTS,
    regrasDe: (jogo) => JOGOS[jogo].regras,
    sala: sala ? { codigo: sala.codigo, amigos: sala.ativos().length } : null,
    aoJogar: (cfg) => {
      gravar(CHAVE_CONFIG, cfg);
      jogar(cfg);
    },
    aoOnline: (cfg) => {
      gravar(CHAVE_CONFIG, cfg);
      telaOnline();
    },
    aoVoltarSala: (cfg) => {
      gravar(CHAVE_CONFIG, cfg);
      telaSala();
    },
  });
}

// Lugares das pessoas na mesa. Na Canastra em duplas, 2 pessoas podem ser parceiras (0 e 2).
function lugaresDasPessoas(cfg, h, total) {
  if (cfg.jogo === 'canastra' && total === 4 && h === 2 && cfg.juntos) return [0, 2];
  return Array.from({ length: h }, (_, i) => i);
}

// Problema que impede começar (ou null).
function problemaDaMesa(cfg, h) {
  if (cfg.jogo === 'copas' && h > 4) return 'Copas é para até 4 pessoas.';
  if (cfg.jogo === 'canastra' && h > (cfg.canastraModo === 2 ? 2 : 4)) {
    return cfg.canastraModo === 2 ? 'No 1 contra 1 cabem só 2 pessoas. Escolha Duplas.' : 'Canastra é para até 4 pessoas.';
  }
  if (cfg.jogo === 'cacheta' && h > 6) return 'Cacheta é para até 6 pessoas.';
  return null;
}

// pessoas: [{ nome, convidado? }] — a primeira é quem está neste aparelho
// (no jogo local, todas estão neste aparelho).
async function jogar(cfg, online = null) {
  const meuId = ++idPartida;
  const def = JOGOS[cfg.jogo];
  const pessoas = online
    ? [{ nome: online.nomeLocal }, ...online.convidados.map((c) => ({ nome: c.nome, convidado: c }))]
    : cfg.humanos.map((n, i) => ({ nome: String(n || '').trim() || `Jogador ${i + 1}` }));
  const h = pessoas.length;
  const total = totalDeJogadores(cfg, h);
  const nBots = botsDaPartida(cfg, h);
  const niveisBots = Array.from({ length: nBots }, (_, i) => (cfg.mesmoNivel ? cfg.nivelTodos : cfg.niveis[i] || 2));
  const escala = cfg.velocidade === 'rapida' ? 0.5 : 1;
  const lugares = lugaresDasPessoas(cfg, h, total);

  const ui = new def.UI(raiz);
  ui.online = !!online;
  ui.tempo = cfg.tempo;
  ui.aoCorrida = (p) => social && social.mandar({ tipo: 'corrida', pontos: p });
  mesaAtual = ui;
  if (online) sala.assento = lugares[0];
  const jogadores = [];
  const niveis = [];
  const remotos = [];
  let b = 0;
  for (let i = 0; i < total; i++) {
    const k = lugares.indexOf(i);
    if (k >= 0) {
      const p = pessoas[k];
      let agente;
      if (p.convidado) {
        agente = new AgenteRemoto(
          p.convidado,
          i,
          () => def.criarBot(2, { escalaTempo: escala }),
          () => ui.toast && ui.toast(`${p.nome} saiu; um bot assumiu`, 2200)
        );
        remotos.push(agente);
      } else {
        agente = ui.criarAgenteHumano(i);
      }
      jogadores.push({ nome: p.nome, agente });
      niveis.push(null);
    } else {
      // A velocidade muda o ritmo das jogadas; o tempo de reação para furar é sempre o mesmo.
      jogadores.push({ nome: NOMES_BOTS[b], agente: def.criarBot(niveisBots[b], { escalaTempo: escala }) });
      niveis.push(niveisBots[b]);
      b++;
    }
  }
  const locais = online ? [lugares[0]] : lugares;
  const opcoes = cfg.jogo === 'cacheta' ? { coringas: cfg.coringas !== false } : {};
  const partida = new def.Partida({
    jogadores,
    opcoes,
    aoEvento: (e, p) => Promise.all([ui.onEvento(e, p), ...remotos.map((r) => r.evento(e, p))]),
  });
  for (const r of remotos) {
    r.enviar({ t: 'inicio', jogo: cfg.jogo, assento: r.assento, niveis, escala, tempo: cfg.tempo, s: retrato(partida, r.assento) });
  }
  const encerrarRemotos = (msg) => {
    for (const r of remotos) {
      r.enviar(msg);
      r.encerrar();
    }
  };
  ui.iniciarMesa(partida, {
    humanos: locais,
    niveis,
    escala,
    aoSair: () => {
      encerrarRemotos({ t: 'cancelada' });
      if (online) telaSala();
      else menu();
    },
  });

  let vencedores = null;
  try {
    vencedores = await partida.jogar();
  } catch (err) {
    if (meuId !== idPartida || err instanceof Cancelada) return;
    if (!(err instanceof FimDosHumanos)) {
      console.error(err);
      encerrarRemotos({ t: 'cancelada' });
      alert('Erro inesperado: ' + err.message);
      menu();
      return;
    }
  }
  if (meuId !== idPartida) return;
  for (const r of remotos) r.enviar({ t: 'fim', vencedores, s: retrato(partida, r.assento) });
  encerrarRemotos({ t: 'nada' });

  // Estatísticas só contam partidas de uma pessoa contra bots, fora do online.
  let stats = null;
  if (!online && lugares.length === 1 && nBots > 0) {
    const chave = CHAVE_STATS[cfg.jogo];
    stats = ler(chave, STATS_PADRAO);
    const nivelMax = Math.max(...niveisBots);
    stats.porNivel[nivelMax] = stats.porNivel[nivelMax] || { p: 0, v: 0 };
    stats.partidas++;
    stats.porNivel[nivelMax].p++;
    const ganhou = vencedores && vencedores.includes(lugares[0]);
    const empate = ganhou && cfg.jogo !== 'canastra' && vencedores.length > 1;
    if (ganhou && !empate) {
      stats.vitorias++;
      stats.porNivel[nivelMax].v++;
    }
    if (empate) stats.empates++;
    gravar(chave, stats);
  }

  const escolha = await ui.mostrarFim({ partida, vencedores, stats });
  if (meuId !== idPartida) return;
  if (online) {
    if (escolha === 'novamente') telaSala();
    else menu();
  } else if (escolha === 'novamente') jogar(cfg);
  else menu();
}

// ---------------------------------------------------------------------------
// Telas do online
// ---------------------------------------------------------------------------
function tela(html) {
  desativarMesas();
  idPartida++;
  mesaAtual = null;
  if (sala) sala.assento = null;
  if (!sala && !convidado) fecharSocial();
  raiz.innerHTML = `<div class="tela menu"><div class="menu-conteudo">${html}</div><div id="camada"></div></div>`;
  return (sel) => raiz.querySelector(sel);
}

function telaOnline(codigoInicial = '', erro = '') {
  const cfg = lerConfig();
  const $ = tela(`
    <div class="logo"><h1>Online</h1></div>
    <section class="cartao">
      <h2>Seu nome</h2>
      <input class="campo largo" id="nome" maxlength="12" value="${esc(cfg.nomeOnline || '')}" placeholder="Como os amigos vão te ver">
    </section>
    <section class="cartao">
      <h2>Criar uma sala</h2>
      <p class="dica">Você escolhe o jogo e convida os amigos com um código.</p>
      <button class="botao principal grande largo" id="criar">Criar sala</button>
    </section>
    <section class="cartao">
      <h2>Entrar na sala de um amigo</h2>
      <div class="linha-entrar">
        <input class="campo codigo" id="codigo" maxlength="5" value="${esc(codigoInicial)}" placeholder="CÓDIGO" autocapitalize="characters">
        <button class="botao principal" id="entrar">Entrar</button>
      </div>
    </section>
    <p class="erro" id="erro">${esc(erro)}</p>
    <button class="botao" id="voltar">Voltar</button>`);
  const nome = () => {
    const n = $('#nome').value.trim().slice(0, 12);
    const c = lerConfig();
    c.nomeOnline = n;
    gravar(CHAVE_CONFIG, c);
    return n;
  };
  const ocupado = (sim, texto = '') => {
    $('#criar').disabled = sim;
    $('#entrar').disabled = sim;
    $('#erro').textContent = texto;
  };
  $('#voltar').addEventListener('click', menu);
  $('#criar').addEventListener('click', async () => {
    const n = nome();
    if (!n) return ocupado(false, 'Digite seu nome.');
    ocupado(true, 'Criando sala…');
    try {
      sala = new Sala(n);
      await sala.abrir();
      abrirSocial(sala, n);
      telaSala();
    } catch (err) {
      sala = null;
      ocupado(false, err.message);
    }
  });
  $('#entrar').addEventListener('click', async () => {
    const n = nome();
    const codigo = $('#codigo').value.trim().toUpperCase();
    if (!n) return ocupado(false, 'Digite seu nome.');
    if (codigo.length !== 5) return ocupado(false, 'O código tem 5 letras.');
    ocupado(true, 'Conectando…');
    try {
      convidado = new Convidado(n);
      ligarConvidado(convidado);
      await convidado.entrar(codigo);
      abrirSocial(convidado, n);
      telaEspera([]);
    } catch (err) {
      if (convidado) convidado.sair();
      convidado = null;
      ocupado(false, err.message);
    }
  });
}

function resumoDoJogo(cfg, h) {
  const nBots = botsDaPartida(cfg, h);
  const partes = [NOMES_JOGO[cfg.jogo]];
  if (cfg.jogo === 'canastra') partes.push(cfg.canastraModo === 2 ? '1 contra 1' : 'duplas');
  partes.push(nBots ? `${nBots} ${nBots === 1 ? 'bot' : 'bots'}` : 'sem bots');
  if (cfg.jogo === 'cacheta') partes.push(cfg.coringas ? 'com coringa' : 'sem coringa');
  return partes.join(' · ');
}

function telaSala() {
  if (!sala) return menu();
  const cfg = lerConfig();
  const link = `${location.origin}${location.pathname}?sala=${sala.codigo}`;
  const desenhar = () => {
    const amigos = sala.ativos();
    const h = 1 + amigos.length;
    const problema = problemaDaMesa(cfg, h);
    const resumo = resumoDoJogo(cfg, h);
    sala.enviarLobby(resumo);
    const $ = tela(`
      <div class="logo"><h1>Sala</h1></div>
      <section class="cartao centro-texto">
        <h2>Código</h2>
        <div class="codigo-grande">${sala.codigo}</div>
        <div class="linha-botoes">
          <button class="botao" id="copiar">Copiar link</button>
          ${navigator.share ? '<button class="botao" id="compartilhar">Compartilhar</button>' : ''}
        </div>
      </section>
      <section class="cartao">
        <h2>Na sala</h2>
        <ul class="lista-sala">
          <li><b>${esc(sala.nome)}</b> <span class="tag">você</span></li>
          ${amigos.map((c) => `<li>${esc(c.nome)}</li>`).join('')}
        </ul>
        ${amigos.length ? '' : '<p class="dica">Esperando amigos entrarem…</p>'}
      </section>
      <section class="cartao">
        <h2>Jogo</h2>
        <p class="resumo-jogo">${esc(resumo)}</p>
        <button class="botao" id="mudar">Mudar jogo e opções</button>
      </section>
      <p class="erro">${esc(problema || '')}</p>
      <button class="botao principal grande" id="comecar" ${problema ? 'disabled' : ''}>Começar</button>
      <button class="botao" id="fechar">Fechar sala</button>`);
    $('#copiar').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(link);
        $('#copiar').textContent = 'Copiado!';
      } catch {
        prompt('Copie o link:', link);
      }
    });
    const comp = $('#compartilhar');
    if (comp) comp.addEventListener('click', () => navigator.share({ title: 'Cartas', text: `Entra na minha sala: ${sala.codigo}`, url: link }).catch(() => {}));
    $('#mudar').addEventListener('click', menu);
    $('#fechar').addEventListener('click', () => {
      if (!confirm('Fechar a sala? Os amigos serão desconectados.')) return;
      sala.fechar();
      sala = null;
      menu();
    });
    $('#comecar').addEventListener('click', () => {
      sala.aoMudar = () => {};
      jogar(lerConfig(), { nomeLocal: sala.nome, convidados: sala.ativos() });
    });
  };
  sala.aoMudar = desenhar;
  desenhar();
}

// --- Convidado ----------------------------------------------------------------
let jogoConvidado = null; // { ui, espelho, agente, abortos }

function telaEspera(nomes, resumo = '') {
  jogoConvidado = null;
  const $ = tela(`
    <div class="logo"><h1>Sala</h1></div>
    <section class="cartao">
      <h2>Na sala</h2>
      <ul class="lista-sala">${nomes.map((n, i) => `<li>${esc(n)}${i === 0 ? ' <span class="tag">anfitrião</span>' : ''}</li>`).join('') || '<li>Conectando…</li>'}</ul>
      ${resumo ? `<p class="resumo-jogo">${esc(resumo)}</p>` : ''}
      <p class="dica">Esperando o anfitrião começar…</p>
    </section>
    <button class="botao" id="sair">Sair da sala</button>`);
  $('#sair').addEventListener('click', () => {
    convidado.sair();
    convidado = null;
    menu();
  });
}

function ligarConvidado(c) {
  let ultimoLobby = { nomes: [], resumo: '' };
  c.aoCair = () => {
    if (convidado !== c) return;
    convidado = null;
    if (jogoConvidado) jogoConvidado.ui.cancelar();
    jogoConvidado = null;
    telaOnline('', 'A conexão com a sala caiu.');
  };
  c.aoMensagem = async (msg) => {
    if (convidado !== c || !msg) return;
    switch (msg.t) {
      case 'lobby':
        ultimoLobby = msg;
        if (!jogoConvidado) telaEspera(msg.nomes, msg.resumo);
        break;
      case 'cheia':
        c.sair();
        convidado = null;
        telaOnline('', 'A sala está cheia.');
        break;
      case 'fechou':
        c.sair();
        convidado = null;
        if (jogoConvidado) jogoConvidado.ui.cancelar();
        jogoConvidado = null;
        telaOnline('', 'O anfitrião fechou a sala.');
        break;
      case 'inicio':
        iniciarComoConvidado(c, msg);
        break;
      case 'evento': {
        const j = jogoConvidado;
        if (!j) return c.enviar({ t: 'ack', n: msg.n });
        j.espelho.atualizar(msg.s);
        try {
          await j.ui.onEvento(msg.e, j.espelho);
        } catch {
          /* a tela pode ter sido fechada; segue confirmando */
        }
        c.enviar({ t: 'ack', n: msg.n });
        break;
      }
      case 'pedido': {
        const j = jogoConvidado;
        if (!j) return;
        j.espelho.atualizar({ visao: msg.v, vencedores: null });
        const ctrl = new AbortController();
        j.abortos.set(msg.n, ctrl);
        try {
          const valor = await j.agente[msg.metodo](msg.v, ctrl.signal);
          c.enviar({ t: 'resposta', n: msg.n, valor });
        } catch {
          /* saiu da partida */
        }
        j.abortos.delete(msg.n);
        break;
      }
      case 'abortar': {
        const j = jogoConvidado;
        const ctrl = j && j.abortos.get(msg.n);
        if (ctrl) ctrl.abort();
        break;
      }
      case 'fim': {
        const j = jogoConvidado;
        if (!j) return;
        j.espelho.atualizar(msg.s);
        const escolha = await j.ui.mostrarFim({ partida: j.espelho, vencedores: msg.vencedores, stats: null });
        if (convidado !== c) return;
        if (escolha === 'menu') {
          c.sair();
          convidado = null;
          menu();
        } else telaEspera(ultimoLobby.nomes, ultimoLobby.resumo);
        break;
      }
      case 'cancelada':
        if (jogoConvidado) {
          jogoConvidado.ui.cancelar();
          jogoConvidado = null;
          telaEspera(ultimoLobby.nomes, ultimoLobby.resumo);
        }
        break;
    }
  };
}

function iniciarComoConvidado(c, msg) {
  idPartida++;
  const def = JOGOS[msg.jogo];
  const ui = new def.UI(raiz);
  ui.online = true;
  ui.tempo = msg.tempo;
  ui.aoCorrida = (p) => social && social.mandar({ tipo: 'corrida', pontos: p });
  mesaAtual = ui;
  const espelho = new PartidaEspelho(msg.assento);
  espelho.atualizar(msg.s);
  const agente = ui.criarAgenteHumano(msg.assento);
  jogoConvidado = { ui, espelho, agente, abortos: new Map() };
  ui.iniciarMesa(espelho, {
    humanos: [msg.assento],
    niveis: msg.niveis,
    escala: msg.escala,
    aoSair: () => {
      c.sair();
      convidado = null;
      jogoConvidado = null;
      menu();
    },
  });
}

// ---------------------------------------------------------------------------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// Link de convite: ?sala=CODIGO abre direto a tela de entrar.
const codigoDoLink = new URLSearchParams(location.search).get('sala');
if (codigoDoLink) {
  history.replaceState(null, '', location.pathname);
  telaOnline(codigoDoLink.toUpperCase().slice(0, 5));
} else {
  menu();
}
