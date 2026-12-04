// Etiqueta "também adquiriu há X dias" embaixo do item (03/12/2026).
// Vermelho: mesmo plano ou motivo "Voltou depois de cancelar". Amarelo: outro plano.
import React from 'react';
import { Repeat } from 'lucide-react';
import { tx } from '../../i18n/traduzir.js';
import { rotuloMotivo } from '../Lancamentos/planoRepetido.js';

const EtiquetaPlanoRepetido = ({ anterior }) => {
    if (!anterior) return null;
    const vermelho = anterior.tipo === 'igual' || anterior.motivoDaVenda === 'VOLTOU';
    const quando = anterior.dias === 0 ? tx('no mesmo dia') : anterior.dias === 1 ? tx('há 1 dia') : tx('há {n} dias', { n: anterior.dias });
    const dia = anterior.dia.split('-').reverse().slice(0, 2).join('/');
    return (
        <div className={`mt-1 text-[10px] font-bold whitespace-normal max-w-[320px] ${vermelho ? 'text-rose-600 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`}>
            <p className="flex items-start gap-1">
                <Repeat className="w-3 h-3 shrink-0 mt-0.5" />
                <span>{tx('também adquiriu {plano} {quando}', { plano: anterior.produto, quando })} ({dia}{anterior.unidade ? ` · ${anterior.unidade}` : ''})</span>
            </p>
            {anterior.motivoDaVenda && (
                <p className="pl-4">
                    {tx('Motivo: {motivo}', { motivo: anterior.detalheDaVenda || tx(rotuloMotivo(anterior.motivoDaVenda)) })}
                    {anterior.informadoPor ? ` · ${tx('informado por {nome}', { nome: anterior.informadoPor })}` : ''}
                </p>
            )}
        </div>
    );
};

export default EtiquetaPlanoRepetido;
