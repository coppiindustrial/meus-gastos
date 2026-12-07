import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SidePanel from '../SidePanel.jsx';
import Tooltip from '../Tooltip.jsx';
import Toggle from '../Toggle.jsx';
import MenuContexto from '../MenuContexto.jsx';
import { IconPreferencias } from '../icons.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import useEscape from '../../lib/useEscape.js';
import { atualizarAporte, marcarVencimentoVisto } from '../../api/carteira.js';
import { AREAS, TIPOS, quando } from '../../lib/notificacoes.js';

// A GAVETA DAS NOTIFICAÇÕES (07/12/2026). O DESENHO É O DO GESTOR, MEDIDO NO PIXEL NO PRINT DE LÁ (o mockup
// "Notificações · igual à do Gestor", a pedido: "deixe exatamente igual"): o título de 15px numa faixa de 56px, as abas
// de 12px com o número numa bolinha e o sublinhado da aba inteira, os filtros por área numa faixa própria mais escura, e
// cada aviso com a bolinha de 7px NA COR DA ÁREA (a lida é um anel), o ícone de 22px, só o assunto em semibold, a linha
// de baixo com o número que importa em destaque (`destaque`, o azul-esverdeado do nº do orçamento de lá) e o QUANDO no
// fim dela. O novo num fundo um tom acima do lido. As cores são as variáveis `--n-*` da `.notif` (index.css): o escuro é
// o do Gestor; o claro, os mesmos degraus invertidos. As AÇÕES do aviso aparecem no hover (ou com o foco dentro dele).
// AS PREFERÊNCIAS SÃO UMA TELA PRÓPRIA (o mockup "· preferências numa tela própria", como no Gestor): as réguas trocam a
// gaveta inteira — "‹ Preferências", sem as abas nem os filtros —, entrando da direita; a seta (ou o Esc) volta à lista,
// que entra pela esquerda na aba e no filtro em que estava.
// As abas: A FAZER (o que pede você), PARA SABER (passa sozinho) e ARQUIVADAS (o que você arquivou e o que foi resolvido
// nos 30 dias). Clicar no aviso o marca lido e leva à tela; a bolinha alterna lido / não lido. `movel`: a folha do
// celular, sem o cabeçalho (a folha tem o dela), sem as preferências e sem as ações.
// As contas em `lib/notificacoes.js`; os dados em `useNotificacoes`.
export const EVENTO_CARTEIRA = 'meusgastos:carteira'; // a Renda fixa aberta relê a carteira

const ABAS = [{ key: 'fazer', label: 'A fazer' }, { key: 'saber', label: 'Para saber' }, { key: 'arquivadas', label: 'Arquivadas' }];
const AREA = Object.fromEntries(AREAS.map((a) => [a.key, a]));
// a bolinha: um tom mais vivo que o ícone da área (como no Gestor: a bolinha é da área)
const PONTO = { rf: '#8b5cf6', rv: '#14b8a6', gf: '#f97316', im: '#3b82f6', pd: '#a3a3a3' };
const BOTAO = 'inline-flex h-[24px] items-center rounded-[6px] border px-[9px] text-[11.5px] font-medium transition-colors';
const SEC = `${BOTAO} border-gray-300 bg-white text-gray-700 hover:bg-gray-50`;
const PRI = `${BOTAO} inverte-no-escuro border-transparent bg-gray-900 text-white hover:bg-gray-700`;
const LINHA_FORTE = 'border-b border-[color:var(--n-linha-forte)]';

function BotaoIcone({ rotulo, onClick, children, dica = true }) {
  const b = (
    <button type="button" aria-label={rotulo} onClick={onClick}
      className="grid h-[26px] w-[26px] place-items-center rounded-[6px] text-[color:var(--n-icone)] transition-colors hover:bg-[var(--n-icone-hover)] hover:text-[color:var(--n-titulo)]">
      {children}
    </button>
  );
  return dica ? <Tooltip label={rotulo}>{b}</Tooltip> : b;
}
const IconX = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden="true"><path d="M1 1l8 8M9 1L1 9" /></svg>
);

export function ConteudoNotificacoes({ n, onFechar, movel = false }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [aba, setAba] = useState('fazer');
  const [area, setArea] = useState('todos');
  const [tela, setTela] = useState('lista'); // 'lista' | 'pref'
  const [voltou, setVoltou] = useState(false); // a lista entra pela esquerda só depois de voltar das preferências
  const [menu, setMenu] = useState(null);
  const [fazendo, setFazendo] = useState(null);
  const voltar = () => { setTela('lista'); setVoltou(true); };
  useEscape(tela === 'pref', voltar); // nas preferências, o Esc volta à lista (e não fecha a gaveta)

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

  if (tela === 'pref') {
    return (
      <div className="notif-vem-dir flex min-h-0 flex-1 flex-col">
        <div className={`flex h-[57px] shrink-0 items-center gap-[6px] pl-[20px] pr-[16px] ${LINHA_FORTE}`}>
          <BotaoIcone rotulo="Voltar às notificações" onClick={voltar}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
          </BotaoIcone>
          <h2 className="flex-1 text-[15px] font-semibold text-[color:var(--n-titulo)]">Preferências</h2>
          <BotaoIcone rotulo="Fechar" onClick={onFechar} dica={false}><IconX /></BotaoIcone>
        </div>
        <Preferencias n={n} />
      </div>
    );
  }

  return (
    <div className={`flex min-h-0 flex-1 flex-col ${voltou ? 'notif-vem-esq' : ''}`}>
      {!movel && (
        <div className={`flex h-[57px] shrink-0 items-center pl-[28px] pr-[16px] ${LINHA_FORTE}`}>
          <h2 className="flex-1 text-[15px] font-semibold text-[color:var(--n-titulo)]">Notificações</h2>
          <BotaoIcone rotulo="Fechar" onClick={onFechar} dica={false}><IconX /></BotaoIcone>
        </div>
      )}
      {/* AS ABAS, com o número de novos numa bolinha, e o ··· e as preferências à direita */}
      <div className={`flex h-[37px] shrink-0 items-stretch gap-[5px] pl-[21px] pr-[16px] ${LINHA_FORTE}`}>
        {ABAS.map((x) => {
          const q = x.key === 'arquivadas' ? 0 : novosDa(x.key);
          const on = aba === x.key;
          return (
            <button key={x.key} type="button" onClick={() => { setAba(x.key); setArea('todos'); }} aria-pressed={on}
              className={`relative flex items-center gap-[8px] px-[7px] text-[12px] transition-colors ${on ? 'font-semibold text-[color:var(--n-titulo)]' : 'text-[color:var(--n-aba)] hover:text-[color:var(--n-titulo)]'}`}>
              {x.label}
              {q > 0 && (
                <span className={`inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-full px-[5px] text-[10.5px] font-bold tabular-nums ${on ? 'bg-[var(--n-bola-on)] text-[color:var(--n-bola-on-txt)]' : 'bg-[var(--n-bola)] text-[color:var(--n-bola-txt)]'}`}>{q}</span>
              )}
              {on && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--n-sublinha)]" />}
            </button>
          );
        })}
        <span className="flex-1" />
        {!movel && (
          <div className="flex items-center">
            <Tooltip label="Mais ações">
              <button type="button" aria-label="Mais ações" onClick={(e) => abrirMenu(e.currentTarget)}
                className="grid h-[26px] w-[26px] place-items-center rounded-[6px] text-[color:var(--n-icone)] transition-colors hover:bg-[var(--n-icone-hover)] hover:text-[color:var(--n-titulo)]">
                <svg width="13" height="3" viewBox="0 0 13 3" fill="currentColor" aria-hidden="true"><circle cx="1.5" cy="1.5" r="1.3" /><circle cx="6.5" cy="1.5" r="1.3" /><circle cx="11.5" cy="1.5" r="1.3" /></svg>
              </button>
            </Tooltip>
            <BotaoIcone rotulo="Preferências" onClick={() => setTela('pref')}><IconPreferencias /></BotaoIcone>
          </div>
        )}
      </div>

      {/* OS FILTROS POR ÁREA, com quantos, numa faixa própria */}
      <div className={`flex h-[33px] shrink-0 items-center gap-[1px] overflow-x-auto bg-[var(--n-filtros)] px-[20px] ${LINHA_FORTE}`}>
        {[{ key: 'todos', label: 'Todos', qtd: daAba.length }, ...areas].map((x) => {
          const on = (area === 'todos' && x.key === 'todos') || area === x.key;
          return (
            <button key={x.key} type="button" onClick={() => setArea(x.key)} aria-pressed={on}
              className={`inline-flex h-[24px] shrink-0 items-center gap-[6px] rounded-[6px] px-[10px] text-[12px] transition-colors ${on ? 'bg-[var(--n-chip-on)] font-medium text-[color:var(--n-chip-on-txt)]' : 'text-[color:var(--n-chip)] hover:text-[color:var(--n-titulo)]'}`}>
              {x.label}<span className={`tabular-nums ${on ? 'text-[color:var(--n-chip-on-qtd)]' : 'text-[color:var(--n-chip-qtd)]'}`}>{x.qtd}</span>
            </button>
          );
        })}
      </div>

      <div className="notif-rola min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        {!lista.length ? (
          <p className="px-[28px] py-10 text-center text-[13px] text-[color:var(--n-sub)]">
            {aba === 'fazer' ? 'Nada pedindo você agora.' : aba === 'saber' ? 'Nada nos próximos dias.' : 'Nada arquivado nos últimos 30 dias.'}
          </p>
        ) : lista.map((a) => {
          const ar = AREA[a.area];
          const acoes = acoesDe(a);
          return (
            <div key={a.chave}
              className={`group/aviso flex items-start border-b border-[color:var(--n-linha)] pb-[13px] pl-[17px] pr-[33px] pt-[12px] transition-colors hover:bg-[var(--n-hover)] ${a.nova ? 'bg-[var(--n-novo)]' : ''}`}>
              <Tooltip label={a.resolvido ? 'Resolvido' : a.nova ? 'Marcar como lida' : 'Marcar como não lida'}>
                <button type="button" disabled={a.resolvido} onClick={() => n.marcar([a], a.nova)}
                  aria-label={a.nova ? 'Marcar como lida' : 'Marcar como não lida'}
                  className="mr-[5px] mt-[3px] grid h-[15px] w-[15px] shrink-0 place-items-center rounded-full">
                  <span className={`h-[7px] w-[7px] rounded-full ${a.nova ? '' : 'border border-[color:var(--n-anel)]'}`}
                    style={a.nova ? { background: PONTO[a.area] ?? ar?.cor } : undefined} />
                </button>
              </Tooltip>
              <span className="mr-[9px] grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full text-[9px] font-bold text-white"
                style={{ background: ar?.cor }} aria-hidden="true">{ar?.sigla}</span>
              <div className="min-w-0 flex-1">
                <button type="button" onClick={() => abrir(a)} className="block w-full text-left">
                  <span className={`block text-[13px] leading-[18px] ${a.nova ? 'text-[color:var(--n-texto)]' : 'text-[color:var(--n-lido)]'}`}>
                    <b className={`font-semibold ${a.nova ? 'text-[color:var(--n-forte)]' : 'text-[color:var(--n-lido-forte)]'}`}>{a.forte}</b>{a.resto}
                  </span>
                  <span className="mt-[3px] flex items-baseline text-[12px] leading-[16px] text-[color:var(--n-sub)]">
                    <span className="min-w-0 flex-1 truncate">
                      {ar?.label}<span className="mx-[6px]">·</span>
                      {a.destaque && <b className="mr-[5px] font-semibold text-[color:var(--n-destaque)]">{a.destaque}</b>}
                      {a.sub}
                    </span>
                    <span className="w-[80px] shrink-0 text-center">{quando(a.data, n.hoje)}</span>
                  </span>
                  {a.citacao && <span className="mr-[64px] mt-[6px] block border-l-2 border-[color:var(--n-cita-borda)] pl-[8px] text-[12px] leading-[17px] text-[color:var(--n-cita)]">{a.citacao}</span>}
                </button>
                {acoes && <div className="mt-[8px] hidden flex-wrap gap-[6px] group-focus-within/aviso:flex group-hover/aviso:flex">{acoes}</div>}
              </div>
            </div>
          );
        })}
      </div>
      {n.semTabela && (
        <p className="shrink-0 border-t border-[color:var(--n-linha)] px-[28px] py-2 text-[11.5px] text-[color:var(--n-sub)]">
          O lido fica só neste navegador: falta aplicar a <b className="font-semibold">migration 038</b> no Supabase (SQL Editor).
        </p>
      )}
      <MenuContexto menu={menu} onFechar={() => setMenu(null)} />
    </div>
  );
}

// AS PREFERÊNCIAS: o aviso do Windows e cada tipo de aviso, ligado ou não (no ritmo da lista: seções em 11px maiúsculo,
// linhas de 44px com o separador fino)
function Preferencias({ n }) {
  const fora = new Set(n.desligados);
  const alternar = (k) => n.setDesligados(fora.has(k) ? n.desligados.filter((x) => x !== k) : [...n.desligados, k]);
  const w = n.windows;
  const secao = 'px-[28px] pb-[6px] pt-[16px] text-[11px] font-semibold uppercase tracking-wide text-[color:var(--n-sub)]';
  const linha = 'flex min-h-[44px] items-center gap-4 border-b border-[color:var(--n-linha)] pl-[28px] pr-[24px]';
  return (
    <div className="notif-rola min-h-0 flex-1 overflow-y-auto pb-4">
      <p className={secao}>Aviso do Windows</p>
      <div className={`${linha} border-t py-[9px]`}>
        <div className="min-w-0 flex-1">
          <span className="block text-[13px] text-[color:var(--n-texto)]">Avisar quando chegar algo a fazer</span>
          <span className="mt-[2px] block text-[12px] text-[color:var(--n-sub)]">
            {!w.suporta ? 'Este navegador não mostra avisos.'
              : w.permissao === 'denied' ? 'O navegador bloqueou os avisos deste site: libere no cadeado da barra de endereço.'
                : 'Com uma aba do app aberta, mesmo escondida. Sem valores no aviso.'}
          </span>
        </div>
        <Toggle checked={w.ligado} disabled={!w.suporta || w.permissao === 'denied'} onChange={(v) => w.ligar(v)} rotulo="Aviso do Windows" compacto />
      </div>
      {['fazer', 'saber'].map((aba) => (
        <div key={aba}>
          <p className={secao}>{aba === 'fazer' ? 'A fazer' : 'Para saber'}</p>
          {TIPOS.filter((t) => t.aba === aba).map((t, i) => (
            <div key={t.key} className={`${linha} ${i === 0 ? 'border-t' : ''}`}>
              <span className="min-w-0 flex-1 text-[13px] text-[color:var(--n-texto)]">{t.label}</span>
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
      <div className="notif flex min-h-0 flex-1 flex-col overflow-hidden">
        {aberta && <ConteudoNotificacoes n={n} onFechar={onFechar} />}
      </div>
    </SidePanel>
  );
}
