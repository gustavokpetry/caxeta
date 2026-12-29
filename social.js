// social.js — conversa durante o jogo online: chat, emojis e painel de sons.
// Os sons prontos são sintetizados no aparelho (nada para baixar). Os sons
// próprios viram um trecho curto e leve (mono, 16 kHz, 8 bits), que qualquer
// navegador consegue tocar, e ficam guardados só neste aparelho.
import { esc, vibrar } from './comum.js';

export const EMOJIS = ['😂', '🤣', '😎', '😡', '😭', '😱', '🤔', '🙄', '🤡', '👏', '👍', '👎', '🔥', '💩', '❤️', '🎉', '🍀', '🐢'];
const TAXA = 16000;
const DURACAO_MAX = 5; // segundos
const MAX_DADOS = Math.ceil((TAXA * DURACAO_MAX) / 3) * 4 + 8;
const MAX_MEUS = 12;
// Papel: traços em coordenadas inteiras de 0 a 300 (largura) por 0 a 360 (altura).
const CORES = ['#1d3c8f', '#c62828', '#2e7d32', '#1b1b1b'];
const PAPEL_L = 300;
const PAPEL_A = 360;
const MAX_TRACOS = 150;
const MAX_NUMEROS = 6000;
const TEMPO_PAPEL = 2500;
// Imagem no papel: JPEG reduzido, em base64.
const CHAVE_IMAGENS = 'cartas.imagens';
const MAX_IMAGENS = 8;
const MAX_IMAGEM = 110000;
const CHAVE_SONS = 'cartas.sons';
const CHAVE_MUDO = 'cartas.mudo';

// ---------------------------------------------------------------------------
// Sons prontos (Web Audio)
// ---------------------------------------------------------------------------
function nota(ctx, dest, { f, ate = f, t = 0, d = 0.2, tipo = 'sine', v = 0.3, vib = 0 }) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const t0 = ctx.currentTime + t;
  o.type = tipo;
  o.frequency.setValueAtTime(f, t0);
  if (ate !== f) o.frequency.exponentialRampToValueAtTime(ate, t0 + d);
  if (vib) {
    const l = ctx.createOscillator();
    const lg = ctx.createGain();
    l.frequency.value = 6;
    lg.gain.value = vib;
    l.connect(lg).connect(o.frequency);
    l.start(t0);
    l.stop(t0 + d);
  }
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(v, t0 + 0.012);
  g.gain.setValueAtTime(v, t0 + d * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  o.connect(g).connect(dest);
  o.start(t0);
  o.stop(t0 + d + 0.02);
}

function ruido(ctx, dest, { t = 0, d = 0.2, f = 1000, q = 0.7, tipo = 'bandpass', v = 0.4 }) {
  const n = Math.max(1, Math.floor(ctx.sampleRate * d));
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const x = buf.getChannelData(0);
  for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const b = ctx.createBiquadFilter();
  b.type = tipo;
  b.frequency.value = f;
  b.Q.value = q;
  const g = ctx.createGain();
  const t0 = ctx.currentTime + t;
  g.gain.setValueAtTime(v, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  s.connect(b).connect(g).connect(dest);
  s.start(t0);
}

export const SONS = {
  buzina: { vol: 1.5, nome: 'Buzina', emoji: '📯', tocar: (c, d) => [0, 0.18, 0.36].forEach((t, i) => [440, 554, 659].forEach((f) => nota(c, d, { f, t, d: i === 2 ? 0.9 : 0.14, tipo: 'sawtooth', v: 0.13 }))) },
  tambor: { nome: 'Ba dum tss', emoji: '🥁', tocar: (c, d) => {
    nota(c, d, { f: 190, ate: 90, d: 0.2, v: 0.7 });
    nota(c, d, { f: 140, ate: 60, t: 0.2, d: 0.25, v: 0.8 });
    ruido(c, d, { t: 0.5, d: 0.9, f: 7000, tipo: 'highpass', v: 0.35 });
  } },
  trombone: { vol: 2, nome: 'Fracasso', emoji: '📉', tocar: (c, d) => [[311, 0], [294, 0.35], [277, 0.7]].forEach(([f, t]) => nota(c, d, { f, t, d: 0.32, tipo: 'sawtooth', v: 0.22 })) || nota(c, d, { f: 262, ate: 220, t: 1.05, d: 1.2, tipo: 'sawtooth', v: 0.24, vib: 9 }) },
  vitoria: { vol: 2.4, nome: 'Vitória', emoji: '🏆', tocar: (c, d) => [[523, 0, 0.13], [523, 0.15, 0.13], [523, 0.3, 0.13], [659, 0.45, 0.3], [523, 0.77, 0.14], [784, 0.93, 0.8]].forEach(([f, t, dd]) => nota(c, d, { f, t, d: dd, tipo: 'square', v: 0.16 })) },
  suspense: { vol: 1.7, nome: 'Suspense', emoji: '😨', tocar: (c, d) => [[156, 0, 0.35], [147, 0.45, 0.35], [104, 0.95, 1.5]].forEach(([f, t, dd]) => [1, 1.19, 1.41, 2].forEach((m) => nota(c, d, { f: f * m, t, d: dd, tipo: 'sawtooth', v: 0.11 }))) },
  palmas: { vol: 3, nome: 'Palmas', emoji: '👏', tocar: (c, d) => { for (let i = 0; i < 60; i++) ruido(c, d, { t: Math.random() * 1.9, d: 0.05, f: 900 + Math.random() * 1400, q: 1.2, v: 0.35 }); } },
  grilo: { vol: 2.2, nome: 'Grilo', emoji: '🦗', tocar: (c, d) => { for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) nota(c, d, { f: 4300, t: k * 0.6 + i * 0.055, d: 0.045, v: 0.2 }); } },
  pum: { vol: 1.8, nome: 'Pum', emoji: '💨', tocar: (c, d) => { for (let i = 0; i < 16; i++) nota(c, d, { f: 105 - i * 2.5 + Math.random() * 22, t: i * 0.042, d: 0.055, tipo: 'sawtooth', v: 0.32 }); } },
  explosao: { vol: 0.8, nome: 'Explosão', emoji: '💥', tocar: (c, d) => {
    ruido(c, d, { d: 1.5, f: 700, tipo: 'lowpass', v: 1 });
    nota(c, d, { f: 120, ate: 30, d: 0.9, v: 0.7 });
  } },
  boing: { vol: 1.2, nome: 'Boing', emoji: '🤸', tocar: (c, d) => nota(c, d, { f: 160, ate: 620, d: 0.6, tipo: 'triangle', v: 0.5, vib: 45 }) },
  errado: { vol: 1.5, nome: 'Errado', emoji: '❌', tocar: (c, d) => [0, 0.28].forEach((t) => [150, 157].forEach((f) => nota(c, d, { f, t, d: t ? 0.55 : 0.2, tipo: 'square', v: 0.16 }))) },
  moeda: { vol: 1.4, nome: 'Dinheiro', emoji: '🤑', tocar: (c, d) => {
    ruido(c, d, { d: 0.07, f: 3000, v: 0.4 });
    [[1319, 0.08, 0.1], [1760, 0.18, 0.7], [2217, 0.18, 0.5]].forEach(([f, t, dd]) => nota(c, d, { f, t, d: dd, v: 0.22 }));
  } },
};

// ---------------------------------------------------------------------------
// Sons próprios: qualquer áudio -> trecho curto em µ-law (texto base64)
// ---------------------------------------------------------------------------
function codificar(x) {
  let s = '';
  for (let i = 0; i < x.length; i++) {
    const a = Math.max(-1, Math.min(1, x[i]));
    const m = (Math.sign(a) * Math.log1p(255 * Math.abs(a))) / Math.log(256);
    s += String.fromCharCode(Math.round((m + 1) * 127.5));
  }
  return btoa(s);
}

function decodificar(dados) {
  const s = atob(dados);
  const x = new Float32Array(s.length);
  for (let i = 0; i < s.length; i++) {
    const m = s.charCodeAt(i) / 127.5 - 1;
    x[i] = (Math.sign(m) * (Math.pow(256, Math.abs(m)) - 1)) / 255;
  }
  return x;
}

async function converter(ctx, arrayBuffer) {
  const buf = await ctx.decodeAudioData(arrayBuffer);
  // Pula o silêncio do começo.
  const x = buf.getChannelData(0);
  let ini = 0;
  while (ini < x.length && Math.abs(x[ini]) < 0.01) ini++;
  if (ini >= x.length) throw new Error('O áudio está sem som.');
  const inicio = Math.max(0, ini / buf.sampleRate - 0.03);
  const dur = Math.min(DURACAO_MAX, buf.duration - inicio);
  const off = new OfflineAudioContext(1, Math.max(1, Math.floor(dur * TAXA)), TAXA);
  const src = off.createBufferSource();
  src.buffer = buf;
  src.connect(off.destination);
  src.start(0, inicio);
  const y = (await off.startRendering()).getChannelData(0);
  let pico = 0;
  for (const a of y) pico = Math.max(pico, Math.abs(a));
  const ganho = pico > 0 ? Math.min(8, 0.85 / pico) : 1; // volume parecido entre os sons
  return codificar(y.map((a) => a * ganho));
}

// Desenho: [[cor, x, y, x, y, ...], ...]
function validarDesenho(d) {
  if (!Array.isArray(d) || !d.length || d.length > MAX_TRACOS) return null;
  let total = 0;
  for (const t of d) {
    if (!Array.isArray(t) || t.length < 3 || t.length % 2 === 0) return null;
    total += t.length;
    if (total > MAX_NUMEROS || !CORES[t[0]]) return null;
    if (!t.every((n) => Number.isInteger(n) && n >= 0 && n <= PAPEL_A)) return null;
  }
  return d;
}

const validarImagem = (d) => typeof d === 'string' && d.length <= MAX_IMAGEM && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(d);

function carregarImagem(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('imagem inválida'));
    img.src = src;
  });
}
const abrirImagem = (dados) => carregarImagem('data:image/jpeg;base64,' + dados);

// Reduz a foto até caber no papel e no limite de envio.
async function reduzirImagem(arquivo) {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = await carregarImagem(url);
    const L = img.naturalWidth || PAPEL_L;
    const A = img.naturalHeight || PAPEL_A;
    for (const [lado, q] of [[1.8, 0.72], [1.5, 0.6], [1.2, 0.5], [0.9, 0.4]]) {
      const e = Math.min((PAPEL_L * lado) / L, (PAPEL_A * lado) / A);
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(L * e));
      cv.height = Math.max(1, Math.round(A * e));
      const c = cv.getContext('2d');
      c.fillStyle = '#fbf7e8'; // fundo de papel para imagens transparentes
      c.fillRect(0, 0, cv.width, cv.height);
      c.drawImage(img, 0, 0, cv.width, cv.height);
      const dados = cv.toDataURL('image/jpeg', q).split(',')[1];
      if (validarImagem(dados)) return dados;
    }
    throw new Error('imagem grande demais');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function pintar(canvas, desenho, img = null) {
  const c = canvas.getContext('2d');
  c.setTransform(canvas.width / PAPEL_L, 0, 0, canvas.height / PAPEL_A, 0, 0);
  c.clearRect(0, 0, PAPEL_L, PAPEL_A);
  if (img) {
    const e = Math.min(PAPEL_L / img.naturalWidth, PAPEL_A / img.naturalHeight);
    const w = img.naturalWidth * e;
    const h = img.naturalHeight * e;
    c.drawImage(img, (PAPEL_L - w) / 2, (PAPEL_A - h) / 2, w, h);
  }
  c.lineWidth = 6;
  c.lineCap = c.lineJoin = 'round';
  for (const t of desenho) {
    c.strokeStyle = CORES[t[0]];
    c.beginPath();
    c.moveTo(t[1], t[2]);
    c.lineTo(t[1], t[2]);
    for (let i = 3; i < t.length; i += 2) c.lineTo(t[i], t[i + 1]);
    c.stroke();
  }
}

// Confere tudo que chega de outro aparelho antes de usar.
export function validarSocial(m) {
  if (!m || typeof m !== 'object') return null;
  if (m.tipo === 'emoji') return EMOJIS.includes(m.emoji) ? { tipo: 'emoji', emoji: m.emoji } : null;
  if (m.tipo === 'chat') {
    const texto = typeof m.texto === 'string' ? m.texto.trim().slice(0, 200) : '';
    return texto ? { tipo: 'chat', texto } : null;
  }
  if (m.tipo === 'corrida') {
    return Number.isInteger(m.pontos) && m.pontos >= 0 && m.pontos < 1e6 ? { tipo: 'corrida', pontos: m.pontos } : null;
  }
  if (m.tipo === 'papel') {
    if (!Number.isInteger(m.para) || m.para < 0 || m.para > 5) return null;
    const r = { tipo: 'papel', para: m.para };
    if (m.desenho !== undefined) {
      r.desenho = validarDesenho(m.desenho);
      if (!r.desenho) return null;
    }
    if (m.imagem !== undefined) {
      if (!validarImagem(m.imagem)) return null;
      r.imagem = m.imagem;
    }
    return r;
  }
  if (m.tipo === 'som') {
    if (typeof m.som !== 'string') return null;
    if (Object.hasOwn(SONS, m.som)) return { tipo: 'som', som: m.som };
    if (!/^m-[a-z0-9]{6,24}$/.test(m.som)) return null;
    const r = { tipo: 'som', som: m.som, titulo: String(m.titulo || 'Áudio').slice(0, 14) };
    if (m.dados !== undefined) {
      if (typeof m.dados !== 'string' || m.dados.length > MAX_DADOS || !/^[A-Za-z0-9+/]+={0,2}$/.test(m.dados)) return null;
      r.dados = m.dados;
    }
    return r;
  }
  return null;
}

// Evita enxurrada: intervalo mínimo entre mensagens do mesmo tipo.
const INTERVALO = { emoji: 350, chat: 400, som: 1500, papel: 4000, corrida: 800 };
export class Limite {
  constructor(folga = 1) {
    this.folga = folga;
    this.ultimo = {};
  }
  pode(tipo) {
    const agora = Date.now();
    if (agora - (this.ultimo[tipo] || 0) < INTERVALO[tipo] * this.folga) return false;
    this.ultimo[tipo] = agora;
    return true;
  }
}

// ---------------------------------------------------------------------------
// Interface: fica por cima de todas as telas enquanto a sala estiver aberta
// ---------------------------------------------------------------------------
export class Social {
  // enviar(msg): manda aos outros. rectDe(assento): onde a pessoa está na mesa.
  // alvos(): pessoas na partida em quem dá para tacar papel. euSou(assento): sou eu?
  constructor({ nome, enviar, rectDe, alvos, euSou }) {
    this.alvos = alvos;
    this.euSou = euSou;
    this.desenho = [];
    this.imagem = null; // { id, dados, img } no papel
    this.imagens = [];
    this.cor = 0;
    this.nome = nome;
    this.enviar = enviar;
    this.rectDe = rectDe;
    this.limite = new Limite();
    this.naoLidas = 0;
    this.aba = null;
    this.tocando = new Set();
    this.recebidos = new Map();
    this.mudo = false;
    this.meus = [];
    try {
      this.mudo = localStorage.getItem(CHAVE_MUDO) === '1';
      const l = JSON.parse(localStorage.getItem(CHAVE_SONS));
      if (Array.isArray(l)) this.meus = l.filter((s) => s && s.dados && validarSocial({ tipo: 'som', som: s.id, dados: s.dados }));
      const im = JSON.parse(localStorage.getItem(CHAVE_IMAGENS));
      if (Array.isArray(im)) this.imagens = im.filter((x) => x && typeof x.id === 'string' && /^[a-z0-9]+$/.test(x.id) && validarImagem(x.dados));
    } catch {
      /* sem armazenamento */
    }
    this.el = document.createElement('div');
    this.el.className = 'social';
    this.el.innerHTML = `
      <div class="social-barra">
        <button class="icone" data-aba="chat" aria-label="Chat">💬<span class="bolinha" hidden></span></button>
        <button class="icone" data-aba="reacoes" aria-label="Emojis e sons">😄</button>
        <button class="icone" data-aba="papel" aria-label="Desenhar e tacar papel">✏️</button>
      </div>
      <section class="social-painel" data-painel="chat" hidden>
        <div class="chat-lista"><p class="chat-vazio">Nenhuma mensagem ainda.</p></div>
        <form class="chat-form"><input class="campo" maxlength="200" placeholder="Mensagem" autocomplete="off" enterkeyhint="send"><button class="botao principal" aria-label="Enviar">➤</button></form>
      </section>
      <section class="social-painel" data-painel="reacoes" hidden>
        <div class="emojis">${EMOJIS.map((e) => `<button data-emoji="${e}">${e}</button>`).join('')}</div>
        <div class="sons-topo"><b>Sons</b><button class="botao pequeno" data-mudo></button></div>
        <div class="sons">${Object.entries(SONS).map(([id, s]) => `<button data-som="${id}"><i>${s.emoji}</i>${s.nome}</button>`).join('')}</div>
        <div class="sons-topo"><b>Meus sons</b></div>
        <div class="sons meus"></div>
        <div class="linha-botoes">
          <button class="botao pequeno" data-gravar>🎙️ Gravar</button>
          <button class="botao pequeno" data-arquivo>📁 Enviar arquivo</button>
        </div>
        <input type="file" accept="audio/*" hidden>
        <p class="social-aviso" role="status"></p>
      </section>
      <section class="social-painel painel-papel" data-painel="papel" hidden>
        <canvas class="folha" width="${PAPEL_L * 2}" height="${PAPEL_A * 2}"></canvas>
        <div class="papel-lado">
          <div class="canetas">${CORES.map((c, i) => `<button data-cor="${i}" style="--c:${c}" aria-label="Cor ${i + 1}"></button>`).join('')}</div>
          <div class="linha-botoes"><button class="botao pequeno" data-desfazer>Desfazer</button><button class="botao pequeno" data-limpar>Limpar</button></div>
          <div class="imagens"></div>
          <input type="file" accept="image/*" class="arq-img" hidden>
          <b>Tacar em</b>
          <div class="alvos"></div>
          <p class="social-aviso" role="status"></p>
        </div>
      </section>
      <div class="social-flutua"></div>
      <div class="colados"></div>`;
    document.body.appendChild(this.el);
    document.body.classList.add('com-social');
    this.ligar();
    this.desenharMeus();
    this.desenharMudo();
    this.ligarPapel();
    // O navegador só libera som depois de um toque na tela.
    this.destravar = () => {
      const c = this.audio();
      if (c && c.state === 'suspended') c.resume().catch(() => {});
    };
    document.addEventListener('pointerdown', this.destravar);
  }

  $(s) {
    return this.el.querySelector(s);
  }

  ligar() {
    this.$('.social-barra').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-aba]');
      if (b) this.abrir(this.aba === b.dataset.aba ? null : b.dataset.aba);
    });
    this.foraDoPainel = (ev) => {
      if (this.aba && !this.el.contains(ev.target)) this.abrir(null);
    };
    document.addEventListener('pointerdown', this.foraDoPainel);
    this.$('.chat-form').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const inp = this.$('.chat-form input');
      if (this.mandar({ tipo: 'chat', texto: inp.value })) inp.value = '';
      inp.focus();
    });
    this.$('[data-painel="reacoes"]').addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.emoji) this.mandar({ tipo: 'emoji', emoji: b.dataset.emoji });
      else if (b.dataset.som) this.mandar({ tipo: 'som', som: b.dataset.som });
      else if (b.dataset.meu) {
        const s = this.meus.find((x) => x.id === b.dataset.meu);
        if (s) this.mandar({ tipo: 'som', som: s.id, titulo: s.nome, dados: s.dados });
      } else if (b.dataset.apagar) this.apagar(b.dataset.apagar);
      else if ('mudo' in b.dataset) this.alternarMudo();
      else if ('gravar' in b.dataset) this.gravar();
      else if ('arquivo' in b.dataset) this.$('input[type=file]').click();
    });
    this.$('input[type=file]').addEventListener('change', async (ev) => {
      const f = ev.target.files[0];
      ev.target.value = '';
      if (!f) return;
      if (f.size > 20e6) return this.aviso('Arquivo muito grande (máximo 20 MB).');
      await this.adicionar(await f.arrayBuffer(), f.name.replace(/\.[^.]+$/, ''));
    });
  }

  abrir(aba) {
    this.aba = aba;
    for (const p of this.el.querySelectorAll('.social-painel')) p.hidden = p.dataset.painel !== aba;
    if (aba === 'papel') this.desenharAlvos();
    if (aba === 'chat') {
      this.naoLidas = 0;
      this.desenharBolinha();
      const l = this.$('.chat-lista');
      l.scrollTop = l.scrollHeight;
    }
  }

  desenharBolinha() {
    const b = this.$('.bolinha');
    b.hidden = !this.naoLidas;
    b.textContent = this.naoLidas > 9 ? '9+' : this.naoLidas;
  }

  aviso(texto) {
    for (const el of this.el.querySelectorAll('.social-aviso')) el.textContent = texto;
  }

  mandar(bruta) {
    const m = validarSocial(bruta);
    if (!m || !this.limite.pode(m.tipo)) return false;
    this.enviar(m);
    this.mostrar({ ...m, nome: this.nome, meu: true });
    return true;
  }

  // m já validada, com { nome, assento, meu }.
  mostrar(m) {
    if (m.tipo === 'chat') {
      const l = this.$('.chat-lista');
      const vazio = l.querySelector('.chat-vazio');
      if (vazio) vazio.remove();
      const p = document.createElement('p');
      p.className = m.meu ? 'chat-msg meu' : 'chat-msg';
      p.innerHTML = `<b>${esc(m.nome)}</b>${esc(m.texto)}`;
      l.appendChild(p);
      while (l.children.length > 100) l.firstElementChild.remove();
      l.scrollTop = l.scrollHeight;
      if (this.aba !== 'chat') {
        if (!m.meu) this.naoLidas++;
        this.desenharBolinha();
        this.balao(m, esc(m.texto), 'fala', Math.min(7000, 2800 + m.texto.length * 45));
      }
    } else if (m.tipo === 'corrida') {
      if (!m.meu) this.balao(m, `🏃 ${m.pontos}`, 'fala', 2000);
    } else if (m.tipo === 'papel') {
      this.voarPapel(m);
    } else if (m.tipo === 'emoji') {
      this.balao(m, m.emoji, 'emoji', 2200);
    } else if (m.tipo === 'som') {
      if (m.dados) this.recebidos.set(m.som, m.dados);
      const pronto = SONS[m.som];
      this.balao(m, `🔊 ${esc(pronto ? pronto.nome : m.titulo)}`, 'fala', 2200);
      this.tocar(m.som, m.dados || this.recebidos.get(m.som));
    }
  }

  // Aparece em cima de quem mandou; fora da mesa, no alto da tela com o nome.
  balao(m, html, classe, ms) {
    const r = m.assento === undefined || m.assento === null ? null : this.rectDe(m.assento);
    const b = document.createElement('div');
    b.className = `balao ${classe}`;
    b.innerHTML = r ? html : `<small>${esc(m.nome)}</small> ${html}`;
    this.$('.social-flutua').appendChild(b);
    const W = window.innerWidth;
    const H = window.innerHeight;
    const cx = r ? r.left + r.width / 2 : W / 2;
    // O próprio balão sobe um pouco, para não cobrir as cartas da mão.
    const cy = r ? r.top + r.height / 2 - (m.meu ? r.height * 1.4 : 0) : H * 0.2;
    const w = b.offsetWidth;
    const h = b.offsetHeight;
    b.style.left = Math.max(6, Math.min(W - w - 6, cx - w / 2)) + 'px';
    b.style.top = Math.max(6, Math.min(H - h - 6, cy - h / 2)) + 'px';
    b.style.animationDuration = ms + 'ms';
    setTimeout(() => b.remove(), ms);
  }

  // --- Papel ----------------------------------------------------------------
  ligarPapel() {
    const folha = this.$('.folha');
    let traco = null;
    let pid = null;
    const ponto = (ev) => {
      const r = folha.getBoundingClientRect();
      const lim = (v, max) => Math.max(0, Math.min(max, Math.round(v)));
      return [lim(((ev.clientX - r.left) / r.width) * PAPEL_L, PAPEL_L), lim(((ev.clientY - r.top) / r.height) * PAPEL_A, PAPEL_A)];
    };
    const numeros = () => this.desenho.reduce((s, t) => s + t.length, 0);
    folha.addEventListener('pointerdown', (ev) => {
      if (traco || ev.button > 0) return;
      ev.preventDefault();
      if (this.desenho.length >= MAX_TRACOS || numeros() > MAX_NUMEROS - 10) return this.aviso('O papel está cheio.');
      this.aviso('');
      pid = ev.pointerId;
      folha.setPointerCapture(pid);
      traco = [this.cor, ...ponto(ev)];
      this.desenho.push(traco);
      this.repintar();
    });
    folha.addEventListener('pointermove', (ev) => {
      if (!traco || ev.pointerId !== pid) return;
      const [x, y] = ponto(ev);
      const n = traco.length;
      if (Math.hypot(x - traco[n - 2], y - traco[n - 1]) < 3 || numeros() > MAX_NUMEROS - 4) return;
      traco.push(x, y);
      this.repintar();
    });
    const fim = (ev) => {
      if (ev.pointerId === pid) traco = null;
    };
    folha.addEventListener('pointerup', fim);
    folha.addEventListener('pointercancel', fim);
    this.repintar = () => pintar(folha, this.desenho, this.imagem && this.imagem.img);
    this.$('.arq-img').addEventListener('change', (ev) => {
      const f = ev.target.files[0];
      ev.target.value = '';
      if (f) this.novaImagem(f);
    });
    this.desenharImagens();
    const marcar = () => {
      for (const b of this.el.querySelectorAll('[data-cor]')) b.classList.toggle('ativo', Number(b.dataset.cor) === this.cor);
    };
    marcar();
    this.$('.papel-lado').addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.cor) {
        this.cor = Number(b.dataset.cor);
        marcar();
      } else if ('desfazer' in b.dataset) this.desenho.pop();
      else if ('limpar' in b.dataset) {
        this.desenho = [];
        this.imagem = null;
        this.desenharImagens();
      } else if ('novaImagem' in b.dataset) this.$('.arq-img').click();
      else if (b.dataset.imagem) this.usarImagem(b.dataset.imagem);
      else if (b.dataset.apagarImagem) this.apagarImagem(b.dataset.apagarImagem);
      else if (b.dataset.alvo) return this.tacar(Number(b.dataset.alvo));
      this.repintar();
    });
  }

  // Imagens salvas neste aparelho; tocar põe no papel, tocar de novo tira.
  desenharImagens() {
    const ativa = this.imagem && this.imagem.id;
    this.$('.imagens').innerHTML =
      this.imagens
        .map((x) => `<span class="mini-imagem ${x.id === ativa ? 'ativa' : ''}"><button data-imagem="${x.id}" aria-label="Usar imagem"><img src="data:image/jpeg;base64,${x.dados}" alt=""></button><button class="apagar" data-apagar-imagem="${x.id}" aria-label="Apagar imagem">✕</button></span>`)
        .join('') + '<button class="botao pequeno" data-nova-imagem>🖼️ Imagem</button>';
  }

  salvarImagens(lista) {
    try {
      localStorage.setItem(CHAVE_IMAGENS, JSON.stringify(lista));
    } catch {
      return false;
    }
    this.imagens = lista;
    return true;
  }

  async novaImagem(arquivo) {
    if (arquivo.size > 40e6) return this.aviso('Imagem muito grande (máximo 40 MB).');
    this.aviso('Preparando a imagem…');
    try {
      const dados = await reduzirImagem(arquivo);
      const nova = { id: Date.now().toString(36), dados };
      this.imagem = { ...nova, img: await abrirImagem(dados) };
      if (this.fechado) return;
      // Sem espaço para guardar, ela ainda pode ser usada desta vez.
      const cheia = this.imagens.length >= MAX_IMAGENS;
      const salvou = !cheia && this.salvarImagens([...this.imagens, nova]);
      this.aviso(cheia ? `Já há ${MAX_IMAGENS} salvas; esta vale só agora.` : salvou ? '' : 'Sem espaço para salvar; esta vale só agora.');
    } catch {
      this.aviso('Não consegui abrir essa imagem. Tente JPG ou PNG.');
    }
    this.desenharImagens();
    this.repintar();
  }

  async usarImagem(id) {
    const x = this.imagens.find((y) => y.id === id);
    if (!x) return;
    if (this.imagem && this.imagem.id === id) this.imagem = null;
    else {
      try {
        this.imagem = { ...x, img: await abrirImagem(x.dados) };
      } catch {
        return this.aviso('Não consegui abrir essa imagem.');
      }
    }
    this.desenharImagens();
    this.repintar();
  }

  apagarImagem(id) {
    if (!confirm('Apagar esta imagem?')) return;
    this.salvarImagens(this.imagens.filter((x) => x.id !== id));
    if (this.imagem && this.imagem.id === id) this.imagem = null;
    this.desenharImagens();
    this.repintar();
  }

  desenharAlvos() {
    const l = this.alvos();
    this.$('.alvos').innerHTML = l.length
      ? l.map((p) => `<button class="botao principal pequeno" data-alvo="${p.assento}">${esc(p.nome)}</button>`).join('')
      : '<p class="chat-vazio">Só durante a partida, em outra pessoa da sala.</p>';
  }

  tacar(para) {
    if (!this.desenho.length && !this.imagem) return this.aviso('Desenhe algo ou escolha uma imagem.');
    if (!this.alvos().some((p) => p.assento === para)) return this.desenharAlvos();
    const papel = { tipo: 'papel', para };
    if (this.desenho.length) papel.desenho = this.desenho;
    if (this.imagem) papel.imagem = this.imagem.dados;
    if (!this.mandar(papel)) return this.aviso('Espere um pouco para tacar outro.');
    this.desenho = [];
    this.imagem = null;
    this.desenharImagens();
    this.repintar();
    this.aviso('');
    this.abrir(null);
  }

  // Todos veem a bolinha voar; só quem foi acertado recebe o desenho.
  async voarPapel(m) {
    const de = m.assento === undefined || m.assento === null ? null : this.rectDe(m.assento);
    const para = this.rectDe(m.para);
    if (de && para) {
      const b = document.createElement('div');
      b.className = 'bolinha-papel';
      this.$('.social-flutua').appendChild(b);
      const c = (r) => [r.left + r.width / 2 - b.offsetWidth / 2, r.top + r.height / 2 - b.offsetHeight / 2];
      const [x0, y0] = c(de);
      const [x1, y1] = c(para);
      const alto = Math.min(y0, y1) - 60;
      await b
        .animate(
          [
            { transform: `translate(${x0}px, ${y0}px) rotate(0deg) scale(0.7)` },
            { transform: `translate(${(x0 + x1) / 2}px, ${alto}px) rotate(300deg) scale(1.3)` },
            { transform: `translate(${x1}px, ${y1}px) rotate(600deg) scale(1)` },
          ],
          { duration: 650, easing: 'ease-in-out' }
        )
        .finished.catch(() => {});
      b.remove();
    }
    if (!(m.desenho || m.imagem) || !this.euSou(m.para)) return;
    let img = null;
    if (m.imagem) {
      try {
        img = await abrirImagem(m.imagem);
      } catch {
        if (!m.desenho) return;
      }
    }
    if (this.fechado) return;
    const p = document.createElement('div');
    p.className = 'colado';
    p.style.setProperty('--g', `${Math.round(Math.random() * 16 - 8)}deg`);
    p.style.animationDuration = TEMPO_PAPEL + 'ms';
    p.innerHTML = `<canvas width="${PAPEL_L * 2}" height="${PAPEL_A * 2}"></canvas><span>${esc(m.nome)}</span>`;
    pintar(p.querySelector('canvas'), m.desenho || [], img);
    this.$('.colados').replaceChildren(p);
    vibrar(120);
    setTimeout(() => p.remove(), TEMPO_PAPEL);
  }

  // --- Som ------------------------------------------------------------------
  audio() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      this.ctx = new C();
    }
    return this.ctx;
  }

  tocar(id, dados) {
    const ctx = this.audio();
    if (this.mudo || !ctx || ctx.state === 'closed') return;
    // No máximo 3 sons juntos.
    if (this.tocando.size >= 3) this.tocando.values().next().value();
    const g = ctx.createGain();
    g.gain.value = 0.7;
    g.connect(ctx.destination);
    let fim = null;
    const parar = () => {
      clearTimeout(fim);
      g.disconnect();
      this.tocando.delete(parar);
    };
    this.tocando.add(parar);
    fim = setTimeout(parar, (DURACAO_MAX + 0.5) * 1000);
    try {
      if (SONS[id]) {
        g.gain.value = 0.7 * (SONS[id].vol || 1);
        SONS[id].tocar(ctx, g);
      } else if (dados) {
        const x = decodificar(dados);
        const buf = ctx.createBuffer(1, x.length, TAXA);
        buf.copyToChannel(x, 0);
        const s = ctx.createBufferSource();
        s.buffer = buf;
        s.onended = parar;
        s.connect(g);
        s.start();
      } else parar();
    } catch {
      parar();
    }
  }

  alternarMudo() {
    this.mudo = !this.mudo;
    if (this.mudo) for (const p of [...this.tocando]) p();
    try {
      localStorage.setItem(CHAVE_MUDO, this.mudo ? '1' : '0');
    } catch {
      /* sem armazenamento */
    }
    this.desenharMudo();
  }

  desenharMudo() {
    this.$('[data-mudo]').textContent = this.mudo ? '🔇 Som desligado' : '🔊 Som ligado';
  }

  // --- Meus sons --------------------------------------------------------------
  desenharMeus() {
    this.$('.meus').innerHTML =
      this.meus
        .map((s) => `<span class="meu-som"><button data-meu="${s.id}"><i>🎵</i>${esc(s.nome)}</button><button class="apagar" data-apagar="${s.id}" aria-label="Apagar ${esc(s.nome)}">✕</button></span>`)
        .join('') || `<p class="chat-vazio">Grave ou envie um áudio de até ${DURACAO_MAX} segundos.</p>`;
  }

  salvarMeus(lista) {
    try {
      localStorage.setItem(CHAVE_SONS, JSON.stringify(lista));
    } catch {
      this.aviso('Sem espaço para guardar mais sons. Apague algum.');
      return false;
    }
    this.meus = lista;
    this.desenharMeus();
    return true;
  }

  apagar(id) {
    const s = this.meus.find((x) => x.id === id);
    if (s && confirm(`Apagar o som "${s.nome}"?`)) this.salvarMeus(this.meus.filter((x) => x !== s));
  }

  async adicionar(arrayBuffer, sugestao) {
    if (this.meus.length >= MAX_MEUS) return this.aviso(`Limite de ${MAX_MEUS} sons. Apague algum.`);
    this.aviso('Preparando o áudio…');
    try {
      const dados = await converter(this.audio(), arrayBuffer);
      const nome = (prompt('Nome do som:', sugestao.slice(0, 14)) || '').trim().slice(0, 14);
      if (!nome) return this.aviso('');
      const id = 'm-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      if (this.salvarMeus([...this.meus, { id, nome, dados }])) this.aviso('Som adicionado. Toque nele para soltar.');
    } catch (err) {
      this.aviso(err.message === 'O áudio está sem som.' ? err.message : 'Não consegui ler esse áudio. Tente MP3 ou WAV.');
    }
  }

  async gravar() {
    if (this.gravador) {
      this.gravador.stop();
      return;
    }
    if (this.pedindoMic) return;
    if (this.meus.length >= MAX_MEUS) return this.aviso(`Limite de ${MAX_MEUS} sons. Apague algum.`);
    let fluxo;
    this.pedindoMic = true;
    try {
      fluxo = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return this.aviso('Libere o microfone para o site nas permissões do navegador.');
    } finally {
      this.pedindoMic = false;
    }
    const soltar = () => fluxo.getTracks().forEach((t) => t.stop());
    if (this.fechado || !window.MediaRecorder) {
      soltar();
      return this.aviso('Este navegador não grava áudio. Envie um arquivo.');
    }
    const partes = [];
    const g = new MediaRecorder(fluxo);
    this.gravador = g;
    const btn = this.$('[data-gravar]');
    let resta = DURACAO_MAX;
    const rotulo = () => (btn.textContent = `⏹️ Parar (${resta})`);
    rotulo();
    this.aviso('Gravando…');
    const timer = setInterval(() => {
      resta--;
      rotulo();
      if (resta <= 0 && g.state !== 'inactive') g.stop();
    }, 1000);
    g.ondataavailable = (ev) => partes.push(ev.data);
    g.onstop = async () => {
      clearInterval(timer);
      soltar();
      this.gravador = null;
      btn.textContent = '🎙️ Gravar';
      if (!this.fechado) await this.adicionar(await new Blob(partes, { type: g.mimeType }).arrayBuffer(), 'Meu áudio');
    };
    g.start();
  }

  fechar() {
    this.fechado = true;
    if (this.gravador && this.gravador.state !== 'inactive') this.gravador.stop();
    for (const p of [...this.tocando]) p();
    if (this.ctx) this.ctx.close().catch(() => {});
    document.removeEventListener('pointerdown', this.destravar);
    document.removeEventListener('pointerdown', this.foraDoPainel);
    document.body.classList.remove('com-social');
    this.el.remove();
  }
}
