import { useMemo, useState } from 'react';
import Modal from '../Modal.jsx';
import SelectSimples from '../SelectSimples.jsx';
import AbasPilula from '../AbasPilula.jsx';
import { Alca } from '../PecasCadastro.jsx';
import Variacao from '../graficos/Variacao.jsx';
import { CartaoKpi, ICONES } from '../graficos/CartoesResumo.jsx';
import { useConfirmacao } from '../../context/ConfirmContext.jsx';
import { useListaArrastavel } from '../../lib/useListaArrastavel.js';
import { varCor } from '../../lib/varCor.js';
import {
  CATALOGO_NUMEROS, GRUPOS_NUMEROS, PADRAO_NUMEROS, curvasDe, numeroDoCatalogo, opcaoDe, variacoesDe,
} from '../../lib/numerosHoje.js';

// OS NÚMEROS DE HOJE (05/12/2026, o mockup "Menu, Indicadores, números de hoje e o rodapé do extrato", aprovado): o primeiro
// bloco dos Indicadores do jeito da pessoa — o que aparece, em que ordem e como. `NumerosHoje` desenha (os três desenhos:
// cartões com curva · compactos · fita); `ModalNumerosHoje` escolhe. As contas: `lib/numerosHoje.js`.

const ROTULO_CURVA = { '30d': '30 dias', '12m': '12 meses', nenhuma: 'Nenhuma' };
const ROTULO_VAR = { dia: 'No dia', '12m': 'Em 12 meses', nenhuma: 'Nenhuma' };
const DESENHOS = [
  { key: 'cartoes', rotulo: 'Cartões com curva', dica: 'O número, a variação e a curva embaixo' },
  { key: 'compactos', rotulo: 'Compactos', dica: 'Só o número e a variação: cabem mais' },
  { key: 'fita', rotulo: 'Fita', dica: 'Uma linha só, lado a lado' },
];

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

const colunas = (porLinha, minimo) => (porLinha === 'auto' ? `repeat(auto-fit, minmax(${minimo}px, 1fr))` : `repeat(${porLinha}, minmax(0, 1fr))`);

// `numeros`: [{ def, valor, valorTxt, sub, variacao, curva, formatar, tituloBalao }] · `layout` · `porLinha` · `movel`
export function NumerosHoje({ numeros, layout, porLinha, movel = false, onEscolher }) {
  if (!numeros.length) {
    return (
      <div className="flex items-center justify-center gap-3 rounded-[10px] border border-dashed border-gray-300 px-4 py-5 text-[12.5px] text-gray-500">
        Nenhum número escolhido.
        {onEscolher && <button type="button" className="btn-secondary !py-1 !text-[12px]" onClick={onEscolher}>Escolher os números</button>}
      </div>
    );
  }
  if (layout === 'fita') {
    return (
      <div className="card flex overflow-x-auto !rounded-[10px] [&>*+*]:border-l [&>*+*]:border-gray-100">
        {numeros.map((n) => (
          <div key={n.def.id} className="flex min-w-[150px] flex-1 flex-col gap-0.5 px-3.5 py-2.5" title={n.sub ?? undefined}>
            <span className="flex items-center gap-1.5 truncate text-[11px] font-semibold text-gray-500">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: n.def.cor }} />{n.def.nome}
            </span>
            <span className="flex items-center gap-2">
              <span className="whitespace-nowrap text-[15px] font-semibold tabular-nums tracking-[-0.02em] text-gray-900">{n.valorTxt}</span>
              <Pilula n={n} />
            </span>
          </div>
        ))}
      </div>
    );
  }
  const grade = { gridTemplateColumns: movel ? 'repeat(2, minmax(0, 1fr))' : colunas(porLinha, layout === 'compactos' ? 150 : 180) };
  if (layout === 'compactos') {
    return (
      <div className="grid gap-2.5" style={grade}>
        {numeros.map((n) => (
          <div key={n.def.id} className="card flex min-w-0 flex-col gap-0.5 !rounded-[10px] px-3 py-2.5 transition-colors hover:border-gray-300" title={n.sub ?? undefined}>
            <span className="flex items-center gap-2">
              <Icone def={n.def} tam={20} />
              <span className="truncate text-[11.5px] font-semibold text-gray-600">{n.def.nome}</span>
              <span className="flex-1" />
              <span className="hidden sm:inline-flex"><Pilula n={n} /></span>
            </span>
            <span className="whitespace-nowrap text-[16px] font-semibold tabular-nums tracking-[-0.02em] text-gray-900">{n.valorTxt}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="grid gap-3" style={grade}>
      {numeros.map((n) => (
        <CartaoKpi key={n.def.id} compacto icone={n.def.icone} cor={n.def.cor} rotulo={n.def.nome} valor={n.valorTxt}
          variacao={n.variacao ? arred(n.variacao) : null} sobeBom={n.def.sobeBom} sufixoVariacao={n.variacao?.unidade === 'p.p.' ? ' p.p.' : '%'}
          tituloVariacao={n.variacao ? tituloVar(n.variacao) : undefined}
          sub={n.sub} serie={n.curva.map(([d, v]) => ({ competencia: d, valor: v }))} formatar={n.formatar}
          tituloBalao={(i) => n.tituloBalao(n.curva[i]?.[0] ?? '')} />
      ))}
    </div>
  );
}

// ------------------------------------------------------------ o pop-up
// À ESQUERDA o catálogo (a busca e os grupos, com a fonte de cada um), À DIREITA os escolhidos na ordem (a alça ⠿) com a
// curva e a variação de cada um, EMBAIXO o desenho e quantos por linha. "Voltar ao padrão" devolve os cinco de antes.
export function ModalNumerosHoje({ escolha, onSalvar, onClose }) {
  const confirmar = useConfirmacao();
  const [rasc, setRasc] = useState(() => ({ ...escolha, ids: [...escolha.ids], opcoes: { ...escolha.opcoes } }));
  const [busca, setBusca] = useState('');
  const mudou = JSON.stringify(rasc) !== JSON.stringify(escolha);
  const arrasto = useListaArrastavel({ ids: rasc.ids, onReordenar: (ids) => setRasc((r) => ({ ...r, ids })) });

  const alternar = (id) => setRasc((r) => ({ ...r, ids: r.ids.includes(id) ? r.ids.filter((x) => x !== id) : [...r.ids, id] }));
  const opcao = (id, campo, valor) => setRasc((r) => ({ ...r, opcoes: { ...r.opcoes, [id]: { ...r.opcoes[id], [campo]: valor } } }));
  const fechar = async () => {
    if (mudou && !(await confirmar({ titulo: 'Descartar as mudanças?', texto: 'Os números escolhidos ainda não foram salvos.', confirmar: 'Descartar', perigo: true }))) return;
    onClose();
  };
  const termo = busca.trim().toLowerCase();
  const grupos = useMemo(() => GRUPOS_NUMEROS.map((g) => ({
    ...g, itens: CATALOGO_NUMEROS.filter((n) => n.grupo === g.grupo && (!termo || `${n.nome} ${n.grupo}`.toLowerCase().includes(termo))),
  })).filter((g) => g.itens.length), [termo]);

  return (
    <Modal open onClose={fechar} title="Os números de hoje" subtitulo="O que aparece, em que ordem e como" maxWidth="max-w-[980px]" padding="p-0">
      <div className="grid max-h-[62vh] min-h-[360px] grid-cols-[300px_1fr] overflow-hidden">
        <div className="flex min-h-0 flex-col border-r border-gray-100">
          <div className="px-4 pb-2 pt-3">
            <input className="input !h-8 w-full text-[12.5px]" placeholder="Procurar no catálogo" aria-label="Procurar no catálogo" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <div className="min-h-0 flex-1 overflow-auto px-2 pb-3 [scrollbar-gutter:stable]">
            {grupos.map((g) => (
              <div key={g.grupo} className="mb-1.5">
                <div className="flex items-baseline gap-2 px-2 pb-1 pt-2">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wide text-gray-500">{g.grupo}</span>
                  <span className="text-[10.5px] text-gray-400">{g.fonte}</span>
                </div>
                {g.itens.map((n) => {
                  const marcado = rasc.ids.includes(n.id);
                  return (
                    <label key={n.id} className="flex h-[30px] cursor-pointer items-center gap-2.5 rounded-[6px] px-2 text-[12.5px] text-gray-700 hover:bg-gray-50">
                      <input type="checkbox" className="h-[14px] w-[14px] accent-gray-800" checked={marcado} onChange={() => alternar(n.id)} />
                      <Icone def={n} tam={18} />
                      <span className={marcado ? 'font-medium text-gray-900' : ''}>{n.nome}</span>
                    </label>
                  );
                })}
              </div>
            ))}
            {!grupos.length && <p className="px-2 py-4 text-[12px] text-gray-400">Nada com “{busca}”.</p>}
          </div>
        </div>
        <div className="flex min-h-0 flex-col">
          <div className="flex items-baseline gap-2 px-4 pb-2 pt-3.5">
            <span className="text-[12.5px] font-semibold text-gray-800">Na ordem em que aparecem</span>
            <span className="text-[11.5px] text-gray-400">{rasc.ids.length} {rasc.ids.length === 1 ? 'número' : 'números'} · arraste ⠿ para mudar</span>
          </div>
          <div className="grid grid-cols-[24px_1fr_130px_130px_28px] items-center gap-x-2 border-b border-gray-100 px-4 pb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-gray-400">
            <span /><span>Número</span><span>Curva</span><span>Variação</span><span />
          </div>
          <div ref={arrasto.containerRef} className="min-h-0 flex-1 overflow-auto px-4 [scrollbar-gutter:stable]">
            {rasc.ids.map((id) => {
              const def = numeroDoCatalogo(id);
              const o = opcaoDe(rasc, id);
              const curvas = curvasDe(def); const vars = variacoesDe(def);
              return (
                <div key={id} {...arrasto.itemProps(id)} className={`group/linha grid h-[40px] grid-cols-[24px_1fr_130px_130px_28px] items-center gap-x-2 border-b border-gray-100 ${arrasto.dragId === id ? 'opacity-40' : ''}`}>
                  <Alca props={arrasto.alcaProps(id)} rotulo="Arraste para mudar a ordem" />
                  <span className="flex min-w-0 items-center gap-2 text-[12.5px] text-gray-800"><Icone def={def} tam={18} /><span className="truncate">{def.nome}</span><span className="truncate text-[11px] text-gray-400">{def.grupo}</span></span>
                  <SelectSimples compacto value={o.curva}
                    onChange={(v) => opcao(id, 'curva', v)} opcoes={curvas.map((c) => ({ value: c, label: ROTULO_CURVA[c] }))} />
                  <SelectSimples compacto value={o.variacao}
                    onChange={(v) => opcao(id, 'variacao', v)} opcoes={vars.map((c) => ({ value: c, label: ROTULO_VAR[c] }))} />
                  <button type="button" aria-label={`Tirar ${def.nome}`} title="Tirar" onClick={() => alternar(id)}
                    className="flex h-[24px] w-[24px] items-center justify-center rounded-[5px] text-gray-400 hover:bg-gray-100 hover:text-gray-700">✕</button>
                </div>
              );
            })}
            {!rasc.ids.length && <p className="py-6 text-center text-[12px] text-gray-400">Marque no catálogo o que quer ver.</p>}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3 border-t border-gray-100 px-4 py-3.5">
        <div>
          <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-gray-400">O desenho</div>
          <div className="flex gap-2">
            {DESENHOS.map((d) => (
              <button key={d.key} type="button" title={d.dica} aria-pressed={rasc.layout === d.key} onClick={() => setRasc((r) => ({ ...r, layout: d.key }))}
                className={`flex w-[132px] flex-col gap-1.5 rounded-[8px] border px-2.5 py-2 text-left text-[12px] transition-colors ${
                  rasc.layout === d.key ? 'border-gray-800 bg-gray-50 font-semibold text-gray-900' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}>
                <Miniatura tipo={d.key} />{d.rotulo}
              </button>
            ))}
          </div>
        </div>
        <div className={rasc.layout === 'fita' ? 'pointer-events-none opacity-40' : ''}>
          <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-gray-400">Por linha</div>
          <AbasPilula abas={[{ key: 'auto', label: 'Auto' }, { key: '4', label: '4' }, { key: '5', label: '5' }, { key: '6', label: '6' }]}
            valor={rasc.porLinha} onChange={(v) => setRasc((r) => ({ ...r, porLinha: v }))} variante="claro" altura={28} folga={2} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-gray-200 bg-hx-f9fafb px-4 py-3">
        <button type="button" className="btn-secondary" onClick={() => setRasc({ ...PADRAO_NUMEROS, ids: [...PADRAO_NUMEROS.ids], opcoes: {} })}>Voltar ao padrão</button>
        <span className="text-[12px] text-gray-500">Fica guardado neste navegador.</span>
        <span className="flex-1" />
        <button type="button" className="btn-secondary" onClick={fechar}>Cancelar</button>
        <button type="button" className="btn-primary" disabled={!mudou} onClick={() => onSalvar(rasc)}>Salvar</button>
      </div>
    </Modal>
  );
}

// o desenho de cada opção, em miniatura
function Miniatura({ tipo }) {
  const cx = 'rounded-[3px] border border-gray-200 bg-white';
  if (tipo === 'fita') return <span className={`flex h-[34px] items-center gap-1 px-1 ${cx}`}>{[0, 1, 2, 3].map((i) => <span key={i} className="h-2 flex-1 rounded-sm bg-gray-200" />)}</span>;
  return (
    <span className="grid h-[34px] grid-cols-3 gap-1">
      {[0, 1, 2].map((i) => (
        <span key={i} className={`flex flex-col justify-between p-1 ${cx}`}>
          <span className="h-1.5 w-3/4 rounded-sm bg-gray-300" />
          {tipo === 'cartoes' ? <svg viewBox="0 0 20 8" className="h-2 w-full" preserveAspectRatio="none" aria-hidden="true"><polyline points="0,7 5,4 10,5 15,2 20,3" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-gray-400" /></svg> : <span className="h-1.5 w-1/2 rounded-sm bg-gray-200" />}
        </span>
      ))}
    </span>
  );
}
