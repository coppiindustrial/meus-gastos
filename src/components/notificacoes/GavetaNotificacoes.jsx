import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SidePanel from '../SidePanel.jsx';
import Tooltip from '../Tooltip.jsx';
import Toggle from '../Toggle.jsx';
import MenuContexto from '../MenuContexto.jsx';
import { IconConfig } from '../icons.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { atualizarAporte, marcarVencimentoVisto } from '../../api/carteira.js';
import { AREAS, TIPOS, quando } from '../../lib/notificacoes.js';

// A GAVETA DAS NOTIFICAÇÕES (07/12/2026, o mockup "Renda fixa · notificações, conferir e a contagem", opção A — NO JEITO
// DO GESTOR: o título com o X, as abas embaixo dele, o ··· e o ⚙ à direita das abas, os filtros por área com quantos e a
// lista com a bolinha de lido, o ícone redondo da área, o título em negrito, a linha cinza e a citação). As abas: A FAZER
// (o que pede você), PARA SABER (passa sozinho) e ARQUIVADAS (o que você arquivou e o que foi resolvido nos 30 dias).
// Clicar no aviso o marca lido e leva à tela (a linha acesa, na Renda fixa); a bolinha alterna lido / não lido. No hover,
// as ações do aviso — o reaplicado: "Está certo" (tira o conferir) e "Corrigir o valor…" (abre o Editar aporte); o
// vencimento: "Visto". `movel`: a folha do celular, só com a bolinha e o clique (as ações são do computador).
// As contas em `lib/notificacoes.js`; os dados em `useNotificacoes`.
export const EVENTO_CARTEIRA = 'meusgastos:carteira'; // a Renda fixa aberta relê a carteira

const ABAS = [{ key: 'fazer', label: 'A fazer' }, { key: 'saber', label: 'Para saber' }, { key: 'arquivadas', label: 'Arquivadas' }];
const AREA = Object.fromEntries(AREAS.map((a) => [a.key, a]));
const BOTAO = 'inline-flex h-[26px] items-center rounded-[7px] border px-2.5 text-[11.5px] font-semibold transition-colors';
const SEC = `${BOTAO} border-gray-300 bg-white text-gray-700 hover:bg-gray-50`;
const PRI = `${BOTAO} inverte-no-escuro border-transparent bg-gray-900 text-white hover:bg-gray-700`;

export function ConteudoNotificacoes({ n, onFechar, movel = false }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [aba, setAba] = useState('fazer');
  const [area, setArea] = useState('todos');
  const [ajustes, setAjustes] = useState(false);
  const [menu, setMenu] = useState(null);
  const [fazendo, setFazendo] = useState(null);

  const porAba = useMemo(() => ({
    fazer: n.avisos.filter((a) => a.aba === 'fazer' && !a.arquivada),
    saber: n.avisos.filter((a) => a.aba === 'saber' && !a.arquivada),
    arquivadas: [...n.avisos.filter((a) => a.arquivada), ...n.resolvidos.map((a) => ({ ...a, resolvido: true, nova: false }))],
  }), [n.avisos, n.resolvidos]);
  const daAba = porAba[aba];
  const areas = AREAS.map((a) => ({ ...a, qtd: daAba.filter((x) => x.area === a.key).length })).filter((a) => a.qtd);
  const lista = area === 'todos' || !areas.some((a) => a.key === area) ? daAba : daAba.filter((x) => x.area === area);
  const novosDa = (k) => porAba[k].filter((a) => a.nova).length;

  const abrir = (a) => {
    if (!a.resolvido) n.marcar([a]);
    onFechar();
    navigate(a.link);
  };
  const avisarCarteira = () => window.dispatchEvent(new Event(EVENTO_CARTEIRA));
  const fazer = async (a, oque) => {
    setFazendo(a.chave);
    try {
      if (oque === 'certo') {
        await atualizarAporte(a.ap.id, { conferir: false });
        if (a.de && 'vencimento_visto' in a.de && !a.de.vencimento_visto) await marcarVencimentoVisto([a.de.id]);
        toast.success(`${a.inv.nome}: conferido.`);
      } else if (oque === 'visto') {
        await marcarVencimentoVisto([a.ap.id]);
        toast.success(`${a.inv.nome}: visto.`);
      }
      n.marcar([a]);
      avisarCarteira();
    } catch (err) { toast.error(err.message); }
    setFazendo(null);
  };
  const ir = (a, para) => { n.marcar([a]); onFechar(); navigate(para); };

  const acoesDe = (a) => {
    if (movel) return null;
    if (a.resolvido) return null;
    if (a.arquivada) return [<button key="d" type="button" className={SEC} onClick={() => n.arquivar(a, false)}>Desarquivar</button>];
    const arq = <button key="arq" type="button" className={SEC} onClick={() => n.arquivar(a, true)}>Arquivar</button>;
    const ocupado = fazendo === a.chave;
    if (a.tipo === 'conferir') {
      return [
        <button key="ok" type="button" className={PRI} disabled={ocupado} onClick={() => fazer(a, 'certo')}>Está certo</button>,
        <button key="corr" type="button" className={SEC} onClick={() => ir(a, `${a.link}&editar=1`)}>Corrigir o valor…</button>, arq,
      ];
    }
    if (a.tipo === 'venceu' && a.reaplicar) return [<button key="ab" type="button" className={PRI} onClick={() => ir(a, a.link)}>Abrir a Renda fixa</button>, arq];
    if (a.tipo === 'venceu') {
      return [
        <button key="v" type="button" className={PRI} disabled={ocupado} onClick={() => fazer(a, 'visto')}>Visto</button>,
        <button key="ver" type="button" className={SEC} onClick={() => ir(a, a.link)}>Ver na Renda fixa</button>, arq,
      ];
    }
    const rot = { fixos: 'Lançar…', importar: 'Importar…', revisar: 'Revisar…' }[a.tipo];
    if (rot) return [<button key="ab" type="button" className={PRI} onClick={() => ir(a, a.link)}>{rot}</button>, arq];
    return null;
  };

  const abrirMenu = (el) => {
    const r = el.getBoundingClientRect();
    const naoLidas = daAba.filter((a) => a.nova && !a.resolvido);
    setMenu({ direita: r.right, y: r.bottom + 4, itens: [
      { rotulo: 'Marcar todas como lidas', sub: ABAS.find((x) => x.key === aba).label, desabilitado: !naoLidas.length, motivo: !naoLidas.length ? 'nenhuma nova' : undefined, onEscolher: () => n.marcar(naoLidas) },
    ] });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* AS ABAS, com o ··· e o ⚙ à direita (as do Gestor) */}
      <div className="flex shrink-0 items-end gap-5 border-b border-gray-200 px-5">
        {ABAS.map((x) => {
          const q = x.key === 'arquivadas' ? 0 : novosDa(x.key);
          return (
            <button key={x.key} type="button" onClick={() => { setAba(x.key); setArea('todos'); }} aria-pressed={aba === x.key}
              className={`-mb-px flex h-[36px] items-center gap-1.5 border-b-2 text-[13px] transition-colors ${aba === x.key ? 'border-gray-900 font-semibold text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
              {x.label}{q > 0 && <span className="text-[11.5px] font-medium tabular-nums text-gray-400">{q}</span>}
            </button>
          );
        })}
        <span className="flex-1" />
        {!movel && (
          <div className="flex h-[36px] items-center gap-1">
            <Tooltip label="Mais ações">
              <button type="button" aria-label="Mais ações" onClick={(e) => abrirMenu(e.currentTarget)}
                className="grid h-[28px] w-[28px] place-items-center rounded-[7px] text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900">
                <svg viewBox="0 0 24 24" className="h-[16px] w-[16px]" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>
              </button>
            </Tooltip>
            <Tooltip label="O que avisar">
              <button type="button" aria-label="O que avisar" aria-pressed={ajustes} onClick={() => setAjustes((v) => !v)}
                className="grid h-[28px] w-[28px] place-items-center rounded-[7px] text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 aria-pressed:bg-gray-100 aria-pressed:text-gray-900">
                <IconConfig className="h-[16px] w-[16px]" />
              </button>
            </Tooltip>
          </div>
        )}
      </div>

      {ajustes ? (
        <Ajustes n={n} />
      ) : (
        <>
          {/* OS FILTROS POR ÁREA, com quantos */}
          {areas.length > 0 && (
            <div className="flex shrink-0 flex-wrap gap-1 px-4 py-2.5">
              {[{ key: 'todos', label: 'Todos', qtd: daAba.length }, ...areas].map((x) => {
                const on = (area === 'todos' && x.key === 'todos') || area === x.key;
                return (
                  <button key={x.key} type="button" onClick={() => setArea(x.key)} aria-pressed={on}
                    className={`inline-flex h-[26px] items-center gap-1.5 rounded-[7px] px-2.5 text-[12px] transition-colors ${on ? 'inverte-no-escuro bg-gray-900 font-semibold text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
                    {x.label}<span className={`tabular-nums ${on ? 'opacity-60' : 'text-gray-400'}`}>{x.qtd}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
            {!lista.length ? (
              <p className="px-5 py-10 text-center text-[13px] text-gray-500">
                {aba === 'fazer' ? 'Nada pedindo você agora.' : aba === 'saber' ? 'Nada nos próximos dias.' : 'Nada arquivado nos últimos 30 dias.'}
              </p>
            ) : lista.map((a) => {
              const ar = AREA[a.area];
              const acoes = acoesDe(a);
              return (
                <div key={a.chave} className="group/aviso relative flex gap-3 border-t border-gray-100 px-4 py-3 transition-colors first:border-t-0 hover:bg-gray-50">
                  <Tooltip label={a.resolvido ? 'Resolvido' : a.nova ? 'Marcar como lida' : 'Marcar como não lida'}>
                    <button type="button" disabled={a.resolvido} onClick={() => n.marcar([a], a.nova)}
                      aria-label={a.nova ? 'Marcar como lida' : 'Marcar como não lida'}
                      className="mt-[9px] grid h-[14px] w-[14px] shrink-0 place-items-center rounded-full">
                      <span className={`h-[9px] w-[9px] rounded-full border-[1.5px] ${a.nova ? 'border-hx-f59e0b bg-hx-f59e0b' : 'border-gray-400'}`} />
                    </button>
                  </Tooltip>
                  <span className="mt-0.5 grid h-[28px] w-[28px] shrink-0 place-items-center rounded-full text-[10.5px] font-bold text-white" style={{ background: ar?.cor }} aria-hidden="true">{ar?.sigla}</span>
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => abrir(a)} className="block w-full pr-12 text-left">
                      <span className={`block text-[13px] leading-snug ${a.nova ? 'text-gray-800' : 'text-gray-600'}`}>
                        <b className={a.nova ? 'font-semibold text-gray-900' : 'font-semibold text-gray-700'}>{a.forte}</b>{a.resto}
                      </span>
                      <span className="mt-0.5 block text-[12px] text-gray-500">{ar?.label} · {a.sub}</span>
                      {a.citacao && <span className="mt-1.5 block border-l-2 border-gray-300 pl-2 text-[12px] text-gray-500">{a.citacao}</span>}
                    </button>
                    {acoes && <div className="mt-2 flex flex-wrap gap-1.5">{acoes}</div>}
                  </div>
                  <span className="absolute right-4 top-3 text-[11.5px] text-gray-400">{quando(a.data, n.hoje)}</span>
                </div>
              );
            })}
          </div>
          {n.semTabela && (
            <p className="shrink-0 border-t border-gray-100 px-5 py-2 text-[11.5px] text-gray-500">
              O lido fica só neste navegador: falta aplicar a <b className="font-semibold">migration 038</b> no Supabase (SQL Editor).
            </p>
          )}
        </>
      )}
      <MenuContexto menu={menu} onFechar={() => setMenu(null)} />
    </div>
  );
}

// O ⚙: o aviso do Windows e cada tipo de aviso, ligado ou não
function Ajustes({ n }) {
  const fora = new Set(n.desligados);
  const alternar = (k) => n.setDesligados(fora.has(k) ? n.desligados.filter((x) => x !== k) : [...n.desligados, k]);
  const w = n.windows;
  const linha = 'flex items-center gap-3 border-t border-gray-100 px-5 py-2.5 first:border-t-0';
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <p className="px-5 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wide text-gray-500">Aviso do Windows</p>
      <div className={linha}>
        <div className="min-w-0 flex-1">
          <span className="block text-[13px] text-gray-800">Avisar quando chegar algo a fazer</span>
          <span className="block text-[12px] text-gray-500">
            {!w.suporta ? 'Este navegador não mostra avisos.'
              : w.permissao === 'denied' ? 'O navegador bloqueou os avisos deste site: libere no cadeado da barra de endereço.'
                : 'Com uma aba do app aberta, mesmo escondida. Sem valores no aviso.'}
          </span>
        </div>
        <Toggle checked={w.ligado} disabled={!w.suporta || w.permissao === 'denied'} onChange={(v) => w.ligar(v)} rotulo="Aviso do Windows" />
      </div>
      {['fazer', 'saber'].map((aba) => (
        <div key={aba}>
          <p className="px-5 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wide text-gray-500">{aba === 'fazer' ? 'A fazer' : 'Para saber'}</p>
          {TIPOS.filter((t) => t.aba === aba).map((t) => (
            <div key={t.key} className={linha}>
              <span className="min-w-0 flex-1 text-[13px] text-gray-800">{t.label}</span>
              <Toggle checked={!fora.has(t.key)} onChange={() => alternar(t.key)} rotulo={t.label} compacto />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export default function GavetaNotificacoes({ aberta, onFechar, n }) {
  return (
    <SidePanel open={aberta} onClose={onFechar} portal minWidth={420} maxWidth={620} storageKey="notif_largura">
      <div className="flex shrink-0 items-center px-5 pb-3 pt-5">
        <h2 className="flex-1 text-[17px] font-bold text-gray-900">Notificações</h2>
        <button type="button" onClick={onFechar} aria-label="Fechar"
          className="grid h-[30px] w-[30px] place-items-center rounded-[7px] text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900">
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      {aberta && <ConteudoNotificacoes n={n} onFechar={onFechar} />}
    </SidePanel>
  );
}
