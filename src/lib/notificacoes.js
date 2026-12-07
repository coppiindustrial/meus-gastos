// AS NOTIFICAÇÕES (07/12/2026, o mockup "Renda fixa · notificações, conferir e a contagem", a opção A no jeito do Gestor):
// o sino da barra lateral e a gaveta à direita. Os avisos NÃO SÃO GUARDADOS: saem do que o app já sabe, a cada leitura —
// a carteira da renda fixa (as marcas dos aportes), os números do menu e os proventos. O banco só guarda o que a pessoa já
// leu e arquivou, pela CHAVE do aviso (`notificacoes_lidas`, migration 038; `api/notificacoes.js`). Contas puras,
// testadas em test/notificacoes.test.js. Valores em centavos; datas 'AAAA-MM-DD'.
//
// DUAS ABAS (e as Arquivadas):
//   · A FAZER (`aba: 'fazer'`): o que pede a pessoa — o reaplicado para CONFERIR, o vencimento que voltou para a conta (para
//     AVALIAR), o vencimento que o app ainda vai reaplicar, os fixos a lançar, o que falta importar, o que falta revisar.
//     Some sozinho quando resolvido. O número do sino conta os NOVOS (não lidos e não arquivados) daqui.
//   · PARA SABER (`aba: 'saber'`): vence em 7 dias, o IR que cai de faixa, o IOF que zera, o provento recebido. Passa sozinho.
// Nos avisos de CONTAGEM (fixos, importar, revisar) o lido guarda o `nivel` (quantos havia): o número subiu, o aviso volta a
// ser novo; desceu, o nível guardado desce junto (`niveisParaBaixar`), senão "8 lidos" esconderia os 5 da próxima fatura.
import { diasEntre, fimDoIOF, pagaIOF, pagaIR, proximaQueda } from './carteira.js';
import { formatBRL } from './dinheiro.js';
import { formatDate } from './format.js';

export const DIAS_ANTES = 7; // "vence em breve", "o IR cai", "o IOF zera": avisa a partir de 7 dias antes
export const DIAS_AVALIAR = 30; // o vencimento que voltou para a conta fica para avaliar por 30 dias (o mesmo do Patrimônio)
export const DIAS_ARQUIVO = 30; // os resolvidos ficam nas Arquivadas por 30 dias
export const DIAS_PROVENTO = 7;

// AS ÁREAS (o ícone redondo de cada aviso e os filtros da gaveta), na ordem dos filtros
export const AREAS = [
  { key: 'rf', label: 'Renda fixa', sigla: 'RF', cor: '#7c3aed' },
  { key: 'rv', label: 'Renda variável', sigla: 'RV', cor: '#0f766e' },
  { key: 'gf', label: 'Gastos fixos', sigla: 'GF', cor: '#c2410c' },
  { key: 'im', label: 'Importar', sigla: 'IM', cor: '#1d4ed8' },
  { key: 'pd', label: 'Pendências', sigla: 'PD', cor: '#525252' },
];
// OS TIPOS (o ⚙ da gaveta liga e desliga cada um; lembrados no navegador em `notif_desligados`)
export const TIPOS = [
  { key: 'conferir', label: 'O app reaplicou um vencimento', aba: 'fazer' },
  { key: 'venceu', label: 'Venceu e voltou para a conta', aba: 'fazer' },
  { key: 'fixos', label: 'Gastos fixos a lançar', aba: 'fazer' },
  { key: 'importar', label: 'Faturas e extratos a importar', aba: 'fazer' },
  { key: 'revisar', label: 'Lançamentos a revisar', aba: 'fazer' },
  { key: 'vence', label: 'Vence em breve', aba: 'saber' },
  { key: 'ir', label: 'O IR cai de faixa', aba: 'saber' },
  { key: 'iof', label: 'O IOF zera', aba: 'saber' },
  { key: 'provento', label: 'Provento recebido', aba: 'saber' },
];

const fmtPct = (f) => `${String(Math.round(f * 1000) / 10).replace('.', ',')}%`;
const doDeposito = (ap) => (ap.origem === 'antigo' ? ap.aplicado_em ?? ap.data : ap.data);
const desdeIR = (ap) => (ap.origem === 'antigo' ? ap.aplicado_em ?? null : ap.data);
const linkAporte = (ap, extra = '') => `/investimentos?inv=${ap.investimento_id}&aporte=${ap.id}${extra}`;

// QUANDO, no canto do aviso: "hoje", "ontem", "N dias" (para trás) ou "em N dias" (para a frente)
export function quando(data, hoje) {
  const d = diasEntre(data, hoje);
  if (d === 0) return 'hoje';
  if (d === 1) return 'ontem';
  if (d > 1) return d <= 30 ? `${d} dias` : formatDate(data);
  if (d === -1) return 'amanhã';
  return `em ${-d} dias`;
}

// A RENDA FIXA: os avisos que saem dos aportes (sem o CDI: o que precisa da conta do dia fica na tela).
// { cadastro, aportes, resgates } como `listarCarteira` devolve.
export function avisosDaRendaFixa({ cadastro = [], aportes = [], resgates = [] }, hoje) {
  const inv = new Map(cadastro.map((i) => [i.id, i]));
  const seguinte = new Map(aportes.filter((a) => a.reaplicado_de).map((a) => [a.reaplicado_de, a]));
  const porId = new Map(aportes.map((a) => [a.id, a]));
  // o aporte que um resgate de "tudo" encerrou antes do vencimento
  const tirouTudo = new Map();
  resgates.filter((r) => r.tudo).forEach((r) => { if (!tirouTudo.has(r.aporte_id) || r.data < tirouTudo.get(r.aporte_id)) tirouTudo.set(r.aporte_id, r.data); });
  const encerradoAntes = (ap) => tirouTudo.has(ap.id) && (!ap.vencimento || tirouTudo.get(ap.id) < ap.vencimento);
  const out = [];
  const resolvidos = [];
  const grupos = new Map(); // o IR e o IOF, por investimento e dia

  aportes.forEach((ap) => {
    const i = inv.get(ap.investimento_id);
    if (!i) return;
    // O REAPLICADO PARA CONFERIR (o aporte novo que o app gravou no vencimento)
    if (ap.reaplicado_de) {
      const de = porId.get(ap.reaplicado_de) ?? null;
      if (ap.conferir) {
        out.push({
          chave: `conferir:${ap.id}`, tipo: 'conferir', area: 'rf', aba: 'fazer', data: ap.data,
          forte: `O app reaplicou o ${i.nome}`, resto: ' · confira com o banco',
          destaque: formatBRL(Number(ap.valor_centavos)), sub: ap.vencimento ? `vence ${formatDate(ap.vencimento)}` : 'reaplicado pelo app',
          citacao: `Venceu em ${formatDate(ap.data)}: o app reaplicou o valor do dia menos o IR. Compare o valor aplicado e o vencimento com o banco.`,
          link: linkAporte(ap), inv: i, ap, de,
        });
      } else if ('conferir' in ap && diasEntre(ap.data, hoje) <= DIAS_ARQUIVO) {
        resolvidos.push({
          chave: `conferir:${ap.id}`, tipo: 'conferir', area: 'rf', data: ap.data, forte: `${i.nome} reaplicado`, resto: ' · conferido',
          destaque: formatBRL(Number(ap.valor_centavos)), sub: ap.vencimento ? `vence ${formatDate(ap.vencimento)}` : 'reaplicado pelo app', link: linkAporte(ap), inv: i, ap,
        });
      }
    }
    if (encerradoAntes(ap)) return;
    const v = ap.vencimento;
    // O VENCIMENTO QUE JÁ PASSOU
    if (v && v <= hoje && !seguinte.has(ap.id)) {
      const reaplica = i.no_vencimento === 'reaplica' && !ap.nao_reaplicar;
      const dias = diasEntre(v, hoje);
      if (reaplica) {
        // o app reaplica quando a Renda fixa (ou o Patrimônio) abre: até lá, um aviso para abrir
        out.push({
          chave: `reaplicar:${ap.id}`, tipo: 'venceu', area: 'rf', aba: 'fazer', data: v,
          forte: `O ${i.nome} venceu`, resto: ' · o app reaplica ao abrir a Renda fixa',
          destaque: formatDate(v), sub: `aporte de ${formatDate(doDeposito(ap))}`, link: linkAporte(ap), inv: i, ap, reaplicar: true,
        });
      } else if ('vencimento_visto' in ap && dias <= DIAS_AVALIAR) {
        const item = {
          chave: `venceu:${ap.id}`, tipo: 'venceu', area: 'rf', aba: 'fazer', data: v,
          forte: `O ${i.nome} venceu`, resto: ' e voltou para a conta',
          destaque: formatDate(v), sub: `aporte de ${formatDate(doDeposito(ap))}`, link: linkAporte(ap), inv: i, ap,
        };
        if (ap.vencimento_visto) resolvidos.push({ ...item, resto: ' e voltou para a conta · visto' });
        else out.push(item);
      }
      return;
    }
    if (v && v <= hoje) return; // reaplicado: o aviso é o do aporte novo
    // VENCE EM BREVE
    if (v && diasEntre(hoje, v) <= DIAS_ANTES) {
      const reaplica = i.no_vencimento === 'reaplica' && !ap.nao_reaplicar;
      out.push({
        chave: `vence:${ap.id}`, tipo: 'vence', area: 'rf', aba: 'saber', data: v,
        forte: `O ${i.nome} vence ${diasEntre(hoje, v) === 1 ? 'amanhã' : `em ${diasEntre(hoje, v)} dias`}`, resto: '',
        destaque: formatDate(v), sub: `aporte de ${formatDate(doDeposito(ap))} · ${reaplica ? 'o app reaplica' : 'volta para a conta'}`, link: linkAporte(ap), inv: i, ap,
      });
    }
    // O IR QUE CAI E O IOF QUE ZERA (agrupados por investimento e dia)
    const desde = desdeIR(ap);
    if (!desde) return;
    const junta = (chave, base) => {
      const g = grupos.get(chave) ?? { ...base, aportes: [] };
      g.aportes.push(ap);
      grupos.set(chave, g);
    };
    if (pagaIR(i)) {
      const q = proximaQueda(desde, hoje);
      if (q && q.data > hoje && diasEntre(hoje, q.data) <= DIAS_ANTES && (!v || q.data < v)) junta(`ir:${i.id}:${q.data}`, { tipo: 'ir', inv: i, data: q.data, para: q.para });
    }
    if (pagaIOF(i)) {
      const fim = fimDoIOF(desde);
      if (fim > hoje && diasEntre(hoje, fim) <= DIAS_ANTES && (!v || fim < v)) junta(`iof:${i.id}:${fim}`, { tipo: 'iof', inv: i, data: fim });
    }
  });

  grupos.forEach((g, chave) => {
    const n = g.aportes.length;
    const de = n === 1 ? `do aporte de ${formatDate(doDeposito(g.aportes[0]))} do ${g.inv.nome}` : `de ${n} aportes do ${g.inv.nome}`;
    const em = diasEntre(hoje, g.data) === 1 ? 'amanhã' : `em ${diasEntre(hoje, g.data)} dias`;
    out.push(g.tipo === 'ir'
      ? { chave, tipo: 'ir', area: 'rf', aba: 'saber', data: g.data, forte: `O IR ${de} cai para ${fmtPct(g.para)}`, resto: ` ${em}`,
        destaque: formatDate(g.data), sub: 'resgatar depois paga menos', link: linkAporte(g.aportes[0]), inv: g.inv, ap: g.aportes[0] }
      : { chave, tipo: 'iof', area: 'rf', aba: 'saber', data: g.data, forte: `O IOF ${de} zera`, resto: ` ${em}`,
        destaque: formatDate(g.data), sub: 'o resgate deixa de pagar IOF', link: linkAporte(g.aportes[0]), inv: g.inv, ap: g.aportes[0] });
  });
  return { avisos: out, resolvidos };
}

// OS NÚMEROS DO MENU (`useContadores`): um aviso por número, com o nível
export function avisosDosContadores({ fixos = 0, importar = 0, revisar = 0 } = {}, hoje) {
  const out = [];
  if (fixos > 0) out.push({ chave: 'fixos', nivel: fixos, tipo: 'fixos', area: 'gf', aba: 'fazer', data: hoje, forte: `${fixos} ${fixos === 1 ? 'gasto fixo' : 'gastos fixos'} a lançar`, resto: '', sub: 'do ano até hoje', link: '/fixos' });
  if (importar > 0) out.push({ chave: 'importar', nivel: importar, tipo: 'importar', area: 'im', aba: 'fazer', data: hoje, forte: `${importar} ${importar === 1 ? 'fatura ou extrato' : 'faturas e extratos'} a importar`, resto: '', sub: 'o que já pode entrar', link: '/importar' });
  if (revisar > 0) out.push({ chave: 'revisar', nivel: revisar, tipo: 'revisar', area: 'pd', aba: 'fazer', data: hoje, forte: `${revisar} ${revisar === 1 ? 'lançamento' : 'lançamentos'} a revisar`, resto: '', sub: 'sem categoria ou marcados para revisar', link: '/pendencias' });
  return out;
}

// OS PROVENTOS dos últimos 7 dias (o anunciado, de data futura, não): { ativos, proventos } de `listarProventos`
const NOME_PROV = { rendimento: 'um rendimento', dividendo: 'um dividendo', jcp: 'juros sobre capital' };
export function avisosDosProventos(dados, hoje) {
  if (!dados) return [];
  const ativos = new Map((dados.ativos ?? []).map((a) => [a.id, a]));
  return (dados.proventos ?? []).filter((p) => p.data <= hoje && diasEntre(p.data, hoje) <= DIAS_PROVENTO).map((p) => {
    const a = ativos.get(p.ativo_id);
    const liq = Number(p.valor_centavos) - Number(p.retido_centavos ?? 0);
    const usd = a && /_eua$/.test(a.tipo);
    const valor = usd ? `US$ ${(liq / 100).toFixed(2).replace('.', ',')}` : formatBRL(liq);
    return {
      chave: `provento:${p.id}`, tipo: 'provento', area: 'rv', aba: 'saber', data: p.data,
      forte: `${a?.ticker ?? 'Um ativo'} pagou ${NOME_PROV[p.provento] ?? 'um provento'}`, resto: '',
      destaque: valor, sub: `líquido · ${formatDate(p.data)}`, link: '/renda-variavel',
    };
  });
}

// JUNTA TUDO com o que foi lido: cada aviso ganha `nova` e `arquivada`; os tipos desligados saem. Do mais novo para o
// mais antigo dentro de cada aba ("para saber", do mais perto para o mais longe).
export function montarAvisos({ avisos = [], lidas = {}, desligados = [] }) {
  const fora = new Set(desligados);
  const ordem = (a, b) => (a.aba === 'saber' ? (a.data < b.data ? -1 : a.data > b.data ? 1 : 0) : (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
  return avisos.filter((a) => !fora.has(a.tipo)).map((a) => {
    const l = lidas[a.chave];
    const lida = !!l && (a.nivel == null || (l.nivel != null && a.nivel <= l.nivel));
    return { ...a, nova: !lida, arquivada: !!l?.arquivada };
  }).sort(ordem);
}

// o número do sino: os novos do "A fazer" que não foram arquivados
export const contarNovos = (avisos) => avisos.filter((a) => a.aba === 'fazer' && a.nova && !a.arquivada).length;

// O NÍVEL QUE DESCE: os de contagem lidos com mais do que há agora (ou que sumiram) — gravar o nível de agora
export function niveisParaBaixar(avisos, lidas) {
  const agora = new Map(avisos.filter((a) => a.nivel != null).map((a) => [a.chave, a.nivel]));
  return ['fixos', 'importar', 'revisar'].filter((c) => lidas[c]?.nivel != null && lidas[c].nivel > (agora.get(c) ?? 0))
    .map((c) => ({ chave: c, nivel: agora.get(c) ?? 0 }));
}

// O QUE PEDE A RENDA FIXA (o número ao lado de "Renda fixa" no menu e de "Movimentações" na tela): os reaplicados para
// conferir e os vencimentos para avaliar (o que o app ainda vai reaplicar não conta: abrir a tela resolve).
export function pendentesDaRendaFixa(carteira, hoje) {
  const { avisos } = avisosDaRendaFixa(carteira, hoje);
  return avisos.filter((a) => a.aba === 'fazer' && !a.reaplicar).length;
}

// o aviso do Windows de um aviso novo (sem valores: a notificação aparece na tela, fora do app)
export function textoDoAvisoDoSistema(a) {
  if (a.tipo === 'conferir') return `${a.inv.nome} venceu e foi reaplicado. Confira com o banco.`;
  if (a.tipo === 'venceu') return a.reaplicar ? `${a.inv.nome} venceu. Abra a Renda fixa para o app reaplicar.` : `${a.inv.nome} venceu e voltou para a conta.`;
  return `${a.forte}${a.resto}`;
}

