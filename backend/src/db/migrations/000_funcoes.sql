-- Postgres não tem "ON UPDATE CURRENT_TIMESTAMP" nativo como o MySQL;
-- esta função + trigger em cada tabela reproduz o mesmo comportamento.
CREATE OR REPLACE FUNCTION set_atualizado_em()
RETURNS TRIGGER AS $$
BEGIN
  NEW.atualizado_em = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
