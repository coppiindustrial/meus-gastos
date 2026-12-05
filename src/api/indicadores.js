// OS INDICADORES DO MERCADO (06/11/2026, o mockup aprovado "Indicadores e importações", opção A): tudo PÚBLICO e aberto ao
// navegador (CORS), sem nada pessoal na consulta. As séries do SGS do Banco Central — a Selic meta (432, % ao ano), o CDI
// (4389, % ao ano), o IPCA do mês (433) e o de 12 meses (13522), o dólar (1) e o euro (21619) PTAX de venda (R$) — e a
// pesquisa FOCUS do Banco Central (o Olinda: as medianas anuais do mercado para o IPCA, a Selic e o câmbio). A taxa do
// Tesouro IPCA+ de hoje fica de fora (opção A do mockup): o site do Tesouro não deixa o navegador ler.
// Cada parte que falhar volta null (o bloco dela avisa) e a tela segue com as outras.
// O DÓLAR E O EURO DE AGORA (10/11/2026, a pedido): a PTAX sai uma vez por dia (perto das 13h); o câmbio comercial ao vivo
// vem da AwesomeAPI (pública, aberta ao navegador, sem chave; atualiza a cada ~30 s) — `cotacaoAgora`, que a tela relê a
// cada minuto. Falhou, null: o cartão volta à PTAX.
import { lerCotacaoAgora, lerCotacoes, lerHistoricoMoeda } from '../lib/indicadores.js';
import { acumulado12, primeiroDoMes } from '../lib/numerosHoje.js';
import { lerAoVivo } from './rendaVariavel.js';
import { lerSgs } from './sgs.js';

// As séries do SGS: a leitura (e o 304 sem conteúdo que a API às vezes repete) mora em `sgs.js`.
const menosDias = (iso, n) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - n * 86400000).toISOString().slice(0, 10);

// TENTA DE NOVO (10/11/2026): a API do Banco Central falha às vezes numa série e não nas outras (o CDI e o IPCA de 12 meses
// vieram "—" com a Selic e o IPCA do mês lidos na mesma hora). Três tentativas, com 1 s e 3 s de espera, antes do null.
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function comTentativas(ler) {
  for (const ms of [1000, 3000]) {
    try { return await ler(); } catch { await espera(ms); }
  }
  return ler();
}

// [['AAAA-MM-DD', número]] desde `desde` (a Selic meta vem com datas FUTURAS — vale até a próxima reunião —: corta em `ate`)
// (as tentativas, cada uma com outra data final por causa do 304 sem conteúdo, são as de `lerSgs`)
const serie = async (n, desde, ate) => {
  const lista = await lerSgs(n, desde);
  return lista
    .map((x) => [String(x.data).split('/').reverse().join('-'), Number(String(x.valor).replace(',', '.'))])
    .filter(([d, v]) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(v) && (!ate || d <= ate));
};

// As medianas da Focus (as anuais, a base de cálculo 0 = todas as instituições), as mais novas primeiro. Desde 05/12/2026
// os últimos ~90 dias dos três anos da tabela (~540 linhas): a seta do que mudou em 4 semanas e o balão com 12.
const focus = (hoje) => comTentativas(async () => {
  const ano = Number(hoje.slice(0, 4));
  const filtro = "(Indicador eq 'IPCA' or Indicador eq 'Selic' or Indicador eq 'Câmbio') and baseCalculo eq 0"
    + ` and Data ge '${menosDias(hoje, 92)}' and (${[ano, ano + 1, ano + 2].map((a) => `DataReferencia eq '${a}'`).join(' or ')})`;
  const url = 'https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais'
    + `?$top=3000&$filter=${encodeURIComponent(filtro)}&$orderby=${encodeURIComponent('Data desc')}&$format=json&$select=Indicador,Data,DataReferencia,Mediana`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Focus: ${r.status}`);
  return (await r.json()).value ?? [];
});

// NO MÍNIMO 20 s ENTRE DUAS LEITURAS (a mesma promessa para quem pedir antes): a tela que se remonta (mudar a largura troca
// o casco do celular pelo do computador) relia a cada vez — foram 12 chamadas em 17 s ao redimensionar.
const INTERVALO_MIN = 20000;
let ultimaLeitura = { em: 0, promessa: null };
export function cotacaoAgora() {
  if (ultimaLeitura.promessa && Date.now() - ultimaLeitura.em < INTERVALO_MIN) return ultimaLeitura.promessa;
  const promessa = (async () => {
    try {
      const r = await fetch('https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL', { cache: 'no-store' });
      if (!r.ok) return null;
      const c = lerCotacaoAgora(await r.json());
      return c.usd || c.eur ? c : null;
    } catch {
      return null;
    }
  })();
  ultimaLeitura = { em: Date.now(), promessa };
  return promessa;
}

// AS MOEDAS QUE A PESSOA ESCOLHEU (05/12/2026, os números de hoje): os pares ao vivo de uma vez — { 'GBP-BRL': { valor,
// varDia, quando } } — com o mesmo intervalo mínimo por lista de pares. Falhou, null.
const leituras = new Map();
export function cotacoesAgora(pares) {
  if (!pares?.length) return Promise.resolve({});
  const chave = [...pares].sort().join(',');
  const antes = leituras.get(chave);
  if (antes && Date.now() - antes.em < INTERVALO_MIN) return antes.promessa;
  const promessa = (async () => {
    try {
      const r = await fetch(`https://economia.awesomeapi.com.br/json/last/${chave}`, { cache: 'no-store' });
      return r.ok ? lerCotacoes(await r.json()) : null;
    } catch {
      return null;
    }
  })();
  leituras.set(chave, { em: Date.now(), promessa });
  return promessa;
}
// O HISTÓRICO DE UMA MOEDA (a curva e os 12 meses da libra, do iene, do bitcoin…): os ~360 dias que a AwesomeAPI dá, uma vez
// por sessão. Falhou, null (e tenta de novo na próxima vez).
const historicos = new Map();
export function historicoMoeda(par) {
  if (!historicos.has(par)) {
    historicos.set(par, (async () => {
      try {
        const r = await fetch(`https://economia.awesomeapi.com.br/json/daily/${par}/400`);
        if (!r.ok) throw new Error(String(r.status));
        return lerHistoricoMoeda(await r.json());
      } catch {
        historicos.delete(par);
        return null;
      }
    })());
  }
  return historicos.get(par);
}
// AS SÉRIES DE FORA DAS DE SEMPRE (os números de hoje): a poupança (195, a taxa do mês de cada aniversário → um ponto por
// mês), a TR (7811), o IGP-M (189) e o INPC (188) do mês → o acumulado de 12 meses. Três anos: a curva de 12 meses e a
// variação contra um ano antes. `lista`: [[id, número]] de `fontesDe`. { id: série ou null }.
export async function seriesExtras(lista, hoje) {
  const desde = `${Number(hoje.slice(0, 4)) - 3}-01-01`;
  const lidas = await Promise.all(lista.map(([, n]) => serie(n, desde, hoje).catch(() => null)));
  return Object.fromEntries(lista.map(([id], i) => {
    const s = lidas[i];
    if (!s) return [id, null];
    if (id === 'poupanca') return [id, primeiroDoMes(s)];
    if (id === 'igpm12' || id === 'inpc12') return [id, acumulado12(s)];
    return [id, s];
  }));
}
// OS ÍNDICES DA BOLSA (os números de hoje): os de 12 meses da função `cotacoes` (a ação "ao_vivo", a mesma da tela Ações; pede o
// login) → { 'IDX:IBOV': { serie: [['AAAA-MM-DD', pontos]], varDia (fração), quando } }. O último ponto é o preço de agora.
// Falhou (ou a função é a de antes), null.
const diaDe = (t) => new Date((t - 3 * 3600) * 1000).toISOString().slice(0, 10);
export async function indicesDaBolsa(chaves) {
  if (!chaves?.length) return {};
  try {
    const r = await lerAoVivo(chaves, '1y');
    if (!r?.itens) return null;
    const out = {};
    for (const [k, v] of Object.entries(r.itens)) {
      const m = new Map();
      (v.pontos ?? []).forEach(([t, p]) => { if (Number.isFinite(p)) m.set(diaDe(t), p); });
      if (Number.isFinite(v.preco)) m.set(v.quando ? diaDe(v.quando) : [...m.keys()].pop(), v.preco);
      const serieK = [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
      const n = serieK.length;
      out[k] = { serie: serieK, varDia: n > 1 && serieK[n - 2][1] ? serieK[n - 1][1] / serieK[n - 2][1] - 1 : null, quando: v.quando ?? null };
    }
    return out;
  } catch {
    return null;
  }
}

// O DÓLAR PTAX DE CADA DIA desde `desde` (a renda variável: o dólar sugerido de uma operação no exterior e o de cada fim de
// mês no Patrimônio). Falhou, null.
export const dolarDiario = (desde) => serie(1, desde, null).catch(() => null);

export async function carregarIndicadores(hoje) {
  // DEZ ANOS da Selic e do IPCA de 12 meses (05/12/2026: o período 2 · 5 · 10 anos do gráfico; a API do SGS não aceita uma
  // janela diária de mais de 10 anos), o IPCA do mês desde dois anos atrás (as colunas e a carteira), o CDI de 400 dias (a
  // curva e os 12 meses do cartão) e CINCO ANOS do dólar e do euro (30 dias · 12 meses · 5 anos)
  const dezAnos = menosDias(hoje, 3650);
  const desde = `${Number(hoje.slice(0, 4)) - 2}-01-01`;
  const pega = (p) => p.catch(() => null);
  const [selic, cdi, ipca, ipca12, usd, eur, expectativas] = await Promise.all([
    pega(serie(432, dezAnos, hoje)), pega(serie(4389, menosDias(hoje, 400), hoje)), pega(serie(433, desde)), pega(serie(13522, dezAnos)),
    pega(serie(1, menosDias(hoje, 1830), hoje)), pega(serie(21619, menosDias(hoje, 1830), hoje)), pega(focus(hoje)),
  ]);
  return { selic, cdi, ipca, ipca12, usd, eur, expectativas };
}
