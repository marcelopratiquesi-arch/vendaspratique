import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { supabase, conexaoParaCriarLogin } from '../../supabaseClient.js';
import ModalUnidadesMentor from '../../components/Modals/ModalUnidadesMentor.jsx';
import AbaPermissoes from '../../permissoes/AbaPermissoes.jsx';
import { avisar } from '../../components/avisar.js';
import { tx } from '../../i18n/traduzir.js';
import AbaLogins from '../Configuracoes/AbaLogins.jsx';
import JanelaLogin from '../Configuracoes/JanelaLogin.jsx';
import { normalizarUnidade, unidadesDoMentorEm } from '../Configuracoes/conferenciaLogins.js';
import { mudarSituacao } from '../../components/acesso/acessoBanco.js';

// ==========================================
// Cadastro de logins e Permissões (só o Admin). Veio de Configurações para o menu Acessos em 04/12/2026
// (decisão do dono: tudo sobre quem entra no sistema num lugar só). As regras de gravar são as mesmas.
// vista = 'logins' | 'permissoes'; onVista troca a aba (atalho "Permissões deste login").
// ==========================================
const GestaoLogins = ({ vista, onVista, unidades = [], emailLogado = '' }) => {
    const [usuariosAcesso, setUsuariosAcesso] = useState([]);
    const [carregando, setCarregando] = useState(true);
    const [vinculosMentor, setVinculosMentor] = useState({});
    const [mentorEditando, setMentorEditando] = useState(null);
    const [janela, setJanela] = useState(null); // null | { login: null (novo) | objeto (editar) }
    const [loginPermissoes, setLoginPermissoes] = useState('');
    const [excecoesPorEmail, setExcecoesPorEmail] = useState({});

    // Quantas exceções de permissão cada login tem (etiqueta na lista; 09/11/2026). Sem a tabela, fica sem etiqueta.
    const carregarExcecoes = useCallback(async () => {
        const { data, error } = await supabase.from('permissoes_excecao').select('email');
        if (error) { console.warn('Logins: não foi possível ler as exceções de permissão.', error); return; }
        const mapa = {};
        (data || []).forEach(l => { const e = String(l.email || '').toLowerCase().trim(); mapa[e] = (mapa[e] || 0) + 1; });
        setExcecoesPorEmail(mapa);
    }, []);

    const carregarVinculosMentor = useCallback(async () => {
        const { data, error } = await supabase.from('mentor_unidades').select('mentor_email, unidade');
        if (error) { console.error('Erro ao carregar as unidades dos mentores:', error); return; }
        const mapa = {};
        (data || []).forEach(l => {
            const email = String(l.mentor_email || '').toLowerCase().trim();
            (mapa[email] = mapa[email] || []).push(l.unidade);
        });
        setVinculosMentor(mapa);
    }, []);
    const unidadesDoMentor = (email) => unidadesDoMentorEm(vinculosMentor, email);

    useEffect(() => {
        let ativo = true;
        (async () => {
            const { data, error } = await supabase.from('usuarios_sistema').select('*');
            if (!ativo) return;
            if (error) { console.error('Erro ao carregar os logins:', error); avisar(tx('Não foi possível carregar os logins: {erro}', { erro: error.message }), 'erro'); }
            if (data) setUsuariosAcesso(data);
            setCarregando(false);
        })();
        carregarVinculosMentor();
        carregarExcecoes();
        return () => { ativo = false; };
    }, [carregarVinculosMentor, carregarExcecoes]);

    const confirmarSaidaDeMentor = (existente, novoPapel) => {
        const qtd = unidadesDoMentor(existente?.email).length;
        if (existente?.role !== 'MENTOR' || novoPapel === 'MENTOR' || qtd === 0) return true;
        return window.confirm(tx("Este login tem {qtdVinculos} {v2} como Mentor. Elas serão removidas.\n\nContinuar?", { qtdVinculos: qtd, v2: qtd === 1 ? tx('unidade vinculada') : tx('unidades vinculadas') }));
    };

    // Novo login: igual a antes (cria o login numa conexão separada; o Admin continua conectado como ele mesmo)
    // Posto (Líder/Aspira, 13/11/2026): sem o SQL de 13/11/2026 o campo ainda não existe; grava sem ele (vale Líder)
    const gravarComPosto = async (fazer, dados) => {
        let r = await fazer(dados);
        if (r.error && 'posto' in dados && /posto/i.test(r.error.message || '')) {
            if (dados.posto === 'ASPIRA') return { error: { message: tx('Para ter Aspira, rode no Supabase o passo 1 de sql/2026-11-13-aspira-temporario.') } };
            const { posto: _sem, ...resto } = dados;
            r = await fazer(resto);
        }
        if (r.error && /usuarios_um_lider_por_posto|duplicate key/i.test(r.error.message || '')) {
            return { error: { message: tx('Esta unidade já tem um {posto} ativo. Troque pela aba Acessos → Liderança ou inative o atual antes.', { posto: dados.posto === 'ASPIRA' ? tx('Aspira') : tx('Líder') }) } };
        }
        if (r.error && /usuarios_sistema_unidade_obrigatoria/i.test(r.error.message || '')) {
            return { error: { message: tx('Líder e Recepção precisam de uma unidade (não pode ser "Todas").') } };
        }
        return r;
    };

    const criarLogin = async ({ email, senha, nome, role, unidade, posto }) => {
        if (usuariosAcesso.some(u => String(u.email).toLowerCase().trim() === email)) {
            avisar(tx('Este e-mail já tem login. Use o botão Editar na lista.'), 'atencao');
            return false;
        }
        const { error: authError } = await conexaoParaCriarLogin().auth.signUp({ email, password: senha });
        if (authError && !authError.message.includes('already registered')) {
            avisar(tx("Erro na autenticação do Supabase: {message}", { message: authError.message }), 'erro');
            return false;
        }
        const { data, error } = await gravarComPosto(d => supabase.from('usuarios_sistema').upsert(d).select(),
            { email, nome, role, unidade, ...(role === 'LIDER' ? { posto: posto || 'TITULAR' } : {}) });
        if (error || !data?.[0]) { avisar(tx("Erro ao salvar permissões: {v2}", { v2: error?.message || '' }), 'erro'); return false; }
        setUsuariosAcesso(lista => [...lista.filter(u => u.email !== email), data[0]]);
        avisar(tx('Login criado: {nome}.', { nome }), 'sucesso');
        if (role === 'MENTOR') avisar(tx('Agora marque as unidades deste Mentor (botão "Unidades" na linha dele).'), 'atencao');
        return true;
    };

    // Editar: troca nível, nome e unidade (o e-mail e a senha não mudam)
    const editarLogin = async (existente, { nome, role, unidade, posto }) => {
        const email = String(existente.email).toLowerCase().trim();
        if (email === String(emailLogado || '').toLowerCase().trim() && role !== String(existente.role).toUpperCase()) {
            avisar(tx('Você não pode mudar o nível do seu próprio login (para não ficar sem acesso).'), 'erro');
            return false;
        }
        if (!confirmarSaidaDeMentor(existente, role)) return false;
        const { data, error } = await gravarComPosto(d => supabase.from('usuarios_sistema').update(d).eq('email', existente.email).select(),
            { nome, role, unidade, ...(role === 'LIDER' ? { posto: posto || 'TITULAR' } : {}) });
        if (error || !data?.[0]) { avisar(tx("Erro ao salvar permissões: {v2}", { v2: error?.message || tx('nenhuma linha alterada') }), 'erro'); return false; }
        setUsuariosAcesso(lista => lista.map(u => (u.email === existente.email ? data[0] : u)));
        carregarVinculosMentor();
        avisar(tx('Login atualizado: {nome}.', { nome }), 'sucesso');
        return true;
    };

    const aoSalvarJanela = async (dados) => {
        const ok = janela?.login ? await editarLogin(janela.login, dados) : await criarLogin(dados);
        if (ok) setJanela(null);
        return ok;
    };

    // Revogar = INATIVAR (decisão do dono, 13/11/2026): o login não é mais apagado. Fica guardado (histórico,
    // líderes, quem aprovou) e pode ser reativado em Acessos → Logins. O banco registra quem e por quê.
    const revogar = async (u) => {
        if (String(u.status || 'ATIVO').toUpperCase() === 'INATIVO') { avisar(tx('Este login já está inativo.'), 'atencao'); return; }
        const motivo = window.prompt(tx('Inativar o acesso de {email}? A pessoa não consegue mais entrar, mas nada é apagado (dá para reativar). Motivo:', { email: u.email }));
        if (motivo === null) return;
        if (motivo.trim().length < 5) { avisar(tx('Cancelado: o motivo precisa ter pelo menos 5 letras.'), 'atencao'); return; }
        try { await mudarSituacao(u.email, 'INATIVO', motivo.trim()); }
        catch (error) { avisar(tx('Não foi possível inativar o acesso: {erro}', { erro: error.message }), 'erro'); return; }
        setUsuariosAcesso(lista => lista.map(x => (x.email === u.email ? { ...x, status: 'INATIVO', inativado_motivo: motivo.trim() } : x)));
        avisar(tx('Acesso inativado: {email}.', { email: u.email }), 'sucesso');
    };

    // Salva as unidades marcadas para o mentor: tira as desmarcadas e inclui as novas (só Admin; o banco confere)
    const salvarUnidadesMentor = async (nomesMarcados) => {
        if (!mentorEditando) return false;
        const atuais = unidadesDoMentor(mentorEditando.email);
        const marcadasNorm = new Set(nomesMarcados.map(normalizarUnidade));
        const atuaisNorm = new Set(atuais.map(normalizarUnidade));
        const remover = atuais.filter(n => !marcadasNorm.has(normalizarUnidade(n)));
        const incluir = nomesMarcados.filter(n => !atuaisNorm.has(normalizarUnidade(n)));

        const falhou = async (error) => {
            avisar(tx("Não foi possível salvar as unidades do mentor.\n\n{v2}", { v2: error?.message || '' }), 'erro');
            await carregarVinculosMentor();
            return false;
        };
        if (remover.length > 0) {
            const { error } = await supabase.from('mentor_unidades').delete()
                .eq('mentor_email', mentorEditando.email).in('unidade', remover);
            if (error) return falhou(error);
        }
        if (incluir.length > 0) {
            const { error } = await supabase.from('mentor_unidades')
                .insert(incluir.map(unidade => ({ mentor_email: mentorEditando.email, unidade })));
            if (error) return falhou(error);
        }
        await carregarVinculosMentor();
        setMentorEditando(null);
        avisar(tx("Alterações salvas com sucesso!"), 'sucesso');
        return true;
    };

    // Voltando para o cadastro: esquece o login escolhido e relê as exceções (podem ter mudado nas Permissões)
    useEffect(() => { if (vista === 'logins') { setLoginPermissoes(''); carregarExcecoes(); } }, [vista, carregarExcecoes]);
    const abrirPermissoesDo = (u) => { setLoginPermissoes(String(u.email || '').toLowerCase().trim()); onVista('permissoes'); };

    return (
        <div className="space-y-3">
            {vista === 'logins' ? (<>
                <div className="flex justify-end">
                    <button type="button" onClick={() => setJanela({ login: null })}
                        className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-black uppercase tracking-widest inline-flex items-center gap-2 shadow-sm">
                        <UserPlus className="w-4 h-4" />{tx('Novo login')}
                    </button>
                </div>
                <AbaLogins
                    usuarios={usuariosAcesso}
                    unidades={unidades}
                    vinculos={vinculosMentor}
                    excecoesPorEmail={excecoesPorEmail}
                    carregando={carregando}
                    onEditar={(u) => setJanela({ login: u })}
                    onUnidadesMentor={setMentorEditando}
                    onPermissoes={abrirPermissoesDo}
                    onRevogar={revogar}
                />
            </>) : (
                <AbaPermissoes key={loginPermissoes || 'nivel'} usuarios={usuariosAcesso} loginInicial={loginPermissoes} />
            )}

            {janela && (
                <JanelaLogin
                    key={janela.login?.email || 'novo'}
                    login={janela.login}
                    unidades={unidades}
                    onCancelar={() => setJanela(null)}
                    onSalvar={aoSalvarJanela}
                />
            )}

            {mentorEditando && (
                <ModalUnidadesMentor
                    mentor={mentorEditando}
                    unidades={unidades}
                    marcadasIniciais={unidadesDoMentor(mentorEditando.email)}
                    onCancelar={() => setMentorEditando(null)}
                    onSalvar={salvarUnidadesMentor}
                />
            )}
        </div>
    );
};

export default GestaoLogins;
