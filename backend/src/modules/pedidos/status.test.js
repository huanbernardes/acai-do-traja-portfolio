const test = require("node:test");
const assert = require("node:assert/strict");
const { alterarStatusPedido, acaoAuditoria, proximosStatus } = require("./status");

function banco({ status = "RECEBIDO", tipo_entrega = "DELIVERY", forma_pagamento = "DINHEIRO", status_pagamento = "NAO_APLICAVEL", falharAuditoria = false } = {}) {
  const chamadas = [];
  const conn = {
    async query(sql, valores = []) {
      chamadas.push({ sql, valores });
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
      if (sql.includes("SELECT id, numero, status")) {
        return { rows: [{ id: 7, numero: "PED-0007", status, tipo_entrega, forma_pagamento, status_pagamento }] };
      }
      if (sql.includes("UPDATE pedidos")) {
        return { rows: [{ id: 7, numero: "PED-0007", status: valores[0], valor_total: "22.00" }] };
      }
      if (sql.includes("INSERT INTO logs_auditoria")) {
        if (falharAuditoria) throw new Error("Falha simulada na auditoria");
        return { rows: [] };
      }
      throw new Error(`SQL inesperado: ${sql}`);
    },
    release() { chamadas.push({ sql: "RELEASE", valores: [] }); },
  };
  return { pool: { connect: async () => conn }, chamadas };
}

test("mudança de status e auditoria compartilham a mesma transação", async () => {
  const { pool, chamadas } = banco();
  const pedido = await alterarStatusPedido(pool, {
    id: 7,
    status: "EM_PREPARO",
    usuario: { id: 3, role: "atendente" },
  });

  assert.equal(pedido.status, "EM_PREPARO");
  assert.deepEqual(chamadas.map((chamada) => chamada.sql === "BEGIN" || chamada.sql === "COMMIT" || chamada.sql === "ROLLBACK" || chamada.sql === "RELEASE"
    ? chamada.sql
    : chamada.sql.match(/^(SELECT|UPDATE|INSERT)/)?.[1]), ["BEGIN", "SELECT", "UPDATE", "INSERT", "COMMIT", "RELEASE"]);

  const log = chamadas.find((chamada) => chamada.sql.includes("INSERT INTO logs_auditoria"));
  assert.deepEqual(log.valores, [
    3,
    "PEDIDO_STATUS_ALTERADO",
    "pedidos",
    7,
    JSON.stringify({ numero: "PED-0007", status: "RECEBIDO" }),
    JSON.stringify({ numero: "PED-0007", status: "EM_PREPARO" }),
  ]);
});

test("falha na auditoria reverte a mudança de status", async () => {
  const { pool, chamadas } = banco({ falharAuditoria: true });
  await assert.rejects(
    alterarStatusPedido(pool, {
      id: 7,
      status: "EM_PREPARO",
      usuario: { id: 3, role: "atendente" },
    }),
    /Falha simulada/,
  );
  assert.equal(chamadas.some((chamada) => chamada.sql === "COMMIT"), false);
  assert.equal(chamadas.some((chamada) => chamada.sql === "ROLLBACK"), true);
  assert.equal(chamadas.at(-1).sql, "RELEASE");
});

test("cancelamento e reabertura recebem ações explícitas", () => {
  assert.equal(acaoAuditoria("RECEBIDO", "CANCELADO"), "PEDIDO_CANCELADO");
  assert.equal(acaoAuditoria("CANCELADO", "RECEBIDO"), "PEDIDO_REABERTO");
});

test("cancelamento persiste a ação de auditoria específica", async () => {
  const { pool, chamadas } = banco();
  await alterarStatusPedido(pool, {
    id: 7,
    status: "CANCELADO",
    usuario: { id: 4, role: "atendente" },
  });
  const log = chamadas.find((chamada) => chamada.sql.includes("INSERT INTO logs_auditoria"));
  assert.equal(log.valores[1], "PEDIDO_CANCELADO");
});

test("somente administrador reabre cancelado e a reabertura é auditada", async () => {
  const atendente = banco({ status: "CANCELADO" });
  await assert.rejects(
    alterarStatusPedido(atendente.pool, {
      id: 7,
      status: "RECEBIDO",
      usuario: { id: 4, role: "atendente" },
    }),
    { statusCode: 400 },
  );
  assert.equal(atendente.chamadas.some((chamada) => chamada.sql.includes("INSERT INTO logs_auditoria")), false);

  const administrador = banco({ status: "CANCELADO" });
  await alterarStatusPedido(administrador.pool, {
    id: 7,
    status: "RECEBIDO",
    usuario: { id: 1, role: "administrador" },
  });
  const log = administrador.chamadas.find((chamada) => chamada.sql.includes("INSERT INTO logs_auditoria"));
  assert.equal(log.valores[1], "PEDIDO_REABERTO");
});

const atendente = { id: 3, role: "atendente" };

test("delivery pronto pode sair para entrega e depois ser entregue", async () => {
  const saiu = await alterarStatusPedido(banco({ status: "PRONTO" }).pool, { id: 7, status: "SAIU_ENTREGA", usuario: atendente });
  assert.equal(saiu.status, "SAIU_ENTREGA");
  const entregue = await alterarStatusPedido(banco({ status: "SAIU_ENTREGA" }).pool, { id: 7, status: "ENTREGUE", usuario: atendente });
  assert.equal(entregue.status, "ENTREGUE");
});

test("retirada não tem etapa de saída para entrega", async () => {
  await assert.rejects(
    alterarStatusPedido(banco({ status: "PRONTO", tipo_entrega: "RETIRADA" }).pool, { id: 7, status: "SAIU_ENTREGA", usuario: atendente }),
    { statusCode: 400 },
  );
  const entregue = await alterarStatusPedido(banco({ status: "PRONTO", tipo_entrega: "RETIRADA" }).pool, { id: 7, status: "ENTREGUE", usuario: atendente });
  assert.equal(entregue.status, "ENTREGUE");
  assert.deepEqual(proximosStatus("PRONTO", "RETIRADA"), ["ENTREGUE", "CANCELADO"]);
  assert.deepEqual(proximosStatus("PRONTO", "DELIVERY"), ["SAIU_ENTREGA", "ENTREGUE", "CANCELADO"]);
});

test("pedido em entrega pode ser cancelado, mas não volta às etapas anteriores", async () => {
  for (const alvo of ["PRONTO", "EM_PREPARO"]) {
    await assert.rejects(
      alterarStatusPedido(banco({ status: "SAIU_ENTREGA" }).pool, { id: 7, status: alvo, usuario: atendente }),
      { statusCode: 400 },
    );
  }
  const cancelado = await alterarStatusPedido(banco({ status: "SAIU_ENTREGA" }).pool, { id: 7, status: "CANCELADO", usuario: atendente });
  assert.equal(cancelado.status, "CANCELADO");

  const canceladoDepoisDeEntregue = await alterarStatusPedido(banco({ status: "ENTREGUE" }).pool, { id: 7, status: "CANCELADO", usuario: atendente });
  assert.equal(canceladoDepoisDeEntregue.status, "CANCELADO");
});

test("Pix pendente permite preparo sem confirmar pagamento", async () => {
  const pendente = banco({ forma_pagamento: "PIX", status_pagamento: "PENDENTE" });
  const pedido = await alterarStatusPedido(pendente.pool, { id: 7, status: "EM_PREPARO", usuario: atendente });
  assert.equal(pedido.status, "EM_PREPARO");
  const atualizacao = pendente.chamadas.find((c) => c.sql.includes("UPDATE pedidos"));
  assert.equal(atualizacao.sql.includes("SET status_pagamento"), false);
});

test("administrador move pedidos em ambas as direções com auditoria", async () => {
  for (const origem of ["RECEBIDO", "EM_PREPARO", "PRONTO", "SAIU_ENTREGA", "ENTREGUE", "CANCELADO"]) {
    for (const alvo of ["RECEBIDO", "EM_PREPARO", "PRONTO", "SAIU_ENTREGA", "ENTREGUE", "CANCELADO"].filter((s) => s !== origem)) {
      const { pool, chamadas } = banco({ status: origem });
      const resultado = await alterarStatusPedido(pool, { id: 7, status: alvo, usuario: { id: 1, role: "administrador" } });
      assert.equal(resultado.status, alvo);
      assert.ok(chamadas.some((c) => c.sql.includes("INSERT INTO logs_auditoria")));
    }
  }
});

test("administrador também respeita retirada sem sair para entrega", async () => {
  await assert.rejects(alterarStatusPedido(banco({ tipo_entrega: "RETIRADA" }).pool,
    { id: 7, status: "SAIU_ENTREGA", usuario: { id: 1, role: "administrador" } }), { statusCode: 400 });
});
