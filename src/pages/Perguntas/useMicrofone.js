import { useCallback, useEffect, useRef, useState } from 'react';

// Microfone do navegador: o que a pessoa fala cai no campo para ela conferir (nunca envia sozinho).
// A voz passa pelo serviço do navegador (decisão do dono, 14/12/2026). Navegador sem o recurso: temMicrofone = false e o botão some.
const Ouvido = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

export const useMicrofone = ({ aoOuvir, aoFalhar }) => {
    const [ouvindo, setOuvindo] = useState(false);
    const atual = useRef(null);
    const parar = useCallback(() => atual.current?.stop(), []);
    const largar = useCallback(() => atual.current?.abort(), []); // fecha sem escrever mais nada no campo
    useEffect(() => largar, [largar]);

    const ouvir = () => {
        if (!Ouvido || atual.current) return;
        const o = new Ouvido();
        o.lang = 'pt-BR';
        o.interimResults = true;
        o.continuous = false;
        o.onresult = (e) => { if (atual.current === o) aoOuvir([...e.results].map(r => r[0].transcript).join(' ').replace(/\s+/g, ' ').trim()); };
        o.onerror = (e) => { if (e.error !== 'aborted') aoFalhar(e.error); };
        o.onend = () => { atual.current = null; setOuvindo(false); };
        atual.current = o;
        try { o.start(); setOuvindo(true); } catch (e) { atual.current = null; aoFalhar(e?.name || 'erro'); }
    };
    return { temMicrofone: !!Ouvido, ouvindo, ouvir, parar, largar };
};
