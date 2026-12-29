// sinuca.js — minigame de quem está fora da rodada: encaçape as 7 bolas com o
// menor número de tacadas. Puxe para trás e solte, como um estilingue.
const CHAVE = 'cartas.sinuca';
const L = 300; // mesa inteira
const A = 140;
const B = 11; // borda
const R = 5.6; // raio da bola
const CORES = ['#d32f2f', '#fbc02d', '#2e7d32', '#6d4c41', '#1976d2', '#ec407a', '#212121'];
const CACAPAS = [[B, B], [L / 2, B - 2], [L - B, B], [B, A - B], [L / 2, A - B + 2], [L - B, A - B]];
const RC = 9.5; // raio da caçapa
const VMAX = 430;
const PUXADA = 70; // arrasto para a força máxima

// Física pura, sem tela (testável).
export class MesaSinuca {
  constructor() {
    this.tacadas = 0;
    this.branca = { id: 0, x: 75, y: A / 2, vx: 0, vy: 0, cor: '#fafafa', branca: true };
    this.bolas = [this.branca];
    // Triângulo 1-2-3 e a preta atrás.
    const lugares = [[0, 0], [1, -1], [1, 1], [2, -2], [2, 0], [2, 2], [3.4, 0]];
    lugares.forEach(([c, l], i) => this.bolas.push({ id: i + 1, x: 195 + c * R * 1.78, y: A / 2 + l * R * 1.03, vx: 0, vy: 0, cor: CORES[i] }));
  }

  get restam() {
    return this.bolas.filter((b) => !b.branca).length;
  }

  get parada() {
    return this.bolas.every((b) => !b.vx && !b.vy);
  }

  // Posições em décimos: [[id, x, y], ...]
  estado() {
    return this.bolas.map((b) => [b.id, Math.round(b.x * 10), Math.round(b.y * 10)]);
  }

  aplicar(estado) {
    this.bolas = estado.map(([id, x, y]) => {
      const b = id === 0 ? this.branca : { id, cor: CORES[id - 1] };
      return Object.assign(b, { x: x / 10, y: y / 10, vx: 0, vy: 0 });
    });
  }

  clonar() {
    const m = new MesaSinuca();
    m.aplicar(this.estado());
    return m;
  }

  // forca de 0 a 1
  tacar(angulo, forca) {
    this.tacadas++;
    const v = VMAX * Math.max(0.04, Math.min(1, forca));
    this.branca.vx = Math.cos(angulo) * v;
    this.branca.vy = Math.sin(angulo) * v;
  }

  // Um passo curto; devolve true se a branca caiu.
  passo(dt) {
    for (const b of this.bolas) {
      const v = Math.hypot(b.vx, b.vy);
      if (!v) continue;
      const nova = Math.max(0, v - (52 + v * 0.32) * dt);
      const k = nova < 2 ? 0 : nova / v;
      b.vx *= k;
      b.vy *= k;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    for (let i = 0; i < this.bolas.length; i++) {
      for (let j = i + 1; j < this.bolas.length; j++) {
        const p = this.bolas[i];
        const q = this.bolas[j];
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const d = Math.hypot(dx, dy) || 0.001;
        if (d >= 2 * R) continue;
        const nx = dx / d;
        const ny = dy / d;
        const sep = (2 * R - d) / 2;
        p.x -= nx * sep;
        p.y -= ny * sep;
        q.x += nx * sep;
        q.y += ny * sep;
        const rel = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
        if (rel <= 0) continue;
        const imp = rel * 0.975;
        p.vx -= imp * nx;
        p.vy -= imp * ny;
        q.vx += imp * nx;
        q.vy += imp * ny;
      }
    }
    let caiu = false;
    this.bolas = this.bolas.filter((b) => {
      const perto = Math.min(...CACAPAS.map(([x, y]) => Math.hypot(b.x - x, b.y - y)));
      if (perto < RC || b.x < B - 4 || b.x > L - B + 4 || b.y < B - 4 || b.y > A - B + 4) {
        if (b.branca) caiu = true;
        return false;
      }
      if (perto > RC + 3.5) {
        if (b.x < B + R) { b.x = B + R; b.vx = Math.abs(b.vx) * 0.8; }
        if (b.x > L - B - R) { b.x = L - B - R; b.vx = -Math.abs(b.vx) * 0.8; }
        if (b.y < B + R) { b.y = B + R; b.vy = Math.abs(b.vy) * 0.8; }
        if (b.y > A - B - R) { b.y = A - B - R; b.vy = -Math.abs(b.vy) * 0.8; }
      }
      return true;
    });
    return caiu;
  }

  // A branca volta (custa 1 tacada) para o primeiro lugar livre.
  voltarBranca() {
    this.tacadas++;
    let y = A / 2;
    for (const d of [0, 14, -14, 28, -28, 42, -42]) {
      if (this.bolas.every((b) => Math.hypot(b.x - 75, b.y - (A / 2 + d)) > 2 * R + 0.5)) {
        y = A / 2 + d;
        break;
      }
    }
    Object.assign(this.branca, { x: 75, y, vx: 0, vy: 0 });
    this.bolas.unshift(this.branca);
  }

  // Até onde a branca vai em linha reta: { x, y, bola }.
  mira(angulo) {
    const ux = Math.cos(angulo);
    const uy = Math.sin(angulo);
    const { x, y } = this.branca;
    let t = Infinity;
    let bola = null;
    if (ux > 0) t = Math.min(t, (L - B - R - x) / ux);
    if (ux < 0) t = Math.min(t, (B + R - x) / ux);
    if (uy > 0) t = Math.min(t, (A - B - R - y) / uy);
    if (uy < 0) t = Math.min(t, (B + R - y) / uy);
    for (const b of this.bolas) {
      if (b.branca) continue;
      const p = (b.x - x) * ux + (b.y - y) * uy;
      const h2 = (b.x - x) ** 2 + (b.y - y) ** 2 - p * p;
      if (p <= 0 || h2 >= 4 * R * R) continue;
      const d = p - Math.sqrt(4 * R * R - h2);
      if (d < t) {
        t = Math.max(0, d);
        bola = b;
      }
    }
    return { x: x + ux * t, y: y + uy * t, bola };
  }
}

// A mesa em andamento continua na próxima vez que a pessoa ficar de fora.
let guardada = null;

// ---------------------------------------------------------------------------
// Sinuca em dupla (online). Quem taca calcula o resultado e manda a tacada e as
// posições finais; o outro aparelho anima a mesma tacada e termina nelas.
// ---------------------------------------------------------------------------
class Duelo {
  constructor() {
    this.enviar = () => {};
    this.aoMudar = () => {};
    this.zerar();
  }

  zerar() {
    this.fase = null; // null | 'chamando' | 'chamado' | 'jogando' | 'fim'
    this.adv = null; // { id: lugar na mesa, nome }
    this.mesa = null;
    this.pendente = null;
  }

  mandar(acao, dados = {}) {
    if (this.adv) this.enviar({ tipo: 'duelo', para: this.adv.id, acao, ...dados });
  }

  desafiar(id, nome) {
    if (this.fase) return;
    this.adv = { id, nome };
    this.fase = 'chamando';
    this.mandar('convite');
    this.aoMudar();
  }

  comecar(euComeco) {
    this.fase = 'jogando';
    this.mesa = new MesaSinuca();
    this.minha = euComeco;
    this.eu = 0;
    this.ele = 0;
    this.pendente = null;
    this.aoMudar();
  }

  topar() {
    if (this.fase !== 'chamado') return;
    this.mandar('aceita');
    this.comecar(false);
  }

  encerrar() {
    if (this.fase === 'chamado') this.mandar('recusa');
    else if (this.fase) this.mandar('sair');
    this.zerar();
    this.aoMudar();
  }

  receber(m) {
    if (m.acao === 'convite') {
      if (this.fase === 'jogando' || this.fase === 'chamando') return;
      this.zerar();
      this.adv = { id: m.assento, nome: m.nome };
      this.fase = 'chamado';
    } else if (!this.adv || this.adv.id !== m.assento) return;
    else if (m.acao === 'aceita' && this.fase === 'chamando') return this.comecar(true);
    else if (m.acao === 'recusa' || m.acao === 'sair') {
      const nome = this.adv.nome;
      this.zerar();
      this.aviso = `${nome} ${m.acao === 'recusa' ? 'não topou' : 'saiu da sinuca'}`;
    } else if (m.acao === 'tacada' && this.fase === 'jogando' && !this.minha && !this.pendente) {
      this.mesa.tacar(m.a / 1000, m.f / 1000);
      this.pendente = { estado: m.e, caidas: m.n, continua: m.c };
      if (!this.naTela) this.concluir();
    }
    this.aoMudar();
  }

  tacar(angulo, forca) {
    if (!this.minha || this.pendente) return;
    const a = Math.round(angulo * 1000);
    const f = Math.max(1, Math.round(forca * 1000));
    const c = this.mesa.clonar();
    const antes = c.restam;
    c.tacar(a / 1000, f / 1000);
    let caiu = false;
    for (let k = 0; k < 240 * 12 && !c.parada; k++) if (c.passo(1 / 240)) caiu = true;
    if (caiu) c.voltarBranca();
    const caidas = antes - c.restam;
    this.pendente = { estado: c.estado(), caidas, continua: caidas > 0 && !caiu };
    this.mandar('tacada', { a, f, e: this.pendente.estado, n: caidas, c: this.pendente.continua });
    this.mesa.tacar(a / 1000, f / 1000);
  }

  // Fim da animação: vale o resultado calculado por quem tacou.
  concluir() {
    const p = this.pendente;
    if (!p) return;
    this.pendente = null;
    this.mesa.aplicar(p.estado);
    if (this.minha) this.eu += p.caidas;
    else this.ele += p.caidas;
    if (!this.mesa.restam) {
      this.fase = 'fim';
      if (this.eu > this.ele) this.mandar('venci');
    } else if (!p.continua) this.minha = !this.minha;
    this.aoMudar();
  }
}
export const duelo = new Duelo();

export class Sinuca {
  constructor(area, { pausado = () => false, aoPontuar = () => {} } = {}) {
    this.pausado = pausado;
    this.aoPontuar = aoPontuar;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'mini-tela sinuca';
    this.canvas.setAttribute('aria-label', 'Sinuca: puxe para trás e solte para tacar');
    area.replaceChildren(this.canvas);
    try {
      this.recorde = Number(localStorage.getItem(CHAVE)) || 0;
    } catch {
      this.recorde = 0;
    }
    guardada = guardada || new MesaSinuca();
    duelo.naTela = true;
    this.puxando = null;
    const c = this.canvas;
    c.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      if (this.pausado() || ev.button > 0) return;
      if (this.emDuelo && (duelo.fase !== 'jogando' || !duelo.minha || duelo.pendente)) return;
      if (!this.mesa.restam) {
        if (performance.now() - this.fimEm > 500 || !this.fimEm) guardada = new MesaSinuca();
        return;
      }
      if (this.puxando || !this.mesa.parada) return;
      c.setPointerCapture(ev.pointerId);
      this.puxando = { pid: ev.pointerId, x: ev.clientX, y: ev.clientY, angulo: 0, forca: 0 };
    });
    c.addEventListener('pointermove', (ev) => {
      const p = this.puxando;
      if (!p || ev.pointerId !== p.pid) return;
      const dx = p.x - ev.clientX;
      const dy = p.y - ev.clientY;
      const d = Math.hypot(dx, dy) / (this.escala || 1);
      p.forca = d < 6 ? 0 : Math.min(1, (d - 6) / PUXADA);
      if (d >= 6) p.angulo = Math.atan2(dy, dx);
    });
    c.addEventListener('pointerup', (ev) => {
      const p = this.puxando;
      if (!p || ev.pointerId !== p.pid) return;
      this.puxando = null;
      if (p.forca <= 0 || this.pausado()) return;
      if (this.emDuelo) duelo.tacar(p.angulo, p.forca);
      else this.mesa.tacar(p.angulo, p.forca);
    });
    c.addEventListener('pointercancel', () => (this.puxando = null));
    this.sobra = 0;
    this.antes = performance.now();
    this.quadro = requestAnimationFrame((t) => this.ciclo(t));
  }

  get emDuelo() {
    return duelo.fase === 'jogando' || duelo.fase === 'fim';
  }

  get mesa() {
    return this.emDuelo ? duelo.mesa : guardada;
  }

  ciclo(t) {
    if (this.parado) return;
    if (!this.canvas.isConnected) {
      this.parar();
      return;
    }
    const dt = Math.min(0.05, (t - this.antes) / 1000);
    this.antes = t;
    if (this.emDuelo) this.simularDuelo(dt);
    else if (!this.pausado() && this.mesa.restam) this.simular(dt);
    this.desenhar();
    this.quadro = requestAnimationFrame((x) => this.ciclo(x));
  }

  simularDuelo(dt) {
    if (!duelo.pendente) return;
    this.sobra += dt;
    while (this.sobra >= 1 / 240) {
      this.sobra -= 1 / 240;
      this.mesa.passo(1 / 240);
    }
    if (this.mesa.parada) duelo.concluir();
  }

  simular(dt) {
    const m = this.mesa;
    this.sobra += dt;
    while (this.sobra >= 1 / 240) {
      this.sobra -= 1 / 240;
      if (m.passo(1 / 240)) this.caiu = true;
      if (!m.restam) break;
    }
    if (this.caiu && (m.parada || !m.restam)) {
      this.caiu = false;
      m.voltarBranca();
    } else if (!m.bolas.includes(m.branca) && m.parada) m.voltarBranca();
    if (!m.restam) this.fim();
  }

  fim() {
    this.fimEm = performance.now();
    const n = this.mesa.tacadas;
    this.novoRecorde = !this.recorde || n < this.recorde;
    if (this.novoRecorde) {
      this.recorde = n;
      try {
        localStorage.setItem(CHAVE, String(n));
      } catch {
        /* sem armazenamento */
      }
    }
    this.aoPontuar(n);
  }

  desenhar() {
    const { clientWidth: W, clientHeight: H } = this.canvas;
    if (!W || !H) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(W * dpr);
    const h = Math.round(H * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const e = Math.min(w / L, h / A);
    this.escala = e / dpr;
    const c = this.canvas.getContext('2d');
    const m = this.mesa;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    c.setTransform(e, 0, 0, e, (w - L * e) / 2, (h - A * e) / 2);
    c.fillStyle = '#5d3a1a';
    c.beginPath();
    c.roundRect ? c.roundRect(0, 0, L, A, 7) : c.rect(0, 0, L, A);
    c.fill();
    c.fillStyle = '#1565a5';
    c.fillRect(B - 2, B - 2, L - 2 * B + 4, A - 2 * B + 4);
    c.fillStyle = '#0a0a0a';
    for (const [x, y] of CACAPAS) {
      c.beginPath();
      c.arc(x, y, RC - 1, 0, 7);
      c.fill();
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgba(255,255,255,.55)';
    c.font = '700 8px system-ui, sans-serif';
    const nomeAdv = duelo.adv ? duelo.adv.nome : '';
    c.fillText(this.emDuelo ? `você ${duelo.eu}  x  ${duelo.ele} ${nomeAdv}` : `tacadas ${m.tacadas}${this.recorde ? `,  recorde ${this.recorde}` : ''}`, 86, A - B - 9);
    const p = this.puxando;
    if (p && p.forca > 0 && m.bolas.includes(m.branca)) {
      const { x, y } = m.branca;
      const alvo = m.mira(p.angulo);
      c.strokeStyle = 'rgba(255,255,255,.8)';
      c.lineWidth = 1;
      c.setLineDash([3, 3]);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(alvo.x, alvo.y);
      c.stroke();
      c.setLineDash([]);
      c.beginPath();
      c.arc(alvo.x, alvo.y, R, 0, 7);
      c.stroke();
      if (alvo.bola) {
        // Para onde a bola acertada vai sair.
        const a = Math.atan2(alvo.bola.y - alvo.y, alvo.bola.x - alvo.x);
        c.beginPath();
        c.moveTo(alvo.bola.x, alvo.bola.y);
        c.lineTo(alvo.bola.x + Math.cos(a) * 20, alvo.bola.y + Math.sin(a) * 20);
        c.stroke();
      }
      const d = R + 3 + p.forca * 24;
      const ux = Math.cos(p.angulo);
      const uy = Math.sin(p.angulo);
      c.strokeStyle = `hsl(${45 - p.forca * 45}, 85%, 62%)`;
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x - ux * d, y - uy * d);
      c.lineTo(x - ux * (d + 95), y - uy * (d + 95));
      c.stroke();
    }
    for (const b of m.bolas) {
      c.fillStyle = b.cor;
      c.beginPath();
      c.arc(b.x, b.y, R, 0, 7);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,.65)';
      c.beginPath();
      c.arc(b.x - 1.8, b.y - 1.8, 1.4, 0, 7);
      c.fill();
    }
    const texto = (t1, t2) => {
      c.fillStyle = '#ffd54f';
      c.font = '800 14px system-ui, sans-serif';
      c.fillText(t1, L / 2, A / 2 - 8);
      c.fillStyle = '#fff';
      c.font = '600 9px system-ui, sans-serif';
      c.fillText(t2, L / 2, A / 2 + 8);
    };
    if (duelo.fase === 'fim' && this.emDuelo) texto(duelo.eu > duelo.ele ? 'Você ganhou!' : `${nomeAdv} ganhou`, `${duelo.eu} a ${duelo.ele}`);
    else if (this.emDuelo) {
      if (duelo.pendente) return;
      c.fillStyle = duelo.minha ? '#ffd54f' : '#fff';
      c.font = '700 9px system-ui, sans-serif';
      if (!p) c.fillText(duelo.minha ? 'Sua vez: puxe e solte' : `Vez de ${nomeAdv}`, L / 2, B + 14);
    } else if (!m.restam) texto(`${this.novoRecorde ? 'Recorde! ' : ''}Mesa limpa em ${m.tacadas}`, 'Toque para jogar de novo');
    else if (!m.tacadas && !p) {
      c.fillStyle = '#fff';
      c.font = '700 9px system-ui, sans-serif';
      c.fillText('Puxe para trás e solte', L / 2, B + 14);
    }
  }

  parar() {
    this.parado = true;
    duelo.naTela = false;
    if (this.emDuelo) duelo.concluir();
    cancelAnimationFrame(this.quadro);
    this.canvas.remove();
  }
}
