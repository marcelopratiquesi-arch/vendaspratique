// ==========================================
// RENOVAÇÕES (TECACE) — menu Alunos (10/12/2026, plano aprovado pelo dono)
// Pelos pagamentos da planilha de Faturamento: quem renova nos próximos 30 dias (inclui a última parcela)
// e quem está sem pagamento há mais de 35 dias. Só leitura; respeita a unidade do topo.
// ==========================================
import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Loader2, Copy } from 'lucide-react';
import Janela from '../../components/celular/Janela.jsx';
import { buscarResumosDaUnidade } from './pagamentosTecace.js';
import { DIAS_RENOVA_EM_BREVE, DIAS_ATIVO_PAGAMENTO } from './faturamentoTecace.js';
import { EtiquetaPlanoTecace } from './PlanoTecace.jsx';
import { dataCurta, textoAvisoSemSql } from './planoTecaceTela.js';
import { formatarCPF, copiarTextoSeguro } from './utils.js';
import { normUni } from '../CadastroGeral/importacaoAlunos.js';
import { avisar } from '../../components/avisar.js';
import { tx, localeAtual } from '../../i18n/traduzir.js';

const ABAS = [
    { id: 'RENOVA', rotulo: 'Renovam em 30 dias' },
    { id: 'PAROU', rotulo: 'Sem pagamento há mais de 35 dias' },
];

const JanelaRenovacoesTecace = ({ unidade, unidadesPermitidas = [], onFechar }) => {
    const [estado, setEstado] = useState({ carregando: true, alunos: [], faltaSql: false, erro: '' });
    const [aba, setAba] = useState('RENOVA');
    const [lidos, setLidos] = useState(0);

    useEffect(() => {
        let vivo = true;
        buscarResumosDaUnidade(unidade || '', (n) => { if (vivo) setLidos(n); }, unidadesPermitidas)
            .then(r => { if (vivo) setEstado({ carregando: false, alunos: r.alunos, faltaSql: r.faltaSql, erro: '' }); })
            .catch(err => { if (vivo) setEstado({ carregando: false, alunos: [], faltaSql: false, erro: err?.message || String(err) }); });
        return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [unidade]);

    // Visão "Todas": só as unidades que a pessoa enxerga (Mentor = as dele)
    const permitidas = useMemo(() => new Set(unidadesPermitidas.map(normUni)), [unidadesPermitidas]);
    const daPessoa = useMemo(() => estado.alunos.filter(a => unidade || permitidas.size === 0 || permitidas.has(normUni(a.unidade))), [estado.alunos, unidade, permitidas]);

    const grupos = useMemo(() => ({
        RENOVA: daPessoa
            .filter(a => a.resumo.ativoPeloPagamento && a.resumo.diasParaRenovar != null && a.resumo.diasParaRenovar <= DIAS_RENOVA_EM_BREVE)
            .sort((a, b) => a.resumo.diasParaRenovar - b.resumo.diasParaRenovar),
        PAROU: daPessoa
            .filter(a => a.resumo.semPagamento)
            .sort((a, b) => a.resumo.diasSemPagar - b.resumo.diasSemPagar),
    }), [daPessoa]);
    const lista = grupos[aba];

    const copiarLista = async () => {
        const texto = lista.map(a => [a.nome, formatarCPF(a.cpf), a.matricula || '', a.resumo.plano, aba === 'RENOVA' ? dataCurta(a.resumo.renovaEm) : dataCurta(a.resumo.ultimoPagamento)].join('\t')).join('\n');
        if (await copiarTextoSeguro(texto)) avisar(tx('Lista copiada: {qtd} alunos.', { qtd: lista.length }), 'sucesso');
    };

    return (
        <Janela titulo={tx('Renovações (Tecace)')} subtitulo={unidade || tx('Todas as unidades')} icone={CalendarClock} onFechar={onFechar} largura={900}
            rodape={(
                <div className="flex justify-between gap-2 w-full">
                    <button type="button" onClick={copiarLista} disabled={!lista.length} className="h-10 px-4 rounded-xl border border-slate-200 bg-white text-slate-700 text-[11px] font-black uppercase tracking-widest flex items-center gap-2 disabled:opacity-40 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200">
                        <Copy className="w-4 h-4" />{tx('Copiar lista')}
                    </button>
                    <button type="button" onClick={onFechar} className="h-10 px-5 rounded-xl bg-slate-800 text-white text-[11px] font-black uppercase tracking-widest">{tx('Fechar')}</button>
                </div>
            )}>
            {estado.carregando ? (
                <div className="py-12 flex flex-col items-center gap-2 text-[11px] font-bold text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin text-blue-500" />{tx('Lendo os pagamentos do Tecace... {qtd}', { qtd: lidos.toLocaleString(localeAtual()) })}
                </div>
            ) : estado.faltaSql ? (
                <p className="text-sm font-bold text-amber-600 dark:text-amber-400">{textoAvisoSemSql()}</p>
            ) : estado.erro ? (
                <p className="text-sm font-bold text-rose-600 dark:text-rose-400">{estado.erro}</p>
            ) : (
                <>
                    <p className="mb-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {tx('Pelos pagamentos importados da planilha de Faturamento do Tecace (Alunos → Smart Paste). Renovação = mês seguinte à última parcela (ex.: 12 de 12). Sem pagamento = último pagamento há mais de {dias} dias: só aparece depois de importar o faturamento de mais de um mês.', { dias: DIAS_ATIVO_PAGAMENTO })}
                    </p>
                    <div className="flex flex-wrap gap-1.5 mb-3">
                        {ABAS.map(a => (
                            <button key={a.id} type="button" onClick={() => setAba(a.id)}
                                className={`h-9 px-3 rounded-lg text-[11px] font-black uppercase tracking-widest border ${aba === a.id ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700'}`}>
                                {tx(a.rotulo)} · {grupos[a.id].length}
                            </button>
                        ))}
                    </div>
                    {lista.length === 0 ? (
                        <p className="py-10 text-center text-[11px] font-black uppercase tracking-widest text-slate-400">{daPessoa.length === 0 ? tx('Nenhum pagamento do Tecace importado ainda.') : tx('Ninguém nesta lista.')}</p>
                    ) : (
                        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                            <table className="w-full text-left text-[11px]">
                                <thead className="bg-slate-50 dark:bg-slate-800/60">
                                    <tr className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                                        <th className="px-3 py-2">{tx('Aluno')}</th>
                                        <th className="px-3 py-2">{tx('Plano (Tecace)')}</th>
                                        <th className="px-3 py-2">{aba === 'RENOVA' ? tx('Renova por volta de') : tx('Último pagamento')}</th>
                                        {!unidade && <th className="px-3 py-2">{tx('Unidade')}</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {lista.map(a => (
                                        <tr key={a.chave} className="align-top">
                                            <td className="px-3 py-2">
                                                <p className="font-black uppercase text-slate-800 dark:text-white">{a.nome}</p>
                                                <p className="font-mono text-[10px] font-bold text-slate-400">{formatarCPF(a.cpf)}{a.matricula ? ` · ${tx('Mat.')} ${a.matricula}` : ''}</p>
                                            </td>
                                            <td className="px-3 py-2"><EtiquetaPlanoTecace resumo={a.resumo} compacta /></td>
                                            <td className="px-3 py-2 font-black text-slate-700 dark:text-slate-200 whitespace-nowrap">
                                                {aba === 'RENOVA'
                                                    ? <>{dataCurta(a.resumo.renovaEm)}<span className="block text-[10px] font-bold text-slate-400">{a.resumo.diasParaRenovar <= 0 ? tx('já venceu') : tx('em {dias} dias', { dias: a.resumo.diasParaRenovar })}</span></>
                                                    : <>{dataCurta(a.resumo.ultimoPagamento)}<span className="block text-[10px] font-bold text-rose-500">{tx('há {dias} dias', { dias: a.resumo.diasSemPagar })}</span></>}
                                            </td>
                                            {!unidade && <td className="px-3 py-2 font-black uppercase text-blue-600 dark:text-blue-400">{a.unidade}</td>}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </>
            )}
        </Janela>
    );
};

export default JanelaRenovacoesTecace;
