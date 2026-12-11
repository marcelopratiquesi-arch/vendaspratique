import React, { useEffect, useState } from 'react';
import { KeyRound, Crown, Users, UserPlus, ShieldCheck, History, MessageCircleQuestion } from 'lucide-react';
import { tx } from '../../i18n/traduzir.js';
import PaginaAcessos from './index.jsx';
import GestaoLogins from './GestaoLogins.jsx';
import { podeVer } from '../../permissoes/catalogoPermissoes.js';
import { consumirSubaba, EVENTO_PEDIR_SUBABA } from '../../components/subAbas.js';

// ==========================================
// MENU ACESSOS (04/12/2026, decisão do dono): tudo sobre quem entra no sistema.
// Liderança · Logins · Pendentes · Permissões · Histórico. Cada pessoa vê só o que já via antes:
// o cadastro de logins e as Permissões eram de Configurações (só o Admin).
// ==========================================
const CentralAcessos = ({ usuario, acessos, ehAdmin = false, unidades = [], todasUnidades = [], colaboradores = [], podeLiberar = false }) => {
    const verCadastro = ehAdmin && podeVer(usuario, '905');
    const verPermissoes = ehAdmin && podeVer(usuario, '907');
    const pendentes = (acessos?.contas?.pedidos.length || 0) + (acessos?.mudancas?.pedidos || []).filter(x => x.pode_decidir).length + (acessos?.contas?.alertas.length || 0);
    const GRUPOS = [
        ['lideranca', tx('Liderança'), Crown, true],
        ['logins', tx('Logins'), Users, true],
        ['pendentes', tx('Pendentes'), UserPlus, true],
        ['permissoes', tx('Permissões'), ShieldCheck, verPermissoes],
        ['historico', tx('Histórico'), History, true],
        ['pergunta', tx('Pergunta de atualização'), MessageCircleQuestion, true],
    ].filter(g => g[3]);
    const [grupo, setGrupo] = useState(() => consumirSubaba('acessos') || (pendentes > 0 ? 'pendentes' : 'lideranca'));
    const [dentroLogins, setDentroLogins] = useState(verCadastro ? 'cadastro' : 'entradas');
    useEffect(() => {
        const aoPedir = (e) => { if (e.detail?.tela !== 'acessos') return; const g = consumirSubaba('acessos'); if (g) setGrupo(g); };
        window.addEventListener(EVENTO_PEDIR_SUBABA, aoPedir);
        return () => window.removeEventListener(EVENTO_PEDIR_SUBABA, aoPedir);
    }, []);
    const mostrado = GRUPOS.some(g => g[0] === grupo) ? grupo : 'lideranca';
    const comum = { acessos, ehAdmin, unidades, colaboradores, podeLiberar };
    const pilula = (ativo) => `h-10 md:h-8 px-3 rounded-lg text-[11px] font-black uppercase tracking-widest inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${ativo ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'}`;
    const gestao = (vista) => <GestaoLogins vista={vista} onVista={(v) => { if (verPermissoes || v !== 'permissoes') setGrupo(v); }} unidades={todasUnidades} emailLogado={usuario?.email} />;

    return (
        <div className="max-w-[1400px] mx-auto space-y-3 pb-10 animate-[fadeIn_0.3s_ease-out]">
            <div className="bg-white rounded-[20px] border border-slate-200 p-4 flex flex-wrap items-center gap-x-5 gap-y-3 dark:bg-slate-900 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/30"><KeyRound className="w-4 h-4" /></span>
                    <h2 className="text-xl font-black text-slate-800 tracking-tight dark:text-white">{tx('Acessos')}</h2>
                </div>
                <div className="flex bg-slate-100 p-1 rounded-xl gap-1 max-w-full overflow-x-auto custom-scrollbar dark:bg-slate-800" role="tablist" aria-label={tx('Acessos')}>
                    {GRUPOS.map(([id, rotulo, Icone]) => (
                        <button key={id} type="button" role="tab" aria-selected={mostrado === id} onClick={() => setGrupo(id)} className={pilula(mostrado === id)}>
                            <Icone className="w-3.5 h-3.5" />{rotulo}
                            {id === 'pendentes' && pendentes > 0 && <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[11px] inline-flex items-center justify-center">{pendentes}</span>}
                        </button>
                    ))}
                </div>
            </div>

            {mostrado === 'lideranca' && <PaginaAcessos key="lideranca" {...comum} somenteAbas={['lideres']} />}
            {mostrado === 'pendentes' && <PaginaAcessos key="pendentes" {...comum} somenteAbas={['pedidos', 'alertas']} />}
            {mostrado === 'historico' && <PaginaAcessos key="historico" {...comum} somenteAbas={['recentes']} />}
            {mostrado === 'pergunta' && <PaginaAcessos key="pergunta" {...comum} somenteAbas={['pergunta']} />}
            {mostrado === 'logins' && (<>
                {verCadastro && (
                    <div className="flex w-fit max-w-full overflow-x-auto bg-white border border-slate-200 p-1 rounded-xl gap-1 dark:bg-slate-900 dark:border-slate-800" role="tablist" aria-label={tx('Logins')}>
                        {[['cadastro', tx('Cadastro de logins')], ['entradas', tx('Entradas, senha e conferência')]].map(([id, r]) => (
                            <button key={id} type="button" role="tab" aria-selected={dentroLogins === id} onClick={() => setDentroLogins(id)} className={pilula(dentroLogins === id)}>{r}</button>
                        ))}
                    </div>
                )}
                {!(verCadastro && dentroLogins === 'cadastro') && <PaginaAcessos key="entradas" {...comum} somenteAbas={['logins', 'sem', 'dados']} />}
            </>)}
            {/* Uma peça só para as duas abas: o atalho "Permissões deste login" leva o login escolhido */}
            {(mostrado === 'permissoes' || (mostrado === 'logins' && verCadastro && dentroLogins === 'cadastro'))
                && gestao(mostrado === 'permissoes' ? 'permissoes' : 'logins')}
        </div>
    );
};

export default CentralAcessos;
