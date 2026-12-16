const test = require("node:test");
const assert = require("node:assert/strict");
const { consultarAcompanhamento } = require("./consulta");

const CODIGO = "3f2b8c1e-7a4d-4c55-9e0a-1b2c3d4e5f60";

function bancoFalso() {
  const consultas = [];
  return {
    consultas,
    async query(sql, valores) {
      consultas.push({ sql, valores });
      if (sql.includes("FROM pedidos")) {
        return {
          rows: [{
            id: 35, numero: "PED-0035", status: "EM_PREPARO", tipo_entrega: "RETIRADA",
            forma_pagamento: "PIX", status_pagamento: "CONFIRMADO", valor_total: "21.50", cliente_nome: "carlos silva",
            criado_em: "2026-09-29T04:14:00Z", em_preparo_em: "2026-09-29T04:16:00Z",
            pronto_em: null, entregue_em: null, cancelado_em: null,
          }],
        };
      }
      if (sql.includes("FROM itens_pedido")) {
        return {
          rows: [{
            id: 1, quantidade: 2, preco_snapshot: "8.00", modo_creme: null,
            produto_nome: "Nesquik", produto_tipo: "BROWNIE", tamanho_nome: "Unidade",
          }],
        };
      }
      if (sql.includes("FROM pedido_opcoes")) {
        return {
          rows: [{
            item_pedido_id: 1, quantidade: 1, preco_snapshot: "0.00",
            nome: "Granola", tipo: "ACOMPANHAMENTO", ordem: 10,
          }],
        };
      }
      return { rows: [] };
    },
  };
}

test("código fora do formato não chega ao banco", async () => {
  const banco = bancoFalso();
  assert.equal(await consultarAcompanhamento(banco, "PED-0035"), null);
  assert.equal(await consultarAcompanhamento(banco, "1 OR 1=1"), null);
  assert.equal(await consultarAcompanhamento(banco, undefined), null);
  assert.equal(banco.consultas.length, 0);
});

test("devolve só o necessário para o cliente acompanhar", async () => {
  const resultado = await consultarAcompanhamento(bancoFalso(), CODIGO);
  assert.equal(resultado.pedido.numero, "PED-0035");
  assert.equal(resultado.pedido.status, "EM_PREPARO");
  assert.equal(resultado.pedido.status_pagamento, "CONFIRMADO");
  assert.equal(resultado.pedido.primeiro_nome, "carlos");
  assert.equal(resultado.pedido.valor_total, 21.5);
  assert.equal(resultado.itens[0].subtotal, 16);
  assert.equal(resultado.itens[0].opcoes[0].nome, "Granola");
  assert.equal(resultado.itens[0].opcoes[0].ordem, 10);
  for (const campo of ["id", "cliente_telefone", "endereco_entrega", "troco_para", "cliente_nome"]) {
    assert.equal(Object.hasOwn(resultado.pedido, campo), false, `não deve expor ${campo}`);
  }
});

test("consulta ordena opções pela posição atual configurada no catálogo", async () => {
  const banco = bancoFalso();
  await consultarAcompanhamento(banco, CODIGO);
  const consulta = banco.consultas.find(({ sql }) => sql.includes("FROM pedido_opcoes"));
  assert.match(consulta.sql, /LEFT JOIN opcoes_catalogo catalogo/);
  assert.match(consulta.sql, /COALESCE\(catalogo\.ordem, 2147483647\)/);
});

test("pedido inexistente devolve null", async () => {
  const banco = { async query() { return { rows: [] }; } };
  assert.equal(await consultarAcompanhamento(banco, CODIGO), null);
});
