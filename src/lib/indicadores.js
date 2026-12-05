// AS CONTAS DOS INDICADORES (06/11/2026, o mockup aprovado "Indicadores e importações", opção A). Funções puras
// (test/indicadores.test.js). As séries chegam como [['AAAA-MM-DD', número]], o número como o Banco Central publica: a
// Selic, o CDI e o IPCA em % (13,75 = 13,75%), o dólar e o euro em R$.

export const ultimo = (s) => (s?.length ? s[s.length - 1] : null);

// As MUDANÇAS de uma série em degraus (a Selic meta): [{ data, valor }] — o primeiro ponto e cada troca de valor.
export function degraus(s) {
  const out = [];
  (s ?? []).forEach(([d, v]) => { if (!out.length || out[out.length - 1].valor !== v) out.push({ data: d, valor: v }); });
  return out;
}

const menosMeses = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  const t = y * 12 + (m - 1) - n;
  const ano = Math.floor(t / 12); const mes = (t % 12) + 1;
  const ult = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return `${ano}-${String(mes).padStart(2, '0')}-${String(Math.min(d, ult)).padStart(2, '0')}`;
};
// O ponto publicado até `data` (o último com data ≤ ela), ou null.
export function pontoEm(s, data) {
  let r = null;
  for (const p of s ?? []) { if (p[0] <= data) r = p; else break; }
  return r;
}
// A variação do último valor contra o de `meses` antes (o dólar em 12 meses: 0,029 = +2,9%), ou null.
export function variacaoEm(s, meses) {
  const u = ultimo(s);
  if (!u) return null;
  const a = pontoEm(s, menosMeses(u[0], meses));
  return a && a[1] ? u[1] / a[1] - 1 : null;
}
// A variação do último dia publicado contra o anterior.
export function variacaoNoDia(s) {
  if (!s || s.length < 2) return null;
  const [a, b] = s.slice(-2);
  return a[1] ? b[1] / a[1] - 1 : null;
}
// O último valor de cada mês: [{ competencia: 'AAAA-MM', valor }] (as curvinhas dos cartões).
export function porMes(s) {
  const m = new Map();
  (s ?? []).forEach(([d, v]) => m.set(d.slice(0, 7), v));
  return [...m.entries()].map(([competencia, valor]) => ({ competencia, valor }));
}
// O JURO REAL: quanto a Selic rende acima da inflação de 12 meses, (1 + Selic) ÷ (1 + IPCA) − 1. Entram em %, sai fração.
export const juroReal = (selic, ipca12) => (selic === null || selic === undefined || ipca12 === null || ipca12 === undefined
  ? null : (1 + selic / 100) / (1 + ipca12 / 100) - 1);

// A FOCUS por ano: { IPCA: { data, valores: [m, …] }, Selic: …, 'Câmbio': … } — a pesquisa MAIS NOVA de cada indicador, a
// mediana de cada ano pedido (null sem ela). `linhas`: as do Olinda ({ Indicador, Data, DataReferencia, Mediana }).
export function focusPorAno(linhas, anos) {
  const out = {};
  for (const ind of ['IPCA', 'Selic', 'Câmbio']) {
    const dela = (linhas ?? []).filter((l) => l.Indicador === ind);
    if (!dela.length) continue;
    const data = dela.reduce((m, l) => (l.Data > m ? l.Data : m), '');
    const v = {};
    dela.filter((l) => l.Data === data).forEach((l) => { v[String(l.DataReferencia)] = l.Mediana; });
    out[ind] = { data, valores: anos.map((a) => v[String(a)] ?? null) };
  }
  return out;
}

// A FOCUS COM O QUE MUDOU (05/12/2026, o mockup "Menu, Indicadores…"): a de `focusPorAno` e, para cada indicador, a
// pesquisa de 4 SEMANAS ANTES e a de 12 (a última com data até 28 e até 84 dias antes da mais nova) — a seta da tabela e o
// balão. `linhas`: as do Olinda dos últimos ~90 dias.
const menosDiasIso = (iso, n) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - n * 86400000).toISOString().slice(0, 10);
export function focusComHistorico(linhas, anos) {
  const out = focusPorAno(linhas, anos);
  for (const ind of Object.keys(out)) {
    const dela = (linhas ?? []).filter((l) => l.Indicador === ind);
    const em = (limite) => {
      const data = dela.reduce((m, l) => (l.Data <= limite && l.Data > m ? l.Data : m), '');
      if (!data) return null;
      const v = {};
      dela.filter((l) => l.Data === data).forEach((l) => { v[String(l.DataReferencia)] = l.Mediana; });
      return { data, valores: anos.map((a) => v[String(a)] ?? null) };
    };
    out[ind].antes4 = em(menosDiasIso(out[ind].data, 28));
    out[ind].antes12 = em(menosDiasIso(out[ind].data, 84));
  }
  return out;
}

// SUA CARTEIRA × CDI × IPCA: cada mês FECHADO (antes de `mesAtual`) com o rendimento da carteira (`meses`, os de
// `rendimentoDasSeries`: o `pct` do mês, fração), o CDI do mês (`cdiMes`: { 'AAAA-MM': fração }) e o IPCA do mês (`ipca`:
// a série 433, em %). Devolve [{ competencia, carteira, cdi, ipca, real, doCdi }] — `real` = acima da inflação,
// `doCdi` = a carteira como % do CDI (1,02 = 102%).
export function carteiraContraIndices(meses, cdiMes, ipca, mesAtual) {
  const ipcaMes = {};
  (ipca ?? []).forEach(([d, v]) => { ipcaMes[d.slice(0, 7)] = v / 100; });
  return (meses ?? [])
    .filter((m) => m.competencia < mesAtual && m.pct !== null && m.pct !== undefined)
    .map((m) => {
      const cdi = cdiMes?.[m.competencia] ?? null;
      const i = ipcaMes[m.competencia] ?? null;
      return { competencia: m.competencia, carteira: m.pct, cdi, ipca: i, real: i === null ? null : (1 + m.pct) / (1 + i) - 1, doCdi: cdi ? m.pct / cdi : null };
    });
}

// A COTAÇÃO AO VIVO (10/11/2026, a pedido: "queria que atualizasse com mais frequência"): a PTAX do Banco Central sai UMA
// VEZ POR DIA (por volta das 13h; antes disso a de hoje não existe e o cartão mostrava a de ontem). O número de AGORA vem
// do câmbio comercial da AwesomeAPI (`api/indicadores.js`, relido a cada minuto pela tela), e a PTAX segue no histórico.
// `lerCotacaoAgora`: a resposta dela → { usd, eur } com { valor (R$), varDia (fração), quando ('AAAA-MM-DD HH:MM:SS',
// a hora de Brasília) } — o que vier sem número fica null.
const umaCotacao = (x) => {
  const valor = Number(x?.bid); const varDia = Number(x?.pctChange) / 100;
  return Number.isFinite(valor) && valor > 0 && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(x?.create_date ?? '')
    ? { valor, varDia: Number.isFinite(varDia) ? varDia : null, quando: x.create_date } : null;
};
export function lerCotacaoAgora(json) {
  return { usd: umaCotacao(json?.USDBRL), eur: umaCotacao(json?.EURBRL) };
}
// AS MOEDAS QUE A PESSOA ESCOLHEU (05/12/2026, os números de hoje): a mesma resposta, por par — { 'GBP-BRL': { valor, varDia,
// quando } }; o par sem número fica de fora.
export function lerCotacoes(json) {
  const out = {};
  for (const x of Object.values(json ?? {})) {
    const c = umaCotacao(x);
    if (c && x.code && x.codein) out[`${x.code}-${x.codein}`] = c;
  }
  return out;
}
// O HISTÓRICO DE UMA MOEDA na AwesomeAPI (`/json/daily/PAR/N`: do mais novo ao mais antigo, `timestamp` em segundos):
// [['AAAA-MM-DD', valor]] do mais antigo ao mais novo, um por dia (o dia em Brasília; o mais novo do dia fica).
export function lerHistoricoMoeda(lista) {
  const m = new Map();
  for (const x of [...(lista ?? [])].reverse()) {
    const t = Number(x?.timestamp); const v = Number(x?.bid);
    if (!Number.isFinite(t) || !Number.isFinite(v) || v <= 0) continue;
    m.set(new Date((t - 3 * 3600) * 1000).toISOString().slice(0, 10), v);
  }
  return [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

// A META DE INFLAÇÃO de cada ano (o Conselho Monetário Nacional): o centro e a tolerância, em %. Desde 2025 a meta é
// contínua, 3% com 1,5 para cada lado. A faixa do gráfico "Selic, IPCA e o juro real".
const METAS = [[2005, 4.5, 2.5], [2006, 4.5, 2], [2017, 4.5, 1.5], [2019, 4.25, 1.5], [2020, 4, 1.5], [2021, 3.75, 1.5], [2022, 3.5, 1.5], [2023, 3.25, 1.5], [2024, 3, 1.5]];
export function metaDeInflacao(ano) {
  const m = [...METAS].reverse().find(([a]) => a <= ano);
  return m ? { centro: m[1], tol: m[2] } : null;
}
// A faixa da meta entre duas datas: [['AAAA-MM-DD', piso, teto, centro]] — um ponto em `de`, um em cada 1º de janeiro e um
// em `ate` (o gráfico desenha em degraus).
export function faixaDaMeta(de, ate) {
  const out = [];
  const ponto = (iso) => { const m = metaDeInflacao(Number(iso.slice(0, 4))); if (m) out.push([iso, m.centro - m.tol, m.centro + m.tol, m.centro]); };
  ponto(de);
  for (let a = Number(de.slice(0, 4)) + 1; a <= Number(ate.slice(0, 4)); a += 1) ponto(`${a}-01-01`);
  if (ate > (out[out.length - 1]?.[0] ?? '')) ponto(ate);
  return out;
}

// O IPCA DE UM ANO (o subtítulo do "IPCA de cada mês"): o acumulado (fração) e a média de cada mês (%) dos meses publicados.
export function ipcaDoAno(ipca, ano) {
  const dele = (ipca ?? []).filter(([d]) => d.startsWith(`${ano}-`));
  if (!dele.length) return null;
  const acumulado = dele.reduce((f, [, v]) => f * (1 + v / 100), 1) - 1;
  return { acumulado, media: dele.reduce((t, [, v]) => t + v, 0) / dele.length, meses: dele.length };
}

// A CARTEIRA EM 12 MESES (o subtítulo do "Sua carteira × CDI × IPCA"): os últimos 12 meses fechados (ou os que houver)
// compostos — a carteira, o CDI, o % do CDI e o juro real. `linhas`: as de `carteiraContraIndices`.
export function carteiraNoPeriodo(linhas) {
  const ult = (linhas ?? []).slice(-12);
  if (!ult.length) return null;
  const comp = (k) => (ult.every((m) => m[k] !== null) ? ult.reduce((f, m) => f * (1 + m[k]), 1) - 1 : null);
  const carteira = comp('carteira'); const cdi = comp('cdi'); const ipca = comp('ipca');
  return { meses: ult.length, carteira, cdi, ipca, doCdi: cdi ? carteira / cdi : null, real: ipca === null ? null : (1 + carteira) / (1 + ipca) - 1 };
}
// A série da PTAX COM O PONTO DE AGORA: o valor ao vivo entra como o ponto do dia dele (no lugar da PTAX do mesmo dia, se
// já saiu); sem cotação ao vivo, a série como está.
export function comAgora(s, agora) {
  if (!agora) return s ?? [];
  const dia = agora.quando.slice(0, 10);
  return [...(s ?? []).filter(([d]) => d < dia), [dia, agora.valor]];
}
