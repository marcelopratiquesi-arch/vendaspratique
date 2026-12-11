import React, { useEffect, useMemo, useState } from 'react';
import {
    UserPlus, LogIn, ShieldAlert, Crown, UserCheck, AlertOctagon, Users, RefreshCw, Loader2, Globe, MessageCircleQuestion, CheckCircle2, Clock, Copy,
} from 'lucide-react';
import { tx, localeAtual } from '../../i18n/traduzir.js';
import { avisar } from '../../components/avisar.js';
import CopyButton from '../HistoricoVendas/CopyButton.jsx';
import PedidosAcesso from '../../components/acesso/PedidosAcesso.jsx';
import { liberarEmergencia, mudarSituacao, resolverAlerta } from '../../components/acesso/acessoBanco.js';
import { Cartao, Menu, Filtros, Tabela, LinhaTabela } from '../../components/acesso/PecasAcessos.jsx';
import AbaTemporarios from '../../components/acesso/AbaTemporarios.jsx';
import LideresUnidades from '../../components/acesso/LideresUnidades.jsx';
import JanelaMoverUnidade from '../../components/acesso/JanelaMoverUnidade.jsx';
import PedidosMudanca from '../../components/acesso/PedidosMudanca.jsx';
import JanelaFuncaoLider from '../../components/acesso/JanelaFuncaoLider.jsx';
import { telefoneBonito, DIAS_RECONFIRMAR } from '../../components/acesso/regrasAcesso.js';
import { sistemaPausado } from '../../components/pausaSistema.js';

// ==========================================
// ACESSOS (menu lateral; 12/11/2026, decisão do dono: "uma aba própria para monitorar, fora de Pendências").
// Admin vê tudo; Mentor só as unidades dele (o banco filtra em acesso_painel). Atualiza sozinha a cada 1 minuto.
// Abas: Pedidos · Entradas recentes (48 h) · Sem acesso (7+ dias) · Líderes por unidade (Admin "Definir líder",
// inclusive ele mesmo) · Dados não confirmados · "Não fui eu" · Todos os logins (com a adesão ao Google).
// Letras maiores e e-mail legível; no celular cada linha vira um cartão (grade em vez de tabela).
// ==========================================

const PAPEL = { ADMIN: 'Admin', MENTOR: 'Mentor', LIDER: 'Líder', RECEPCAO: 'Recepção' };
const COR_PAPEL = {
    ADMIN: 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900',
    MENTOR: 'bg-purple-50 text-purple-700 dark:bg-purple-500/10 dark:text-purple-300',
    LIDER: 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300',
    RECEPCAO: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
};
const EVENTO = { LOGIN: 'Entrou', LOGOUT: 'Saiu', EXPIROU: 'Sessão expirou', NEGADO: 'Acesso negado' };
const quando = (v) => { if (!v) return '—'; const d = new Date(v); return isNaN(d) ? '—' : d.toLocaleString(localeAtual(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); };
const ha = (v) => { if (!v) return tx('nunca entrou'); const m = Math.floor((Date.now() - new Date(v)) / 60000); if (m < 60) return tx('há {qtd} min', { qtd: Math.max(1, m) }); const h = Math.floor(m / 60); if (h < 24) return tx('há {qtd} h', { qtd: h }); return tx('há {qtd} dias', { qtd: Math.floor(h / 24) }); };
const papelDe = (l) => String(l?.role || '').toUpperCase();
// Liberação da entrada com senha (decisão do dono, 12/11/2026): até 7 dias, renovável até a pessoa resolver o e-mail
const PRAZOS_SENHA = [[24, '24 h'], [72, '3 dias'], [168, '7 dias']];

// Líder com posto ASPIRA aparece "Aspira" (13/11/2026: segundo líder fixo da unidade, mesmas permissões)
const EtiquetaPapel = ({ role, posto }) => (
    <span className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-black uppercase tracking-wide ${COR_PAPEL[String(role).toUpperCase()] || 'bg-slate-100 text-slate-600'}`}>
        {String(role).toUpperCase() === 'LIDER' && String(posto || '').toUpperCase() === 'ASPIRA' ? tx('Aspira') : tx(PAPEL[String(role).toUpperCase()] || role || '—')}
    </span>
);
const Pessoa = ({ l }) => (
    <div className="min-w-0">
        <p className="text-[14px] font-bold text-slate-800 uppercase truncate max-md:whitespace-normal max-md:break-words dark:text-white">{l.nome || l.email}</p>
        {l.email && <p className="text-[13px] font-medium text-slate-600 flex items-center gap-1 truncate max-md:whitespace-normal max-md:break-all dark:text-slate-300">{l.email}<CopyButton textToCopy={l.email} label={tx('Copiar e-mail')} /></p>}
    </div>
);
const Caixa = ({ children }) => <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden dark:bg-slate-900 dark:border-slate-800">{children}</div>;
const Vazio = ({ texto }) => <p className="px-4 py-8 text-center text-[14px] font-bold text-emerald-600 dark:text-emerald-400">✓ {texto || tx('Tudo certo.')}</p>;

// somenteAbas (04/12/2026): cada aba do menu Acessos (Central.jsx) mostra um grupo destas listas.
const PaginaAcessos = ({ acessos, ehAdmin = false, unidades = [], somenteAbas = null, podeLiberar = true, colaboradores = [] }) => {
    const { contas, painel, mudancas, carregando, recarregar, semSql } = acessos || {};
    const [aba, setAba] = useState(somenteAbas?.[0] || 'pedidos');
    const [tempInicial, setTempInicial] = useState(null); // "Cobrir com temporário": abre o formulário já com a unidade
    const [busca, setBusca] = useState('');
    const [filtroPapel, setFiltroPapel] = useState('');
    const [soSemGoogle, setSoSemGoogle] = useState(false);
    const [filtroEvento, setFiltroEvento] = useState('');
    const [filtroResp, setFiltroResp] = useState('');
    const [mudanca, setMudanca] = useState(null); // janela "mudar a função": { unidade, pessoa, de, destino, lideres }
    const [movendo, setMovendo] = useState(null); // janela "mover de unidade" ou "aprovar mudança"
    const [atualizadoEm, setAtualizadoEm] = useState(new Date());

    // Atualiza sozinha a cada 1 minuto (menos com o sistema pausado)
    useEffect(() => {
        const id = setInterval(() => { if (!sistemaPausado()) { recarregar?.(); setAtualizadoEm(new Date()); } }, 60000);
        return () => clearInterval(id);
    }, [recarregar]);
    const atualizar = () => { recarregar?.(); setAtualizadoEm(new Date()); };

    const logins = useMemo(() => painel?.logins || [], [painel]);
    const candidatosLider = useMemo(() => logins.filter(l => String(l.status || 'ATIVO') === 'ATIVO' && papelDe(l) !== 'RECEPCAO')
        .sort((a, b) => String(a.nome).localeCompare(String(b.nome))), [logins]);
    const filtrar = (lista) => {
        const b = busca.trim().toLowerCase();
        return lista.filter(l => (!filtroPapel || papelDe(l) === filtroPapel)
            && (!b || [l.nome, l.email, l.unidade].some(v => String(v || '').toLowerCase().includes(b))));
    };

    if (semSql) return <div className="max-w-[1400px] mx-auto"><Caixa><p className="p-6 text-[14px] font-bold text-amber-700 dark:text-amber-300">{tx('Para ver os acessos, rode no Supabase os passos 0 e 1 de sql/2026-11-12-login-google.')}</p></Caixa></div>;
    if (!contas) return <div className="max-w-[1400px] mx-auto p-6 text-[14px] font-semibold text-slate-400 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />{tx('Carregando...')}</div>;

    const acaoLogin = async (l, acao) => {
        try {
            if (String(acao).startsWith('emergencia')) {
                const horas = Number(String(acao).split(':')[1] ?? 24);
                if (horas === 0) {
                    if (!window.confirm(tx('Encerrar a entrada com senha de {nome}? Ele(a) volta a entrar só pelo Google.', { nome: l.nome }))) return;
                    await liberarEmergencia(l.email, 0);
                    avisar(tx('Entrada com senha de {nome} encerrada.', { nome: l.nome }), 'sucesso');
                } else {
                    const prazo = PRAZOS_SENHA.find(p => p[0] === horas)?.[1] || `${horas} h`;
                    if (!window.confirm(tx('Liberar {nome} para entrar com a senha por {prazo} (a partir de agora)?', { nome: l.nome, prazo: tx(prazo) }))) return;
                    const ate = await liberarEmergencia(l.email, horas);
                    avisar(tx('{nome} pode entrar com a senha até {quando}.', { nome: l.nome, quando: quando(ate) }), 'sucesso');
                }
            } else if (acao === 'inativar') {
                const motivo = window.prompt(tx('Motivo para inativar {nome} (nada é apagado):', { nome: l.nome }));
                if (motivo === null) return;
                if (motivo.trim().length < 5) { avisar(tx('Cancelado: o motivo precisa ter pelo menos 5 letras.'), 'atencao'); return; }
                await mudarSituacao(l.email, 'INATIVO', motivo.trim());
                avisar(tx('{nome} inativado.', { nome: l.nome }), 'sucesso');
            } else if (acao === 'reativar') {
                if (!window.confirm(tx('Reativar {nome}?', { nome: l.nome }))) return;
                await mudarSituacao(l.email, 'ATIVO');
                avisar(tx('{nome} reativado.', { nome: l.nome }), 'sucesso');
            }
            atualizar();
        } catch (e) { avisar(e.message || tx('Não foi possível concluir.'), 'erro'); }
    };
    // Ações de um login, no menu "⋯"
    const itensLogin = (l) => {
        const ativo = String(l.status || 'ATIVO') === 'ATIVO';
        return [
            ...(ehAdmin && ativo ? PRAZOS_SENHA.map(([h, r]) => ({ rotulo: tx('Liberar senha por {prazo}', { prazo: tx(r) }), acao: () => acaoLogin(l, `emergencia:${h}`) })) : []),
            ...(ehAdmin && ativo && l.emergencia_ate && new Date(l.emergencia_ate) > new Date() ? [{ rotulo: tx('Encerrar entrada com senha'), perigo: true, acao: () => acaoLogin(l, 'emergencia:0') }] : []),
            ativo ? { rotulo: tx('Inativar'), perigo: true, acao: () => acaoLogin(l, 'inativar') } : { rotulo: tx('Reativar'), acao: () => acaoLogin(l, 'reativar') },
        ];
    };
    const menuLogin = (l) => <span className="justify-self-end"><Menu nome={l.nome || l.email} itens={itensLogin(l)} /></span>;
    const papelUnidade = (l) => (
        <span className="flex flex-wrap items-center gap-1.5 text-[13px] font-bold uppercase text-slate-700 dark:text-slate-200"><EtiquetaPapel role={l.role} posto={l.posto} />{l.unidade || '—'}</span>
    );
    const senhaAte = (l) => l.emergencia_ate && new Date(l.emergencia_ate) > new Date()
        && <span className="block text-[11px] text-blue-600 dark:text-blue-400">{tx('senha até {quando}', { quando: quando(l.emergencia_ate) })}</span>;

    // "Todos os logins": as mesmas linhas na tabela do computador e na do celular
    const loginsMostrados = () => filtrar(logins).filter(l => !soSemGoogle || (String(l.status || 'ATIVO') === 'ATIVO' && l.ultimo_metodo !== 'google'))
        .sort((a, b) => String(a.unidade).localeCompare(String(b.unidade)) || String(a.nome).localeCompare(String(b.nome)));
    const situacaoLogin = (l) => {
        const ativo = String(l.status || 'ATIVO') === 'ATIVO';
        return (
            <span className={`text-[13px] font-black ${ativo ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`} title={l.inativado_motivo || ''}>
                {ativo ? tx('Ativo') : tx('Inativo')}
                {l.emergencia_ate && new Date(l.emergencia_ate) > new Date() && <span className="block text-[11px] text-blue-600 dark:text-blue-400">{tx('senha até {quando}', { quando: quando(l.emergencia_ate) })}</span>}
            </span>
        );
    };
    const ultimoLogin = (l) => <span className="text-[13px] font-semibold text-slate-600 dark:text-slate-300">{quando(l.ultimo_login)}{l.ultimo_metodo && <span className="block text-[11px] text-slate-400">{l.ultimo_metodo === 'google' ? 'Google' : tx('Senha')}</span>}</span>;

    const chipsPapel = (lista) => [{ id: '', rotulo: tx('Todos'), qtd: lista.length },
        ...Object.entries(PAPEL).map(([id, r]) => ({ id, rotulo: tx(r), qtd: lista.filter(l => papelDe(l) === id).length })).filter(c => c.qtd || c.id === filtroPapel)];
    const recentes = filtrar(contas.recentes).filter(r => !filtroEvento || r.evento === filtroEvento);
    const qtdGoogle = logins.filter(l => String(l.status || 'ATIVO') === 'ATIVO' && l.ultimo_metodo === 'google').length;
    const qtdAtivos = logins.filter(l => String(l.status || 'ATIVO') === 'ATIVO').length;
    const perguntas = contas.perguntaAtualizacao || [];
    const dataCurta = (v) => { const d = new Date(v); return isNaN(d) ? '—' : d.toLocaleDateString(localeAtual(), { day: '2-digit', month: '2-digit', year: 'numeric' }); };
    const textoSituacao = (l) => {
        const p = l.pergunta;
        const partes = [];
        if (p.codigo === 'em_dia') partes.push(tx('Respondeu há {qtd} dias. Vence em {data}.', { qtd: p.dias, data: dataCurta(p.venceEm) }));
        else if (p.codigo === 'vencida') partes.push(tx('Respondeu há {qtd} dias (passou de {max}). A pergunta aparece de novo na próxima entrada.', { qtd: p.dias, max: DIAS_RECONFIRMAR }));
        else if (p.codigo === 'nunca_mas_entrou') partes.push(tx('Nunca respondeu, mas já entrou no sistema. A janela deveria ter aparecido: vale conferir com a pessoa.'));
        else partes.push(tx('Nunca respondeu e ainda não entrou. Vai ver a pergunta quando entrar.'));
        if (p.semTelefone) partes.push(tx('Sem telefone (obrigatório).'));
        return partes.join(' ');
    };
    const perguntasMostradas = filtrar(perguntas).filter(l => !filtroResp || (filtroResp === 'sim' ? l.pergunta.respondeu : !l.pergunta.respondeu));
    const copiarQuemFalta = async () => {
        const falta = perguntas.filter(l => !l.pergunta.respondeu);
        if (!falta.length) { avisar(tx('Todo mundo respondeu.'), 'sucesso'); return; }
        const texto = falta.map(l => `${l.nome || l.email} — ${l.unidade || '—'}`).join('\n');
        try { await navigator.clipboard.writeText(texto); avisar(tx('Lista copiada: {qtd} pessoas.', { qtd: falta.length }), 'sucesso'); }
        catch { avisar(tx('Não foi possível copiar.'), 'erro'); }
    };
    const ABAS_TODAS = [
        ['pedidos', 'Pedidos', UserPlus, contas.pedidos.length + (mudancas?.pedidos || []).filter(x => x.pode_decidir).length, 'rose'],
        ['recentes', 'Entradas recentes', LogIn, contas.recentes.filter(r => r.evento === 'LOGIN').length, 'azul'],
        ['sem', 'Sem acesso', ShieldAlert, contas.semAcesso.length, 'rose'],
        ['lideres', 'Líderes por unidade', Crown, contas.unidadesSemLider.length, 'amarelo'],
        ['dados', 'Dados não confirmados', UserCheck, contas.naoConfirmados.length, 'amarelo'],
        ['pergunta', 'Pergunta de atualização', MessageCircleQuestion, perguntas.filter(l => !l.pergunta.respondeu).length, 'amarelo'],
        ['alertas', '"Não fui eu"', AlertOctagon, contas.alertas.length, 'rose'],
        ['logins', 'Entradas e senha', Users, qtdAtivos, 'cinza'],
    ];
    const ABAS = ABAS_TODAS.filter(([id]) => !somenteAbas || somenteAbas.includes(id));
    const corNumero = { rose: 'bg-rose-500 text-white', amarelo: 'bg-amber-500 text-white', azul: 'bg-blue-600 text-white', cinza: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200' };

    return (
        <div className="space-y-3">
            {/* RESUMO E ATUALIZAR (o título e as abas principais ficam em Central.jsx) */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <p className="text-[13px] font-semibold text-slate-500 dark:text-slate-400">
                    {tx('{qtd} pedidos', { qtd: contas.pedidos.length })} · {tx('{qtd} sem acesso há 7+ dias', { qtd: contas.semAcesso.length })} · <Globe className="inline w-3.5 h-3.5 -mt-0.5" /> {tx('Google: {feito} de {total} já entraram', { feito: qtdGoogle, total: qtdAtivos })}
                </p>
                <button type="button" onClick={atualizar} className="h-9 max-md:h-10 px-3 rounded-xl text-[13px] font-bold text-slate-600 hover:bg-slate-100 inline-flex items-center gap-1.5 dark:text-slate-300 dark:hover:bg-slate-800">
                    {carregando ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}{tx('Atualizar')}
                    <span className="text-[11px] font-semibold text-slate-400">{atualizadoEm.toLocaleTimeString(localeAtual(), { hour: '2-digit', minute: '2-digit' })}</span>
                </button>
            </div>

            {/* ABAS */}
            {ABAS.length > 1 && <div className="flex gap-1 p-1 bg-white rounded-xl border border-slate-200 overflow-x-auto custom-scrollbar dark:bg-slate-900 dark:border-slate-800" role="tablist">
                {ABAS.map(([id, rotulo, Icone, qtd, cor]) => {
                    const sel = aba === id;
                    return (
                        <button key={id} type="button" role="tab" aria-selected={sel} onClick={() => { setAba(id); setFiltroPapel(''); setBusca(''); setFiltroEvento(''); }}
                            className={`h-9 max-md:h-10 px-3 rounded-lg text-[12px] font-black uppercase tracking-wide inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${sel ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
                            <Icone className="w-4 h-4" />{tx(rotulo)}
                            {qtd > 0 && <span className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] inline-flex items-center justify-center ${sel ? 'bg-white/25 text-white' : corNumero[cor]}`}>{qtd}</span>}
                        </button>
                    );
                })}
            </div>}

            {/* FILTROS E BUSCA */}
            {['sem', 'dados', 'logins', 'pergunta'].includes(aba) && (
                <Filtros chips={chipsPapel(aba === 'sem' ? contas.semAcesso : aba === 'dados' ? contas.naoConfirmados : aba === 'pergunta' ? perguntas : logins)} valor={filtroPapel} onValor={setFiltroPapel}
                    busca={busca} onBusca={setBusca} placeholder={tx('Buscar nome, e-mail ou unidade...')}>
                    {aba === 'logins' && (
                        <button type="button" onClick={() => setSoSemGoogle(v => !v)} aria-pressed={soSemGoogle}
                            className={`h-8 max-md:h-10 px-3 rounded-full text-[12px] font-black inline-flex items-center gap-1.5 ${soSemGoogle ? 'bg-blue-600 text-white' : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'}`}>
                            <Globe className="w-3.5 h-3.5" />{tx('Só quem ainda não entrou pelo Google')}
                        </button>
                    )}
                </Filtros>
            )}

            {/* PEDIDOS */}
            {aba === 'pedidos' && <PedidosAcesso emLinhas pedidos={contas.pedidos} ehAdmin={ehAdmin} unidades={unidades} onDecidido={atualizar} />}

            {/* ENTRADAS RECENTES */}
            {aba === 'recentes' && (<>
                <Filtros chips={[['', 'Todas'], ['LOGIN', 'Entrou'], ['NEGADO', 'Acesso negado']].map(([id, r]) => ({ id, rotulo: tx(r), qtd: contas.recentes.filter(x => !id || x.evento === id).length, alerta: id === 'NEGADO' }))}
                    valor={filtroEvento} onValor={setFiltroEvento} busca={busca} onBusca={setBusca} placeholder={tx('Buscar nome, e-mail ou unidade...')} />
                <Tabela grade="lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1.2fr)_140px_minmax(0,1fr)]" titulos={[tx('Pessoa'), tx('Unidade'), tx('Quando'), tx('O que')]}>
                    {recentes.length ? recentes.map(r => (
                        <LinhaTabela key={r.id} grade="lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1.2fr)_140px_minmax(0,1fr)]">
                            <Cartao pessoa={r} />
                            {papelUnidade(r)}
                            <span className="text-[13px] font-bold text-slate-700 tabular-nums dark:text-slate-200">{ha(r.quando)}<span className="block text-[11px] font-semibold text-slate-400">{quando(r.quando)}</span></span>
                            <span className={`text-[13px] font-black ${r.evento === 'LOGIN' ? 'text-emerald-600 dark:text-emerald-400' : r.evento === 'NEGADO' ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>
                                {tx(EVENTO[r.evento] || r.evento)}
                                <span className="block text-[11px] font-semibold text-slate-400">{[r.metodo === 'google' ? 'Google' : r.metodo === 'senha' ? tx('Senha') : r.metodo, r.dispositivo].filter(Boolean).join(' · ') || '—'}</span>
                            </span>
                        </LinhaTabela>
                    )) : <Vazio texto={contas.recentes.length ? tx('Nada encontrado.') : tx('Ninguém entrou nas últimas 48 horas.')} />}
                </Tabela>
            </>)}

            {/* SEM ACESSO */}
            {aba === 'sem' && (
                <Tabela grade="lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1.2fr)_160px_44px]" titulos={[tx('Pessoa'), tx('Unidade'), tx('Último login'), '']}>
                    {filtrar(contas.semAcesso).length ? filtrar(contas.semAcesso).map(l => (
                        <LinhaTabela key={l.email} grade="lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1.2fr)_160px_44px]">
                            <Cartao pessoa={l} />
                            {papelUnidade(l)}
                            <span className="text-[13px] font-black text-rose-600 dark:text-rose-400">{l.nunca ? tx('nunca entrou') : tx('há {qtd} dias', { qtd: l.dias })}{senhaAte(l)}</span>
                            {menuLogin(l)}
                        </LinhaTabela>
                    )) : <Vazio />}
                </Tabela>
            )}

            {/* LÍDERES POR UNIDADE */}
            {aba === 'pedidos' && <PedidosMudanca pedidos={mudancas?.pedidos || []} onAprovar={(pedido) => setMovendo({ pedido })} onMudou={atualizar} />}
            {aba === 'lideres' && (
                <LideresUnidades lideres={contas.lideres} tempPorUnidade={contas.tempPorUnidade} candidatos={candidatosLider} colaboradores={colaboradores}
                    ehAdmin={ehAdmin} podeLiberar={podeLiberar} onFuncao={setMudanca} onMover={setMovendo} onFeito={atualizar}
                    onTemporario={(unidade) => { setTempInicial({ unidades: [unidade], chave: Date.now() }); }} />
            )}

            {movendo && <JanelaMoverUnidade {...movendo} mudancas={mudancas} todas={contas.lideres} ehAdmin={ehAdmin} onFechar={() => setMovendo(null)} onFeito={() => { setMovendo(null); atualizar(); }} />}
            {mudanca && <JanelaFuncaoLider {...mudanca} ehAdmin={ehAdmin} onFechar={() => setMudanca(null)} onFeito={() => { setMudanca(null); atualizar(); }} />}

            {/* TEMPORÁRIOS (13/11/2026) */}
            {aba === 'lideres' && <h3 className="px-1 pt-2 text-[12px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-300">{tx('Temporários')}</h3>}
            {aba === 'lideres' && <AbaTemporarios key={tempInicial?.chave || 'temp'} contas={contas} ehAdmin={ehAdmin} unidades={unidades} podeLiberar={podeLiberar} onMudou={atualizar}
                inicial={tempInicial} pessoas={logins.filter(l => String(l.status || 'ATIVO') === 'ATIVO' && papelDe(l) !== 'RECEPCAO')} />}

            {/* DADOS NÃO CONFIRMADOS */}
            {aba === 'dados' && (<>
                <Tabela grade="lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1.2fr)_180px]" titulos={[tx('Pessoa'), tx('Unidade'), tx('Confirmado em')]}>
                    {filtrar(contas.naoConfirmados).length ? filtrar(contas.naoConfirmados).map(l => (
                        <LinhaTabela key={l.email} grade="lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1.2fr)_180px]">
                            <Cartao pessoa={l} detalhe={l.telefone ? null : <span className="font-black text-rose-600 dark:text-rose-400">{tx('sem telefone')}</span>} />
                            {papelUnidade(l)}
                            <span className="text-[13px] font-bold text-amber-700 dark:text-amber-300">{l.dados_confirmados_em ? quando(l.dados_confirmados_em) : tx('nunca')}</span>
                        </LinhaTabela>
                    )) : <Vazio />}
                </Tabela>
                <p className="px-1 text-[12px] font-semibold text-slate-400">{tx('A pessoa confirma sozinha na próxima vez que entrar (a janela é obrigatória).')}</p>
            </>)}

            {/* PERGUNTA DE ATUALIZAÇÃO (11/12/2026): quem respondeu e quem não respondeu a confirmação dos dados a cada 30 dias */}
            {aba === 'pergunta' && (<>
                <div className="flex flex-wrap items-center gap-2 px-1">
                    <p className="text-[13px] font-bold text-slate-600 dark:text-slate-300">
                        <span className="text-emerald-600 dark:text-emerald-400">{tx('{qtd} responderam', { qtd: perguntas.filter(l => l.pergunta.respondeu).length })}</span> · <span className="text-amber-700 dark:text-amber-300">{tx('{qtd} não responderam', { qtd: perguntas.filter(l => !l.pergunta.respondeu).length })}</span>
                    </p>
                    {[['', 'Todos'], ['sim', 'Responderam'], ['nao', 'Não responderam']].map(([id, r]) => (
                        <button key={id} type="button" onClick={() => setFiltroResp(id)} aria-pressed={filtroResp === id}
                            className={`h-8 max-md:h-10 px-3 rounded-full text-[12px] font-black ${filtroResp === id ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>{tx(r)}</button>
                    ))}
                    <button type="button" onClick={copiarQuemFalta} className="h-8 max-md:h-10 px-3 rounded-full text-[12px] font-black inline-flex items-center gap-1.5 bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"><Copy className="w-3.5 h-3.5" />{tx('Copiar lista de quem não respondeu')}</button>
                </div>
                <Tabela grade="lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1.1fr)_130px_150px_minmax(0,1.8fr)]" titulos={[tx('Pessoa'), tx('Unidade'), tx('Respondeu?'), tx('Último login'), tx('Situação')]}>
                    {perguntasMostradas.length ? perguntasMostradas.map(l => (
                        <LinhaTabela key={l.email} grade="lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1.1fr)_130px_150px_minmax(0,1.8fr)]">
                            <Cartao pessoa={l} />
                            {papelUnidade(l)}
                            {l.pergunta.respondeu
                                ? <span className="text-[13px] font-black text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1"><CheckCircle2 className="w-4 h-4" />{tx('Respondeu')}<span className="text-[11px] font-semibold text-slate-400">{dataCurta(l.dados_confirmados_em)}</span></span>
                                : <span className="text-[13px] font-black text-amber-700 dark:text-amber-300 inline-flex items-center gap-1"><Clock className="w-4 h-4" />{tx('Não respondeu')}</span>}
                            {ultimoLogin(l)}
                            <span className={`text-[12px] font-semibold ${l.pergunta.semTelefone || l.pergunta.codigo === 'nunca_mas_entrou' ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>{textoSituacao(l)}</span>
                        </LinhaTabela>
                    )) : <Vazio texto={perguntas.length ? tx('Nada encontrado.') : tx('Ninguém para responder.')} />}
                </Tabela>
                <p className="px-1 text-[12px] font-semibold text-slate-400">{tx('Recebem a pergunta: Líder, Aspira, Mentor e Admin ativos (a Recepção não recebe). O sistema só guarda a data da resposta, não guarda se a janela abriu na tela.')}</p>
            </>)}

            {/* NÃO FUI EU */}
            {aba === 'alertas' && (
                <Tabela grade="lg:grid-cols-[minmax(0,1.5fr)_minmax(0,2fr)_110px]" titulos={[tx('Pessoa'), tx('O que'), '']}>
                    {contas.alertas.length ? contas.alertas.map(a => (
                        <LinhaTabela key={a.id} grade="lg:grid-cols-[minmax(0,1.5fr)_minmax(0,2fr)_110px]">
                            <Cartao pessoa={a} />
                            <span className="text-[13px] font-black text-rose-600 dark:text-rose-400">
                                {tx('acesso de {quando} pelo {metodo} · {dispositivo}', { quando: quando(a.acesso_quando), metodo: a.acesso_metodo || '—', dispositivo: a.acesso_dispositivo || '—' })}
                                {a.texto && <span className="block text-[12px] font-semibold text-slate-500 dark:text-slate-400">{a.texto}</span>}
                            </span>
                            <button type="button" onClick={async () => { try { await resolverAlerta(a.id); atualizar(); } catch (e) { avisar(e.message, 'erro'); } }}
                                className="h-9 max-md:h-10 px-3 rounded-lg border border-blue-200 text-blue-700 text-[11px] font-black uppercase hover:bg-blue-50 dark:border-blue-500/30 dark:text-blue-300">{tx('Resolvido')}</button>
                        </LinhaTabela>
                    )) : <Vazio />}
                </Tabela>
            )}

            {/* TODOS OS LOGINS */}
            {aba === 'logins' && (<>
                {/* CELULAR (26/11/2026, tela de Admin): arrasta para o lado com a coluna Pessoa parada */}
                <div className="md:hidden">
                    <Caixa>
                        <div className="overflow-x-auto custom-scrollbar pb-52">
                            <table className="tabela-arrasta w-full min-w-[720px] text-left border-collapse">
                                <thead className="bg-slate-50 dark:bg-slate-800/60">
                                    <tr>{[tx('Pessoa'), tx('Papel'), tx('Unidade'), tx('Situação'), tx('Telefone'), tx('Último login'), ''].map((t, i) => <th key={i} className="px-3 py-2 border-b border-slate-200 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:border-slate-800 dark:text-slate-400">{t}</th>)}</tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {loginsMostrados().map(l => (
                                        <tr key={l.email}>
                                            <td className="px-3 py-2.5 align-top w-[170px] min-w-[170px] max-w-[170px]"><Pessoa l={l} /></td>
                                            <td className="px-3 py-2.5 align-top"><EtiquetaPapel role={l.role} posto={l.posto} /></td>
                                            <td className="px-3 py-2.5 align-top text-[13px] font-bold uppercase text-slate-700 dark:text-slate-200">{l.unidade}</td>
                                            <td className="px-3 py-2.5 align-top">{situacaoLogin(l)}{l.inativado_motivo && String(l.status || 'ATIVO') !== 'ATIVO' && <span className="block text-[11px] font-semibold text-slate-400">{l.inativado_motivo}</span>}</td>
                                            <td className="px-3 py-2.5 align-top whitespace-nowrap text-[13px] font-semibold text-slate-600 dark:text-slate-300">{l.telefone ? telefoneBonito(l.telefone) : '—'}</td>
                                            <td className="px-3 py-2.5 align-top whitespace-nowrap">{ultimoLogin(l)}</td>
                                            <td className="px-3 py-2.5 align-top">{menuLogin(l)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Caixa>
                </div>
                <Tabela className="max-md:hidden" grade="lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1.2fr)_130px_140px_44px]" titulos={[tx('Pessoa'), tx('Unidade'), tx('Situação'), tx('Último login'), '']}>
                    {loginsMostrados().map(l => (
                        <LinhaTabela key={l.email} grade="lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1.2fr)_130px_140px_44px]">
                            <Cartao pessoa={l} />
                            {papelUnidade(l)}
                            <span>{situacaoLogin(l)}{l.inativado_motivo && String(l.status || 'ATIVO') !== 'ATIVO' && <span className="block text-[11px] font-semibold text-slate-400">{l.inativado_motivo}</span>}</span>
                            {ultimoLogin(l)}
                            {menuLogin(l)}
                        </LinhaTabela>
                    ))}
                    {!loginsMostrados().length && <Vazio texto={tx('Nada encontrado.')} />}
                </Tabela>
            </>)}
        </div>
    );
};

export default PaginaAcessos;
