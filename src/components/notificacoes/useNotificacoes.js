import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listarCarteira } from '../../api/carteira.js';
import { listarProventos } from '../../api/rendaVariavel.js';
import { apagarLidas, gravarLidas, listarLidas } from '../../api/notificacoes.js';
import { EVENTO_DADOS } from '../../api/supabase.js';
import {
  avisosDaRendaFixa, avisosDosContadores, avisosDosProventos, contarNovos, montarAvisos, niveisParaBaixar,
  pendentesDaRendaFixa, textoDoAvisoDoSistema,
} from '../../lib/notificacoes.js';
import { lsGet, lsSet } from '../../lib/storage.js';
import { todayISO } from '../../lib/format.js';

// AS NOTIFICAÇÕES (07/12/2026): o que o sino da barra lateral mostra. Lê a carteira da renda fixa (sem o CDI: só as marcas
// e as datas dos aportes), os proventos e o que já foi lido; junta com os números do menu (`contadores`, de
// `useContadores`). Relê depois de qualquer gravação (`EVENTO_DADOS`, esperando a rajada acabar), como os números do menu.
// Cada leitura falha sozinha: sem ela, só faltam aqueles avisos.
// O AVISO DO WINDOWS (o `Notification` do navegador, com uma aba do app aberta): ligado no ⚙ da gaveta (`notif_windows`);
// avisa cada aviso NOVO do "A fazer" uma vez por navegador (`notif_avisados`: só as chaves). Na primeira vez, o que já
// existia não avisa (senão subiriam todos de uma vez).
const ESPERA = 800;
const MAX_AVISADOS = 300;
const lerLista = (k) => { try { const v = JSON.parse(lsGet(k)); return Array.isArray(v) ? v : null; } catch { return null; } };

export default function useNotificacoes(ativo, contadores) {
  const navigate = useNavigate();
  const [carteira, setCarteira] = useState(null);
  const [proventos, setProventos] = useState(null);
  const [lidas, setLidas] = useState({});
  const [semTabela, setSemTabela] = useState(false);
  const [desligados, setDesligadosEstado] = useState(() => lerLista('notif_desligados') ?? []);
  const [windows, setWindowsEstado] = useState(() => lsGet('notif_windows') === '1');
  const hoje = todayISO();

  useEffect(() => {
    if (!ativo) return undefined;
    let vivo = true;
    let tempo = null;
    const ler = () => {
      listarCarteira().then((c) => { if (vivo) setCarteira(c); }).catch(() => {});
      listarProventos().then((p) => { if (vivo) setProventos(p); }).catch(() => {});
      listarLidas().then((r) => { if (vivo) { setLidas(r.lidas); setSemTabela(r.semTabela); } }).catch(() => {});
    };
    const depois = () => { clearTimeout(tempo); tempo = setTimeout(ler, ESPERA); };
    ler();
    window.addEventListener(EVENTO_DADOS, depois);
    return () => { vivo = false; clearTimeout(tempo); window.removeEventListener(EVENTO_DADOS, depois); };
  }, [ativo]);

  const rf = useMemo(() => (carteira ? avisosDaRendaFixa(carteira, hoje) : { avisos: [], resolvidos: [] }), [carteira, hoje]);
  const brutos = useMemo(() => [
    ...rf.avisos,
    ...avisosDosContadores(contadores, hoje),
    ...avisosDosProventos(proventos, hoje),
  ], [rf, contadores, proventos, hoje]);
  const avisos = useMemo(() => montarAvisos({ avisos: brutos, lidas, desligados }), [brutos, lidas, desligados]);
  const novos = contarNovos(avisos);
  // os três números do menu já chegaram (antes disso, um "0" seria só falta de leitura)
  const prontos = ['fixos', 'importar', 'revisar'].every((k) => contadores[k] !== undefined);
  const rendaFixa = useMemo(() => (carteira ? pendentesDaRendaFixa(carteira, hoje) : 0), [carteira, hoje]);

  // o nível dos de contagem desce junto com o número (ver `niveisParaBaixar`)
  const lidasRef = useRef(lidas);
  lidasRef.current = lidas;
  useEffect(() => {
    if (!ativo || !prontos) return;
    const baixar = niveisParaBaixar(brutos, lidas);
    if (!baixar.length) return;
    setLidas((l) => ({ ...l, ...Object.fromEntries(baixar.map((b) => [b.chave, { ...l[b.chave], nivel: b.nivel }])) }));
    gravarLidas(baixar, lidasRef.current).catch(() => {});
  }, [ativo, brutos, lidas, prontos]);

  // ------------------------------------------------------------ ler, arquivar
  const marcar = useCallback((lista, lida = true) => {
    const itens = lista.filter(Boolean);
    if (!itens.length) return;
    if (lida) {
      const linhas = itens.map((a) => ({ chave: a.chave, nivel: a.nivel ?? null }));
      setLidas((l) => ({ ...l, ...Object.fromEntries(linhas.map((x) => [x.chave, { ...l[x.chave], nivel: x.nivel, arquivada: l[x.chave]?.arquivada ?? false }])) }));
      gravarLidas(linhas, lidasRef.current).catch(() => {});
    } else {
      const chaves = itens.map((a) => a.chave);
      setLidas((l) => { const n = { ...l }; chaves.forEach((c) => { delete n[c]; }); return n; });
      apagarLidas(chaves).catch(() => {});
    }
  }, []);
  const arquivar = useCallback((a, sim = true) => {
    const linha = { chave: a.chave, nivel: a.nivel ?? null, arquivada: sim };
    setLidas((l) => ({ ...l, [a.chave]: { nivel: linha.nivel, arquivada: sim } }));
    gravarLidas([linha], lidasRef.current).catch(() => {});
  }, []);
  const setDesligados = useCallback((lista) => { lsSet('notif_desligados', JSON.stringify(lista)); setDesligadosEstado(lista); }, []);

  // ------------------------------------------------------------ o aviso do Windows
  const suporta = typeof window !== 'undefined' && 'Notification' in window;
  const [permissao, setPermissao] = useState(() => (suporta ? Notification.permission : 'denied'));
  const ligarWindows = useCallback(async (sim) => {
    if (!sim) { lsSet('notif_windows', '0'); setWindowsEstado(false); return; }
    if (!suporta) return;
    let p = Notification.permission;
    if (p === 'default') p = await Notification.requestPermission();
    setPermissao(p);
    const ok = p === 'granted';
    lsSet('notif_windows', ok ? '1' : '0');
    setWindowsEstado(ok);
  }, [suporta]);
  useEffect(() => {
    if (!ativo || !carteira || !prontos) return;
    const pendentes = avisos.filter((a) => a.aba === 'fazer' && a.nova && !a.arquivada);
    const avisados = lerLista('notif_avisados');
    if (avisados === null) { lsSet('notif_avisados', JSON.stringify(pendentes.map((a) => a.chave))); return; }
    const ja = new Set(avisados);
    const novosAgora = pendentes.filter((a) => !ja.has(a.chave));
    if (!novosAgora.length) return;
    lsSet('notif_avisados', JSON.stringify([...avisados, ...novosAgora.map((a) => a.chave)].slice(-MAX_AVISADOS)));
    if (!windows || !suporta || Notification.permission !== 'granted') return;
    novosAgora.slice(0, 3).forEach((a) => {
      try {
        const n = new Notification('Minhas Finanças', { body: textoDoAvisoDoSistema(a), tag: a.chave, icon: `${import.meta.env.BASE_URL}pwa-192x192.png` });
        n.onclick = () => { window.focus(); navigate(a.link); n.close(); };
      } catch { /* o navegador recusou: fica no sino */ }
    });
  }, [ativo, carteira, prontos, avisos, windows, suporta, navigate]);

  return {
    avisos, resolvidos: rf.resolvidos, novos, rendaFixa, semTabela, hoje,
    marcar, arquivar, desligados, setDesligados,
    windows: { ligado: windows && permissao === 'granted', permissao, suporta, ligar: ligarWindows },
  };
}
