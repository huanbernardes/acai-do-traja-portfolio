-- Pagamento Pix estático: o pedido guarda um estado próprio, separado do
-- andamento operacional. Pedidos antigos recebem NAO_APLICAVEL para não
-- alterar retroativamente o fluxo já concluído.
ALTER TABLE pedidos
  ADD COLUMN IF NOT EXISTS status_pagamento VARCHAR(20) NOT NULL DEFAULT 'NAO_APLICAVEL',
  ADD COLUMN IF NOT EXISTS pagamento_confirmado_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pagamento_confirmado_por INTEGER REFERENCES usuarios(id)
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE pedidos DROP CONSTRAINT IF EXISTS pedidos_status_pagamento_check;
ALTER TABLE pedidos ADD CONSTRAINT pedidos_status_pagamento_check
  CHECK (status_pagamento IN ('NAO_APLICAVEL', 'PENDENTE', 'CONFIRMADO'));

CREATE INDEX IF NOT EXISTS idx_pedidos_status_pagamento
  ON pedidos(status_pagamento)
  WHERE status_pagamento = 'PENDENTE';
