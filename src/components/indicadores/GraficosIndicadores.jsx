import { useLayoutEffect, useRef, useState } from 'react';
import BalaoGrafico, { useBalao } from '../graficos/BalaoGrafico.jsx';
import { pontoEm } from '../../lib/indicadores.js';

// OS GRÁFICOS DOS INDICADORES (06/11/2026, o mockup aprovado "Indicadores e importações", opção A): SVG desenhado na
// LARGURA MEDIDA da caixa (o texto não estica), as cores das séries do app e o balão do app no hover — a guia vertical
// e o valor de cada série naquela data. `GraficoLinhas`: linhas no tempo (a Selic em DEGRAUS, `degrau`), com a área entre
// duas séries (`area`: o juro real) e o último valor de cada uma na calha da direita. `ColunasMes`: uma coluna por mês
// (o IPCA de cada mês; a deflação em outra cor).
// NO JEITO DO APP (05/12/2026, o mockup "Menu, Indicadores, números de hoje e o rodapé do extrato", a pedido: "não tem
// efeitos hover de esmaecimento ou qualquer outro"): todos recebem o `opSerie` da `LegendaSeries` (passar o mouse na legenda
// acende a série, clicar fixa), o hover das colunas deixa as outras a 40%, a faixa da META DE INFLAÇÃO (`faixa`), o número
// em cada coluna e a linha da média (`ColunasMes`), e `ColunasCarteira` (a carteira e o CDI lado a lado, o IPCA em linha e o
// % do CDI embaixo de cada mês).
// A LINHA SOB O CURSOR (05/12/2026, a pedido: "quando passo o cursor sobre uma linha, a outra esmaece"): no `GraficoLinhas`,
// a série mais perto do cursor (até `PERTO` px na vertical, na data sob ele) fica acesa e as outras, a área e a faixa da
// meta vão a 40%, e a linha acesa engrossa. Longe de todas, nada esmaece (só a guia e o balão, como antes).

const MES3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const utc = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +(iso.slice(8, 10) || 15));
const dataBR = (iso) => (iso.length > 7 ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : `${MES3[+iso.slice(5, 7) - 1]}/${iso.slice(0, 4)}`);
const mesCurto = (iso) => `${MES3[+iso.slice(5, 7) - 1]}/${iso.slice(2, 4)}`;
const sempre = () => 1;
const ESMAECE = 0.4; // o hover das colunas: as outras a 40%
const PERTO = 18; // px: a distância vertical do cursor em que a linha conta como "sob ele"

function useCaixa(altMin) {
  const ref = useRef(null);
  const [tam, setTam] = useState({ w: 600, h: altMin });
  useLayoutEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([e]) => setTam({ w: Math.max(260, e.contentRect.width), h: Math.max(altMin, e.contentRect.height) }));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [altMin]);
  return [ref, tam];
}
// passos "redondos" para a grade: 1, 2, 2,5, 5 × 10^n
function passoRedondo(bruto) {
  const p = 10 ** Math.floor(Math.log10(bruto || 1));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= bruto) ?? 10 * p;
}
const Vazio = ({ caixa }) => <div ref={caixa} className="flex h-full min-h-[120px] items-center justify-center text-[12.5px] text-gray-400">Sem os dados agora.</div>;

// `series`: [{ key, rotulo, cor, pontos: [['AAAA-MM-DD', v]], degrau?, tracejado? }] · `formatar(v)`: o texto do valor ·
// `area`: [keyDeCima, keyDeBaixo] (a área entre as duas) · `formatarEixo(v)` · `faixa`: { key, rotulo, cor, pontos:
// [['AAAA-MM-DD', piso, teto, centro]], texto(p) } (em degraus) · `opSerie(key)`: a opacidade de cada uma (a legenda).
export function GraficoLinhas({ series, formatar, formatarEixo = formatar, area = null, altMin = 180, mensal = false, faixa = null, opSerie = sempre }) {
  const [ref, { w, h }] = useCaixa(altMin);
  const balao = useBalao(250, 140);
  const vivas = series.filter((s) => s.pontos?.length);
  if (!vivas.length) return <Vazio caixa={ref} />;
  const E = 52; const D = 104; const T = 12; const B = 24;
  const datas = vivas.flatMap((s) => s.pontos.map((p) => p[0])).sort();
  const x0 = utc(datas[0]); const x1 = utc(datas[datas.length - 1]);
  const fx = faixa?.pontos?.length ? faixa.pontos.filter((p) => p[0] <= datas[datas.length - 1]) : [];
  const vals = [...vivas.flatMap((s) => s.pontos.map((p) => p[1])), ...fx.flatMap((p) => [p[1], p[2]])];
  let lo = Math.min(...vals); let hi = Math.max(...vals);
  const passo = passoRedondo((hi - lo || Math.abs(hi) || 1) / 4);
  lo = Math.floor(lo / passo) * passo; hi = Math.ceil(hi / passo) * passo;
  if (hi === lo) hi = lo + passo;
  const X = (iso) => E + ((Math.max(x0, Math.min(x1, utc(iso))) - x0) / (x1 - x0 || 1)) * (w - E - D);
  const Y = (v) => T + ((hi - v) / (hi - lo)) * (h - T - B);
  const caminho = (s) => s.pontos.map((p, i) => {
    if (!i) return `M${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`;
    return s.degrau ? `H${X(p[0]).toFixed(1)} V${Y(p[1]).toFixed(1)}` : `L${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`;
  }).join(' ') + (s.degrau ? ` H${X(datas[datas.length - 1]).toFixed(1)}` : '');
  const grade = [];
  for (let v = lo; v <= hi + 1e-9; v += passo) grade.push(Math.round(v * 1e6) / 1e6);
  // os meses embaixo: uns 6 rótulos (num período longo, só os janeiros)
  const meses = [];
  for (let c = datas[0].slice(0, 7); c <= datas[datas.length - 1].slice(0, 7);) {
    meses.push(`${c}-01`);
    const [y, m] = c.split('-').map(Number);
    c = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  }
  const cabem = Math.max(2, Math.floor((w - E - D) / 70));
  const soAnos = meses.length > cabem * 6;
  const marcas = soAnos ? meses.filter((m) => m.slice(5, 7) === '01') : meses;
  const cada = Math.max(1, Math.ceil(marcas.length / cabem));
  // as pontas da direita: o último valor de cada série (afastadas quando se tocam)
  const pontas = vivas.map((s) => ({ s, v: s.pontos[s.pontos.length - 1][1] })).sort((a, b) => Y(a.v) - Y(b.v));
  pontas.forEach((p, i) => { p.y = Y(p.v) + 4; if (i && p.y - pontas[i - 1].y < 15) p.y = pontas[i - 1].y + 15; });
  // o hover: a data sob o cursor e o valor de cada série nela
  const ativo = balao.ativo?.data;
  const perto = balao.ativo?.perto ?? null;
  const mover = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const fr = Math.max(0, Math.min(1, (e.clientX - r.left - E) / (w - E - D)));
    const alvo = new Date(x0 + fr * (x1 - x0)).toISOString().slice(0, 10);
    const d = datas.filter((x) => x <= alvo).pop() ?? datas[0];
    // a linha sob o cursor: a de valor mais perto dele na vertical (só as que a legenda não apagou)
    const my = e.clientY - r.top;
    let maisPerto = null; let dist = PERTO;
    vivas.forEach((s) => {
      if (opSerie(s.key) < 1) return;
      const p = pontoEm(s.pontos, d);
      const dd = p ? Math.abs(Y(p[1]) - my) : Infinity;
      if (dd <= dist) { dist = dd; maisPerto = s.key; }
    });
    balao.aoMover({ data: d, perto: maisPerto })(e);
  };
  // a opacidade de cada série: a da legenda e, com uma linha sob o cursor, as outras a 40%
  const op = (key) => opSerie(key) * (perto && perto !== key ? ESMAECE : 1);
  let poligono = null;
  if (area) {
    const [a, b] = area.map((k) => vivas.find((s) => s.key === k));
    if (a && b) {
      const volta = [...b.pontos].reverse().map((p) => `L${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join(' ');
      poligono = { d: `${caminho(a)} L${X(b.pontos[b.pontos.length - 1][0]).toFixed(1)} ${Y(b.pontos[b.pontos.length - 1][1]).toFixed(1)} ${volta} Z`, cor: a.cor, op: Math.min(opSerie(a.key), opSerie(b.key), opSerie('area')) * (perto ? ESMAECE : 1) };
    }
  }
  const fim = X(datas[datas.length - 1]);
  const faixaAtiva = ativo && fx.length ? pontoEm(fx, ativo) : null;
  return (
    <div ref={ref} className="relative h-full min-h-0">
      <svg width={w} height={h} className="block" role="img" aria-label={vivas.map((s) => s.rotulo).join(', ')}
        onMouseMove={mover} onMouseLeave={balao.aoSair}>
        {grade.map((v) => (
          <g key={v}>
            <line x1={E} x2={w - D} y1={Y(v)} y2={Y(v)} className="stroke-current text-gray-200" strokeDasharray="3 3" />
            <text x={E - 8} y={Y(v) + 4} textAnchor="end" className="fill-current text-[11px] text-gray-400">{formatarEixo(v)}</text>
          </g>
        ))}
        {fx.length > 0 && (
          <g style={{ opacity: opSerie(faixa.key) * (perto ? ESMAECE : 1), transition: 'opacity .15s' }}>
            {fx.map((p, i) => {
              const xa = X(p[0]); const xb = i < fx.length - 1 ? X(fx[i + 1][0]) : fim;
              return xb > xa && (
                <g key={p[0]}>
                  <rect x={xa} y={Y(p[2])} width={xb - xa} height={Y(p[1]) - Y(p[2])} style={{ fill: faixa.cor, fillOpacity: 0.1 }} />
                  <line x1={xa} x2={xb} y1={Y(p[3])} y2={Y(p[3])} strokeDasharray="2 3" strokeWidth="1" style={{ stroke: faixa.cor, strokeOpacity: 0.6 }} />
                </g>
              );
            })}
          </g>
        )}
        {poligono && <path d={poligono.d} style={{ fill: poligono.cor, fillOpacity: 0.08 * poligono.op, transition: 'fill-opacity .15s' }} />}
        {vivas.map((s) => <path key={s.key} d={caminho(s)} fill="none" strokeWidth={perto === s.key ? 2.8 : 2.2} strokeLinejoin="round" strokeDasharray={s.tracejado ? '5 4' : undefined} style={{ stroke: s.cor, opacity: op(s.key), transition: 'opacity .15s, stroke-width .15s' }} />)}
        {marcas.map((m, i) => (marcas.length - 1 - i) % cada === 0 && (
          <text key={m} x={Math.max(E + 14, Math.min(w - D - 14, X(m)))} y={h - 7} textAnchor="middle" className="fill-current text-[11px] text-gray-400">{soAnos ? m.slice(0, 4) : mesCurto(m)}</text>
        ))}
        {pontas.map((p) => (
          <text key={p.s.key} x={w - D + 8} y={p.y} className="text-[11.5px] font-semibold tabular-nums" style={{ fill: p.s.cor, opacity: op(p.s.key), transition: 'opacity .15s' }}>{formatar(p.v)}</text>
        ))}
        {ativo && (
          <g>
            <line x1={X(ativo)} x2={X(ativo)} y1={T} y2={h - B} className="stroke-current text-gray-400" strokeDasharray="3 3" />
            {vivas.map((s) => { const p = pontoEm(s.pontos, ativo); return p && opSerie(s.key) === 1 && <circle key={s.key} cx={X(ativo)} cy={Y(p[1])} r={perto === s.key ? 4.5 : 3.5} className="fill-current text-white" strokeWidth="2" style={{ stroke: s.cor, opacity: op(s.key) }} />; })}
          </g>
        )}
      </svg>
      {ativo && (
        <BalaoGrafico pos={balao.pos} largura={250} titulo={mensal ? dataBR(ativo.slice(0, 7)) : dataBR(ativo)}
          itens={[
            ...vivas.map((s) => { const p = pontoEm(s.pontos, ativo); return { rotulo: s.rotulo, valor: p ? formatar(p[1]) : '—', cor: s.cor }; }),
            ...(faixaAtiva ? [{ rotulo: faixa.rotulo, valor: faixa.texto(faixaAtiva), cor: faixa.cor }] : []),
          ]} />
      )}
    </div>
  );
}

// `pontos`: [['AAAA-MM', v]] · `formatar(v, longo)` · `cor` / `corNegativo` · `numeros`: o valor em cima de cada coluna
// (quando cabe) · `media`: { valor, rotulo } (a tracejada) · `opSerie`: 'mes' (as colunas) e 'media' (a linha).
export function ColunasMes({ pontos, formatar, cor, corNegativo, altMin = 170, destacarDesde = null, numeros = false, media = null, opSerie = sempre }) {
  const [ref, { w, h }] = useCaixa(altMin);
  const balao = useBalao(220, 90);
  if (!pontos?.length) return <Vazio caixa={ref} />;
  const E = 40; const T = 18; const B = 24; const D = media ? 46 : 6;
  const vals = [...pontos.map((p) => p[1]), ...(media ? [media.valor] : [])];
  const passo = passoRedondo((Math.max(...vals, 0) - Math.min(...vals, 0) || 1) / 4);
  const lo = Math.floor(Math.min(0, ...vals) / passo) * passo; const hi = Math.ceil(Math.max(0, ...vals) / passo) * passo || passo;
  const Y = (v) => T + ((hi - v) / (hi - lo)) * (h - T - B);
  const bw = (w - E - D) / pontos.length;
  const grade = [];
  for (let v = lo; v <= hi + 1e-9; v += passo) grade.push(Math.round(v * 1000) / 1000);
  const i = balao.ativo?.i;
  const comNumero = numeros && bw >= 20;
  const opMes = opSerie('mes');
  return (
    <div ref={ref} className="relative h-full min-h-0">
      <svg width={w} height={h} className="block" role="img" aria-label="Cada mês" onMouseLeave={balao.aoSair}>
        {grade.map((v) => (
          <g key={v}>
            <line x1={E} x2={w - D} y1={Y(v)} y2={Y(v)} className="stroke-current text-gray-200" strokeDasharray={v === 0 ? undefined : '3 3'} />
            <text x={E - 6} y={Y(v) + 4} textAnchor="end" className="fill-current text-[11px] text-gray-400">{formatar(v)}</text>
          </g>
        ))}
        {pontos.map(([c, v], k) => {
          const x = E + k * bw + bw * 0.18; const bwi = Math.max(2, bw * 0.64);
          const y = Y(Math.max(0, v)); const alt = Math.max(1, Math.abs(Y(v) - Y(0)));
          const claro = destacarDesde && c < destacarDesde;
          const op = (i === undefined || i === k ? (claro ? 0.5 : 1) : ESMAECE) * opMes;
          return (
            <g key={c} onMouseMove={balao.aoMover({ i: k })}>
              <rect x={E + k * bw} y={T} width={bw} height={h - T - B} fill="transparent" />
              <rect x={x} y={y} width={bwi} height={alt} rx="2" style={{ fill: v < 0 ? corNegativo : cor, opacity: op, transition: 'opacity .15s' }} />
              {comNumero && <text x={x + bwi / 2} y={v < 0 ? y + alt + 11 : y - 4} textAnchor="middle" className="pointer-events-none fill-current text-[10px] tabular-nums text-gray-600" style={{ opacity: op }}>{formatar(v)}</text>}
              {(c.slice(5, 7) === '01' || k === pontos.length - 1) && <text x={x + bwi / 2} y={h - 7} textAnchor="middle" className="fill-current text-[11px] text-gray-400">{mesCurto(`${c}-01`)}</text>}
            </g>
          );
        })}
        {media && (
          <g className="pointer-events-none" style={{ opacity: opSerie('media'), transition: 'opacity .15s' }}>
            <line x1={E} x2={w - D} y1={Y(media.valor)} y2={Y(media.valor)} strokeDasharray="5 4" strokeWidth="1.5" className="stroke-current text-gray-500" />
            <text x={w - D + 5} y={Y(media.valor) + 4} className="fill-current text-[10.5px] font-semibold tabular-nums text-gray-500">{formatar(media.valor)}</text>
          </g>
        )}
      </svg>
      {i !== undefined && pontos[i] && (
        <BalaoGrafico pos={balao.pos} largura={220} titulo={dataBR(pontos[i][0])}
          itens={[{ rotulo: pontos[i][1] < 0 ? 'Deflação' : 'Inflação', valor: formatar(pontos[i][1], true), cor: pontos[i][1] < 0 ? corNegativo : cor },
            ...(media ? [{ rotulo: media.rotulo, valor: formatar(media.valor, true) }] : [])]} />
      )}
    </div>
  );
}

// SUA CARTEIRA × CDI (05/12/2026): em cada mês fechado, a carteira e o CDI lado a lado, o IPCA do mês em linha e, embaixo,
// o % do CDI (verde de 100% para cima, âmbar abaixo). `linhas`: as de `carteiraContraIndices` (frações) · `cores`: { carteira,
// cdi, ipca } · `opSerie`: 'carteira', 'cdi', 'ipca'.
export function ColunasCarteira({ linhas, cores, altMin = 190, opSerie = sempre }) {
  const [ref, { w, h }] = useCaixa(altMin);
  const balao = useBalao(240, 140);
  if (!linhas?.length) return <Vazio caixa={ref} />;
  const pct = (f, c = 2) => `${(f * 100).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })}%`;
  const E = 44; const T = 14; const B = 40; const D = 6;
  const vals = linhas.flatMap((m) => [m.carteira, m.cdi, m.ipca].filter((v) => v !== null));
  const passo = passoRedondo((Math.max(...vals, 0) - Math.min(...vals, 0) || 0.01) / 4);
  const lo = Math.floor(Math.min(0, ...vals) / passo) * passo; const hi = Math.ceil(Math.max(0, ...vals) / passo) * passo || passo;
  const Y = (v) => T + ((hi - v) / (hi - lo)) * (h - T - B);
  const bw = (w - E - D) / linhas.length;
  const grade = [];
  for (let v = lo; v <= hi + 1e-12; v += passo) grade.push(Math.round(v * 1e6) / 1e6);
  const i = balao.ativo?.i;
  const larg = Math.min(18, bw * 0.3);
  const cx = (k) => E + k * bw + bw / 2;
  const linhaIpca = linhas.map((m, k) => (m.ipca === null ? null : `${cx(k).toFixed(1)} ${Y(m.ipca).toFixed(1)}`)).filter(Boolean);
  const op = (k, serie) => (i === undefined || i === k ? 1 : ESMAECE) * opSerie(serie);
  const sel = i !== undefined ? linhas[i] : null;
  return (
    <div ref={ref} className="relative h-full min-h-0">
      <svg width={w} height={h} className="block" role="img" aria-label="A carteira e o CDI de cada mês" onMouseLeave={balao.aoSair}>
        {grade.map((v) => (
          <g key={v}>
            <line x1={E} x2={w - D} y1={Y(v)} y2={Y(v)} className="stroke-current text-gray-200" strokeDasharray={v === 0 ? undefined : '3 3'} />
            <text x={E - 6} y={Y(v) + 4} textAnchor="end" className="fill-current text-[11px] text-gray-400">{pct(v, passo < 0.001 ? 2 : 1)}</text>
          </g>
        ))}
        {linhas.map((m, k) => {
          const barra = (v, x, serie) => {
            if (v === null) return null;
            const y = Y(Math.max(0, v)); const alt = Math.max(1, Math.abs(Y(v) - Y(0)));
            return <rect x={x} y={y} width={larg} height={alt} rx="2" style={{ fill: cores[serie], opacity: op(k, serie), transition: 'opacity .15s' }} />;
          };
          const bom = m.doCdi !== null && m.doCdi >= 1;
          return (
            <g key={m.competencia} onMouseMove={balao.aoMover({ i: k })}>
              <rect x={E + k * bw} y={T} width={bw} height={h - T} fill="transparent" />
              {barra(m.carteira, cx(k) - larg - 1, 'carteira')}
              {barra(m.cdi, cx(k) + 1, 'cdi')}
              <text x={cx(k)} y={h - 22} textAnchor="middle" className="fill-current text-[11px] text-gray-400">{mesCurto(`${m.competencia}-01`)}</text>
              {m.doCdi !== null && <text x={cx(k)} y={h - 7} textAnchor="middle" className={`fill-current text-[10.5px] font-semibold tabular-nums ${bom ? 'text-green-700' : 'text-amber-700'}`} style={{ opacity: i === undefined || i === k ? 1 : ESMAECE }}>{Math.round(m.doCdi * 100)}%</text>}
            </g>
          );
        })}
        {linhaIpca.length > 1 && (
          <g className="pointer-events-none" style={{ opacity: opSerie('ipca'), transition: 'opacity .15s' }}>
            <polyline points={linhaIpca.join(' ')} fill="none" strokeWidth="2" strokeLinejoin="round" style={{ stroke: cores.ipca }} />
            {linhas.map((m, k) => m.ipca !== null && <circle key={m.competencia} cx={cx(k)} cy={Y(m.ipca)} r={i === k ? 4 : 2.5} className="fill-current text-white" strokeWidth="2" style={{ stroke: cores.ipca }} />)}
          </g>
        )}
      </svg>
      {sel && (
        <BalaoGrafico pos={balao.pos} largura={240} titulo={dataBR(sel.competencia)}
          itens={[
            { rotulo: 'Sua carteira', valor: pct(sel.carteira), cor: cores.carteira },
            { rotulo: 'CDI', valor: sel.cdi === null ? '—' : pct(sel.cdi), cor: cores.cdi },
            { rotulo: 'IPCA', valor: sel.ipca === null ? '—' : pct(sel.ipca), cor: cores.ipca },
          ]}
          nota={[sel.doCdi !== null && `${Math.round(sel.doCdi * 100)}% do CDI`, sel.real !== null && `${pct(Math.abs(sel.real))} ${sel.real >= 0 ? 'acima' : 'abaixo'} da inflação`].filter(Boolean).join(' · ')} />
      )}
    </div>
  );
}
