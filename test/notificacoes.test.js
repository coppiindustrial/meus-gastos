import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  avisosDaRendaFixa, avisosDosContadores, avisosDosProventos, contarNovos, montarAvisos, niveisParaBaixar,
  pendentesDaRendaFixa, quando,
} from '../src/lib/notificacoes.js';

// valores inventados
const HOJE = '2026-12-07';
const cdb = { id: 'i1', nome: 'CDB Liquidez', instituicao: 'Banco A', tipo: 'cdb', no_vencimento: 'conta' };
const reaplica = { id: 'i2', nome: 'CDB Prazo', instituicao: 'Banco A', tipo: 'cdb', no_vencimento: 'reaplica' };
const lca = { id: 'i3', nome: 'LCA Agro', instituicao: 'Banco B', tipo: 'lca', no_vencimento: 'conta' };
const ap = (o) => ({ origem: 'novo', valor_centavos: 100000, vencimento: null, vencimento_visto: false, conferir: false, reaplicado_de: null, nao_reaplicar: false, ...o });

test('quando: hoje, ontem, dias atrás e à frente', () => {
  assert.equal(quando(HOJE, HOJE), 'hoje');
  assert.equal(quando('2026-12-06', HOJE), 'ontem');
  assert.equal(quando('2026-12-04', HOJE), '3 dias');
  assert.equal(quando('2026-12-10', HOJE), 'em 3 dias');
  assert.equal(quando('2026-12-08', HOJE), 'amanhã');
});

test('o reaplicado marcado "conferir" é um aviso a fazer; conferido vai para os resolvidos', () => {
  const velho = ap({ id: 'a1', investimento_id: 'i2', data: '2025-12-01', vencimento: '2026-12-05' });
  const novo = ap({ id: 'a2', investimento_id: 'i2', data: '2026-12-05', vencimento: '2027-12-06', valor_centavos: 1048217, reaplicado_de: 'a1', conferir: true });
  const r = avisosDaRendaFixa({ cadastro: [reaplica], aportes: [velho, novo], resgates: [] }, HOJE);
  const c = r.avisos.find((a) => a.tipo === 'conferir');
  assert.equal(c.chave, 'conferir:a2');
  assert.equal(c.aba, 'fazer');
  assert.match(c.destaque, /10\.482,17/);
  assert.equal(c.de.id, 'a1');
  // o de antes, já reaplicado, não vira "venceu"
  assert.equal(r.avisos.filter((a) => a.tipo === 'venceu').length, 0);
  const r2 = avisosDaRendaFixa({ cadastro: [reaplica], aportes: [velho, { ...novo, conferir: false }], resgates: [] }, HOJE);
  assert.equal(r2.avisos.length, 0);
  assert.equal(r2.resolvidos.length, 1);
});

test('o vencimento que voltou para a conta fica para avaliar por 30 dias, até o visto', () => {
  const a = ap({ id: 'a1', investimento_id: 'i3', data: '2025-12-01', vencimento: '2026-12-05' });
  let r = avisosDaRendaFixa({ cadastro: [lca], aportes: [a], resgates: [] }, HOJE);
  assert.deepEqual(r.avisos.map((x) => x.chave), ['venceu:a1']);
  r = avisosDaRendaFixa({ cadastro: [lca], aportes: [{ ...a, vencimento_visto: true }], resgates: [] }, HOJE);
  assert.equal(r.avisos.length, 0);
  assert.equal(r.resolvidos[0].chave, 'venceu:a1');
  r = avisosDaRendaFixa({ cadastro: [lca], aportes: [a], resgates: [] }, '2027-01-10');
  assert.equal(r.avisos.length, 0); // passou dos 30 dias
  // sem a coluna (migration 026), nada a avaliar
  const { vencimento_visto: _v, ...semColuna } = a;
  assert.equal(avisosDaRendaFixa({ cadastro: [lca], aportes: [semColuna], resgates: [] }, HOJE).avisos.length, 0);
  // resgatado inteiro antes do vencimento: nada
  r = avisosDaRendaFixa({ cadastro: [lca], aportes: [a], resgates: [{ aporte_id: 'a1', data: '2026-11-01', tudo: true }] }, HOJE);
  assert.equal(r.avisos.length, 0);
});

test('o vencido de um investimento que reaplica, ainda sem o aporte novo, pede para abrir a Renda fixa', () => {
  const a = ap({ id: 'a1', investimento_id: 'i2', data: '2025-12-01', vencimento: '2026-12-07' });
  const r = avisosDaRendaFixa({ cadastro: [reaplica], aportes: [a], resgates: [] }, HOJE);
  assert.equal(r.avisos[0].chave, 'reaplicar:a1');
  assert.equal(r.avisos[0].reaplicar, true);
  assert.equal(pendentesDaRendaFixa({ cadastro: [reaplica], aportes: [a], resgates: [] }, HOJE), 0);
  // marcado "não reaplicar": volta para a conta
  const r2 = avisosDaRendaFixa({ cadastro: [reaplica], aportes: [{ ...a, nao_reaplicar: true }], resgates: [] }, HOJE);
  assert.equal(r2.avisos[0].chave, 'venceu:a1');
});

test('vence em breve: até 7 dias antes', () => {
  const a = ap({ id: 'a1', investimento_id: 'i1', data: '2026-06-01', vencimento: '2026-12-14' });
  const b = ap({ id: 'a2', investimento_id: 'i1', data: '2026-06-01', vencimento: '2026-12-15' });
  const r = avisosDaRendaFixa({ cadastro: [cdb], aportes: [a, b], resgates: [] }, HOJE);
  assert.deepEqual(r.avisos.filter((x) => x.tipo === 'vence').map((x) => x.chave), ['vence:a1']);
  assert.equal(r.avisos[0].aba, 'saber');
});

test('o IR que cai e o IOF que zera, agrupados por investimento e dia; a isenta não', () => {
  // 180 dias completam em 2026-12-10 (de 2026-06-13): a queda para 20% em 2026-12-11
  const a = ap({ id: 'a1', investimento_id: 'i1', data: '2026-06-13' });
  const b = ap({ id: 'a2', investimento_id: 'i1', data: '2026-06-13' });
  const c = ap({ id: 'a3', investimento_id: 'i1', data: '2026-11-10' }); // o IOF zera em 2026-12-10
  const l = ap({ id: 'a4', investimento_id: 'i3', data: '2026-06-13' });
  const r = avisosDaRendaFixa({ cadastro: [cdb, lca], aportes: [a, b, c, l], resgates: [] }, HOJE);
  const ir = r.avisos.filter((x) => x.tipo === 'ir');
  assert.equal(ir.length, 1);
  assert.equal(ir[0].chave, 'ir:i1:2026-12-11');
  assert.match(ir[0].forte, /2 aportes/);
  assert.match(ir[0].forte, /20%/);
  const iof = r.avisos.filter((x) => x.tipo === 'iof');
  assert.deepEqual(iof.map((x) => x.chave), ['iof:i1:2026-12-10']);
});

test('os números do menu viram avisos com o nível; o lido volta a ser novo quando o número sobe', () => {
  const av = avisosDosContadores({ fixos: 2, importar: 0, revisar: 8 }, HOJE);
  assert.deepEqual(av.map((a) => [a.chave, a.nivel]), [['fixos', 2], ['revisar', 8]]);
  let m = montarAvisos({ avisos: av, lidas: { fixos: { nivel: 2 }, revisar: { nivel: 5 } } });
  assert.equal(m.find((a) => a.chave === 'fixos').nova, false);
  assert.equal(m.find((a) => a.chave === 'revisar').nova, true);
  // desceu: o nível guardado desce junto (e o que sumiu vai a 0)
  assert.deepEqual(niveisParaBaixar(av, { fixos: { nivel: 3 }, importar: { nivel: 4 }, revisar: { nivel: 8 } }),
    [{ chave: 'fixos', nivel: 2 }, { chave: 'importar', nivel: 0 }]);
  m = montarAvisos({ avisos: av, lidas: {}, desligados: ['revisar'] });
  assert.deepEqual(m.map((a) => a.chave), ['fixos']);
});

test('o número do sino conta os novos do "a fazer" sem os arquivados', () => {
  const avisos = [
    { chave: 'a', aba: 'fazer', data: HOJE }, { chave: 'b', aba: 'fazer', data: HOJE }, { chave: 'c', aba: 'fazer', data: HOJE },
    { chave: 'd', aba: 'saber', data: HOJE },
  ];
  const m = montarAvisos({ avisos, lidas: { b: { nivel: null }, c: { arquivada: true } } });
  assert.equal(contarNovos(m), 1);
});

test('proventos dos últimos 7 dias, o anunciado fica de fora', () => {
  const dados = {
    ativos: [{ id: 'x', ticker: 'MU', tipo: 'acao_eua' }, { id: 'y', ticker: 'HGLG11', tipo: 'fii' }],
    proventos: [
      { id: 'p1', ativo_id: 'x', data: '2026-12-03', valor_centavos: 1000, retido_centavos: 300, provento: 'dividendo' },
      { id: 'p2', ativo_id: 'y', data: '2026-11-20', valor_centavos: 5000, provento: 'rendimento' },
      { id: 'p3', ativo_id: 'y', data: '2026-12-15', valor_centavos: 5000, provento: 'rendimento' },
    ],
  };
  const r = avisosDosProventos(dados, HOJE);
  assert.deepEqual(r.map((a) => a.chave), ['provento:p1']);
  assert.match(r[0].destaque, /US\$ 7,00/);
});
