// Contexto dos botões da conferência com o Tecace (o provedor fica em ContextoAcoesTecace.jsx).
import { createContext, useContext } from 'react';

export const Contexto = createContext(null);
export const useAcoesTecace = () => useContext(Contexto);
