import React, { useState } from 'react';
import { UserCog, Loader2 } from 'lucide-react';
import { tx } from '../../i18n/traduzir.js';
import { avisar } from '../avisar.js';
import Janela from '../celular/Janela.jsx';
import { mudarFuncao, tirarLider } from './acessoBanco.js';
import { telefoneValido, juntarTelefone, dataBr } from './regrasAcesso.js';
import { NOME_FUNCAO, perguntasDaMudanca, quemViraTemporario, precisaMotivo } from './regrasFuncoes.js';
import { EscolhaPrazo, LinhaPrevia } from './AbaTemporarios.jsx';
import { usePrevia } from './usePrevia.js';

// Mudar a função de uma pessoa na unidade (03/12/2026, etapa 2): virar Líder, Aspira, temporário ou tirar.
// Nunca decide sozinha o que acontece com quem está na vaga; "subir o Aspira" já vem marcado Sim (decisão do dono).
const campo = 'w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-[13px] font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-900 dark:border-slate-700 dark:text-white';
const rotulo = 'block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1 dark:text-slate-400';
const opcao = (marcada) => `min-h-10 px-3 py-2 rounded-xl border text-[12px] font-black uppercase tracking-wide text-left ${marcada ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300'}`;

const JanelaFuncaoLider = ({ unidade, pessoa, de, destino, lideres, ehAdmin, onFechar, onFeito }) => {
    const [escolha, setEscolha] = useState('');
    const [subir, setSubir] = useState(true);
    const [prazo, setPrazo] = useState('30d');
    const [data, setData] = useState('');
    const [numero, setNumero] = useState('');
    const [motivo, setMotivo] = useState('');
    const [salvando, setSalvando] = useState(false);
    const previa = usePrevia(prazo, data);

    const { ocupante, outroPosto, opcoesOcupante, bloqueado, aspira } = perguntasDaMudanca({ pessoa, de, destino, lideres, ehAdmin });
    const vaiTemp = quemViraTemporario({ pessoa, destino, ocupante, escolha });
    const semTelefone = !!vaiTemp && !telefoneValido(vaiTemp.telefone);
    const comMotivo = precisaMotivo({ destino, escolha });
    const nome = pessoa.nome || pessoa.email;
    const funcao = (f) => tx(NOME_FUNCAO[f]);
    const rotuloEscolha = { OUTRO_POSTO: tx('Vira {posto}', { posto: funcao(outroPosto) }), TEMPORARIO: tx('Vira líder temporário'), SAIR: tx('Sai da unidade') };
    const titulo = destino === 'SAIR' ? tx('Tirar da unidade') : tx('Virar {funcao}', { funcao: funcao(destino) });

    const confirmar = async () => {
        if (ocupante && !escolha) { avisar(tx('Escolha o que acontece com quem está na vaga.'), 'atencao'); return; }
        if (comMotivo && motivo.trim().length < 5) { avisar(tx('Informe o motivo (mínimo 5 letras).'), 'atencao'); return; }
        const telefone = semTelefone ? juntarTelefone('55', numero) : null;
        if (semTelefone && !telefoneValido(telefone)) { avisar(tx('Informe o WhatsApp com DDD.'), 'atencao'); return; }
        if (vaiTemp && prazo === 'data' && !data) { avisar(tx('Escolha o prazo.'), 'atencao'); return; }
        setSalvando(true);
        try {
            try {
                await mudarFuncao({ unidade, email: pessoa.email, destino, ocupante: escolha || null, subirAspira: !!aspira && subir,
                    prazo: vaiTemp ? prazo : null, data: vaiTemp && prazo === 'data' ? data : null, motivo: motivo.trim() || null, telefone });
            } catch (e) {
                // Sem o SQL novo, o "Tirar" do Admin continua funcionando como antes
                if (!(e.semSql && ehAdmin && destino === 'SAIR' && !(aspira && subir))) throw e;
                await tirarLider(unidade, pessoa.email, motivo.trim());
            }
            avisar(tx('Função atualizada em {unidade}.', { unidade }), 'sucesso');
            onFeito();
        } catch (e) { avisar(e.message || tx('Não foi possível concluir.'), 'erro'); setSalvando(false); }
    };

    return (
        <Janela titulo={titulo} subtitulo={`${nome} · ${unidade}`} icone={UserCog} onFechar={onFechar} fecharNoFundo={false}
            rodape={<>
                <button type="button" onClick={onFechar} className="h-10 px-4 rounded-xl text-[12px] font-black uppercase tracking-widest text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">{tx('Cancelar')}</button>
                <button type="button" onClick={confirmar} disabled={salvando || bloqueado}
                    className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[12px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5">
                    {salvando && <Loader2 className="w-4 h-4 animate-spin" />}{tx('Confirmar')}
                </button>
            </>}>
            <div className="space-y-4">
                <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">{tx('Hoje: {de}. Depois: {para}.', { de: funcao(de), para: destino === 'SAIR' ? tx('fora da unidade') : funcao(destino) })}</p>

                {bloqueado && <p className="text-[13px] font-bold text-rose-600 dark:text-rose-400">{tx('A vaga está com um Admin ou Mentor: só o Admin pode mudar.')}</p>}

                {ocupante && !bloqueado && (
                    <div>
                        <span className={rotulo}>{tx('Hoje a vaga é de {nome}. O que acontece com essa pessoa?', { nome: ocupante.nome || ocupante.email })}</span>
                        <div className="flex flex-col sm:flex-row flex-wrap gap-1.5">
                            {opcoesOcupante.map(o => <button key={o} type="button" onClick={() => setEscolha(o)} aria-pressed={escolha === o} className={opcao(escolha === o)}>{rotuloEscolha[o]}</button>)}
                        </div>
                    </div>
                )}

                {aspira && (
                    <div>
                        <span className={rotulo}>{tx('Subir {nome} (Aspira) para Líder?', { nome: aspira.nome || aspira.email })}</span>
                        <div className="flex gap-1.5">
                            <button type="button" onClick={() => setSubir(true)} aria-pressed={subir} className={opcao(subir)}>{tx('Sim')}</button>
                            <button type="button" onClick={() => setSubir(false)} aria-pressed={!subir} className={opcao(!subir)}>{tx('Não')}</button>
                        </div>
                    </div>
                )}

                {vaiTemp && (
                    <div className="space-y-2">
                        <span className={rotulo}>{tx('Prazo do temporário ({nome})', { nome: vaiTemp.nome || vaiTemp.email })}</span>
                        <EscolhaPrazo prazo={prazo} setPrazo={setPrazo} data={data} setData={setData} />
                        <LinhaPrevia previa={previa} />
                        <p className="text-[12px] font-semibold text-amber-700 dark:text-amber-300">{tx('Temporário só entra com o Google. No fim do prazo perde o acesso a esta unidade.')}</p>
                        {semTelefone && <label className="block"><span className={rotulo}>{tx('WhatsApp (com DDD)')}</span><input value={numero} onChange={e => setNumero(e.target.value)} inputMode="tel" className={campo} /></label>}
                    </div>
                )}

                {de === 'TEMP' && pessoa.vale_ate && <p className="text-[12px] font-semibold text-slate-500 dark:text-slate-400">{tx('O temporário (até {data}) deixa de valer só para esta unidade: passa a ser fixo.', { data: dataBr(pessoa.vale_ate) })}</p>}

                {(destino === 'SAIR' || escolha === 'SAIR') && <p className="text-[12px] font-bold text-rose-600 dark:text-rose-400">{tx('Atenção: quem sai perde o acesso agora (login de Líder fica inativo; nada é apagado).')}</p>}

                <label className="block">
                    <span className={rotulo}>{comMotivo ? tx('Motivo (obrigatório)') : tx('Motivo (opcional)')}</span>
                    <input value={motivo} onChange={e => setMotivo(e.target.value)} className={campo} />
                </label>
            </div>
        </Janela>
    );
};

export default JanelaFuncaoLider;
