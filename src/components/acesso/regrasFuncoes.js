// ==========================================
// MUDAR A FUNÇÃO DE UM LÍDER (03/12/2026, etapa 2) — regras SEM banco. Teste: node scripts/teste-funcoes-lider.mjs
// O banco confere tudo de novo (acesso_mudar_funcao). de: TITULAR, ASPIRA ou TEMP.
// destino: TITULAR, ASPIRA, TEMPORARIO ou SAIR.
// ==========================================
import { normalizarEmail, postoDe } from './regrasAcesso.js';

export const NOME_FUNCAO = { TITULAR: 'Líder', ASPIRA: 'Aspira', TEMPORARIO: 'Temporário', TEMP: 'Temporário', SAIR: 'Sair' };
export const ehAdminOuMentor = (l) => ['ADMIN', 'MENTOR'].includes(String(l?.role || '').toUpperCase());

/** Botões do cartão da pessoa. Admin/Mentor marcados numa vaga: só o Admin mexe, e não viram temporários. */
export const acoesDaPessoa = ({ pessoa, de, ehAdmin = false }) => {
    if (de === 'TEMP') return ['TITULAR', 'ASPIRA'];
    const chefia = ehAdminOuMentor(pessoa);
    if (chefia && !ehAdmin) return [];
    return [de === 'TITULAR' ? 'ASPIRA' : 'TITULAR', ...(chefia ? [] : ['TEMPORARIO']), 'SAIR'];
};

/** O que a janela precisa perguntar antes de confirmar. lideres = quem está nas vagas da unidade. */
export const perguntasDaMudanca = ({ pessoa, de, destino, lideres = [], ehAdmin = false }) => {
    const eu = normalizarEmail(pessoa?.email);
    const outros = lideres.filter(l => normalizarEmail(l.email) !== eu);
    const vaga = destino === 'TITULAR' || destino === 'ASPIRA';
    const ocupante = vaga ? outros.find(l => postoDe(l) === destino) || null : null;
    const outroPosto = destino === 'TITULAR' ? 'ASPIRA' : 'TITULAR';
    const bloqueado = !!ocupante && ehAdminOuMentor(ocupante) && !ehAdmin;
    const opcoesOcupante = !ocupante || bloqueado ? [] : [
        ...(outros.some(l => postoDe(l) === outroPosto && normalizarEmail(l.email) !== normalizarEmail(ocupante.email)) ? [] : ['OUTRO_POSTO']),
        ...(ehAdminOuMentor(ocupante) ? [] : ['TEMPORARIO']),
        'SAIR',
    ];
    const aspira = de === 'TITULAR' && !vaga ? outros.find(l => postoDe(l) === 'ASPIRA') || null : null;
    return { ocupante, outroPosto, opcoesOcupante, bloqueado, aspira: aspira && (ehAdmin || !ehAdminOuMentor(aspira)) ? aspira : null };
};

/** Quem vira temporário nesta mudança (para pedir prazo e WhatsApp) ou null. */
export const quemViraTemporario = ({ pessoa, destino, ocupante, escolha }) =>
    (destino === 'TEMPORARIO' ? pessoa : escolha === 'TEMPORARIO' ? ocupante : null);

export const precisaMotivo = ({ destino, escolha }) =>
    ['TEMPORARIO', 'SAIR'].includes(destino) || ['TEMPORARIO', 'SAIR'].includes(escolha);

// Mover de unidade (etapa 3): quem está na vaga de destino e o que pode acontecer com essa pessoa
export const perguntasDoDestino = ({ posto, ocupantes = [], ehAdmin = false }) => {
    const doPosto = (p) => ocupantes.find(l => (String(l.posto || '').toUpperCase() === 'ASPIRA' ? 'ASPIRA' : 'TITULAR') === p) || null;
    const ocupante = doPosto(posto);
    const outroPosto = posto === 'TITULAR' ? 'ASPIRA' : 'TITULAR';
    if (!ocupante) return { ocupante: null, outroPosto, opcoes: [], bloqueado: false };
    const gestor = ehAdminOuMentor(ocupante);
    const opcoes = [!doPosto(outroPosto) && 'OUTRO_POSTO', !gestor && 'TEMPORARIO', 'SAIR'].filter(Boolean);
    return { ocupante, outroPosto, opcoes, bloqueado: gestor && !ehAdmin };
};
