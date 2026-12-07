import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import useEscape from '../../lib/useEscape.js';
import posicionarPopover from '../../lib/posicionarPopover.js';
import { useToast } from '../../context/ToastContext.jsx';
import { atualizarAporte, marcarVencimentoVisto } from '../../api/carteira.js';
import { noVencimento } from '../../lib/carteira.js';
import { formatBRL, parseValor } from '../../lib/dinheiro.js';
import { formatDate } from '../../lib/format.js';

// O BALÃO DO "CONFERIR" E DO "AVALIAR" (07/12/2026, a opção B do mockup "Renda fixa · notificações, conferir e a
// contagem"): a marca âmbar da linha vira botão e abre este balão, nas Movimentações e na Carteira.
//   · CONFERIR (o aporte que o app gravou sozinho no vencimento — `reaplicacoesDevidas`): a conta que ele fez (o valor do
//     dia − o IR e o IOF pela idade = o reaplicado) e o vencimento novo (o prazo do cadastro). "Está certo" tira a marca;
//     digitar o valor que o banco reaplicou e salvar corrige o aporte (e tira a marca); "Editar o aporte…" abre o pop-up
//     com todos os campos (outro prazo, outra taxa). Também marca o vencimento de antes como visto.
//   · AVALIAR (o vencimento que voltou para a conta, nos 30 dias): quanto voltou, "Visto" ou "Reaplicar…".
// `item`: o da carteira (`montarCarteira`): no conferir, o aporte NOVO; no avaliar, o que venceu. `itens`: todos (para
// achar o de antes). `acoes`: as da tela (editar, reaplicar). `onFeito`: recarregar.
const LARGURA = 380;
const ALTURA = 340;

export default function BalaoConferir({ ancora, modo, item, itens, acoes, onFechar, onFeito }) {
  const toast = useToast();
  const ref = useRef(null);
  const [pos, setPos] = useState(() => posicionarPopover(ancora, { largura: LARGURA, altura: ALTURA, alinhar: 'esquerda', gap: 6 }));
  const [texto, setTexto] = useState('');
  const [salvando, setSalvando] = useState(false);
  useEscape(true, onFechar);
  useLayoutEffect(() => {
    const refazer = () => setPos(posicionarPopover(ancora, { largura: LARGURA, altura: ref.current?.offsetHeight ?? ALTURA, alinhar: 'esquerda', gap: 6 }));
    refazer();
    window.addEventListener('resize', refazer);
    window.addEventListener('scroll', refazer, true);
    return () => { window.removeEventListener('resize', refazer); window.removeEventListener('scroll', refazer, true); };
  }, [ancora]);
  useEffect(() => {
    const fora = (e) => { if (ref.current && !ref.current.contains(e.target) && !ancora.contains(e.target)) onFechar(); };
    document.addEventListener('mousedown', fora);
    return () => document.removeEventListener('mousedown', fora);
  }, [ancora, onFechar]);

  const { ap, inv } = item;
  const anterior = modo === 'conferir' ? itens.find((x) => x.ap.id === ap.reaplicado_de) ?? null : item;
  const v = anterior ? noVencimento(anterior.inv, anterior.pos) : null;
  const reaplicado = Number(ap.valor_centavos);
  const digitado = parseValor(texto);
  const diferente = modo === 'conferir' && digitado !== null && digitado > 0 && digitado !== reaplicado;

  const marcarVisto = async (x) => { if (x && 'vencimento_visto' in x.ap && !x.ap.vencimento_visto) await marcarVencimentoVisto([x.ap.id]); };
  const feito = async (oque) => {
    setSalvando(true);
    try {
      if (oque === 'certo') {
        await atualizarAporte(ap.id, { conferir: false });
        await marcarVisto(anterior);
        toast.success(`${inv.nome}: conferido.`);
      } else if (oque === 'corrigir') {
        await atualizarAporte(ap.id, { valor_centavos: digitado, conferir: false });
        await marcarVisto(anterior);
        toast.success(`${inv.nome}: o reaplicado agora é ${formatBRL(digitado)}.`);
      } else if (oque === 'visto') {
        await marcarVencimentoVisto([ap.id]);
        toast.success(`${inv.nome}: visto.`);
      }
      onFechar();
      onFeito();
    } catch (err) {
      toast.error(err.message);
      setSalvando(false);
    }
  };

  const linha = 'flex items-baseline justify-between gap-3 py-[3px] text-[12.5px]';
  const pct = (f) => `${String(Math.round(f * 1000) / 10).replace('.', ',')}%`;
  return createPortal(
    <div ref={ref} role="dialog" aria-label={modo === 'conferir' ? 'O que conferir' : 'O vencimento'} style={{ position: 'fixed', width: LARGURA, ...pos }}
      className="z-[60] flex flex-col gap-2.5 rounded-[10px] border border-gray-300 bg-white p-4 shadow-2xl animate-pop-in">
      <b className="text-[13.5px] font-semibold text-gray-900">{modo === 'conferir' ? 'O que conferir' : `${inv.nome} venceu`}</b>
      <p className="text-[12.5px] leading-relaxed text-gray-600">
        {modo === 'conferir'
          ? <>No vencimento o app reaplicou sozinho, pela conta dele. Abra o investimento novo no banco e compare o <b className="font-semibold text-gray-800">valor aplicado</b> e o <b className="font-semibold text-gray-800">vencimento</b>.</>
          : <>O dinheiro voltou para a conta. Reaplique, se for o caso, ou marque como visto.</>}
      </p>
      <div className="rounded-[8px] border border-gray-200 bg-hx-f9fafb px-3 py-2">
        {v && (
          <>
            <div className={linha}><span className="text-gray-500">Valor no vencimento ({formatDate(v.data)})</span><b className="font-semibold tabular-nums text-gray-800">{formatBRL(v.valor)}</b></div>
            {v.ir > 0 && <div className={linha}><span className="text-gray-500">− IR ({pct(v.aliquota)} do que rendeu)</span><b className="font-semibold tabular-nums text-gray-800">{formatBRL(v.ir)}</b></div>}
            {v.iof > 0 && <div className={linha}><span className="text-gray-500">− IOF</span><b className="font-semibold tabular-nums text-gray-800">{formatBRL(v.iof)}</b></div>}
          </>
        )}
        {modo === 'conferir' ? (
          <>
            <div className={`${linha} ${v ? 'mt-1 border-t border-gray-200 pt-1.5' : ''}`}><span className="text-gray-800">= Reaplicado pelo app</span><b className="font-semibold tabular-nums text-gray-900">{formatBRL(reaplicado)}</b></div>
            {ap.vencimento && <div className={linha}><span className="text-gray-500">Vence (o prazo do cadastro)</span><b className="font-semibold tabular-nums text-gray-800">{formatDate(ap.vencimento)}</b></div>}
          </>
        ) : v && (
          <div className={`${linha} mt-1 border-t border-gray-200 pt-1.5`}><span className="text-gray-800">= Voltou para a conta</span><b className="font-semibold tabular-nums text-gray-900">{formatBRL(v.liquido)}</b></div>
        )}
      </div>
      {modo === 'conferir' && (
        <label className="flex flex-col gap-1 text-[12px] text-gray-600">
          O banco reaplicou (se for diferente)
          <input className="input text-right tabular-nums" inputMode="decimal" placeholder={formatBRL(reaplicado)} value={texto}
            onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && diferente) feito('corrigir'); }} />
        </label>
      )}
      <div className="flex justify-end gap-2 pt-0.5">
        {modo === 'conferir' ? (
          <>
            {acoes?.editar && <button type="button" className="btn-secondary" onClick={() => { onFechar(); acoes.editar(item); }}>Editar o aporte…</button>}
            {diferente
              ? <button type="button" className="btn-primary" disabled={salvando} onClick={() => feito('corrigir')}>Salvar {formatBRL(digitado)}</button>
              : <button type="button" className="btn-primary" disabled={salvando} onClick={() => feito('certo')}>Está certo</button>}
          </>
        ) : (
          <>
            {acoes?.reaplicar && <button type="button" className="btn-secondary" onClick={() => { onFechar(); acoes.reaplicar(item); }}>Reaplicar…</button>}
            <button type="button" className="btn-primary" disabled={salvando} onClick={() => feito('visto')}>Visto</button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
