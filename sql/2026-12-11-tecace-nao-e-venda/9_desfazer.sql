-- Desfaz o passo 1: apaga a tabela do "Não é venda" (os pagamentos marcados voltam a aparecer nas listas).
-- Não mexe em vendas nem nos pagamentos do Tecace.
drop table if exists public.tecace_pagamentos_ignorados;
select (select count(*) from information_schema.tables where table_name = 'tecace_pagamentos_ignorados') as tabela_deve_ser_0;
