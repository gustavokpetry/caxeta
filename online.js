// online.js — jogar online com amigos, sem servidor próprio.
// Quem cria a sala (anfitrião) roda o motor do jogo no próprio aparelho; os
// amigos se conectam direto a ele (WebRTC, pela biblioteca PeerJS, que usa o
// servidor gratuito do PeerJS só para os aparelhos se encontrarem).
// Cada convidado recebe apenas a própria visão do jogo e os eventos públicos.
import { alvoDoPasse } from './copas.js';

const PREFIXO = 'cartas-gkp-';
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
// Anfitrião
// ---------------------------------------------------------------------------
export class Sala {
  constructor(nome) {
    this.nome = nome;
    this.codigo = null;
    this.peer = null;
    this.convidados = []; // { conn, nome, ativo }
    this.aoMudar = () => {};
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

  receber(conn) {
    const convidado = { conn, nome: 'Amigo', ativo: false, jogando: false, ouvintes: new Set(), visto: Date.now() };
    conn.on('data', (msg) => {
      convidado.visto = Date.now();
      if (msg && msg.t === 'pulso') {
        try {
          conn.send({ t: 'pulso' });
        } catch {
          /* caiu */
        }
        return;
      }
      if (msg && msg.t === 'oi') {
        if (this.convidados.filter((c) => c.ativo).length >= 5) {
          conn.send({ t: 'cheia' });
          setTimeout(() => conn.close(), 300);
          return;
        }
        convidado.nome = String(msg.nome || 'Amigo').slice(0, 12);
        convidado.ativo = true;
        this.convidados.push(convidado);
        this.enviarLobby();
        this.aoMudar();
        return;
      }
      for (const f of convidado.ouvintes) f(msg);
    });
    conn.on('close', () => this.remover(convidado));
  }

  ativos() {
    return this.convidados.filter((c) => c.ativo);
  }

  enviarLobby(resumo = '') {
    const nomes = [this.nome, ...this.ativos().map((c) => c.nome)];
    for (const c of this.ativos()) c.conn.send({ t: 'lobby', nomes, resumo });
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
export function retrato(partida, assento) {
  return {
    visao: partida.visaoDe(assento),
    vencedores: partida.vencedores || null,
  };
}

// Jogador remoto do lado do anfitrião: repassa os pedidos do motor ao
// convidado. Se ele sair, um bot assume o lugar.
export class AgenteRemoto {
  constructor(convidado, assento, criarSubstituto, aoSair) {
    this.c = convidado;
    this.assento = assento;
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
    convidado.ouvintes.add(this.ouvinte);
    convidado.jogando = true;
    // Repassa os métodos da interface de jogador (Cacheta, Copas e Canastra).
    for (const metodo of ['decidirJogarOuCorrer', 'escolherCompra', 'escolherDescarte', 'quererFurar', 'escolherPasse', 'escolherCarta', 'escolherAcao']) {
      this[metodo] = (v, sinal) => this.pedir(metodo, v, sinal);
    }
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
      this.enviar({ t: 'pedido', n, metodo, v });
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
  constructor(nome) {
    this.nome = nome;
    this.peer = null;
    this.conn = null;
    this.aoMensagem = () => {};
    this.aoCair = () => {};
  }

  async entrar(codigo) {
    await carregarPeer();
    this.peer = await new Promise((resolve, reject) => {
      const p = new window.Peer(opcoesPeer());
      p.on('open', () => resolve(p));
      p.on('error', (err) => reject(new Error(textoErro(err))));
    });
    this.conn = await new Promise((resolve, reject) => {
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
    this.visto = Date.now();
    this.conn.on('data', (msg) => {
      this.visto = Date.now();
      if (msg && msg.t !== 'pulso') this.aoMensagem(msg);
    });
    this.conn.on('close', () => this.cair());
    this.conn.send({ t: 'oi', nome: this.nome });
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
