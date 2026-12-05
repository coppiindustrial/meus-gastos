import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATALOGO_NUMEROS, PADRAO_NUMEROS, acumulado12, curvasDe, fontesDe, lerEscolha, montarNumero, numeroDoCatalogo, opcaoDe,
  primeiroDoMes, recortar, variacoesDe,
} from '../src/lib/numerosHoje.js';

// Dados FICTÍCIOS.

test('o catálogo: ids únicos e as opções de cada tipo', () => {
  const ids = CATALOGO_NUMEROS.map((n) => n.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(curvasDe(numeroDoCatalogo('ipca12')), ['12m', 'nenhuma']);
  assert.deepEqual(curvasDe(numeroDoCatalogo('usd')), ['30d', '12m', 'nenhuma']);
  assert.deepEqual(variacoesDe(numeroDoCatalogo('selic')), ['12m', 'nenhuma']);
  assert.deepEqual(variacoesDe(numeroDoCatalogo('btc')), ['dia', '12m', 'nenhuma']);
  assert.equal(numeroDoCatalogo('xyz'), null);
});

test('a escolha guardada é conferida', () => {
  assert.deepEqual(lerEscolha(null), PADRAO_NUMEROS);
  assert.deepEqual(lerEscolha('{quebrado'), PADRAO_NUMEROS);
  const e = lerEscolha(JSON.stringify({
    ids: ['usd', 'nada', 'usd', 'ipca12'], layout: 'fita', porLinha: '9',
    opcoes: { usd: { curva: '12m', variacao: 'xyz' }, ipca12: { curva: '30d' }, nada: { curva: '12m' } },
  }));
  assert.deepEqual(e, { ids: ['usd', 'ipca12'], layout: 'fita', porLinha: 'auto', opcoes: { usd: { curva: '12m' } } });
  // as opções que faltam vêm pelo tipo: o lento, 12 meses; o de todo dia, 30 dias e o dia
  assert.deepEqual(opcaoDe(e, 'usd'), { curva: '12m', variacao: 'dia' });
  assert.deepEqual(opcaoDe(e, 'ipca12'), { curva: '12m', variacao: '12m' });
  assert.equal(opcaoDe(e, 'nada'), null);
});

test('o que ler para os números escolhidos', () => {
  assert.deepEqual(fontesDe(['selic', 'igpm12', 'usd', 'gbp', 'btc', 'ibov']), {
    sgs: [['igpm12', 189]], pares: ['USD-BRL', 'GBP-BRL', 'BTC-BRL'], historico: ['GBP-BRL', 'BTC-BRL'], bolsa: ['IDX:IBOV'],
  });
});

test('o acumulado de 12 meses, um ponto por mês e o recorte da curva', () => {
  const mensal = Array.from({ length: 13 }, (_, i) => [`20${25 + Math.floor((i + 0) / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`, 1]);
  const a = acumulado12(mensal);
  assert.equal(a.length, 2);
  assert.ok(Math.abs(a[0][1] - (1.01 ** 12 - 1) * 100) < 1e-9);
  assert.deepEqual(acumulado12([['2026-01-01', 1]]), []);
  assert.deepEqual(primeiroDoMes([['2026-01-05', 0.6], ['2026-01-01', 0.5], ['2026-02-03', 0.7]]), [['2026-01-01', 0.5], ['2026-02-03', 0.7]]);
  const diaria = [['2025-10-31', 1], ['2025-11-30', 2], ['2026-11-01', 3], ['2026-11-20', 4], ['2026-12-04', 5]];
  assert.deepEqual(recortar(diaria, '30d', '2026-12-05'), [['2026-11-20', 4], ['2026-12-04', 5]]);
  assert.deepEqual(recortar(diaria, '12m', '2026-12-05').map((p) => p[0]), ['2025-10-31', '2025-11-30', '2026-11-20', '2026-12-04']);
  assert.deepEqual(recortar(diaria, 'nenhuma', '2026-12-05'), []);
});

test('o número pronto: o valor, a variação no dia, em 12 meses e em pontos', () => {
  const usd = numeroDoCatalogo('usd');
  const s = [['2025-12-05', 5], ['2026-12-03', 5.4], ['2026-12-04', 5.5]];
  const dia = montarNumero(usd, { serie: s, agora: null }, { curva: '30d', variacao: 'dia' }, '2026-12-05');
  assert.equal(dia.valor, 5.5);
  assert.equal(dia.variacao.unidade, '%');
  assert.ok(Math.abs(dia.variacao.v - (5.5 / 5.4 - 1) * 100) < 1e-9);
  assert.equal(dia.curva.length, 2);
  // o ao vivo traz o "no dia" dele
  assert.equal(montarNumero(usd, { serie: s, agora: { varDia: 0.01 } }, { curva: 'nenhuma', variacao: 'dia' }, '2026-12-05').variacao.v, 1);
  const ano = montarNumero(usd, { serie: s }, { curva: 'nenhuma', variacao: '12m' }, '2026-12-05');
  assert.ok(Math.abs(ano.variacao.v - 10) < 1e-9);
  // o que muda devagar: a diferença em pontos percentuais
  const selic = montarNumero(numeroDoCatalogo('selic'), { serie: [['2025-12-04', 15], ['2026-12-04', 14.25]] }, { curva: '12m', variacao: '12m' }, '2026-12-05');
  assert.deepEqual([selic.variacao.unidade, selic.variacao.v], ['p.p.', -0.75]);
  // sem a série de um ano antes (o histórico das moedas ao vivo tem ~360 dias): o primeiro ponto, se começa até 20 dias depois
  const curta = montarNumero(numeroDoCatalogo('gbp'), { serie: [['2025-12-20', 7], ['2026-12-04', 7.7]] }, { curva: 'nenhuma', variacao: '12m' }, '2026-12-05');
  assert.ok(Math.abs(curta.variacao.v - 10) < 1e-9);
  assert.equal(montarNumero(usd, { serie: [] }, { curva: '30d', variacao: 'dia' }, '2026-12-05').valor, null);
});
