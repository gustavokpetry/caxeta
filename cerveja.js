// cerveja.js — o caneco de cada um, em qualquer jogo. Cada toque é um gole;
// vazio, o toque seguinte enche outro. Só enfeite: não muda nada na partida.
import { tocarGole } from './social.js';

const GOLES = 5;
// Vale enquanto o app estiver aberto, de uma partida para outra.
const estado = { nivel: GOLES, copos: 0 };
let ctx = null;

const caneco = (id) => `<svg viewBox="0 0 64 64" aria-hidden="true">
  <defs><clipPath id="${id}"><path d="M12 12h32v42a5 5 0 0 1-5 5H17a5 5 0 0 1-5-5z"/></clipPath></defs>
  <path d="M44 22h6a8 8 0 0 1 8 8v10a8 8 0 0 1-8 8h-6" fill="none" stroke="#e3f2fd" stroke-width="5"/>
  <path d="M12 12h32v42a5 5 0 0 1-5 5H17a5 5 0 0 1-5-5z" fill="rgba(255,255,255,.22)"/>
  <g clip-path="url(#${id})"><g class="liquido"><rect x="10" y="14" width="36" height="50" fill="#ffb300"/><rect x="10" y="14" width="36" height="50" fill="#ffca28" opacity=".5" transform="translate(-22 0)"/>
  <g class="espuma" fill="#fffdf5"><rect x="10" y="9" width="36" height="8"/><circle cx="16" cy="10" r="5"/><circle cx="26" cy="8" r="6"/><circle cx="38" cy="10" r="5"/></g></g></g>
  <path d="M12 12h32v42a5 5 0 0 1-5 5H17a5 5 0 0 1-5-5z" fill="none" stroke="#e3f2fd" stroke-width="3"/>
</svg>`;

export class Cerveja {
  // botao: na barra; camada: onde o caneco grande aparece; mesa: o que balança.
  constructor({ botao, camada, mesa, aoBeber = () => {} }) {
    Object.assign(this, { botao, camada, mesa, aoBeber });
    botao.innerHTML = `${caneco('cv-p')}<span class="bolinha" hidden></span>`;
    botao.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.tocar();
    });
    this.desenhar();
  }

  desenhar(el = this.botao) {
    el.style.setProperty('--vazio', `${((GOLES - estado.nivel) / GOLES) * 48}px`);
    const b = this.botao.querySelector('.bolinha');
    b.hidden = !estado.copos;
    b.textContent = estado.copos;
    this.botao.setAttribute('aria-label', estado.nivel ? 'Beber cerveja' : 'Encher outra cerveja');
  }

  tocar() {
    if (this.ocupado) return;
    this.ocupado = true;
    const enchendo = estado.nivel === 0;
    const grande = document.createElement('div');
    grande.className = `caneco ${enchendo ? 'enchendo' : 'bebendo'}`;
    grande.innerHTML = caneco('cv-g');
    this.camada.appendChild(grande);
    this.desenhar(grande);
    estado.nivel = enchendo ? GOLES : estado.nivel - 1;
    if (!enchendo && estado.nivel === 0) estado.copos++;
    if (!enchendo) {
      this.som();
      this.aoBeber(estado.copos);
    }
    setTimeout(() => {
      this.desenhar(grande);
      this.desenhar();
    }, 350);
    setTimeout(() => {
      grande.remove();
      this.ocupado = false;
      if (!enchendo && estado.nivel === 0) this.tontear();
    }, 1150);
  }

  som() {
    try {
      if (localStorage.getItem('cartas.mudo') === '1') return;
      const C = window.AudioContext || window.webkitAudioContext;
      if (!ctx) ctx = new C();
      ctx.resume();
      tocarGole(ctx, ctx.destination);
    } catch {
      /* sem som */
    }
  }

  // Terminou um copo: a mesa balança um pouco (a mão de cartas, não).
  tontear() {
    clearTimeout(this.tTonto);
    this.mesa.style.setProperty('--tonto', `${Math.min(2.4, 0.5 + estado.copos * 0.35)}deg`);
    this.mesa.classList.add('tonta');
    this.tTonto = setTimeout(() => this.mesa.classList.remove('tonta'), Math.min(14, 5 + estado.copos) * 1000);
  }

  fechar() {
    clearTimeout(this.tTonto);
  }
}
