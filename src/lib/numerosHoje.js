// OS NÚMEROS DE HOJE, DO SEU JEITO (05/12/2026, o mockup "Menu, Indicadores, números de hoje e o rodapé do extrato",
// aprovado): o primeiro bloco dos Indicadores deixa de ter cinco números fixos. A pessoa escolhe NUM CATÁLOGO o que aparece
// (os juros, a inflação, as moedas, a cripto e a bolsa), EM QUE ORDEM, e COMO (cartões com curva · compactos · fita), e cada
// número tem a sua curva (30 dias, 12 meses ou nenhuma) e a sua variação (no dia, em 12 meses ou nenhuma). Funções puras
// (test/numerosHoje.test.js); quem lê os dados é `api/indicadores.js`, quem desenha é `components/indicadores/NumerosHoje.jsx`.
// A escolha fica no navegador (`indicadores_numeros`): só os ids, o desenho e as opções — nenhum valor.
import { pontoEm, ultimo } from './indicadores.js';

// `tipo`: 'taxa' (% ao ano, todo dia: a Selic e o CDI) · 'mes' (% de um mês, uma vez por mês) · 'acum' (% em 12 meses, uma
// vez por mês) · 'moeda' (R$, todo dia) · 'pontos' (o índice da bolsa). `lento` = muda devagar: a variação é em pontos
// percentuais em 12 meses, e não há a do dia. `sobeBom`: a cor da pílula (o juro que sobe é bom para quem investe; a
// inflação e a moeda que sobem, não).
const AZUL = 'var(--origem-cartao)';
const LARANJA = 'var(--origem-fixo)';
const VERDE = 'var(--serie-entradas)';
const VIOLETA = 'var(--serie-sobrou)';
const OURO = '#d4a017';
export const CATALOGO_NUMEROS = [
  { id: 'selic', grupo: 'Juros', nome: 'Selic (meta)', icone: 'juros', cor: AZUL, tipo: 'taxa', sobeBom: true },
  { id: 'cdi', grupo: 'Juros', nome: 'CDI', icone: 'tendencia', cor: AZUL, tipo: 'taxa', sobeBom: true },
  { id: 'poupanca', grupo: 'Juros', nome: 'Poupança', icone: 'juros', cor: AZUL, tipo: 'mes', sobeBom: true },
  { id: 'tr', grupo: 'Juros', nome: 'TR', icone: 'juros', cor: AZUL, tipo: 'mes', sobeBom: true },
  { id: 'ipca12', grupo: 'Inflação', nome: 'IPCA 12 meses', icone: 'inflacao', cor: LARANJA, tipo: 'acum', sobeBom: false },
  { id: 'ipcames', grupo: 'Inflação', nome: 'IPCA do mês', icone: 'inflacao', cor: LARANJA, tipo: 'mes', sobeBom: false },
  { id: 'igpm12', grupo: 'Inflação', nome: 'IGP-M 12 meses', icone: 'inflacao', cor: LARANJA, tipo: 'acum', sobeBom: false },
  { id: 'inpc12', grupo: 'Inflação', nome: 'INPC 12 meses', icone: 'inflacao', cor: LARANJA, tipo: 'acum', sobeBom: false },
  { id: 'usd', grupo: 'Moedas', nome: 'Dólar', icone: 'dolar', cor: VERDE, tipo: 'moeda', par: 'USD-BRL', casas: 4, sobeBom: false },
  { id: 'eur', grupo: 'Moedas', nome: 'Euro', icone: 'euro', cor: VIOLETA, tipo: 'moeda', par: 'EUR-BRL', casas: 4, sobeBom: false },
  { id: 'gbp', grupo: 'Moedas', nome: 'Libra', icone: 'moeda', cor: VIOLETA, tipo: 'moeda', par: 'GBP-BRL', casas: 4, sobeBom: false },
  { id: 'chf', grupo: 'Moedas', nome: 'Franco suíço', icone: 'moeda', cor: VERDE, tipo: 'moeda', par: 'CHF-BRL', casas: 4, sobeBom: false },
  { id: 'cad', grupo: 'Moedas', nome: 'Dólar canadense', icone: 'dolar', cor: VERDE, tipo: 'moeda', par: 'CAD-BRL', casas: 4, sobeBom: false },
  { id: 'jpy', grupo: 'Moedas', nome: 'Iene', icone: 'moeda', cor: VIOLETA, tipo: 'moeda', par: 'JPY-BRL', casas: 5, sobeBom: false },
  { id: 'ars', grupo: 'Moedas', nome: 'Peso argentino', icone: 'moeda', cor: VERDE, tipo: 'moeda', par: 'ARS-BRL', casas: 5, sobeBom: false },
  { id: 'btc', grupo: 'Cripto', nome: 'Bitcoin', icone: 'cripto', cor: OURO, tipo: 'moeda', par: 'BTC-BRL', casas: 0, sobeBom: true },
  { id: 'eth', grupo: 'Cripto', nome: 'Ethereum', icone: 'cripto', cor: OURO, tipo: 'moeda', par: 'ETH-BRL', casas: 0, sobeBom: true },
  { id: 'ibov', grupo: 'Bolsa', nome: 'Ibovespa', icone: 'tendencia', cor: VERDE, tipo: 'pontos', chave: 'IDX:IBOV', sobeBom: true },
  { id: 'ifix', grupo: 'Bolsa', nome: 'IFIX', icone: 'tendencia', cor: VERDE, tipo: 'pontos', chave: 'IDX:IFIX', sobeBom: true },
  { id: 'spx', grupo: 'Bolsa', nome: 'S&P 500', icone: 'tendencia', cor: AZUL, tipo: 'pontos', chave: 'IDX:SPX', sobeBom: true },
  { id: 'ndx', grupo: 'Bolsa', nome: 'Nasdaq', icone: 'tendencia', cor: AZUL, tipo: 'pontos', chave: 'IDX:NDX', sobeBom: true },
];
export const GRUPOS_NUMEROS = [
  { grupo: 'Juros', fonte: 'Banco Central' }, { grupo: 'Inflação', fonte: 'Banco Central' }, { grupo: 'Moedas', fonte: 'ao vivo · PTAX' },
  { grupo: 'Cripto', fonte: 'ao vivo' }, { grupo: 'Bolsa', fonte: 'a tela Ações' },
];
const POR_ID = Object.fromEntries(CATALOGO_NUMEROS.map((n) => [n.id, n]));
export const numeroDoCatalogo = (id) => POR_ID[id] ?? null;
export const ehLento = (def) => def.tipo === 'taxa' || def.tipo === 'mes' || def.tipo === 'acum';

// A GRADE LIVRE (05/12/2026, a opção B do mockup "Indicadores · os números de hoje, outras ideias", a pedido: "mais liberdade
// para alterar o layout"): o bloco é uma grade de até 6 VAGAS; cada número ocupa 1 a 3 vagas de largura (`w`) e 1 ou 2
// linhas (`h`) e tem o SEU desenho — 'curva' (o cartão com a curva embaixo), 'compacto' (o número e a variação) ou 'numero'
// (só o número, grande). Antes o desenho era um só para todos (cartões · compactos · fita) e "por linha"; a escolha
// guardada nesse jeito é lida com o desenho de antes em cada número (a fita vira compacto).
export const DESENHOS_CARTAO = ['curva', 'compacto', 'numero'];
export const LARGURAS = [1, 2, 3];
export const ALTURAS = [1, 2];
export const MAX_VAGAS = 6;
export const PADRAO_NUMEROS = { ids: ['selic', 'cdi', 'ipca12', 'usd', 'eur'], opcoes: { selic: { w: 2 } } };

// AS OPÇÕES DE CADA NÚMERO: a curva e a variação que fazem sentido para ele. O que sai uma vez por mês não tem a curva de 30
// dias; o que muda devagar não tem a variação do dia.
export function curvasDe(def) {
  return def.tipo === 'mes' || def.tipo === 'acum' ? ['12m', 'nenhuma'] : ['30d', '12m', 'nenhuma'];
}
export function variacoesDe(def) {
  return ehLento(def) ? ['12m', 'nenhuma'] : ['dia', '12m', 'nenhuma'];
}
export function opcaoDe(escolha, id) {
  const def = POR_ID[id];
  if (!def) return null;
  const o = escolha?.opcoes?.[id] ?? {};
  const curvas = curvasDe(def); const vars = variacoesDe(def);
  const desenho = DESENHOS_CARTAO.includes(o.desenho) ? o.desenho : 'curva';
  // o cartão com curva sempre tem uma (a "nenhuma" de antes é o desenho compacto)
  const curva = curvas.includes(o.curva) && !(desenho === 'curva' && o.curva === 'nenhuma') ? o.curva : (ehLento(def) ? '12m' : '30d');
  return {
    curva,
    variacao: vars.includes(o.variacao) ? o.variacao : (ehLento(def) ? '12m' : 'dia'),
    desenho,
    w: LARGURAS.includes(o.w) ? o.w : 1,
    h: ALTURAS.includes(o.h) ? o.h : 1,
  };
}

// A ESCOLHA GUARDADA, conferida: id que não existe sai (e o repetido), opção que não vale para o número sai. Sem nada
// guardado (ou ilegível), o padrão — os cinco de antes, a Selic com 2 vagas. O jeito de antes (`layout` para todos):
// 'compactos' e 'fita' viram o desenho 'compacto' de cada número que não tem o seu.
export function lerEscolha(texto) {
  let e = null;
  try { e = texto ? JSON.parse(texto) : null; } catch { e = null; }
  const padrao = () => ({ ids: [...PADRAO_NUMEROS.ids], opcoes: JSON.parse(JSON.stringify(PADRAO_NUMEROS.opcoes)) });
  if (!e || typeof e !== 'object' || !Array.isArray(e.ids)) return padrao();
  const ids = [...new Set(e.ids.filter((id) => POR_ID[id]))];
  const antigo = e.layout === 'compactos' || e.layout === 'fita' ? 'compacto' : null;
  const opcoes = {};
  for (const id of ids) {
    const o = e.opcoes?.[id] ?? {};
    const def = POR_ID[id]; const limpo = {};
    if (curvasDe(def).includes(o.curva)) limpo.curva = o.curva;
    if (variacoesDe(def).includes(o.variacao)) limpo.variacao = o.variacao;
    if (DESENHOS_CARTAO.includes(o.desenho)) limpo.desenho = o.desenho;
    else if (antigo || o.curva === 'nenhuma') limpo.desenho = 'compacto';
    if (LARGURAS.includes(o.w) && o.w > 1) limpo.w = o.w;
    if (ALTURAS.includes(o.h) && o.h > 1) limpo.h = o.h;
    if (Object.keys(limpo).length) opcoes[id] = limpo;
  }
  return { ids, opcoes };
}

// QUANTAS VAGAS cabem na largura medida: cada uma com pelo menos `minimo` px; de 2 a 6.
export function vagasNaLargura(largura, minimo = 150, vao = 12) {
  return Math.max(2, Math.min(MAX_VAGAS, Math.floor((largura + vao) / (minimo + vao))));
}

// ONDE CADA NÚMERO FICA na grade de `cols` vagas, na ordem da lista: o mesmo jeito do CSS grid sem `dense` — cada um vai
// para o primeiro lugar em que cabe DEPOIS do anterior (um buraco que ficou para trás não é preenchido por quem vem depois,
// então a ordem da tela é a da lista). A largura maior que as vagas encolhe. Devolve { pos: { id: { x, y, w, h } } (x e y
// de 0), linhas, fim: { x, y } — o primeiro lugar livre de 1 × 1 depois do último (o "+ Acrescentar") }.
export function posicionar(itens, cols) {
  const ocupado = [];
  const livre = (x, y, w, h) => {
    if (x + w > cols) return false;
    for (let j = y; j < y + h; j += 1) for (let i = x; i < x + w; i += 1) if (ocupado[j]?.[i]) return false;
    return true;
  };
  const marcar = (x, y, w, h) => {
    for (let j = y; j < y + h; j += 1) { ocupado[j] = ocupado[j] ?? []; for (let i = x; i < x + w; i += 1) ocupado[j][i] = true; }
  };
  const pos = {};
  let cx = 0; let cy = 0;
  const achar = (w, h) => {
    let x = cx; let y = cy;
    while (!livre(x, y, w, h)) { x += 1; if (x + w > cols) { x = 0; y += 1; } }
    return [x, y];
  };
  for (const it of itens) {
    const w = Math.min(it.w ?? 1, cols); const h = it.h ?? 1;
    const [x, y] = achar(w, h);
    marcar(x, y, w, h);
    pos[it.id] = { x, y, w, h };
    cx = x + w; cy = y;
    if (cx >= cols) { cx = 0; cy = y + 1; }
  }
  const [fx, fy] = achar(1, 1);
  const linhas = Math.max(ocupado.length, 0);
  return { pos, linhas, fim: { x: fx, y: fy } };
}

// MOVER um número para antes (ou depois) de outro; `alvo` null = para o fim. Um id novo entra no lugar.
export function moverNumero(ids, id, alvo, depois = false) {
  const sem = ids.filter((x) => x !== id);
  if (alvo === null || alvo === undefined || alvo === id || !sem.includes(alvo)) return alvo === id ? ids : [...sem, id];
  const i = sem.indexOf(alvo) + (depois ? 1 : 0);
  return [...sem.slice(0, i), id, ...sem.slice(i)];
}


// O QUE PRECISA SER LIDO para os números escolhidos: as séries do Banco Central de fora das cinco de sempre, os pares de
// moeda ao vivo e o histórico deles (o dólar e o euro já vêm pela PTAX) e os índices da bolsa.
const SGS_EXTRA = { poupanca: 195, tr: 7811, igpm12: 189, inpc12: 188 };
export function fontesDe(ids) {
  const defs = ids.map((id) => POR_ID[id]).filter(Boolean);
  return {
    sgs: defs.filter((d) => SGS_EXTRA[d.id]).map((d) => [d.id, SGS_EXTRA[d.id]]),
    pares: defs.filter((d) => d.par).map((d) => d.par),
    historico: defs.filter((d) => d.par && d.id !== 'usd' && d.id !== 'eur').map((d) => d.par),
    bolsa: defs.filter((d) => d.chave).map((d) => d.chave),
  };
}

// O % ACUMULADO EM 12 MESES de uma série mensal (em %): [['AAAA-MM-DD', 4,1]] para cada mês que tem os 11 de antes.
export function acumulado12(mensal) {
  const s = mensal ?? [];
  const out = [];
  for (let i = 11; i < s.length; i += 1) {
    const f = s.slice(i - 11, i + 1).reduce((t, [, v]) => t * (1 + v / 100), 1);
    out.push([s[i][0], (f - 1) * 100]);
  }
  return out;
}
// UM PONTO POR MÊS de uma série que sai todo dia com a taxa do mês que começa nele (a poupança, a série 195): o do dia 1
// (ou o primeiro do mês).
export function primeiroDoMes(s) {
  const m = new Map();
  (s ?? []).forEach((p) => { const c = p[0].slice(0, 7); if (!m.has(c) || p[0].endsWith('-01')) m.set(c, p); });
  return [...m.values()];
}
// O último ponto de cada mês (as curvas de 12 meses das séries diárias).
const ultimoDoMes = (s) => {
  const m = new Map();
  (s ?? []).forEach((p) => m.set(p[0].slice(0, 7), p));
  return [...m.values()];
};
const menosDias = (iso, n) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - n * 86400000).toISOString().slice(0, 10);

// A CURVA de um número: [[data, valor]] — 30 dias (os pontos de cada dia), 12 meses (o último de cada mês, 13 pontos: o
// mesmo mês do ano passado até hoje) ou nada.
export function recortar(serie, curva, hoje) {
  if (!serie?.length || curva === 'nenhuma') return [];
  if (curva === '30d') return serie.filter((p) => p[0] >= menosDias(hoje, 31));
  return ultimoDoMes(serie).slice(-13);
}

// O valor de um ano antes do último: o ponto publicado até lá; se a série não chega tão longe (o histórico das moedas ao
// vivo tem ~360 dias), o primeiro dela, quando começa até 20 dias depois.
function umAnoAntes(serie) {
  const u = ultimo(serie);
  if (!u) return null;
  const alvo = `${Number(u[0].slice(0, 4)) - 1}${u[0].slice(4)}`;
  const p = pontoEm(serie, alvo);
  if (p) return p;
  return serie[0] && serie[0][0] <= menosDias(alvo, -20) ? serie[0] : null;
}

// UM NÚMERO PRONTO PARA DESENHAR: { def, valor (o número), data, serie (a do número inteiro), curva (o recorte), variacao
// ({ v, unidade: '%' | 'p.p.', quando } ou null), extra (o que o subtítulo usa) }. `fontes`: { serie, agora } — a série do
// número (já com o ponto de agora, nas moedas) e a cotação ao vivo ({ valor, varDia, quando }) se houver.
export function montarNumero(def, fontes, opcao, hoje) {
  const serie = fontes?.serie ?? [];
  const u = ultimo(serie);
  if (!u) return { def, valor: null, data: null, serie, curva: [], variacao: null, extra: {} };
  let variacao = null;
  if (opcao.variacao === 'dia') {
    if (fontes.agora?.varDia !== null && fontes.agora?.varDia !== undefined) variacao = { v: fontes.agora.varDia * 100, unidade: '%', quando: 'no dia' };
    else if (serie.length > 1 && serie[serie.length - 2][1]) variacao = { v: (u[1] / serie[serie.length - 2][1] - 1) * 100, unidade: '%', quando: 'no dia' };
  } else if (opcao.variacao === '12m') {
    const a = umAnoAntes(serie);
    if (a) variacao = ehLento(def) ? { v: u[1] - a[1], unidade: 'p.p.', quando: 'em 12 meses' } : (a[1] ? { v: (u[1] / a[1] - 1) * 100, unidade: '%', quando: 'em 12 meses' } : null);
  }
  return { def, valor: u[1], data: u[0], serie, curva: recortar(serie, opcao.curva, hoje), variacao, extra: {} };
}
