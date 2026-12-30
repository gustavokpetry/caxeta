// ranking.js — placar do grupo, somado de uma noite para outra. Fica guardado
// no aparelho de quem cria a sala (ou onde várias pessoas jogam juntas).
import { esc } from './comum.js';

const CHAVE = 'cartas.ranking';
export const CAMPOS = [
  ['partidas', 'Partidas'],
  ['vitorias', 'Vitórias'],
  ['torneios', 'Torneios'],
  ['batidas', 'Batidas'],
  ['furos', 'Furou a vez'],
  ['corridas', 'Correu'],
  ['trucos', 'Pediu truco'],
  ['receitas', 'Usou a Receita'],
  ['naturais', '21 de saída'],
  ['palpites', 'Palpites certos'],
  ['sinucas', 'Sinucas'],
  ['cervejas', 'Cervejas'],
];

export function lerRanking() {
  try {
    const r = JSON.parse(localStorage.getItem(CHAVE));
    return r && typeof r === 'object' && !Array.isArray(r) ? r : {};
  } catch {
    return {};
  }
}

export function somar(nome, campo, n = 1) {
  const limpo = String(nome || '').trim();
  if (!limpo || /^jogador \d$/i.test(limpo) || !(n > 0)) return;
  const r = lerRanking();
  const k = 'n:' + limpo.toLowerCase();
  r[k] = r[k] || { nome: limpo };
  r[k][campo] = (r[k][campo] || 0) + n;
  try {
    localStorage.setItem(CHAVE, JSON.stringify(r));
  } catch {
    /* sem armazenamento */
  }
}

export function apagarRanking() {
  try {
    localStorage.removeItem(CHAVE);
  } catch {
    /* sem armazenamento */
  }
}

// Números vindos de outro aparelho também passam por aqui: só texto e inteiros.
export function linhasDoRanking(r = lerRanking()) {
  const int = (x) => (Number.isFinite(x) ? Math.max(0, Math.floor(x)) : 0);
  return Object.values(r && typeof r === 'object' ? r : {})
    .filter((p) => p && typeof p.nome === 'string')
    .slice(0, 60)
    .map((p) => ({ nome: p.nome.slice(0, 14), ...Object.fromEntries(CAMPOS.map(([c]) => [c, int(p[c])])) }))
    .sort((a, b) => b.vitorias - a.vitorias || b.torneios - a.torneios || a.partidas - b.partidas);
}

export function htmlRanking(r) {
  const l = linhasDoRanking(r);
  if (!l.length) return '<p class="dica">Ainda vazio. Conta toda partida com duas pessoas ou mais, online ou no mesmo aparelho.</p>';
  // Só mostra as colunas que alguém já pontuou.
  const cols = CAMPOS.filter(([c]) => c === 'partidas' || c === 'vitorias' || l.some((p) => p[c]));
  return `<div class="rolagem"><table class="tabela ranking"><tr><th>Nome</th>${cols.map(([, n]) => `<th>${n}</th>`).join('')}</tr>${l
    .map((p, i) => `<tr class="${i === 0 && p.vitorias ? 'voce' : ''}"><td>${esc(p.nome)}</td>${cols.map(([c]) => `<td>${p[c] || '–'}</td>`).join('')}</tr>`)
    .join('')}</table></div>`;
}
