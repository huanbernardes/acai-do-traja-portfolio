DO $$
DECLARE
  restricao RECORD;
BEGIN
  FOR restricao IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'promocoes'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%tipo%'
      AND pg_get_constraintdef(oid) ILIKE '%codigo%'
      AND pg_get_constraintdef(oid) ILIKE '%quantidade_combo%'
  LOOP
    EXECUTE format('ALTER TABLE promocoes DROP CONSTRAINT %I', restricao.conname);
  END LOOP;
END $$;

ALTER TABLE promocoes
  DROP CONSTRAINT IF EXISTS promocoes_configuracao_valida;

ALTER TABLE promocoes
  ADD CONSTRAINT promocoes_configuracao_valida CHECK (
    (tipo = 'COMBO' AND codigo IS NULL AND tamanho_id IS NOT NULL
      AND quantidade_combo BETWEEN 1 AND 20 AND preco_promocional > 0
      AND desconto_tipo IS NULL AND desconto_valor IS NULL)
    OR
    (tipo = 'CUPOM' AND codigo IS NOT NULL
      AND quantidade_combo IS NULL AND preco_promocional IS NULL
      AND desconto_tipo IS NOT NULL AND desconto_valor > 0)
  ) NOT VALID;

ALTER TABLE promocoes
  VALIDATE CONSTRAINT promocoes_configuracao_valida;
