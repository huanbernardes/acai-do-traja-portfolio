-- 1) Status do pedido.
-- Bancos criados por versões antigas do projeto podem ter uma constraint de status
-- diferente da que a 008 define (a 008 não roda de novo, pois já consta como aplicada).
-- Sintoma: "violates check constraint pedidos_status_check" ao iniciar o preparo.
-- Remove qualquer CHECK de status em pedidos e recria com os cinco status atuais.
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'pedidos'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE pedidos DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

-- NOT VALID: vale para novos pedidos e mudanças de status, sem falhar por causa de linhas antigas.
ALTER TABLE pedidos
  ADD CONSTRAINT pedidos_status_check
  CHECK (status IN ('RECEBIDO', 'EM_PREPARO', 'PRONTO', 'ENTREGUE', 'CANCELADO')) NOT VALID;

-- Se todas as linhas já estiverem corretas, valida também as antigas.
DO $$
BEGIN
  ALTER TABLE pedidos VALIDATE CONSTRAINT pedidos_status_check;
EXCEPTION WHEN check_violation THEN
  RAISE NOTICE 'Há pedidos antigos com status fora do padrão. A regra vale só para os novos.';
END $$;

-- 2) Número do pedido curto e sequencial (PED-0001), no lugar de PED-MUAM1UE7-BF84AC.
-- Pedidos antigos mantêm o número que já têm.
CREATE SEQUENCE IF NOT EXISTS pedidos_numero_seq START 1;
