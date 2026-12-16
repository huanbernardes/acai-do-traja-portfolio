-- Snapshot da taxa de pagamento aplicada no checkout (R$ 1,00 para cartão).
ALTER TABLE pedidos
  ADD COLUMN IF NOT EXISTS taxa_pagamento DECIMAL(10,2) NOT NULL DEFAULT 0;

ALTER TABLE pedidos
  DROP CONSTRAINT IF EXISTS pedidos_taxa_pagamento_nao_negativa;

ALTER TABLE pedidos
  ADD CONSTRAINT pedidos_taxa_pagamento_nao_negativa CHECK (taxa_pagamento >= 0);
