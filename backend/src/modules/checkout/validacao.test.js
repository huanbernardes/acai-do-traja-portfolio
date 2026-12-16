const test = require("node:test");
const assert = require("node:assert/strict");
const { pool } = require("../../config/db");
const { finalizar } = require("./controller");

function requisicao(body) {
  return { body, get: () => "chave-teste" };
}

function resposta() {
  return { status() { return this; }, json() { return this; } };
}

test("checkout rejeita textos e telefone acima dos limites antes de abrir transação", async (t) => {
  let conexoes = 0;
  t.mock.method(pool, "connect", async () => { conexoes += 1; throw new Error("não deveria conectar"); });
  const base = {
    nome: "Cliente",
    telefone: "81999999999",
    endereco: "Rua válida",
    forma_pagamento: "PIX",
    tipo_entrega: "DELIVERY",
    itens: [{ tamanho_id: 1, quantidade: 1 }],
  };
  const casos = [
    { ...base, nome: "n".repeat(121) },
    { ...base, telefone: "9".repeat(16) },
    { ...base, telefone: `(${"9".repeat(31)})` },
    { ...base, endereco: "e".repeat(501) },
  ];

  for (const body of casos) {
    let erro;
    await finalizar(requisicao(body), resposta(), (err) => { erro = err; });
    assert.equal(erro.statusCode, 400);
  }
  assert.equal(conexoes, 0);
});
