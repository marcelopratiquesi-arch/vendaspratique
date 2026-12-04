import React, { useEffect, useState } from 'react';
import { MoreHorizontal, Plus, Search, UserCog, AlertTriangle } from 'lucide-react';
import { tx } from '../../i18n/traduzir.js';
import { avisar } from '../avisar.js';
import CopyButton from '../../pages/HistoricoVendas/CopyButton.jsx';
import Janela from '../celular/Janela.jsx';
import FormCadastrarLider from './FormCadastrarLider.jsx';
import { definirLider } from './acessoBanco.js';
import { acoesDaPessoa, ehAdminOuMentor, NOME_FUNCAO } from './regrasFuncoes.js';
import { telefoneBonito, postoDe, dataBr, normalizarEmail } from './regrasAcesso.js';

// ==========================================
// LÍDERES POR UNIDADE — desenho novo (04/12/2026, aprovado pelo dono: a tela com botões soltos "estava amadora").
// Uma linha por unidade: Líder | Aspira | Temporários. As ações de cada pessoa ficam no botão "⋯";
// vaga vazia é um espaço "+ Adicionar". "Trocar" e "Adicionar" abrem a mesma janela (login existente, só Admin,
// ou cadastrar pelo e-mail). Filtros e busca no topo. Nenhuma função da tela anterior saiu.
// ==========================================

const POSTOS = [['TITULAR', 'Líder'], ['ASPIRA', 'Aspira']];
const GRADE = 'lg:grid lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.4fr)_minmax(0,1.4fr)_minmax(0,1.1fr)] lg:gap-4 lg:items-center';
const papelDe = (l) => String(l?.role || '').toUpperCase();
const iniciais = (nome) => String(nome || '?').trim().split(/\s+/).filter((p, i, a) => i === 0 || i === a.length - 1).map(p => p[0]).join('').toUpperCase();
const ha = (v) => {
    if (!v) return tx('nunca entrou');
    const m = Math.floor((Date.now() - new Date(v)) / 60000);
    if (m < 60) return tx('há {qtd} min', { qtd: Math.max(1, m) });
    const h = Math.floor(m / 60);
    if (h < 24) return tx('há {qtd} h', { qtd: h });
    return tx('há {qtd} dias', { qtd: Math.floor(h / 24) });
};

const Vaga = ({ onClick, children, alerta }) => (
    <button type="button" onClick={onClick}
        className={`w-full min-h-[40px] px-3 rounded-xl border border-dashed text-[12px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${alerta
            ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300'
            : 'border-slate-300 text-slate-500 hover:border-blue-400 hover:text-blue-700 hover:bg-blue-50 dark:border-slate-700 dark:text-slate-400 dark:hover:text-blue-300 dark:hover:bg-blue-500/10'}`}>
        {alerta ? <AlertTriangle className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}{children}
    </button>
);

// Botão "⋯" com o menu da pessoa. Fecha ao clicar fora ou com Esc.
const Menu = ({ aberto, onAbrir, onFechar, itens, nome }) => {
    useEffect(() => {
        if (!aberto) return undefined;
        const tecla = (e) => { if (e.key === 'Escape') onFechar(); };
        document.addEventListener('keydown', tecla);
        return () => document.removeEventListener('keydown', tecla);
    }, [aberto, onFechar]);
    if (!itens.length) return null;
    return (
        <div className="relative shrink-0">
            <button type="button" onClick={aberto ? onFechar : onAbrir} aria-expanded={aberto} aria-label={tx('Ações de {nome}', { nome })}
                className={`w-9 h-9 max-md:w-10 max-md:h-10 rounded-lg border inline-flex items-center justify-center ${aberto ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
                <MoreHorizontal className="w-4 h-4" />
            </button>
            {aberto && (<>
                <div className="fixed inset-0 z-30" onClick={onFechar} />
                <div role="menu" className="absolute right-0 top-full mt-1 z-40 w-60 p-1.5 rounded-xl bg-white border border-slate-200 shadow-xl dark:bg-slate-900 dark:border-slate-700">
                    {itens.map(item => (
                        <button key={item.rotulo} type="button" role="menuitem" onClick={() => { onFechar(); item.acao(); }}
                            className={`w-full min-h-[38px] px-3 rounded-lg text-left text-[13px] font-bold ${item.perigo
                                ? 'mt-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10'
                                : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'}`}>
                            {item.rotulo}
                        </button>
                    ))}
                </div>
            </>)}
        </div>
    );
};

const Cartao = ({ pessoa, detalhe, menu }) => {
    const nome = pessoa.nome || pessoa.email;
    return (
        <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 shrink-0 rounded-full bg-blue-100 text-blue-700 text-[12px] font-black inline-flex items-center justify-center dark:bg-blue-500/20 dark:text-blue-300">{iniciais(nome)}</div>
            <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[13px] font-black uppercase text-slate-800 truncate max-md:whitespace-normal dark:text-white">{nome}</span>
                    {ehAdminOuMentor(pessoa) && <span className="shrink-0 px-1.5 rounded-md bg-purple-50 text-purple-700 text-[10px] font-black uppercase dark:bg-purple-500/10 dark:text-purple-300">{tx(papelDe(pessoa) === 'ADMIN' ? 'Admin' : 'Mentor')}</span>}
                </p>
                {pessoa.email && <p className="flex items-center gap-1 min-w-0 text-[12px] font-medium text-slate-500 dark:text-slate-400"><span className="truncate max-md:break-all max-md:whitespace-normal">{pessoa.email}</span><CopyButton textToCopy={pessoa.email} label={tx('Copiar e-mail')} /></p>}
                <p className="flex flex-wrap items-center gap-x-1 text-[12px] font-medium text-slate-500 dark:text-slate-400">
                    {pessoa.telefone && <><span className="whitespace-nowrap">{telefoneBonito(pessoa.telefone)}</span><CopyButton textToCopy={pessoa.telefone} label={tx('Copiar telefone')} />{detalhe && <span>·</span>}</>}
                    {detalhe}
                </p>
            </div>
            {menu}
        </div>
    );
};

// Janela de "Adicionar" ou "Trocar": login que já existe (só Admin) ou cadastrar pelo e-mail
const JanelaVaga = ({ unidade, posto, atuais, candidatos, colaboradores, ehAdmin, onFechar, onFeito }) => {
    const [email, setEmail] = useState('');
    const [gravando, setGravando] = useState(false);
    const nomePosto = posto === 'ASPIRA' ? tx('Aspira') : tx('Líder');

    const salvar = async () => {
        if (!email) { avisar(tx('Escolha quem vai ocupar o posto.'), 'atencao'); return; }
        const novo = candidatos.find(l => l.email === email);
        const texto = atuais.length
            ? tx('Trocar o {posto} de {unidade}? {atual} sai e {novo} entra. Se {atual} for login de nível Líder, fica INATIVO. O outro posto não muda.', { posto: nomePosto, unidade, atual: atuais.map(a => a.nome).join(', '), novo: novo?.nome })
            : tx('Definir {novo} como {posto} de {unidade}?', { unidade, novo: novo?.nome, posto: nomePosto });
        if (!window.confirm(texto)) return;
        setGravando(true);
        try {
            await definirLider(unidade, email, posto);
            avisar(tx('{posto} de {unidade} definido.', { unidade, posto: nomePosto }), 'sucesso');
            onFeito();
        } catch (e) { avisar(e.message || tx('Não foi possível definir o líder.'), 'erro'); setGravando(false); }
    };

    return (
        <Janela titulo={atuais.length ? tx('Trocar por outra pessoa') : tx('Adicionar {posto}', { posto: nomePosto })}
            subtitulo={[unidade, nomePosto, atuais.map(a => a.nome).join(', ')].filter(Boolean).join(' · ')} icone={UserCog} onFechar={onFechar} fecharNoFundo={false}>
            <div className="space-y-4">
                {ehAdmin && (
                    <div>
                        <span className="block mb-1.5 text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">{tx('Quem já tem login')}</span>
                        <div className="flex gap-2">
                            <select value={email} onChange={e => setEmail(e.target.value)} aria-label={tx('Escolher o {posto} de {unidade}', { unidade, posto: nomePosto })}
                                className="flex-1 min-w-0 h-10 px-2 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold dark:bg-slate-900 dark:border-slate-700 dark:text-white">
                                <option value="">{tx('Escolher...')}</option>
                                {candidatos.filter(l => papelDe(l) !== 'LIDER' || String(l.unidade || '').toUpperCase() === unidade).map(l => (
                                    <option key={l.email} value={l.email}>{l.nome} · {papelDe(l) === 'LIDER' ? tx(postoDe(l) === 'ASPIRA' ? 'Aspira' : 'Líder') : tx(papelDe(l) === 'ADMIN' ? 'Admin' : 'Mentor')}</option>
                                ))}
                            </select>
                            <button type="button" onClick={salvar} disabled={gravando} className="h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[11px] font-black uppercase tracking-widest">{tx('Salvar')}</button>
                        </div>
                        <p className="mt-3 text-center text-[11px] font-black uppercase tracking-widest text-slate-400">{tx('ou')}</p>
                    </div>
                )}
                <FormCadastrarLider unidade={unidade} posto={posto} atuais={atuais} colaboradores={colaboradores} onCancelar={onFechar} onFeito={onFeito} />
            </div>
        </Janela>
    );
};

const LideresUnidades = ({ lideres, tempPorUnidade, candidatos, colaboradores, ehAdmin, podeLiberar, onFuncao, onMover, onTemporario, onFeito }) => {
    const [filtro, setFiltro] = useState('todas');
    const [busca, setBusca] = useState('');
    const [menu, setMenu] = useState('');
    const [vaga, setVaga] = useState(null); // { unidade, posto, atuais }
    const fechar = () => setMenu('');

    const linhas = lideres.map(({ unidade, lideres: nasVagas }) => ({ unidade, lideres: nasVagas, temps: tempPorUnidade?.get(unidade) || [] }));
    const FILTROS = [
        ['todas', 'Todas', () => true],
        ['semLider', 'Sem líder', (x) => !x.lideres.some(l => postoDe(l) === 'TITULAR')],
        ['semAspira', 'Sem aspira', (x) => !x.lideres.some(l => postoDe(l) === 'ASPIRA')],
        ['comTemp', 'Com temporário', (x) => x.temps.length > 0],
    ];
    const termo = busca.trim().toLowerCase();
    const passa = FILTROS.find(f => f[0] === filtro)[2];
    const mostradas = linhas.filter(x => passa(x) && (!termo
        || [x.unidade, ...[...x.lideres, ...x.temps].flatMap(p => [p.nome, p.email])].some(v => String(v || '').toLowerCase().includes(termo))));

    // Ações que mudam a função (e mover), no menu de cada pessoa
    const itensFuncao = (unidade, pessoa, de, nasVagas) => [
        ...acoesDaPessoa({ pessoa, de, ehAdmin }).filter(d => d !== 'SAIR').map(destino => ({
            rotulo: tx('Virar {funcao}', { funcao: tx(NOME_FUNCAO[destino]) }), acao: () => onFuncao({ unidade, pessoa, de, destino, lideres: nasVagas }),
        })),
        ...(de !== 'TEMP' && (ehAdmin || !ehAdminOuMentor(pessoa)) ? [{ rotulo: tx('Mover de unidade'), acao: () => onMover({ unidade, pessoa, de, lideres: nasVagas }) }] : []),
    ];
    const itemSair = (unidade, pessoa, de, nasVagas) => (acoesDaPessoa({ pessoa, de, ehAdmin }).includes('SAIR')
        ? [{ rotulo: tx('Tirar'), perigo: true, acao: () => onFuncao({ unidade, pessoa, de, destino: 'SAIR', lideres: nasVagas }) }] : []);

    const rotuloCelular = (texto) => <span className="block lg:hidden mb-1 text-[11px] font-black uppercase tracking-widest text-slate-400">{texto}</span>;

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 p-2.5 bg-white rounded-2xl border border-slate-200 dark:bg-slate-900 dark:border-slate-800">
                {FILTROS.map(([id, rotulo, conta]) => {
                    const sel = filtro === id;
                    const qtd = linhas.filter(conta).length;
                    return (
                        <button key={id} type="button" onClick={() => setFiltro(id)} aria-pressed={sel}
                            className={`h-8 max-md:h-10 px-3 rounded-full text-[12px] font-black ${sel ? 'bg-blue-600 text-white'
                                : id === 'semLider' && qtd ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                            {tx(rotulo)} {qtd}
                        </button>
                    );
                })}
                <label className="ml-auto w-full sm:w-72 h-9 max-md:h-10 px-3 rounded-xl border border-slate-200 flex items-center gap-2 focus-within:ring-2 focus-within:ring-blue-500 dark:border-slate-700">
                    <Search className="w-4 h-4 text-slate-400" />
                    <input value={busca} onChange={e => setBusca(e.target.value)} placeholder={tx('Buscar unidade ou pessoa...')} className="flex-1 min-w-0 bg-transparent outline-none text-[13px] font-semibold text-slate-800 dark:text-white" />
                </label>
            </div>

            {/* sem overflow-hidden: o menu "⋯" precisa passar da borda */}
            <div className="bg-white rounded-2xl border border-slate-200 dark:bg-slate-900 dark:border-slate-800">
                <div className={`hidden px-4 py-2.5 rounded-t-2xl bg-slate-50 border-b border-slate-200 dark:bg-slate-800/60 dark:border-slate-800 ${GRADE}`}>
                    {['Unidade', 'Líder', 'Aspira', 'Temporários'].map(t => <span key={t} className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">{tx(t)}</span>)}
                </div>
                {mostradas.map(({ unidade, lideres: nasVagas, temps }) => (
                    <div key={unidade} className={`px-4 py-3 space-y-3 lg:space-y-0 border-b border-slate-100 last:border-0 dark:border-slate-800 ${GRADE}`}>
                        <span className="block text-[13px] font-black uppercase text-slate-800 dark:text-white">{unidade}</span>
                        {POSTOS.map(([posto, rotulo]) => {
                            const doPosto = nasVagas.filter(l => postoDe(l) === posto);
                            const abrirVaga = () => setVaga({ unidade, posto, atuais: doPosto });
                            return (
                                <div key={posto} className="min-w-0 space-y-2">
                                    {rotuloCelular(tx(rotulo))}
                                    {doPosto.map(l => {
                                        const chave = `${unidade}|${l.email}`;
                                        return (
                                            <Cartao key={l.email} pessoa={l} detalhe={<span className="whitespace-nowrap">{ha(l.ultimo_login)}</span>}
                                                menu={<Menu nome={l.nome} aberto={menu === chave} onAbrir={() => setMenu(chave)} onFechar={fechar}
                                                    itens={[...itensFuncao(unidade, l, posto, nasVagas), { rotulo: tx('Trocar por outra pessoa'), acao: abrirVaga }, ...itemSair(unidade, l, posto, nasVagas)]} />} />
                                        );
                                    })}
                                    {!doPosto.length && <Vaga onClick={abrirVaga} alerta={posto === 'TITULAR'}>{posto === 'TITULAR' ? tx('Sem líder · Adicionar') : tx('Adicionar Aspira')}</Vaga>}
                                </div>
                            );
                        })}
                        <div className="min-w-0 space-y-2">
                            {rotuloCelular(tx('Temporários'))}
                            {temps.map(t => {
                                const chave = `${unidade}|temp|${t.id}`;
                                const jaFixo = nasVagas.some(l => normalizarEmail(l.email) === normalizarEmail(t.email));
                                return (
                                    <Cartao key={t.id} pessoa={{ nome: t.nome, telefone: t.telefone }}
                                        detalhe={<span className={`font-black ${Number(t.dias_para_vencer) <= 7 ? 'text-amber-600 dark:text-amber-400' : ''}`}>{t.tipo === 'MENTOR' ? tx('Mentor') : tx('Líder')} · {tx('até {data}', { data: dataBr(t.vale_ate) })}</span>}
                                        menu={<Menu nome={t.nome} aberto={menu === chave} onAbrir={() => setMenu(chave)} onFechar={fechar}
                                            itens={t.tipo === 'LIDER' && !jaFixo ? itensFuncao(unidade, t, 'TEMP', nasVagas) : []} />} />
                                );
                            })}
                            {podeLiberar && <Vaga onClick={() => onTemporario(unidade)}>{tx('Temporário')}</Vaga>}
                            {!podeLiberar && !temps.length && <span className="text-[12px] font-semibold text-slate-400">—</span>}
                        </div>
                    </div>
                ))}
                {!mostradas.length && <p className="px-4 py-8 text-center text-[13px] font-bold text-slate-400">{tx('Nenhuma unidade encontrada.')}</p>}
            </div>

            {vaga && <JanelaVaga {...vaga} candidatos={candidatos} colaboradores={colaboradores} ehAdmin={ehAdmin}
                onFechar={() => setVaga(null)} onFeito={() => { setVaga(null); onFeito(); }} />}
        </div>
    );
};

export default LideresUnidades;
