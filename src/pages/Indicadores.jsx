import { useCallback, useEffect, useMemo, useState } from 'react';
import GridPersonalizavel from '../components/dashboard/GridPersonalizavel.jsx';
import CardAutoAltura from '../components/dashboard/CardAutoAltura.jsx';
import AbasPilula from '../components/AbasPilula.jsx';
import Modal from '../components/Modal.jsx';
import Tooltip from '../components/Tooltip.jsx';
import { IconLapis } from '../components/icons.jsx';
import BalaoGrafico, { useBalao } from '../components/graficos/BalaoGrafico.jsx';
import LegendaSeries, { useDestaqueSeries } from '../components/graficos/LegendaSeries.jsx';
import { BotaoIcone, CaixaIcones, IcoAmpliar } from '../components/patrimonio/BlocosPatrimonio.jsx';
import { ColunasCarteira, ColunasMes, GraficoLinhas } from '../components/indicadores/GraficosIndicadores.jsx';
import { NumerosHoje } from '../components/indicadores/NumerosHoje.jsx';
import useCarteira from '../components/patrimonio/useCarteira.js';
import { carregarIndicadores, cotacoesAgora, historicoMoeda, indicesDaBolsa, seriesExtras } from '../api/indicadores.js';
import {
  carteiraContraIndices, carteiraNoPeriodo, comAgora, degraus, faixaDaMeta, focusComHistorico, ipcaDoAno, juroReal, ultimo,
} from '../lib/indicadores.js';
import { CATALOGO_NUMEROS, PADRAO_NUMEROS, fontesDe, lerEscolha, montarNumero, numeroDoCatalogo, opcaoDe } from '../lib/numerosHoje.js';
import { competenciaAtual, competenciaCurta, formatDate, nomeCompetencia, todayISO } from '../lib/format.js';
import { lsGet, lsSet } from '../lib/storage.js';
import { useNoCelular } from '../lib/celular.js';

// OS INDICADORES (06/11/2026, o mockup aprovado "Indicadores e importações", opção A): o MERCADO, à parte do seu dinheiro (o
// Patrimônio). O painel em GRID da Visão geral (`GridPersonalizavel`: arrastar, redimensionar, ligar e desligar blocos): os
// números de hoje, "Selic, IPCA e o juro real", o que o mercado espera (a Focus), o dólar e o euro, o IPCA de cada mês e "Sua
// carteira × CDI × IPCA" (a ponte com o Patrimônio). Os dados: `api/indicadores.js` (o Banco Central, público); as contas:
// `lib/indicadores.js` (testada).
// NO JEITO DO APP (05/12/2026, o mockup "Menu, Indicadores, números de hoje e o rodapé do extrato", a pedido: os gráficos
// "destoavam do resto do app"): a LEGENDA É CONTROLE em todo bloco (`LegendaSeries`), o hover esmaece, o ⤢ amplia (sem CSV
// nos gráficos, a pedido), a Selic com o período (2 · 5 · 10 anos) e a FAIXA DA META DE INFLAÇÃO, as moedas com 30 dias · 12
// meses · 5 anos e "Em R$ | Variação %", o IPCA com o número em cada coluna e a média do ano, a Focus com o que mudou em 4
// semanas, a carteira em gráfico (ou tabela). E OS NÚMEROS DE HOJE ESCOLHIDOS PELA PESSOA (o ✎ no trilho do cabeçalho:
// `components/indicadores/NumerosHoje.jsx`, `lib/numerosHoje.js`), guardados em `indicadores_numeros`.

const COR = {
  selic: 'var(--origem-cartao)', ipca: 'var(--origem-fixo)', usd: 'var(--serie-entradas)', eur: 'var(--serie-sobrou)',
  carteira: 'var(--serie-sobrou)', cdi: 'var(--origem-manual)',
};
const COR_META = 'color-mix(in srgb, var(--origem-fixo) 35%, transparent)';
const pct = (v, c = 2) => (v === null || v === undefined ? '—' : `${v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })}%`);
const fracPct = (f, c = 1) => (f === null || f === undefined ? '—' : `${f >= 0 ? '+' : '−'}${Math.abs(f * 100).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })}%`);
const reais = (v, c = 4) => (v === null || v === undefined ? '—' : `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })}`);
const num = (v, c = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const diaMes = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const menosDias = (iso, n) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - n * 86400000).toISOString().slice(0, 10);
const menosAnos = (iso, n) => `${Number(iso.slice(0, 4)) - n}${iso.slice(4)}`;
const horaDe = (seg) => new Date(seg * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const diaDe = (seg) => new Date((seg - 3 * 3600) * 1000).toISOString().slice(0, 10);

const CATALOGO = [
  { id: 'ind_kpis', titulo: 'Os números de hoje', area: 'ind_numeros', x: 0, y: 0, w: 12, h: 4, alturaMedida: true, minPx: 300, configurar: 'Personalizar os números' },
  { id: 'ind_selic', titulo: 'Selic, IPCA e o juro real', area: 'ind_graficos', x: 0, y: 4, w: 8, h: 11, minH: 7, minPx: 420 },
  { id: 'ind_focus', titulo: 'O que o mercado espera', area: 'ind_graficos', x: 8, y: 4, w: 4, h: 11, minH: 6, minPx: 300 },
  { id: 'ind_moedas', titulo: 'Dólar e euro', area: 'ind_graficos', x: 0, y: 15, w: 6, h: 10, minH: 6, minPx: 360 },
  { id: 'ind_ipca', titulo: 'IPCA de cada mês', area: 'ind_graficos', x: 6, y: 15, w: 6, h: 10, minH: 6, minPx: 360 },
  { id: 'ind_carteira', titulo: 'Sua carteira × CDI × IPCA', area: 'ind_tabelas', x: 0, y: 25, w: 12, h: 8, minH: 5, minPx: 420 },
];
const TITULOS = Object.fromEntries(CATALOGO.map((c) => [c.id, c.titulo]));
const BLOCOS_MOVEL = [['ind_kpis', null], ['ind_selic', 320], ['ind_focus', null], ['ind_moedas', 320], ['ind_ipca', 290], ['ind_carteira', 330]];

const PERIODOS_SELIC = [{ key: '2a', label: '2 anos', anos: 2 }, { key: '5a', label: '5 anos', anos: 5 }, { key: '10a', label: '10 anos', anos: 10 }];
const PERIODOS_MOEDA = [{ key: '30d', label: '30 dias' }, { key: '12m', label: '12 meses' }, { key: '5a', label: '5 anos' }];
// a Focus: para quem investe, a Selic que sobe é boa; o IPCA e o dólar que sobem, não (a mesma régua dos números de hoje)
const FOCUS = [['IPCA', 'IPCA', (v) => pct(v), false], ['Selic', 'Selic no fim do ano', (v) => pct(v), true], ['Câmbio', 'Dólar no fim do ano', (v) => reais(v, 2), false]];

const lembrado = (chave, validos, padrao) => { const v = lsGet(chave); return validos.includes(v) ? v : padrao; };
function usarLembrado(chave, validos, padrao) {
  const [v, setV] = useState(() => lembrado(chave, validos, padrao));
  return [v, (n) => { setV(n); lsSet(chave, n); }];
}

// O bloco: o título, o que ele mostra em cinza, o que fica à direita e o ⤢ (no ampliado, sem o título — é o do pop-up — e
// sem o cartão). `seletor` ({ abas, valor, onChange }) é o último seletor, e o ⤢ vem SOLTO ao lado dele (05/12/2026, como
// no Patrimônio e no Gestor).
function Bloco({ titulo, sub, extra, seletor, onAmpliar, naModal = false, children }) {
  const comIcone = onAmpliar && !naModal;
  const icone = <BotaoIcone rotulo="Ampliar" onClick={onAmpliar}><IcoAmpliar /></BotaoIcone>;
  return (
    <section className={naModal ? 'flex h-full flex-col px-5 pb-5 pt-3' : 'card flex h-full flex-col overflow-hidden p-5'}>
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {!naModal && <span className="text-[13px] font-semibold text-gray-800">{titulo}</span>}
        {sub && <span className="text-[11px] text-gray-400">{sub}</span>}
        {(extra || seletor || comIcone) && (
          <span className="ml-auto flex shrink-0 items-center gap-2">
            {extra}
            {seletor && !comIcone && <Pilulas {...seletor} />}
            {comIcone && <CaixaIcones altura={26} {...(seletor ?? {})}>{icone}</CaixaIcones>}
          </span>
        )}
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </section>
  );
}
const Pilulas = (props) => <AbasPilula variante="claro" altura={26} folga={2} {...props} />;

export default function Indicadores() {
  const movel = useNoCelular();
  const hoje = todayISO();
  const mesAtual = competenciaAtual();
  const anoHoje = Number(hoje.slice(0, 4));
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(false);
  const carregar = useCallback(async () => {
    setCarregando(true);
    const novos = await carregarIndicadores(todayISO());
    // o que falhou agora e tinha vindo antes fica com o de antes
    setDados((antes) => Object.fromEntries(Object.entries(novos).map(([k, v]) => [k, v ?? antes?.[k] ?? null])));
    setCarregando(false);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  // FALTOU UMA PARTE (o Banco Central falhou mesmo com as tentativas): lê de novo a cada minuto até vir tudo
  const faltaAlgo = !!dados && Object.values(dados).some((v) => v == null);
  useEffect(() => {
    if (!faltaAlgo) return undefined;
    const t = setTimeout(carregar, 60000);
    return () => clearTimeout(t);
  }, [faltaAlgo, dados, carregar]);

  // ------------------------------------------------------------ os números de hoje: a escolha e o que ela pede
  const [escolha, setEscolha] = useState(() => lerEscolha(lsGet('indicadores_numeros')));
  // EDITANDO NA PRÓPRIA TELA (a grade livre): o rascunho vale na tela até "Concluir" (guarda) ou "Cancelar"; enquanto edita,
  // lê-se o catálogo inteiro — a gaveta mostra o valor e a curva de cada um
  const [rasc, setRasc] = useState(null);
  const [comGaveta, setComGaveta] = useState(false);
  const editar = (gaveta = false) => { setRasc((r) => r ?? JSON.parse(JSON.stringify(escolha))); setComGaveta(gaveta); };
  const concluir = () => { setEscolha(rasc); lsSet('indicadores_numeros', JSON.stringify(rasc)); setRasc(null); };
  const vista = rasc ?? escolha;
  const idsLer = useMemo(() => (rasc ? CATALOGO_NUMEROS.map((n) => n.id) : escolha.ids), [rasc, escolha.ids]);
  const fontes = useMemo(() => fontesDe(idsLer), [idsLer]);
  // as séries de fora das de sempre (a poupança, a TR, o IGP-M, o INPC): lidas quando escolhidas
  const [extras, setExtras] = useState({});
  useEffect(() => {
    const faltam = fontes.sgs.filter(([id]) => extras[id] === undefined);
    if (!faltam.length) return;
    setExtras((e) => ({ ...e, ...Object.fromEntries(faltam.map(([id]) => [id, 'lendo'])) }));
    seriesExtras(faltam, todayISO()).then((r) => setExtras((e) => ({ ...e, ...r })));
  }, [fontes, extras]);
  // o histórico das outras moedas (uma vez por sessão)
  const [hist, setHist] = useState({});
  useEffect(() => {
    fontes.historico.filter((par) => hist[par] === undefined).forEach((par) => {
      setHist((h) => ({ ...h, [par]: 'lendo' }));
      historicoMoeda(par).then((s) => setHist((h) => ({ ...h, [par]: s })));
    });
  }, [fontes, hist]);
  // AS MOEDAS AO VIVO (o dólar e o euro sempre: o gráfico deles): ao abrir, a cada minuto com a aba à vista e ao voltar a ela
  const pares = useMemo(() => [...new Set(['USD-BRL', 'EUR-BRL', ...fontes.pares])], [fontes.pares]);
  const [vivo, setVivo] = useState({});
  const lerVivo = useCallback(async () => { const c = await cotacoesAgora(pares); if (c) setVivo((v) => ({ ...v, ...c })); }, [pares]);
  // A BOLSA (os índices da tela Ações, pela função `cotacoes`): ao abrir e a cada 5 minutos com a aba à vista
  const chavesBolsa = fontes.bolsa.join(',');
  const [bolsa, setBolsa] = useState(undefined);
  const lerBolsa = useCallback(async () => {
    if (!chavesBolsa) return;
    const r = await indicesDaBolsa(chavesBolsa.split(','));
    setBolsa((b) => (r ? { ...(b ?? {}), ...r } : b ?? null));
  }, [chavesBolsa]);
  useEffect(() => {
    lerVivo(); lerBolsa();
    let n = 0;
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      lerVivo(); n += 1; if (n % 5 === 0) lerBolsa();
    }, 60000);
    const volta = () => { if (document.visibilityState === 'visible') lerVivo(); };
    document.addEventListener('visibilitychange', volta);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', volta); };
  }, [lerVivo, lerBolsa]);
  const recarregar = useCallback(() => {
    carregar(); lerVivo(); lerBolsa();
    setExtras((e) => Object.fromEntries(Object.entries(e).filter(([, v]) => v)));
    setHist((h) => Object.fromEntries(Object.entries(h).filter(([, v]) => v)));
  }, [carregar, lerVivo, lerBolsa]);
  const pat = useCarteira(); // a carteira do zero: o mês a mês dos aportes e o CDI de cada mês

  const d = dados ?? {};
  const selicHoje = ultimo(d.selic);
  const mudancas = useMemo(() => degraus(d.selic), [d.selic]);
  const ultimaMudanca = mudancas.length > 1 ? mudancas[mudancas.length - 1] : null;
  const antesDela = mudancas.length > 1 ? mudancas[mudancas.length - 2] : null;
  const ipca12 = ultimo(d.ipca12);
  const ipcaMes = ultimo(d.ipca);
  // a série da PTAX com o ponto de agora (o cartão, a curva e os 12 meses); o "no dia" do ao vivo é o da AwesomeAPI
  const sUsd = useMemo(() => comAgora(d.usd, vivo['USD-BRL']), [d.usd, vivo]);
  const sEur = useMemo(() => comAgora(d.eur, vivo['EUR-BRL']), [d.eur, vivo]);
  const real = juroReal(selicHoje?.[1] ?? null, ipca12?.[1] ?? null);

  // ------------------------------------------------------------ cada número escolhido, pronto para desenhar
  const todos = useMemo(() => Object.fromEntries(idsLer.map((id) => {
    const def = numeroDoCatalogo(id);
    const opcao = opcaoDe(vista, id);
    let serie;
    let agoraN = null;
    if (id === 'selic') serie = d.selic;
    else if (id === 'cdi') serie = d.cdi;
    else if (id === 'ipca12') serie = d.ipca12;
    else if (id === 'ipcames') serie = d.ipca;
    else if (id === 'usd') { serie = dados ? sUsd : undefined; agoraN = vivo['USD-BRL']; }
    else if (id === 'eur') { serie = dados ? sEur : undefined; agoraN = vivo['EUR-BRL']; }
    else if (def.par) {
      const h = hist[def.par]; agoraN = vivo[def.par];
      serie = h === 'lendo' || (h === undefined && !agoraN) ? undefined : comAgora(h ?? [], agoraN);
    } else if (def.chave) {
      const b = bolsa?.[def.chave];
      serie = bolsa === undefined ? undefined : b?.serie ?? null;
      if (b) agoraN = { varDia: b.varDia };
    } else serie = extras[id] === 'lendo' ? undefined : extras[id];
    const n = montarNumero(def, { serie: serie ?? [], agora: agoraN }, opcao, hoje);
    const formatar = (v) => {
      if (v === null || v === undefined) return '—';
      if (def.tipo === 'moeda') return reais(v, def.casas);
      if (def.tipo === 'pontos') return v.toLocaleString('pt-BR', { maximumFractionDigits: v >= 1000 ? 0 : 2 });
      return pct(v);
    };
    let sub;
    if (serie === undefined) sub = 'lendo…';
    else if (n.valor === null) sub = def.chave ? 'a tela Ações não respondeu agora' : 'não respondeu agora';
    else if (id === 'selic') sub = ultimaMudanca ? `desde ${diaMes(ultimaMudanca.data)} · ${ultimaMudanca.valor > antesDela.valor ? '+' : '−'}${num(Math.abs(ultimaMudanca.valor - antesDela.valor))} no último Copom` : 'o Banco Central';
    else if (id === 'cdi') sub = `ao ano · ${diaMes(n.data)}`;
    else if (id === 'poupanca' || id === 'tr') sub = `no mês · ${competenciaCurta(n.data.slice(0, 7))}`;
    else if (id === 'ipca12') sub = `até ${competenciaCurta(n.data.slice(0, 7))}${ipcaMes ? ` · no mês ${pct(ipcaMes[1])}` : ''}`;
    else if (id === 'ipcames') sub = `${competenciaCurta(n.data.slice(0, 7))}${ipca12 ? ` · 12 meses ${pct(ipca12[1])}` : ''}`;
    else if (def.tipo === 'acum') sub = `até ${competenciaCurta(n.data.slice(0, 7))}`;
    else if (def.par) {
      // a cotação de outro dia (o fim de semana: a de sexta) leva a data
      sub = agoraN ? `ao vivo · ${agoraN.quando.slice(0, 10) === hoje ? '' : `${diaMes(agoraN.quando)} `}${agoraN.quando.slice(11, 16)}`
        : `${id === 'usd' || id === 'eur' ? 'PTAX ' : ''}${diaMes(n.data)}`;
    }
    else if (def.chave) { const q = bolsa?.[def.chave]?.quando; sub = q ? (diaDe(q) === hoje ? `hoje · ${horaDe(q)}` : `fechamento ${diaMes(diaDe(q))}`) : diaMes(n.data); }
    const mensal = def.tipo === 'mes' || def.tipo === 'acum' || opcao.curva === '12m';
    return [id, {
      ...n, opcao, valorTxt: formatar(n.valor), sub, formatar,
      tituloBalao: (iso) => (!iso ? '' : mensal ? nomeCompetencia(iso.slice(0, 7)) : formatDate(iso)),
    }];
  })), [idsLer, vista, d, dados, sUsd, sEur, vivo, hist, bolsa, extras, hoje, ultimaMudanca, antesDela, ipcaMes, ipca12]); // eslint-disable-line react-hooks/exhaustive-deps
  const numeros = useMemo(() => vista.ids.map((id) => todos[id]).filter(Boolean), [vista.ids, todos]);

  // ------------------------------------------------------------ os blocos
  const [ampliado, setAmpliado] = useState(null);
  const [perSelic, setPerSelic] = usarLembrado('indicadores_selic_periodo', ['2a', '5a', '10a'], '2a');
  const [moeda, setMoeda] = usarLembrado('indicadores_moeda', ['30d', '12m', '5a'], '12m');
  const [modoMoeda, setModoMoeda] = usarLembrado('indicadores_moeda_modo', ['reais', 'pct'], 'reais');
  const [vistaCart, setVistaCart] = usarLembrado('indicadores_carteira_vista', ['grafico', 'tabela'], 'grafico');
  const ctrlSelic = useDestaqueSeries(); const ctrlMoedas = useDestaqueSeries(); const ctrlIpca = useDestaqueSeries(); const ctrlCart = useDestaqueSeries();
  const balaoFocus = useBalao(250, 110);

  const inicioSelic = menosAnos(hoje, PERIODOS_SELIC.find((p) => p.key === perSelic).anos);
  const selicP = useMemo(() => degraus((d.selic ?? []).filter((p) => p[0] >= inicioSelic)).map((m) => [m.data, m.valor]), [d.selic, inicioSelic]);
  const ipca12P = useMemo(() => (d.ipca12 ?? []).filter((p) => p[0] >= inicioSelic.slice(0, 8) + '01').map(([dt, v]) => [`${dt.slice(0, 7)}-15`, v]), [d.ipca12, inicioSelic]);
  const faixa = useMemo(() => ({
    key: 'meta', rotulo: 'Meta de inflação', cor: COR.ipca, pontos: faixaDaMeta(selicP[0]?.[0] ?? inicioSelic, hoje),
    texto: (p) => `${num(p[3], p[3] % 1 ? 2 : 0)}% (${num(p[1], 2)} a ${num(p[2], 2)})`,
  }), [selicP, inicioSelic, hoje]);
  const meta = faixa.pontos.length ? faixa.pontos[faixa.pontos.length - 1] : null;

  const inicioMoeda = moeda === '30d' ? menosDias(hoje, 31) : moeda === '12m' ? menosAnos(hoje, 1) : menosAnos(hoje, 5);
  const moedaP = (s) => {
    const pts = (s ?? []).filter((p) => p[0] >= inicioMoeda);
    if (modoMoeda === 'reais' || !pts.length) return pts;
    const base = pts[0][1];
    return pts.map(([dt, v]) => [dt, (v / base - 1) * 100]);
  };
  const fmtMoeda = modoMoeda === 'pct' ? (v) => `${v >= 0 ? '+' : '−'}${num(Math.abs(v), 1)}%` : (v) => reais(v);
  const eixoMoeda = modoMoeda === 'pct' ? (v) => `${num(v, v % 1 ? 1 : 0)}%` : (v) => num(v, 2);

  const anoIpca = ipcaDoAno(d.ipca, anoHoje) ? anoHoje : anoHoje - 1;
  const doAno = ipcaDoAno(d.ipca, anoIpca);

  const focus = useMemo(() => focusComHistorico(d.expectativas, [anoHoje, anoHoje + 1, anoHoje + 2]), [d.expectativas, anoHoje]);
  const anosFocus = [anoHoje, anoHoje + 1, anoHoje + 2];
  const carteira = useMemo(() => carteiraContraIndices(pat.meses, pat.cdiMes, d.ipca, mesAtual), [pat.meses, pat.cdiMes, d.ipca, mesAtual]);
  const cart12 = useMemo(() => carteiraNoPeriodo(carteira), [carteira]);

  const kpis = (
    <div className="card !border-0 !bg-transparent !shadow-none">
      <CardAutoAltura id="ind_kpis">
        <NumerosHoje numeros={numeros} movel={movel} onEditar={movel ? undefined : editar}
          edicao={rasc && !movel ? {
            rasc, setRasc, todos, gaveta: comGaveta, onConcluir: concluir, onCancelar: () => setRasc(null),
            onPadrao: () => setRasc(JSON.parse(JSON.stringify(PADRAO_NUMEROS))),
          } : null} />
      </CardAutoAltura>
    </div>
  );

  const renderWidget = (id, naModal = false) => {
    const ampliar = movel ? undefined : () => setAmpliado(id);
    switch (id) {
      case 'ind_kpis': return kpis;
      case 'ind_selic': {
        const series = [
          { key: 'selic', rotulo: 'Selic meta', cor: COR.selic, degrau: true, pontos: selicP },
          { key: 'ipca', rotulo: 'IPCA em 12 meses', cor: COR.ipca, pontos: ipca12P },
        ];
        return (
          <Bloco titulo="Selic, IPCA e o juro real" naModal={naModal} onAmpliar={ampliar}
            sub={real !== null ? `juro real hoje ≈ ${fracPct(real, 1).replace('+', '')} ao ano` : null}
            seletor={{ abas: PERIODOS_SELIC, valor: perSelic, onChange: setPerSelic }}>
            <div className="flex h-full flex-col">
              <div className="min-h-0 flex-1">
                <GraficoLinhas mensal={false} area={['selic', 'ipca']} faixa={faixa} opSerie={ctrlSelic.opSerie} formatar={(v) => pct(v)}
                  formatarEixo={(v) => `${v.toLocaleString('pt-BR')}%`} series={series} />
              </div>
              <LegendaSeries ctrl={ctrlSelic} series={[
                { key: 'selic', rotulo: 'Selic meta', cor: COR.selic, forma: 'linha' },
                { key: 'ipca', rotulo: 'IPCA em 12 meses', cor: COR.ipca, forma: 'linha' },
                { key: 'area', rotulo: 'Juro real (a Selic acima da inflação)', cor: `color-mix(in srgb, ${COR.selic} 25%, transparent)` },
                { key: 'meta', rotulo: meta ? `Meta de inflação (${num(meta[3], meta[3] % 1 ? 2 : 0)}% ± ${num(meta[2] - meta[3], 1)})` : 'Meta de inflação', cor: COR_META },
              ]} />
            </div>
          </Bloco>
        );
      }
      case 'ind_focus':
        return (
          <Bloco titulo="O que o mercado espera" naModal={naModal} onAmpliar={ampliar} sub={focus.IPCA ? `Focus de ${formatDate(focus.IPCA.data)}` : null}>
            {!d.expectativas ? <p className="text-[12.5px] text-gray-400">A pesquisa Focus não respondeu agora.</p> : (
              <div className="relative overflow-auto" onMouseLeave={balaoFocus.aoSair}>
                <table className="w-full text-[13px] tabular-nums">
                  <thead><tr className="text-[10.5px] uppercase tracking-wide text-gray-400">
                    <th className="pb-1.5 text-left font-semibold" />{anosFocus.map((a) => <th key={a} className="pb-1.5 text-right font-semibold">{a}</th>)}
                  </tr></thead>
                  <tbody>
                    {FOCUS.map(([k, rotulo, f, sobeBom]) => (
                      <tr key={k} className="border-t border-gray-100 transition-colors hover:bg-gray-50">
                        <td className="py-2 pl-1 text-gray-700">{rotulo}</td>
                        {(focus[k]?.valores ?? anosFocus.map(() => null)).map((v, i) => {
                          const a4 = focus[k]?.antes4?.valores[i] ?? null;
                          const dif = v !== null && a4 !== null ? Math.round((v - a4) * 10000) / 10000 : null;
                          const bom = dif !== null && (sobeBom ? dif > 0 : dif < 0);
                          return (
                            <td key={i} className="py-2 pr-1 text-right text-gray-900" onMouseMove={v === null ? undefined : balaoFocus.aoMover({ k, i, rotulo, f })}>
                              {v === null ? '—' : f(v)}
                              <span className={`ml-1 inline-block w-[10px] text-[10px] ${dif === null || dif === 0 ? 'text-gray-300' : bom ? 'text-green-600' : 'text-hx-c0393d'}`}>
                                {dif === null ? '' : dif > 0 ? '▲' : dif < 0 ? '▼' : '='}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 text-[11.5px] text-gray-400">A mediana da pesquisa Focus do Banco Central com o mercado, toda semana. ▲▼ contra a de 4 semanas antes (verde: melhor para quem investe).</p>
                {balaoFocus.ativo && (() => {
                  const { k, i, rotulo, f } = balaoFocus.ativo;
                  const x = focus[k];
                  const it = (rot, h) => (h ? [{ rotulo: `${rot} · ${formatDate(h.data).slice(0, 5)}`, valor: h.valores[i] === null ? '—' : f(h.valores[i]) }] : []);
                  return <BalaoGrafico pos={balaoFocus.pos} largura={250} titulo={`${rotulo} · ${anosFocus[i]}`} itens={[...it('Hoje', x), ...it('4 semanas antes', x.antes4), ...it('12 semanas antes', x.antes12)]} />;
                })()}
              </div>
            )}
          </Bloco>
        );
      case 'ind_moedas':
        return (
          <Bloco titulo="Dólar e euro" naModal={naModal} onAmpliar={ampliar} sub={vivo['USD-BRL'] ? 'PTAX de venda · hoje, o comercial ao vivo' : 'PTAX de venda'}
            extra={<Pilulas abas={[{ key: 'reais', label: 'Em R$' }, { key: 'pct', label: 'Variação %' }]} valor={modoMoeda} onChange={setModoMoeda} />}
            seletor={{ abas: PERIODOS_MOEDA, valor: moeda, onChange: setMoeda }}>
            <div className="flex h-full flex-col">
              <div className="min-h-0 flex-1">
                <GraficoLinhas formatar={fmtMoeda} formatarEixo={eixoMoeda} opSerie={ctrlMoedas.opSerie} series={[
                  { key: 'usd', rotulo: 'Dólar', cor: COR.usd, pontos: moedaP(sUsd) },
                  { key: 'eur', rotulo: 'Euro', cor: COR.eur, pontos: moedaP(sEur) },
                ]} />
              </div>
              <LegendaSeries ctrl={ctrlMoedas} series={[{ key: 'usd', rotulo: 'Dólar', cor: COR.usd, forma: 'linha' }, { key: 'eur', rotulo: 'Euro', cor: COR.eur, forma: 'linha' }]} />
            </div>
          </Bloco>
        );
      case 'ind_ipca': {
        const pts = (d.ipca ?? []).slice(-22).map(([dt, v]) => [dt.slice(0, 7), v]);
        return (
          <Bloco titulo="IPCA de cada mês" naModal={naModal} onAmpliar={ampliar}
            sub={doAno ? `${anoIpca}: ${pct(doAno.acumulado * 100)} no ano${ipca12 ? ` · 12 meses: ${pct(ipca12[1])}` : ''}` : null}>
            <div className="flex h-full flex-col">
              <div className="min-h-0 flex-1">
                <ColunasMes pontos={pts} cor={COR.ipca} corNegativo={COR.usd} numeros opSerie={ctrlIpca.opSerie}
                  media={doAno ? { valor: doAno.media, rotulo: `Média de ${anoIpca}` } : null}
                  formatar={(v, longo) => (longo ? pct(v) : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}`)} destacarDesde={`${anoIpca}-01`} />
              </div>
              <LegendaSeries ctrl={ctrlIpca} series={[
                { key: 'mes', rotulo: 'Inflação no mês', cor: COR.ipca },
                ...(pts.some((p) => p[1] < 0) ? [{ key: 'deflacao', rotulo: 'Deflação', cor: COR.usd }] : []),
                ...(doAno ? [{ key: 'media', rotulo: `Média de ${anoIpca} por mês (${pct(doAno.media)})`, cor: 'var(--origem-manual)', forma: 'tracejado' }] : []),
              ]} />
            </div>
          </Bloco>
        );
      }
      case 'ind_carteira': {
        const linhas = carteira.slice(-12);
        return (
          <Bloco titulo="Sua carteira × CDI × IPCA" naModal={naModal} onAmpliar={carteira.length ? ampliar : undefined}
            sub={cart12 ? `${cart12.meses} ${cart12.meses === 1 ? 'mês' : 'meses'}: ${cart12.doCdi === null ? '—' : `${Math.round(cart12.doCdi * 100)}% do CDI`}${cart12.real === null ? '' : ` · ${fracPct(cart12.real, 2).replace('+', '')} ${cart12.real >= 0 ? 'acima' : 'abaixo'} da inflação`}` : 'o rendimento de cada mês fechado'}
            seletor={carteira.length ? { abas: [{ key: 'grafico', label: 'Gráfico' }, { key: 'tabela', label: 'Tabela' }], valor: vistaCart, onChange: setVistaCart } : null}>
            {carteira.length === 0 ? (
              <p className="rounded-md border border-dashed border-gray-300 px-4 py-5 text-center text-[12.5px] text-gray-500">
                Aparece a partir do 1º mês fechado da carteira com rendimento: o quanto ela rendeu contra o CDI e acima da inflação.
                {pat.meses?.length ? ` A sua começou em ${competenciaCurta(pat.meses[0].competencia)}.` : ''}
              </p>
            ) : vistaCart === 'grafico' ? (
              <div className="flex h-full flex-col">
                <div className="min-h-0 flex-1"><ColunasCarteira linhas={linhas} cores={COR} opSerie={ctrlCart.opSerie} /></div>
                <LegendaSeries ctrl={ctrlCart} series={[
                  { key: 'carteira', rotulo: 'Sua carteira', cor: COR.carteira },
                  { key: 'cdi', rotulo: 'CDI', cor: COR.cdi },
                  { key: 'ipca', rotulo: 'IPCA do mês', cor: COR.ipca, forma: 'linha' },
                ]} />
              </div>
            ) : (
              <div className="h-full overflow-auto">
                <table className="w-full text-[13px] tabular-nums">
                  <thead className="sticky top-0 bg-white"><tr className="text-[10.5px] uppercase tracking-wide text-gray-400">
                    {['Mês', 'Carteira', 'CDI', '% do CDI', 'IPCA', 'Acima da inflação'].map((c, i) => <th key={c} className={`pb-1.5 font-semibold ${i ? 'text-right' : 'text-left'}`}>{c}</th>)}
                  </tr></thead>
                  <tbody>
                    {[...linhas].reverse().map((m) => (
                      <tr key={m.competencia} className="border-t border-gray-100 transition-colors hover:bg-gray-50">
                        <td className="py-1.5 text-gray-700">{competenciaCurta(m.competencia)}</td>
                        <td className="py-1.5 text-right text-gray-900">{fracPct(m.carteira, 2)}</td>
                        <td className="py-1.5 text-right text-gray-600">{m.cdi === null ? '—' : fracPct(m.cdi, 2)}</td>
                        <td className={`py-1.5 text-right ${m.doCdi !== null && m.doCdi < 1 ? 'text-amber-700' : 'text-green-700'}`}>{m.doCdi === null ? '—' : `${Math.round(m.doCdi * 100)}%`}</td>
                        <td className="py-1.5 text-right text-gray-600">{m.ipca === null ? '—' : fracPct(m.ipca, 2)}</td>
                        <td className={`py-1.5 text-right ${m.real !== null && m.real < 0 ? 'text-hx-c0393d' : 'text-green-700'}`}>{m.real === null ? '—' : fracPct(m.real, 2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Bloco>
        );
      }
      default: return null;
    }
  };

  const usd = ultimo(sUsd);
  const acessorio = <span className="hidden text-sm text-gray-500 sm:inline">Banco Central{usd ? ` · até ${formatDate(usd[0])}` : ''}</span>;
  if (movel) {
    return (
      <div className="flex flex-col gap-3">
        {!dados ? <div className="py-16 text-center text-[13px] text-gray-400">Carregando…</div> : BLOCOS_MOVEL.map(([id, altura]) => (
          <div key={id} style={altura ? { height: altura } : undefined} className={altura ? 'flex flex-col [&>*]:min-h-0 [&>*]:flex-1' : ''}>{renderWidget(id)}</div>
        ))}
      </div>
    );
  }
  // O ✎ DOS NÚMEROS DE HOJE também mora na pílula do 👁 ↻ Personalizar (como o "O que acompanhar" da tela Ações); a porta
  // principal é o "Personalizar os números" no hover do bloco
  const acoes = (
    <Tooltip label="Personalizar os números de hoje">
      <button type="button" aria-label="Personalizar os números de hoje" onClick={() => editar(false)}
        className="inline-flex h-[28px] w-[28px] items-center justify-center rounded-[6px] text-gray-600 transition-colors duration-[120ms] hover:bg-gray-200 active:bg-gray-300">
        <IconLapis className="h-[15px] w-[15px]" />
      </button>
    </Tooltip>
  );
  return (
    <>
      <GridPersonalizavel escopo="indicadores_v1" titulo="Indicadores" acessorio={acessorio} acoesNoTrilho={acoes} onConfigurar={(id) => { if (id === 'ind_kpis') editar(false); }}
        catalogo={CATALOGO} permitidos={CATALOGO} renderWidget={(id) => renderWidget(id)} pronto={!!dados} onAtualizar={recarregar} atualizando={carregando} />
      {ampliado && (
        <Modal open onClose={() => setAmpliado(null)} title={TITULOS[ampliado]} alturaCheia padding="p-0"
          maxWidth="max-w-[min(1280px,95vw)]" altura="h-[86vh]">
          {renderWidget(ampliado, true)}
        </Modal>
      )}
    </>
  );
}
