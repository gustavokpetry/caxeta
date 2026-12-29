// minigame.js — "Corrida": passatempo de quem correu da rodada (ou já foi
// eliminado). Um toque pula; no ar, dá para pular mais uma vez.
const CHAVE = 'cartas.corrida';
const NAIPES = [['♥', '#c62828'], ['♠', '#1b1b1b'], ['♦', '#c62828'], ['♣', '#1b1b1b']];
const ALTURA = 150; // altura do mundo; a largura acompanha a tela
const CHAO = 126;
const GRAVIDADE = 1500;
const PULO = 480;

export class Corrida {
  // pausado(): congela o jogo (ex.: resumo aberto). aoPontuar(pontos): fim de uma corrida.
  constructor(area, { pausado = () => false, aoPontuar = () => {} } = {}) {
    this.pausado = pausado;
    this.aoPontuar = aoPontuar;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'mini-tela corrida';
    this.canvas.setAttribute('aria-label', 'Minigame: toque para pular');
    area.replaceChildren(this.canvas);
    try {
      this.recorde = Number(localStorage.getItem(CHAVE)) || 0;
    } catch {
      this.recorde = 0;
    }
    this.estado = 'pronto'; // pronto | correndo | fim
    this.zerar();
    this.canvas.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      this.acao();
    });
    this.tecla = (ev) => {
      if (ev.code !== 'Space' || /INPUT|BUTTON/.test(document.activeElement.tagName)) return;
      ev.preventDefault();
      if (!ev.repeat) this.acao();
    };
    window.addEventListener('keydown', this.tecla);
    this.antes = performance.now();
    this.quadro = requestAnimationFrame((t) => this.ciclo(t));
  }

  zerar() {
    this.y = 0; // altura acima do chão
    this.vy = 0;
    this.pulos = 0;
    this.dist = 0;
    this.obstaculos = [];
    this.proximo = 260;
  }

  get pontos() {
    return Math.floor(this.dist / 20);
  }

  acao() {
    if (this.pausado()) return;
    if (this.estado !== 'correndo') {
      if (this.estado === 'fim' && performance.now() - this.fimEm < 500) return;
      this.zerar();
      this.estado = 'correndo';
      return;
    }
    if (this.pulos < 2) {
      this.vy = PULO * (this.pulos ? 0.85 : 1);
      this.pulos++;
    }
  }

  ciclo(t) {
    if (this.parado) return;
    if (!this.canvas.isConnected) {
      this.parar();
      return;
    }
    const dt = Math.min(0.04, (t - this.antes) / 1000);
    this.antes = t;
    if (this.estado === 'correndo' && !this.pausado()) this.passo(dt);
    this.desenhar();
    this.quadro = requestAnimationFrame((x) => this.ciclo(x));
  }

  passo(dt) {
    const v = Math.min(430, 190 + this.dist * 0.018);
    this.dist += v * dt;
    this.vy -= GRAVIDADE * dt;
    this.y += this.vy * dt;
    if (this.y <= 0) {
      this.y = 0;
      this.vy = 0;
      this.pulos = 0;
    }
    if (this.dist > this.proximo) {
      const alto = Math.random() < 0.3;
      const n = !alto && Math.random() < 0.3 ? 2 : 1;
      const [naipe, cor] = NAIPES[Math.floor(Math.random() * 4)];
      this.obstaculos.push({ x: this.dist + this.largura, w: 22 * n, h: alto ? 46 : 30, n, naipe, cor });
      this.proximo = this.dist + v * (0.95 + Math.random() * 0.9);
    }
    this.obstaculos = this.obstaculos.filter((o) => o.x - this.dist > -60);
    // Folga na colisão: raspar na carta não conta.
    for (const o of this.obstaculos) {
      const x = o.x - this.dist;
      if (x < 40 + 19 && x + o.w > 40 + 5 && this.y < o.h - 5) return this.bateu();
    }
  }

  bateu() {
    this.estado = 'fim';
    this.fimEm = performance.now();
    const p = this.pontos;
    this.novoRecorde = p > this.recorde;
    if (this.novoRecorde) {
      this.recorde = p;
      try {
        localStorage.setItem(CHAVE, String(p));
      } catch {
        /* sem armazenamento */
      }
    }
    this.aoPontuar(p);
  }

  desenhar() {
    const { clientWidth: W, clientHeight: H } = this.canvas;
    if (!W || !H) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.canvas.width !== Math.round(W * dpr) || this.canvas.height !== Math.round(H * dpr)) {
      this.canvas.width = Math.round(W * dpr);
      this.canvas.height = Math.round(H * dpr);
    }
    const c = this.canvas.getContext('2d');
    const e = (H / ALTURA) * dpr;
    this.largura = (W * dpr) / e;
    const L = this.largura;
    c.setTransform(e, 0, 0, e, 0, 0);
    c.clearRect(0, 0, L, ALTURA);
    c.strokeStyle = 'rgba(255,255,255,.55)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, CHAO);
    c.lineTo(L, CHAO);
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.25)';
    for (let x = -(this.dist % 46); x < L; x += 46) {
      c.beginPath();
      c.moveTo(x, CHAO + 9);
      c.lineTo(x + 16, CHAO + 9);
      c.stroke();
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const o of this.obstaculos) {
      for (let k = 0; k < o.n; k++) {
        const x = o.x - this.dist + k * 22;
        c.fillStyle = '#fdfdf8';
        c.beginPath();
        c.roundRect ? c.roundRect(x, CHAO - o.h, 20, o.h, 3) : c.rect(x, CHAO - o.h, 20, o.h);
        c.fill();
        c.fillStyle = o.cor;
        c.font = '15px system-ui, sans-serif';
        c.fillText(o.naipe, x + 10, CHAO - o.h / 2);
      }
    }
    // O emoji olha para a esquerda; espelha para correr para a direita.
    c.save();
    const balanco = this.estado === 'correndo' && this.y === 0 ? Math.abs(Math.sin(this.dist / 12)) * 3 : 0;
    c.translate(52, CHAO - 14 - this.y - balanco);
    c.scale(-1, 1);
    c.font = '29px system-ui, sans-serif';
    c.fillStyle = '#fff';
    c.fillText('🏃', 0, 0);
    c.restore();
    c.font = '700 13px system-ui, sans-serif';
    c.fillStyle = '#fff';
    c.textAlign = 'right';
    c.fillText(`${this.pontos}  ·  recorde ${this.recorde}`, L - 8, 12);
    if (this.estado !== 'correndo') {
      c.textAlign = 'center';
      c.font = '800 17px system-ui, sans-serif';
      c.fillStyle = '#ffd54f';
      const titulo = this.estado === 'pronto' ? 'Correu? Então corre!' : this.novoRecorde ? `Recorde: ${this.pontos}!` : `Tropeçou! ${this.pontos}`;
      c.fillText(titulo, L / 2, 42);
      c.font = '600 13px system-ui, sans-serif';
      c.fillStyle = '#fff';
      c.fillText(this.estado === 'pronto' ? 'Toque para pular as cartas' : 'Toque para tentar de novo', L / 2, 64);
    }
  }

  parar() {
    this.parado = true;
    cancelAnimationFrame(this.quadro);
    window.removeEventListener('keydown', this.tecla);
    this.canvas.remove();
  }
}
