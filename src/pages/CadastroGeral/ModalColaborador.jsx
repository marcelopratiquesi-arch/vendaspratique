import React, { useState, useEffect } from 'react';
import { X, UserPlus, Edit3, Building, Zap, Loader2, Check } from 'lucide-react';
import { maskCpf, maskPhone, maskContaInter } from './utils.js';
import { validarCPFBrasil as validarCPF } from './utilsAlunos.js';
import CopyButton from '../HistoricoVendas/CopyButton.jsx';
import { avisar } from '../../components/avisar.js';
import { tx } from '../../i18n/traduzir.js';
import { setorTemTurno, mesmaUnidade, consultarCpf } from './vinculosEquipe.js';

const ModalColaborador = ({ isOpen, onClose, onSave, isSubmitting, dadosEdicao, listaSetores, unidades, temVisaoGlobal, podeVincularDireto = false, unidadeFixa = '', onVincular }) => {
    const [nome, setNome] = useState('');
    const [cpf, setCpf] = useState('');
    const [telefone, setTelefone] = useState('');
    const [role, setRole] = useState('');
    const [unidade, setUnidade] = useState('');
    const [tipoConta, setTipoConta] = useState('INTER');
    const [contaInter, setContaInter] = useState('');
    // Turno da recepcionista (Manhã/Noite): usado na cobrança do relatório de fechamento (decisão do dono, 05/11/2026)
    const [turno, setTurno] = useState('');
    // Data de início = o "dia 1" da pessoa no sistema (18/11/2026). Novo cadastro = hoje; retroativo só pelo botão.
    const hojeIso = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    const [dataInicio, setDataInicio] = useState(hojeIso);
    const [retroativo, setRetroativo] = useState(false);
    // Turno (Manhã/Noite): Recepção e Bem-estar (decisão do dono, 15/12/2026). A cobrança do relatório de fechamento só olha a Recepção.
    const temTurno = setorTemTurno(role);
    const ehRecepcao = role.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes('RECEP');
    // Outras unidades onde a pessoa também trabalha (cadastro único em várias unidades, 15/12/2026)
    const [extras, setExtras] = useState([]);
    // Cadastro novo começa pelo CPF (16/12/2026, decisão do dono): se a pessoa já existe, mostra quem é e de quais
    // unidades, e é só confirmar o vínculo; se o CPF está livre, abre o resto do formulário.
    const [consulta, setConsulta] = useState({ cpf: '', status: 'nada', pessoa: null });
    const [destinoEscolhido, setDestinoEscolhido] = useState('');
    const cpfParaConsultar = isOpen && !dadosEdicao && cpf.length === 14 && validarCPF(cpf) ? cpf : '';
    useEffect(() => {
        if (!cpfParaConsultar) return undefined;
        let vivo = true;
        consultarCpf(cpfParaConsultar).then(r => { if (vivo) setConsulta({ pessoa: null, ...r, cpf: cpfParaConsultar }); });
        return () => { vivo = false; };
    }, [cpfParaConsultar]);

    useEffect(() => {
        if (isOpen) {
            setTurno(dadosEdicao?.turno || '');
            setConsulta({ cpf: '', status: 'nada', pessoa: null });
            setDestinoEscolhido('');
            setExtras((dadosEdicao?.unidades || []).filter(u => !mesmaUnidade(u, dadosEdicao?.unidade)));
            setDataInicio(dadosEdicao?.data_inicio ? String(dadosEdicao.data_inicio).slice(0, 10) : hojeIso);
            setRetroativo(false);
            if (dadosEdicao) {
                setNome(dadosEdicao.nome || '');
                setCpf(dadosEdicao.cpf || '');
                setTelefone(dadosEdicao.telefone || '');
                setRole(dadosEdicao.role || '');
                setUnidade(dadosEdicao.unidade || '');
                setTipoConta(dadosEdicao.tipo_conta || 'INTER');
                setContaInter(dadosEdicao.conta_inter || '');
            } else {
                setNome(''); setCpf(''); setTelefone(''); setRole('');
                setUnidade(''); setTipoConta('INTER'); setContaInter('');
            }
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, dadosEdicao]);

    // Esc fecha a janela (revisão de 10/11/2026)
    useEffect(() => {
        if (!isOpen) return undefined;
        const aoTeclar = (e) => { if (e.key === 'Escape' && !isSubmitting) onClose(); };
        window.addEventListener('keydown', aoTeclar);
        return () => window.removeEventListener('keydown', aoTeclar);
    }, [isOpen, isSubmitting, onClose]);

    if (!isOpen) return null;

    // Só vale o resultado do CPF que está digitado agora
    const situacaoCpf = !cpfParaConsultar ? 'nada' : consulta.cpf === cpfParaConsultar ? consulta.status : 'procurando';
    const pessoaAchada = situacaoCpf === 'achou' ? consulta.pessoa : null;
    // Se não deu para conferir (sem internet, por exemplo), o formulário abre: o Salvar confere o CPF de novo
    const mostrarResto = Boolean(dadosEdicao) || situacaoCpf === 'livre' || situacaoCpf === 'erro';
    const destino = temVisaoGlobal ? destinoEscolhido : unidadeFixa;
    const unidadesDaPessoa = pessoaAchada ? (pessoaAchada.unidades || [pessoaAchada.unidade]).filter(Boolean) : [];
    const jaNoDestino = Boolean(destino) && unidadesDaPessoa.some(u => mesmaUnidade(u, destino));

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!mostrarResto) return;
        
        if (cpf.length !== 14) return avisar(tx("Preencha o CPF corretamente."));
        if (!validarCPF(cpf)) return avisar(tx('CPF inválido: confira os números (os dois últimos não batem).'), 'erro');
        if (telefone.length < 14) return avisar(tx("Preencha o Telefone/WhatsApp corretamente."));
        if (tipoConta === 'INTER' && !contaInter.trim()) return avisar(tx("Preencha a conta Inter."));
        
        if (!dataInicio || dataInicio > hojeIso) return avisar(tx('A data de início não pode ser no futuro.'), 'erro');
        // Edição de quem ainda não tem data só grava se a pessoa escolheu uma (botão retroativo)
        const campoInicio = (!dadosEdicao || retroativo || dadosEdicao.data_inicio) ? { data_inicio: dataInicio } : {};
        onSave({
            ...campoInicio,
            id: dadosEdicao?.id,
            nome: nome.trim().toUpperCase(),
            cpf,
            telefone,
            role: role.toUpperCase(),
            unidade: unidade.toUpperCase(),
            tipo_conta: tipoConta,
            conta_inter: tipoConta === 'INTER' ? contaInter.trim() : null,
            turno: temTurno ? (turno || null) : null,
            ...(podeVincularDireto ? { unidadesExtras: extras.filter(u => !mesmaUnidade(u, unidade)) } : {})
        });
    };

    const inputBase = "w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 focus:ring-2 focus:ring-blue-500 outline-none uppercase shadow-sm placeholder:normal-case placeholder:font-medium placeholder:text-slate-400 dark:bg-slate-800/60 dark:border-slate-800 dark:text-slate-200";
    const labelBase = "block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5 ml-1 dark:text-slate-400";

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-0 sm:p-4">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]" onClick={!isSubmitting ? onClose : undefined}></div>
            
            <div className="bg-white rounded-none sm:rounded-[24px] shadow-2xl w-full max-w-2xl h-[100dvh] sm:h-auto sm:max-h-[90vh] overflow-hidden flex flex-col relative z-10 animate-[slideUp_0.3s_ease-out] dark:bg-slate-900">
                {/* Header do Modal */}
                <div className="shrink-0 gap-2 p-3 sm:p-6 border-b border-slate-100 bg-slate-50 flex justify-between items-center dark:border-slate-800 dark:bg-slate-800/60">
                    <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-inner border ${dadosEdicao ? 'bg-amber-100 text-amber-600 border-amber-200 dark:bg-amber-500/20 dark:text-amber-400 dark:border-amber-500/30' : 'bg-blue-100 text-blue-600 border-blue-200 dark:bg-blue-500/20 dark:text-blue-400 dark:border-blue-500/30'}`}>
                            {dadosEdicao ? <Edit3 className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-slate-800 tracking-tight dark:text-white">{dadosEdicao ? tx("Editar Colaborador") : tx("Novo Colaborador")}</h2>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{tx("Preencha os dados oficiais")}</p>
                        </div>
                    </div>
                    <button onClick={onClose} disabled={isSubmitting} className="shrink-0 w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center bg-slate-200 text-slate-500 rounded-full hover:bg-rose-100 hover:text-rose-600 transition-colors disabled:opacity-50 dark:bg-slate-700 dark:text-slate-400 dark:hover:bg-rose-500/20 dark:hover:text-rose-400">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Corpo do Formulário */}
                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 sm:p-6">
                    <form id="form-colab" onSubmit={handleSubmit} className="space-y-6">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="sm:col-span-2">
                                <label className={labelBase}>CPF</label>
                                <input type="text" inputMode="numeric" autoFocus value={cpf} onChange={e => setCpf(maskCpf(e.target.value))} required placeholder="000.000.000-00" className={inputBase} />
                                {!dadosEdicao && situacaoCpf === 'nada' && (
                                    <p className={`text-[11px] font-semibold mt-1.5 ml-1 ${cpf.length === 14 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>
                                        {cpf.length === 14 ? tx('CPF inválido: confira os números (os dois últimos não batem).') : tx('Comece pelo CPF. Se a pessoa já trabalha em outra unidade, ela aparece aqui e é só confirmar.')}
                                    </p>
                                )}
                                {situacaoCpf === 'procurando' && (
                                    <p className="text-[11px] font-semibold text-slate-500 mt-1.5 ml-1 inline-flex items-center gap-1.5 dark:text-slate-400"><Loader2 className="w-3.5 h-3.5 animate-spin" />{tx('Procurando este CPF na Equipe...')}</p>
                                )}
                                {situacaoCpf === 'livre' && (
                                    <p className="text-[11px] font-bold text-emerald-600 mt-1.5 ml-1 dark:text-emerald-400">{tx('CPF novo na Equipe. Preencha os dados abaixo.')}</p>
                                )}
                            </div>

                            {pessoaAchada && (
                                <div className="sm:col-span-2 rounded-2xl border border-blue-200 bg-blue-50 p-4 space-y-3 dark:border-blue-500/30 dark:bg-blue-500/10">
                                    <div>
                                        <p className="text-[10px] font-black text-blue-700 uppercase tracking-widest dark:text-blue-300">{tx('Esta pessoa já está cadastrada')}</p>
                                        <p className="text-sm font-black text-slate-800 uppercase mt-1 dark:text-white">{pessoaAchada.nome}</p>
                                        <div className="flex flex-wrap gap-1.5 mt-2">
                                            {unidadesDaPessoa.map(u => (
                                                <span key={u} className="px-2 py-1 rounded-lg bg-white border border-blue-200 text-[10px] font-black uppercase tracking-wide text-blue-800 dark:bg-slate-900 dark:border-blue-500/30 dark:text-blue-300">{u}</span>
                                            ))}
                                        </div>
                                    </div>
                                    {pessoaAchada.ativo === false ? (
                                        <p className="text-xs font-bold text-rose-700 dark:text-rose-300">{tx('Este cadastro está desligado. O Admin ou o Mentor precisam reativar antes de vincular a outra unidade.')}</p>
                                    ) : (
                                        <>
                                            {temVisaoGlobal && (
                                                <div>
                                                    <label className={labelBase}>{tx('Vincular a qual unidade?')}</label>
                                                    <select value={destinoEscolhido} onChange={e => setDestinoEscolhido(e.target.value)} className={`${inputBase} cursor-pointer bg-white`}>
                                                        <option value="" disabled>{tx('Selecione...')}</option>
                                                        {unidades.filter(u => !unidadesDaPessoa.some(x => mesmaUnidade(x, u.nome))).map(u => <option key={u.id} value={u.nome}>{u.nome}</option>)}
                                                    </select>
                                                </div>
                                            )}
                                            {jaNoDestino ? (
                                                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">{tx('Ela já trabalha em {destino}. Não precisa fazer nada.', { destino })}</p>
                                            ) : (
                                                <>
                                                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{podeVincularDireto ? tx('Os dados dela (conta, telefone, setor) continuam os mesmos. Não precisa preencher nada.') : tx('O pedido vai para o Mentor ou o Admin liberarem. Não precisa preencher nada.')}</p>
                                                    <button type="button" disabled={!destino || isSubmitting} onClick={() => onVincular?.(pessoaAchada, destino)}
                                                        className="w-full min-h-11 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-2 disabled:opacity-50">
                                                        {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                                                        {!destino ? tx('Escolha a unidade') : podeVincularDireto ? tx('Vincular a {destino}', { destino }) : tx('Pedir para vincular a {destino}', { destino })}
                                                    </button>
                                                </>
                                            )}
                                        </>
                                    )}
                                </div>
                            )}

                            {mostrarResto && (<>
                            <div className="sm:col-span-2">
                                <label className={labelBase}>{tx("Nome Completo")}</label>
                                <input type="text" value={nome} onChange={e => setNome(e.target.value)} required placeholder={tx("Ex: Lucas Mendes")} className={inputBase} />
                            </div>
                            
                            <div className="sm:col-span-2">
                                <label className={labelBase}>{tx("WhatsApp")}</label>
                                <input type="text" value={telefone} onChange={e => setTelefone(maskPhone(e.target.value))} required placeholder="(00) 00000-0000" className={inputBase} />
                            </div>

                            <div className={temVisaoGlobal ? "sm:col-span-1" : "sm:col-span-2"}>
                                <label className={labelBase}>{tx("Setor / Cargo")}</label>
                                <select value={role} onChange={e => setRole(e.target.value)} required className={`${inputBase} cursor-pointer`}>
                                    <option value="" disabled className="text-slate-400">{tx("Selecione...")}</option>
                                    {role && !listaSetores.some(s => String(s.nome).toUpperCase() === String(role).toUpperCase()) && <option value={role}>{role} ({tx('fora da lista')})</option>}
                                    {listaSetores.map(s => <option key={s.id} value={s.nome}>{s.nome}</option>)}
                                </select>
                            </div>

                            {temTurno && (
                                <div className="sm:col-span-2">
                                    <label className={labelBase}>{ehRecepcao ? tx("Turno da recepção") : tx("Turno")}</label>
                                    <div className="flex bg-slate-100 p-1.5 rounded-xl border border-slate-200 shadow-inner dark:bg-slate-800 dark:border-slate-800">
                                        {[['MANHA', tx('Manhã (7h às 13h)')], ['NOITE', tx('Noite (13h às 21h)')], ['', tx('Sem turno')]].map(([valor, rotulo]) => (
                                            <button key={valor || 'nenhum'} type="button" onClick={() => setTurno(valor)}
                                                className={`flex-1 py-2.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${turno === valor ? 'bg-white shadow-sm text-blue-700 border border-slate-200 dark:bg-slate-900 dark:text-blue-400 dark:border-slate-800' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'}`}>
                                                {rotulo}
                                            </button>
                                        ))}
                                    </div>
                                    <p className="text-[10px] font-semibold text-slate-400 mt-1.5 ml-1">{ehRecepcao ? tx("Usado para cobrar o relatório de fechamento pelo nome de quem estava no turno.") : tx("O turno vale para todas as unidades onde a pessoa trabalha.")}</p>
                                </div>
                            )}

                            <div className="sm:col-span-2">
                                <label className={labelBase}>{tx("Data de início na equipe")}</label>
                                {!retroativo ? (
                                    <div className="flex flex-wrap items-center gap-3">
                                        <span className="text-sm font-black text-slate-700 dark:text-slate-200">{dataInicio.split('-').reverse().join('/')}{!dadosEdicao && ` · ${tx('hoje')}`}</span>
                                        <button type="button" onClick={() => setRetroativo(true)} className="h-9 px-3 rounded-xl border border-blue-200 text-blue-700 text-[10px] font-black uppercase tracking-widest hover:bg-blue-50 dark:border-blue-500/30 dark:text-blue-300 dark:hover:bg-blue-500/10">
                                            {tx('Cadastrar com data retroativa')}
                                        </button>
                                    </div>
                                ) : (
                                    <input type="date" value={dataInicio} max={hojeIso} onChange={e => setDataInicio(e.target.value)} className={inputBase} />
                                )}
                                <p className="text-[10px] font-semibold text-slate-400 mt-1.5 ml-1">{tx("É o primeiro dia da pessoa. A Gestão à Vista usa essa data (e a do desligamento) para não cobrar meta de antes de ela entrar nem depois de sair.")}</p>
                            </div>

                            {temVisaoGlobal && (
                                <div className="sm:col-span-1">
                                    <label className={labelBase}>{extras.length || dadosEdicao?.unidades?.length > 1 ? tx("Unidade principal") : tx("Unidade Vínculo")}</label>
                                    <select value={unidade} onChange={e => setUnidade(e.target.value)} required className={`${inputBase} cursor-pointer`}>
                                        <option value="" disabled>{tx("Selecione...")}</option>
                                        {unidades.map(u => <option key={u.id} value={u.nome}>{u.nome}</option>)}
                                    </select>
                                </div>
                            )}

                            {podeVincularDireto && unidade && (
                                <div className="sm:col-span-2">
                                    <label className={labelBase}>{tx("Trabalha também em")}</label>
                                    <div className="flex flex-wrap gap-1.5">
                                        {unidades.filter(u => !mesmaUnidade(u.nome, unidade)).map(u => {
                                            const marcada = extras.some(x => mesmaUnidade(x, u.nome));
                                            return (
                                                <button key={u.id} type="button" aria-pressed={marcada}
                                                    onClick={() => setExtras(l => (marcada ? l.filter(x => !mesmaUnidade(x, u.nome)) : [...l, u.nome]))}
                                                    className={`h-9 px-3 rounded-lg border text-[10px] font-black uppercase tracking-wide transition-colors ${marcada ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300'}`}>
                                                    {marcada && <Check className="w-3 h-3 inline mr-1" />}{u.nome}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <p className="text-[10px] font-semibold text-slate-400 mt-1.5 ml-1">{tx("É o mesmo cadastro em todas: CPF, conta, telefone, setor e turno não se repetem. Cada unidade paga só as vendas feitas nela. Sem limite de unidades.")}</p>
                                </div>
                            )}

                            <div className="sm:col-span-2 border-t border-slate-100 pt-4 mt-2 dark:border-slate-800">
                                <label className={labelBase}>{tx("Conta de Recebimento (Comissões)")}</label>
                                {/* Banco Inter = pagamento principal; PIX (sempre a chave CPF) = secundário (decisão do dono, 11/11/2026) */}
                                <p className="text-[11px] font-semibold text-slate-500 ml-1 dark:text-slate-400">{tx("O pagamento é feito principalmente pelo Banco Inter. Use o PIX só se a pessoa ainda não tiver conta no Inter.")}</p>
                                <div className="flex flex-col sm:flex-row gap-1 sm:gap-0 bg-slate-100 p-1.5 rounded-xl border border-slate-200 mt-2 shadow-inner dark:bg-slate-800 dark:border-slate-800">
                                    <button type="button" onClick={() => setTipoConta('INTER')} className={`max-md:min-h-11 flex-1 py-2.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 ${tipoConta === 'INTER' ? 'bg-white shadow-sm text-orange-600 border border-slate-200 dark:bg-slate-900 dark:text-orange-400 dark:border-slate-800' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'}`}>
                                        <Building className="w-3.5 h-3.5" />{' '}{tx("Banco Inter")}
                                        <span className="px-1.5 py-0.5 rounded-md bg-blue-600 text-white text-[10px] font-black">{tx("Principal")}</span>
                                    </button>
                                    <button type="button" onClick={() => { setTipoConta('PIX_CPF'); setContaInter(''); }} className={`max-md:min-h-11 flex-1 py-2.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 ${tipoConta === 'PIX_CPF' ? 'bg-white shadow-sm text-emerald-600 border border-slate-200 dark:bg-slate-900 dark:text-emerald-400 dark:border-slate-800' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'}`}>
                                        <Zap className="w-3.5 h-3.5" />{' '}{tx("PIX (chave CPF)")}
                                        <span className="normal-case tracking-normal font-bold opacity-80">{tx("só sem Inter")}</span>
                                    </button>
                                </div>
                                
                                {tipoConta === 'INTER' && (
                                    <div className="mt-4 bg-orange-50 border border-orange-100 p-4 rounded-xl animate-[fadeIn_0.2s_ease-out] dark:bg-orange-500/10 dark:border-orange-500/30">
                                        <label className="block text-[10px] font-black text-orange-700 uppercase tracking-widest mb-1.5 ml-1 dark:text-orange-400">{tx("Número da Conta com Dígito *")}</label>
                                        <input type="text" value={contaInter} onChange={e => setContaInter(maskContaInter(e.target.value))} required placeholder={tx("Ex: 1234567-8")} className="w-full bg-white border border-orange-200 rounded-lg px-4 py-3 text-sm font-bold text-orange-900 focus:ring-2 focus:ring-orange-500 outline-none shadow-sm placeholder:text-orange-300 dark:bg-slate-900 dark:border-orange-500/30 dark:text-orange-300" />
                                    </div>
                                )}

                                {tipoConta === 'PIX_CPF' && (
                                    <div className="mt-4 bg-amber-50 border border-amber-200 p-3 rounded-xl flex items-start gap-2 dark:bg-amber-500/10 dark:border-amber-500/30">
                                        <Building className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 dark:text-amber-400" />
                                        <p className="text-xs font-bold text-amber-900 leading-snug dark:text-amber-200">
                                            {tx("Atenção: o pagamento principal é pelo Banco Inter. Use o PIX só se a pessoa ainda não tiver conta no Inter. Enquanto estiver no PIX, o Líder e o Mentor vão receber o aviso para trocar para o Banco Inter.")}
                                        </p>
                                    </div>
                                )}

                                {tipoConta === 'PIX_CPF' && (
                                    <div className="mt-3 bg-emerald-50 border border-emerald-100 p-4 rounded-xl flex items-start gap-3 animate-[fadeIn_0.2s_ease-out] dark:bg-emerald-500/10 dark:border-emerald-500/30">
                                        <Zap className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                                        <div>
                                            <p className="text-[10px] font-black text-emerald-800 uppercase tracking-wide dark:text-emerald-300">{tx("Chave PIX Travada")}</p>
                                            <p className="text-xs font-semibold text-emerald-600 mt-1 dark:text-emerald-400">{tx("A chave será estritamente o CPF:")}{' '}<strong className="font-mono text-emerald-900 dark:text-emerald-300">{cpf || tx("Preencha o CPF acima")}</strong>{cpf && <span className="inline-flex align-middle ml-1"><CopyButton textToCopy={cpf.replace(/\D/g, '')} label={tx('Copiar CPF')} /></span>}</p>
                                            <p className="text-[11px] font-semibold text-emerald-700 mt-1 dark:text-emerald-400">{tx("A chave PIX é sempre o CPF da pessoa, nunca o telefone ou o e-mail.")}</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                            </>)}
                        </div>
                    </form>
                </div>

                {/* Footer / Ações */}
                <div className="shrink-0 p-3 sm:p-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-100 bg-slate-50 flex gap-3 justify-end dark:border-slate-800 dark:bg-slate-800/60">
                    <button type="button" onClick={onClose} disabled={isSubmitting} className="px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest text-slate-500 hover:bg-slate-200 transition-colors disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-700">
                        {tx("Cancelar")}
                    </button>
                    <button type="submit" form="form-colab" disabled={isSubmitting || !mostrarResto} className={`px-8 py-3 rounded-xl text-xs font-black uppercase tracking-widest text-white shadow-md transition-all flex items-center gap-2 disabled:opacity-50 ${dadosEdicao ? 'bg-amber-500 hover:bg-amber-600' : 'bg-blue-600 hover:bg-blue-700'}`}>
                        {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                        {dadosEdicao ? tx("Atualizar Dados") : tx("Salvar")}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ModalColaborador;