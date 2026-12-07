import { exigir, supabase } from './supabase.js';
import { lsGet, lsSet } from '../lib/storage.js';

// AS NOTIFICAÇÕES LIDAS E ARQUIVADAS (07/12/2026, migration 038, `notificacoes_lidas`): só a CHAVE do aviso, o `nivel`
// (nos de contagem: quantos havia quando foi lido) e se foi arquivado — nunca o texto nem um valor. Os avisos saem do que
// o app já sabe (`lib/notificacoes.js`). SEM A 038, o lido fica neste navegador (`notif_lidas`: só as chaves, que são ids
// e nomes de tipo, como os "Abertos recentemente" da busca), e `semTabela` avisa.
// O mapa devolvido: { [chave]: { nivel, arquivada } }.
const LS = 'notif_lidas';
const semTabela = (err) => /notificacoes_lidas|schema cache|does not exist/i.test(err?.message ?? '');
let soLocal = false;

const lerLocal = () => { try { return JSON.parse(lsGet(LS)) || {}; } catch { return {}; } };
const gravarLocal = (mapa) => lsSet(LS, JSON.stringify(mapa));

export async function listarLidas() {
  if (soLocal) return { lidas: lerLocal(), semTabela: true };
  try {
    const linhas = await exigir(supabase.from('notificacoes_lidas').select('chave, nivel, arquivada'));
    return { lidas: Object.fromEntries(linhas.map((l) => [l.chave, { nivel: l.nivel, arquivada: l.arquivada }])), semTabela: false };
  } catch (err) {
    if (!semTabela(err)) throw err;
    soLocal = true;
    return { lidas: lerLocal(), semTabela: true };
  }
}

// grava várias de uma vez: [{ chave, nivel?, arquivada? }] (o que não vier fica como estava no mapa `atuais`)
export async function gravarLidas(linhas, atuais = {}) {
  if (!linhas.length) return;
  const cheias = linhas.map((l) => ({
    chave: l.chave,
    nivel: l.nivel !== undefined ? l.nivel : atuais[l.chave]?.nivel ?? null,
    arquivada: l.arquivada !== undefined ? l.arquivada : atuais[l.chave]?.arquivada ?? false,
  }));
  if (soLocal) {
    const m = lerLocal();
    cheias.forEach((l) => { m[l.chave] = { nivel: l.nivel, arquivada: l.arquivada }; });
    gravarLocal(m);
    return;
  }
  await exigir(supabase.from('notificacoes_lidas').upsert(cheias.map((l) => ({ ...l, lida_em: new Date().toISOString() })), { onConflict: 'user_id,chave' }));
}

// "marcar como não lida": a linha sai
export async function apagarLidas(chaves) {
  if (!chaves.length) return;
  if (soLocal) {
    const m = lerLocal();
    chaves.forEach((c) => { delete m[c]; });
    gravarLocal(m);
    return;
  }
  await exigir(supabase.from('notificacoes_lidas').delete().in('chave', chaves));
}
