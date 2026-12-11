// ==========================================
// IMPORTAÇÃO DE ALUNOS (Cadastro → Alunos → Smart Paste) — decisões do dono, 06/11/2026
// - Cada linha vai para a unidade da coluna "Unidade" da planilha, ligada à unidade do NOSSO sistema
//   (o banco é um só para a rede inteira). Dá para colar várias unidades de uma vez.
//   Sem a coluna "Unidade", vale a unidade escolhida no topo.
// - Guarda no aluno: status (com a data da importação), sexo e data de cadastro.
// - TRAVA: aluno NÃO ativo na planilha (finalizado, inativo, cancelado, visitante...) que já está ligado a
//   OUTRA unidade não é importado ("Aluno de outra unidade, verificar"): não faz sentido chamar no CRM
//   quem é aluno de outra unidade. Aluno ATIVO na planilha que está ativo (ou sem status ainda) em outra
//   unidade só é transferido depois de confirmar.
// ==========================================
import { supabase } from '../../supabaseClient.js';
import { buscarUnidadesDeVariosAlunos, moverVinculoAlunos, mesmaUnidade } from '../Alunos/utils.js';
import { mascaraCPF, chaveDocumento } from './utilsAlunos.js';
import { tx } from '../../i18n/traduzir.js';
import { fatiar, emParalelo } from '../../components/emLotes.js';

export const normUni = (u) => String(u || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

// Status que contam como "aluno ativo" (igual à classificação do CRM: ATIVO e CLIENTE)
export const STATUS_ATIVOS = ['ATIVO', 'CLIENTE'];
export const statusEhAtivo = (s) => STATUS_ATIVOS.includes(normUni(s));

// Situações da prévia
export const SITUACAO = {
    NOVO_ALUNO: 'NOVO ALUNO',
    NOVO_VINCULO: 'NOVO VÍNCULO',
    TRANSFERIR: 'TRANSFERIR',
    ATUALIZAR_MATRICULA: 'ATUALIZAR MATRÍCULA',
    JA_NESTA_UNIDADE: 'JÁ NESTA UNIDADE',
    CONFLITO_MATRICULA: 'CONFLITO GRAVE',
    CONFIRMAR_TRANSFERENCIA: 'CONFIRMAR TRANSFERÊNCIA',
    OUTRA_UNIDADE: 'ALUNO DE OUTRA UNIDADE',
    CPF_INVALIDO: 'CPF INVÁLIDO',
    DUPLICADO: 'DUPLICADO NA LISTA',
    DADO_DE_OUTRO: 'DADO DE OUTRO ALUNO',
    SEM_UNIDADE: 'UNIDADE NÃO RECONHECIDA',
    SEM_PERMISSAO: 'SEM ACESSO À UNIDADE',
    MATRICULA_REPETIDA: 'MATRÍCULA REPETIDA NA LISTA',
    // 10/12/2026 (decisões do dono 2-A e 4-A): mesmo nome + mesmo e-mail/telefone de um cadastro nosso, com outro CPF
    CPF_DIFERENTE: 'CPF DIFERENTE DO CADASTRO',
    DOIS_CADASTROS: 'MESMA PESSOA COM 2 CADASTROS',
};

// Matrícula sem o zero da frente e sem o ".0" do Excel (decisão do dono, 10/12/2026: "012345" = "12345").
// Só para COMPARAR: a matrícula gravada no banco nunca é trocada por causa do zero.
export const chaveMatricula = (m) => {
    let t = String(m ?? '').trim();
    if (/^\d+\.0+$/.test(t)) t = t.replace(/\.0+$/, '');
    if (/^\d+$/.test(t)) t = t.replace(/^0+(?=\d)/, '');
    return t.toUpperCase();
};
// Jeitos de escrever a mesma matrícula, para procurar no banco ("12345" → "012345", "0012345"...)
const variantesMatricula = (m) => {
    const c = chaveMatricula(m);
    if (!c) return [];
    if (!/^\d+$/.test(c)) return [String(m).trim()];
    const lista = [c];
    for (let n = c.length + 1; n <= 9; n++) lista.push(c.padStart(n, '0'));
    return lista;
};

// Grava direto ao aplicar
const SITUACOES_QUE_GRAVAM = [SITUACAO.NOVO_ALUNO, SITUACAO.NOVO_VINCULO, SITUACAO.TRANSFERIR, SITUACAO.ATUALIZAR_MATRICULA, SITUACAO.JA_NESTA_UNIDADE];
// Só grava depois do clique de confirmação
export const SITUACOES_COM_CONFIRMACAO = [SITUACAO.CONFLITO_MATRICULA, SITUACAO.CONFIRMAR_TRANSFERENCIA];
// Dá para resolver na própria tela (decisão do dono 5-A, 10/12/2026: entram em "Ação necessária" com o botão na linha)
export const SITUACOES_CORRIGIVEIS = [SITUACAO.CPF_INVALIDO, SITUACAO.CPF_DIFERENTE, SITUACAO.DADO_DE_OUTRO];
// Não dá para resolver na tela
export const SITUACOES_ERRO = [SITUACAO.DUPLICADO, SITUACAO.DOIS_CADASTROS, SITUACAO.SEM_UNIDADE, SITUACAO.SEM_PERMISSAO, SITUACAO.MATRICULA_REPETIDA];

// Nome igual (sem acento, maiúscula, espaços): "mesma pessoa" quando também tem e-mail ou telefone em comum (regra do dono)
export const mesmoNome = (a, b) => {
    const n = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
    return Boolean(n(a)) && n(a) === n(b);
};

export const linhaVaiGravar = (p, camposNovos = true) => {
    if (p.status === SITUACAO.JA_NESTA_UNIDADE) return camposNovos; // só atualiza status/sexo/cadastro
    return SITUACOES_QUE_GRAVAM.includes(p.status) || (SITUACOES_COM_CONFIRMACAO.includes(p.status) && p.forcarTroca);
};

// ---------- De → para das unidades da planilha ----------
// Chave = código + nome (o sistema de origem pode ter duas unidades com o mesmo nome e códigos diferentes)
export const chaveUnidadePlanilha = (p) => `${p.unidade_codigo || ''}|${normUni(p.unidade_planilha)}`;

const CHAVE_MEMORIA = 'smartpaste_alunos_unidades';
const lerMemoria = () => { try { return JSON.parse(localStorage.getItem(CHAVE_MEMORIA) || '{}') || {}; } catch { return {}; } };
export const lembrarUnidades = (lista) => {
    try {
        const memoria = lerMemoria();
        lista.forEach(u => { if (u.destino) memoria[u.chave] = u.destino; });
        localStorage.setItem(CHAVE_MEMORIA, JSON.stringify(memoria));
    } catch { /* sem armazenamento: só não lembra na próxima */ }
};

// Unidades diferentes que aparecem na planilha, com a unidade do sistema sugerida
// (nome igual ao do sistema, ou a escolha feita antes neste computador)
export const unidadesDaPlanilha = (parsed, unidadesSistema) => {
    const memoria = lerMemoria();
    const mapa = new Map();
    parsed.forEach(p => {
        if (!p.unidade_planilha) return;
        const chave = chaveUnidadePlanilha(p);
        if (!mapa.has(chave)) mapa.set(chave, { chave, nome: p.unidade_planilha, codigo: p.unidade_codigo, qtd: 0 });
        mapa.get(chave).qtd++;
    });
    const lista = [...mapa.values()];
    // Mesmo nome com códigos diferentes na planilha: não liga sozinho pelo nome (pergunta)
    const nomesRepetidos = new Set(lista.map(u => normUni(u.nome)).filter((n, i, arr) => arr.indexOf(n) !== i));
    return lista.map(u => {
        const igual = nomesRepetidos.has(normUni(u.nome)) ? null : unidadesSistema.find(s => normUni(s) === normUni(u.nome));
        const lembrada = memoria[u.chave] ? unidadesSistema.find(s => normUni(s) === normUni(memoria[u.chave])) : null;
        return { ...u, destino: lembrada || igual || '', automatico: !lembrada && Boolean(igual) };
    }).sort((a, b) => b.qtd - a.qtd);
};

const variantesUnidade = (u) => {
    const x = String(u || '').toUpperCase().trim();
    return [...new Set([x, x.replace('INES', 'INÊS'), x.replace('INÊS', 'INES')])];
};

const CAMPOS_BASICOS = 'id, cpf, nome, telefone, email, matricula, data_nascimento';
const CAMPOS_NOVOS = 'sexo, data_cadastro, status_aluno, status_atualizado_em';

// Busca os alunos que já existem (pelo CPF). Descobre se os campos novos existem no banco.
const buscarExistentes = async (cpfs) => {
    let camposNovos = true;
    const existentes = [];
    const buscar = async (fatia) => {
        let res = camposNovos ? await supabase.from('alunos').select(`${CAMPOS_BASICOS}, ${CAMPOS_NOVOS}`).in('cpf', fatia) : null;
        if (camposNovos && res.error && /column|does not exist|schema cache/i.test(res.error.message || '')) {
            camposNovos = false;
            console.warn('Importação de alunos: campos novos não existem — rode sql/2026-11-06-alunos-importacao/1_campos_novos.sql');
            res = null;
        }
        if (!res) res = await supabase.from('alunos').select(CAMPOS_BASICOS).in('cpf', fatia);
        if (res.error) throw res.error;
        return res.data || [];
    };
    // A 1ª fatia sozinha (descobre se os campos novos existem); as outras ao mesmo tempo
    const fatias = fatiar(cpfs, 200);
    if (fatias.length === 0) return { existentes, camposNovos };
    existentes.push(...await buscar(fatias[0]));
    (await emParalelo(fatias.slice(1), buscar)).forEach(d => existentes.push(...d));
    return { existentes, camposNovos };
};

/**
 * Audita as linhas (não grava nada).
 * destinoPorChave: { chaveUnidadePlanilha → nome da unidade do sistema }
 * unidadeTopo: unidade do topo (vale para linha sem coluna Unidade); 'TODAS' = nenhuma
 * unidadesPermitidas: nomes das unidades em que a pessoa pode importar
 * outrasLinhas: (opcional) as outras linhas da lista, JÁ conferidas. Usado ao corrigir uma linha só:
 *   confere só ela no banco e usa as outras para saber se a matrícula, o telefone ou o e-mail
 *   se repetem na lista (10/12/2026: conferir a lista inteira a cada correção levava minutos).
 */
export const auditarImportacao = async ({ parsed, destinoPorChave, unidadeTopo, unidadesPermitidas, outrasLinhas = [] }) => {
    const topo = unidadeTopo && !['TODAS', 'TODOS', 'GLOBAL'].includes(normUni(unidadeTopo)) ? unidadeTopo : '';

    // 1) Unidade de destino de cada linha
    parsed.forEach(p => {
        if (p.status !== 'NOVO') return;
        const escolhida = p.unidade_planilha ? (destinoPorChave[chaveUnidadePlanilha(p)] || '') : topo;
        if (!escolhida) {
            p.status = SITUACAO.SEM_UNIDADE;
            p.conflitoMsg = p.unidade_planilha
                ? tx('A unidade "{nome}" da planilha não foi ligada a nenhuma unidade do sistema.', { nome: p.unidade_planilha })
                : tx('A linha não tem unidade e o topo está em "Todas". Escolha uma unidade no topo.');
            return;
        }
        const permitida = unidadesPermitidas.find(u => mesmaUnidade(u, escolhida));
        if (!permitida) {
            p.status = SITUACAO.SEM_PERMISSAO;
            p.conflitoMsg = tx('Você não tem acesso à unidade {unidade}.', { unidade: escolhida });
            return;
        }
        p.destino = String(permitida).toUpperCase().trim();
    });

    const validas = parsed.filter(p => p.status === 'NOVO');
    if (validas.length === 0) return { linhas: parsed, camposNovos: true };

    // 2) Alunos que já existem + em que unidade estão (consulta segura: enxerga a rede inteira)
    const { existentes, camposNovos } = await buscarExistentes([...new Set(validas.map(p => p.cpf))]);
    const porCpf = new Map(existentes.map(e => [e.cpf, e]));
    const ids = existentes.map(e => e.id);
    const destinos = [...new Set(validas.map(p => p.destino))];
    const unidadesConsulta = destinos.flatMap(variantesUnidade);
    const matriculas = [...new Set(validas.flatMap(p => variantesMatricula(p.matricula)))];

    // As três buscas abaixo não dependem uma da outra: vão ao banco ao mesmo tempo (10/12/2026)
    const [unidadesPorAluno, vinculos, ocupacoes] = await Promise.all([
        buscarUnidadesDeVariosAlunos(ids),
        // Matrícula atual de cada aluno nas unidades que a pessoa enxerga
        emParalelo(fatiar(ids, 200), async (fatia) => {
            const { data, error } = await supabase.from('alunos_unidades').select('aluno_id, unidade, matricula').in('aluno_id', fatia);
            if (error) throw error;
            return data || [];
        }),
        // Quem já usa cada matrícula em cada unidade de destino
        emParalelo(fatiar(matriculas, 200), async (fatia) => {
            const { data, error } = await supabase.from('alunos_unidades')
                .select('unidade, matricula, alunos!inner(cpf, nome)')
                .in('matricula', fatia)
                .in('unidade', unidadesConsulta);
            if (error) throw error;
            return data || [];
        }),
    ]);
    if (!unidadesPorAluno) throw new Error('Consulta segura unidades_dos_alunos indisponível: não dá para saber de qual unidade os alunos vêm.');

    const vinculosPorAluno = new Map();
    vinculos.flat().forEach(v => {
        if (!vinculosPorAluno.has(v.aluno_id)) vinculosPorAluno.set(v.aluno_id, []);
        vinculosPorAluno.get(v.aluno_id).push(v);
    });
    const ocupantes = new Map(); // unidade|matrícula sem zero → [{ cpf, nome, matricula como está no banco }]
    ocupacoes.flat().forEach(o => {
        const k = `${normUni(o.unidade)}|${chaveMatricula(o.matricula)}`;
        if (!ocupantes.has(k)) ocupantes.set(k, []);
        ocupantes.get(k).push({ cpf: o.alunos?.cpf, nome: o.alunos?.nome, matricula: String(o.matricula).trim() });
    });

    // 3) Situação de cada linha
    const matriculaNaLista = new Map();
    // Matrículas que as outras linhas da lista já usam (correção de uma linha só)
    outrasLinhas.forEach(o => {
        const m = String(o.matricula || '').trim();
        if (!o.destino || !m || o.status === SITUACAO.MATRICULA_REPETIDA) return;
        const k = `${normUni(o.destino)}|${chaveMatricula(m)}`;
        if (!matriculaNaLista.has(k)) matriculaNaLista.set(k, { cpf: o.cpf, nome: o.nome });
    });
    validas.forEach(p => {
        const antigo = porCpf.get(p.cpf) || null;
        p._antigo = antigo;
        if (antigo) {
            // Planilha sem telefone/e-mail: mantém o que já havia
            if (!p.telefone && antigo.telefone) p.telefone = antigo.telefone;
            if (!p.email && antigo.email) p.email = antigo.email;
        }

        const matriculaColada = String(p.matricula || '').trim();
        const chaveNaUnidade = `${normUni(p.destino)}|${chaveMatricula(matriculaColada)}`;
        if (matriculaColada) {
            const outraLinha = matriculaNaLista.get(chaveNaUnidade);
            if (outraLinha && outraLinha.cpf !== p.cpf) {
                p.status = SITUACAO.MATRICULA_REPETIDA;
                p.conflitoMsg = tx('A matrícula {matricula} se repete na lista com {nome} (mesma unidade).', { matricula: matriculaColada, nome: outraLinha.nome });
                return;
            }
            matriculaNaLista.set(chaveNaUnidade, { cpf: p.cpf, nome: p.nome });
        }

        const unidadesDoAluno = antigo ? (unidadesPorAluno.get(antigo.id) || []) : [];
        const deFora = unidadesDoAluno.filter(u => !mesmaUnidade(u, p.destino));
        const estaAqui = unidadesDoAluno.some(u => mesmaUnidade(u, p.destino));

        // TRAVA: aluno ligado a outra unidade
        if (deFora.length > 0) {
            p.origem = deFora.join(' + ');
            const statusLa = antigo?.status_aluno || '';
            const textoStatusLa = statusLa ? tx('status lá: {status}', { status: statusLa }) : tx('sem status lá ainda');
            if (!statusEhAtivo(p.status_tecace)) {
                p.status = SITUACAO.OUTRA_UNIDADE;
                p.conflitoMsg = tx('Este aluno é de {origem} ({statusLa}). Na planilha está {status}. Verificar.', { origem: p.origem, statusLa: textoStatusLa, status: p.status_tecace || tx('sem status') });
                return;
            }
            if (!camposNovos || !statusLa || statusEhAtivo(statusLa)) {
                p.status = SITUACAO.CONFIRMAR_TRANSFERENCIA;
                p.conflitoMsg = tx('Ativo também em {origem} ({statusLa}). Confirme para trazer para {destino}.', { origem: p.origem, statusLa: textoStatusLa, destino: p.destino });
                p.forcarTroca = false;
                return;
            }
            // Ativo aqui e não ativo na outra unidade: transfere normalmente
        }

        // Matrícula que o aluno já tem nesta unidade (com ou sem o zero da frente): fica como está no banco
        const vinculoAqui = estaAqui ? (vinculosPorAluno.get(antigo.id) || []).find(v => mesmaUnidade(v.unidade, p.destino)) : null;
        const matriculaBanco = String(vinculoAqui?.matricula || '').trim();
        const mesmaMatricula = !matriculaColada || (Boolean(matriculaBanco) && chaveMatricula(matriculaColada) === chaveMatricula(matriculaBanco));

        // Outro aluno já usa esta matrícula (igual, ou igual sem o zero da frente): não escolhe sozinho
        const ocupante = matriculaColada && !mesmaMatricula ? (ocupantes.get(chaveNaUnidade) || []).find(o => o.cpf !== p.cpf) : null;
        if (ocupante) {
            p.status = SITUACAO.CONFLITO_MATRICULA;
            p.matriculaOcupante = ocupante.matricula;
            p.conflitoMsg = ocupante.matricula === matriculaColada
                ? tx('O aluno {nome} (CPF: {cpf}) já usa a matrícula {matricula} em {unidade}.', { nome: ocupante.nome, cpf: mascaraCPF(ocupante.cpf), matricula: matriculaColada, unidade: p.destino })
                : tx('Matrícula parecida com a de outro aluno: {nome} (CPF: {cpf}) usa {outra} em {unidade} (a planilha diz {matricula}). Conferir.', { nome: ocupante.nome, cpf: mascaraCPF(ocupante.cpf), outra: ocupante.matricula, matricula: matriculaColada, unidade: p.destino });
            p.forcarTroca = false;
            return;
        }

        if (deFora.length > 0) { p.status = SITUACAO.TRANSFERIR; return; }

        if (estaAqui) {
            if (!mesmaMatricula) {
                p.status = SITUACAO.ATUALIZAR_MATRICULA;
                p.matriculaAntiga = matriculaBanco;
            } else {
                p.status = SITUACAO.JA_NESTA_UNIDADE;
            }
            return;
        }
        p.status = antigo ? SITUACAO.NOVO_VINCULO : SITUACAO.NOVO_ALUNO;
    });

    // 4) Telefone e e-mail únicos na rede (decisão do dono): linha com dado de OUTRO aluno não entra.
    // "Já nesta unidade" não troca telefone/e-mail, então não precisa conferir.
    const soDigitos = (v) => chaveDocumento(v); // CPF só números; documento de fora com a sigla (10/12/2026)
    const variantesTel = (tel) => {
        const t = soDigitos(tel);
        if (!t) return [];
        if (t.length === 11) return [t, t.slice(0, 2) + t.slice(3)];
        if (t.length === 10) return [t, t.slice(0, 2) + '9' + t.slice(2)];
        return [t];
    };
    const ehCandidato = (p) => SITUACOES_QUE_GRAVAM.includes(p.status) && p.status !== SITUACAO.JA_NESTA_UNIDADE || SITUACOES_COM_CONFIRMACAO.includes(p.status);
    const candidatos = parsed.filter(ehCandidato);
    const telefones = [...new Set(candidatos.flatMap(p => variantesTel(p.telefone)))];
    const emails = [...new Set(candidatos.map(p => String(p.email || '').toLowerCase().trim()).filter(Boolean))];
    const donoPorTel = new Map();
    const donoPorEmail = new Map();
    const [porTel, porEmail] = await Promise.all([
        emParalelo(fatiar(telefones, 200), async (fatia) => (await supabase.from('alunos').select('id, cpf, nome, telefone').in('telefone', fatia)).data || []),
        emParalelo(fatiar(emails, 200), async (fatia) => (await supabase.from('alunos').select('id, cpf, nome, email').in('email', fatia)).data || []),
    ]);
    porTel.flat().forEach(a => variantesTel(a.telefone).forEach(v => donoPorTel.set(v, a)));
    porEmail.flat().forEach(a => donoPorEmail.set(String(a.email || '').toLowerCase().trim(), a));
    const telNaLista = new Map();
    const emailNaLista = new Map();
    // Telefones e e-mails que as outras linhas da lista já usam (correção de uma linha só)
    outrasLinhas.filter(ehCandidato).forEach(o => {
        const cpfO = soDigitos(o.cpf);
        variantesTel(o.telefone).forEach(v => { if (!telNaLista.has(v)) telNaLista.set(v, { cpf: cpfO, nome: o.nome }); });
        const em = String(o.email || '').toLowerCase().trim();
        if (em && !emailNaLista.has(em)) emailNaLista.set(em, { cpf: cpfO, nome: o.nome });
    });
    candidatos.forEach(p => {
        const cpf = soDigitos(p.cpf);
        const tels = variantesTel(p.telefone);
        const email = String(p.email || '').toLowerCase().trim();
        const outroDonoTel = tels.map(v => donoPorTel.get(v)).find(a => a && soDigitos(a.cpf) !== cpf);
        const outroDonoEmail = email ? donoPorEmail.get(email) : null;
        const emailDeOutro = outroDonoEmail && soDigitos(outroDonoEmail.cpf) !== cpf ? outroDonoEmail : null;
        const telRepetido = tels.map(v => telNaLista.get(v)).find(n => n && n.cpf !== cpf);
        const emailRepetido = email && emailNaLista.get(email)?.cpf !== cpf ? emailNaLista.get(email) : null;

        // Mesmo nome + e-mail/telefone de um cadastro nosso com outro CPF = mesma pessoa (regra do dono).
        // O CPF do TECACE é a referência: dá para corrigir o CPF do nosso cadastro ali mesmo (2-A).
        // Se o CPF da planilha já é de outro cadastro nosso, são 2 cadastros da mesma pessoa: juntar é com o Admin (4-A).
        const dono = outroDonoTel || emailDeOutro;
        if (dono && mesmoNome(dono.nome, p.nome)) {
            p.cadastroAntigo = { id: dono.id, cpf: dono.cpf, nome: dono.nome };
            p.campoConflito = outroDonoTel ? 'telefone' : 'email';
            p.forcarTroca = false;
            if (p._antigo) {
                p.status = SITUACAO.DOIS_CADASTROS;
                p.conflitoMsg = tx('{nome} tem 2 cadastros no sistema (CPF {cpf1} e CPF {cpf2}). Peça ao Admin para juntar os cadastros.', { nome: p.nome, cpf1: mascaraCPF(dono.cpf), cpf2: mascaraCPF(p.cpf) });
            } else {
                p.status = SITUACAO.CPF_DIFERENTE;
                p.conflitoMsg = tx('No sistema, {nome} está com o CPF {cpf}. Na planilha está {cpfPlanilha}.', { nome: dono.nome, cpf: mascaraCPF(dono.cpf), cpfPlanilha: mascaraCPF(p.cpf) });
            }
            return;
        }

        let motivo = '';
        if (outroDonoTel) motivo = tx('O telefone já é de {nome} (CPF {cpf}).', { nome: outroDonoTel.nome, cpf: mascaraCPF(outroDonoTel.cpf) });
        else if (emailDeOutro) motivo = tx('O e-mail já é de {nome} (CPF {cpf}).', { nome: emailDeOutro.nome, cpf: mascaraCPF(emailDeOutro.cpf) });
        else if (telRepetido) motivo = tx('O telefone se repete na lista com {nome}.', { nome: telRepetido.nome });
        else if (emailRepetido) motivo = tx('O e-mail se repete na lista com {nome}.', { nome: emailRepetido.nome });

        if (motivo) {
            p.status = SITUACAO.DADO_DE_OUTRO;
            p.conflitoMsg = motivo;
            p.campoConflito = (outroDonoTel || telRepetido) ? 'telefone' : 'email';
            p.forcarTroca = false;
            return;
        }
        tels.forEach(v => telNaLista.set(v, { cpf, nome: p.nome }));
        if (email) emailNaLista.set(email, { cpf, nome: p.nome });
    });

    return { linhas: parsed, camposNovos };
};

// Dados que vão para a tabela alunos (todas as linhas com os mesmos campos, para o banco não apagar nada)
const montarCadastro = (p, camposNovos, agora) => {
    const a = p._antigo || {};
    const soAtualizarImportacao = p.status === SITUACAO.JA_NESTA_UNIDADE;
    const obj = soAtualizarImportacao
        ? { cpf: p.cpf, nome: a.nome || p.nome, telefone: a.telefone || null, email: a.email || null, matricula: a.matricula || null, data_nascimento: a.data_nascimento || null }
        : {
            cpf: p.cpf,
            nome: p.nome,
            telefone: p.telefone || a.telefone || null,
            email: p.email || a.email || null,
            matricula: p.matricula || a.matricula || null,
            data_nascimento: p.data_nascimento || a.data_nascimento || null,
        };
    if (camposNovos) {
        obj.status_aluno = p.status_tecace || a.status_aluno || null;
        obj.status_atualizado_em = p.status_tecace ? agora : (a.status_atualizado_em || null);
        obj.sexo = p.sexo || a.sexo || null;
        obj.data_cadastro = p.data_cadastro || a.data_cadastro || null;
    }
    return obj;
};

/**
 * Grava as linhas aprovadas. Se um lote der erro, tenta linha por linha para gravar o resto
 * e devolve a lista do que não entrou (com o motivo do banco).
 */
export const aplicarImportacao = async ({ linhas, camposNovos, onProgresso }) => {
    const validas = linhas.filter(p => linhaVaiGravar(p, camposNovos));
    const falhas = [];
    let gravados = 0;
    const agora = new Date().toISOString();

    // 1) Matrícula "roubada" com autorização: o aluno que usava fica com LIVRE-...
    for (const p of validas.filter(x => x.status === SITUACAO.CONFLITO_MATRICULA)) {
        const randomId = Math.random().toString(36).substring(2, 8).toUpperCase();
        await supabase.from('alunos_unidades')
            .update({ matricula: `LIVRE-${Date.now()}-${randomId}` })
            .in('unidade', variantesUnidade(p.destino))
            .eq('matricula', p.matriculaOcupante || String(p.matricula).trim());
    }

    const gravarCadastros = async (lote) => {
        const { data, error } = await supabase.from('alunos')
            .upsert(lote.map(p => montarCadastro(p, camposNovos, agora)), { onConflict: 'cpf' })
            .select('id, cpf');
        if (!error) return { mapa: new Map((data || []).map(a => [a.cpf, a.id])), erros: [] };
        // Lote recusado: uma por uma, para achar a linha com problema
        const mapa = new Map();
        const erros = [];
        for (const p of lote) {
            const r = await supabase.from('alunos').upsert([montarCadastro(p, camposNovos, agora)], { onConflict: 'cpf' }).select('id, cpf');
            if (r.error) erros.push({ nome: p.nome, cpf: p.cpf, erro: r.error.message });
            else (r.data || []).forEach(a => mapa.set(a.cpf, a.id));
        }
        return { mapa, erros };
    };

    const moverVinculos = async (lote, mapa) => {
        const porDestino = new Map();
        lote.filter(p => p.status !== SITUACAO.JA_NESTA_UNIDADE && mapa.get(p.cpf)).forEach(p => {
            if (!porDestino.has(p.destino)) porDestino.set(p.destino, []);
            porDestino.get(p.destino).push(p);
        });
        const erros = [];
        for (const [destino, grupo] of porDestino) {
            const r = await moverVinculoAlunos(destino, grupo.map(p => mapa.get(p.cpf)), grupo.map(p => p.matricula || null));
            if (r.ok) continue;
            for (const p of grupo) {
                const r1 = await moverVinculoAlunos(destino, [mapa.get(p.cpf)], [p.matricula || null]);
                if (!r1.ok) erros.push({ nome: p.nome, cpf: p.cpf, erro: tx('Unidade não alterada: {erro}', { erro: r1.erro }) });
            }
        }
        return erros;
    };

    for (let i = 0; i < validas.length; i += 100) {
        const lote = validas.slice(i, i + 100);
        const { mapa, erros } = await gravarCadastros(lote);
        falhas.push(...erros);
        falhas.push(...await moverVinculos(lote, mapa));
        gravados += lote.length;
        onProgresso?.(Math.round((gravados / validas.length) * 100));
    }

    return { total: validas.length, falhas };
};


// ==========================================
// CORRIGIR NA PRÓPRIA TELA (decisões do dono 1-A e 3-C, 10/12/2026)
// Muda a linha colada (não grava nada no banco). Depois a tela audita a lista de novo.
// ==========================================
// Documento conferido (CPF corrigido ou documento de fora). Devolve a linha nova.
export const linhaComDocumento = (linha, chave, todas = []) => {
    const repetido = todas.some(o => o !== linha && o.cpf === chave);
    return { ...linha, cpf: chave, cpf_mascarado: mascaraCPF(chave), status: repetido ? SITUACAO.DUPLICADO : 'NOVO', corrigida: true };
};

// Nome para comparar (sem acento, sem espaço a mais, maiúsculas)
const nomeParaComparar = (n) => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();

/**
 * Documento já conferido antes (11/12/2026, reclamação do dono: "confirmo o SSN e na próxima importação aparece de novo").
 * A planilha do Tecace sempre traz o documento "errado" (ex.: SSN escrito como CPF). Se o aluno com a MESMA matrícula
 * e o MESMO nome já está no nosso cadastro com um documento válido, usa esse documento sozinho (a pessoa já conferiu).
 * Só lê o banco; nunca escolhe quando há dúvida (nome diferente ou mais de um aluno).
 * `validar(doc)` = documentoValido (passado de fora para este arquivo não depender da tela).
 */
export const reconhecerDocumentosConferidos = async (parsed = [], validar = () => false) => {
    const invalidas = parsed.filter(p => p.status === SITUACAO.CPF_INVALIDO && chaveMatricula(p.matricula) && p.nome);
    if (invalidas.length === 0) return parsed;
    const matriculas = [...new Set(invalidas.flatMap(p => variantesMatricula(p.matricula)))];
    let achados = [];
    try {
        achados = (await emParalelo(fatiar(matriculas, 200), async (fatia) => {
            const { data, error } = await supabase.from('alunos_unidades')
                .select('matricula, alunos!inner(cpf, nome)')
                .in('matricula', fatia);
            if (error) throw error;
            return data || [];
        })).flat();
    } catch (err) {
        console.warn('Documento já conferido: não deu para consultar', err);
        return parsed;
    }
    return parsed.map(p => {
        if (!invalidas.includes(p)) return p;
        const candidatos = achados.filter(a => chaveMatricula(a.matricula) === chaveMatricula(p.matricula)
            && nomeParaComparar(a.alunos?.nome) === nomeParaComparar(p.nome) && validar(a.alunos?.cpf));
        const docs = [...new Set(candidatos.map(a => a.alunos.cpf))];
        if (docs.length !== 1) return p;
        return { ...linhaComDocumento(p, docs[0], parsed), docJaConferido: true };
    });
};

// Importar sem o telefone/e-mail que é de outra pessoa (o cadastro incompleto cobra depois)
export const linhaSemCampo = (linha, campo) => ({ ...linha, [campo]: '', [`sem_${campo}`]: true, status: 'NOVO', corrigida: true });

// Telefone/e-mail digitado na hora
export const linhaComCampo = (linha, campo, valor) => ({ ...linha, [campo]: valor, status: 'NOVO', corrigida: true });
