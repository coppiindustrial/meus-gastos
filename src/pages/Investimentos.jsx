import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CabecalhoPagina from '../components/CabecalhoPagina.jsx';
import Tooltip from '../components/Tooltip.jsx';
import MenuContexto from '../components/MenuContexto.jsx';
import ListaVazia from '../components/ListaVazia.jsx';
import { PageLoading } from '../components/Spinner.jsx';
import { IconLapis, IconMais, IconSeta } from '../components/icons.jsx';
import TabelaCarteira from '../components/patrimonio/TabelaCarteira.jsx';
import ModalAporte from '../components/patrimonio/ModalAporte.jsx';
import ModalResgate from '../components/patrimonio/ModalResgate.jsx';
import ModalResgateInvestimento from '../components/patrimonio/ModalResgateInvestimento.jsx';
import ModalCadastroCarteira from '../components/patrimonio/ModalCadastroCarteira.jsx';
import ListaMovimentos from '../components/patrimonio/ListaMovimentos.jsx';
import BalaoConferir from '../components/patrimonio/BalaoConferir.jsx';
import { pendentesDaRendaFixa } from '../lib/notificacoes.js';
import AbasPilula from '../components/AbasPilula.jsx';
import { lsGet, lsSet } from '../lib/storage.js';
import AvisoSemTaxas from '../components/patrimonio/AvisoSemTaxas.jsx';
import useCarteira from '../components/patrimonio/useCarteira.js';
import { useNoCelular } from '../lib/celular.js';
import { useToast } from '../context/ToastContext.jsx';
import { useConfirmacao } from '../context/ConfirmContext.jsx';
import { excluirAporte, excluirLote, excluirResgate, marcarNaoReaplicar } from '../api/carteira.js';
import { noVencimento, nomeDoTipoDe, rotuloTaxa } from '../lib/carteira.js';
import { exportCsv } from '../lib/exportCsv.js';
import { formatBRL } from '../lib/dinheiro.js';
import { formatDate } from '../lib/format.js';

// OS INVESTIMENTOS (07/11/2026, a carteira do zero: o mockup "Carteira por aportes", tabela A). Dois cadastros e uma
// conta só: o ✎ abre o CADASTRO dos investimentos (o que cada um é: nome, instituição, tipo, taxa, resgate); "Lançar
// aporte" é o gesto do dia a dia (dinheiro novo, ou o que já estava aplicado: o total do banco e quanto já rendeu); na
// linha de cada aporte, RESGATAR, EDITAR e EXCLUIR. O valor de hoje de cada aporte é a conta pelo CDI de cada dia
// (`lib/carteira.js`); o painel do Patrimônio lê os mesmos dados (`useCarteira`). No celular, só ler.
// O VENCIMENTO (08/11/2026, migration 022): o "Reaplicar" do encerrado abre o aporte novo já com o LÍQUIDO do dia (o
// valor menos o IR, como o automático do investimento que reaplica sozinho); excluir um aporte REAPLICADO marca o de antes
// como "voltou para a conta" (`nao_reaplicar`), senão o app o reaplicaria de novo na próxima vez que abrisse.
// AS MOVIMENTAÇÕES (16/11/2026, a opção A do mockup "Histórico da renda fixa"): a aba ao lado da Carteira, com tudo o que
// entrou e saiu (`ListaMovimentos`). Lá se EDITA um resgate já feito: o de um aporte abre o `ModalResgate` com ele; o
// pedido repartido, o `ModalResgateInvestimento` preenchido, e salvar refaz o pedido. A aba é lembrada em `rf_aba`.
// O NÚMERO NA PÍLULA "Movimentações" (07/12/2026, a opção B do mockup "Renda fixa · notificações, conferir e a contagem"): os
// reaplicados para conferir e os vencimentos para avaliar (`pendentesDaRendaFixa`, o mesmo do menu e do sino).
const abasCom = (n) => [{ key: 'carteira', label: 'Carteira' }, {
  key: 'movimentos', medida: n, aria: n ? `Movimentações, ${n} a conferir` : undefined,
  label: n ? <span className="inline-flex items-center gap-1.5">Movimentações<span className="inline-grid h-[18px] min-w-[18px] place-items-center rounded-full bg-hx-fdf3d9 px-1.5 text-[11px] font-semibold tabular-nums text-hx-9a6f00">{n}</span></span> : 'Movimentações',
}];
const ICONE = 'flex h-9 items-center justify-center text-gray-600 transition-colors hover:bg-gray-50 active:bg-gray-200';

export default function Investimentos() {
  const toast = useToast();
  const confirmar = useConfirmacao();
  const movel = useNoCelular();
  const d = useCarteira();
  const [cadastro, setCadastro] = useState(false);
  const [aporte, setAporte] = useState(null); // { investimento_id?, aporte?, reaplicar? }
  const [resgate, setResgate] = useState(null); // { item, editando? }: o item da carteira (e o resgate gravado, ao editar)
  const [resgateInv, setResgateInv] = useState(null); // { x, editando? }: o resgate repartido (o "Resgatar" da linha do investimento)
  const [aba, setAbaEstado] = useState(() => (lsGet('rf_aba') === 'movimentos' ? 'movimentos' : 'carteira'));
  const setAba = (v) => { lsSet('rf_aba', v); setAbaEstado(v); };
  const [encerrados, setEncerrados] = useState(false);
  const [mais, setMais] = useState(null);
  const maisAberto = useRef(false);
  // QUEM LEVA A UM INVESTIMENTO (o ↗ das linhas do Patrimônio, 05/12/2026) manda `?inv=` e, se for um aporte, `&aporte=`:
  // a carteira abre a instituição e o investimento, rola até a linha e a acende. Lido uma vez e tirado do endereço.
  const [params, setParams] = useSearchParams();
  const [realce, setRealce] = useState(null);
  const [editarDoEndereco, setEditarDoEndereco] = useState(null); // o "Corrigir o valor…" do sino: `&editar=1`
  const [conferir, setConferir] = useState(null); // o balão do "conferir" da Carteira: { ancora, item }
  useEffect(() => {
    const inv = params.get('inv');
    if (!inv) return;
    setRealce({ inv, aporte: params.get('aporte'), n: Date.now() });
    if (params.get('editar') && params.get('aporte')) setEditarDoEndereco(params.get('aporte'));
    setAbaEstado('carteira');
    setParams({}, { replace: true });
  }, [params, setParams]);

  if (d.carregando) return (<div><CabecalhoPagina titulo="Renda fixa" /><PageLoading /></div>);
  if (d.semMigration) {
    return (
      <div>
        <CabecalhoPagina titulo="Renda fixa" />
        <p className="mt-4 max-w-2xl rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-800">
          Falta aplicar a <b className="font-semibold">migration 020</b> (a carteira do zero): no Supabase, SQL Editor, cole o arquivo
          <code className="mx-1">supabase/migrations/020_carteira_do_zero.sql</code> e clique em Run. Depois, recarregue esta tela.
        </p>
      </div>
    );
  }
  const { carteira } = d;
  if (editarDoEndereco) {
    const ap = d.aportes.find((a) => a.id === editarDoEndereco);
    setEditarDoEndereco(null);
    if (ap && !movel) setAporte({ aporte: ap });
  }
  const qtdConferir = pendentesDaRendaFixa({ cadastro: d.cadastro, aportes: d.aportes, resgates: d.resgates }, d.hoje);
  const ABAS = abasCom(qtdConferir);
  const recarregar = () => d.carregar();
  const aportesPorInv = d.aportes.reduce((m, a) => ({ ...m, [a.investimento_id]: (m[a.investimento_id] ?? 0) + 1 }), {});
  const com022 = d.cadastro.some((i) => 'no_vencimento' in i);
  const com023 = d.cadastro.some((i) => 'vence_dia_util' in i);
  const com025 = d.cadastro.some((i) => 'indexador' in i);
  const qtdInv = carteira.grupos.reduce((s, g) => s + g.investimentos.length, 0);
  const qtdAportes = carteira.grupos.reduce((s, g) => s + g.investimentos.reduce((t, x) => t + x.aportes.length, 0), 0);
  const t = carteira.total;

  const acoes = movel ? null : {
    aportar: (inv) => setAporte({ investimento_id: inv.id }),
    editar: (item) => setAporte({ aporte: item.ap }),
    conferir: (item, ancora) => setConferir((c) => (c?.item === item ? null : { item, ancora })),
    resgatar: (item) => setResgate({ item }),
    resgatarInvestimento: (x) => setResgateInv({ x }),
    // o resgate de um movimento (a aba Movimentações): o pedido repartido no pop-up dele; o de um aporte, no do aporte
    editarResgate: (m) => {
      if (m.lote) {
        const x = carteira.grupos.flatMap((g) => g.investimentos).find((y) => y.inv.id === m.inv.id) ?? { inv: m.inv, aportes: [] };
        setResgateInv({ x, editando: { lote: m.lote, data: m.data, partes: m.partes.map((p) => ({ aporte_id: p.ap.id, sai: p.sai, chega: p.imp?.chega ?? p.sai })) } });
        return;
      }
      const item = carteira.itens.find((i) => i.ap.id === m.ap.id);
      setResgate({ item: { ...item, resgates: item.resgates.filter((r) => r.id !== m.r.id) }, editando: m.r });
    },
    excluirResgate: async (m) => {
      const n = m.partes.length;
      const ok = await confirmar({ titulo: 'Excluir o resgate?', confirmar: 'Excluir', perigo: true,
        texto: `O resgate de ${formatBRL(m.saiu)} em ${formatDate(m.data)} (${m.inv.nome}) sai${n > 1 ? ` dos ${n} aportes` : ''}, e o dinheiro volta a render. Não se desfaz.` });
      if (!ok) return;
      try {
        if (m.lote) await excluirLote(m.lote); else await excluirResgate(m.r.id);
        toast.success('Resgate excluído.');
        recarregar();
      } catch (err) { toast.error(err.message); }
    },
    reaplicar: (item) => {
      const v = noVencimento(item.inv, item.pos);
      setAporte({ investimento_id: item.inv.id, reaplicar: { de: com022 ? item.ap.id : null, data: v.data, valor: v.liquido, venc: v } });
    },
    excluir: async (item) => {
      const { ap, inv, resgates } = item;
      const data = ap.origem === 'antigo' ? ap.aplicado_em ?? ap.data : ap.data;
      const deAntes = ap.reaplicado_de ? d.aportes.find((a) => a.id === ap.reaplicado_de) : null;
      const ok = await confirmar({
        titulo: 'Excluir o aporte?', perigo: true, confirmar: 'Excluir',
        texto: `O aporte de ${formatDate(data)} em ${inv.nome} (${formatBRL(Number(ap.valor_centavos))}) sai da carteira${resgates.length ? `, com ${resgates.length === 1 ? 'o resgate' : `os ${resgates.length} resgates`} dele` : ''}. Os outros aportes não mudam.`
          + (deAntes ? ` Ele é a reaplicação do vencimento de ${formatDate(ap.data)}: aquele aporte fica como "voltou para a conta", e o app não o reaplica de novo.` : '')
          + ' Não se desfaz.',
      });
      if (!ok) return;
      try {
        if (deAntes) await marcarNaoReaplicar([deAntes.id]);
        await excluirAporte(ap.id);
        toast.success('Aporte excluído.');
        recarregar();
      } catch (err) { toast.error(err.message); }
    },
  };

  const exportar = () => {
    const linhas = carteira.grupos.flatMap((g) => g.investimentos.flatMap((x) => x.aportes.map((item) => ({ g, x, item }))));
    exportCsv('carteira', linhas, [
      { key: 'inst', label: 'Instituição', map: (r) => r.g.instituicao },
      { key: 'inv', label: 'Investimento', map: (r) => r.x.inv.nome },
      { key: 'tipo', label: 'Tipo', map: (r) => nomeDoTipoDe(r.x.inv) },
      { key: 'taxa', label: 'Rende', map: (r) => rotuloTaxa(r.x.inv.taxa, r.x.inv.indexador) },
      { key: 'origem', label: 'Aporte', map: (r) => (r.item.ap.origem === 'antigo' ? 'já estava aplicado' : 'dinheiro novo') },
      { key: 'data', label: 'Data do aporte', tipo: 'data', map: (r) => (r.item.ap.origem === 'antigo' ? r.item.ap.aplicado_em ?? '' : r.item.ap.data) },
      { key: 'venc', label: 'Vencimento', tipo: 'data', map: (r) => r.item.ap.vencimento ?? '' },
      { key: 'aplicado', label: 'Aplicado', tipo: 'dinheiro', map: (r) => r.item.pos.aplicado / 100 },
      { key: 'vale', label: 'Vale hoje', tipo: 'dinheiro', map: (r) => r.item.pos.vale / 100 },
      { key: 'rendeu', label: 'Rendeu', tipo: 'dinheiro', map: (r) => r.item.pos.rendeu / 100 },
      { key: 'ir', label: 'IR ≈', tipo: 'dinheiro', map: (r) => r.item.pos.ir / 100 },
      { key: 'iof', label: 'IOF ≈', tipo: 'dinheiro', map: (r) => r.item.pos.iof / 100 },
      { key: 'liq', label: 'Líquido ≈', tipo: 'dinheiro', map: (r) => r.item.pos.liquido / 100 },
    ]);
  };
  const abrirMais = (el) => {
    // rente à CAIXA dos botões (o pai do ▾): a borda direita do menu na dela, logo abaixo
    const r = el.parentElement.getBoundingClientRect();
    setMais({ direita: r.right, y: r.bottom + 4, titulo: 'Mais ações', itens: [
      { rotulo: 'Exportar a carteira (CSV)', sub: 'cada aporte: aplicado, vale hoje, rendeu, IR', desabilitado: !qtdAportes, motivo: !qtdAportes ? 'nenhum aporte' : undefined, onEscolher: exportar },
      { rotulo: encerrados ? 'Esconder os encerrados' : 'Mostrar os encerrados', sub: 'os que venceram ou foram resgatados inteiros', desabilitado: !carteira.encerrados.length, motivo: !carteira.encerrados.length ? 'nenhum encerrado' : undefined, onEscolher: () => setEncerrados((e) => !e) },
    ] });
  };

  const vazio = !d.cadastro.length;
  return (
    <div>
      <CabecalhoPagina titulo="Renda fixa"
        acessorio={!vazio && <span className="text-sm text-gray-500">{qtdInv} em {carteira.grupos.length} {carteira.grupos.length === 1 ? 'instituição' : 'instituições'} · {formatBRL(t.vale)}</span>}
        acoes={!movel && <>
          {/* O GRUPO DO DRE: ✎ o cadastro · ▾ mais ações (o nome no tooltip), e o gesto do dia a dia ao lado */}
          <div className="inline-flex overflow-hidden rounded-md border border-gray-300 bg-white">
            <Tooltip label="Cadastro dos investimentos">
              <button type="button" aria-label="Cadastro dos investimentos" onClick={() => setCadastro(true)} className={`${ICONE} w-[38px]`}><IconLapis className="h-3.5 w-3.5" /></button>
            </Tooltip>
            <Tooltip label="Mais ações">
              <button type="button" aria-label="Mais ações" aria-haspopup="menu" aria-expanded={!!mais}
                onMouseDown={() => { maisAberto.current = !!mais; }}
                onClick={(e) => { if (maisAberto.current || mais) { maisAberto.current = false; setMais(null); } else abrirMais(e.currentTarget); }}
                className={`${ICONE} w-[28px] border-l border-gray-200 ${mais ? 'bg-gray-100' : ''}`}>
                <IconSeta className={`transition-transform duration-200 ease-out ${mais ? 'rotate-180' : ''}`} />
              </button>
            </Tooltip>
          </div>
          {vazio
            ? <button type="button" className="btn-primary" onClick={() => setCadastro(true)}>Cadastrar investimentos</button>
            : <button type="button" className="btn-primary" onClick={() => setAporte({})}><IconMais className="h-[11px] w-[11px]" />Lançar aporte</button>}
        </>} />

      {d.semTaxas && <AvisoSemTaxas onTentar={d.tentarTaxas} className="mt-4" />}

      {vazio ? (
        <div className="mt-6 max-w-2xl">
          <ListaVazia>
            Comece pelo cadastro: o nome de cada investimento, a instituição, o tipo e a taxa (em % do CDI). Depois, "Lançar aporte":
            o dinheiro novo com a data, o valor e o vencimento; o que já estava aplicado, com o total que o banco mostra hoje e quanto ele já rendeu.
          </ListaVazia>
        </div>
      ) : (
        <>
          {/* SEM OS CARTÕES DE RESUMO (08/11/2026, a pedido): o vale hoje, o aplicado, o rendeu e o líquido moram no
              Patrimônio, que é onde se analisa; aqui é a tabela de lançar (o Total dela fecha a conta) */}
          <div className="mt-4">
            {aba === 'carteira'
              ? <TabelaCarteira carteira={carteira} hoje={d.hoje} movel={movel} acoes={acoes} realce={realce} mostrarEncerrados={encerrados} onEncerrados={() => setEncerrados((e) => !e)}
                inicio={<AbasPilula abas={ABAS} valor={aba} onChange={setAba} variante="claro" altura={31} folga={3} lembrar="rf_aba" />} />
              : <ListaMovimentos carteira={carteira} cadastro={d.cadastro} movel={movel} acoes={acoes} hoje={d.hoje} onFeito={recarregar}
                inicio={<AbasPilula abas={ABAS} valor={aba} onChange={setAba} variante="claro" altura={31} folga={3} lembrar="rf_aba" />} />}
          </div>
          {movel && <p className="mt-2 text-xs text-gray-500">Lançar, resgatar e editar ficam no computador.</p>}
        </>
      )}

      <MenuContexto menu={mais} onFechar={() => setMais(null)} />
      {conferir && (
        <BalaoConferir ancora={conferir.ancora} modo="conferir" item={conferir.item} itens={carteira.itens} acoes={acoes}
          onFechar={() => setConferir(null)} onFeito={recarregar} />
      )}
      {cadastro && (
        <ModalCadastroCarteira cadastro={d.cadastro} aportes={d.aportes} aportesPorInv={aportesPorInv} hoje={d.hoje} com022={com022 || !d.cadastro.length} com023={com023 || !d.cadastro.length} com025={com025 || !d.cadastro.length}
          tipos={d.tipos} onTiposSalvos={recarregar} onFechar={() => setCadastro(false)} onSalvo={() => { setCadastro(false); recarregar(); }} />
      )}
      {aporte && (
        <ModalAporte inicial={aporte} cadastro={d.cadastro} cal={carteira.cal} hoje={d.hoje}
          resgates={aporte.aporte ? d.resgates.filter((r) => r.aporte_id === aporte.aporte.id) : []} todosResgates={d.resgates}
          onCadastro={() => { setAporte(null); setCadastro(true); }}
          onFechar={() => setAporte(null)} onSalvo={(ficar) => { if (!ficar) setAporte(null); recarregar(); }} />
      )}
      {resgateInv && (
        <ModalResgateInvestimento x={resgateInv.x} editando={resgateInv.editando ?? null} cal={carteira.cal} hoje={d.hoje}
          itens={carteira.itens.filter((i) => i.inv.id === resgateInv.x.inv.id)
            .map((i) => (resgateInv.editando ? { ...i, resgates: i.resgates.filter((r) => r.lote !== resgateInv.editando.lote) } : i))}
          onFechar={() => setResgateInv(null)} onSalvo={() => { setResgateInv(null); recarregar(); }} />
      )}
      {resgate && (
        <ModalResgate item={resgate.item} editando={resgate.editando ?? null} cal={carteira.cal} hoje={d.hoje} onFechar={() => setResgate(null)} onSalvo={() => { setResgate(null); recarregar(); }} />
      )}
    </div>
  );
}
