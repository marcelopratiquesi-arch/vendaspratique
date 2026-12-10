// Bandeirinhas desenhadas no próprio sistema (decisão do dono 6-A, 10/12/2026):
// o Windows não desenha bandeira de emoji (mostrava "BR", "US", "AR"). Assim fica igual no computador e no celular.
// Desenho simplificado, só para reconhecer o país.
const Brasil = () => (
    <>
        <rect width="24" height="16" fill="#009C3B" />
        <path d="M12 2.2 21.6 8 12 13.8 2.4 8Z" fill="#FFDF00" />
        <circle cx="12" cy="8" r="3.4" fill="#002776" />
        <path d="M8.7 7.3c2.2-.5 4.6-.2 6.6.8" stroke="#fff" strokeWidth=".7" fill="none" />
    </>
);

const Eua = () => (
    <>
        <rect width="24" height="16" fill="#fff" />
        {[0, 2, 4, 6, 8, 10, 12].map(i => <rect key={i} y={i * 16 / 13} width="24" height={16 / 13} fill="#B22234" />)}
        <rect width="10.4" height={16 * 7 / 13} fill="#3C3B6E" />
        {[[2, 1.6], [5.2, 1.6], [8.2, 1.6], [3.6, 3.6], [6.8, 3.6], [2, 5.6], [5.2, 5.6], [8.2, 5.6], [3.6, 7.6], [6.8, 7.6]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r=".55" fill="#fff" />
        ))}
    </>
);

const Argentina = () => (
    <>
        <rect width="24" height="16" fill="#74ACDF" />
        <rect y="5.33" width="24" height="5.34" fill="#fff" />
        <circle cx="12" cy="8" r="1.7" fill="#F6B40E" />
    </>
);

const Mundo = () => (
    <>
        <rect width="24" height="16" fill="#E0F2FE" />
        <circle cx="12" cy="8" r="6" fill="#2563EB" />
        <path d="M12 2c-2.2 2-2.2 10 0 12M12 2c2.2 2 2.2 10 0 12M6 8h12M7 5h10M7 11h10" stroke="#fff" strokeWidth=".7" fill="none" />
    </>
);

const DESENHOS = { BR: Brasil, US: Eua, AR: Argentina, PP: Mundo };

export default function BandeiraPais({ pais = 'BR', className = 'w-[18px] h-3' }) {
    const Desenho = DESENHOS[pais] || Mundo;
    return (
        <svg viewBox="0 0 24 16" className={`${className} shrink-0 rounded-[2px] ring-1 ring-black/10`} aria-hidden="true" focusable="false">
            <Desenho />
        </svg>
    );
}
