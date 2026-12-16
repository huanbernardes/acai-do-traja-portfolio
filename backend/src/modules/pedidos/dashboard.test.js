const test = require("node:test");
const assert = require("node:assert/strict");
const { consultarDashboard, consultarResumoHoje, periodoDashboard } = require("./dashboard");

test("valida e limita o período do dashboard", () => {
  assert.deepEqual(periodoDashboard({ inicio: "2026-09-01", fim: "2026-09-23" }), {
    inicio: "2026-09-01",
    fim: "2026-09-23",
  });
  assert.throws(() => periodoDashboard({ inicio: "2026-09-31", fim: "2026-10-01" }), /AAAA-MM-DD/);
  assert.throws(() => periodoDashboard({ inicio: "2026-10-02", fim: "2026-10-01" }), /anterior/);
  assert.throws(() => periodoDashboard({ inicio: "2025-01-01", fim: "2026-09-23" }), /366 dias/);
});

test("dashboard reconhece faturamento e ticket apenas das vendas entregues", async () => {
  const respostas = [
    { rows: [{ pedidos_criados: 5, vendas_entregues: 2, cancelados: 1, em_aberto: 2, faturamento: "45.00" }] },
    { rows: [{ data: "2026-09-23", pedidos_criados: 5, vendas_entregues: 2, cancelados: 1, faturamento: "45.00" }] },
    { rows: [{ forma_pagamento: "DINHEIRO", vendas: 2, faturamento: "45.00" }] },
    { rows: [
      { produto_nome: "Traja na tigela", produto_tipo: "ACAI_TIGELA", tamanho_nome: "P", quantidade: "1" },
      { produto_nome: "Traja na tigela", produto_tipo: "ACAI_TIGELA", tamanho_nome: "G", quantidade: "3" },
    ] },
  ];
  const chamadas = [];
  const pool = {
    query(sql, params) {
      chamadas.push({ sql, params });
      return Promise.resolve(respostas[chamadas.length - 1]);
    },
  };

  const resultado = await consultarDashboard(pool, "2026-09-23", "2026-09-23");

  assert.equal(resultado.resumo.faturamento, 45);
  assert.equal(resultado.resumo.vendas_entregues, 2);
  assert.equal(resultado.resumo.ticket_medio, 22.5);
  assert.equal(resultado.por_dia[0].faturamento, 45);
  assert.equal(resultado.formas_pagamento[0].vendas, 2);
  assert.equal(resultado.itens_vendidos[0].quantidade, 1);
  assert.equal(resultado.itens_vendidos[1].quantidade, 3);
  assert.equal(chamadas.length, 4);
  for (const chamada of chamadas) assert.deepEqual(chamada.params, ["2026-09-23", "2026-09-23"]);
  assert.match(chamadas[0].sql, /status = 'ENTREGUE'/);
  assert.match(chamadas[0].sql, /entregue_em/);
  assert.match(chamadas[3].sql, /SUM\(item\.quantidade\)/);
  assert.match(chamadas[3].sql, /pedido\.status = 'ENTREGUE'/);
  assert.match(chamadas[3].sql, /pedido\.entregue_em/);
});

test("resumo diário usa a data de entrega para reconhecer faturamento", async () => {
  let sqlExecutado = "";
  const pool = {
    async query(sql) {
      sqlExecutado = sql;
      return { rows: [{ total: 3, recebidos: 1, em_preparo: 0, prontos: 0, entregues: 2, cancelados: 0, faturamento: "39.00" }] };
    },
  };

  const resumo = await consultarResumoHoje(pool);
  assert.equal(resumo.faturamento, 39);
  assert.equal(resumo.entregues, 2);
  assert.match(sqlExecutado, /status = 'ENTREGUE' AND entregue_em/);
  assert.doesNotMatch(sqlExecutado, /status <> 'CANCELADO'/);
});
