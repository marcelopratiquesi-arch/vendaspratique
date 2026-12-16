import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient.js';
import { Database, Users, Layers, Building, ArrowLeft } from 'lucide-react';

import TabEquipe from './TabEquipe.jsx';
import ModalColaborador from './ModalColaborador.jsx';
import JanelaDesligamento from './JanelaDesligamento.jsx';
import { loginDoDesligado } from './loginDoDesligado.js';
import { mudarSituacao } from '../../components/acesso/acessoBanco.js';
import TabCatalogo from './TabCatalogo.jsx';
import ModalCatalogo from './ModalCatalogo.jsx';
import { bancoTemUnidadesDoItem } from './unidadesDoItem.js';
import TabSetores from './TabSetores.jsx';
import ModalSetor from './ModalSetor.jsx';
import TabUnidades from './TabUnidades.jsx';
import { useI18n } from '../../i18n/I18nContext.jsx';
import { avisar } from '../../components/avisar.js';
import { tx } from '../../i18n/traduzir.js';
import { podeVer, podeFazer } from '../../permissoes/catalogoPermissoes.js';
import { consumirSubaba, avisarSubabaAtual, EVENTO_PEDIR_SUBABA } from '../../components/subAbas.js';
import { normalizeString } from '../AnaliseVendas/utils.js';
import { acharPorCpf, vincularUnidade, tirarDaUnidade, pedirVinculo, atualizarVinculado, mesclarColaborador, mesmaUnidade, avisarEquipeMudou } from './vinculosEquipe.js';

// 🔥 CORREÇÃO: Adicionado 'usuarioVirtual' à assinatura de props para espelhar a unidade da TopBar
// todasUnidades/setUnidades (09/11/2026): a aba Unidades mostra também as desativadas (o "unidades" daqui são só as visíveis)
const CadastroGeral = ({ usuarioLogado, usuarioVirtual, unidades = [], todasUnidades, setUnidades, pendencias = [], pendenciasCarregadas = true, abrirTela, gruposCatalogo = [], recarregarCatalogo, planos, setPlanos, produtos, setProdutos, servicos, setServicos, colaboradores, setColaboradores }) => {
    useI18n(); // redesenha ao trocar o idioma
    // A aba pode vir pedida pelo menu lateral (subabas, 09/11/2026)
    const [abaAtiva, setAbaAtiva] = useState(() => consumirSubaba('cadastros') || 'equipe');
    useEffect(() => {
        const aoPedir = (e) => { if (e.detail?.tela !== 'cadastros') return; const aba = consumirSubaba('cadastros'); if (aba) { setAbaAtiva(aba === 'setores' ? 'equipe' : aba); setVerSetores(aba === 'setores'); } };
        window.addEventListener(EVENTO_PEDIR_SUBABA, aoPedir);
        return () => window.removeEventListener(EVENTO_PEDIR_SUBABA, aoPedir);
    }, []);
    const [listaSetores, setListaSetores] = useState([]);
    
    const [modalColabAberto, setModalColabAberto] = useState(false);
    const [colabEditando, setColabEditando] = useState(null);
    
    const [modalCatAberto, setModalCatAberto] = useState(false);
    const [catEditando, setCatEditando] = useState(null);

    const [modalSetorAberto, setModalSetorAberto] = useState(false);
    const [setorEditando, setSetorEditando] = useState(null);

    const [isSubmitting, setIsSubmitting] = useState(false);

    // Contexto de Permissão Global
    const roleBaseApp = usuarioVirtual?.role || usuarioLogado?.role || '';
    const temVisaoGlobal = roleBaseApp === 'ADMIN' || roleBaseApp === 'MENTOR';
    // Vincular direto a outra unidade e desligar quem está em várias: Admin e Mentor DE VERDADE (com uma unidade escolhida
    // no topo eles viram "Líder" no role; e o Líder com várias unidades vira "Mentor"). O banco confere de novo.
    const podeVincularDireto = ['ADMIN', 'MENTOR'].includes(String(usuarioVirtual?.roleReal || usuarioLogado?.roleReal || usuarioLogado?.role || '').toUpperCase());
    // Editar a equipe: permissão 807 (padrão: Admin, Mentor e Líder; o banco confere, só nas unidades da pessoa)
    const podeEditarEquipe = podeFazer(usuarioVirtual || usuarioLogado, '807');
    // Catálogo e setores: Admin de verdade, mesmo com uma unidade escolhida no topo (corrigido em 06/11/2026;
    // antes o Admin virava "Líder" ao escolher a unidade e perdia o botão de alterar)
    const ehAdmin = (usuarioLogado?.roleReal || roleBaseApp) === 'ADMIN';

    // Abas pelas permissões (Configurações → Permissões, 06/11/2026; padrão = como era)
    // Setores é um botão dentro da Equipe e Alunos foi para o menu Alunos (04/12/2026, decisão do dono)
    const veEquipe = podeVer(usuarioLogado, '802');
    const veSetores = podeVer(usuarioLogado, '804');
    const abaLiberada = {
        equipe: veEquipe || veSetores,
        catalogo: podeVer(usuarioLogado, '803'),
        // Unidades (09/11/2026, veio de Configurações): só o Admin de verdade, mesmo com uma unidade no topo
        unidades: ehAdmin && podeVer(usuarioLogado, '808') && typeof setUnidades === 'function',
    };
    const ABAS = [
        ['equipe', tx("Equipe"), Users],
        ['catalogo', tx("Catálogo Geral"), Layers],
        ['unidades', tx("Unidades"), Building],
    ];
    const [verSetores, setVerSetores] = useState(() => abaAtiva === 'setores');
    const setoresAbertos = veSetores && (verSetores || !veEquipe);
    const abaMostrada = abaLiberada[abaAtiva] ? abaAtiva : (Object.keys(abaLiberada).find(id => abaLiberada[id]) || null);
    useEffect(() => { if (abaMostrada) avisarSubabaAtual('cadastros', abaMostrada); }, [abaMostrada]);

    const catalogoCompleto = [...(planos || []), ...(produtos || []), ...(servicos || [])];

    useEffect(() => {
        const fetchSetores = async () => {
            const { data } = await supabase.from('setores').select('*');
            if (data) setListaSetores(data);
        };
        fetchSetores();
    }, []);

    // --- CRUD: EQUIPE (COM SOFT DELETE / INATIVAÇÃO) ---
    const handleSaveColaborador = async (payload) => {
        setIsSubmitting(true);
        try {
            // CPF repetido na Equipe (revisão de 10/11/2026): a mesma pessoa duas vezes duplicaria o consultor na Nova Venda
            // e na comissão. Confere no banco (com e sem pontos) e na lista da tela.
            const cpfNumeros = String(payload.cpf || '').replace(/\D/g, '');
            const unidadeDestino = temVisaoGlobal ? payload.unidade : (usuarioVirtual?.unidade || usuarioLogado?.unidade);
            if (cpfNumeros.length === 11) {
                // A consulta segura enxerga a rede inteira (o Líder não lê o cadastro de outra unidade). Sem o SQL, vale a busca antiga.
                const achado = payload.id ? null : await acharPorCpf(cpfNumeros);
                let outro = achado && achado.id !== payload.id ? achado : null;
                if (!outro) {
                    const { data: mesmos, error: erroCpf } = await supabase.from('colaboradores').select('id, nome, unidade, ativo').in('cpf', [payload.cpf, cpfNumeros]);
                    if (erroCpf) console.warn('Equipe: não deu para conferir CPF repetido.', erroCpf);
                    const daTela = colaboradores.filter(c => String(c.cpf || '').replace(/\D/g, '') === cpfNumeros);
                    outro = [...(mesmos || []), ...daTela].find(c => c.id !== payload.id) || null;
                }
                if (outro) {
                    // Colaborador em várias unidades (15/12/2026, decisão do dono): a mesma pessoa pode trabalhar em mais de uma
                    // unidade. Em vez de bloquear, oferece vincular a esta unidade (Admin/Mentor direto; Líder pede).
                    const unidadesDele = outro.unidades || [outro.unidade];
                    const ja = unidadeDestino && unidadesDele.some(u => mesmaUnidade(u, unidadeDestino));
                    if (!payload.id && outro.ativo !== false && !ja && unidadeDestino && achado) {
                        const direto = podeVincularDireto;
                        const pergunta = direto
                            ? tx('{nome} já está na Equipe de {unidades}.\n\nO mesmo colaborador pode trabalhar em mais de uma unidade. Quer vincular {nome} também a {destino}?\n\nOs dados dele (CPF, conta, telefone, setor) continuam os mesmos, num cadastro só.', { nome: outro.nome, unidades: unidadesDele.join(', '), destino: unidadeDestino })
                            : tx('{nome} já está na Equipe de {unidades}.\n\nO mesmo colaborador pode trabalhar em mais de uma unidade. Quer PEDIR para vincular {nome} também a {destino}?\n\nO pedido vai para o Mentor ou o Admin liberarem. Enquanto isso, nada muda.', { nome: outro.nome, unidades: unidadesDele.join(', '), destino: unidadeDestino });
                        if (window.confirm(pergunta)) {
                            try {
                                if (direto) {
                                    await vincularUnidade(outro.id, unidadeDestino);
                                    avisar(tx('{nome} agora também trabalha em {destino}.', { nome: outro.nome, destino: unidadeDestino }), 'sucesso');
                                } else {
                                    await pedirVinculo(outro.id, unidadeDestino);
                                    avisar(tx('Pedido enviado. O Mentor ou o Admin vão liberar {nome} em {destino}.', { nome: outro.nome, destino: unidadeDestino }), 'sucesso');
                                }
                                avisarEquipeMudou();
                                setModalColabAberto(false);
                            } catch (erroVinculo) {
                                avisar(tx('Não foi possível vincular: {erro}', { erro: erroVinculo.message }), 'erro');
                            }
                        }
                        setIsSubmitting(false);
                        return;
                    }
                    avisar(ja
                        ? tx('{nome} já trabalha em {destino}. Edite o cadastro que já existe.', { nome: outro.nome, destino: unidadeDestino })
                        : tx('Este CPF já está na Equipe: {nome} ({unidade}{situacao}). Edite o cadastro que já existe em vez de criar outro.', { nome: outro.nome, unidade: outro.unidade || '—', situacao: outro.ativo === false ? ` · ${tx('desligado')}` : '' }), 'erro');
                    setIsSubmitting(false);
                    return;
                }
            }
            // Troca de CPF (10/12/2026, decisão do dono: "onde tem CPF, tudo acompanha"): o banco leva as vendas e os
            // pagamentos aprovados do CPF antigo para o novo (gatilho equipe_cpf_acompanha). Antes de salvar, mostra
            // quantas vendas vão junto. Sem o SQL de sql/2026-12-10-cpf-colaborador, avisa que NÃO vão junto.
            const antigo = payload.id ? colaboradores.find(c => c.id === payload.id) : null;
            const cpfAntigo = String(antigo?.cpf || '').replace(/\D/g, '');
            if (antigo && cpfAntigo.length === 11 && cpfNumeros.length === 11 && cpfAntigo !== cpfNumeros) {
                const mascara = (c) => c.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
                const { data: qtd, error: erroQtd } = await supabase.rpc('equipe_vendas_do_cpf', { p_cpf: cpfAntigo });
                const pergunta = erroQtd
                    ? tx('Você está trocando o CPF de {nome}: {antes} → {depois}.\n\nATENÇÃO: o banco ainda não leva as vendas junto (falta rodar o SQL de 10/12/2026). As vendas antigas vão continuar com o CPF antigo.\n\nSalvar mesmo assim?', { nome: antigo.nome, antes: mascara(cpfAntigo), depois: mascara(cpfNumeros) })
                    : tx('Você está trocando o CPF de {nome}: {antes} → {depois}.\n\nEste colaborador tem {qtd} venda(s) com o CPF antigo. Elas vão passar para o CPF novo, junto com os pagamentos de comissão já aprovados. Valor e comissão não mudam.\n\nSalvar?', { nome: antigo.nome, antes: mascara(cpfAntigo), depois: mascara(cpfNumeros), qtd: Number(qtd) || 0 });
                if (erroQtd) console.warn('Equipe: consulta equipe_vendas_do_cpf não existe — rode sql/2026-12-10-cpf-colaborador/1_cpf_acompanha.sql', erroQtd);
                if (!window.confirm(pergunta)) { setIsSubmitting(false); return; }
            }
            // Quem edita sem ser Admin/Mentor não muda a unidade principal (cadastro de pessoa que está em várias unidades)
            const unidadeFinal = temVisaoGlobal ? payload.unidade : (antigo ? (antigo.vinculoExtra ? antigo.unidadePrincipal : antigo.unidade) : (usuarioVirtual?.unidade || usuarioLogado?.unidade));
            const { unidadesExtras, ...semExtras } = payload;
            const finalPayload = { ...semExtras, unidade: unidadeFinal };
            const sincronizarExtras = async (id) => {
                if (!podeVincularDireto || !Array.isArray(unidadesExtras)) return;
                const antes = (antigo?.unidades || []).filter(u => !mesmaUnidade(u, unidadeFinal));
                const entrar = unidadesExtras.filter(u => !antes.some(a => mesmaUnidade(a, u)) && !mesmaUnidade(u, unidadeFinal));
                const sair = antes.filter(u => !unidadesExtras.some(a => mesmaUnidade(a, u)));
                const erros = [];
                for (const u of entrar) { try { await vincularUnidade(id, u); } catch (e) { erros.push(`${u}: ${e.message}`); } }
                for (const u of sair) { try { await tirarDaUnidade(id, u); } catch (e) { erros.push(`${u}: ${e.message}`); } }
                if (erros.length) avisar(tx('Algumas unidades não foram atualizadas: {erros}', { erros: erros.join(' · ') }), 'erro');
                if (entrar.length || sair.length) avisarEquipeMudou();
            };
            // Sem o campo "turno" no banco (falta rodar sql/2026-11-05-relatorio-fechamento), grava o resto e avisa
            const semTurno = (error) => /turno/i.test(error?.message || '');
            // Sem o campo data_inicio no banco (falta rodar sql/2026-11-18-gestao-a-vista), grava o resto e avisa
            const semInicio = (error) => /data_inicio/i.test(error?.message || '');
            const avisarSemInicio = () => { console.warn('Equipe: campo data_inicio não existe no banco — rode sql/2026-11-18-gestao-a-vista/1_data_inicio_e_meta.sql'); avisar(tx('A data de início não foi gravada: falta criar o campo no banco (SQL da Gestão à Vista).'), 'atencao'); };
            const avisarSemTurno = () => { console.warn('Equipe: campo turno não existe no banco — rode sql/2026-11-05-relatorio-fechamento/1_envios_e_turno.sql'); if (payload.turno) avisar(tx('O turno não foi gravado: falta criar o campo no banco (SQL do relatório de fechamento).'), 'atencao'); };

            if (payload.id) {
                let { data, error } = await supabase.from('colaboradores').update(finalPayload).eq('id', payload.id).select();
                if (error && semTurno(error)) { delete finalPayload.turno; avisarSemTurno(); ({ data, error } = await supabase.from('colaboradores').update(finalPayload).eq('id', payload.id).select()); }
                if (error && semInicio(error)) { delete finalPayload.data_inicio; avisarSemInicio(); ({ data, error } = await supabase.from('colaboradores').update(finalPayload).eq('id', payload.id).select()); }
                if (error) throw error;
                let novo = data?.[0];
                if (!novo) {
                    // A regra do banco não deixa editar cadastro cuja unidade principal é de outra pessoa: nas unidades extras,
                    // o Líder/Mentor completa só os dados que faltam (telefone, conta, setor, turno, CPF).
                    try { novo = await atualizarVinculado(payload.id, finalPayload); } catch (e) { throw new Error(e.message); }
                }
                if (novo) setColaboradores(mesclarColaborador(colaboradores, novo));
                await sincronizarExtras(payload.id);
            } else {
                delete finalPayload.id;
                finalPayload.ativo = true;
                let { data, error } = await supabase.from('colaboradores').insert([finalPayload]).select();
                if (error && semTurno(error)) { delete finalPayload.turno; avisarSemTurno(); ({ data, error } = await supabase.from('colaboradores').insert([finalPayload]).select()); }
                if (error && semInicio(error)) { delete finalPayload.data_inicio; avisarSemInicio(); ({ data, error } = await supabase.from('colaboradores').insert([finalPayload]).select()); }
                if (error) throw error;
                if (data?.[0]) setColaboradores([...colaboradores, { ...data[0], unidades: [data[0].unidade] }]);
                if (data?.[0]) await sincronizarExtras(data[0].id);
            }
            setModalColabAberto(false);
        } catch (error) {
            avisar(tx("Erro ao salvar: {message}", { message: error.message }));
        } finally {
            setIsSubmitting(false);
        }
    };

    // Desligar pede a DATA e o MOTIVO (janela JanelaDesligamento, 11/11/2026); reativar continua com a pergunta.
    // Sem os campos no banco (falta o passo 3 de sql/2026-11-11-equipe-cpf-pagamento) grava só o ativo e avisa.
    const [desligando, setDesligando] = useState(null);
    const gravarStatusColaborador = async (colab, campos) => {
        setIsSubmitting(true);
        try {
            let { data, error } = await supabase.from('colaboradores').update(campos).eq('id', colab.id).select();
            if (error && /desligado_em|motivo_desligamento/i.test(error.message || '')) {
                console.warn('Equipe: campos do desligamento não existem no banco — rode sql/2026-11-11-equipe-cpf-pagamento/3_desligamento.sql');
                if (campos.ativo === false) avisar(tx('A data e o motivo do desligamento não foram gravados: falta criar os campos no banco (SQL de 11/11/2026).'), 'atencao');
                ({ data, error } = await supabase.from('colaboradores').update({ ativo: campos.ativo }).eq('id', colab.id).select());
            }
            if (error) throw error;
            if (data?.[0]) setColaboradores(mesclarColaborador(colaboradores, data[0]));
            return true;
        } catch (error) {
            avisar(tx("Erro ao atualizar status: {message}", { message: error.message }));
            return false;
        } finally {
            setIsSubmitting(false);
        }
    };
    // Desligamento: a pessoa tem login pessoal? (sem permissão para ler os logins, nada é perguntado)
    const [acessoDoDesligado, setAcessoDoDesligado] = useState(null);
    useEffect(() => {
        setAcessoDoDesligado(null);
        if (!desligando) return undefined;
        let vivo = true;
        supabase.from('usuarios_sistema').select('*').then(({ data, error }) => {
            if (!vivo) return;
            if (error) { console.warn('Desligamento: não deu para conferir os logins.', error); return; }
            setAcessoDoDesligado(loginDoDesligado(desligando, data || []));
        });
        return () => { vivo = false; };
    }, [desligando]);

    // Tirar só desta unidade (o Líder faz isto; desligar da empresa é do Admin/Mentor). Decisão do dono, 15/12/2026.
    const handleTirarDaUnidade = async (colab) => {
        const msg = tx('Tirar {nome} da unidade {unidade}?\n\nEle continua trabalhando nas outras unidades ({outras}). Nada é apagado: as vendas dele continuam onde foram feitas.', { nome: colab.nome, unidade: colab.unidade, outras: (colab.unidades || []).filter(u => !mesmaUnidade(u, colab.unidade)).join(', ') });
        if (!window.confirm(msg)) return;
        setIsSubmitting(true);
        try {
            await tirarDaUnidade(colab.id, colab.unidade);
            avisar(tx('{nome} saiu da unidade {unidade}.', { nome: colab.nome, unidade: colab.unidade }), 'sucesso');
            avisarEquipeMudou();
        } catch (erro) {
            avisar(tx('Não foi possível tirar da unidade: {erro}', { erro: erro.message }), 'erro');
        } finally {
            setIsSubmitting(false);
        }
    };

    // Confirmação do vínculo feita na janela "Novo Colaborador", logo depois de digitar o CPF (16/12/2026)
    const handleVincularPeloCpf = async (pessoa, destino) => {
        setIsSubmitting(true);
        try {
            if (podeVincularDireto) {
                await vincularUnidade(pessoa.id, destino);
                avisar(tx('{nome} agora também trabalha em {destino}.', { nome: pessoa.nome, destino }), 'sucesso');
            } else {
                await pedirVinculo(pessoa.id, destino);
                avisar(tx('Pedido enviado. O Mentor ou o Admin vão liberar {nome} em {destino}.', { nome: pessoa.nome, destino }), 'sucesso');
            }
            avisarEquipeMudou();
            setModalColabAberto(false);
        } catch (erro) {
            avisar(tx('Não foi possível vincular: {erro}', { erro: erro.message }), 'erro');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleToggleStatusColaborador = async (colab) => {
        const statusAtual = colab.ativo !== false;
        if (statusAtual) { setDesligando(colab); return; }

        // Pergunta traduzida nos 3 idiomas (11/11/2026; antes ficava só em português)
        const msg = tx('Deseja REATIVAR o acesso de {nome}? Ele voltará a aparecer nas listas de vendas.', { nome: colab.nome });
        if (!window.confirm(tx("Atenção! {msg}", { msg: msg }))) return;
        await gravarStatusColaborador(colab, { ativo: true, desligado_em: null, motivo_desligamento: null });
    };
    const confirmarDesligamento = async ({ data, motivo, tirarAcessoDe }) => {
        const ok = await gravarStatusColaborador(desligando, { ativo: false, desligado_em: data, motivo_desligamento: motivo });
        if (!ok) return;
        setDesligando(null);
        if (!tirarAcessoDe) return;
        try {
            await mudarSituacao(tirarAcessoDe, 'INATIVO', `Desligamento: ${motivo}`);
            avisar(tx('Acesso inativado: {email}.', { email: tirarAcessoDe }), 'sucesso');
        } catch (error) {
            avisar(tx('A pessoa foi desligada, mas o acesso NÃO foi tirado: {erro}. Faça pelo menu Acessos.', { erro: error.message }), 'erro');
        }
    };

    // --- CRUD: CATÁLOGO ---
    const handleSaveCatalogo = async (payload) => {
        setIsSubmitting(true);
        try {
            // Mesmo nome em QUALQUER categoria bloqueia (regra 12, revisão 360 de 09/11/2026: as telas reconhecem o item
            // pelo nome, então dois itens iguais em categorias diferentes contam errado; foi o caso da REAVALIAÇÃO)
            const nomeNovo = normalizeString(payload.nome);
            const jaExiste = catalogoCompleto.find(item => normalizeString(item.nome) === nomeNovo && item.id !== payload.id);
            if (jaExiste) {
                const categoria = { plano: 'PLANO', produto: 'PRODUTO', servico: 'SERVIÇO' }[jaExiste.tipo] || jaExiste.tipo;
                avisar(jaExiste.tipo === payload.tipo
                    ? tx("Atenção: O item \"{nome}\" já está cadastrado nesta categoria!", { nome: payload.nome })
                    : tx('Atenção: já existe "{nome}" na categoria {categoria}{desativado}. Não cadastre o mesmo nome em categorias diferentes: as telas contariam errado.', { nome: jaExiste.nome, categoria: tx(categoria), desativado: jaExiste.ativo === false ? ` (${tx('descontinuado')})` : '' }), 'erro');
                setIsSubmitting(false);
                return;
            }

            if (gruposCatalogo === null) delete payload.grupo_id;
            // Troca de categoria de um item que já existe (Etapa 2, 10/12/2026, decisão do dono)
            const antigo = payload.id ? catalogoCompleto.find(item => item.id === payload.id) : null;
            const trocouCategoria = Boolean(antigo) && (antigo.tipo || 'plano') !== payload.tipo;
            if (trocouCategoria) {
                const grupoNovo = (gruposCatalogo || []).find(g => String(g.id) === String(payload.grupo_id ?? antigo.grupo_id ?? ''));
                const ehNutriPeloGrupo = grupoNovo?.conta_como === 'NUTRI';
                // Nutri fora de Plano SEM o grupo "Só Nutri adicional" sairia das metas, do ranking e da Migração
                if (payload.tipo !== 'plano' && normalizeString(payload.nome).includes('NUTRI') && !ehNutriPeloGrupo) {
                    avisar(tx('Para tirar "{nome}" de Plano, coloque o item no grupo "Só Nutri adicional". Sem o grupo, o Nutri sairia das metas, do ranking e da Migração do CRM.', { nome: payload.nome }), 'erro');
                    setIsSubmitting(false);
                    return;
                }
                // O banco precisa saber olhar o grupo (SQL 2026-12-10-nutri-produto): senão quem tem Nutri entra na Migração
                if (payload.tipo !== 'plano' && ehNutriPeloGrupo) {
                    const { error: semSql } = await supabase.rpc('catalogo_nutri_por_grupo');
                    if (semSql) {
                        avisar(tx('Antes de passar o Nutri para {categoria}, rode no Supabase os passos 0 e 1 de sql/2026-12-10-nutri-produto. Sem eles, quem tem Nutri entraria na Migração do CRM como "sem Nutri". Nada foi mudado.', { categoria: tx({ produto: 'Produto', servico: 'Serviço' }[payload.tipo] || payload.tipo) }), 'erro');
                        setIsSubmitting(false);
                        return;
                    }
                }
                const { count } = await supabase.from('vendas').select('id', { count: 'exact', head: true }).ilike('produto', antigo.nome);
                const rotulo = (t) => tx({ plano: 'Plano', produto: 'Produto', servico: 'Serviço' }[t] || t);
                if (!window.confirm(tx('Trocar "{nome}" de {de} para {para}?\n\n{qtd} vendas usam este item. Nenhuma venda e nenhuma comissão mudam.\n\nO que muda: o item passa a aparecer em {para} na Nova Venda, na ficha do aluno e nos filtros por categoria. Metas e ranking seguem o grupo do item.\n\nConfirmar?', { nome: antigo.nome, de: rotulo(antigo.tipo || 'plano'), para: rotulo(payload.tipo), qtd: (count ?? 0).toLocaleString('pt-BR') }))) {
                    setIsSubmitting(false);
                    return;
                }
            }
            if (payload.id) {
                const { data, error } = await supabase.from('catalogo').update(payload).eq('id', payload.id).select();
                if (error) throw error;
                if (data && trocouCategoria) {
                    atualizaArrayLocal(antigo.tipo || 'plano', data[0], 'DELETE');
                    atualizaArrayLocal(payload.tipo, data[0], 'INSERT');
                    avisar(tx('"{nome}" agora é {para}.', { nome: data[0].nome, para: tx({ plano: 'Plano', produto: 'Produto', servico: 'Serviço' }[payload.tipo] || payload.tipo) }), 'sucesso');
                } else if (data) atualizaArrayLocal(payload.tipo, data[0], 'UPDATE');
            } else {
                delete payload.id;
                payload.ativo = true;
                const { data, error } = await supabase.from('catalogo').insert([payload]).select();
                if (error) throw error;
                if (data) atualizaArrayLocal(payload.tipo, data[0], 'INSERT');
            }
            setModalCatAberto(false);
        } catch (error) {
            avisar(tx("Erro ao salvar no catálogo: {message}", { message: error.message }));
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleToggleStatusCatalogo = async (item) => {
        const statusAtual = item.ativo !== false; 
        const novoStatus = !statusAtual;
        
        const msg = novoStatus 
            ? `Deseja REATIVAR a oferta "${item.nome}"? Ela voltará a aparecer para vendas.` 
            : `Deseja DESCONTINUAR a oferta "${item.nome}"? Ela sairá da tela de vendas, mas o histórico financeiro continuará preservado.`;

        if (!window.confirm(tx("Atenção! {msg}", { msg: msg }))) return;

        setIsSubmitting(true);
        try {
            const { data, error } = await supabase.from('catalogo').update({ ativo: novoStatus }).eq('id', item.id).select();
            if (error) throw error;
            if (data) atualizaArrayLocal(item.tipo, data[0], 'UPDATE');
        } catch (error) {
            avisar(tx("Erro ao atualizar status: {message}", { message: error.message }));
        } finally {
            setIsSubmitting(false);
        }
    };

    const atualizaArrayLocal = (tipo, item, operacao) => {
        const updater = (listaAtual) => {
            if (operacao === 'INSERT') return [...listaAtual, item];
            if (operacao === 'UPDATE') return listaAtual.map(i => i.id === item.id ? item : i);
            if (operacao === 'DELETE') return listaAtual.filter(i => i.id !== item.id);
        };
        if (tipo === 'plano') setPlanos(updater);
        else if (tipo === 'produto') setProdutos(updater);
        else if (tipo === 'servico') setServicos(updater);
    };

    // --- CRUD: SETORES ---
    const handleSaveSetor = async (payload) => {
        setIsSubmitting(true);
        try {
            const jaExiste = listaSetores.find(s => s.nome === payload.nome && s.id !== payload.id);
            if (jaExiste) {
                avisar(tx("Atenção: O setor \"{nome}\" já existe!", { nome: payload.nome }));
                setIsSubmitting(false);
                return;
            }

            if (payload.id) {
                // Renomear (revisão 360 de 09/11/2026): as pessoas guardam o NOME do setor (colaboradores.role).
                // Sem trocar nelas, turno, cobrança do relatório e CRM (que procuram "RECEP"/"LIDER") deixam de achar a pessoa.
                const antigo = listaSetores.find(st => st.id === payload.id);
                const renomeou = antigo && String(antigo.nome || '').trim() !== String(payload.nome || '').trim();
                let qtdPessoas = 0;
                if (renomeou) {
                    const { count, error: erroConta } = await supabase.from('colaboradores').select('id', { count: 'exact', head: true }).ilike('role', antigo.nome);
                    if (erroConta) throw erroConta;
                    qtdPessoas = count || 0;
                    if (qtdPessoas > 0 && !window.confirm(tx('Renomear o setor "{de}" para "{para}"?\n\n{qtd} pessoas da Equipe estão nesse setor e passam a ficar em "{para}" também.', { de: antigo.nome, para: payload.nome, qtd: qtdPessoas }))) {
                        setIsSubmitting(false);
                        return;
                    }
                }
                const { data, error } = await supabase.from('setores').update(payload).eq('id', payload.id).select();
                if (error) throw error;
                if (data) setListaSetores(listaSetores.map(st => st.id === payload.id ? data[0] : st));
                if (renomeou && qtdPessoas > 0) {
                    const { error: erroPessoas } = await supabase.from('colaboradores').update({ role: payload.nome }).ilike('role', antigo.nome);
                    if (erroPessoas) {
                        avisar(tx('O setor foi renomeado, mas não deu para trocar o nome nas pessoas da Equipe: {erro}', { erro: erroPessoas.message }), 'erro');
                    } else {
                        const alvo = normalizeString(antigo.nome);
                        setColaboradores(colaboradores.map(c => (normalizeString(c.role) === alvo ? { ...c, role: payload.nome } : c)));
                        avisar(tx('Setor renomeado. {qtd} pessoas da Equipe foram atualizadas.', { qtd: qtdPessoas }), 'sucesso');
                    }
                }
            } else {
                delete payload.id;
                const { data, error } = await supabase.from('setores').insert([payload]).select();
                if (error) throw error;
                if (data) setListaSetores([...listaSetores, data[0]]);
            }
            setModalSetorAberto(false);
        } catch (error) {
            avisar(tx("Erro ao salvar setor: {message}", { message: error.message }));
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteSetor = async (id, nome) => {
        // Excluir só setor sem ninguém na Equipe, ativo ou desligado (revisão 360 de 09/11/2026)
        const { count, error: erroConta } = await supabase.from('colaboradores').select('id', { count: 'exact', head: true }).ilike('role', nome);
        if (erroConta) { avisar(tx('Não foi possível conferir a Equipe do setor. Nada foi excluído.'), 'erro'); return; }
        if (count > 0) {
            avisar(tx('O setor "{nome}" tem {qtd} pessoas na Equipe (ativas ou desligadas) e não pode ser excluído. Mude o setor delas antes, ou renomeie o setor.', { nome, qtd: count }), 'atencao');
            return;
        }
        if (!window.confirm(tx("Atenção! Tem certeza que deseja apagar o setor: {nome}?", { nome: nome }))) return;
        try {
            const { error } = await supabase.from('setores').delete().eq('id', id);
            if (error) throw error;
            setListaSetores(listaSetores.filter(s => s.id !== id));
        } catch (error) {
            avisar(tx("Erro ao excluir setor: {message}", { message: error.message }));
        }
    };

    return (
        <div className="space-y-4 animate-[fadeIn_0.3s_ease-out] max-w-[1400px] mx-auto relative pb-10">
            <ModalColaborador isOpen={modalColabAberto} onClose={() => setModalColabAberto(false)} onSave={handleSaveColaborador} isSubmitting={isSubmitting} dadosEdicao={colabEditando} listaSetores={listaSetores} unidades={unidades} temVisaoGlobal={temVisaoGlobal} podeVincularDireto={podeVincularDireto} unidadeFixa={usuarioVirtual?.unidade || usuarioLogado?.unidade || ''} onVincular={handleVincularPeloCpf} />
            <JanelaDesligamento key={desligando?.id || 'nenhum'} acesso={acessoDoDesligado} podeTirarAcesso={['ADMIN', 'MENTOR'].includes(String(usuarioLogado?.roleReal || roleBaseApp).toUpperCase())} colaborador={desligando} salvando={isSubmitting} onConfirmar={confirmarDesligamento} onCancelar={() => setDesligando(null)} />
            <ModalCatalogo isOpen={modalCatAberto} onClose={() => setModalCatAberto(false)} onSave={handleSaveCatalogo} isSubmitting={isSubmitting} dadosEdicao={catEditando} grupos={gruposCatalogo} unidadesRede={todasUnidades || unidades || []} temUnidades={bancoTemUnidadesDoItem(catalogoCompleto)} />
            <ModalSetor isOpen={modalSetorAberto} onClose={() => setModalSetorAberto(false)} onSave={handleSaveSetor} isSubmitting={isSubmitting} dadosEdicao={setorEditando} />

            {/* Topo compacto (09/11/2026): título + abas pequenas; a aba Unidades veio de Configurações (só o Admin) */}
            <div className="bg-white rounded-[20px] border border-slate-200 p-4 flex flex-wrap items-center gap-x-5 gap-y-3 dark:bg-slate-900 dark:border-slate-800">
                <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/30"><Database className="w-4 h-4" /></span>
                    <h2 className="text-xl font-black text-slate-800 tracking-tight dark:text-white">{tx("Gestão de Cadastros")}</h2>
                </div>
                <div className="flex bg-slate-100 p-1 rounded-xl gap-1 max-w-full overflow-x-auto custom-scrollbar dark:bg-slate-800" role="tablist" aria-label={tx("Gestão de Cadastros")}>
                    {ABAS.filter(([id]) => abaLiberada[id]).map(([id, rotulo, Icone]) => (
                        <button key={id} type="button" role="tab" aria-selected={abaMostrada === id} onClick={() => setAbaAtiva(id)}
                            className={`h-10 md:h-8 px-3 rounded-lg text-[11px] font-black uppercase tracking-widest inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${abaMostrada === id ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'}`}>
                            <Icone className="w-3.5 h-3.5" />{rotulo}
                        </button>
                    ))}
                </div>
            </div>

            <div className="w-full">
                {abaMostrada === 'equipe' && !setoresAbertos && (
                    <TabEquipe 
                        onSetores={veSetores ? () => setVerSetores(true) : undefined}
                        colaboradores={colaboradores} 
                        temVisaoGlobal={temVisaoGlobal} 
                        podeVincularDireto={podeVincularDireto}
                        unidades={unidades} 
                        podeEditarEquipe={podeEditarEquipe}
                        ehAdmin={ehAdmin}
                        listaSetores={listaSetores}
                        onEdit={(colab) => { setColabEditando(colab.vinculoExtra ? { ...colab, unidade: colab.unidadePrincipal } : colab); setModalColabAberto(true); }}
                        onToggleStatus={handleToggleStatusColaborador}
                        onTirarDaUnidade={handleTirarDaUnidade}
                        onOpenModal={() => { setColabEditando(null); setModalColabAberto(true); }}
                    />
                )}

                {abaMostrada === 'catalogo' && (
                    <TabCatalogo 
                        catalogoCompleto={catalogoCompleto} ehAdmin={ehAdmin} grupos={gruposCatalogo} recarregarCatalogo={recarregarCatalogo}
                        onEdit={(item) => { setCatEditando(item); setModalCatAberto(true); }}
                        onToggleStatus={handleToggleStatusCatalogo} 
                        onOpenModal={() => { setCatEditando(null); setModalCatAberto(true); }}
                    />
                )}

                {abaMostrada === 'unidades' && (
                    <TabUnidades unidades={todasUnidades || unidades} setUnidades={setUnidades} nomeUsuario={usuarioLogado?.nome}
                        planos={planos} produtos={produtos} pendencias={pendencias} pendenciasCarregadas={pendenciasCarregadas} abrirTela={abrirTela} />
                )}

                {abaMostrada === 'equipe' && setoresAbertos && (<div className="space-y-3">
                    {veEquipe && (
                        <button type="button" onClick={() => { setVerSetores(false); if (abaAtiva === 'setores') setAbaAtiva('equipe'); }}
                            className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-blue-700 text-[11px] font-black uppercase tracking-widest inline-flex items-center gap-1.5 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300">
                            <ArrowLeft className="w-4 h-4" />{tx('Voltar para a Equipe')}
                        </button>
                    )}
                    <TabSetores 
                        listaSetores={listaSetores} ehAdmin={ehAdmin} colaboradores={colaboradores}
                        onEdit={(setor) => { setSetorEditando(setor); setModalSetorAberto(true); }}
                        onDelete={handleDeleteSetor}
                        onOpenModal={() => { setSetorEditando(null); setModalSetorAberto(true); }}
                    />
                </div>)}
            </div>
        </div>
    );
};

export default CadastroGeral;