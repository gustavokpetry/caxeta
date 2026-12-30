// arte.js — desenhos do jogo (naipes, figuras, versos, cenários) e a aparência
// escolhida pela pessoa (cenário, cor da mesa, verso das cartas e foto).
const CHAVE = 'cartas.aparencia';

const url = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, ' '))}")`;
const svg = (w, h, corpo) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${corpo}</svg>`;

// ---------------------------------------------------------------------------
// Naipes e figuras (usados com <use>)
// ---------------------------------------------------------------------------
const SPRITE = `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true">
<symbol id="n-C" viewBox="0 0 32 32"><path d="M16 29C6 21 2.5 16 2.5 10.8A6.9 6.9 0 0 1 16 7.6a6.9 6.9 0 0 1 13.5 3.2C29.500 16 26 21 16 29z"/></symbol>
<symbol id="n-O" viewBox="0 0 32 32"><path d="M16 1.500C19 8 23 12 27.500 16 23 20 19 24 16 30.500 13 24 9 20 4.500 16 9 12 13 8 16 1.500z"/></symbol>
<symbol id="n-E" viewBox="0 0 32 32"><path d="M16 2C22 9.500 29 13.500 29 19.600A6 6 0 0 1 17.800 22.700C18.200 26 19.400 28.300 22 30H10c2.600-1.700 3.800-4 4.200-7.300A6 6 0 0 1 3 19.600C3 13.500 10 9.500 16 2z"/></symbol>
<symbol id="n-P" viewBox="0 0 32 32"><path d="M16 2a6.300 6.300 0 0 1 5 10.200A6.300 6.300 0 1 1 17.700 22c.3 3.500 1.600 6.200 4.300 8H10c2.700-1.800 4-4.500 4.300-8A6.300 6.300 0 1 1 11 12.200 6.300 6.300 0 0 1 16 2z"/></symbol>
<symbol id="f-13" viewBox="0 0 48 28"><path d="M5 24 2 7l11 7 11-13 11 13 11-7-3 17z" fill="#e9a91c"/><path d="M5 24h38v3H5z"/><circle cx="24" cy="17" r="3"/><circle cx="13" cy="19" r="2"/><circle cx="35" cy="19" r="2"/></symbol>
<symbol id="f-12" viewBox="0 0 48 28"><path d="M6 24c-1-6-2-10-2-14 4 5 7 6 10 6 3-3 6-8 10-14 4 6 7 11 10 14 3 0 6-1 10-6 0 4-1 8-2 14z" fill="#e9a91c"/><path d="M6 24h36v3H6z"/><circle cx="4" cy="8" r="2.500"/><circle cx="24" cy="3" r="3"/><circle cx="44" cy="8" r="2.500"/></symbol>
<symbol id="f-11" viewBox="0 0 48 28"><path d="M4 20c4-9 10-13 20-13s16 4 20 13c-13 5-27 5-40 0z" fill="#e9a91c"/><path d="M4 20c13 5 27 5 40 0v3c-13 5-27 5-40 0z"/><path d="M30 9c4-7 9-9 14-8-2 5-6 9-13 11z"/></symbol>
<symbol id="n-D" viewBox="0 0 32 32"><path fill-rule="evenodd" d="M11 1.500h10a2.500 2.500 0 0 1 2.500 2.500v24a2.500 2.500 0 0 1-2.500 2.500H11A2.500 2.500 0 0 1 8.500 28V4A2.500 2.500 0 0 1 11 1.500zM10.500 15.300v1.400h11v-1.400zM16 6.700a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12.500 19a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400zm7 6a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400z"/></symbol>
<symbol id="n-F" viewBox="0 0 32 32"><path fill-rule="evenodd" d="M16 1.500a14.500 14.500 0 1 0 0 29 14.500 14.500 0 0 0 0-29zM14 4h4v4.300h-4zm0 19.700h4V28h-4zM4 14h4.300v4H4zm19.700 0H28v4h-4.300zM16 10.300a5.700 5.700 0 1 1 0 11.400 5.700 5.700 0 0 1 0-11.400z"/></symbol>
<symbol id="n-U" viewBox="0 0 32 32"><path fill-rule="evenodd" d="M9 2h14a3 3 0 0 1 3 3v22a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zm5.200 5v12h3.600V7zm0 14.500V25h3.600v-3.500z"/></symbol>
<symbol id="n-M" viewBox="0 0 32 32"><path d="M12.500 3 21 11.500l-2.200 2.200-1.200-1.200-6 6 1.200 1.200-2.200 2.200L2.100 13.400l2.200-2.200 1.200 1.200 6-6-1.200-1.200zM18.500 14.500l11.300 10.800a2.600 2.600 0 0 1-3.700 3.700L15.300 17.700zM2 26h15v4H2z"/></symbol>
<symbol id="n-X" viewBox="0 0 64 64"><path d="M32 30C28 16 18 10 7 14c6 3 9 8 10 16z" fill="#c8321f"/><path d="M32 30c4-14 14-20 25-16-6 3-9 8-10 16z" fill="#1f5f99"/><path d="M20 32C20 16 26 6 32 4c6 2 12 12 12 28z" fill="#e9a91c"/><circle cx="7" cy="14" r="4"/><circle cx="57" cy="14" r="4"/><circle cx="32" cy="5" r="4"/><path d="M15 30h34v7H15z"/><path d="M18 37h28c0 14-6 22-14 22s-14-8-14-22z" fill="#fff6e0" stroke="currentColor" stroke-width="2"/><circle cx="26" cy="44" r="2.200"/><circle cx="38" cy="44" r="2.200"/><path d="M24 50c5 5 11 5 16 0" fill="none" stroke="#c8321f" stroke-width="3" stroke-linecap="round"/></symbol>
</svg>`;

export const naipe = (n) => `<svg class="np" aria-hidden="true"><use href="#n-${n}"/></svg>`;
export const figura = (v) => `<svg class="fig" aria-hidden="true"><use href="#f-${v}"/></svg>`;

// ---------------------------------------------------------------------------
// Versos das cartas
// ---------------------------------------------------------------------------
const flor = (x, y, r, c) =>
  `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="${-r}" rx="${r * 0.62}" ry="${r}" fill="${c}" transform="rotate(${a})"/>`).join('')}<circle r="${r * 0.5}" fill="#ffd34d"/></g>`;

export const VERSOS = {
  losango: { nome: 'Clássico', arte: svg(100, 142, `<rect width="100" height="142" fill="#a3202c"/><g stroke="#f6d9b0" stroke-width="1.500" fill="none">${Array.from({ length: 16 }, (_, i) => `<path d="M${-40 + i * 14} 0l142 142M${100 + 40 - i * 14} 0L${-2 - i * 14} 142"/>`).join('')}</g><rect x="7" y="7" width="86" height="128" fill="none" stroke="#f6d9b0" stroke-width="2"/><circle cx="50" cy="71" r="15" fill="#f6d9b0"/><path d="M50 59l9 12-9 12-9-12z" fill="#a3202c"/>`) },
  azulejo: { nome: 'Azulejo', arte: svg(100, 142, `<rect width="100" height="142" fill="#eef3f4"/>${[0, 1].map((i) => [0, 1, 2].map((j) => `<g transform="translate(${i * 50} ${j * 47.4})" fill="#1f5f99"><path d="M25 2c4 9 12 17 21 21.700-9 4.700-17 12.700-21 21.700-4-9-12-17-21-21.700C13 19 21 11 25 2z"/><path d="M25 13c2 5 6 9 11 10.700-5 1.700-9 5.700-11 10.700-2-5-6-9-11-10.700C19 22 23 18 25 13z" fill="#eef3f4"/><path d="M0 0h11A11 11 0 0 1 0 11zM50 0v11A11 11 0 0 1 39 0zM0 47.400V36.400a11 11 0 0 1 11 11zM50 47.400H39a11 11 0 0 1 11-11z"/></g>`).join('')).join('')}`) },
  chita: { nome: 'Chita', arte: svg(100, 142, `<rect width="100" height="142" fill="#d81f4d"/><g fill="#1d7a4a">${[[20, 60, 30], [78, 40, -40], [60, 100, 60], [22, 120, -30], [88, 92, 10], [48, 12, 80]].map(([x, y, a]) => `<path transform="translate(${x} ${y}) rotate(${a})" d="M0 0c9-9 20-9 27 0-7 9-18 9-27 0z"/>`).join('')}</g>${flor(26, 30, 13, '#ffb21a')}${flor(74, 68, 15, '#fff')}${flor(28, 92, 13, '#3bb3d8')}${flor(76, 122, 12, '#ffb21a')}${flor(82, 14, 9, '#fff')}`) },
  calcadao: { nome: 'Calçadão', arte: svg(100, 142, `<rect width="100" height="142" fill="#f4f1e8"/>${Array.from({ length: 6 }, (_, k) => `<path transform="translate(0 ${k * 28 - 12})" d="M-5 12c18-20 34-20 55 0s37 20 55 0v14c-18 20-34 20-55 0s-37-20-55 0z" fill="#1c1c1c"/>`).join('')}`) },
  ceu: { nome: 'Noite', arte: svg(100, 142, `<rect width="100" height="142" fill="#14264d"/><g fill="#ffe28a">${[[14, 20, 2], [80, 14, 3], [30, 46, 1.500], [70, 100, 2], [18, 112, 3], [88, 60, 1.500], [50, 126, 2], [60, 30, 1.500], [36, 88, 1.500], [86, 128, 2]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}<path d="M62 50a24 24 0 1 0 6 40 20 20 0 0 1-6-40z"/></g><rect x="6" y="6" width="88" height="130" rx="4" fill="none" stroke="#ffe28a" stroke-width="1.500"/>`) },
};

// ---------------------------------------------------------------------------
// Mesa
// ---------------------------------------------------------------------------
export const MESAS = {
  verde: { nome: 'Verde', cores: ['#23875a', '#14633d', '#0b3f27'] },
  azul: { nome: 'Azul', cores: ['#2f79a8', '#1b557d', '#0f3452'] },
  vinho: { nome: 'Vinho', cores: ['#a23a4a', '#7a2231', '#4b121d'] },
  roxo: { nome: 'Roxo', cores: ['#7550a8', '#533680', '#321f52'] },
  carvao: { nome: 'Carvão', cores: ['#4d565c', '#333a3f', '#1d2225'] },
};

// ---------------------------------------------------------------------------
// Cenários: camadas de fundo atrás de tudo
// ---------------------------------------------------------------------------
const lampadas = (() => {
  const cores = ['#ffd36b', '#ff8a5c', '#ffd36b', '#8fd3a8'];
  let s = '';
  for (let k = 0; k < 4; k++) {
    s += `<path d="M${k * 400} 20q200 90 400 0" fill="none" stroke="#1a1512" stroke-width="3"/>`;
    for (let i = 1; i < 8; i++) {
      const t = i / 8;
      const x = k * 400 + 400 * t;
      const y = 20 + 180 * t * (1 - t);
      s += `<circle cx="${x}" cy="${y + 14}" r="26" fill="${cores[(i + k) % 4]}" opacity=".16"/><path d="M${x - 3} ${y - 1}h6v7h-6z" fill="#1a1512"/><circle cx="${x}" cy="${y + 14}" r="8" fill="${cores[(i + k) % 4]}"/>`;
    }
  }
  return svg(1600, 120, s);
})();

const garrafa = (x, h, c, r = '#f0e3c0') =>
  `<g transform="translate(${x} ${150 - h})"><path d="M9 0h10v${h * 0.3}c0 6 9 9 9 18v${h * 0.7 - 18}H0V${h * 0.3 + 18}c0-9 9-12 9-18z" fill="${c}"/><path d="M0 ${h * 0.58}h28v${h * 0.22}H0z" fill="${r}"/><path d="M4 ${h * 0.45}v${h * 0.5}" stroke="#fff" stroke-opacity=".25" stroke-width="3"/></g>`;
const prateleira = svg(
  900,
  176,
  `${[[10, 120, '#5a2f12'], [46, 100, '#1f5a37'], [82, 126, '#22402f'], [118, 108, '#8a5a14'], [170, 90, '#d9dfe0', '#1f5f99'], [206, 122, '#5a2f12', '#c8321f'], [244, 104, '#1f5a37'], [300, 126, '#8a5a14'], [336, 98, '#22402f', '#e9a91c'], [372, 118, '#5a2f12'], [430, 90, '#d9dfe0', '#c8321f'], [466, 124, '#1f5a37'], [502, 108, '#22402f'], [560, 120, '#8a5a14', '#1f5f99'], [596, 96, '#5a2f12'], [632, 126, '#1f5a37', '#c8321f'], [690, 104, '#d9dfe0', '#1f5a37'], [726, 122, '#22402f'], [762, 100, '#8a5a14'], [820, 118, '#5a2f12', '#e9a91c'], [856, 108, '#1f5a37']].map((g) => garrafa(...g)).join('')}<path d="M0 150h900v14H0z" fill="#6b3d1e"/><path d="M0 164h900v6H0z" fill="#2c170a"/>`
);
const ladrilho = svg(
  120,
  120,
  `<rect width="120" height="120" fill="#c9d6d8"/><g fill="#2b6596">${[[0, 0], [60, 0], [0, 60], [60, 60]].map(([x, y]) => `<g transform="translate(${x} ${y})"><path d="M30 5c4 10 14 20 25 25-11 5-21 15-25 25-4-10-14-20-25-25C16 25 26 15 30 5z"/><path d="M30 18c2 5 7 10 12 12-5 2-10 7-12 12-2-5-7-10-12-12 5-2 10-7 12-12z" fill="#c9d6d8"/><path d="M0 0h12A12 12 0 0 1 0 12zM60 0v12A12 12 0 0 1 48 0zM0 60V48a12 12 0 0 1 12 12zM60 60H48a12 12 0 0 1 12-12z"/></g>`).join('')}</g><path d="M60 0v120M0 60h120M0 0h120v120H0z" stroke="#8fa3a8" stroke-width="1.500" fill="none"/>`
);
const palmeira = (x, y, e, v) =>
  `<g transform="translate(${x} ${y}) scale(${v * e} ${e})" fill="#120c1c"><path d="M-8 0C4-120 10-210 44-300l14 5C30-205 22-110 14 0z"/>${[-165, -135, -100, -60, -25, 5].map((a) => `<path transform="translate(50 -298) rotate(${a})" d="M0 0c50-34 110-30 160 14-52-14-104-14-158 0z"/>`).join('')}</g>`;
const praia = svg(
  1600,
  1000,
  `<defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1f55"/><stop offset=".45" stop-color="#8c3a6b"/><stop offset=".75" stop-color="#ee7a4a"/><stop offset="1" stop-color="#ffc46b"/></linearGradient><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b5566a"/><stop offset="1" stop-color="#1c3560"/></linearGradient></defs><rect width="1600" height="560" fill="url(#a)"/><circle cx="800" cy="520" r="150" fill="#ffdf94"/><circle cx="800" cy="520" r="230" fill="#ffdf94" opacity=".18"/><path d="M1000 560c30-90 70-130 130-150 40 20 60 60 90 80 40-60 80-80 120-70 60 20 100 90 130 140z" fill="#3b1d45"/><rect y="560" width="1600" height="250" fill="url(#b)"/><g fill="#ffdf94" opacity=".5">${[[580, 575, 160], [700, 596, 200], [650, 622, 260], [720, 652, 170], [630, 690, 300]].map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="6" rx="3"/>`).join('')}</g><path d="M0 800c300-50 500 20 800-8s500-40 800 4v204H0z" fill="#4a3040"/><path d="M0 800c300-50 500 20 800-8s500-40 800 4" fill="none" stroke="#f5d9c0" stroke-width="7" opacity=".6"/>${palmeira(170, 900, 1.700, 1)}${palmeira(1450, 930, 1.900, -1)}${palmeira(560, 860, 0.900, -1)}${palmeira(1040, 850, 0.800, 1)}`
);
const damasco = svg(
  160,
  200,
  `<rect width="160" height="200" fill="#5a1020"/><g fill="#701a2c">${[[80, 100], [0, 0], [160, 0], [0, 200], [160, 200]].map(([x, y]) => `<g transform="translate(${x} ${y})"><path d="M0-76c10 22 32 28 32 52 0 12-8 20-18 20 10 6 16 16 12 30-4 12-16 14-26 50-10-36-22-38-26-50-4-14 2-24 12-30-10 0-18-8-18-20 0-24 22-30 32-52z"/><circle cy="-20" r="9" fill="#5a1020"/></g>`).join('')}</g>`
);
const estrelas = svg(
  600,
  600,
  `<g fill="#fff">${Array.from({ length: 90 }, (_, i) => `<circle cx="${(i * 197.3) % 600}" cy="${(i * 331.7) % 600}" r="${[0.7, 1.100, 0.8, 1.800][i % 4]}" opacity="${[0.5, 0.9, 0.35, 1][(i * 3) % 4]}"/>`).join('')}</g>`
);
const planeta = svg(
  520,
  400,
  `<defs><radialGradient id="p" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffb37a"/><stop offset=".6" stop-color="#c2527c"/><stop offset="1" stop-color="#3d1d5c"/></radialGradient></defs><ellipse cx="260" cy="200" rx="245" ry="52" fill="none" stroke="#f0c9a0" stroke-width="12" opacity=".55" transform="rotate(-18 260 200)"/><circle cx="260" cy="200" r="130" fill="url(#p)"/><path d="M27 276A245 52 -18 0 0 493 124" fill="none" stroke="#f0c9a0" stroke-width="12"/>`
);

export const CENARIOS = { boteco: 'Boteco', praia: 'Praia', cassino: 'Cassino', espaco: 'Espaço' };

const FUNDOS = {
  boteco: () => [
    ['c-cheia c-boteco', ''],
    ['c-azulejo', url(ladrilho)],
    ['c-prateleira', url(prateleira)],
    ['c-lampadas', url(lampadas)],
    ['c-cheia c-luz', ''],
  ],
  praia: () => [['c-cheia c-cobre', url(praia)], ['c-cheia c-sombra', '']],
  cassino: () => [['c-cheia c-damasco', url(damasco)], ['c-cheia c-luz', '']],
  espaco: () => [['c-cheia c-galaxia', ''], ['c-cheia', url(estrelas)], ['c-planeta', url(planeta)]],
};

// ---------------------------------------------------------------------------
// Aparência escolhida
// ---------------------------------------------------------------------------
const PADRAO = { cenario: 'boteco', mesa: 'verde', verso: 'losango', foto: '' };
export const validarFoto = (d) => typeof d === 'string' && d.length > 0 && d.length <= 14000 && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(d);

export function lerAparencia() {
  let a = {};
  try {
    a = JSON.parse(localStorage.getItem(CHAVE)) || {};
  } catch {
    /* sem armazenamento */
  }
  return {
    cenario: Object.hasOwn(FUNDOS, a.cenario) ? a.cenario : PADRAO.cenario,
    mesa: Object.hasOwn(MESAS, a.mesa) ? a.mesa : PADRAO.mesa,
    verso: Object.hasOwn(VERSOS, a.verso) ? a.verso : PADRAO.verso,
    foto: validarFoto(a.foto) ? a.foto : '',
  };
}

export function salvarAparencia(mudanca) {
  const a = { ...lerAparencia(), ...mudanca };
  try {
    localStorage.setItem(CHAVE, JSON.stringify(a));
  } catch {
    /* sem armazenamento */
  }
  aplicarAparencia(a);
  return a;
}

let cenarioAtual = null;
export function aplicarAparencia(a = lerAparencia()) {
  if (!document.getElementById('sprite')) {
    const d = document.createElement('div');
    d.id = 'sprite';
    d.innerHTML = SPRITE;
    document.body.prepend(d);
  }
  const raiz = document.documentElement.style;
  MESAS[a.mesa].cores.forEach((c, i) => raiz.setProperty(`--feltro-${i + 1}`, c));
  raiz.setProperty('--verso', url(VERSOS[a.verso].arte));
  if (cenarioAtual === a.cenario) return;
  cenarioAtual = a.cenario;
  let fundo = document.getElementById('cenario');
  if (!fundo) {
    fundo = document.createElement('div');
    fundo.id = 'cenario';
    fundo.setAttribute('aria-hidden', 'true');
    document.body.prepend(fundo);
  }
  fundo.replaceChildren(
    ...FUNDOS[a.cenario]().map(([cls, img]) => {
      const el = document.createElement('div');
      el.className = cls;
      if (img) el.style.backgroundImage = img;
      return el;
    })
  );
}

export const amostraVerso = (id) => url(VERSOS[id].arte);

// Foto quadrada e pequena para o lugar da pessoa na mesa.
export async function prepararFoto(arquivo) {
  const u = URL.createObjectURL(arquivo);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('imagem inválida'));
      i.src = u;
    });
    const lado = Math.min(img.naturalWidth, img.naturalHeight);
    const cv = document.createElement('canvas');
    cv.width = cv.height = 112;
    // Um pouco acima do centro: em foto de pessoa, é onde fica o rosto.
    const y = (img.naturalHeight - lado) * 0.35;
    cv.getContext('2d').drawImage(img, (img.naturalWidth - lado) / 2, y, lado, lado, 0, 0, 112, 112);
    for (const q of [0.8, 0.6, 0.4, 0.2]) {
      const d = cv.toDataURL('image/jpeg', q).split(',')[1];
      if (validarFoto(d)) return d;
    }
    throw new Error('imagem inválida');
  } finally {
    URL.revokeObjectURL(u);
  }
}

// Rodinha com a foto ou a inicial. O aro mostra o nível do bot.
const TONS = ['#b5472f', '#2b6596', '#2f7a4d', '#8a5a14', '#6d4593', '#a83265'];
export function avatar(nome, foto = '', nivel = null) {
  const n = String(nome || '?');
  let h = 0;
  for (const ch of n) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  const letra = [...n][0].toUpperCase().replace(/[&<>"']/g, '?');
  return `<span class="avatar${nivel ? ` nv${nivel}` : ''}" style="--tom:${TONS[h % TONS.length]}">${validarFoto(foto) ? `<img src="data:image/jpeg;base64,${foto}" alt="">` : letra}</span>`;
}
