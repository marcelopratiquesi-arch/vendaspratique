// ==========================================
// IMPORTAÇÃO DO FATURAMENTO DO TECACE — cobrança nas Pendências (decisão do dono, 12/12/2026)
// Todo dia útil (segunda a sexta), a partir das 7h, a planilha "Faturamento" do Tecace de cada unidade tem que estar
// importada (Alunos → Smart Paste) ATÉ ONTEM (na segunda, até a sexta). Vale a partir de 11/12/2026 (todas as unidades).
// Como o sistema sabe: pela data de pagamento MAIS RECENTE guardada da unidade (alunos_pagamentos_tecace). Subir um
// arquivo velho não resolve, e subir o mesmo arquivo de novo também não muda nada. Só leitura: nada aqui grava.
// ==========================================
import { supabase } from '../../supabaseClient.js';
import { normalizar } from '../AnaliseVendas/movimentoTecace.js';

export const INICIO_COBRANCA_IMPORTACAO = '2026-12-11';
export const HORA_COBRANCA_IMPORTACAO = 7;

const paraIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Dia que a planilha precisa cobrir agora (iso), ou null se hoje não é cobrado (antes das 7h, sábado, domingo, antes do início). */
export const diaExigidoImportacao = (agora = new Date()) => {
    const dow = agora.getDay(); // 0 domingo ... 6 sábado
    if (dow === 0 || dow === 6 || agora.getHours() < HORA_COBRANCA_IMPORTACAO) return null;
    const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
    d.setDate(d.getDate() - (dow === 1 ? 3 : 1)); // segunda: até a sexta
    const iso = paraIso(d);
    return iso >= INICIO_COBRANCA_IMPORTACAO ? iso : null;
};

/** Pendência da unidade: null = em dia (ou hoje não é cobrado). `ate` = último dia importado (null = nunca importou). */
export const importacaoDaUnidade = (ate, agora = new Date()) => {
    const exigido = diaExigidoImportacao(agora);
    if (!exigido) return null;
    const ultimo = ate ? String(ate).slice(0, 10) : null;
    if (ultimo && ultimo >= exigido) return null;
    return { exigido, ate: ultimo, nunca: !ultimo };
};

/** Último dia importado de cada unidade: { UNIDADE_SEM_ACENTO: 'aaaa-mm-dd' | null }. null no geral = não deu para ler (não cobra). */
export const lerImportacoes = async (unidades = []) => {
    try {
        const pares = await Promise.all(unidades.map(async (nome) => {
            const { data, error } = await supabase.from('alunos_pagamentos_tecace').select('data')
                .eq('unidade', normalizar(nome)).order('data', { ascending: false }).limit(1);
            if (error) throw error;
            return [normalizar(nome), data?.[0]?.data || null];
        }));
        return Object.fromEntries(pares);
    } catch (e) {
        console.warn('Pendências: não deu para ler as importações do Tecace', e?.message || e);
        return null;
    }
};

// Pedido para abrir o Smart Paste (botão "Importar" da cobrança): a tela Alunos consome ao abrir ou ao receber o aviso
let importacaoPedida = false;
export const EVENTO_PEDIR_IMPORTACAO = 'pedir-importacao-alunos';
export const pedirImportacaoAlunos = () => { importacaoPedida = true; window.dispatchEvent(new Event(EVENTO_PEDIR_IMPORTACAO)); };
export const consumirImportacaoPedida = () => { const p = importacaoPedida; importacaoPedida = false; return p; };
