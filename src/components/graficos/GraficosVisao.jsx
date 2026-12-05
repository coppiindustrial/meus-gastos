import { useLayoutEffect, useRef, useState } from 'react';
import BalaoGrafico, { posicaoBalao, useBalao } from './BalaoGrafico.jsx';
import AbasPilula from '../AbasPilula.jsx';
import Variacao from './Variacao.jsx';
import { COR_ENTRADAS, COR_GASTOS } from './Graficos.jsx';
import { CLASSE_GUIA, COR_ROTULO, EIXO, GRADE, ROTULO_EIXO } from '../../lib/coresGrafico.js';
import { escalaLinear } from '../../lib/escala.js';
import { varCor } from '../../lib/varCor.js';
import { brlCurto, formatBRL } from '../../lib/dinheiro.js';
import { competenciaAtual, competenciaCurta, nomeCompetencia } from '../../lib/format.js';
import { variacao } from '../../lib/visaoGeral.js';

// OS GRÁFICOS DA VISÃO GERAL, no chrome do Gestor (os mockups A e B de gráficos): balão que segue o
// cursor, o resto recua quando um item está sob ele, legenda que é controle (`LegendaSeries`), valores
// escritos onde cabem e comparação com o mês anterior e com o mesmo mês do ano anterior.

export const COR_SALDO = varCor('#374151', 'texto');
export const COR_ANTERIOR = varCor('#9ca3af', 'texto');
// O RENDIMENTO (23/11/2026, o mockup "O rendimento nas entradas"): o verde claro em cima das entradas; a linha, tracejada.
export const COR_RENDIMENTO = 'var(--serie-rendimento)';
export const COR_RENDIMENTO_LINHA = 'var(--serie-rendimento-linha)';
// os itens do balão de um mês com rendimento: o total e, havendo os dois, a renda fixa e os proventos
const itensRendimento = (m, rend = m.rendimento) => (rend > 0 ? [
  { rotulo: 'Rendimento', valor: formatBRL(rend), cor: COR_RENDIMENTO },
  ...(m.rendRF && m.rendProv ? [{ rotulo: '· renda fixa', valor: formatBRL(m.rendRF) }, { rotulo: '· proventos', valor: formatBRL(m.rendProv) }] : []),
] : []);
const NOTA_RENDIMENTO = 'O saldo é entradas − gastos: o rendimento fica no investimento';
const pct = (f) => `${f * 100}%`;
const sinal = (v) => (v === null ? '' : `${v > 0 ? '+' : ''}${v}%`);
// NA TELA ESTREITA, UM MÊS A CADA TRÊS, contados do último (04/11/2026, a regra do celular do Gestor): um sim, um não
// ainda dava cerca de 20px por nome, e o `truncate` cortava "abr" em "a…" e "dez" em "d…".
const pulaNoCelular = (i, n) => (n > 6 && (n - 1 - i) % 3 !== 0 ? 'max-sm:invisible' : '');

// ------------------------------------------------------------ o chrome do Gestor

// O EIXO À ESQUERDA, como o "Orçado × confirmado anual" do Dashboard Comercial do Gestor (28/10/2026,
// opção A do mockup): calha de 56px, rótulo a 8px da grade, grade tracejada e o zero cheio. Ela vai a
// DOIS lugares (o padding da caixa e o `left` do miolo) e à régua dos meses — os três andam juntos.
export const CALHA_ESQ = 56;
// `direita`: uma calha à direita (o fim das linhas, `LinhasEntradasGastos`) — a grade para antes dela.
// `rotulo(v)`: o texto de cada marca (padrão: reais curtos; o Patrimônio passa o % do mês).
export function GradeEsq({ esc, direita = 0, rotulo = (v) => brlCurto(v * 100), children }) {
  const topo = (v) => `${100 - esc.fracao(v) * 100}%`;
  return (
    <div className="relative h-full" style={{ paddingLeft: CALHA_ESQ }}>
      <div className="absolute inset-y-0" style={{ left: CALHA_ESQ, right: direita }}>
        {esc.marcas.map((v) => (
          <div key={v} className={`absolute inset-x-0 ${v === 0 ? 'border-t' : 'border-t border-dashed'}`}
            style={{ top: topo(v), borderColor: v === 0 ? EIXO : GRADE }}>
            <span className="absolute -top-[7px] right-full mr-2 whitespace-nowrap text-[10px] tabular-nums" style={{ color: ROTULO_EIXO }}>
              {rotulo(v)}
            </span>
          </div>
        ))}
        {children}
      </div>
    </div>
  );
}

// O número de cada barra vai SEM a unidade (o eixo já diz "R$ 10 mil"), na unidade do topo do eixo — a
// mesma em todas as barras, para "0,6" e "15,2" se lerem na mesma régua. `topo` em reais.
export function formatoRotulo(topo) {
  const fmt = (v, casas) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
  if (topo >= 1e6) return (c) => fmt(c / 1e8, 2);
  if (topo >= 1e3) return (c) => fmt(c / 1e5, 1);
  return (c) => fmt(c / 100, 0);
}

// QUANDO OS DOIS NÚMEROS DE UM MÊS SE TOCARIAM, O DA BARRA MAIS ALTA SOBE (o `posRotulo` do Gestor): o
// `max()` mistura a % da barra com px e resolve no layout, sem medir a caixa.
const AR_ROTULO = 3;
const ALT_ROTULO = 14;
export function posRotulo(fracEste, fracOutro) {
  const base = `calc(${fracEste * 100}% + ${AR_ROTULO}px)`;
  if (fracOutro == null || fracEste < fracOutro) return base;
  return `max(${base}, calc(${fracOutro * 100}% + ${ALT_ROTULO + AR_ROTULO * 2}px))`;
}

// ------------------------------------------------------------ entradas × gastos por mês

// AS BARRAS SOBREPOSTAS do Gestor: entradas é a LARGA e gastos a ESTREITA na frente dela (recuo de 23%
// de cada lado) — o verde que sobra acima do azul é o que sobrou no mês; o azul fura o verde quando o
// gasto passou da entrada. CADA BARRA TEM O SEU NÚMERO no topo (antes era um número só, o dos gastos,
// em cima da barra mais alta — quase sempre a verde, e o "10,5 mil" pousava numa barra de 85 mil).
// Em repouso o gráfico é limpo; no hover, a guia tracejada no mês, os outros meses a 40% e o ponto do saldo.
//
// `meses`: [{ competencia, entradas, gastos, saldo, temDado }]. `anterior`: { competencia → gastos do
// mesmo mês um ano antes } ou null (sem comparação). `ctrl`: o `useDestaqueSeries` da legenda.
// `onMes(comp)`: clicar num mês com dado. O saldo é uma LINHA no mesmo eixo (saldo negativo fica na
// base, com o ponto vermelho, e o valor certo no balão). `rotulosAte`: até quantos meses os números aparecem.
const LARG_VAGA = 46;
const RECUO_GASTOS = 23;
export function ColunasEntradasGastos({ meses, anterior, ctrl, onMes, altura = 230, rotulosAte = 12 }) {
  const balao = useBalao(250, 170);
  const n = meses.length;
  const valores = meses.flatMap((m) => [m.entradas + (m.rendimento ?? 0), m.gastos, m.saldo, anterior?.[m.competencia] ?? 0]);
  const esc = escalaLinear(Math.max(1, ...valores) / 100);
  const fr = (c) => esc.fracao(Math.max(0, c) / 100);
  const x = (i) => ((i + 0.5) / n) * 100;
  const comRotulo = n <= rotulosAte;
  const rot = formatoRotulo(esc.marcas[esc.marcas.length - 1]);
  const ativo = balao.ativo !== null ? meses[balao.ativo] : null;

  // Uma linha por trecho contínuo de meses com dado (o mês vazio interrompe a linha).
  const trechos = (valor) => {
    const out = [];
    let atual = [];
    meses.forEach((m, i) => {
      const v = valor(m);
      if (v === null) { if (atual.length) out.push(atual); atual = []; return; }
      atual.push(`${x(i)},${100 - fr(v) * 100}`);
    });
    if (atual.length) out.push(atual);
    return out;
  };
  const linhaAnterior = anterior ? trechos((m) => anterior[m.competencia] ?? null) : [];
  const linhaSaldo = trechos((m) => (m.temDado ? m.saldo : null));

  const iAtivo = balao.ativo;
  const antesNaSerie = iAtivo > 0 && meses[iAtivo - 1].temDado ? meses[iAtivo - 1] : null;
  const notaAtivo = ativo && [
    antesNaSerie && `Gastos ${sinal(variacao(ativo.gastos, antesNaSerie.gastos))} vs. ${competenciaCurta(antesNaSerie.competencia)}`,
    anterior?.[ativo.competencia] > 0 && `${sinal(variacao(ativo.gastos, anterior[ativo.competencia]))} vs. ${competenciaCurta(`${Number(ativo.competencia.slice(0, 4)) - 1}${ativo.competencia.slice(4)}`)}`,
  ].filter(Boolean).join(' · ');

  // `altura="auto"`: o gráfico ocupa a altura que o bloco do grid da Visão geral tiver.
  const auto = altura === 'auto';
  // A moldura de uma vaga (a coluna do mês e, dentro dela, a caixa de até 46px), repetida nas camadas.
  const vagas = (conteudo, extra = '') => (
    <div className={`absolute inset-0 flex gap-1.5 ${extra}`}>
      {meses.map((m, i) => (
        <div key={m.competencia} className="h-full min-w-0 flex-1 transition-opacity duration-100"
          style={{ opacity: balao.esmaecido(i) ? 0.4 : 1 }}>
          <div className="relative mx-auto h-full w-full" style={{ maxWidth: LARG_VAGA }}>{conteudo(m, i)}</div>
        </div>
      ))}
    </div>
  );
  const rotulo = (frac, outra, texto, serie) => (
    <span className="pointer-events-none absolute inset-x-[-6px] hidden text-center text-[9px] font-semibold tabular-nums transition-opacity duration-150 sm:block"
      style={{ bottom: posRotulo(frac, outra), color: COR_ROTULO, opacity: ctrl.opSerie(serie) < 1 ? 0.3 : 1 }}>{texto}</span>
  );

  return (
    <div className={auto ? 'flex h-full min-h-0 flex-col' : ''}>
      <div style={auto ? undefined : { height: altura }} className={`pt-4 ${auto ? 'min-h-0 flex-1' : ''}`}>
        <GradeEsq esc={esc}>
          {/* Camadas, na ordem do Gestor: barras → linhas → números → guia → ponto → alvos do cursor. */}
          {vagas((m) => (m.temDado ? (
            <>
              <div className={`absolute inset-x-0 bottom-0 transition-opacity duration-150 ${m.rendimento > 0 ? '' : 'rounded-t-[2px]'}`}
                style={{ height: pct(fr(m.entradas)), background: COR_ENTRADAS, opacity: ctrl.opSerie('entradas') }} />
              {/* O RENDIMENTO empilhado em cima das entradas (o verde claro) */}
              {m.rendimento > 0 && (
                <div className="absolute inset-x-0 rounded-t-[2px] transition-opacity duration-150"
                  style={{ bottom: pct(fr(m.entradas)), height: pct(fr(m.entradas + m.rendimento) - fr(m.entradas)), background: COR_RENDIMENTO,
                    boxShadow: `inset 0 1px 0 ${COR_RENDIMENTO_LINHA}`, opacity: ctrl.opSerie('rendimento') }} />
              )}
              <div className="absolute bottom-0 rounded-t-[2px] transition-opacity duration-150"
                style={{ left: `${RECUO_GASTOS}%`, right: `${RECUO_GASTOS}%`, height: pct(fr(m.gastos)), background: COR_GASTOS, opacity: ctrl.opSerie('gastos') }} />
            </>
          ) : <span className="pointer-events-none absolute inset-x-[-12px] bottom-1 hidden text-center text-[9.5px] text-gray-300 sm:block">sem dados</span>))}
          <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {linhaAnterior.map((pts) => (
              <polyline key={`a${pts[0]}`} points={pts.join(' ')} fill="none" stroke={COR_ANTERIOR} strokeWidth="1.5" strokeDasharray="4 3"
                vectorEffect="non-scaling-stroke" style={{ opacity: ctrl.opSerie('anterior'), transition: 'opacity .15s' }} />
            ))}
            {linhaSaldo.map((pts) => (
              <polyline key={`s${pts[0]}`} points={pts.join(' ')} fill="none" stroke={COR_SALDO} strokeWidth="1.75" strokeLinejoin="round"
                vectorEffect="non-scaling-stroke" style={{ opacity: ctrl.opSerie('saldo'), transition: 'opacity .15s' }} />
            ))}
          </svg>
          {/* O ponto do saldo em cada mês (vermelho quando faltou: a linha fica no zero, o balão diz quanto); maior no
              mês sob o cursor. Em HTML, porque o SVG esticado (`preserveAspectRatio="none"`) achataria o círculo. */}
          {meses.map((m, i) => m.temDado && (
            <span key={`p${m.competencia}`} className={`pointer-events-none absolute -translate-x-1/2 translate-y-1/2 rounded-full border-white transition-[opacity,width,height] duration-150 ${
              iAtivo === i ? 'h-[9px] w-[9px] border-2' : 'h-[6px] w-[6px] border'}`}
              style={{ left: `${x(i)}%`, bottom: pct(fr(m.saldo)), background: m.saldo < 0 ? COR_FALTOU : COR_SALDO, opacity: ctrl.opSerie('saldo') }} />
          ))}
          {comRotulo && vagas((m) => m.temDado && (
            <>
              {/* o número de cima é entradas + rendimento (o balão separa) */}
              {m.entradas > 0 && rotulo(fr(m.entradas + (m.rendimento ?? 0)), m.gastos > 0 ? fr(m.gastos) : null, rot(m.entradas + (m.rendimento ?? 0)), 'entradas')}
              {m.gastos > 0 && rotulo(fr(m.gastos), m.entradas > 0 ? fr(m.entradas) : null, rot(m.gastos), 'gastos')}
            </>
          ), 'pointer-events-none')}
          {ativo && <div className={CLASSE_GUIA} style={{ left: `${x(iAtivo)}%` }} />}
          {/* Os alvos do cursor: uma camada só, por cima de tudo, com o `leave` no CONTAINER (indo de um mês ao
              vizinho, o `leave` da coluna chegaria depois do `enter` da outra e o destaque piscaria). */}
          <div className="absolute inset-0 flex gap-1.5" onMouseLeave={balao.aoSair}>
            {meses.map((m, i) => (
              <button key={m.competencia} type="button" onMouseMove={balao.aoMover(i)}
                onClick={() => m.temDado && onMes?.(m.competencia)}
                aria-label={`${nomeCompetencia(m.competencia)}: entradas ${formatBRL(m.entradas)}, gastos ${formatBRL(m.gastos)}`}
                className={`h-full min-w-0 flex-1 ${m.temDado && onMes ? 'cursor-pointer' : 'cursor-default'}`} />
            ))}
          </div>
        </GradeEsq>
      </div>
      <ReguaMeses meses={meses} />
      {ativo && (
        <BalaoGrafico pos={balao.pos} largura={250} titulo={nomeCompetencia(ativo.competencia)}
          itens={ativo.temDado ? [
            { rotulo: 'Entradas', valor: formatBRL(ativo.entradas), cor: COR_ENTRADAS },
            ...itensRendimento(ativo),
            { rotulo: 'Gastos', valor: formatBRL(ativo.gastos), cor: COR_GASTOS },
            { rotulo: 'Saldo', valor: formatBRL(ativo.saldo), cor: COR_SALDO },
            ...(anterior ? [{ rotulo: `Gastos em ${Number(ativo.competencia.slice(0, 4)) - 1}`, valor: formatBRL(anterior[ativo.competencia] ?? 0), cor: COR_ANTERIOR }] : []),
          ] : []}
          nota={ativo.temDado ? [notaAtivo, ativo.rendimento > 0 && NOTA_RENDIMENTO, onMes && 'Clique para ver os lançamentos do mês'].filter(Boolean).join('. ') : 'Nenhum lançamento neste mês.'} />
      )}
    </div>
  );
}

// ------------------------------------------------------------ as outras formas do mês a mês

// A régua dos meses, que as quatro formas dividem: a faixa dos anos do Gestor (`pt-1`, 10px, o mesmo vão
// e a mesma calha das colunas). Com muitos meses (o histórico inteiro na ampliação) ela escreve um a cada
// `passo`, para os rótulos não se atropelarem.
function rotuloMes(m, n) { return n > 12 ? competenciaCurta(m.competencia) : competenciaCurta(m.competencia).slice(0, 3); }
// `ativo`: o mês sob o cursor (o nome dele escurece e ganha peso).
export function ReguaMeses({ meses, direita = 0, ativo = null }) {
  const n = meses.length;
  const passo = n > 24 ? Math.ceil(n / 12) : 1;
  return (
    <div className="flex gap-1.5 pt-1" style={{ paddingLeft: CALHA_ESQ, paddingRight: direita }}>
      {meses.map((m, i) => (
        // `flex justify-center` e sem `truncate`: o nome que passa da coluna sai centrado para os dois lados (as vizinhas,
        // no celular, estão invisíveis), em vez de cortado em "a…".
        <span key={m.competencia} className={`flex min-w-0 flex-1 justify-center whitespace-nowrap text-[10px] transition-colors duration-150 ${
          ativo === i ? 'font-semibold text-gray-800' : 'text-gray-500'} ${pulaNoCelular(i, n)}`}>
          {(n - 1 - i) % passo === 0 ? rotuloMes(m, n) : ''}
        </span>
      ))}
    </div>
  );
}

// LINHAS (mensal ou ACUMULADO): entradas e gastos como curvas com a área clara embaixo, o saldo do mês
// (no mensal) e o ano anterior tracejado. O acumulado soma mês a mês dentro do período: a distância
// entre as duas curvas no fim é o que sobrou no período.
//
// O NÚMERO E O FIM DA LINHA (05/11/2026, opção D do mockup "Entradas × gastos em linhas": a A com o final da B) —
// antes as linhas só desenhavam a forma, e lado a lado com as colunas pareciam vazias:
//   · cada mês com o seu número (sem a unidade, a régua das colunas — `formatoRotulo`), o da série de cima ACIMA do
//     ponto e o da de baixo ABAIXO; o saldo fica só como linha. Até `rotulosAte` meses, e só da tela `sm` para cima;
//   · cada linha TERMINA com o nome e o valor do último mês fechado, numa calha à direita (`CALHA_DIR`, com o fio do
//     ponto ao rótulo; empilhados com folga quando se tocariam) — o ponto desse mês não repete o número;
//   · no ACUMULADO, a CHAVE na calha, entre o final de Entradas e o de Gastos: "sobrou · N%" e o valor;
//   · o MÊS EM ANDAMENTO (o de hoje, que só tem parte do que vai entrar) tracejado e com o ponto vazio — antes a linha
//     despencava em novembro como se o mês tivesse sido ruim.
// Abaixo de 520px de largura (o celular), sem os números e sem a calha: o hover diz tudo.
const CALHA_DIR = 104;
const FOLGA_FIM = 30; // px entre dois rótulos do fim da linha
export function LinhasEntradasGastos({ meses, anterior, ctrl, onMes, acumulado = false, rotulosAte = 12 }) {
  const balao = useBalao(250, 170);
  const caixaRef = useRef(null);
  const [caixa, setCaixa] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = caixaRef.current;
    if (!el) return undefined;
    const medir = () => setCaixa({ w: el.clientWidth, h: el.clientHeight });
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const n = meses.length;
  const hoje = competenciaAtual();
  const acum = (campo) => { let t = 0; return meses.map((m) => (m.temDado ? (t += m[campo]) : null)); };
  const ent = acumulado ? acum('entradas') : meses.map((m) => (m.temDado ? m.entradas : null));
  const gas = acumulado ? acum('gastos') : meses.map((m) => (m.temDado ? m.gastos : null));
  // AS ENTRADAS COM O RENDIMENTO (a tracejada clara acima das entradas), só quando há rendimento no período
  const temRend = meses.some((m) => m.temDado && m.rendimento > 0);
  const rendAc = (() => { let t = 0; return meses.map((m) => (m.temDado ? (t += m.rendimento ?? 0) : null)); })();
  const er = temRend ? ent.map((v, j) => (v === null ? null : v + (acumulado ? (rendAc[j] ?? 0) : (meses[j].rendimento ?? 0)))) : null;
  // o saldo do mês (só no mensal: no acumulado, a distância entre as curvas já é o que sobrou)
  const sal = acumulado ? null : meses.map((m) => (m.temDado ? m.saldo : null));
  let tAnt = 0;
  const ant = anterior ? meses.map((m) => { const v = anterior[m.competencia] ?? 0; tAnt += v; return acumulado ? tAnt : (v || null); }) : null;
  const todos = [...ent, ...(er ?? []), ...gas, ...(sal ?? []), ...(ant ?? [])].filter((v) => v !== null);
  const esc = escalaLinear(Math.max(1, ...todos) / 100);
  const fr = (c) => esc.fracao(Math.max(0, c) / 100);
  const x = (i) => ((i + 0.5) / n) * 100;
  const rot = formatoRotulo(esc.marcas[esc.marcas.length - 1]);

  // O ÚLTIMO MÊS FECHADO (`u`) e o EM ANDAMENTO (`k`, o de hoje com dado, depois de `u`).
  let u = -1;
  let k = -1;
  meses.forEach((m, j) => { if (m.temDado) { if (m.competencia < hoje) u = j; else if (m.competencia === hoje) k = j; } });
  if (u < 0 && k >= 0) { u = k; k = -1; }
  const largo = caixa.w >= 520;
  const direita = largo && u >= 0 ? CALHA_DIR : 0;
  const comRotulo = largo && n <= rotulosAte;

  // Os trechos FECHADOS (o mês em andamento fica de fora: ele vai no tracejado).
  const trechos = (vals) => {
    const out = [];
    let atual = [];
    vals.forEach((v, j) => {
      if (v === null || j === k) { if (atual.length) out.push(atual); atual = []; return; }
      atual.push([x(j), 100 - fr(v) * 100]);
    });
    if (atual.length) out.push(atual);
    return out;
  };
  const linha = (vals, cor, op, { tracejado, area, larg = 2 } = {}) => (
    <g key={cor} style={{ opacity: op, transition: 'opacity .15s' }}>
      {trechos(vals).map((pts) => (
        <g key={`${pts[0]}`}>
          {area && pts.length > 1 && <polygon points={`${pts[0][0]},100 ${pts.map((p) => p.join(',')).join(' ')} ${pts[pts.length - 1][0]},100`} fill={cor} fillOpacity=".1" />}
          <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={cor} strokeWidth={larg} strokeLinejoin="round"
            strokeDasharray={tracejado ? '4 3' : undefined} vectorEffect="non-scaling-stroke" />
        </g>
      ))}
      {/* o mês em andamento: do último fechado até ele, tracejado */}
      {k >= 0 && u >= 0 && vals[u] !== null && vals[k] !== null && !tracejado && (
        <line x1={x(u)} y1={100 - fr(vals[u]) * 100} x2={x(k)} y2={100 - fr(vals[k]) * 100} stroke={cor} strokeWidth={larg}
          strokeDasharray="3 4" strokeOpacity=".7" vectorEffect="non-scaling-stroke" />
      )}
    </g>
  );
  const i = balao.ativo;
  const m = i !== null ? meses[i] : null;
  // o último mês sob o cursor: os véus ficam nele ao sair (só apagam)
  const ultimoRef = useRef(0);
  if (i !== null) ultimoRef.current = i;
  const ultimoMes = Math.min(ultimoRef.current, n - 1);
  const ponto = (vals, cor, chave) => (i !== null && vals?.[i] !== null && vals?.[i] !== undefined && ctrl.opSerie(chave) === 1 ? (
    <span key={chave} className="pointer-events-none absolute h-[9px] w-[9px] -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white"
      style={{ left: `${x(i)}%`, bottom: pct(fr(vals[i])), background: cor }} />
  ) : null);
  // os pontos fixos: o do último fechado (cheio) e o do mês em andamento (vazio)
  const marcos = (vals, cor, chave) => [u, k].filter((j) => j >= 0 && vals?.[j] !== null && vals?.[j] !== undefined).map((j) => (
    <span key={`${chave}${j}`} className="pointer-events-none absolute -translate-x-1/2 translate-y-1/2 rounded-full transition-opacity duration-150"
      style={{ left: `${x(j)}%`, bottom: pct(fr(vals[j])), width: 8, height: 8, opacity: ctrl.opSerie(chave),
        ...(j === k ? { border: `1.5px solid ${cor}`, background: 'rgb(var(--tf-white, 255 255 255))' } : { background: cor, boxShadow: '0 0 0 1.5px rgb(var(--tf-white, 255 255 255))' }) }} />
  ));

  // O NÚMERO DE CADA MÊS: a série de cima acima do ponto, a de baixo abaixo (o último fechado não: está no fim).
  const numeros = comRotulo && ent.map((e, j) => {
    const g = gas[j];
    if (e === null || g === null || j === u || j === k) return null;
    const entCima = e >= g;
    const estilo = (v, cima) => (cima
      ? { left: `${x(j)}%`, bottom: `calc(${fr(v) * 100}% + 5px)` }
      : { left: `${x(j)}%`, top: `calc(${(1 - fr(v)) * 100}% + 5px)` });
    const classe = 'pointer-events-none absolute -translate-x-1/2 whitespace-nowrap text-[9.5px] font-semibold tabular-nums transition-opacity duration-150 [paint-order:stroke] [-webkit-text-stroke:3px_rgb(var(--tf-white,255_255_255))]';
    return (
      <span key={`n${j}`}>
        {e > 0 && <span className={classe} style={{ ...estilo(e, entCima), color: COR_ENTRADAS, opacity: ctrl.opSerie('entradas') < 1 ? 0.25 : 1 }}>{rot(e)}</span>}
        {g > 0 && <span className={classe} style={{ ...estilo(g, !entCima), color: COR_GASTOS, opacity: ctrl.opSerie('gastos') < 1 ? 0.25 : 1 }}>{rot(g)}</span>}
      </span>
    );
  });

  // O FIM DA LINHA: o nome e o valor do último mês fechado de cada série, empilhados com folga.
  const curto = (c) => brlCurto(c).replace('R$ ', '');
  const mesU = u >= 0 ? competenciaCurta(meses[u].competencia).slice(0, 3) : '';
  const fins = u >= 0 && direita ? [
    { chave: 'entradas', rotulo: acumulado ? `Entradas até ${mesU}` : `Entradas · ${mesU}`, v: ent[u], cor: COR_ENTRADAS },
    // o rendimento: o rótulo fica na altura da tracejada, e o número é só o rendimento
    ...(er && er[u] !== null && er[u] > ent[u] ? [{ chave: 'rendimento', rotulo: acumulado ? `+ rendimento até ${mesU}` : `+ rendimento · ${mesU}`, v: er[u] - ent[u], pos: er[u], cor: COR_RENDIMENTO_LINHA }] : []),
    { chave: 'gastos', rotulo: acumulado ? `Gastos até ${mesU}` : `Gastos · ${mesU}`, v: gas[u], cor: COR_GASTOS },
    ...(sal ? [{ chave: 'saldo', rotulo: `Saldo · ${mesU}`, v: sal[u], cor: COR_SALDO }] : []),
  ].filter((f) => f.v !== null) : [];
  const hIn = Math.max(1, caixa.h - 16); // a caixa do gráfico (o `pt-4` fica de fora)
  const wIn = Math.max(1, caixa.w - CALHA_ESQ - direita);
  fins.forEach((f) => { f.yPonto = (1 - fr(f.pos ?? f.v)) * hIn; f.y = f.yPonto; });
  const ordem = [...fins].sort((a, b) => a.y - b.y);
  ordem.forEach((f, j) => { if (j && f.y - ordem[j - 1].y < FOLGA_FIM) f.y = ordem[j - 1].y + FOLGA_FIM; });
  const sobra = ordem.length ? ordem[ordem.length - 1].y - (hIn - 6) : 0;
  if (sobra > 0) ordem.forEach((f) => { f.y -= sobra; });
  const distU = u >= 0 ? wIn * (1 - (u + 0.5) / n) : 0;

  // A CHAVE DO ACUMULADO: entre as curvas, no último mês fechado.
  const chave = acumulado && largo && u >= 0 && ent[u] !== null && gas[u] !== null && ent[u] > gas[u] ? {
    sobrou: ent[u] - gas[u], pct: Math.round(((ent[u] - gas[u]) / ent[u]) * 100),
  } : null;
  const fimEnt = fins.find((f) => f.chave === 'entradas');
  const fimGas = fins.find((f) => f.chave === 'gastos');
  // O HOVER NO FIM DA LINHA (05/11/2026, a pedido): o rótulo ganha o fundo, a série ACENDE (as outras recuam, como na
  // legenda), o fio vai cheio e o mês do rótulo ganha a guia, o ponto e o balão. Na chave do acumulado, as duas séries
  // ficam e o colchete escurece.
  const [fimSob, setFimSob] = useState(null);
  const sobreFim = (chaveFim) => ({
    onMouseEnter: (e) => { setFimSob(chaveFim); if (chaveFim !== 'sobrou') ctrl.setHover(chaveFim); balao.aoMover(u)(e); },
    onMouseMove: (e) => balao.aoMover(u)(e),
    onMouseLeave: () => { setFimSob(null); ctrl.setHover(null); balao.aoSair(); },
  });
  const ROTULO_FIM = 'pointer-events-auto absolute -translate-y-1/2 cursor-default whitespace-nowrap rounded-[5px] px-1.5 py-0.5 leading-tight transition-[opacity,background-color,box-shadow] duration-150';

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={caixaRef} className="min-h-0 flex-1 pt-4">
        <GradeEsq esc={esc} direita={direita}>
          <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {ant && linha(ant, COR_ANTERIOR, ctrl.opSerie('anterior'), { tracejado: true, larg: 1.5 })}
            {/* o rendimento: no acumulado, a faixa entre as entradas e as entradas com ele; nos dois, a tracejada */}
            {er && acumulado && trechos(er).map((pts, t) => {
              const base = trechos(ent)[t] ?? [];
              return pts.length > 1 && base.length === pts.length ? (
                <polygon key={`r${pts[0]}`} points={[...pts, ...[...base].reverse()].map((p) => p.join(',')).join(' ')} fill={COR_RENDIMENTO}
                  fillOpacity=".55" style={{ opacity: ctrl.opSerie('rendimento'), transition: 'opacity .15s' }} />
              ) : null;
            })}
            {er && linha(er, COR_RENDIMENTO_LINHA, ctrl.opSerie('rendimento'), { tracejado: true, larg: 1.75 })}
            {linha(ent, COR_ENTRADAS, ctrl.opSerie('entradas'), { area: true })}
            {linha(gas, COR_GASTOS, ctrl.opSerie('gastos'), { area: true })}
            {sal && linha(sal, COR_SALDO, ctrl.opSerie('saldo'), { larg: 1.5 })}
          </svg>
          {k >= 0 && largo && (
            <span className="pointer-events-none absolute bottom-[4px] -translate-x-1/2 whitespace-nowrap text-[9.5px] italic text-gray-400" style={{ left: `${x(k)}%` }}>em andamento</span>
          )}
          {marcos(ent, COR_ENTRADAS, 'entradas')}{marcos(gas, COR_GASTOS, 'gastos')}{sal && marcos(sal, COR_SALDO, 'saldo')}
          {numeros}
          {/* o fim de cada linha, na calha da direita: o fio do ponto ao rótulo e o rótulo */}
          {fins.length > 0 && (
            <div className="pointer-events-none absolute inset-y-0 left-full" style={{ width: direita }}>
              <svg className="absolute inset-0 overflow-visible" width={direita} height={hIn} aria-hidden="true">
                {fins.map((f) => (
                  <line key={f.chave} x1={-distU + 5} y1={f.yPonto} x2={8} y2={f.y} stroke={f.cor} strokeWidth={fimSob === f.chave ? 1.5 : 1}
                    style={{ opacity: ctrl.opSerie(f.chave) * (fimSob === f.chave ? 1 : 0.45), transition: 'opacity .15s' }} />
                ))}
              </svg>
              {fins.map((f) => (
                <div key={f.chave} {...sobreFim(f.chave)} className={`${ROTULO_FIM} left-[6px] ${fimSob === f.chave ? 'bg-gray-100' : ''}`}
                  style={{ top: f.y, opacity: ctrl.opSerie(f.chave) < 1 ? 0.3 : 1, boxShadow: fimSob === f.chave ? `inset 2px 0 0 ${f.cor}` : undefined }}>
                  <div className={`text-[10px] transition-colors duration-150 ${fimSob === f.chave ? 'text-gray-600' : 'text-gray-400'}`}>{f.rotulo}</div>
                  <div className="text-[12.5px] font-bold tabular-nums" style={{ color: f.cor }}>{curto(f.v)}</div>
                </div>
              ))}
              {/* A CHAVE do acumulado, NA CALHA, entre os dois finais (à esquerda das curvas ela encostava nos números de
                  julho e agosto): o colchete liga Entradas a Gastos, e no meio quanto sobrou. */}
              {chave && fimEnt && fimGas && fimGas.y - fimEnt.y >= 2 * FOLGA_FIM + 4 && (
                <>
                  <div className={`absolute left-[12px] w-[5px] border-y border-l transition-colors duration-150 ${fimSob === 'sobrou' ? 'border-gray-700' : 'border-gray-400'}`}
                    style={{ top: fimEnt.y + 17, height: fimGas.y - fimEnt.y - 34 }} />
                  <div {...sobreFim('sobrou')} className={`${ROTULO_FIM} left-[16px] ${fimSob === 'sobrou' ? 'bg-gray-100' : ''}`}
                    style={{ top: (fimEnt.y + fimGas.y) / 2 }}>
                    <div className="text-[10px] text-gray-500">sobrou · <b className="font-semibold text-gray-700">{chave.pct}%</b></div>
                    <div className="text-[12.5px] font-bold tabular-nums text-gray-800">{curto(chave.sobrou)}</div>
                  </div>
                </>
              )}
            </div>
          )}
          {/* O MÊS SOB O CURSOR EM DESTAQUE (05/11/2026, a pedido: a área do gráfico ficava parada, só a guia andava): a
              faixa clara do mês e o RESTO DO GRÁFICO ESMAECIDO — o "outros meses a 40%" das colunas, aqui por duas véus na
              cor do cartão, à esquerda e à direita do mês. Eles DESLIZAM de um mês ao outro (largura e posição animadas) e
              ficam montados ao sair, só apagando, para a volta não nascer do canto. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 transition-[width,opacity] duration-200 ease-out"
            style={{ width: `${(ultimoMes / n) * 100}%`, opacity: i !== null ? 0.6 : 0, background: 'rgb(var(--tf-white, 255 255 255))' }} />
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 transition-[left,opacity] duration-200 ease-out"
            style={{ left: `${((ultimoMes + 1) / n) * 100}%`, opacity: i !== null ? 0.6 : 0, background: 'rgb(var(--tf-white, 255 255 255))' }} />
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 rounded-[3px] transition-[left,opacity] duration-200 ease-out"
            style={{ left: `${(ultimoMes / n) * 100}%`, width: `${100 / n}%`, opacity: i !== null ? 1 : 0, background: 'rgba(127, 127, 127, .07)' }} />
          {i !== null && <div className={CLASSE_GUIA} style={{ left: `${x(i)}%` }} />}
          {ponto(ent, COR_ENTRADAS, 'entradas')}{ponto(gas, COR_GASTOS, 'gastos')}{sal && ponto(sal, COR_SALDO, 'saldo')}
          {/* o número do mês sob o cursor, por cima do véu (o último fechado não tem: está no fim da linha) */}
          {i !== null && i !== u && i !== k && comRotulo && numeros[i]}
          <div className="absolute inset-0 flex gap-1.5" onMouseLeave={balao.aoSair}>
            {meses.map((mm, j) => (
              <button key={mm.competencia} type="button" onMouseMove={balao.aoMover(j)} onClick={() => mm.temDado && onMes?.(mm.competencia)}
                aria-label={nomeCompetencia(mm.competencia)}
                className={`h-full min-w-0 flex-1 ${mm.temDado && onMes ? 'cursor-pointer' : 'cursor-default'}`} />
            ))}
          </div>
        </GradeEsq>
      </div>
      <ReguaMeses meses={meses} direita={direita} ativo={i} />
      {m && (
        <BalaoGrafico pos={balao.pos} largura={250} titulo={`${nomeCompetencia(m.competencia)}${acumulado ? ' · acumulado' : ''}${i === k ? ' · em andamento' : ''}`}
          itens={m.temDado ? [
            { rotulo: 'Entradas', valor: formatBRL(ent[i]), cor: COR_ENTRADAS },
            ...(er ? itensRendimento(acumulado ? {} : m, er[i] - ent[i]) : []),
            { rotulo: 'Gastos', valor: formatBRL(gas[i]), cor: COR_GASTOS },
            { rotulo: acumulado ? 'Sobrou até aqui' : 'Saldo', valor: formatBRL(ent[i] - gas[i]), cor: COR_SALDO },
            ...(ant ? [{ rotulo: `Gastos ${acumulado ? 'até aqui ' : ''}um ano antes`, valor: formatBRL(ant[i] ?? 0), cor: COR_ANTERIOR }] : []),
          ] : []}
          nota={m.temDado ? [i === k && 'O mês ainda não fechou.', er && er[i] > ent[i] && `${NOTA_RENDIMENTO}.`, onMes && 'Clique para ver os lançamentos do mês'].filter(Boolean).join(' ') || undefined : 'Nenhum lançamento neste mês.'} />
      )}
    </div>
  );
}

// O SALDO DO MÊS, NUM BLOCO PRÓPRIO (29/10/2026, opção A do mockup "o saldo num bloco próprio"): antes era a
// linha branca por cima das colunas e uma das formas do "Entradas × gastos". Barras DIVERGENTES a partir do zero —
// para cima quando sobrou, para baixo quando faltou — com o número em cada uma, e a linha do ACUMULADO no período
// por cima, no mesmo eixo (ela termina dizendo quanto sobrou até ali). A calha, as vagas e a régua são as MESMAS
// das colunas (`GradeEsq`, `gap-1.5`, `ReguaMeses`): com o bloco logo abaixo e da mesma largura, cada mês fica
// exatamente embaixo do seu. `ctrl`: o `useDestaqueSeries` da legenda do bloco ('sobrou', 'faltou', 'acumulado').
// O SOBROU tem cor própria (02/11/2026): com o verde das entradas, o saldo se lia como entrada.
export const COR_SOBROU = 'var(--serie-sobrou)';
export const COR_FALTOU = varCor('#e5484d', 'fundo');
export function SaldoDoMes({ meses, ctrl, onMes, rotulosAte = 12 }) {
  const balao = useBalao(250, 150);
  const n = meses.length;
  let soma = 0;
  const acum = meses.map((m) => (m.temDado ? (soma += m.saldo) : null));
  // A escala vai do mais negativo ao mais positivo (saldo e acumulado), em passos redondos, sempre com o zero.
  const vals = [...meses.filter((m) => m.temDado).map((m) => m.saldo), ...acum.filter((v) => v !== null)].map((c) => c / 100);
  const hi = Math.max(0, ...vals);
  const lo = Math.min(0, ...vals);
  const base = escalaLinear(Math.max(hi, -lo, 1));
  const passo = base.marcas[1] ?? base.teto;
  const topo = Math.max(passo, Math.ceil(hi / passo) * passo);
  const fundo = -Math.ceil(-lo / passo) * passo;
  const marcas = [];
  for (let v = fundo; v <= topo; v += passo) marcas.push(v);
  const esc = { marcas, fracao: (v) => (v - fundo) / (topo - fundo) };
  const fr = (c) => esc.fracao(c / 100);
  const zero = esc.fracao(0);
  const x = (i) => ((i + 0.5) / n) * 100;
  const comRotulo = n <= rotulosAte;
  const rot = formatoRotulo(Math.max(topo, -fundo));
  const i = balao.ativo;
  const m = i !== null ? meses[i] : null;

  const trechos = [];
  let atual = [];
  acum.forEach((v, k) => {
    if (v === null) { if (atual.length) trechos.push(atual); atual = []; return; }
    atual.push(`${x(k)},${100 - fr(v) * 100}`);
  });
  if (atual.length) trechos.push(atual);
  const kFim = acum.map((v, k) => (v === null ? -1 : k)).filter((k) => k >= 0).pop();
  // O RÓTULO DO FIM DA LINHA ("R$ X no período") vai à direita do ponto; com o ponto na metade direita ele passava da borda
  // do bloco e era cortado (05/12/2026, a pedido: "algo escondido ao lado do 287,5"). Aí ele fica À ESQUERDA, por cima da
  // linha se ela chega subindo (o caminho dela fica embaixo) e por baixo se chega descendo.
  const fimDentro = kFim !== undefined && x(kFim) > 55;
  const fimSobe = kFim !== undefined && (kFim === 0 || acum[kFim - 1] === null || acum[kFim] >= acum[kFim - 1]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 pb-4 pt-4">
        <GradeEsq esc={esc}>
          <div className="pointer-events-none absolute inset-0 flex gap-1.5">
            {meses.map((mm, k) => {
              const pos = mm.saldo >= 0;
              const h = Math.abs(fr(mm.saldo) - zero) * 100;
              const serie = pos ? 'sobrou' : 'faltou';
              return (
                <div key={mm.competencia} className="h-full min-w-0 flex-1 transition-opacity duration-100" style={{ opacity: balao.esmaecido(k) ? 0.4 : 1 }}>
                  <div className="relative mx-auto h-full w-full" style={{ maxWidth: LARG_VAGA }}>
                    {mm.temDado && mm.saldo !== 0 && (
                      <div className={`absolute left-[19%] right-[19%] transition-opacity duration-150 ${pos ? 'rounded-t-[2px]' : 'rounded-b-[2px]'}`}
                        style={{ ...(pos ? { bottom: pct(zero) } : { top: pct(1 - zero) }), height: `${h}%`, background: pos ? COR_SOBROU : COR_FALTOU, opacity: ctrl.opSerie(serie) }} />
                    )}
                    {comRotulo && mm.temDado && mm.saldo !== 0 && (
                      <span className={`absolute inset-x-[-8px] hidden text-center text-[9px] font-semibold tabular-nums sm:block ${pos ? '' : 'text-hx-c0393d'}`}
                        style={{ ...(pos ? { bottom: `calc(${fr(mm.saldo) * 100}% + 3px)`, color: COR_ROTULO } : { top: `calc(${(1 - fr(mm.saldo)) * 100}% + 3px)` }), opacity: ctrl.opSerie(serie) < 1 ? 0.3 : 1 }}>
                        {pos ? '' : '−'}{rot(Math.abs(mm.saldo))}
                      </span>
                    )}
                    {!mm.temDado && <span className="absolute inset-x-[-12px] hidden text-center text-[9.5px] text-gray-300 sm:block" style={{ top: `calc(${(1 - zero) * 100}% + 4px)` }}>sem dados</span>}
                  </div>
                </div>
              );
            })}
          </div>
          <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {trechos.map((pts) => (
              <polyline key={pts[0]} points={pts.join(' ')} fill="none" stroke={COR_SALDO} strokeWidth="2" strokeLinejoin="round"
                vectorEffect="non-scaling-stroke" style={{ opacity: ctrl.opSerie('acumulado'), transition: 'opacity .15s' }} />
            ))}
          </svg>
          {kFim !== undefined && ctrl.opSerie('acumulado') === 1 && (
            <>
              <span className="pointer-events-none absolute h-[8px] w-[8px] -translate-x-1/2 translate-y-1/2 rounded-full" style={{ left: `${x(kFim)}%`, bottom: pct(fr(acum[kFim])), background: COR_SALDO }} />
              <span className={`pointer-events-none absolute hidden whitespace-nowrap text-[10.5px] font-semibold tabular-nums sm:block ${
                fimDentro ? `-translate-x-full ${fimSobe ? '-translate-y-[6px]' : 'translate-y-[calc(100%+6px)]'}` : 'ml-2 translate-y-1/2'}`}
                style={{ left: fimDentro ? `calc(${x(kFim)}% - 4px)` : `${x(kFim)}%`, bottom: pct(fr(acum[kFim])), color: COR_SALDO }}>{brlCurto(acum[kFim])} no período</span>
            </>
          )}
          {m && <div className={CLASSE_GUIA} style={{ left: `${x(i)}%` }} />}
          {m?.temDado && ctrl.opSerie('acumulado') === 1 && (
            <span className="pointer-events-none absolute h-[9px] w-[9px] -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white"
              style={{ left: `${x(i)}%`, bottom: pct(fr(acum[i])), background: COR_SALDO }} />
          )}
          <div className="absolute inset-0 flex gap-1.5" onMouseLeave={balao.aoSair}>
            {meses.map((mm, k) => (
              <button key={mm.competencia} type="button" onMouseMove={balao.aoMover(k)} onClick={() => mm.temDado && onMes?.(mm.competencia)}
                aria-label={`${nomeCompetencia(mm.competencia)}: saldo ${formatBRL(mm.saldo)}`}
                className={`h-full min-w-0 flex-1 ${mm.temDado && onMes ? 'cursor-pointer' : 'cursor-default'}`} />
            ))}
          </div>
        </GradeEsq>
      </div>
      <ReguaMeses meses={meses} />
      {m && (
        <BalaoGrafico pos={balao.pos} largura={250} titulo={nomeCompetencia(m.competencia)}
          itens={m.temDado ? [
            { rotulo: 'Entradas', valor: formatBRL(m.entradas), cor: COR_ENTRADAS },
            { rotulo: 'Gastos', valor: formatBRL(m.gastos), cor: COR_GASTOS },
            { rotulo: m.saldo >= 0 ? 'Sobrou no mês' : 'Faltou no mês', valor: formatBRL(Math.abs(m.saldo)), cor: m.saldo >= 0 ? COR_SOBROU : COR_FALTOU },
            { rotulo: 'Acumulado até aqui', valor: formatBRL(acum[i]), cor: COR_SALDO },
          ] : []}
          nota={m.temDado ? [m.entradas ? `${Math.round((m.saldo / m.entradas) * 100)}% das entradas` : 'Sem entradas no mês', onMes && 'Clique para ver os lançamentos do mês'].filter(Boolean).join('. ') : 'Nenhum lançamento neste mês.'} />
      )}
    </div>
  );
}

// ------------------------------------------------------------ rosca (gastos por origem)

// A ROSCA COM UMA COR POR ORIGEM (a opção A do mockup): azul, laranja e violeta, com um respiro entre as
// fatias. Passar o mouse numa fatia (ou na linha da legenda) a destaca e o CENTRO passa a contar aquela
// origem — sem balão por cima do gráfico. Clicar filtra a tela pela origem.
//
// `itens`: [{ key, rotulo, valor, antes? }] (`antes`: o mesmo período um ano antes, para a variação).
// `marcadas`: as origens do filtro.
export const CORES_ORIGEM = { cartao: 'var(--origem-cartao)', fixo: 'var(--origem-fixo)', manual: 'var(--origem-manual)' };
const corOrigem = (k) => CORES_ORIGEM[k] ?? COR_GASTOS;

// O DESENHO QUE CABE NO BLOCO (ele se redimensiona no grid): a rosca ao lado da legenda ou em cima dela, e a
// legenda completa (nome, valor, %, variação) ou compacta (uma linha só). Fica o arranjo com a MAIOR rosca, com
// um bônus para a legenda completa; abaixo de ROSCA_MIN o texto do centro não cabe e o bloco passa a rolar.
const ROSCA_MAX = 176;
const ROSCA_MIN = 104;
// altura MEDIDA de cada linha da legenda (com o vão entre elas) e a largura mínima que ela pede
const LEG = { completa: { alt: 53, larg: 200 }, compacta: { alt: 28, larg: 130 } };
const VAO_LADO = 20;
const VAO_CIMA = 8;

function arranjoRosca(w, h, n) {
  if (!w || !h) return { lado: true, D: ROSCA_MAX, compacta: false };
  const opcoes = [];
  for (const compacta of [false, true]) {
    const leg = LEG[compacta ? 'compacta' : 'completa'];
    const altLeg = leg.alt * n;
    if (h >= altLeg) opcoes.push({ lado: true, compacta, D: Math.min(ROSCA_MAX, h, w - leg.larg - VAO_LADO) });
    opcoes.push({ lado: false, compacta, D: Math.min(ROSCA_MAX, w, h - altLeg - VAO_CIMA) });
  }
  const nota = (o) => o.D + (o.compacta ? 0 : 28) + (o.lado ? 4 : 0);
  const melhor = opcoes.filter((o) => o.D >= ROSCA_MIN).sort((a, b) => nota(b) - nota(a))[0];
  return melhor ?? { lado: false, compacta: true, D: ROSCA_MIN };
}

// O tamanho útil da caixa que contém o gráfico (o pai: o miolo do bloco, sem o padding).
function useCaixaDoPai(ref) {
  const [t, setT] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const pai = ref.current?.parentElement;
    if (!pai) return undefined;
    const ro = new ResizeObserver(([e]) => {
      const w = Math.floor(e.contentRect.width);
      const h = Math.floor(e.contentRect.height);
      setT((x) => (x.w === w && x.h === h ? x : { w, h }));
    });
    ro.observe(pai);
    return () => ro.disconnect();
  }, [ref]);
  return t;
}

// AS FATIAS DE DENTRO (03/11/2026, a pedido): um item pode trazer `partes` ([{ key, rotulo, valor }] — os cartões
// dentro de "Cartão (faturas)"). O arco dele se divide em TONS da mesma cor (um por parte, do maior ao menor) e a
// legenda completa ganha uma linha por parte, com o valor e quanto ela é DO ITEM ("65% do cartão"); o cursor numa
// parte faz o centro contá-la (o % ali é do total, como o das origens).
const TONS_PARTE = [1, 0.62, 0.4, 0.26];
// UMA FATIA DA ROSCA COMO ARCO PREENCHIDO (05/12/2026, a pedido: "a borda não parece nítida, como se tivesse uma falha"):
// antes era um círculo com `stroke-dasharray`, e o Chrome serrilha o traço tracejado na escala de 125% do Windows (a borda
// de dentro saía em degraus). O preenchimento tem a suavização de sempre. `ini` e `len` no comprimento da volta (C), `larg`
// = a espessura do anel; a volta inteira são dois anéis com `evenodd`.
function arcoDaRosca(cx, cy, R, larg, ini, len, C) {
  const ro = R + larg / 2; const ri = R - larg / 2;
  const a0 = (ini / C) * 2 * Math.PI - Math.PI / 2;
  const span = (len / C) * 2 * Math.PI;
  const p = (r, a) => `${(cx + r * Math.cos(a)).toFixed(3)} ${(cy + r * Math.sin(a)).toFixed(3)}`;
  if (span >= 2 * Math.PI - 1e-4) {
    const anel = (r) => `M ${p(r, 0)} A ${r} ${r} 0 1 1 ${p(r, Math.PI)} A ${r} ${r} 0 1 1 ${p(r, 0)} Z`;
    return `${anel(ro)} ${anel(ri)}`;
  }
  const a1 = a0 + span; const grande = span > Math.PI ? 1 : 0;
  return `M ${p(ro, a0)} A ${ro} ${ro} 0 ${grande} 1 ${p(ro, a1)} L ${p(ri, a1)} A ${ri} ${ri} 0 ${grande} 0 ${p(ri, a0)} Z`;
}
const ALT_PARTE = 21; // a linha de uma parte na legenda completa (para o arranjo)
export function RoscaOrigem({ itens, marcadas = [], onClicar, rotulo = 'Gastos por origem', dica = 'Clique para filtrar a tela por esta origem' }) {
  const [ativo, setAtivo] = useState(null);
  const [parteAtiva, setParteAtiva] = useState(null);
  const raizRef = useRef(null);
  const caixa = useCaixaDoPai(raizRef);
  const nPartes = itens.reduce((s, it) => s + (it.partes?.length ?? 0), 0);
  const { lado, D, compacta } = arranjoRosca(caixa.w, caixa.h, itens.length + (nPartes * ALT_PARTE) / LEG.completa.alt);
  const total = itens.reduce((s, it) => s + it.valor, 0);
  const R = 66;
  const C = 2 * Math.PI * R;
  const comValor = itens.filter((x) => x.valor > 0).length;
  const pctDe = (v) => (total ? Math.round((v / total) * 100) : 0);
  const parte = parteAtiva && itens.flatMap((it) => (it.partes ?? []).map((p, i) => ({ ...p, item: it, i }))).find((p) => p.key === parteAtiva);
  const sel = parte ? { rotulo: parte.rotulo, valor: parte.valor } : itens.find((it) => it.key === ativo);
  const apagado = (k) => (ativo !== null && ativo !== k) || (ativo === null && marcadas.length > 0 && !marcadas.includes(k));
  const entrar = (k, p = null) => { setAtivo(k); setParteAtiva(p); };
  // a cor do item (o Patrimônio passa a de cada instituição); sem ela, a da origem
  const corItem = (it) => it.cor ?? corOrigem(it.key);
  // Rosca pequena: o texto do centro cresce no desenho (viewBox) para continuar legível na tela.
  const esc = Math.max(1, (ROSCA_MAX / D) * 0.8);
  const y = (d) => 88 + d * esc;
  const fs = (px) => ({ fontSize: px * esc });
  const larguraLegenda = lado ? caixa.w - D - VAO_LADO : caixa.w;
  let acumulado = 0;
  return (
    <div ref={raizRef} className={`flex min-h-full items-center ${lado ? 'flex-row' : 'flex-col justify-center'}`} style={{ gap: lado ? VAO_LADO : VAO_CIMA }}
      onMouseLeave={() => entrar(null)}>
      <svg width={D} height={D} viewBox="0 0 176 176" className="shrink-0 overflow-visible" role="img" aria-label={rotulo}>
        {total > 0 && itens.map((it) => {
          const frac = it.valor / total;
          const inicio = acumulado;
          acumulado += frac;
          if (!it.valor) return null;
          const fim = (comValor > 1 ? 3 : 0);
          // com partes, o arco do item vira um arco por parte (o mesmo tom de cor, cada vez mais claro)
          const pedacos = it.partes?.length > 1
            ? (() => { let a = inicio; return it.partes.map((p, i) => { const f = p.valor / total; const s = { key: p.key, ini: a, frac: f, tom: TONS_PARTE[Math.min(i, TONS_PARTE.length - 1)], ultimo: i === it.partes.length - 1 }; a += f; return s; }); })()
            : [{ key: null, ini: inicio, frac, tom: 1, ultimo: true }];
          return pedacos.map((s) => {
            const len = Math.max(0, s.frac * C - (s.ultimo ? fim : 1.5));
            if (len <= 0) return null;
            const forte = ativo === it.key && (!parteAtiva || parteAtiva === s.key || !s.key);
            const d = arcoDaRosca(88, 88, R, forte ? 27 : 21, s.ini * C, len, C);
            return (
              // o `d` também no style: assim o arco engrossa animado (a transição de `d` do CSS)
              <path key={`${it.key}:${s.key ?? ''}`} d={d} fill={corItem(it)} fillRule="evenodd"
                className="cursor-pointer transition-[opacity,d] duration-200 ease-out" style={{ d: `path("${d}")`, opacity: (apagado(it.key) || (parteAtiva && s.key && parteAtiva !== s.key) ? 0.3 : 1) * s.tom }}
                onMouseEnter={() => entrar(it.key, s.key)} onClick={() => onClicar?.(it.key)} />
            );
          });
        })}
        {total === 0 && <circle r={R} cx="88" cy="88" fill="none" stroke={varCor('#f3f4f6', 'fundo')} strokeWidth="21" />}
        {/* O CENTRO CONTA a fatia sob o cursor; sem cursor, o total. */}
        <text x="88" y={y(sel ? -14 : -8)} textAnchor="middle" className="fill-gray-500" style={fs(11)}>{sel ? sel.rotulo.replace(/ \(.*\)$/, '') : 'Total'}</text>
        {sel ? (
          <>
            <text x="88" y={y(8)} textAnchor="middle" className="fill-gray-900 font-bold" style={fs(19)}>{pctDe(sel.valor)}%</text>
            <text x="88" y={y(25)} textAnchor="middle" className="fill-gray-600" style={fs(11)}>{brlCurto(sel.valor)}</text>
          </>
        ) : (
          <text x="88" y={y(10)} textAnchor="middle" className="fill-gray-900 font-bold" style={fs(14)}>{brlCurto(total)}</text>
        )}
      </svg>
      <ul className={`min-w-0 ${lado ? 'flex-1' : 'w-full'} ${compacta ? 'space-y-0.5' : 'space-y-1'}`}>
        {itens.map((it) => {
          const v = it.antes ? variacao(it.valor, it.antes) : null;
          // COMPACTA: uma linha (cor, nome, valor quando há lugar, %); a variação fica no título.
          if (compacta) {
            return (
              <li key={it.key}>
                <button type="button" onClick={() => onClicar?.(it.key)} onMouseEnter={() => entrar(it.key)} onFocus={() => entrar(it.key)}
                  title={onClicar ? `${it.rotulo}: ${formatBRL(it.valor)} · ${dica.toLowerCase()}` : `${it.rotulo}: ${formatBRL(it.valor)}`}
                  className={`flex h-[26px] w-full items-center gap-2 rounded-[6px] px-2 text-left transition-[background-color,opacity] duration-150 ${
                    ativo === it.key ? 'bg-gray-100' : 'hover:bg-gray-50'} ${apagado(it.key) ? 'opacity-50' : ''} ${marcadas.includes(it.key) ? 'ring-1 ring-inset ring-gray-300' : ''}`}>
                  <span className="h-3.5 w-1 shrink-0 rounded-full" style={{ background: corItem(it) }} />
                  <span className="min-w-0 flex-1 truncate text-[12px] text-gray-800">{it.rotulo}</span>
                  {larguraLegenda >= 250 && <span className="whitespace-nowrap text-[11.5px] tabular-nums text-gray-500">{brlCurto(it.valor)}</span>}
                  <b className="w-9 shrink-0 text-right text-[12px] font-semibold tabular-nums text-gray-900">{pctDe(it.valor)}%</b>
                </button>
              </li>
            );
          }
          return (
            <li key={it.key}>
              <button type="button" onClick={() => onClicar?.(it.key)} onMouseEnter={() => entrar(it.key)} onFocus={() => entrar(it.key)}
                title={onClicar ? dica : undefined}
                className={`grid w-full grid-cols-[4px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-[8px] px-2.5 py-[7px] text-left transition-[background-color,opacity] duration-150 ${
                  ativo === it.key ? 'bg-gray-100' : 'hover:bg-gray-50'} ${apagado(it.key) ? 'opacity-50' : ''} ${marcadas.includes(it.key) ? 'ring-1 ring-inset ring-gray-300' : ''}`}>
                <span className="h-[30px] w-1 rounded-full" style={{ background: corItem(it) }} />
                <span className="min-w-0">
                  <span className="block truncate text-[12.5px] text-gray-800">{it.rotulo}</span>
                  <span className="block text-[11.5px] tabular-nums text-gray-500">{formatBRL(it.valor)}</span>
                </span>
                <span className="flex flex-col items-end gap-[3px]">
                  <b className="text-[13px] font-semibold tabular-nums text-gray-900">{pctDe(it.valor)}%</b>
                  <Variacao v={v} sobeBom={false} titulo="Contra o mesmo período do ano anterior" />
                </span>
              </button>
              {it.partes?.length > 1 && (
                <ul className="mb-0.5 ml-[18px] mt-px">
                  {it.partes.map((p, i) => (
                    <li key={p.key}>
                      <button type="button" onClick={() => onClicar?.(it.key)} onMouseEnter={() => entrar(it.key, p.key)} onFocus={() => entrar(it.key, p.key)}
                        title={`${p.rotulo}: ${formatBRL(p.valor)} · ${pctDe(p.valor)}% de todos os gastos`}
                        className={`grid h-[21px] w-full grid-cols-[8px_minmax(0,1fr)_auto_38px] items-center gap-2 rounded-[6px] px-2 text-left text-[11.5px] transition-[background-color,opacity] duration-150 ${
                          parteAtiva === p.key ? 'bg-gray-100' : 'hover:bg-gray-50'} ${apagado(it.key) || (parteAtiva && parteAtiva !== p.key) ? 'opacity-50' : ''}`}>
                        <span className="h-2 w-2 rounded-[2px]" style={{ background: corItem(it), opacity: TONS_PARTE[Math.min(i, TONS_PARTE.length - 1)] }} />
                        <span className="truncate text-gray-700">{p.rotulo}</span>
                        <span className="tabular-nums text-gray-500">{larguraLegenda >= 250 ? formatBRL(p.valor) : brlCurto(p.valor)}</span>
                        <span className="text-right tabular-nums text-gray-600" title="a parte dele nos gastos de cartão">{it.valor ? Math.round((p.valor / it.valor) * 100) : 0}%</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ------------------------------------------------------------ barras por grupo (e categorias)

// A curva miúda dos meses de um grupo (a coluna "tendência"). O último ponto tem a bolinha.
// NAVEGÁVEL (06/11/2026, a pedido: a curva era um desenho parado): com `meses` (as competências de cada valor), o
// cursor ao longo dela leva a GUIA tracejada e a BOLINHA ao mês mais perto, o trecho depois dele esmaece e o balão diz
// o mês, o valor e a variação sobre o mês de antes. A caixa de alvo é mais alta que o desenho (a linha da lista tem
// 30px e a curva 20). `onFoco(true | false)`: a linha que contém a curva esconde o balão dela enquanto a curva fala
// (o movimento sobre a curva não chega à linha — `stopPropagation`).
export function MiniCurva({ valores, cor, largura = 74, altura = 22, meses, nome, formatar = formatBRL, onFoco }) {
  const [sob, setSob] = useState(null); // { i, pos }
  if (valores.length < 2) return <span style={{ width: largura }} />;
  const n = valores.length;
  const max = Math.max(1, ...valores);
  const min = Math.min(...valores);
  const x = (i) => 2 + (i / (n - 1)) * (largura - 4);
  const y = (v) => altura - 3 - ((v - min) / (max - min || 1)) * (altura - 7);
  const pts = valores.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const navegavel = Array.isArray(meses) && meses.length === n;
  const mover = (e) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - 2) / Math.max(1, r.width - 4)) * (n - 1))));
    setSob({ i, pos: posicaoBalao(e, 230, 110) });
    onFoco?.(true);
  };
  const sair = () => { setSob(null); onFoco?.(false); };
  const i = sob?.i ?? null;
  const v = i !== null ? variacao(valores[i], i > 0 ? valores[i - 1] : 0) : null;
  const desenho = (
    <svg width={largura} height={altura} viewBox={`0 0 ${largura} ${altura}`} className="block overflow-visible" aria-hidden="true">
      <polygon points={`${x(0)},${altura} ${pts} ${x(n - 1)},${altura}`} fill={cor} fillOpacity=".14" />
      <polyline points={pts} fill="none" stroke={cor} strokeWidth="1.6" strokeLinejoin="round" />
      {/* depois do mês sob o cursor, um véu na cor do fundo: o que vem antes fica em primeiro plano */}
      {i !== null && i < n - 1 && (
        <rect x={x(i)} y={-2} width={largura - x(i) + 2} height={altura + 2} fill="rgb(var(--tf-white, 255 255 255))" fillOpacity=".55" />
      )}
      {i !== null && <line x1={x(i)} x2={x(i)} y1={-2} y2={altura} stroke={cor} strokeOpacity=".55" strokeDasharray="2 2" />}
      {i === null
        ? <circle cx={x(n - 1)} cy={y(valores[n - 1])} r="2.5" fill={cor} />
        : <circle cx={x(i)} cy={y(valores[i])} r="3.2" fill={cor} stroke="rgb(var(--tf-white, 255 255 255))" strokeWidth="1.5" />}
    </svg>
  );
  if (!navegavel) return desenho;
  return (
    <span className="-my-[5px] block cursor-crosshair py-[5px]" style={{ width: largura }} onMouseMove={mover} onMouseLeave={sair}>
      {desenho}
      {i !== null && (
        <BalaoGrafico pos={sob.pos} largura={230} titulo={`${nome ? `${nome} · ` : ''}${nomeCompetencia(meses[i]).toLowerCase()}`}
          itens={[{ rotulo: 'No mês', valor: formatar(valores[i]), cor }]}
          nota={[
            i > 0 && (v !== null ? `${v > 0 ? '+' : ''}${v}% sobre ${competenciaCurta(meses[i - 1])}` : `nada em ${competenciaCurta(meses[i - 1])}`),
            valores[i] === max && max > 0 && 'o maior do período',
          ].filter(Boolean).join(' · ') || undefined} />
      )}
    </span>
  );
}

// A largura de um elemento, medida (as colunas de tendência e variação só entram quando cabem).
function useLargura(ref) {
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

// AS BARRAS POR GRUPO (a opção A do mockup): a barra na COR DO GRUPO, o valor, o %, a curva dos meses e
// a variação contra o mesmo período do ano anterior. O hover acende a linha e o balão lista as maiores
// categorias; clicar num grupo ABRE as categorias dele (com "‹ Todos os grupos" para voltar);
// "Categorias" lista as maiores de todos.
//
// QUANTAS LINHAS: as que CABEM no bloco (medido — o bloco se redimensiona no grid). Se tudo cabe, tudo
// aparece; se não, a última vaga vira um RESUMO quieto do resto ("+ 3 grupos menores · R$ … · 4%", com
// o balão listando quem são), e a lista inteira fica no AMPLIAR (`onAmpliar`, o `AmpliadoGrupos`).
//
// `grupos`: o `gruposPorMes`. `comps`: os meses do período (a curva). `anterior`: Map de "g:<id>" e
// "c:<grupo>:<categoria>" → total um ano antes (sem ele, não há a coluna da variação).
const MAX_CATEGORIAS = 12;
const ALT_LINHA = 35; // a altura de uma linha antes da primeira medida

// Quantas linhas cabem na caixa que rola o bloco (o pai): a altura dela menos o padding, o cabeçalho e uma
// folga, dividida pela altura MEDIDA de uma linha.
function useLinhasQueCabem(caixaRef, cabecalhoRef) {
  const [cabem, setCabem] = useState(Infinity);
  useLayoutEffect(() => {
    const caixa = caixaRef.current?.parentElement;
    if (!caixa) return undefined;
    const medir = () => {
      const cs = getComputedStyle(caixa);
      const util = caixa.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
        - (cabecalhoRef.current?.getBoundingClientRect().height ?? 40) - 8;
      const linha = caixaRef.current.querySelector('li')?.getBoundingClientRect().height || ALT_LINHA;
      const n = Math.max(3, Math.floor(util / (linha + 2)));
      setCabem((x) => (x === n ? x : n));
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(caixa);
    return () => ro.disconnect();
  }, [caixaRef, cabecalhoRef]);
  return cabem;
}

const IconAmpliarBloco = () => (
  <svg viewBox="0 0 24 24" className="h-[15px] w-[15px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
  </svg>
);

// Dentro de um grupo, o VOLTAR é um botão de verdade (borda, seta, hover) e o grupo aberto vem com a bolinha da
// cor dele — antes era um texto cinza de 10,5px que se confundia com o título. Também no ampliado.
export function VoltarGrupos({ grupo, onVoltar }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <button type="button" onClick={onVoltar}
        className="inline-flex h-[26px] shrink-0 items-center gap-1 rounded-[6px] border border-gray-200 bg-white pl-1.5 pr-2.5 text-[12px] font-medium text-gray-700 shadow-sm transition-colors hover:border-gray-300 hover:bg-gray-50 hover:text-gray-900 active:bg-gray-100">
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6" /></svg>
        Todos os grupos
      </button>
      <span className="text-gray-300" aria-hidden="true">/</span>
      <span className="inline-flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-gray-800">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: grupo.cor }} />
        <span className="truncate">{grupo.nome}</span>
      </span>
    </div>
  );
}

export function BarrasGrupos({ grupos, total, meses, comps = [], anterior = null, onAmpliar }) {
  const balao = useBalao(250, 170);
  const [naCurva, setNaCurva] = useState(false); // o cursor na curva: o balão é o dela
  const caixaRef = useRef(null);
  const cabecalhoRef = useRef(null);
  const largura = useLargura(caixaRef);
  const [modo, setModo] = useState('grupos');
  const [aberto, setAberto] = useState(null);
  const cabem = useLinhasQueCabem(caixaRef, cabecalhoRef);
  const grupo = grupos.find((g) => g.id === aberto);
  let lista;
  if (grupo) lista = grupo.categorias.map((c) => ({ ...c, chave: `c:${grupo.id}:${c.id}`, cor: grupo.cor, grupo }));
  else if (modo === 'categorias') {
    lista = grupos.flatMap((g) => g.categorias.map((c) => ({ ...c, id: `${g.id}:${c.id}`, chave: `c:${g.id}:${c.id}`, cor: g.cor, grupo: g })))
      .sort((a, b) => b.total - a.total).slice(0, MAX_CATEGORIAS);
  } else lista = grupos.map((g) => ({ ...g, chave: `g:${g.id}` }));
  const sobra = lista.length > cabem;
  const itens = sobra ? lista.slice(0, cabem - 1) : lista;
  const resto = sobra ? lista.slice(cabem - 1) : [];
  const somaResto = resto.reduce((s2, x) => s2 + x.total, 0);
  const nomeResto = grupo || modo === 'categorias' ? ['categoria menor', 'categorias menores'] : ['grupo menor', 'grupos menores'];
  const max = Math.max(1, ...lista.map((it) => it.total));
  const ativo = itens.find((it) => it.id === balao.ativo);
  const comTendencia = largura >= 640 && comps.length > 1;
  const comVariacao = largura >= 560 && !!anterior;
  // O valor com LARGURA FIXA: com `auto`, cada linha (um grid só dela) media o próprio número, e a barra das
  // linhas de R$ 5 dígitos terminava antes da das outras.
  const colunas = `minmax(0,11rem) 1fr 6.5rem 2.6rem${comTendencia ? ' 74px' : ''}${comVariacao ? ' 4.2rem' : ''}`;

  let nota;
  if (balao.ativo === 'resto') nota = onAmpliar ? 'Clique para ampliar e ver a lista inteira.' : undefined;
  else if (ativo) {
    const parte = `${total ? Math.round((ativo.total / total) * 100) : 0}% dos gastos · média ${formatBRL(ativo.media)}/mês`;
    const v = anterior?.get(ativo.chave) ? variacao(ativo.total, anterior.get(ativo.chave)) : null;
    const vs = v === null ? '' : ` · ${v > 0 ? '+' : ''}${v}% sobre o ano anterior`;
    nota = ativo.categorias ? `${parte}${vs}. Clique para abrir as categorias.` : `${parte}${vs} · ${ativo.qtd} lançamento(s).`;
  }

  return (
    <div ref={caixaRef}>
      <div ref={cabecalhoRef} className="mb-2 flex items-center gap-2">
        {grupo ? <VoltarGrupos grupo={grupo} onVoltar={() => setAberto(null)} /> : (
          <h2 className="m-0 flex-1 text-[10.5px] font-bold uppercase tracking-[0.06em] text-gray-500">Gastos por grupo</h2>
        )}
        {(comTendencia || comVariacao) && (
          <span className="hidden text-[11px] text-gray-400 sm:inline">{[comTendencia && 'tendência', comVariacao && 'vs. ano anterior'].filter(Boolean).join(' · ')}</span>
        )}
        <AbasPilula abas={[{ key: 'grupos', label: 'Grupos' }, { key: 'categorias', label: 'Categorias' }]} valor={modo}
          onChange={(m) => { setModo(m); setAberto(null); }} variante="claro" altura={30} folga={2} />
        {onAmpliar && (
          <button type="button" onClick={onAmpliar} title="Ampliar: a lista inteira"
            className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800">
            <IconAmpliarBloco />
          </button>
        )}
      </div>
      {itens.length === 0 ? <p className="py-6 text-center text-sm text-gray-400">Nenhum gasto no período.</p> : (
        <ul className="space-y-0.5" onMouseLeave={balao.aoSair}>
          {itens.map((it) => {
            const v = anterior?.get(it.chave) ? variacao(it.total, anterior.get(it.chave)) : null;
            return (
              <li key={it.id}>
                <button type="button" onMouseMove={balao.aoMover(it.id)}
                  onClick={() => { if (it.categorias) setAberto(it.id); }}
                  style={{ gridTemplateColumns: colunas }}
                  className={`grid w-full items-center gap-3 rounded-[7px] px-2 py-[6px] text-left transition-[background-color,opacity] duration-150 ${
                    balao.ativo === it.id ? 'bg-gray-100' : 'hover:bg-gray-50'} ${balao.esmaecido(it.id) ? 'opacity-50' : ''} ${it.categorias ? 'cursor-pointer' : 'cursor-default'}`}>
                  <span className="flex min-w-0 items-center gap-2 text-[12.5px] text-gray-800">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: it.cor }} />
                    <span className="truncate">{it.nome}</span>
                  </span>
                  {/* A barra na COR DO GRUPO, num degradê que nasce mais claro (a cor identifica; o
                      comprimento é o valor). */}
                  <span className="h-2.5 overflow-hidden rounded-full bg-gray-100">
                    <span className="block h-full rounded-full transition-[width] duration-300 ease-out"
                      style={{ width: pct(it.total / max), background: `linear-gradient(90deg, color-mix(in srgb, ${it.cor} 50%, transparent), ${it.cor})` }} />
                  </span>
                  <span className="whitespace-nowrap text-right text-[12.5px] font-medium tabular-nums text-gray-900">{formatBRL(it.total)}</span>
                  <span className="text-right text-[11.5px] tabular-nums text-gray-500">{total ? Math.round((it.total / total) * 100) : 0}%</span>
                  {comTendencia && <MiniCurva valores={comps.map((c) => it.meses?.[c] ?? 0)} cor={it.cor} meses={comps} nome={it.nome} onFoco={setNaCurva} />}
                  {comVariacao && <span className="flex justify-end"><Variacao v={v} sobeBom={false} titulo="Contra o mesmo período do ano anterior" /></span>}
                </button>
              </li>
            );
          })}
          {/* O RESUMO DO RESTO: uma linha quieta, no mesmo desenho das outras (barra cinza, sem curva). O
              balão diz quem são; clicar amplia. */}
          {resto.length > 0 && (
            <li>
              <button type="button" onMouseMove={balao.aoMover('resto')} onClick={onAmpliar}
                style={{ gridTemplateColumns: colunas }}
                className={`grid w-full items-center gap-3 rounded-[7px] px-2 py-[6px] text-left transition-[background-color,opacity] duration-150 ${
                  balao.ativo === 'resto' ? 'bg-gray-100' : 'hover:bg-gray-50'} ${balao.esmaecido('resto') ? 'opacity-50' : ''} ${onAmpliar ? 'cursor-pointer' : 'cursor-default'}`}>
                <span className="flex min-w-0 items-center gap-2 text-[12.5px] text-gray-500">
                  <span className="h-2 w-2 shrink-0 rounded-full border border-gray-400" />
                  <span className="truncate">+ {resto.length} {resto.length === 1 ? nomeResto[0] : nomeResto[1]}</span>
                </span>
                <span className="h-2.5 overflow-hidden rounded-full bg-gray-100">
                  <span className="block h-full rounded-full bg-gray-300" style={{ width: pct(Math.min(1, somaResto / max)) }} />
                </span>
                <span className="whitespace-nowrap text-right text-[12.5px] tabular-nums text-gray-600">{formatBRL(somaResto)}</span>
                <span className="text-right text-[11.5px] tabular-nums text-gray-500">{total ? Math.round((somaResto / total) * 100) : 0}%</span>
                {comTendencia && <span />}
                {comVariacao && <span />}
              </button>
            </li>
          )}
        </ul>
      )}
      {balao.ativo === 'resto' && resto.length > 0 && (
        <BalaoGrafico pos={balao.pos} largura={250} titulo={`${resto.length} ${nomeResto[1]} · ${meses}`}
          itens={[...resto.slice(0, 5).map((x) => ({ rotulo: x.nome, valor: formatBRL(x.total), cor: x.cor })),
            ...(resto.length > 5 ? [{ rotulo: `+ ${resto.length - 5} outros`, valor: formatBRL(resto.slice(5).reduce((s2, x) => s2 + x.total, 0)) }] : [])]}
          nota={nota} />
      )}
      {ativo && !naCurva && (
        <BalaoGrafico pos={balao.pos} largura={250} titulo={`${ativo.grupo && !grupo ? `${ativo.grupo.nome} · ` : ''}${ativo.nome} · ${meses}`}
          itens={ativo.categorias
            ? [...ativo.categorias.slice(0, 3).map((c) => ({ rotulo: c.nome, valor: formatBRL(c.total) })),
              ...(ativo.categorias.length > 3 ? [{ rotulo: `+ ${ativo.categorias.length - 3} categorias`, valor: formatBRL(ativo.categorias.slice(3).reduce((s, c) => s + c.total, 0)) }] : [])]
            : [{ rotulo: 'Gastos', valor: formatBRL(ativo.total), cor: ativo.cor }]}
          nota={nota} />
      )}
    </div>
  );
}

// ------------------------------------------------------------ gastos por origem, mês a mês

// GASTOS POR ORIGEM, MÊS A MÊS (03/11/2026, opção A do mockup "Visão geral · novos gráficos"): colunas EMPILHADAS — o
// cartão embaixo, os fixos e os avulsos em cima, com 2px entre as partes — e o total no topo. A calha, as vagas e a
// régua são as do "Saldo do mês" (o bloco fica logo abaixo dele): cada mês embaixo do seu. A LEGENDA ISOLA: fixar uma
// origem (o clique do `LegendaSeries`) desenha só as fixadas, NA ESCALA DELAS — os R$ 2 mil dos fixos sumiam perto dos
// R$ 15 mil do cartão. `meses`: o `porMes` do `resumoPeriodo` (cartao, fixo, manual). `ctrl`: o `useDestaqueSeries` do bloco.
export const ORIGENS_MES = [['cartao', 'Cartão (faturas)'], ['fixo', 'Gastos fixos'], ['manual', 'Avulsos']];
export function OrigemPorMes({ meses, ctrl, onMes, rotulosAte = 12 }) {
  const balao = useBalao(250, 150);
  const n = meses.length;
  const vis = ORIGENS_MES.filter(([k]) => !ctrl.fixas.length || ctrl.fixas.includes(k));
  const soma = (m) => vis.reduce((s, [k]) => s + (m[k] ?? 0), 0);
  const esc = escalaLinear(Math.max(1, ...meses.map(soma)) / 100);
  const fr = (c) => esc.fracao(c / 100);
  const rot = formatoRotulo(esc.teto);
  const comRotulo = n <= rotulosAte;
  const i = balao.ativo;
  const m = i !== null ? meses[i] : null;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 pb-1 pt-4">
        <GradeEsq esc={esc}>
          <div className="pointer-events-none absolute inset-0 flex gap-1.5">
            {meses.map((mm, k) => {
              let topo = 0;
              const partes = vis.map(([key]) => {
                const h = fr(mm[key] ?? 0) * 100;
                const p = { key, h, base: topo };
                topo += h;
                return p;
              }).filter((p) => p.h > 0);
              const total = soma(mm);
              return (
                <div key={mm.competencia} className="h-full min-w-0 flex-1 transition-opacity duration-100" style={{ opacity: balao.esmaecido(k) ? 0.4 : 1 }}>
                  <div className="relative mx-auto h-full w-full" style={{ maxWidth: LARG_VAGA }}>
                    {partes.map((p, j) => (
                      <div key={p.key} className={`absolute left-[19%] right-[19%] transition-opacity duration-150 ${j === partes.length - 1 ? 'rounded-t-[2px]' : ''}`}
                        style={{ bottom: j ? `calc(${p.base}% + 2px)` : 0, height: j ? `max(0px, calc(${p.h}% - 2px))` : `${p.h}%`, background: CORES_ORIGEM[p.key], opacity: ctrl.opSerie(p.key) }} />
                    ))}
                    {comRotulo && total > 0 && (
                      <span className="absolute inset-x-[-8px] hidden text-center text-[9px] font-semibold tabular-nums sm:block"
                        style={{ bottom: `calc(${topo}% + 3px)`, color: COR_ROTULO }}>{rot(total)}</span>
                    )}
                    {!mm.temDado && <span className="absolute inset-x-[-12px] bottom-1 hidden text-center text-[9.5px] text-gray-300 sm:block">sem dados</span>}
                  </div>
                </div>
              );
            })}
          </div>
          {m && <div className={CLASSE_GUIA} style={{ left: `${((i + 0.5) / n) * 100}%` }} />}
          <div className="absolute inset-0 flex gap-1.5" onMouseLeave={balao.aoSair}>
            {meses.map((mm, k) => (
              <button key={mm.competencia} type="button" onMouseMove={balao.aoMover(k)} onClick={() => mm.temDado && onMes?.(mm.competencia)}
                aria-label={`${nomeCompetencia(mm.competencia)}: ${ORIGENS_MES.map(([key, r]) => `${r} ${formatBRL(mm[key] ?? 0)}`).join(', ')}`}
                className={`h-full min-w-0 flex-1 ${mm.temDado && onMes ? 'cursor-pointer' : 'cursor-default'}`} />
            ))}
          </div>
        </GradeEsq>
      </div>
      <ReguaMeses meses={meses} />
      {m && (
        <BalaoGrafico pos={balao.pos} largura={250} titulo={nomeCompetencia(m.competencia)}
          itens={m.temDado ? [
            ...ORIGENS_MES.map(([k, r]) => ({ rotulo: r, valor: formatBRL(m[k] ?? 0), cor: CORES_ORIGEM[k] })),
            { rotulo: 'Total dos gastos', valor: formatBRL(ORIGENS_MES.reduce((s, [k]) => s + (m[k] ?? 0), 0)) },
          ] : []}
          nota={m.temDado ? [m.gastos ? `${Math.round(((m.cartao ?? 0) / m.gastos) * 100)}% no cartão` : null, onMes && 'Clique para ver os lançamentos do mês'].filter(Boolean).join('. ') : 'Nenhum lançamento neste mês.'} />
      )}
    </div>
  );
}

// ------------------------------------------------------------ já comprometido

// JÁ COMPROMETIDO (03/11/2026, opção C do mockup, em BARRAS DEITADAS a pedido): uma linha por mês daqui para a frente
// (`jaComprometido`). A barra = os gastos FIXOS (cheio, a cor dos fixos) + as PARCELAS que vêm (hachuradas, como nos
// Cartões), e no fim o total e quanto ele é da média; a linha tracejada de cima a baixo é a MÉDIA DOS GASTOS por mês
// (o normal, `media`) — o que falta até ela é a folga que o mês ainda tem. `ctrl`: 'fixos', 'categorias', 'parcelas', 'media'.
// AS CATEGORIAS FIXAS (16/11/2026, migration 033): depois dos fixos, o que as categorias marcadas como gasto fixo levam no
// mês (o previsto, sem a parte que já está nas parcelas), na cor dos fixos mais clara; o balão diz quais.
export const COR_CATS_FIXAS = 'color-mix(in srgb, var(--origem-fixo) 45%, transparent)';
export const HACHURA_PARCELAS = 'repeating-linear-gradient(135deg, color-mix(in srgb, var(--serie-gastos) 38%, transparent) 0 3px, transparent 3px 6px)';
const ROT_MES = 46;
const VALOR_MES = 104;
export function JaComprometido({ meses, media, ctrl }) {
  const balao = useBalao(250, 150);
  const max = Math.max(1, media ?? 0, ...meses.map((m) => m.total)) * 1.04;
  const fr = (c) => c / max;
  // a coluna das barras: entre o rótulo do mês e o valor (os dois com `gap-2`)
  const naBarra = (f) => `calc(${ROT_MES + 8}px + (100% - ${ROT_MES + VALOR_MES + 16}px) * ${f})`;
  const i = balao.ativo;
  const m = i !== null ? meses[i] : null;
  const pctMedia = (c) => (media ? `${Math.round((c / media) * 100)}%` : '');
  return (
    // o rótulo da média vai NUMA FAIXA ACIMA das linhas (`pt-5`), à esquerda da tracejada: ao lado dela, ele caía em
    // cima do valor da primeira linha
    // AS LINHAS ENCOLHEM ATÉ CABER (`flex-1` com piso de 16px e 2px entre elas): na altura padrão do bloco os 11 meses
    // pediam rolagem
    <div className="relative flex h-full min-h-0 flex-col gap-0.5 pt-5" onMouseLeave={balao.aoSair}>
      {media > 0 && (
        <div className="pointer-events-none absolute bottom-0 top-0 border-l-[1.5px] border-dashed transition-opacity duration-150"
          style={{ left: naBarra(fr(media)), borderColor: COR_ANTERIOR, opacity: ctrl.opSerie('media') }}>
          <span className="absolute right-full top-0 mr-1.5 whitespace-nowrap text-[10px]" style={{ color: ROTULO_EIXO }}>média dos gastos {brlCurto(media)}</span>
        </div>
      )}
      {meses.map((mm, k) => (
        <div key={mm.competencia} onMouseMove={balao.aoMover(k)}
          className="grid min-h-[16px] flex-1 cursor-default items-center gap-2 transition-opacity duration-100"
          style={{ gridTemplateColumns: `${ROT_MES}px minmax(0,1fr) ${VALOR_MES}px`, maxHeight: 34, opacity: balao.esmaecido(k) ? 0.4 : 1 }}>
          <span className={`truncate text-[11px] tabular-nums ${k === 0 ? 'font-semibold text-gray-800' : 'text-gray-500'}`}>{competenciaCurta(mm.competencia)}</span>
          <div className="relative h-[60%] max-h-[16px] min-h-[8px]">
            {mm.fixos > 0 && (
              <div className={`absolute inset-y-0 left-0 transition-opacity duration-150 ${mm.parcelas ? '' : 'rounded-r-[2px]'}`}
                style={{ width: pct(fr(mm.fixos)), background: CORES_ORIGEM.fixo, opacity: ctrl.opSerie('fixos') }} />
            )}
            {mm.categorias > 0 && (
              <div className={`absolute inset-y-0 transition-opacity duration-150 ${mm.parcelas ? '' : 'rounded-r-[2px]'}`}
                style={{ left: mm.fixos ? `calc(${pct(fr(mm.fixos))} + 2px)` : 0, width: pct(fr(mm.categorias)), background: COR_CATS_FIXAS, opacity: ctrl.opSerie('categorias') }} />
            )}
            {mm.parcelas > 0 && (
              <div className="barra-parcelas absolute inset-y-0 rounded-r-[2px] transition-opacity duration-150"
                style={{ left: `calc(${pct(fr(mm.fixos + (mm.categorias ?? 0)))} + ${(mm.fixos ? 2 : 0) + (mm.categorias ? 2 : 0)}px)`, width: pct(fr(mm.parcelas)), opacity: ctrl.opSerie('parcelas') }} />
            )}
          </div>
          <span className="truncate text-right text-[11px] tabular-nums">
            <span className="font-semibold text-gray-800">{mm.total ? brlCurto(mm.total) : '—'}</span>
            {mm.total > 0 && media > 0 && <span className="text-gray-400"> · {pctMedia(mm.total)}</span>}
          </span>
        </div>
      ))}
      {m && (
        <BalaoGrafico pos={balao.pos} largura={250} titulo={`${nomeCompetencia(m.competencia)}${i === 0 ? ' · este mês' : ''}`}
          itens={[
            { rotulo: 'Gastos fixos', valor: formatBRL(m.fixos), cor: CORES_ORIGEM.fixo },
            ...(m.categorias ? [{ rotulo: `Categorias fixas (${m.porCategoria.slice(0, 3).map((c) => c.nome).join(', ')}${m.porCategoria.length > 3 ? '…' : ''})`, valor: formatBRL(m.categorias), cor: COR_CATS_FIXAS }] : []),
            { rotulo: `Parcelas que vêm${m.compras ? ` (${m.compras} ${m.compras === 1 ? 'compra' : 'compras'})` : ''}`, valor: formatBRL(m.parcelas), cor: COR_GASTOS },
            { rotulo: 'Já comprometido', valor: formatBRL(m.total) },
          ]}
          nota={media ? `${pctMedia(m.total)} da média dos gastos (${formatBRL(media)}/mês): sobram ${formatBRL(Math.max(0, media - m.total))} até ela.` : undefined} />
      )}
    </div>
  );
}

// ------------------------------------------------------------ fora do normal

// FORA DO NORMAL (03/11/2026, opção D do mockup): as categorias do mês que mais fugiram da média delas
// (`foraDoNormal`), em DUAS colunas — "Acima do normal" (gastou mais: vermelho) e "Abaixo do normal" (gastou menos:
// verde) —, cada barra do tamanho da diferença, na MESMA escala nas duas. O hover dá o mês, o normal e a conta;
// clicar abre os lançamentos do mês.
const COR_ABAIXO = varCor('#16a34a', 'fundo');
export function ForaDoNormal({ dados, onMes }) {
  const balao = useBalao(260, 140);
  if (!dados) return <p className="py-6 text-center text-sm text-gray-400">Nenhum gasto no período.</p>;
  const { mes, base, acima, abaixo } = dados;
  if (!base.length) return <p className="py-6 text-center text-sm text-gray-400">Não há meses antes de {competenciaCurta(mes)} para comparar.</p>;
  const todos = [...acima, ...abaixo];
  const max = Math.max(1, ...todos.map((x) => Math.abs(x.dif)));
  const ativo = balao.ativo !== null ? todos.find((x) => x.id === balao.ativo) : null;
  const linha = (x, cor) => (
    <button key={x.id} type="button" onMouseMove={balao.aoMover(x.id)} onClick={() => onMes?.(mes)}
      className="grid w-full items-center gap-2.5 rounded-[3px] px-1.5 py-1 text-left transition-colors hover:bg-gray-50"
      style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(56px,30%) 84px', opacity: balao.esmaecido(x.id) ? 0.55 : 1 }}>
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-[12.5px] text-gray-800">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: x.cor }} /><span className="truncate">{x.nome}</span>
        </span>
        <span className="block truncate pl-3.5 text-[11px] text-gray-500">
          {x.nova ? `${brlCurto(x.valor)} · nova no mês` : x.sumiu ? `não teve no mês · normal ${brlCurto(x.normal)}` : `${brlCurto(x.valor)} contra ${brlCurto(x.normal)}`}
        </span>
      </span>
      <span className="relative h-2.5">
        <span className="absolute inset-y-0 left-0 rounded-r-[2px]" style={{ width: pct(Math.abs(x.dif) / max), background: cor }} />
      </span>
      <span className="text-right text-[12px] font-semibold tabular-nums text-gray-800">{x.dif > 0 ? '+' : '−'}{brlCurto(Math.abs(x.dif))}</span>
    </button>
  );
  const coluna = (titulo, itens, cor, vazio) => (
    <div className="min-w-0">
      <div className="mb-1 flex items-center gap-1.5 px-1.5 text-[10.5px] font-bold uppercase tracking-[0.06em] text-gray-500">
        <span className="h-2 w-2 rounded-[2px]" style={{ background: cor }} />{titulo}
      </div>
      {itens.length ? itens.map((x) => linha(x, cor)) : <p className="px-1.5 py-2 text-[12px] text-gray-400">{vazio}</p>}
    </div>
  );
  return (
    <div className="grid gap-x-8 gap-y-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }} onMouseLeave={balao.aoSair}>
      {coluna('Acima do normal', acima, COR_FALTOU, 'Nenhuma categoria gastou bem mais que o normal.')}
      {coluna('Abaixo do normal', abaixo, COR_ABAIXO, 'Nenhuma categoria gastou bem menos que o normal.')}
      {ativo && (
        <BalaoGrafico pos={balao.pos} largura={260} titulo={`${ativo.nome} · ${nomeCompetencia(mes)}`}
          itens={[
            { rotulo: 'No mês', valor: formatBRL(ativo.valor) },
            { rotulo: `O normal (média de ${base.length} ${base.length === 1 ? 'mês' : 'meses'})`, valor: formatBRL(ativo.normal) },
            { rotulo: 'Diferença', valor: `${ativo.dif > 0 ? '+' : '−'}${formatBRL(Math.abs(ativo.dif))}${ativo.normal ? ` (${sinal(variacao(ativo.valor, ativo.normal))})` : ''}`, cor: ativo.dif > 0 ? COR_FALTOU : COR_ABAIXO },
          ]}
          nota={`${ativo.grupo}. Clique para ver os lançamentos do mês.`} />
      )}
    </div>
  );
}
