// As fichas dos assuntos, na ordem em que são testadas. Assunto novo = uma ficha nova aqui, sem mexer no motor.
// Ficha: { id, nome, permitido(ctx), telaDaPermissao, serve(p), modelos, exemplos, responder(p, ctx, escopo) }
import { ASSUNTO_METAS } from './metas.js';
import { ASSUNTO_MOVIMENTO } from './movimento.js';
import { ASSUNTO_VENDAS } from './vendas.js';

export const ASSUNTOS = [ASSUNTO_METAS, ASSUNTO_MOVIMENTO, ASSUNTO_VENDAS];
