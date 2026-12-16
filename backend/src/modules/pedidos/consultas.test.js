const test = require("node:test");
const assert = require("node:assert/strict");
const { consultarHistorico, filtrosHistorico, SQL_HISTORICO_PEDIDOS, SQL_LISTAR_PEDIDOS } = require("./consultas");

test("histórico de pedidos lê o produto do snapshot da venda", () => {
  assert.match(SQL_LISTAR_PEDIDOS, /item\.produto_nome_snapshot/);
  assert.match(SQL_LISTAR_PEDIDOS, /item\.produto_tipo_snapshot/);
  assert.doesNotMatch(SQL_LISTAR_PEDIDOS, /JOIN\s+produtos/i);
  assert.doesNotMatch(SQL_LISTAR_PEDIDOS, /JOIN\s+tamanhos/i);
});

test("histórico valida filtros, pagina e limite", () => {
  const status = new Set(["RECEBIDO", "ENTREGUE"]);
  assert.deepEqual(
    filtrosHistorico({ busca: "  PED-1 ", status: "ENTREGUE", inicio: "2026-09-01", fim: "2026-09-30", pagina: "2" }, status),
    { busca: "PED-1", status: "ENTREGUE", inicio: "2026-09-01", fim: "2026-09-30", pagina: 2, limite: 20 },
  );
  assert.throws(() => filtrosHistorico({ status: "INVALIDO" }, status), /Status/);
  assert.throws(() => filtrosHistorico({ inicio: "30-09-2026" }, status), /AAAA-MM-DD/);
  assert.throws(() => filtrosHistorico({ pagina: "0" }, status), /Paginação/);
});

test("histórico pesquisa snapshots e operador com paginação parametrizada", async () => {
  let chamada;
  const banco = { async query(sql, valores) { chamada = { sql, valores }; return { rows: [{ id: 4, total_registros: 1 }] }; } };
  const resultado = await consultarHistorico(banco, {
    status: null, inicio: null, fim: null, busca: "Ana", pagina: 2, limite: 20,
  });
  assert.match(SQL_HISTORICO_PEDIDOS, /cliente_nome_snapshot/);
  assert.match(SQL_HISTORICO_PEDIDOS, /JOIN usuarios operador/);
  assert.deepEqual(chamada.valores, [null, null, null, "Ana", 20, 20]);
  assert.deepEqual(resultado, { pedidos: [{ id: 4 }], paginacao: { pagina: 2, limite: 20, total: 1 } });
});
