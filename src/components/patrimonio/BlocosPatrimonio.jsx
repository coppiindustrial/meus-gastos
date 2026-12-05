import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import AbasPilula from '../AbasPilula.jsx';
import Modal from '../Modal.jsx';
import Tooltip from '../Tooltip.jsx';
import { Seta } from '../PecasCadastro.jsx';
import { BuscaFaixa } from '../filtros/Segmentos.jsx';
import { IconAbrir, IconExpandirTudo, IconMaximize, IconMinimize } from '../icons.jsx';
import { Etiqueta } from '../Comuns.jsx';
import BalaoGrafico, { useBalao } from '../graficos/BalaoGrafico.jsx';
import { CALHA_ESQ, GradeEsq, ReguaMeses, formatoRotulo, posRotulo } from '../graficos/GraficosVisao.jsx';
import LegendaSeries, { useDestaqueSeries } from '../graficos/LegendaSeries.jsx';
import { ESTADO, MEDIO } from '../dashboard/AvisoAgora.jsx';
import { COR_APORTADO } from './GraficoPatrimonio.jsx';
import { CLASSE_GUIA, COR_ROTULO } from '../../lib/coresGrafico.js';
import { escalaLinear } from '../../lib/escala.js';
import { varCor } from '../../lib/varCor.js';
import { brlCurto, formatBRL } from '../../lib/dinheiro.js';
import { addMeses, formatDate, nomeCompetencia } from '../../lib/format.js';
import { diasEntre, maisDias, pagaIR, rotuloTaxa } from '../../lib/carteira.js';
import { mesesComMovimento, reguaDasAliquotas } from '../../lib/patrimonio.js';
import { exportCsv } from '../../lib/exportCsv.js';
import useLinhasAnimadas, { atributosLinha } from '../../lib/useLinhasAnimadas.js';
import { lsGet, lsSet } from '../../lib/storage.js';
import { useNoCelular } from '../../lib/celular.js';

// OS BLOCOS DO PATRIMÔNIO (09/11/2026, o mockup "Patrimônio · o grid de widgets"), no chrome da Visão geral: o card `p-5`,
// o título de 13px com o período em cinza, o eixo à esquerda, o número em cada coluna, o balão, a legenda que é controle.
// As contas são de `lib/patrimonio.js`; aqui só se desenha.

const COR_VOLTA = 'var(--serie-gastos)';
const COR_REAPLICA = 'var(--serie-sobrou)';
const COR_SAIU = 'var(--origem-fixo)';
const CORES_ALIQUOTA = { 0.225: varCor('#e5484d', 'fundo'), 0.2: varCor('#f59e0b', 'fundo'), 0.175: varCor('#9ca3af', 'fundo'), 0.15: varCor('#22c55e', 'fundo'), 0: varCor('#60a5fa', 'fundo') };
const aliqTexto = (a) => (a ? `${(a * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%` : 'isento');
const pctTexto = (f, casas = 0) => (f === null || f === undefined || !Number.isFinite(f) ? '—' : `${(f * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`);
const dataCurta = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}`;
// a data do dinheiro no banco: a do depósito no "já estava aplicado"
const dataDoAporte = (it) => (it.ap.origem === 'antigo' ? it.ap.aplicado_em ?? it.ap.data : it.ap.data);
const quando = (dias) => (dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : dias <= 45 ? `em ${dias} dias` : dias < 365 ? `em ${Math.round(dias / 30.4)} meses`
  : `em ${(dias / 365).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${dias < 730 ? 'ano' : 'anos'}`);
const PILULA = 'inline-flex shrink-0 items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-[11.5px] font-medium pilula-tom';
const LARG_VAGA = 46;
const frac = (x) => `${x * 100}%`;

// O cabeçalho de todo bloco: o título, o que ele mostra em cinza e o que fica à direita (`extra`).
export function TituloBloco({ titulo, sub, extra, children }) {
  return (
    <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className="text-[13px] font-semibold text-gray-800">{titulo}</span>
      {children}
      {sub && <span className="text-[11px] text-gray-400">{sub}</span>}
      {extra && <div className="ml-auto flex shrink-0 items-center gap-2 self-center">{extra}</div>}
    </div>
  );
}

// ------------------------------------------------------------ Agora
// O AVISO "AGORA" (a linha do widget Alertas, como na Visão geral): o que pede você — os vencimentos para avaliar e os
// reaplicados para conferir, em âmbar — e o que é só para saber, em cinza: o próximo vencimento e a próxima queda do IR.
export function AgoraPatrimonio({ historico, proximos, quedas, onHistorico, onProximos }) {
  const soLer = useNoCelular();
  const avaliar = historico.filter((h) => h.avaliar);
  const conferir = historico.filter((h) => h.conferir);
  const prox = proximos[0];
  const queda = quedas[0];
  const tom = avaliar.length || conferir.length ? MEDIO : null;
  const pilulas = (
    <>
      {avaliar.length > 0 && (
        <button type="button" onClick={onHistorico} className={PILULA} style={{ background: MEDIO.bg, color: MEDIO.cor }}
          title="Venceram nos últimos 30 dias: veja para onde foi o dinheiro e marque como visto.">
          {avaliar.length} {avaliar.length === 1 ? 'vencimento para avaliar' : 'vencimentos para avaliar'}
        </button>
      )}
      {conferir.length > 0 && (
        <button type="button" onClick={onHistorico} className={PILULA} style={{ background: MEDIO.bg, color: MEDIO.cor }}
          title="O app lançou o aporte novo sozinho: confira o valor com o banco no ✎ do aporte, em Investimentos.">
          {conferir.length} {conferir.length === 1 ? 'reaplicado para conferir' : 'reaplicados para conferir'}
        </button>
      )}
      {prox && (
        <button type="button" onClick={onProximos} className={PILULA} style={{ background: ESTADO.bg, color: ESTADO.cor }}
          title={`${prox.item.inv.nome}: ${prox.reaplica ? 'reaplica sozinho' : 'volta para a conta'} (${formatBRL(prox.liquido)} líquido, pela conta).`}>
          Próximo vencimento: {formatDate(prox.data).slice(0, 5)} · {prox.item.inv.nome} · {brlCurto(prox.valor)}
        </button>
      )}
      {queda && (
        <span className={`${PILULA} cursor-default`} style={{ background: ESTADO.bg, color: ESTADO.cor }}
          title={`Sobre o que já rendeu, o imposto cai ≈ ${formatBRL(queda.economia)}.`}>
          {queda.tipo === 'iof' ? `O IOF zera em ${formatDate(queda.data).slice(0, 5)} (${queda.item.inv.nome}, hoje ${aliqTexto(queda.de)})`
            : `O IR cai em ${formatDate(queda.data).slice(0, 5)} (${queda.item.inv.nome}, ${aliqTexto(queda.de)} → ${aliqTexto(queda.para)})`}
        </span>
      )}
    </>
  );
  if (soLer) return <div className="flex flex-wrap items-center gap-1.5 px-3 py-2.5">{pilulas}</div>;
  return (
    <div className="flex min-h-[58px] items-center px-5">
      <span className="shrink-0 text-[13px] font-semibold text-gray-800">Agora</span>
      <span className="mx-2.5 h-[18px] w-px shrink-0 bg-gray-200" />
      <div className="-ml-2.5 flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 rounded-[10px] px-2.5 py-1 transition hover:bg-gray-50">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[7px]" style={{ background: (tom ?? ESTADO).bg, color: (tom ?? ESTADO).cor }}>
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {tom ? <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></> : <polyline points="20 6 9 17 4 12" />}
          </svg>
        </span>
        {!tom && <span className="text-[12px] text-gray-500">nada para avaliar —</span>}
        {pilulas}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ o canto dos blocos
// O GRUPO DO DRE NO CANTO (05/12/2026, a opção A do mockup "Patrimônio · IR, vencimentos e cada investimento", a pedido: os
// links soltos "Ver os investimentos →" e "Ver todos (25)" não combinavam com o app nem com o Gestor): os ícones numa caixa
// só, o nome no tooltip — ↗ abrir na Renda fixa · ⬇ CSV · ⤢ o ampliado · ⇕ abrir ou recolher —, como o Grupo × mês. A lista
// rola por dentro com o cabeçalho e o TOTAL presos, e a ação da linha (o ↗ do aporte) aparece no hover.
const BTN = 'flex h-7 w-[30px] items-center justify-center text-gray-600 transition-colors hover:bg-gray-50 active:bg-gray-200';
export const CaixaIcones = ({ children }) => (
  <span className="inline-flex shrink-0 overflow-hidden rounded-md border border-gray-300 bg-white [&>*+*]:border-l [&>*+*]:border-gray-200">{children}</span>
);
export const BotaoIcone = ({ rotulo, onClick, children }) => (
  <Tooltip label={rotulo}>
    <button type="button" aria-label={rotulo} onClick={onClick} className={BTN}>{children}</button>
  </Tooltip>
);
const IcoBaixar = () => (
  <svg viewBox="0 0 24 24" className="h-[14px] w-[14px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 4v10M7.5 9.5 12 14l4.5-4.5" /><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </svg>
);
export const IcoAmpliar = () => (
  <svg viewBox="0 0 24 24" className="h-[14px] w-[14px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
  </svg>
);
const IcoAbrir = () => <IconAbrir className="h-[14px] w-[14px]" />;
// a ação da linha: o quadrado da carteira, à vista só no hover (ou com o foco)
const ACAO_LINHA = 'grid h-[28px] w-[28px] shrink-0 place-items-center rounded-[7px] border border-gray-300 bg-white text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 active:bg-gray-200';
const AcaoNaLinha = ({ rotulo, onClick }) => (
  <span className="flex justify-end opacity-0 transition-opacity focus-within:opacity-100 group-hover/linha:opacity-100">
    <Tooltip label={rotulo}>
      <button type="button" aria-label={rotulo} onClick={onClick} className={ACAO_LINHA}><IcoAbrir /></button>
    </Tooltip>
  </span>
);
// o cabeçalho e o Total das tabelas dos blocos (presos ao rolar)
const CAB_TABELA = 'sticky top-0 z-10 h-[32px] border-b border-gray-200 bg-hx-f9fafb px-3 text-[10.5px] font-semibold uppercase tracking-wide text-gray-500';
const TOTAL_TABELA = 'sticky bottom-0 z-10 h-[40px] border-t border-gray-200 bg-hx-f9fafb px-3 text-[13px] font-bold tabular-nums text-gray-900';
const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const MESES_ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

// O AMPLIADO (o painel do Grupo × mês: 1280px/90vh, tela cheia, CSV), com os controles em cima.
function Ampliado({ titulo, subtitulo, onClose, onExportar, topo, children }) {
  const [cheio, setCheio] = useState(false);
  const acoes = (
    <>
      <button type="button" className="btn-secondary !h-[30px] !px-3 !text-[12.5px]" onClick={onExportar}>Exportar CSV</button>
      <Tooltip label={cheio ? 'Sair da tela cheia' : 'Tela cheia'}>
        <button type="button" onClick={() => setCheio((c) => !c)} aria-label={cheio ? 'Sair da tela cheia' : 'Tela cheia'}
          className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800">
          {cheio ? <IconMinimize className="h-[14px] w-[14px]" /> : <IconMaximize className="h-[14px] w-[14px]" />}
        </button>
      </Tooltip>
    </>
  );
  return (
    <Modal open onClose={onClose} title={titulo} subtitulo={subtitulo} acoes={acoes} alturaCheia animarTamanho padding="p-0"
      maxWidth={cheio ? 'max-w-[96vw]' : 'max-w-[min(1280px,95vw)]'} altura={cheio ? 'h-[94vh]' : 'h-[90vh]'}>
      <div className="flex h-full flex-col">
        {topo && <div className="flex shrink-0 flex-wrap items-center gap-2.5 px-5 pb-3 pt-4">{topo}</div>}
        <div className="min-h-0 flex-1 overflow-auto border-t border-gray-100 [scrollbar-gutter:stable]">{children}</div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------ vencimentos
// OS VENCIMENTOS: a LINHA DO TEMPO por mês (o que já venceu, o que volta para a conta e o que reaplica, com o número e a
// marca de hoje; clicar num mês filtra a lista) e a lista em duas abas — os PRÓXIMOS (o valor no dia pela conta, o IR, o
// líquido e o que acontece) e o HISTÓRICO (quanto venceu, o IR que o banco tirou e para onde foi o dinheiro; o que venceu
// nos últimos 30 dias fica "para avaliar" até o Visto). `cores`: a cor de cada instituição. A lista é uma TABELA que rola
// dentro do bloco, com o Total preso embaixo (05/12/2026: saiu o "Ver todos (N)"); o ⤢ abre todos, com busca e ano;
// `onAbrir(item)` = o ↗ da linha, que abre o aporte na Renda fixa.
const GRADE_VENC = 'grid grid-cols-[92px_minmax(0,1.5fr)_112px_96px_112px_minmax(0,1.4fr)_104px_36px] items-center gap-3';
function TabelaVencimentos({ lista, aba, cores, comVisto, onVisto, onAbrir }) {
  const hist = aba === 'hist';
  const soma = (k) => lista.reduce((s, v) => s + v[k], 0);
  const nReaplica = lista.filter((v) => (hist ? v.seguinte : v.reaplica)).length;
  const nVolta = lista.length - nReaplica;
  const isento = (v) => !pagaIR(v.item.inv) && !v.ir;
  return (
    <div className="min-w-[900px]">
      <div className={`${GRADE_VENC} ${CAB_TABELA}`}>
        <span>{hist ? 'Venceu' : 'Vence'}</span><span>Investimento</span>
        <span className="text-right">{hist ? 'Valor' : 'Vale no dia ≈'}</span><span className="text-right">{hist ? 'IR pago' : 'IR ≈'}</span>
        <span className="text-right">{hist ? 'Líquido' : 'Líquido ≈'}</span><span>{hist ? 'Para onde foi' : 'O que acontece'}</span>
        <span>{hist ? 'Avaliar' : 'Quando'}</span><span />
      </div>
      {lista.map((v) => (
        <div key={v.item.ap.id} className={`group/linha ${GRADE_VENC} h-[38px] border-b border-gray-100 px-3 text-[12.5px] transition-colors hover:bg-gray-50 ${v.avaliar ? 'bg-amber-50/40' : ''}`}>
          <span className="font-medium tabular-nums text-gray-800">{formatDate(v.data)}</span>
          <span className="flex min-w-0 items-center gap-2">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: cores[v.item.inv.instituicao.trim()] }} />
            <span className="truncate font-medium text-gray-800">{v.item.inv.nome}</span>
            <span className="shrink-0 text-gray-500">{v.item.inv.instituicao}</span>
          </span>
          <span className="text-right font-medium tabular-nums text-gray-800">{formatBRL(v.valor)}</span>
          <span className="text-right font-medium tabular-nums text-gray-500">{isento(v) ? 'isento' : formatBRL(v.ir)}</span>
          <span className="text-right font-medium tabular-nums text-gray-800">{formatBRL(v.liquido)}</span>
          {hist ? (
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate" style={{ color: v.seguinte ? COR_REAPLICA : COR_VOLTA }}>
                {v.seguinte ? `reaplicado: um aporte novo de ${formatBRL(Number(v.seguinte.valor_centavos))}${v.seguinte.vencimento ? `, vence ${dataCurta(v.seguinte.vencimento)}` : ''}` : 'voltou para a conta'}
              </span>
              {v.conferir && <Etiqueta tom="ambar">conferir</Etiqueta>}
            </span>
          ) : (
            <span className="truncate" style={{ color: v.reaplica ? COR_REAPLICA : COR_VOLTA }}>
              {v.reaplica ? `reaplica sozinho${v.novoVenc ? ` · o novo vence ${dataCurta(v.novoVenc)}` : ''}` : 'volta para a conta'}
            </span>
          )}
          <span className="min-w-0">
            {hist ? (
              v.avaliar && comVisto ? (
                <button type="button" onClick={() => onVisto(v.item.ap.id)} className={PILULA} style={{ background: MEDIO.bg, color: MEDIO.cor }}
                  title="Já viu o que aconteceu com este dinheiro: sai do &quot;para avaliar&quot;.">
                  Visto
                </button>
              ) : v.item.ap.vencimento_visto ? <span className="text-[11.5px] text-gray-400">✓ visto</span> : null
            ) : (
              <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[11.5px] ${v.dias <= 45 ? 'font-medium text-amber-700' : 'text-gray-500'}`}>
                {v.dias <= 45 && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />}{quando(v.dias)}
              </span>
            )}
          </span>
          {onAbrir ? <AcaoNaLinha rotulo="Abrir o aporte na Renda fixa" onClick={() => onAbrir(v.item)} /> : <span />}
        </div>
      ))}
      <div className={`${GRADE_VENC} ${TOTAL_TABELA}`}>
        <span>Total</span>
        <span className="truncate text-[12px] font-medium text-gray-500">{lista.length} {lista.length === 1 ? 'vencimento' : 'vencimentos'}</span>
        <span className="text-right">{formatBRL(soma('valor'))}</span>
        <span className="text-right text-gray-600">{formatBRL(soma('ir'))}</span>
        <span className="text-right">{formatBRL(soma('liquido'))}</span>
        <span className="truncate text-[12px] font-medium text-gray-500">
          {hist ? `${nVolta} ${nVolta === 1 ? 'voltou' : 'voltaram'} · ${nReaplica} ${nReaplica === 1 ? 'reaplicado' : 'reaplicados'}` : `${nVolta} ${nVolta === 1 ? 'volta' : 'voltam'} · ${nReaplica} ${nReaplica === 1 ? 'reaplica' : 'reaplicam'}`}
        </span>
        <span /><span />
      </div>
    </div>
  );
}
function exportarVencimentos(lista, aba) {
  const hist = aba === 'hist';
  exportCsv(hist ? 'vencimentos-historico' : 'vencimentos-proximos', lista, [
    { key: 'data', label: hist ? 'Venceu' : 'Vence', tipo: 'data', map: (v) => v.data },
    { key: 'inv', label: 'Investimento', map: (v) => v.item.inv.nome },
    { key: 'inst', label: 'Instituição', map: (v) => v.item.inv.instituicao },
    { key: 'valor', label: hist ? 'Valor' : 'Vale no dia ≈', tipo: 'dinheiro', map: (v) => v.valor / 100 },
    { key: 'ir', label: hist ? 'IR pago' : 'IR ≈', tipo: 'dinheiro', map: (v) => v.ir / 100 },
    { key: 'liq', label: hist ? 'Líquido' : 'Líquido ≈', tipo: 'dinheiro', map: (v) => v.liquido / 100 },
    { key: 'destino', label: hist ? 'Para onde foi' : 'O que acontece', map: (v) => ((hist ? v.seguinte : v.reaplica) ? 'reaplica' : 'volta para a conta') },
  ]);
}
// O AMPLIADO DOS VENCIMENTOS: as duas abas, a busca e o ano, todos os vencimentos.
function AmpliadoVencimentos({ venc, aba: abaInicial, cores, comVisto, onVisto, onAbrir, onClose }) {
  const [aba, setAba] = useState(abaInicial);
  const [busca, setBusca] = useState('');
  const [ano, setAno] = useState('todos');
  const naAba = aba === 'hist' ? venc.historico : venc.proximos;
  const anos = [...new Set(naAba.map((v) => v.data.slice(0, 4)))].sort();
  const anoValido = anos.includes(ano) ? ano : 'todos';
  const termo = semAcento(busca.trim());
  const lista = naAba.filter((v) => (anoValido === 'todos' || v.data.startsWith(anoValido))
    && (!termo || semAcento(`${v.item.inv.nome} ${v.item.inv.instituicao}`).includes(termo)));
  const topo = (
    <>
      <AbasPilula abas={[{ key: 'prox', label: 'Próximos', qtd: venc.proximos.length }, { key: 'hist', label: 'Histórico', qtd: venc.historico.length }]}
        valor={aba} onChange={setAba} variante="claro" altura={30} folga={2} />
      <BuscaFaixa className="w-[240px]" placeholder="Buscar investimento ou instituição" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {anos.length > 1 && <AbasPilula abas={[{ key: 'todos', label: 'Todos' }, ...anos.map((a) => ({ key: a, label: a }))]} valor={anoValido} onChange={setAno} variante="claro" altura={30} folga={2} />}
    </>
  );
  return (
    <Ampliado titulo="Vencimentos" subtitulo={aba === 'hist' ? 'o que venceu, o IR que o banco tirou e para onde foi o dinheiro' : 'o valor no dia é a conta pelo CDI de hoje'}
      topo={topo} onClose={onClose} onExportar={() => exportarVencimentos(lista, aba)}>
      {lista.length ? <TabelaVencimentos lista={lista} aba={aba} cores={cores} comVisto={comVisto} onVisto={onVisto} onAbrir={onAbrir} />
        : <p className="py-10 text-center text-[13px] text-gray-500">{termo || anoValido !== 'todos' ? 'Nada com esse filtro.' : 'Nenhum vencimento aqui.'}</p>}
    </Ampliado>
  );
}

export function BlocoVencimentos({ venc, linha, aba, onAba, cores, comVisto, onVisto, onInvestimentos, onAbrir }) {
  const balao = useBalao(250, 120);
  const ctrl = useDestaqueSeries();
  const [mes, setMes] = useState(null);
  const [ampliado, setAmpliado] = useState(false);
  const total = (m) => m.venceu + m.volta + m.reaplica;
  const esc = escalaLinear(Math.max(1, ...linha.map(total)) / 100, 3);
  const fr = (c) => esc.fracao(Math.max(0, c) / 100);
  const rot = formatoRotulo(esc.marcas[esc.marcas.length - 1]);
  const i = balao.ativo;
  const a = i !== null ? linha[i] : null;
  const naAba = aba === 'hist' ? venc.historico : venc.proximos;
  const lista = mes ? naAba.filter((x) => x.data.slice(0, 7) === mes) : naAba;
  const avaliar = venc.historico.filter((h) => h.avaliar).length;
  return (
    <section className="card flex flex-col overflow-hidden p-5">
      <TituloBloco titulo="Vencimentos" sub={aba === 'hist' ? 'o que venceu, o IR que o banco tirou e para onde foi o dinheiro' : 'o valor no dia é a conta pelo CDI de hoje; no dia, volta para a conta ou reaplica (o cadastro diz)'}
        extra={(
          <>
            <AbasPilula abas={[{ key: 'prox', label: 'Próximos', qtd: venc.proximos.length }, { key: 'hist', label: 'Histórico', qtd: venc.historico.length }]}
              valor={aba} onChange={onAba} variante="claro" altura={30} folga={2} />
            <CaixaIcones>
              {onInvestimentos && <BotaoIcone rotulo="Abrir na Renda fixa" onClick={onInvestimentos}><IcoAbrir /></BotaoIcone>}
              <BotaoIcone rotulo="Exportar CSV" onClick={() => exportarVencimentos(lista, aba)}><IcoBaixar /></BotaoIcone>
              <BotaoIcone rotulo="Ampliar" onClick={() => setAmpliado(true)}><IcoAmpliar /></BotaoIcone>
            </CaixaIcones>
          </>
        )}>
        {avaliar > 0 && <Etiqueta tom="ambar">{avaliar} para avaliar</Etiqueta>}
      </TituloBloco>
      <div className="shrink-0">
        <div className="h-[150px] pt-4">
          <GradeEsq esc={esc}>
            <div className="pointer-events-none absolute inset-0 flex gap-1.5">
              {linha.map((m, k) => {
                const hP = fr(m.venceu); const hV = fr(m.venceu + m.volta) - hP; const hR = fr(total(m)) - fr(m.venceu + m.volta);
                const apagado = balao.esmaecido(k) || (mes && mes !== m.competencia);
                return (
                  <div key={m.competencia} className="h-full min-w-0 flex-1 transition-opacity duration-100" style={{ opacity: apagado ? 0.4 : 1 }}>
                    <div className="relative mx-auto h-full w-full" style={{ maxWidth: LARG_VAGA }}>
                      {m.venceu > 0 && <div className="absolute inset-x-[14%] bottom-0 transition-opacity duration-150" style={{ height: frac(hP), background: COR_APORTADO, opacity: ctrl.opSerie('venceu') }} />}
                      {m.volta > 0 && <div className="absolute inset-x-[14%] transition-opacity duration-150" style={{ bottom: frac(hP), height: frac(hV), background: COR_VOLTA, opacity: ctrl.opSerie('volta') }} />}
                      {m.reaplica > 0 && <div className="absolute inset-x-[14%] rounded-t-[2px] transition-opacity duration-150" style={{ bottom: frac(hP + hV), height: frac(hR), background: COR_REAPLICA, opacity: ctrl.opSerie('reaplica') }} />}
                      {total(m) > 0 && (
                        <span className="pointer-events-none absolute inset-x-[-8px] hidden text-center text-[9px] font-semibold tabular-nums sm:block" style={{ bottom: posRotulo(fr(total(m))), color: COR_ROTULO }}>{rot(total(m))}</span>
                      )}
                      {m.hoje && (
                        <span className="absolute -bottom-1 -top-2 left-1/2 border-l border-dashed" style={{ borderColor: MEDIO.cor }}>
                          <span className="absolute -left-3 -top-3 text-[9.5px] font-semibold" style={{ color: MEDIO.cor }}>hoje</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {a && <div className={CLASSE_GUIA} style={{ left: `${((i + 0.5) / linha.length) * 100}%` }} />}
            <div className="absolute inset-0 flex gap-1.5" onMouseLeave={balao.aoSair}>
              {linha.map((m, k) => (
                <button key={m.competencia} type="button" onMouseMove={balao.aoMover(k)} onClick={() => setMes(mes === m.competencia ? null : m.competencia)}
                  aria-label={`${nomeCompetencia(m.competencia)}: ver os vencimentos do mês`} className="h-full min-w-0 flex-1 cursor-pointer" />
              ))}
            </div>
          </GradeEsq>
        </div>
        <ReguaMeses meses={linha} ativo={i} />
        {a && (
          <BalaoGrafico pos={balao.pos} largura={250} titulo={`${nomeCompetencia(a.competencia)} · ${a.quantos ? `${a.quantos} ${a.quantos === 1 ? 'vencimento' : 'vencimentos'}` : 'nada vence'}`}
            itens={[...(a.venceu ? [{ rotulo: 'Já venceu', valor: formatBRL(a.venceu), cor: COR_APORTADO }] : []),
              ...(a.volta ? [{ rotulo: 'Volta para a conta', valor: formatBRL(a.volta), cor: COR_VOLTA }] : []),
              ...(a.reaplica ? [{ rotulo: 'Reaplica sozinho', valor: formatBRL(a.reaplica), cor: COR_REAPLICA }] : [])]}
            nota={a.quantos ? 'Clique para ver só este mês.' : undefined} />
        )}
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <LegendaSeries borda={false} className="" ctrl={ctrl} series={[
            { key: 'volta', rotulo: 'Volta para a conta', cor: COR_VOLTA }, { key: 'reaplica', rotulo: 'Reaplica sozinho', cor: COR_REAPLICA }, { key: 'venceu', rotulo: 'Já venceu', cor: COR_APORTADO },
          ]} />
          <span className="flex-1" />
          {mes && (
            <button type="button" onClick={() => setMes(null)} className={`${PILULA}`} style={{ background: ESTADO.bg, color: ESTADO.cor }}>
              só {nomeCompetencia(mes).toLowerCase()} ✕
            </button>
          )}
        </div>
      </div>
      <div className="mt-3 min-h-0 overflow-auto rounded-[8px] border border-gray-200 [scrollbar-gutter:stable]">
        {aba === 'hist' && !venc.historico.length ? (
          <p className="px-4 py-6 text-center text-[13px] text-gray-500">
            Nada venceu ainda.{venc.proximos[0] ? ` O primeiro é em ${formatDate(venc.proximos[0].data)} (${venc.proximos[0].item.inv.nome}).` : ''} Quando vencer, ele aparece aqui com o que aconteceu, e fica "para avaliar" por 30 dias.
          </p>
        ) : !lista.length ? (
          <p className="px-4 py-6 text-center text-[13px] text-gray-500">{mes ? 'Nada neste mês.' : 'Nenhum aporte com vencimento.'}</p>
        ) : <TabelaVencimentos lista={lista} aba={aba} cores={cores} comVisto={comVisto} onVisto={onVisto} onAbrir={onAbrir} />}
      </div>
      {ampliado && <AmpliadoVencimentos venc={venc} aba={aba} cores={cores} comVisto={comVisto} onVisto={onVisto} onAbrir={onAbrir} onClose={() => setAmpliado(false)} />}
    </section>
  );
}

// ------------------------------------------------------------ o IR
// O IR E QUANDO ELE CAI: o patrimônio por alíquota (uma barra por alíquota, o valor e o IR em colunas fixas; a linha acende
// no hover) e as próximas quedas — a data num quadrinho, a alíquota de antes → a de depois nas cores delas e, na pílula
// verde, quanto de imposto a queda tira sobre o que já rendeu. O FIM DO IOF (09/11/2026) é uma queda também, com a marca
// âmbar. No canto: ⬇ o CSV das quedas e ⤢ a RÉGUA DAS ALÍQUOTAS (05/12/2026), cada aporte nos próximos 12 meses.
const Aliq = ({ a, texto }) => (
  <span className="inline-flex items-center gap-1">
    <span className="h-[7px] w-[7px] shrink-0 rounded-[2px]" style={{ background: CORES_ALIQUOTA[a] ?? CORES_ALIQUOTA[0] }} />{texto ?? aliqTexto(a)}
  </span>
);
const IcoSeta = () => (
  <svg viewBox="0 0 24 24" className="h-[10px] w-[10px] shrink-0" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);
export function BlocoIR({ grupos, quedas, total, irTotal, iofTotal = 0, abertos, hoje, cores }) {
  const [realce, setRealce] = useState(null);
  const [ampliado, setAmpliado] = useState(false);
  const anoHoje = (hoje ?? '').slice(0, 4);
  const exportar = () => exportCsv('ir-proximas-quedas', quedas, [
    { key: 'data', label: 'Data', tipo: 'data', map: (q) => q.data },
    { key: 'inv', label: 'Investimento', map: (q) => q.item.inv.nome },
    { key: 'inst', label: 'Instituição', map: (q) => q.item.inv.instituicao },
    { key: 'oque', label: 'O que cai', map: (q) => (q.tipo === 'iof' ? `o IOF zera (hoje ${aliqTexto(q.de)})` : `${aliqTexto(q.de)} → ${aliqTexto(q.para)}`) },
    { key: 'eco', label: 'Imposto a menos ≈', tipo: 'dinheiro', map: (q) => q.economia / 100 },
  ]);
  return (
    <section className="card flex flex-col overflow-hidden p-5">
      <TituloBloco titulo="O IR e quando ele cai" sub={`se resgatasse tudo hoje: ${formatBRL(irTotal)} de IR${iofTotal ? ` e ${formatBRL(iofTotal)} de IOF` : ''}`}
        extra={(
          <CaixaIcones>
            <BotaoIcone rotulo="Exportar as quedas (CSV)" onClick={exportar}><IcoBaixar /></BotaoIcone>
            {abertos && <BotaoIcone rotulo="Ampliar: a régua das alíquotas" onClick={() => setAmpliado(true)}><IcoAmpliar /></BotaoIcone>}
          </CaixaIcones>
        )} />
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.05em] text-gray-500">Onde está, pela alíquota</div>
        <div onMouseLeave={() => setRealce(null)}>
          {grupos.map((g) => (
            <div key={g.aliquota} onMouseEnter={() => setRealce(g.aliquota)}
              title={g.iof ? `Também ${formatBRL(g.iof)} de IOF, se resgatasse hoje.` : undefined}
              className={`grid h-[30px] grid-cols-[56px_minmax(0,1fr)_84px_78px] items-center gap-2.5 rounded-[6px] px-1.5 text-[12.5px] transition-[background-color,opacity] duration-150 ${realce === g.aliquota ? 'bg-gray-100' : ''} ${realce !== null && realce !== g.aliquota ? 'opacity-50' : ''}`}>
              <span className="flex items-center gap-2 font-semibold text-gray-800">
                <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: CORES_ALIQUOTA[g.aliquota] ?? CORES_ALIQUOTA[0] }} />{aliqTexto(g.aliquota)}
              </span>
              <span className="h-2 overflow-hidden rounded-full bg-gray-100">
                <span className="block h-full rounded-full" style={{ width: `${total ? (g.vale / total) * 100 : 0}%`, background: CORES_ALIQUOTA[g.aliquota] ?? CORES_ALIQUOTA[0] }} />
              </span>
              <span className="text-right font-medium tabular-nums text-gray-800">{brlCurto(g.vale)}</span>
              <span className="truncate text-right tabular-nums text-gray-500">{g.aliquota ? `IR ${brlCurto(g.ir)}` : 'sem IR'}</span>
            </div>
          ))}
        </div>
        <div className="mb-1 mt-3 text-[10.5px] font-semibold uppercase tracking-[0.05em] text-gray-500">As próximas quedas</div>
        {!quedas.length ? <p className="py-2 text-[12.5px] text-gray-500">Nada cai de imposto daqui para a frente.</p> : (
          <ul>
            {quedas.map((q) => {
              const mesQ = MESES_ABREV[Number(q.data.slice(5, 7)) - 1];
              return (
                <li key={`${q.tipo}:${q.item.ap.id}`} className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 border-t border-gray-100 py-[7px]">
                  <span className="flex h-[38px] w-[40px] flex-col items-center justify-center rounded-[7px] border border-gray-200 bg-hx-f9fafb leading-none" title={formatDate(q.data)}>
                    <span className="text-[14px] font-bold tabular-nums text-gray-800">{q.data.slice(8, 10)}</span>
                    <span className="mt-0.5 text-[9.5px] text-gray-500">{q.data.slice(0, 4) === anoHoje ? mesQ : `${mesQ}/${q.data.slice(2, 4)}`}</span>
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-[12.5px] font-medium text-gray-800">{q.item.inv.nome}<span className="font-normal text-gray-500"> · {q.item.inv.instituicao}</span></span>
                    <span className="flex items-center gap-1.5 text-[11.5px] text-gray-500">
                      {q.tipo === 'iof'
                        ? <><span>o IOF zera · hoje {aliqTexto(q.de)}</span><Etiqueta tom="ambar">IOF</Etiqueta></>
                        : <><Aliq a={q.de} /><IcoSeta /><Aliq a={q.para} /></>}
                    </span>
                  </span>
                  <span title="O imposto a menos sobre o que já rendeu (cresce até a data)"><Etiqueta tom="verde">≈ −{formatBRL(q.economia)}</Etiqueta></span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {ampliado && <AmpliadoRegua abertos={abertos} hoje={hoje} cores={cores ?? {}} onClose={() => setAmpliado(false)} />}
    </section>
  );
}

// A RÉGUA DAS ALÍQUOTAS (o ⤢ do IR): cada aporte aberto, agrupado pelo investimento, numa faixa do tempo de hoje a 12 meses,
// colorida pela alíquota do IR (`reguaDasAliquotas`, lib/patrimonio.js). A marca âmbar é o dia em que o IOF zera; o fim da
// faixa, o vencimento (o que reaplica segue hachurado, com o IR recomeçando em 22,5%). À direita, o IR de hoje.
function AmpliadoRegua({ abertos, hoje, cores, onClose }) {
  const r = useMemo(() => reguaDasAliquotas(abertos, hoje), [abertos, hoje]);
  const dias = diasEntre(r.de, r.ate);
  const x = (d) => `${(diasEntre(r.de, d) / dias) * 100}%`;
  const w = (a, b) => `${(diasEntre(a, b) / dias) * 100}%`;
  // os investimentos, com os aportes de cada um pela data
  const grupos = useMemo(() => {
    const m = new Map();
    r.linhas.forEach((l) => {
      const g = m.get(l.item.inv.id) ?? { inv: l.item.inv, linhas: [] };
      g.linhas.push(l);
      m.set(l.item.inv.id, g);
    });
    return [...m.values()]
      .sort((a, b) => a.inv.instituicao.localeCompare(b.inv.instituicao, 'pt-BR') || a.inv.nome.localeCompare(b.inv.nome, 'pt-BR'))
      .map((g) => ({ ...g, linhas: g.linhas.sort((a, b) => (dataDoAporte(a.item) < dataDoAporte(b.item) ? -1 : 1)) }));
  }, [r]);
  // os meses da régua: o dia 1 de cada um depois de hoje
  const marcas = [];
  for (let c = addMeses(hoje.slice(0, 7), 1); `${c}-01` < r.ate; c = addMeses(c, 1)) marcas.push(c);
  const exportar = () => exportCsv('regua-das-aliquotas', r.linhas.flatMap((l) => l.segs.map((s) => ({ l, s }))), [
    { key: 'inv', label: 'Investimento', map: ({ l }) => l.item.inv.nome },
    { key: 'inst', label: 'Instituição', map: ({ l }) => l.item.inv.instituicao },
    { key: 'aporte', label: 'Aporte de', tipo: 'data', map: ({ l }) => dataDoAporte(l.item) },
    { key: 'de', label: 'De', tipo: 'data', map: ({ s }) => s.de },
    { key: 'ate', label: 'Até', tipo: 'data', map: ({ s }) => maisDias(s.ate, -1) },
    { key: 'aliq', label: 'Alíquota do IR', map: ({ s }) => aliqTexto(s.aliquota) },
    { key: 'reap', label: 'Reaplicado', map: ({ s }) => (s.reaplicado ? 'sim' : '') },
  ]);
  const GRADE = 'grid grid-cols-[230px_minmax(0,1fr)_92px] items-center gap-4';
  return (
    <Ampliado titulo="A régua das alíquotas" subtitulo={`o IR de cada aporte de hoje até ${formatDate(r.ate)} · a cor é a alíquota se resgatasse naquele dia`}
      onClose={onClose} onExportar={exportar}
      topo={(
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-gray-600">
          {[0.225, 0.2, 0.175, 0.15, 0].map((a) => <Aliq key={a} a={a} />)}
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-[2px] bg-amber-500" />o IOF zera</span>
          <span className="inline-flex items-center gap-1.5"><span className="regua-reaplicado h-2.5 w-4 rounded-[2px]" style={{ background: CORES_ALIQUOTA[0.225] }} />reaplicado: o IR recomeça</span>
        </span>
      )}>
      <div className="min-w-[900px] px-5 pb-6">
        <div className={`${GRADE} sticky top-0 z-10 h-[34px] border-b border-gray-200 bg-white text-[10.5px] font-semibold uppercase tracking-wide text-gray-500`}>
          <span>Aporte</span>
          <span className="relative h-full">
            {marcas.map((c) => (
              <span key={c} className="absolute bottom-1.5 -translate-x-1/2 whitespace-nowrap font-medium normal-case tracking-normal" style={{ left: x(`${c}-01`) }}>
                {c.endsWith('-01') ? c.slice(0, 4) : MESES_ABREV[Number(c.slice(5, 7)) - 1]}
              </span>
            ))}
          </span>
          <span className="text-right">IR hoje ≈</span>
        </div>
        {grupos.map((g) => (
          <div key={g.inv.id} className="border-b border-gray-100 py-1.5">
            <div className="flex h-[26px] items-center gap-2 text-[12.5px]">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: cores[g.inv.instituicao.trim()] }} />
              <span className="font-semibold text-gray-800">{g.inv.nome}</span>
              <span className="text-gray-500">{g.inv.instituicao} · {rotuloTaxa(g.inv.taxa, g.inv.indexador)}</span>
            </div>
            {g.linhas.map((l) => (
              <div key={l.item.ap.id} className={`${GRADE} h-[28px] text-[12px]`}>
                <span className="truncate pl-4 text-gray-600">
                  {l.item.pos.semData ? 'sem a data do depósito' : `aporte de ${formatDate(dataDoAporte(l.item))}`}
                  {l.venc && <span className="text-gray-400"> · vence {dataCurta(l.venc)}</span>}
                </span>
                <span className="relative h-[18px] rounded-[4px] bg-gray-100">
                  {marcas.map((c) => <span key={c} aria-hidden="true" className="absolute inset-y-0 w-px bg-white/60" style={{ left: x(`${c}-01`) }} />)}
                  {l.segs.map((s) => (
                    <span key={`${s.de}:${s.reaplicado ? 'r' : ''}`} title={`${aliqTexto(s.aliquota)} de ${formatDate(s.de)} a ${formatDate(maisDias(s.ate, -1))}${s.reaplicado ? ' (o reaplicado)' : ''}`}
                      className={`absolute inset-y-0 flex items-center overflow-hidden whitespace-nowrap border-r-2 border-white pl-1.5 text-[10.5px] font-bold text-gray-900 ${s.reaplicado ? 'regua-reaplicado' : ''}`}
                      style={{ left: x(s.de), width: w(s.de, s.ate), background: CORES_ALIQUOTA[s.aliquota] ?? CORES_ALIQUOTA[0] }}>
                      {diasEntre(s.de, s.ate) / dias >= 0.07 ? aliqTexto(s.aliquota) : ''}
                    </span>
                  ))}
                  {l.iof && <span title={`O IOF zera em ${formatDate(l.iof)}`} className="absolute -bottom-1 -top-1 w-[2px] bg-amber-500" style={{ left: x(l.iof) }} />}
                </span>
                <span className="text-right tabular-nums text-gray-700">{l.item.pos.aliquota ? formatBRL(l.item.pos.ir + l.item.pos.iof) : 'isento'}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Ampliado>
  );
}

// ------------------------------------------------------------ quando o dinheiro fica livre
export function BlocoLiquidez({ degraus }) {
  const [sob, setSob] = useState(null);
  // o % e a barra sobre o ÚLTIMO degrau: o que vence volta com o rendimento até lá, e sobre o total de hoje passava de 100%
  const total = degraus[degraus.length - 1]?.valor ?? 0;
  return (
    <section className="card flex flex-col overflow-hidden p-5">
      <TituloBloco titulo="Quando o dinheiro fica livre" sub="o que dá para tirar até cada data, somando (o % é do último degrau)" />
      <ul className="min-h-0 flex-1 space-y-1 overflow-auto" onMouseLeave={() => setSob(null)}>
        {degraus.map((d, k) => (
          <li key={d.rotulo} onMouseEnter={() => setSob(k)}
            className={`grid grid-cols-[120px_minmax(0,1fr)_auto_40px] items-center gap-3 rounded-[7px] px-2 py-[7px] transition-[background-color,opacity] duration-150 ${sob === k ? 'bg-gray-100' : 'hover:bg-gray-50'} ${sob !== null && sob !== k ? 'opacity-50' : ''}`}>
            <span className="text-[12.5px] text-gray-800">{d.rotulo}</span>
            <span className="h-2.5 overflow-hidden rounded-full bg-gray-100">
              <span className="block h-full rounded-full transition-[width] duration-300 ease-out" style={{ width: `${total ? Math.min(100, (d.valor / total) * 100) : 0}%`, background: `linear-gradient(90deg, color-mix(in srgb, ${COR_VOLTA} 50%, transparent), ${COR_VOLTA})` }} />
            </span>
            <span className="whitespace-nowrap text-right text-[12.5px] font-medium tabular-nums text-gray-900">{formatBRL(d.valor)}</span>
            <span className="text-right text-[11.5px] tabular-nums text-gray-500">{total ? Math.round((d.valor / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11.5px] text-gray-500">Hoje é o que tem resgate a qualquer hora; o que só sai no vencimento entra no dia dele, pelo líquido. O que reaplica sozinho não fica livre.</p>
    </section>
  );
}

// ------------------------------------------------------------ o dinheiro que entrou e saiu
// AS BARRAS DIVERGENTES do "Saldo do mês" da Visão geral: o que entrou em cada mês PARA CIMA (os aportes) e o que saiu
// PARA BAIXO (os resgates e os vencimentos), com o número em cada uma.
// SÓ OS MESES COM MOVIMENTO (09/11/2026, a opção A do mockup "O dinheiro que entrou e saiu", a pedido: 24 meses, 13
// vazios, e os nomes se sobrepunham): `mesesComMovimento` (lib/patrimonio.js) dá as colunas e, entre dois meses distantes,
// a QUEBRA — o "//" sobre o zero e "N meses / sem nada" na régua, numa vaga de 70% (`PESO_QUEBRA`). A régua é a das
// colunas (o mesmo `flex` e o mesmo vão): o nome curto do mês e o ANO embaixo do primeiro mês de cada ano. A guia do hover
// mora dentro da coluna (as vagas não têm a mesma largura). O BLOCO ESTREITO (a vaga de um mês MEDIDA): abaixo de 34px o
// ano vira "'25" e a quebra só "3m" (o resto no title); abaixo de 24px some o número das barras; abaixo de 19px o mês
// fica na inicial — senão, num card de 376px, o ano e a quebra batiam nos vizinhos.
const PESO_QUEBRA = 0.7;
const VAO = 6; // o `gap-1.5`
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export function EntrouSaiu({ meses, ctrl, onMes }) {
  const balao = useBalao(230, 110);
  const vagas = useMemo(() => mesesComMovimento(meses), [meses]);
  const reguaRef = useRef(null);
  const [larg, setLarg] = useState(0);
  const tem = vagas.length > 0;
  useLayoutEffect(() => {
    const el = reguaRef.current;
    if (!el) return undefined;
    setLarg(el.clientWidth - CALHA_ESQ);
    const ro = new ResizeObserver(() => setLarg(el.clientWidth - CALHA_ESQ));
    ro.observe(el);
    return () => ro.disconnect();
  }, [tem]);
  if (!tem) return <p className="py-6 text-center text-sm text-gray-400">Nenhum aporte nem saída no período.</p>;
  const comMov = vagas.filter((v) => v.tipo === 'mes').map((v) => v.m);
  const vals = comMov.flatMap((m) => [m.aportes / 100, -m.resgates / 100]);
  const hi = Math.max(0, ...vals); const lo = Math.min(0, ...vals);
  const base = escalaLinear(Math.max(hi, -lo, 1), 3);
  const passo = base.marcas[1] ?? base.teto;
  const topo = Math.max(passo, Math.ceil(hi / passo) * passo);
  // O LADO DE BAIXO SÓ COM O QUE A SAÍDA PEDE (18/11/2026, a pedido): com o mesmo passo do de cima, R$ 700 de resgate
  // abriam o eixo até −R$ 50 mil (um terço do bloco vazio). Saída de até meio passo: a barra mais a folga do número
  // embaixo dela (10% do topo), sem marca negativa; maior que isso, o passo inteiro, com as marcas.
  const curta = -lo <= passo / 2;
  const fundo = lo === 0 ? 0 : curta ? -(-lo * 1.15 + topo * 0.1) : -Math.ceil(-lo / passo) * passo;
  const marcas = []; for (let v = curta ? 0 : fundo; v <= topo; v += passo) marcas.push(v);
  const esc = { marcas, fracao: (v) => (v - fundo) / (topo - fundo) };
  const fr = (c) => esc.fracao(c / 100);
  const zero = esc.fracao(0);
  const rot = formatoRotulo(Math.max(topo, -fundo));
  const i = balao.ativo;
  const m = i !== null ? meses[i] : null;
  const peso = (v) => ({ flexGrow: v.tipo === 'quebra' ? PESO_QUEBRA : 1, flexBasis: 0 });
  // a largura de um mês: o que sobra dos vãos, dividido pelos pesos (0 = ainda não medido: o desenho cheio)
  const pesos = vagas.reduce((s, v) => s + (v.tipo === 'quebra' ? PESO_QUEBRA : 1), 0);
  const u = larg > 0 ? (larg - VAO * (vagas.length - 1)) / pesos : Infinity;
  const curto = u < 34;
  const comNumero = u >= 24;
  const inicial = u < 19;
  const numero = comNumero ? 'sm:block' : '';
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 pb-4 pt-4">
        <GradeEsq esc={esc}>
          <div className="pointer-events-none absolute inset-0 flex gap-1.5">
            {vagas.map((v) => {
              if (v.tipo === 'quebra') {
                return (
                  <div key={v.id} className="relative h-full min-w-0" style={peso(v)}>
                    {/* o "//" sobre a linha do zero: o tempo que passou sem nada */}
                    <svg viewBox="0 0 14 12" width="14" height="12" aria-hidden="true" className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 text-gray-400" style={{ bottom: frac(zero) }}>
                      <path d="M1 11L6 1M8 11l5-10" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                    </svg>
                  </div>
                );
              }
              const mm = v.m;
              return (
                <div key={v.id} className="relative h-full min-w-0 transition-opacity duration-100" style={{ ...peso(v), opacity: balao.esmaecido(v.k) ? 0.4 : 1 }}>
                  <div className="relative mx-auto h-full w-full" style={{ maxWidth: LARG_VAGA }}>
                    {mm.aportes > 0 && (
                      <>
                        <div className="absolute left-[19%] right-[19%] rounded-t-[2px] transition-opacity duration-150" style={{ bottom: frac(zero), height: frac(fr(mm.aportes) - zero), background: COR_VOLTA, opacity: ctrl.opSerie('entrou') }} />
                        <span className={`absolute inset-x-[-8px] hidden text-center text-[9px] font-semibold tabular-nums ${numero}`} style={{ bottom: `calc(${fr(mm.aportes) * 100}% + 3px)`, color: COR_ROTULO, opacity: ctrl.opSerie('entrou') < 1 ? 0.3 : 1 }}>{rot(mm.aportes)}</span>
                      </>
                    )}
                    {mm.resgates > 0 && (
                      <>
                        <div className="absolute left-[19%] right-[19%] rounded-b-[2px] transition-opacity duration-150" style={{ top: frac(1 - zero), height: frac(zero - fr(-mm.resgates)), background: COR_SAIU, opacity: ctrl.opSerie('saiu') }} />
                        <span className={`absolute inset-x-[-8px] hidden text-center text-[9px] font-semibold tabular-nums ${numero}`} style={{ top: `calc(${(1 - fr(-mm.resgates)) * 100}% + 3px)`, color: COR_SAIU, opacity: ctrl.opSerie('saiu') < 1 ? 0.3 : 1 }}>−{rot(mm.resgates)}</span>
                      </>
                    )}
                  </div>
                  {i === v.k && <div className={`${CLASSE_GUIA} left-1/2`} />}
                </div>
              );
            })}
          </div>
          <div className="absolute inset-0 flex gap-1.5" onMouseLeave={balao.aoSair}>
            {vagas.map((v) => (v.tipo === 'quebra' ? <div key={v.id} className="min-w-0" style={peso(v)} /> : (
              <button key={v.id} type="button" onMouseMove={balao.aoMover(v.k)} onClick={onMes ? () => onMes(v.m.competencia) : undefined} style={peso(v)}
                aria-label={`${nomeCompetencia(v.m.competencia)}: entrou ${formatBRL(v.m.aportes)}, saiu ${formatBRL(v.m.resgates)}`} className="h-full min-w-0 cursor-default" />
            )))}
          </div>
        </GradeEsq>
      </div>
      {/* a régua: o mesmo arranjo das colunas; o ano embaixo do primeiro mês de cada ano; a quebra diz quantos meses */}
      <div ref={reguaRef} className="flex gap-1.5 pt-1" style={{ paddingLeft: CALHA_ESQ }}>
        {vagas.map((v) => (v.tipo === 'quebra' ? (
          <span key={v.id} className="flex min-w-0 flex-col items-center overflow-visible whitespace-nowrap text-[9.5px] italic leading-[13px] text-gray-400" style={peso(v)}
            title={`${v.vazios} ${v.vazios === 1 ? 'mês' : 'meses'} sem aporte nem saída`}>
            {curto ? <span>{v.vazios}m</span> : <><span>{v.vazios} {v.vazios === 1 ? 'mês' : 'meses'}</span><span>sem nada</span></>}
          </span>
        ) : (
          <span key={v.id} className="flex min-w-0 flex-col items-center whitespace-nowrap leading-[13px]" style={peso(v)}>
            <span className={`text-[10px] transition-colors duration-150 ${i === v.k ? 'font-semibold text-gray-800' : 'text-gray-500'}`}>{(inicial ? (x) => x[0] : (x) => x)(MESES_CURTOS[Number(v.m.competencia.slice(5, 7)) - 1])}</span>
            {v.ano && <span className="text-[10px] font-semibold text-gray-600">{curto ? `’${v.m.competencia.slice(2, 4)}` : v.m.competencia.slice(0, 4)}</span>}
          </span>
        )))}
      </div>
      {m && (
        <BalaoGrafico pos={balao.pos} largura={230} titulo={nomeCompetencia(m.competencia)} itens={[
          { rotulo: 'Entrou', valor: m.aportes ? formatBRL(m.aportes) : '—', cor: COR_VOLTA },
          { rotulo: 'Saiu', valor: m.resgates ? formatBRL(m.resgates) : '—', cor: COR_SAIU },
          { rotulo: 'Aplicado no fim do mês', valor: formatBRL(m.aportado) },
        ]} />
      )}
    </div>
  );
}

// ------------------------------------------------------------ cada investimento
// A TABELA DOS INVESTIMENTOS: o peso na carteira, quanto rendeu, quanto rende por ano (a taxa equivalente) e o próximo
// vencimento. AGRUPADA PELA INSTITUIÇÃO, como a carteira (05/12/2026, a opção A do mockup "Patrimônio · IR, vencimentos e
// cada investimento"): a faixa com a barra da cor e os subtotais, que recolhe animada (`patrimonio_inv_fechadas`; o ⇕ abre
// ou recolhe todas), o investimento recuado, o ↗ da linha que o abre na Renda fixa e o TOTAL preso embaixo. As instituições
// seguem a ordem da carteira; o título da coluna ORDENA os investimentos dentro de cada uma (a 3ª vez volta ao padrão, o
// maior em cima), lembrado em `patrimonio_ordem`. O "Ao ano ≈" da faixa e do Total é a média pelo valor de hoje.
const COLUNAS_TAB = [
  { k: 'nome', rotulo: 'Investimento', v: (l) => l.inv.nome, esq: true },
  { k: 'taxa', rotulo: 'Rende', v: (l) => Number(l.inv.taxa), esq: true },
  { k: 'aplicado', rotulo: 'Aplicado', v: (l) => l.aplicado },
  { k: 'vale', rotulo: 'Vale hoje', v: (l) => l.vale },
  { k: 'rendeu', rotulo: 'Rendeu', v: (l) => l.rendeu },
  { k: 'aoAno', rotulo: 'Ao ano ≈', v: (l) => l.aoAno ?? -1 },
  { k: 'peso', rotulo: 'Peso', v: (l) => l.vale, esq: true },
  { k: 'venc', rotulo: 'Próximo venc.', v: (l) => l.proximoVencimento ?? '9999' },
];
const lerOrdem = () => { try { const o = JSON.parse(lsGet('patrimonio_ordem') ?? 'null'); return o && COLUNAS_TAB.some((c) => c.k === o.k) ? o : null; } catch { return null; } };
const LS_INV_FECHADAS = 'patrimonio_inv_fechadas';
const lerFechadas = () => { try { return new Set(JSON.parse(lsGet(LS_INV_FECHADAS) ?? '[]')); } catch { return new Set(); } };
const somarLinhas = (ls) => {
  const s = ls.reduce((t, l) => ({ aplicado: t.aplicado + l.aplicado, vale: t.vale + l.vale, rendeu: t.rendeu + l.rendeu, peso: t.peso + l.peso }), { aplicado: 0, vale: 0, rendeu: 0, peso: 0 });
  const comAno = ls.filter((l) => l.aoAno !== null && l.aoAno !== undefined);
  const base = comAno.reduce((t, l) => t + l.vale, 0);
  return { ...s, aoAno: base ? comAno.reduce((t, l) => t + l.aoAno * l.vale, 0) / base : null };
};
const Rendeu = ({ v, de }) => (
  <span className="text-right tabular-nums">
    <span className={v < 0 ? 'text-hx-c0393d' : 'text-green-700'}>{v < 0 ? '−' : '+'}{formatBRL(Math.abs(v))}</span>
    <span className="ml-1.5 text-[11.5px] font-normal text-gray-500">{de ? pctTexto(v / de, 1) : ''}</span>
  </span>
);
const Peso = ({ peso, cor }) => (
  <span className="flex items-center gap-2">
    <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-gray-100"><span className="block h-full rounded-full" style={{ width: `${peso * 100}%`, background: cor }} /></span>
    <span className="w-10 text-right text-[11.5px] font-normal tabular-nums text-gray-500">{pctTexto(peso, 1)}</span>
  </span>
);
export function TabelaInvestimentos({ linhas, cores, onInvestimentos, onAbrir }) {
  const [ordem, setOrdemEstado] = useState(lerOrdem);
  const setOrdem = (o) => { setOrdemEstado(o); lsSet('patrimonio_ordem', o ? JSON.stringify(o) : ''); };
  const clicar = (k) => {
    if (!ordem || ordem.k !== k) setOrdem({ k, dir: k === 'nome' || k === 'venc' ? 1 : -1 });
    else if ((ordem.dir === -1) !== (k === 'nome' || k === 'venc')) setOrdem({ k, dir: -ordem.dir });
    else setOrdem(null);
  };
  const [fechadas, setFechadasEstado] = useState(lerFechadas);
  const setFechadas = (n) => { setFechadasEstado(n); lsSet(LS_INV_FECHADAS, JSON.stringify([...n])); };
  const alternar = (id) => { const n = new Set(fechadas); if (n.has(id)) n.delete(id); else n.add(id); setFechadas(n); };
  const caixaRef = useRef(null);

  const grupos = useMemo(() => {
    const col = COLUNAS_TAB.find((c) => c.k === ordem?.k) ?? COLUNAS_TAB[3];
    const dir = ordem ? ordem.dir : -1;
    const ordenadas = [...linhas].sort((a, b) => { const x = col.v(a); const y = col.v(b); return (x < y ? -1 : x > y ? 1 : 0) * dir; });
    // a ordem das instituições é a da carteira (a das cores); a que não tiver cor vai no fim
    const nomes = [...new Set(linhas.map((l) => l.inv.instituicao.trim()))];
    const pos = Object.keys(cores);
    nomes.sort((a, b) => (pos.indexOf(a) < 0 ? 999 : pos.indexOf(a)) - (pos.indexOf(b) < 0 ? 999 : pos.indexOf(b)) || a.localeCompare(b, 'pt-BR'));
    return nomes.map((nome) => {
      const ls = ordenadas.filter((l) => l.inv.instituicao.trim() === nome);
      return { id: `g:${nome}`, nome, linhas: ls, t: somarLinhas(ls) };
    });
  }, [linhas, ordem, cores]);
  const todas = useMemo(() => grupos.flatMap((g) => [{ id: g.id, tipo: 'grupo', g }, ...g.linhas.map((l) => ({ id: `i:${l.inv.id}`, tipo: 'inv', l, pai: g.id }))]), [grupos]);
  const visiveis = useMemo(() => todas.filter((l) => !l.pai || !fechadas.has(l.pai)), [todas, fechadas]);
  const desenhadas = useLinhasAnimadas(todas, visiveis, caixaRef);
  const total = useMemo(() => somarLinhas(linhas), [linhas]);
  const tudoAberto = grupos.length > 0 && grupos.every((g) => !fechadas.has(g.id));

  const exportar = () => exportCsv('cada-investimento', grupos.flatMap((g) => g.linhas), [
    { key: 'inst', label: 'Instituição', map: (l) => l.inv.instituicao },
    { key: 'inv', label: 'Investimento', map: (l) => l.inv.nome },
    { key: 'taxa', label: 'Rende', map: (l) => rotuloTaxa(l.inv.taxa, l.inv.indexador) },
    { key: 'aportes', label: 'Aportes', tipo: 'numero', map: (l) => l.aportes },
    { key: 'aplicado', label: 'Aplicado', tipo: 'dinheiro', map: (l) => l.aplicado / 100 },
    { key: 'vale', label: 'Vale hoje', tipo: 'dinheiro', map: (l) => l.vale / 100 },
    { key: 'rendeu', label: 'Rendeu', tipo: 'dinheiro', map: (l) => l.rendeu / 100 },
    { key: 'ano', label: 'Ao ano ≈ (%)', tipo: 'numero', map: (l) => (l.aoAno === null || l.aoAno === undefined ? '' : Math.round(l.aoAno * 10000) / 100) },
    { key: 'peso', label: 'Peso (%)', tipo: 'numero', map: (l) => Math.round(l.peso * 10000) / 100 },
    { key: 'venc', label: 'Próximo vencimento', tipo: 'data', map: (l) => l.proximoVencimento ?? '' },
  ]);

  // uma TABELA (e não uma grade de divs): a animação de recolher (`useLinhasAnimadas`) anda nos `<tr data-linha>`; a caixa
  // dela é o miolo na altura do conteúdo, nunca a que rola (que tem a altura do bloco)
  const TD = 'px-3';
  const linha = ({ linha: x, estado }) => {
    const attrs = atributosLinha(x.id, estado);
    if (x.tipo === 'grupo') {
      const { g } = x;
      const aberto = !fechadas.has(g.id);
      const cor = cores[g.nome];
      const td = `${TD} h-[40px] border-b border-gray-200 bg-hx-f3f4f6 text-right text-[13px] font-bold tabular-nums text-gray-900`;
      return (
        <tr key={x.id} {...attrs} onClick={() => alternar(g.id)} className="cursor-pointer">
          <td className={`${td} relative !text-left`}>
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-[3px]" style={{ background: cor }} />
            <span className="flex min-w-0 items-center gap-2">
              <Seta aberto={aberto} onClick={(e) => { e.stopPropagation(); alternar(g.id); }} rotulo={aberto ? `Recolher ${g.nome}` : `Abrir ${g.nome}`} />
              <span className="truncate text-[13.5px]">{g.nome}</span>
              <span className="shrink-0 text-[12px] font-normal text-gray-500">{g.linhas.length} {g.linhas.length === 1 ? 'investimento' : 'investimentos'}</span>
            </span>
          </td>
          <td className={td} />
          <td className={td}>{formatBRL(g.t.aplicado)}</td>
          <td className={td}>{formatBRL(g.t.vale)}</td>
          <td className={td}><Rendeu v={g.t.rendeu} de={g.t.aplicado} /></td>
          <td className={td}>{pctTexto(g.t.aoAno, 1)}</td>
          <td className={td}><Peso peso={g.t.peso} cor={cor} /></td>
          <td className={td} /><td className={td} />
        </tr>
      );
    }
    const { l } = x;
    const td = `${TD} h-[38px] border-b border-gray-100 text-right tabular-nums`;
    return (
      <tr key={x.id} {...attrs} className="group/linha text-[12.5px] font-medium text-gray-800 transition-colors hover:bg-gray-50">
        <td className={`${td} !text-left`}>
          <span className="flex min-w-0 items-baseline gap-1.5 pl-[28px]">
            <span className="truncate">{l.inv.nome}</span>
            <span className="shrink-0 text-[12px] font-normal text-gray-500">· {l.aportes} {l.aportes === 1 ? 'aporte' : 'aportes'}</span>
          </span>
        </td>
        <td className={`${td} truncate !text-left font-normal text-gray-600`}>{rotuloTaxa(l.inv.taxa, l.inv.indexador)}</td>
        <td className={td}>{formatBRL(l.aplicado)}</td>
        <td className={td}>{formatBRL(l.vale)}</td>
        <td className={td}><Rendeu v={l.rendeu} de={l.aplicado} /></td>
        <td className={td}>{pctTexto(l.aoAno, 1)}</td>
        <td className={td}><Peso peso={l.peso} cor={cores[l.inv.instituicao.trim()]} /></td>
        <td className={`${td} text-[12px] font-normal text-gray-500`}>
          {l.proximoVencimento ? dataCurta(l.proximoVencimento) : l.inv.resgate === 'diaria' ? 'resgate diário' : '—'}
        </td>
        <td className={`${TD} border-b border-gray-100 !pl-0`}>{onAbrir && <AcaoNaLinha rotulo="Abrir na Renda fixa" onClick={() => onAbrir(l.inv)} />}</td>
      </tr>
    );
  };
  const th = 'sticky top-0 z-10 h-[32px] border-b border-gray-200 bg-hx-f9fafb px-3 text-[10.5px] font-semibold uppercase tracking-wide';
  const tf = 'sticky bottom-0 z-10 h-[42px] border-t border-gray-200 bg-hx-f9fafb px-3 text-right text-[14px] font-bold tabular-nums text-gray-900';

  return (
    <section className="card flex flex-col overflow-hidden p-5">
      <TituloBloco titulo="Cada investimento" sub="pela instituição, como na carteira: o peso, quanto rendeu e quanto rende por ano (a taxa equivalente pela idade do dinheiro)"
        extra={(
          <CaixaIcones>
            <BotaoIcone rotulo={tudoAberto ? 'Recolher tudo' : 'Expandir tudo'} onClick={() => setFechadas(tudoAberto ? new Set(grupos.map((g) => g.id)) : new Set())}>
              <IconExpandirTudo fechar={tudoAberto} />
            </BotaoIcone>
            <BotaoIcone rotulo="Exportar CSV" onClick={exportar}><IcoBaixar /></BotaoIcone>
            {onInvestimentos && <BotaoIcone rotulo="Abrir na Renda fixa" onClick={onInvestimentos}><IcoAbrir /></BotaoIcone>}
          </CaixaIcones>
        )} />
      <div className="mt-1 min-h-0 overflow-auto rounded-[8px] border border-gray-200 [scrollbar-gutter:stable]">
        <div ref={caixaRef}>
          <table className="w-full min-w-[1120px] table-fixed border-separate border-spacing-0">
            <colgroup>
              <col /><col className="w-[124px]" /><col className="w-[120px]" /><col className="w-[124px]" /><col className="w-[156px]" />
              <col className="w-[84px]" /><col className="w-[150px]" /><col className="w-[110px]" /><col className="w-[44px]" />
            </colgroup>
            <thead>
              <tr>
                {COLUNAS_TAB.map((c) => (
                  <th key={c.k} className={`${th} ${c.esq ? 'text-left' : 'text-right'}`}>
                    <button type="button" onClick={() => clicar(c.k)}
                      className={`uppercase tracking-wide transition-colors hover:text-gray-800 ${ordem?.k === c.k ? 'text-gray-800' : 'text-gray-500'}`}>
                      {c.rotulo}{ordem?.k === c.k ? (ordem.dir > 0 ? ' ↑' : ' ↓') : ''}
                    </button>
                  </th>
                ))}
                <th className={th} aria-label="Ações" />
              </tr>
            </thead>
            <tbody>{desenhadas.map(linha)}</tbody>
            <tfoot>
              <tr data-segue="">
                <td className={`${tf} !text-left`}>Total <span className="ml-1 text-[12px] font-medium text-gray-500">{linhas.length} {linhas.length === 1 ? 'investimento' : 'investimentos'}</span></td>
                <td className={tf} />
                <td className={tf}>{formatBRL(total.aplicado)}</td>
                <td className={tf}>{formatBRL(total.vale)}</td>
                <td className={tf}><Rendeu v={total.rendeu} de={total.aplicado} /></td>
                <td className={tf}>{pctTexto(total.aoAno, 1)}</td>
                <td className={tf} /><td className={tf} /><td className={tf} />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </section>
  );
}
