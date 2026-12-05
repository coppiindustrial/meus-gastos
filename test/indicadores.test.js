import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  carteiraContraIndices, carteiraNoPeriodo, comAgora, degraus, faixaDaMeta, focusComHistorico, ipcaDoAno, lerCotacaoAgora, lerCotacoes,
  lerHistoricoMoeda, focusPorAno, juroReal, metaDeInflacao, porMes, pontoEm, ultimo, variacaoEm, variacaoNoDia,
} from '../src/lib/indicadores.js';

// Dados FICTÍCIOS.
const selic = [['2026-06-17', 14.25], ['2026-06-18', 14.0], ['2026-06-19', 14.0], ['2026-08-06', 13.75], ['2026-08-07', 13.75]];
const dolar = [['2025-11-05', 5.0], ['2025-11-06', 5.1], ['2026-10-30', 5.4], ['2026-11-05', 5.45], ['2026-11-06', 5.5]];

test('a série em degraus, o último ponto e o ponto de uma data', () => {
  assert.deepEqual(degraus(selic), [{ data: '2026-06-17', valor: 14.25 }, { data: '2026-06-18', valor: 14 }, { data: '2026-08-06', valor: 13.75 }]);
  assert.deepEqual(ultimo(selic), ['2026-08-07', 13.75]);
  assert.equal(ultimo([]), null);
  assert.deepEqual(pontoEm(dolar, '2026-11-01'), ['2026-10-30', 5.4]);
  assert.equal(pontoEm(dolar, '2025-01-01'), null);
});

test('as variações: no dia e em 12 meses', () => {
  assert.ok(Math.abs(variacaoNoDia(dolar) - (5.5 / 5.45 - 1)) < 1e-12);
  assert.ok(Math.abs(variacaoEm(dolar, 12) - (5.5 / 5.1 - 1)) < 1e-12); // o de 06/11/2025
  assert.equal(variacaoEm([['2026-11-06', 5.5]], 12), null);
  assert.deepEqual(porMes(dolar).map((m) => [m.competencia, m.valor]), [['2025-11', 5.1], ['2026-10', 5.4], ['2026-11', 5.5]]);
});

test('o juro real e a Focus por ano (a pesquisa mais nova)', () => {
  assert.ok(Math.abs(juroReal(13.75, 4.58) - (1.1375 / 1.0458 - 1)) < 1e-12);
  assert.equal(juroReal(null, 4.58), null);
  const linhas = [
    { Indicador: 'IPCA', Data: '2026-10-30', DataReferencia: '2026', Mediana: 5.2 },
    { Indicador: 'IPCA', Data: '2026-10-30', DataReferencia: '2027', Mediana: 4.7 },
    { Indicador: 'IPCA', Data: '2026-10-23', DataReferencia: '2026', Mediana: 5.1 },
    { Indicador: 'Selic', Data: '2026-10-30', DataReferencia: '2026', Mediana: 13.5 },
  ];
  const f = focusPorAno(linhas, [2026, 2027, 2028]);
  assert.deepEqual(f.IPCA, { data: '2026-10-30', valores: [5.2, 4.7, null] });
  assert.deepEqual(f.Selic.valores, [13.5, null, null]);
  assert.equal(f['Câmbio'], undefined);
});

test('a carteira contra o CDI e o IPCA: só os meses fechados com rendimento', () => {
  const meses = [{ competencia: '2026-09', pct: 0.011 }, { competencia: '2026-10', pct: null }, { competencia: '2026-11', pct: 0.004 }];
  const r = carteiraContraIndices(meses, { '2026-09': 0.0105 }, [['2026-09-01', 0.48]], '2026-11');
  assert.equal(r.length, 1);
  assert.equal(r[0].competencia, '2026-09');
  assert.ok(Math.abs(r[0].real - (1.011 / 1.0048 - 1)) < 1e-12);
  assert.ok(Math.abs(r[0].doCdi - 0.011 / 0.0105) < 1e-12);
});

test('a cotação ao vivo: a resposta da AwesomeAPI e o ponto de agora na série da PTAX', () => {
  const json = {
    USDBRL: { bid: '5.5904', pctChange: '1.484946', create_date: '2026-11-10 11:57:33' },
    EURBRL: { bid: 'x', pctChange: '1.02', create_date: '2026-11-10 11:55:20' },
  };
  const a = lerCotacaoAgora(json);
  assert.deepEqual([a.usd.valor, a.usd.quando], [5.5904, '2026-11-10 11:57:33']);
  assert.ok(Math.abs(a.usd.varDia - 0.01484946) < 1e-12);
  assert.equal(a.eur, null); // sem número, fica de fora (o cartão volta à PTAX)
  assert.deepEqual(lerCotacaoAgora(null), { usd: null, eur: null });
  const ptax = [['2026-11-06', 5.5013], ['2026-11-09', 5.5146]];
  assert.deepEqual(comAgora(ptax, a.usd), [...ptax, ['2026-11-10', 5.5904]]);
  // depois das 13h a PTAX de hoje já saiu: o ao vivo fica no lugar dela
  assert.deepEqual(comAgora([...ptax, ['2026-11-10', 5.57]], a.usd), [...ptax, ['2026-11-10', 5.5904]]);
  assert.equal(comAgora(ptax, null), ptax);
});

test('as cotações por par e o histórico de uma moeda', () => {
  const json = {
    GBPBRL: { code: 'GBP', codein: 'BRL', bid: '7.1', pctChange: '-0.5', create_date: '2026-12-04 17:00:00' },
    ARSBRL: { code: 'ARS', codein: 'BRL', bid: 'x', pctChange: '0', create_date: '2026-12-04 17:00:00' },
  };
  const c = lerCotacoes(json);
  assert.deepEqual(Object.keys(c), ['GBP-BRL']);
  assert.equal(c['GBP-BRL'].valor, 7.1);
  assert.ok(Math.abs(c['GBP-BRL'].varDia + 0.005) < 1e-12);
  assert.deepEqual(lerCotacoes(null), {});
  // do mais novo ao mais antigo; o dia é o de Brasília (00:30 UTC do dia 4 = 21:30 do dia 3)
  const h = lerHistoricoMoeda([
    { timestamp: String(Date.UTC(2026, 11, 4, 0, 30) / 1000), bid: '7.2' },
    { timestamp: String(Date.UTC(2026, 11, 2, 15) / 1000), bid: '7.0' },
  ]);
  assert.deepEqual(h, [['2026-12-02', 7], ['2026-12-03', 7.2]]);
});

test('a meta de inflação de cada ano e a faixa entre duas datas', () => {
  assert.deepEqual(metaDeInflacao(2016), { centro: 4.5, tol: 2 });
  assert.deepEqual(metaDeInflacao(2019), { centro: 4.25, tol: 1.5 });
  assert.deepEqual(metaDeInflacao(2030), { centro: 3, tol: 1.5 });
  assert.equal(metaDeInflacao(2000), null);
  assert.deepEqual(faixaDaMeta('2022-06-10', '2024-03-01'), [
    ['2022-06-10', 2, 5, 3.5], ['2023-01-01', 1.75, 4.75, 3.25], ['2024-01-01', 1.5, 4.5, 3], ['2024-03-01', 1.5, 4.5, 3],
  ]);
});

test('o IPCA de um ano e a carteira em 12 meses', () => {
  const ipca = [['2025-12-01', 0.5], ['2026-01-01', 1], ['2026-02-01', 1]];
  const a = ipcaDoAno(ipca, 2026);
  assert.ok(Math.abs(a.acumulado - 0.0201) < 1e-12);
  assert.equal(a.media, 1);
  assert.equal(a.meses, 2);
  assert.equal(ipcaDoAno(ipca, 2020), null);
  const linhas = [
    { competencia: '2026-09', carteira: 0.011, cdi: 0.01, ipca: 0.005 },
    { competencia: '2026-10', carteira: 0.011, cdi: 0.01, ipca: 0.005 },
  ];
  const p = carteiraNoPeriodo(linhas);
  assert.equal(p.meses, 2);
  assert.ok(Math.abs(p.doCdi - (1.011 ** 2 - 1) / (1.01 ** 2 - 1)) < 1e-12);
  assert.ok(Math.abs(p.real - (1.011 ** 2 / 1.005 ** 2 - 1)) < 1e-12);
  assert.equal(carteiraNoPeriodo([]), null);
});

test('a Focus de hoje, a de 4 semanas e a de 12 semanas antes', () => {
  const l = (Data, DataReferencia, Mediana) => ({ Indicador: 'IPCA', Data, DataReferencia, Mediana });
  const linhas = [
    l('2026-11-28', '2026', 4.4), l('2026-11-28', '2027', 4.0),
    l('2026-10-31', '2026', 4.5), l('2026-10-30', '2026', 4.55), // 28 dias antes de 28/11 = 31/10
    l('2026-09-04', '2026', 4.8), // 84 dias antes = 05/09: o de 04/09
  ];
  const f = focusComHistorico(linhas, [2026, 2027]);
  assert.deepEqual(f.IPCA.valores, [4.4, 4.0]);
  assert.deepEqual(f.IPCA.antes4, { data: '2026-10-31', valores: [4.5, null] });
  assert.deepEqual(f.IPCA.antes12, { data: '2026-09-04', valores: [4.8, null] });
  assert.equal(focusComHistorico([l('2026-11-28', '2026', 4.4)], [2026]).IPCA.antes4, null);
});
