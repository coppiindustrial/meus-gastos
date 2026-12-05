import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import AbasPilula from '../AbasPilula.jsx';
import Variacao from '../graficos/Variacao.jsx';
import { CartaoKpi, ICONES } from '../graficos/CartoesResumo.jsx';
import { CirculoMais, IconLapis } from '../icons.jsx';
import { varCor } from '../../lib/varCor.js';
import {
  ALTURAS, CATALOGO_NUMEROS, GRUPOS_NUMEROS, LARGURAS, curvasDe, moverNumero, numeroDoCatalogo, posicionar,
  vagasNaLargura, variacoesDe,
} from '../../lib/numerosHoje.js';

// OS NÚMEROS DE HOJE NUMA GRADE LIVRE (05/12/2026, a opção B do mockup "Indicadores · os números de hoje, outras ideias", a
// pedido: "mais liberdade para alterar o layout"). O bloco é uma grade de até 6 VAGAS (`vagasNaLargura`, pela largura
// medida); cada número ocupa 1 a 3 vagas e 1 ou 2 linhas e tem o SEU desenho (curva · compacto · número). EDITA-SE NA
// PRÓPRIA TELA, sem pop-up: a barra "Editando os números de hoje", o cartão arrasta (para antes ou depois de outro), o canto
// estica, o clique abre o AJUSTE dele (desenho, curva, variação, tamanho, mover, tirar) e o "+ Acrescentar" abre a GAVETA
// com o catálogo inteiro — uma aba por grupo, cada linha com o valor e a curva de hoje; clicar acrescenta no fim, arrastar
// põe onde soltar. As contas (a posição de cada um, mover): `lib/numerosHoje.js`.

const ROTULO_CURVA = { '30d': '30 dias', '12m': '12 meses' };
const ROTULO_VAR = { dia: 'No dia', '12m': '12 meses', nenhuma: 'Nenhuma' };
const DESENHOS = [{ key: 'curva', label: 'Curva' }, { key: 'compacto', label: 'Compacto' }, { key: 'numero', label: 'Número' }];
const VAO = 12;
const LARGURA_GAVETA = 340;

const Icone = ({ def, tam = 22 }) => (
  <span className="inline-flex shrink-0 items-center justify-center"
    style={{ width: tam, height: tam, borderRadius: 6, background: `color-mix(in srgb, ${def.cor} 14%, ${varCor('#ffffff', 'fundo')})`, color: def.cor }}>
    <svg viewBox="0 0 24 24" width={tam - 10} height={tam - 10} className="block" fill="none" stroke="currentColor" strokeWidth="2.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONES[def.icone]}</svg>
  </span>
);
// a pílula: o % com duas casas no dia e uma em 12 meses; em pontos percentuais, duas
const arred = (va) => { const casas = va.unidade === 'p.p.' || va.quando === 'no dia' ? 2 : 1; return Math.round(va.v * 10 ** casas) / 10 ** casas; };
const tituloVar = (va) => `${va.quando === 'no dia' ? 'No dia' : 'Em 12 meses'}${va.unidade === 'p.p.' ? ', em pontos percentuais' : ''}`;
const Pilula = ({ n }) => (n.variacao
  ? <Variacao v={arred(n.variacao)} sobeBom={n.def.sobeBom} sufixo={n.variacao.unidade === 'p.p.' ? ' p.p.' : '%'} titulo={tituloVar(n.variacao)} />
  : null);

// ------------------------------------------------------------ um cartão, no desenho dele
function Cartao({ n, alto }) {
  const { desenho } = n.opcao;
  if (desenho === 'curva') {
    return (
      <CartaoKpi compacto esticar icone={n.def.icone} cor={n.def.cor} rotulo={n.def.nome} valor={n.valorTxt}
        variacao={n.variacao ? arred(n.variacao) : null} sobeBom={n.def.sobeBom} sufixoVariacao={n.variacao?.unidade === 'p.p.' ? ' p.p.' : '%'}
        tituloVariacao={n.variacao ? tituloVar(n.variacao) : undefined}
        sub={n.sub} serie={n.curva.map(([d, v]) => ({ competencia: d, valor: v }))} formatar={n.formatar}
        tituloBalao={(i) => n.tituloBalao(n.curva[i]?.[0] ?? '')} />
    );
  }
  if (desenho === 'compacto') {
    return (
      <div className="card flex h-full min-w-0 flex-col justify-center gap-0.5 !rounded-[10px] px-3 py-2.5 transition-colors hover:border-gray-300" title={n.sub ?? undefined}>
        <span className="flex items-center gap-2">
          <Icone def={n.def} tam={20} />
          <span className="truncate text-[11.5px] font-semibold text-gray-600">{n.def.nome}</span>
          <span className="flex-1" />
          <span className="hidden sm:inline-flex"><Pilula n={n} /></span>
        </span>
        <span className={`whitespace-nowrap font-semibold tabular-nums tracking-[-0.02em] text-gray-900 ${alto ? 'text-[24px]' : 'text-[17px]'}`}>{n.valorTxt}</span>
        {n.sub && <span className="truncate text-[11px] text-gray-500">{n.sub}</span>}
      </div>
    );
  }
  return (
    <div className="card flex h-full min-w-0 flex-col justify-center gap-1 !rounded-[10px] px-3.5 py-2.5 transition-colors hover:border-gray-300" title={n.sub ?? undefined}>
      <span className="flex items-center gap-1.5 truncate text-[11.5px] font-semibold text-gray-600">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: n.def.cor }} />{n.def.nome}
      </span>
      <span className={`whitespace-nowrap font-semibold tabular-nums tracking-[-0.02em] text-gray-900 ${alto ? 'text-[34px] leading-tight' : 'text-[22px]'}`}>{n.valorTxt}</span>
    </div>
  );
}

// ------------------------------------------------------------ a grade
// `numeros`: [{ def, opcao, valor, valorTxt, sub, variacao, curva, formatar, tituloBalao }] na ordem · `movel` · `onEditar(gaveta)`:
// entra na edição (o ✎ e o "+" do hover) · `edicao`: { rasc, setRasc, todos, onPadrao, onCancelar, onConcluir } enquanto edita.
export function NumerosHoje({ numeros, movel = false, onEditar, edicao = null }) {
  const caixa = useRef(null);
  const [largura, setLargura] = useState(0);
  useLayoutEffect(() => {
    const el = caixa.current;
    if (!el) return undefined;
    const medir = () => setLargura(el.getBoundingClientRect().width);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const cols = movel ? 2 : vagasNaLargura(largura || 1200, 150, VAO);
  const itens = numeros.map((n) => ({ id: n.def.id, w: n.opcao.w, h: movel ? 1 : n.opcao.h }));
  const grade = posicionar(itens, cols);
  // o "+" quieto (fora da edição) só onde há um buraco na última linha: não muda a altura do bloco
  const temBuraco = grade.fim.y < grade.linhas;

  const [sel, setSel] = useState(null);
  const [gaveta, setGaveta] = useState(false);
  const [alvo, setAlvo] = useState(null); // { id, depois } | { fim: true } enquanto arrasta
  const editando = !!edicao;
  useEffect(() => { if (!editando) { setSel(null); setGaveta(false); } }, [editando]);
  useEffect(() => { if (edicao?.gaveta) setGaveta(true); }, [edicao?.gaveta]);
  // COM A GAVETA ABERTA o miolo do bloco encolhe para não ficar embaixo dela (a barra com o "Concluir", os cartões da
  // direita); as vagas são as mesmas — elas saem da largura do bloco, que não muda —, só mais estreitas
  const [folga, setFolga] = useState(0);
  useLayoutEffect(() => {
    if (!gaveta || !editando) { setFolga(0); return undefined; }
    const medir = () => {
      const r = caixa.current?.getBoundingClientRect();
      if (r) setFolga(Math.max(0, Math.round(r.right - (window.innerWidth - LARGURA_GAVETA - 12 - VAO))));
    };
    medir();
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, [gaveta, editando]);

  const setRasc = edicao?.setRasc;
  const mudarOpcao = (id, campo, valor) => setRasc((r) => ({ ...r, opcoes: { ...r.opcoes, [id]: { ...r.opcoes[id], [campo]: valor } } }));
  const tirar = (id) => { setRasc((r) => ({ ...r, ids: r.ids.filter((x) => x !== id) })); setSel(null); };
  const acrescentar = (id, antesDe = null, depois = false) => setRasc((r) => ({ ...r, ids: moverNumero(r.ids, id, antesDe, depois) }));

  // SOLTAR: um número da grade muda de lugar; um do catálogo entra ali
  const soltar = (e) => {
    e.preventDefault();
    const dado = e.dataTransfer.getData('text/plain');
    const a = alvo; setAlvo(null);
    if (!dado || !a) return;
    const [tipo, id] = dado.split(':');
    if (!numeroDoCatalogo(id)) return;
    if (tipo === 'num' || tipo === 'novo') acrescentar(id, a.fim ? null : a.id, !!a.depois);
  };
  const sobre = (id) => (e) => {
    if (!editando) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    const depois = e.clientX > r.left + r.width / 2;
    setAlvo((v) => (v?.id === id && v.depois === depois ? v : { id, depois }));
  };

  // ESTICAR PELO CANTO: a largura e a altura em vagas, pelo tamanho da vaga medido no começo do gesto
  const esticando = useRef(false);
  const esticar = (n) => (e) => {
    e.preventDefault(); e.stopPropagation();
    const cel = e.currentTarget.closest('[data-num]');
    const r0 = cel.getBoundingClientRect();
    const colW = (caixa.current.querySelector('[data-grade]').getBoundingClientRect().width - VAO * (cols - 1)) / cols;
    const linhaH = (r0.height + VAO) / (n.opcao.h || 1);
    const x0 = e.clientX; const y0 = e.clientY;
    esticando.current = true;
    const mover = (ev) => {
      const w = Math.max(1, Math.min(LARGURAS[LARGURAS.length - 1], cols, Math.round((r0.width + ev.clientX - x0 + VAO) / (colW + VAO))));
      const h = Math.max(1, Math.min(ALTURAS[ALTURAS.length - 1], Math.round((r0.height + ev.clientY - y0 + VAO) / linhaH)));
      setRasc((r) => {
        const o = r.opcoes[n.def.id] ?? {};
        return o.w === w && o.h === h ? r : { ...r, opcoes: { ...r.opcoes, [n.def.id]: { ...o, w, h } } };
      });
    };
    const fim = () => { esticando.current = false; window.removeEventListener('pointermove', mover); window.removeEventListener('pointerup', fim); };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', fim);
  };

  if (!numeros.length && !editando) {
    return (
      <div className="flex items-center justify-center gap-3 rounded-[10px] border border-dashed border-gray-300 px-4 py-5 text-[12.5px] text-gray-500">
        Nenhum número escolhido.
        {onEditar && <button type="button" className="btn-secondary !py-1 !text-[12px]" onClick={() => onEditar(true)}>Escolher os números</button>}
      </div>
    );
  }
  const celula = (p) => ({ gridColumn: `${p.x + 1} / span ${p.w}`, gridRow: `${p.y + 1} / span ${p.h}` });
  const selecionado = sel ? numeros.find((n) => n.def.id === sel) : null;

  return (
    <div ref={caixa} className="group/num relative transition-[padding] duration-200" style={folga ? { paddingRight: folga } : undefined}>
      {editando && (
        <div className="mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-2 rounded-[10px] border border-gray-300 bg-white px-3.5 py-1.5">
          <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />
          <span className="text-[13px] font-semibold text-gray-900">Editando os números de hoje</span>
          {!folga && <span className="text-[12px] text-gray-500">arraste o cartão · estique pelo canto · clique para ajustar</span>}
          <span className="flex-1" />
          <button type="button" className="btn-secondary !py-1 !text-[12.5px]" aria-pressed={gaveta} onClick={() => setGaveta((g) => !g)}>
            <CirculoMais subir={false} /> Acrescentar
          </button>
          <button type="button" className="btn-secondary !py-1 !text-[12.5px]" onClick={() => { setSel(null); edicao.onPadrao(); }}>Voltar ao padrão</button>
          <button type="button" className="btn-secondary !py-1 !text-[12.5px]" onClick={edicao.onCancelar}>Cancelar</button>
          <button type="button" className="btn-primary !py-1 !text-[12.5px]" onClick={edicao.onConcluir}>Concluir</button>
        </div>
      )}

      <div data-grade onDragOver={editando ? (e) => e.preventDefault() : undefined} onDrop={editando ? soltar : undefined}
        className={`grid ${editando ? 'rounded-[12px] border-[1.5px] border-dashed border-gray-300 p-2.5' : ''}`}
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: 'minmax(84px, auto)', gap: VAO }}>
        {numeros.map((n) => {
          const p = grade.pos[n.def.id];
          if (!editando) return <div key={n.def.id} data-num={n.def.id} className="min-w-0" style={celula(p)}><Cartao n={n} alto={p.h > 1} /></div>;
          const ativo = sel === n.def.id;
          const marca = alvo?.id === n.def.id ? (alvo.depois ? 'right-[-8px]' : 'left-[-8px]') : null;
          return (
            <div key={n.def.id} data-num={n.def.id} role="button" tabIndex={0} aria-label={`${n.def.nome}: ajustar`} aria-pressed={ativo}
              draggable onDragStart={(e) => { if (esticando.current) { e.preventDefault(); return; } e.dataTransfer.setData('text/plain', `num:${n.def.id}`); e.dataTransfer.effectAllowed = 'move'; setSel(null); }}
              onDragEnd={() => setAlvo(null)} onDragOver={sobre(n.def.id)}
              onClick={() => setSel(ativo ? null : n.def.id)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(ativo ? null : n.def.id); } }}
              className={`relative min-w-0 cursor-grab rounded-[10px] outline-none active:cursor-grabbing ${ativo ? 'ring-2 ring-gray-800 ring-offset-2 ring-offset-white' : 'focus-visible:ring-2 focus-visible:ring-gray-400'}`}
              style={celula(p)}>
              <div className="pointer-events-none h-full select-none"><Cartao n={n} alto={p.h > 1} /></div>
              <span aria-hidden="true" className="pointer-events-none absolute left-1.5 top-1 text-[12px] leading-none text-gray-400">⠿</span>
              <span aria-hidden="true" onPointerDown={esticar(n)} title="Estique para mudar o tamanho"
                className="absolute bottom-0.5 right-0.5 h-[14px] w-[14px] cursor-nwse-resize rounded-br-[8px] border-b-2 border-r-2 border-gray-400 hover:border-gray-700" />
              {marca && <span className={`pointer-events-none absolute bottom-1 top-1 w-[3px] rounded-full bg-gray-800 ${marca}`} />}
            </div>
          );
        })}
        {(editando || (onEditar && temBuraco)) && (
          <button type="button" onClick={() => (editando ? setGaveta(true) : onEditar(true))}
            onDragOver={editando ? (e) => { e.preventDefault(); setAlvo({ fim: true }); } : undefined}
            className={`flex min-h-[84px] items-center justify-center gap-2 rounded-[10px] border-[1.5px] border-dashed text-[12.5px] font-medium text-gray-500 transition-[opacity,border-color] hover:border-gray-500 hover:text-gray-800 ${
              editando ? (alvo?.fim ? 'border-gray-800' : 'border-gray-300') : 'border-gray-300 opacity-0 focus-visible:opacity-100 group-hover/num:opacity-100'}`}
            style={celula({ ...grade.fim, w: 1, h: 1 })}>
            <CirculoMais subir={false} /> Acrescentar
          </button>
        )}
      </div>

      {!editando && onEditar && (
        <button type="button" onClick={() => onEditar(false)}
          className="absolute -top-3 right-2 z-[5] inline-flex h-6 items-center gap-1.5 rounded-full border border-gray-300 bg-white px-2.5 text-[11.5px] font-medium text-gray-700 opacity-0 shadow-sm transition-opacity hover:bg-gray-50 focus-visible:opacity-100 group-hover/num:opacity-100">
          <IconLapis className="h-[12px] w-[12px]" /> Personalizar os números
        </button>
      )}

      {editando && selecionado && (
        <Ajuste n={selecionado} cols={cols} ids={edicao.rasc.ids} onFechar={() => setSel(null)}
          onOpcao={(campo, v) => mudarOpcao(selecionado.def.id, campo, v)} onTirar={() => tirar(selecionado.def.id)}
          onMover={(passo) => setRasc((r) => {
            const i = r.ids.indexOf(selecionado.def.id); const j = i + passo;
            if (j < 0 || j >= r.ids.length) return r;
            return { ...r, ids: moverNumero(r.ids, selecionado.def.id, r.ids[j], passo > 0) };
          })} />
      )}
      {editando && gaveta && (
        <Gaveta todos={edicao.todos} ids={edicao.rasc.ids} onFechar={() => setGaveta(false)} onAcrescentar={(id) => acrescentar(id)} />
      )}
    </div>
  );
}

// ------------------------------------------------------------ o ajuste de um cartão (embaixo dele)
function Ajuste({ n, cols, ids, onFechar, onOpcao, onTirar, onMover }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  const id = n.def.id;
  useLayoutEffect(() => {
    const medir = () => {
      const cel = document.querySelector(`[data-num="${id}"]`);
      if (!cel) return;
      const r = cel.getBoundingClientRect();
      const alt = ref.current?.offsetHeight ?? 220;
      const larg = 340;
      const left = Math.max(8, Math.min(window.innerWidth - larg - 8, r.left));
      const top = r.bottom + 8 + alt > window.innerHeight ? Math.max(8, r.top - alt - 8) : r.bottom + 8;
      setPos((p) => (p && p.left === left && p.top === top ? p : { left, top }));
    };
    medir();
    window.addEventListener('scroll', medir, true);
    window.addEventListener('resize', medir);
    return () => { window.removeEventListener('scroll', medir, true); window.removeEventListener('resize', medir); };
  });
  useEffect(() => {
    const fora = (e) => { if (!ref.current?.contains(e.target) && !e.target.closest?.('[data-num]')) onFechar(); };
    const tecla = (e) => { if (e.key === 'Escape') onFechar(); };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', tecla); };
  }, [onFechar]);

  const curvas = curvasDe(n.def).filter((c) => c !== 'nenhuma');
  const vars = variacoesDe(n.def);
  const i = ids.indexOf(id);
  const linha = (rotulo, filho) => (
    <div className="flex items-center gap-2.5">
      <span className="w-[62px] shrink-0 text-[10.5px] font-semibold uppercase tracking-wide text-gray-400">{rotulo}</span>{filho}
    </div>
  );
  const abas = (lista, valor, campo) => (
    <AbasPilula abas={lista} valor={valor} onChange={(v) => onOpcao(campo, v)} variante="claro" altura={28} folga={2} />
  );
  return createPortal(
    <div ref={ref} role="dialog" aria-label={`Ajustar ${n.def.nome}`}
      className="fixed z-[60] flex w-[340px] flex-col gap-2.5 rounded-[10px] border border-gray-200 bg-white p-3 shadow-[0_16px_40px_-10px_rgba(20,28,44,.35)]"
      style={pos ?? { left: -9999, top: 0 }}>
      <div className="flex items-center gap-2">
        <Icone def={n.def} tam={20} />
        <span className="truncate text-[13px] font-semibold text-gray-900">{n.def.nome}</span>
        <span className="flex-1" />
        <button type="button" onClick={onTirar}
          className="h-[26px] rounded-[6px] border border-red-200 px-2.5 text-[12px] font-medium text-red-600 hover:bg-red-50">Tirar</button>
      </div>
      {linha('Desenho', abas(DESENHOS, n.opcao.desenho, 'desenho'))}
      {n.opcao.desenho === 'curva' && curvas.length > 1 && linha('Curva', abas(curvas.map((c) => ({ key: c, label: ROTULO_CURVA[c] })), n.opcao.curva === 'nenhuma' ? curvas[curvas.length - 1] : n.opcao.curva, 'curva'))}
      {n.opcao.desenho !== 'numero' && linha('Variação', abas(vars.map((c) => ({ key: c, label: ROTULO_VAR[c] })), n.opcao.variacao, 'variacao'))}
      {linha('Largura', abas(LARGURAS.filter((w) => w <= cols).map((w) => ({ key: w, label: `${w} ${w === 1 ? 'vaga' : 'vagas'}` })), Math.min(n.opcao.w, cols), 'w'))}
      {linha('Altura', abas(ALTURAS.map((h) => ({ key: h, label: h === 1 ? '1 linha' : '2 linhas' })), n.opcao.h, 'h'))}
      {linha('Lugar', (
        <span className="flex gap-1.5">
          <button type="button" className="btn-secondary !px-2.5 !py-1 !text-[12px]" disabled={i <= 0} onClick={() => onMover(-1)}>← Antes</button>
          <button type="button" className="btn-secondary !px-2.5 !py-1 !text-[12px]" disabled={i >= ids.length - 1} onClick={() => onMover(1)}>Depois →</button>
        </span>
      ))}
    </div>,
    document.body,
  );
}

// ------------------------------------------------------------ a gaveta do catálogo (à direita)
const Curvinha = ({ n }) => {
  const pts = n?.curva ?? [];
  if (pts.length < 2) return <span className="block h-[18px] w-[56px]" />;
  const vs = pts.map((p) => p[1]); const lo = Math.min(...vs); const hi = Math.max(...vs);
  const d = vs.map((v, i) => `${((i / (vs.length - 1)) * 56).toFixed(1)},${(16 - ((v - lo) / (hi - lo || 1)) * 14).toFixed(1)}`).join(' ');
  return <svg viewBox="0 0 56 18" className="block h-[18px] w-[56px]" aria-hidden="true"><polyline points={d} fill="none" stroke={n.def.cor} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" /></svg>;
};

function Gaveta({ todos, ids, onFechar, onAcrescentar }) {
  const [grupo, setGrupo] = useState('Juros');
  const [busca, setBusca] = useState('');
  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') onFechar(); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [onFechar]);
  const termo = busca.trim().toLowerCase();
  const lista = useMemo(() => CATALOGO_NUMEROS.filter((d) => (termo ? `${d.nome} ${d.grupo}`.toLowerCase().includes(termo) : d.grupo === grupo)), [termo, grupo]);
  const fonte = GRUPOS_NUMEROS.find((g) => g.grupo === grupo)?.fonte;
  return createPortal(
    <aside aria-label="Acrescentar números" style={{ width: LARGURA_GAVETA }} className="fixed bottom-3 right-3 top-3 z-[45] flex flex-col overflow-hidden rounded-[12px] border border-gray-200 bg-white shadow-[-20px_0_50px_-20px_rgba(20,28,44,.35)]">
      <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3">
        <span className="text-[14px] font-semibold text-gray-900">Acrescentar</span>
        <span className="text-[11.5px] text-gray-500">clique, ou arraste para a grade</span>
        <span className="flex-1" />
        <button type="button" aria-label="Fechar a gaveta" onClick={onFechar}
          className="flex h-7 w-7 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-800">✕</button>
      </div>
      <div className="flex flex-col gap-2 px-3 py-2.5">
        <input className="input !h-8 w-full text-[12.5px]" placeholder="Procurar em todos" aria-label="Procurar no catálogo" value={busca} onChange={(e) => setBusca(e.target.value)} />
        {!termo && (
          <AbasPilula abas={GRUPOS_NUMEROS.map((g) => ({ key: g.grupo, label: g.grupo }))} valor={grupo} onChange={setGrupo} variante="claro" altura={28} folga={2} />
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-2 pb-3 [scrollbar-gutter:stable]">
        {!termo && fonte && <div className="px-2 pb-1 text-[10.5px] text-gray-400">{fonte}</div>}
        {lista.map((d) => {
          const na = ids.includes(d.id);
          const n = todos?.[d.id];
          return (
            <button key={d.id} type="button" disabled={na} draggable={!na}
              onDragStart={(e) => { e.dataTransfer.setData('text/plain', `novo:${d.id}`); e.dataTransfer.effectAllowed = 'copy'; }}
              onClick={() => onAcrescentar(d.id)}
              className={`grid h-[38px] w-full grid-cols-[14px_minmax(0,1fr)_auto_56px] items-center gap-2 rounded-[7px] px-2 text-left text-[12.5px] ${
                na ? 'cursor-default text-gray-400' : 'cursor-grab text-gray-800 hover:bg-gray-50 active:cursor-grabbing'}`}>
              <span aria-hidden="true" className="text-[11px] text-gray-400">{na ? '' : '⠿'}</span>
              <span className="flex min-w-0 items-center gap-2">
                <Icone def={d} tam={18} />
                <span className="truncate">{d.nome}</span>
                {na && <span className="shrink-0 text-[11px]">· na grade</span>}
                {termo && !na && <span className="shrink-0 text-[11px] text-gray-400">{d.grupo}</span>}
              </span>
              <span className={`whitespace-nowrap text-right tabular-nums ${na ? '' : 'text-gray-500'}`}>{n ? n.valorTxt : '…'}</span>
              <Curvinha n={n} />
            </button>
          );
        })}
        {!lista.length && <p className="px-2 py-4 text-[12px] text-gray-400">Nada com “{busca}”.</p>}
      </div>
      <p className="border-t border-gray-100 px-4 py-2.5 text-[11.5px] leading-snug text-gray-500">
        Clicar acrescenta no fim; arrastando, ele entra antes ou depois do cartão em que soltar.
      </p>
    </aside>,
    document.body,
  );
}

