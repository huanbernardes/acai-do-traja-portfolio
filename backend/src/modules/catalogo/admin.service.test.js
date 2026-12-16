const test = require("node:test");
const assert = require("node:assert/strict");
const { criarProduto, atualizarOpcao } = require("./admin.service");

function conexao(responder) {
  const chamadas = [];
  const conn = {
    async query(sql, valores = []) {
      chamadas.push({ sql, valores });
      return responder(sql, valores);
    },
    release() { chamadas.push({ sql: "RELEASE", valores: [] }); },
  };
  return { pool: { connect: async () => conn }, chamadas };
}

test("criação de produto e auditoria compartilham a transação", async () => {
  const { pool, chamadas } = conexao(async (sql) => {
    if (sql.startsWith("INSERT INTO produtos")) {
      return { rows: [{ id: 9, nome: "Novo", tipo: "ACAI_TIGELA", ativo: true }] };
    }
    return { rows: [] };
  });
  const produto = await criarProduto(pool, { nome: "Novo", tipo: "ACAI_TIGELA" }, 2);
  assert.equal(produto.id, 9);
  const log = chamadas.find((chamada) => chamada.sql.includes("INSERT INTO logs_auditoria"));
  assert.deepEqual(log.valores, [
    2,
    "PRODUTO_CRIADO",
    "produtos",
    9,
    null,
    JSON.stringify({ nome: "Novo", tipo: "ACAI_TIGELA", ativo: true }),
  ]);
  assert.deepEqual(chamadas.slice(-2).map((chamada) => chamada.sql), ["COMMIT", "RELEASE"]);
});

test("produto simples cria unidade e regras zero na mesma transação", async () => {
  const { pool, chamadas } = conexao(async (sql) => {
    if (sql.startsWith("INSERT INTO produtos")) {
      return { rows: [{ id: 12, nome: "Guaraná", tipo: "BEBIDA", descricao: null, imagem_url: null, ativo: true }] };
    }
    if (sql.startsWith("INSERT INTO tamanhos")) return { rows: [{ id: 21 }] };
    return { rows: [] };
  });
  await criarProduto(pool, { nome: "Guaraná", tipo: "BEBIDA", descricao: null, imagem_url: null, preco: 5 }, 2);
  const tamanho = chamadas.find((chamada) => chamada.sql.startsWith("INSERT INTO tamanhos"));
  const regras = chamadas.find((chamada) => chamada.sql.startsWith("INSERT INTO regras_tamanho"));
  assert.deepEqual(tamanho.valores, [12, 5]);
  assert.deepEqual(regras.valores, [21]);
  assert.ok(chamadas.findIndex((chamada) => chamada === regras) < chamadas.findIndex((chamada) => chamada.sql === "COMMIT"));
});

test("falha ao auditar alteração de opção provoca rollback", async () => {
  const { pool, chamadas } = conexao(async (sql, valores) => {
    if (sql.startsWith("SELECT * FROM opcoes_catalogo")) {
      return { rows: [{ id: 4, categoria_id: 2, tipo: "ADICIONAL", nome: "Oreo", preco_adicional: "3.00", ativo: true }] };
    }
    if (sql.includes("UPDATE opcoes_catalogo")) {
      return { rows: [{ id: 4, categoria_id: 2, tipo: "ADICIONAL", nome: valores[0], preco_adicional: valores[1], ativo: valores[2] }] };
    }
    if (sql.includes("INSERT INTO logs_auditoria")) throw new Error("Falha simulada");
    return { rows: [] };
  });
  await assert.rejects(
    atualizarOpcao(pool, 4, { nome: "Oreo triturado", preco_adicional: 4, ativo: true }, 2),
    /Falha simulada/,
  );
  assert.equal(chamadas.some((chamada) => chamada.sql === "COMMIT"), false);
  assert.deepEqual(chamadas.slice(-2).map((chamada) => chamada.sql), ["ROLLBACK", "RELEASE"]);
});
