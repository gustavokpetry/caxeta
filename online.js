// online.js — jogar online com amigos, sem servidor próprio.
// Quem cria a sala (anfitrião) roda o motor do jogo no próprio aparelho; os
// amigos se conectam direto a ele (WebRTC, pela biblioteca PeerJS, que usa o
// servidor gratuito do PeerJS só para os aparelhos se encontrarem).
// Cada convidado recebe apenas a própria visão do jogo e os eventos públicos.
import { alvoDoPasse } from './copas.js';
import { validarSocial, Limite } from './social.js';
import { validarFoto } from './arte.js';

const PREFIXO = 'cartas-gkp-';
// Aumente quando a conversa entre os aparelhos mudar: versões diferentes não jogam juntas.
export const VERSAO_REDE = 11;
const MAX_AMIGOS = 9; // quem não couber na mesa assiste
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function gerarCodigo() {
  let c = '';
  for (let i = 0; i < 5; i++) c += LETRAS[Math.floor(Math.random() * LETRAS.length)];
  return c;
}

// Para testes: um servidor PeerJS próprio pode ser indicado em localStorage['cartas.peer'].
function opcoesPeer() {
  try {
    const o = JSON.parse(localStorage.getItem('cartas.peer'));
    if (o && typeof o === 'object') return { debug: 0, ...o };
  } catch {
    /* padrão */
  }
  return { debug: 0 };
}

let carregando = null;
export function carregarPeer() {
  if (window.Peer) return Promise.resolve();
  if (!carregando) {
    carregando = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = './peerjs.min.js';
      s.onload = resolve;
      s.onerror = () => reject(new Error('Não foi possível carregar a parte online.'));
      document.head.appendChild(s);
    });
  }
  return carregando;
}

const MENSAGENS_ERRO = {
  'peer-unavailable': 'Sala não encontrada. Confira o código.',
  network: 'Sem conexão com a internet.',
  'server-error': 'O servidor de conexão não respondeu. Tente de novo.',
  'socket-error': 'O servidor de conexão não respondeu. Tente de novo.',
  'browser-incompatible': 'Este navegador não suporta jogo online.',
};
const textoErro = (err) => MENSAGENS_ERRO[err && err.type] || (err && err.message) || 'Erro de conexão.';

// ---------------------------------------------------------------------------
// Canal: a biblioteca descarta mensagens acima de ~16 KB. As grandes vão em
// pedaços e são remontadas do outro lado. Um som próprio só é enviado inteiro
// na primeira vez; depois vai apenas o identificador.
// ---------------------------------------------------------------------------
const PEDACO = 4000; // caracteres; cabe no limite mesmo com acentos e aspas

export class Canal {
  constructor(conn) {
    this.conn = conn;
    this.seq = 0;
    this.partes = null;
    this.sons = new Set();
  }

  send(msg) {
    const texto = JSON.stringify(msg);
    if (texto.length <= PEDACO) {
      this.conn.send(msg);
      return;
    }
    const id = ++this.seq;
    const n = Math.ceil(texto.length / PEDACO);
    for (let k = 0; k < n; k++) this.conn.send({ t: 'parte', id, k, n, d: texto.slice(k * PEDACO, (k + 1) * PEDACO) });
  }

  // Devolve a mensagem completa, ou null se ainda faltam pedaços.
  receber(m) {
    if (!m || m.t !== 'parte') return m || null;
    if (typeof m.d !== 'string' || !(m.n > 0 && m.n <= 400)) return null;
    if (m.k === 0) this.partes = { id: m.id, lista: [] };
    const p = this.partes;
    if (!p || p.id !== m.id || p.lista.length !== m.k) return null;
    p.lista.push(m.d);
    if (p.lista.length < m.n) return null;
    this.partes = null;
    try {
      return JSON.parse(p.lista.join(''));
    } catch {
      return null;
    }
  }

  enviarSocial(m) {
    const x = { ...m };
    if (x.dados) {
      if (this.sons.has(x.som)) delete x.dados;
      else this.sons.add(x.som);
    }
    this.send({ t: 'social', m: x });
  }

  close() {
    this.conn.close();
  }
}

// ---------------------------------------------------------------------------
// Anfitrião
// ---------------------------------------------------------------------------
export class Sala {
  constructor(nome) {
    this.nome = nome;
    this.codigo = null;
    this.peer = null;
    this.convidados = []; // { conn, nome, ativo }
    this.aoMudar = () => {};
    this.aoSocial = () => {};
    this.remotos = []; // lugares de convidados na partida em andamento
    this.foto = '';
    this.lobbyExtra = {};
    this.assento = null; // lugar do anfitrião na mesa, durante uma partida
    this.assiste = false; // o anfitrião prefere só olhar
    this.escolhas = new Map(); // chave -> prefere assistir
    this.palco = null; // recebe quem chega no meio de uma partida
    this.jogam = null; // lista de quem vai jogar (null = anfitrião), para o lobby
    this.sons = new Map(); // sons próprios já recebidos dos convidados
  }

  // Emoji, chat ou som do anfitrião para todos.
  enviarSocial(m) {
    this.repassar({ ...m, nome: this.nome, assento: this.assento }, null);
  }

  repassar(m, menos) {
    for (const c of this.ativos()) {
      if (c === menos) continue;
      if (m.tipo === 'duelo' && !(c.jogando && c.assento === m.para)) continue; // só para o adversário
      try {
        // O conteúdo do papel só vai para quem foi acertado.
        const { desenho, imagem, ...resto } = m;
        c.conn.enviarSocial((desenho || imagem) && c.jogando && c.assento === m.para ? m : resto);
      } catch {
        /* caiu; o vigia remove */
      }
    }
  }

  // Nome e lugar são definidos aqui, para ninguém se passar por outro.
  receberSocial(c, bruta) {
    const m = validarSocial(bruta);
    if (!m) return;
    if (m.tipo === 'som' && m.som.startsWith('m-')) {
      if (m.dados) {
        if (this.sons.size >= 80 && !this.sons.has(m.som)) return;
        this.sons.set(m.som, m.dados);
      } else m.dados = this.sons.get(m.som);
      if (!m.dados) return;
    }
    if (m.tipo === 'papel' && (!(m.desenho || m.imagem) || !(c.jogando || c.assistindo) || (c.jogando && m.para === c.assento))) return;
    if (m.tipo === 'objeto' && (!(c.jogando || c.assistindo) || (c.jogando && m.para === c.assento))) return;
    if (['palpite', 'duelo'].includes(m.tipo) && (!c.jogando || m.para === c.assento)) return;
    if (m.tipo !== 'duelo' && !c.limite.pode(m.tipo)) return;
    const pronta = { ...m, nome: c.nome, assento: c.jogando ? c.assento : null };
    this.repassar(pronta, c);
    this.aoSocial(pronta);
  }

  async abrir() {
    await carregarPeer();
    for (let tentativa = 0; tentativa < 4; tentativa++) {
      const codigo = gerarCodigo();
      try {
        this.peer = await new Promise((resolve, reject) => {
          const p = new window.Peer(PREFIXO + codigo, opcoesPeer());
          p.on('open', () => resolve(p));
          p.on('error', (err) => {
            p.destroy();
            reject(err);
          });
        });
        this.codigo = codigo;
        break;
      } catch (err) {
        if (err.type !== 'unavailable-id') throw new Error(textoErro(err));
      }
    }
    if (!this.peer) throw new Error('Não foi possível criar a sala.');
    this.peer.on('connection', (conn) => this.receber(conn));
    // Quem para de dar sinal (aba fechada, internet caiu) sai da sala.
    this.vigia = setInterval(() => {
      const agora = Date.now();
      for (const c of [...this.convidados]) if (agora - c.visto > 12000) this.remover(c);
    }, 3000);
    this.peer.on('disconnected', () => {
      try {
        this.peer.reconnect();
      } catch {
        /* segue sem novos convidados */
      }
    });
  }

  remover(convidado) {
    if (convidado.removido) return;
    convidado.removido = true;
    convidado.ativo = false;
    for (const f of convidado.ouvintes) f({ t: 'saiu' });
    this.convidados = this.convidados.filter((c) => c !== convidado);
    try {
      convidado.conn.close();
    } catch {
      /* já fechada */
    }
    this.enviarLobby();
    this.aoMudar();
  }

  receber(bruta) {
    const conn = new Canal(bruta);
    // Folga no limite: a internet pode juntar mensagens que saíram espaçadas.
    const convidado = { conn, nome: 'Amigo', ativo: false, jogando: false, assento: null, ouvintes: new Set(), visto: Date.now(), limite: new Limite(0.4) };
    bruta.on('data', (parte) => {
      convidado.visto = Date.now();
      const msg = conn.receber(parte);
      if (!msg) return;
      if (msg.t === 'social') {
        if (convidado.ativo) this.receberSocial(convidado, msg.m);
        return;
      }
      if (msg && msg.t === 'pulso') {
        try {
          conn.send({ t: 'pulso' });
        } catch {
          /* caiu */
        }
        return;
      }
      if (msg && msg.t === 'oi') {
        if (convidado.ativo) return;
        if (msg.v !== VERSAO_REDE) {
          conn.send({ t: 'versao' });
          setTimeout(() => conn.close(), 300);
          return;
        }
        convidado.chave = String(msg.chave || '').slice(0, 40);
        // A mesma pessoa voltando: a conexão antiga sai de cena.
        const velho = convidado.chave && this.convidados.find((c) => c.chave === convidado.chave);
        if (velho) this.remover(velho);
        if (this.convidados.filter((c) => c.ativo).length >= MAX_AMIGOS) {
          conn.send({ t: 'cheia' });
          setTimeout(() => conn.close(), 300);
          return;
        }
        convidado.nome = this.nomeLivre(String(msg.nome || 'Amigo').trim().slice(0, 12) || 'Amigo');
        convidado.foto = validarFoto(msg.foto) ? msg.foto : '';
        convidado.assiste = !!this.escolhas.get(convidado.chave);
        convidado.ativo = true;
        this.convidados.push(convidado);
        const lugar = convidado.chave && this.remotos.find((r) => r.chave === convidado.chave);
        if (lugar) {
          lugar.retomar(convidado);
          return;
        }
        this.enviarLobby();
        if (this.palco) this.palco(convidado);
        this.aoMudar();
        return;
      }
      if (msg.t === 'assistir') {
        if (!convidado.ativo) return;
        convidado.assiste = !!msg.v;
        this.escolhas.set(convidado.chave, convidado.assiste);
        this.enviarLobby();
        this.aoMudar();
        return;
      }
      for (const f of convidado.ouvintes) f(msg);
    });
    bruta.on('close', () => this.remover(convidado));
  }

  ativos() {
    return this.convidados.filter((c) => c.ativo);
  }

  // Dois nomes iguais confundiriam o placar e o ranking.
  nomeLivre(nome) {
    const usados = new Set([this.nome, ...this.ativos().map((c) => c.nome)].map((n) => n.toLowerCase()));
    if (!usados.has(nome.toLowerCase())) return nome;
    for (let k = 2; ; k++) {
      const n = `${nome.slice(0, 10)} ${k}`;
      if (!usados.has(n.toLowerCase())) return n;
    }
  }

  enviarLobby(resumo = null) {
    if (resumo !== null) this.resumo = resumo;
    const joga = (c) => (this.jogam ? this.jogam.includes(c) : true);
    const pessoas = [{ nome: this.nome, foto: this.foto, joga: joga(null) }, ...this.ativos().map((c) => ({ nome: c.nome, foto: c.foto, joga: joga(c) }))];
    for (const c of this.ativos()) if (!c.jogando) c.conn.send({ t: 'lobby', pessoas, assiste: c.assiste, resumo: this.resumo || '', ...this.lobbyExtra });
  }

  fechar() {
    for (const c of this.convidados) {
      try {
        c.conn.send({ t: 'fechou' });
      } catch {
        /* já saiu */
      }
    }
    clearInterval(this.vigia);
    setTimeout(() => this.peer && this.peer.destroy(), 300);
  }
}

// Visão pública de um assento para enviar ao convidado.
// O histórico fica de fora: a tela não usa e ele cresce a cada jogada.
const semHistorico = (v) => ({ ...v, historico: undefined });
export function retrato(partida, assento) {
  return {
    visao: semHistorico(partida.visaoDe(assento)),
    vencedores: partida.vencedores || null,
  };
}

// O que a plateia recebe: a mesa vista do lugar 0, sem nada que só ele saiba.
export function retratoPlateia(partida) {
  const v = semHistorico(partida.visaoDe(0));
  // No 21 as mãos são abertas para todos.
  const mao = v.jogo === 'vinteum' ? v.mao : v.mao.map((_, k) => ({ id: -1 - k, valor: 2, naipe: 'P', a: 0, b: 0, coringa: false, cor: null, tipo: 'coringa' }));
  return {
    visao: { ...v, mao, maosVistas: null, passe: null, maoParceiro: null, legais: [], minhaReceita: null },
    vencedores: partida.vencedores || null,
  };
}

// Jogador remoto do lado do anfitrião: repassa os pedidos do motor ao
// convidado. Se ele sair, um bot assume o lugar.
export class AgenteRemoto {
  constructor(convidado, assento, criarSubstituto, aoSair) {
    this.c = convidado;
    this.assento = assento;
    this.chave = convidado.chave;
    this.nome = convidado.nome;
    this.n = 0;
    this.pendentes = new Map();
    this.substituto = null;
    this.criarSubstituto = criarSubstituto;
    this.aoSair = aoSair;
    this.ouvinte = (msg) => {
      if (msg.t === 'saiu') return this.assumirBot();
      if (msg.t === 'resposta' || msg.t === 'ack') {
        const p = this.pendentes.get(msg.n);
        if (p) {
          this.pendentes.delete(msg.n);
          p(msg.valor);
        }
      }
    };
    this.ligar(convidado);
    // Repassa os métodos da interface de jogador de todos os jogos.
    for (const metodo of ['decidirJogarOuCorrer', 'escolherCompra', 'escolherDescarte', 'quererFurar', 'escolherPasse', 'escolherCarta', 'escolherAcao', 'escolherTruco', 'responderTruco', 'decidirOnze', 'escolherPedra', 'apostar21', 'jogar21', 'jogarUltima', 'reagirUltima', 'darLance', 'usarReceita']) {
      this[metodo] = (v, sinal) => this.pedir(metodo, v, sinal);
    }
  }

  ligar(convidado) {
    this.c = convidado;
    convidado.ouvintes.add(this.ouvinte);
    convidado.jogando = true;
    convidado.assento = this.assento;
  }

  // A pessoa voltou: recebe a partida como está e o bot devolve o lugar.
  // Uma jogada que o bot já estava pensando ainda é dele.
  retomar(convidado) {
    convidado.nome = this.nome;
    this.ligar(convidado);
    this.substituto = null;
    this.aoVoltar(this);
  }

  assumirBot() {
    if (this.substituto) return;
    this.substituto = this.criarSubstituto();
    this.c.jogando = false;
    for (const [n, resolver] of this.pendentes) {
      this.pendentes.delete(n);
      resolver(undefined);
    }
    this.aoSair(this.assento);
  }

  enviar(msg) {
    try {
      this.c.conn.send(msg);
    } catch {
      this.assumirBot();
    }
  }

  pedir(metodo, v, sinal) {
    if (this.substituto) return this.substituto[metodo](v, sinal);
    const n = ++this.n;
    return new Promise((resolve) => {
      this.pendentes.set(n, (valor) => {
        if (valor === undefined && this.substituto) resolve(this.substituto[metodo](v, sinal));
        else resolve(valor);
      });
      this.enviar({ t: 'pedido', n, metodo, v: semHistorico(v) });
      if (sinal) sinal.addEventListener('abort', () => this.enviar({ t: 'abortar', n }), { once: true });
    });
  }

  // Envia um evento e espera o convidado terminar de mostrar (animação, resumo).
  evento(e, partida) {
    if (this.substituto) {
      if (this.substituto.observar) this.substituto.observar(e, this.assento);
      return Promise.resolve();
    }
    const n = ++this.n;
    return new Promise((resolve) => {
      this.pendentes.set(n, resolve);
      this.enviar({ t: 'evento', n, e, s: retrato(partida, this.assento) });
    });
  }

  encerrar() {
    this.c.ouvintes.delete(this.ouvinte);
    this.c.jogando = false;
  }
}

// ---------------------------------------------------------------------------
// Convidado
// ---------------------------------------------------------------------------
export class Convidado {
  constructor(nome, { foto = '', chave = '' } = {}) {
    this.nome = nome;
    this.foto = foto;
    this.chave = chave;
    this.peer = null;
    this.conn = null;
    this.aoMensagem = () => {};
    this.aoCair = () => {};
    this.aoSocial = () => {};
  }

  enviarSocial(m) {
    try {
      this.conn.enviarSocial(m);
    } catch {
      /* conexão caiu */
    }
  }

  async entrar(codigo) {
    await carregarPeer();
    this.peer = await new Promise((resolve, reject) => {
      const p = new window.Peer(opcoesPeer());
      p.on('open', () => resolve(p));
      p.on('error', (err) => reject(new Error(textoErro(err))));
    });
    const bruta = await new Promise((resolve, reject) => {
      const conn = this.peer.connect(PREFIXO + codigo.toUpperCase(), { reliable: true, serialization: 'json' });
      const tempo = setTimeout(() => reject(new Error('Não foi possível conectar. Confira o código.')), 15000);
      this.peer.on('error', (err) => {
        clearTimeout(tempo);
        reject(new Error(textoErro(err)));
      });
      conn.on('open', () => {
        clearTimeout(tempo);
        resolve(conn);
      });
    });
    this.conn = new Canal(bruta);
    this.visto = Date.now();
    bruta.on('data', (parte) => {
      this.visto = Date.now();
      const msg = this.conn.receber(parte);
      if (!msg || msg.t === 'pulso') return;
      if (msg.t === 'social') {
        const m = validarSocial(msg.m);
        if (m) this.aoSocial({ ...m, nome: String(msg.m.nome || 'Amigo').slice(0, 12), assento: Number.isInteger(msg.m.assento) ? msg.m.assento : null });
        return;
      }
      this.aoMensagem(msg);
    });
    bruta.on('close', () => this.cair());
    this.conn.send({ t: 'oi', v: VERSAO_REDE, nome: this.nome, foto: this.foto, chave: this.chave });
    // Sinal de vida nos dois sentidos: o anfitrião também responde.
    this.pulso = setInterval(() => {
      this.enviar({ t: 'pulso' });
      if (Date.now() - this.visto > 15000) this.cair();
    }, 3000);
  }

  cair() {
    if (this.caiu) return;
    this.caiu = true;
    clearInterval(this.pulso);
    this.aoCair();
  }

  enviar(msg) {
    try {
      this.conn.send(msg);
    } catch {
      /* conexão caiu */
    }
  }

  sair() {
    this.caiu = true;
    clearInterval(this.pulso);
    try {
      this.conn && this.conn.close();
      this.peer && this.peer.destroy();
    } catch {
      /* já fechado */
    }
  }
}

// Cópia da partida no aparelho do convidado, montada a partir da visão
// que o anfitrião envia. As interfaces leem dela como se fosse a partida real.
export class PartidaEspelho {
  constructor(assento) {
    this.assento = assento;
    this.v = null;
    this.jogadores = [];
    this.times = [];
    this.passes = [];
    this.opcoes = {};
    this.historico = [];
    this.vencedores = null;
    this.numeroMao = 0;
  }

  atualizar(s) {
    if (!s || !s.visao) return;
    const v = s.visao;
    this.v = v;
    this.jogadores = v.jogadores.map((p) => ({ ...p }));
    this.opcoes = v.opcoes || {};
    this.times = v.times || [];
    this.numeroMao = v.numeroMao || 0;
    this.vencedores = s.vencedores || null;
    if (v.jogo === 'copas') {
      this.passes = this.jogadores.map((p) => ({ para: alvoDoPasse(p.indice, v.direcao) }));
      if (v.passe) this.passes[this.assento] = { ...this.passes[this.assento], ...v.passe };
    }
  }

  visaoDe() {
    return this.v;
  }

  ativos() {
    return this.jogadores.filter((p) => !p.eliminado);
  }
}
