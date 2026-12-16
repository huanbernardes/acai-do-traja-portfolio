-- Novo status SAIU_ENTREGA (só delivery): PRONTO -> SAIU_ENTREGA -> ENTREGUE.
-- Retirada continua PRONTO -> ENTREGUE.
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

ALTER TABLE pedidos
  ADD CONSTRAINT pedidos_status_check
  CHECK (status IN ('RECEBIDO', 'EM_PREPARO', 'PRONTO', 'SAIU_ENTREGA', 'ENTREGUE', 'CANCELADO')) NOT VALID;

DO $$
BEGIN
  ALTER TABLE pedidos VALIDATE CONSTRAINT pedidos_status_check;
EXCEPTION WHEN check_violation THEN
  RAISE NOTICE 'Há pedidos antigos com status fora do padrão. A regra vale só para os novos.';
END $$;

ALTER TABLE pedidos
  ADD COLUMN IF NOT EXISTS saiu_entrega_em TIMESTAMPTZ;
