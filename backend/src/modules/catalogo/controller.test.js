const test = require("node:test");
const assert = require("node:assert/strict");
const { pool } = require("../../config/db");
const { listar } = require("./controller");

test("catálogo público omite tamanhos sem regras e Melhorado com limites inválidos", async (t) => {
  t.mock.method(pool, "query", async (sql) => {
    if (sql.includes("FROM produtos")) return { rows: [{ id: 1, tipo: "ACAI_TIGELA", ativo: true }, { id: 2, tipo: "MELHORADO", ativo: true }] };
    if (sql.includes("FROM tamanhos t")) return { rows: [
      { id: 1, produto_id: 1, nome: "PP", preco: "14.00", imagem_url: "https://cdn.exemplo/pp.webp", ativo: true, max_frutas: 1, max_caldas: 1, max_acompanhamentos: 4 },
      { id: 2, produto_id: 1, nome: "Sem regras", preco: "16.00", max_frutas: null, max_caldas: null, max_acompanhamentos: null },
      { id: 3, produto_id: 2, nome: "Inválido", preco: "15.00", max_frutas: 1, max_caldas: 1, max_acompanhamentos: 0 },
    ] };
    return { rows: [] };
  });
  let resposta;
  await listar({}, { json: (valor) => { resposta = valor; } }, (erro) => { throw erro; });
  assert.deepEqual(resposta.produtos[0].tamanhos.map((x) => x.id), [1]);
  assert.equal(resposta.produtos[0].tamanhos[0].imagem_url, "https://cdn.exemplo/pp.webp");
  assert.equal(resposta.produtos[1].tamanhos.length, 0);
});

test("catálogo público mantém produto e tamanho inativos para exibi-los como esgotados", async (t) => {
  t.mock.method(pool, "query", async (sql) => {
    if (sql.includes("FROM produtos")) {
      return { rows: [{ id: 3, nome: "Água", tipo: "BEBIDA", ativo: false, imagem_url: null }] };
    }
    if (sql.includes("FROM tamanhos t")) {
      return { rows: [{
        id: 30, produto_id: 3, nome: "Unidade", preco: "2.00", ativo: false,
        max_frutas: 0, max_caldas: 0, max_acompanhamentos: 0,
      }] };
    }
    return { rows: [] };
  });
  let resposta;
  await listar({}, { json: (valor) => { resposta = valor; } }, (erro) => { throw erro; });
  assert.equal(resposta.produtos[0].ativo, false);
  assert.equal(resposta.produtos[0].tamanhos[0].ativo, false);
});
