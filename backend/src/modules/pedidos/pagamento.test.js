const test = require("node:test");
const assert = require("node:assert/strict");
const { confirmarPagamentoPix } = require("./pagamento");

function banco({ forma = "PIX", pagamento = "PENDENTE", status = "RECEBIDO", falharAuditoria = false } = {}) {
  const chamadas = [];
  const pedido = { id: 9, numero: "PED-0009", forma_pagamento: forma, status_pagamento: pagamento, status, valor_total: "26.00" };
  const conn = {
    async query(sql, valores = []) {
      chamadas.push({ sql, valores });
      if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return { rows: [] };
      if (sql.includes("SELECT *")) return { rows: [pedido] };
      if (sql.includes("UPDATE pedidos")) return { rows: [{ ...pedido, status_pagamento: "CONFIRMADO" }] };
      if (sql.includes("INSERT INTO logs_auditoria")) {
        if (falharAuditoria) throw new Error("Falha simulada");
        return { rows: [] };
      }
      throw new Error(`SQL inesperado: ${sql}`);
    },
    release() { chamadas.push({ sql: "RELEASE", valores: [] }); },
  };
  return { pool: { connect: async () => conn }, chamadas };
}

test("confirma Pix e auditoria na mesma transação", async () => {
  const { pool, chamadas } = banco();
  const pedido = await confirmarPagamentoPix(pool, { id: 9, usuario: { id: 3 } });
  assert.equal(pedido.status_pagamento, "CONFIRMADO");
  const log = chamadas.find((chamada) => chamada.sql.includes("INSERT INTO logs_auditoria"));
  assert.equal(log.valores[1], "PAGAMENTO_PIX_CONFIRMADO");
  assert.equal(chamadas.some((chamada) => chamada.sql === "COMMIT"), true);
});

test("confirmação repetida é idempotente", async () => {
  const { pool, chamadas } = banco({ pagamento: "CONFIRMADO" });
  const pedido = await confirmarPagamentoPix(pool, { id: 9, usuario: { id: 3 } });
  assert.equal(pedido.status_pagamento, "CONFIRMADO");
  assert.equal(chamadas.some((chamada) => chamada.sql.includes("UPDATE pedidos")), false);
});

test("recusa pagamento não Pix e pedido cancelado", async () => {
  await assert.rejects(confirmarPagamentoPix(banco({ forma: "DINHEIRO", pagamento: "NAO_APLICAVEL" }).pool, { id: 9, usuario: { id: 3 } }), { statusCode: 400 });
  await assert.rejects(confirmarPagamentoPix(banco({ status: "CANCELADO" }).pool, { id: 9, usuario: { id: 3 } }), { statusCode: 400 });
});

test("falha da auditoria desfaz a confirmação", async () => {
  const { pool, chamadas } = banco({ falharAuditoria: true });
  await assert.rejects(confirmarPagamentoPix(pool, { id: 9, usuario: { id: 3 } }), /Falha simulada/);
  assert.equal(chamadas.some((chamada) => chamada.sql === "ROLLBACK"), true);
  assert.equal(chamadas.some((chamada) => chamada.sql === "COMMIT"), false);
});
