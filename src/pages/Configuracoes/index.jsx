import React from 'react';
import { Settings, DatabaseBackup } from 'lucide-react';
import AbaBackup from './AbaBackup.jsx';
import { consumirPedidoBackup } from './backup.js';
import { tx } from '../../i18n/traduzir.js';

// ==========================================
// CONFIGURAÇÕES (só o Admin). Desde 04/12/2026 (decisão do dono) fica só o Backup:
// logins, entradas e permissões foram para o menu Acessos; unidades já estavam em Cadastros.
// ==========================================
const Configuracoes = ({ emailLogado = '', nomeLogado = '' }) => {
    consumirPedidoBackup(); // o aviso de backup ao entrar pede esta tela; aqui já é o Backup
    return (
        <div className="space-y-4 animate-[fadeIn_0.3s_ease-out] max-w-[1400px] mx-auto pb-10">
            <div className="bg-white rounded-[20px] border border-slate-200 p-4 flex items-center gap-2.5 dark:bg-slate-900 dark:border-slate-800">
                <span className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/30"><Settings className="w-4 h-4" /></span>
                <div className="min-w-0">
                    <h2 className="text-xl font-black text-slate-800 tracking-tight leading-tight dark:text-white">{tx('Configurações')}</h2>
                    <p className="text-[11px] font-semibold text-slate-500 inline-flex items-center gap-1 dark:text-slate-400"><DatabaseBackup className="w-3.5 h-3.5" />{tx('Backup · só o Admin')}</p>
                </div>
            </div>
            <AbaBackup nomeLogado={nomeLogado} emailLogado={emailLogado} />
        </div>
    );
};

export default Configuracoes;
