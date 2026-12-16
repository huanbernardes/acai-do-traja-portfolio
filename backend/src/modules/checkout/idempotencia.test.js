const test = require("node:test");
const assert = require("node:assert/strict");
const { assinaturaPedido, recuperarPedido } = require("./idempotencia");
const body = { nome: "Teste", telefone: "81999999999", tipo_entrega: "RETIRADA", forma_pagamento: "PIX", itens: [{ tamanho_id: 1, quantidade: 1, opcoes: [] }] };

test("assinatura preserva intenção e ignora ordem das propriedades e cotação", () => {
  assert.equal(assinaturaPedido(body), assinaturaPedido({ ...body, cotacao_hash: "outra" }));
  assert.notEqual(assinaturaPedido(body), assinaturaPedido({ ...body, nome: "Outro" }));
  assert.notEqual(assinaturaPedido(body), assinaturaPedido({ ...body, itens: [{ ...body.itens[0], quantidade: 2 }] }));
  const delivery = { ...body, tipo_entrega: "DELIVERY", endereco: "Rua A, 10", latitude: -8.01, longitude: -34.85 };
  assert.notEqual(assinaturaPedido(delivery), assinaturaPedido({ ...delivery, latitude: -8.02 }));
});

test("mesma chave com outro conteúdo ou legado não revela pedido", async () => {
  const conn = { query: async (sql) => ({ rows: sql.includes("FROM pedidos") ? [{ requisicao_hash: "outro", resposta_checkout: { pedido: { numero: "sigiloso" } } }] : [] }) };
  await assert.rejects(recuperarPedido(conn, "chave", assinaturaPedido(body)), { statusCode: 409, code: "CHAVE_IDEMPOTENCIA_CONFLITANTE" });
});

test("duas transações com a mesma chave criam uma resposta e repetem a original", async () => {
  // Simula o bloqueio transacional do PostgreSQL; nenhum banco externo é usado.
  let fila = Promise.resolve();
  let registro = null;
  let insercoes = 0;
  function conexao() {
    let liberar;
    return {
      async query(sql) {
        if (sql.includes("pg_advisory_xact_lock")) {
          const anterior = fila;
          fila = new Promise((resolve) => { liberar = resolve; });
          await anterior;
          return { rows: [] };
        }
        return { rows: registro ? [registro] : [] };
      },
      commit() { liberar(); },
    };
  }
  async function executar() {
    const conn = conexao();
    const hash = assinaturaPedido(body);
    const anterior = await recuperarPedido(conn, "mesma-chave", hash);
    if (!anterior) {
      insercoes++;
      registro = { requisicao_hash: hash, resposta_checkout: { pedido: { numero: "PED-1", valor_total: 14 }, itens: [{ preco: 14 }] } };
    }
    conn.commit();
    return anterior || registro.resposta_checkout;
  }
  const respostas = await Promise.all([executar(), executar()]);
  assert.equal(insercoes, 1);
  assert.deepEqual(respostas[0].pedido, respostas[1].pedido);
  assert.equal(respostas[1].repetido, true);
});

test("repetição funciona com loja fechada e não recota nem grava cliente", async (t) => {
  const statusLoja = require("../loja/status");
  const { pool } = require("../../config/db");
  t.mock.method(statusLoja, "consultarStatusLoja", async () => ({ aberto: false }));
  delete require.cache[require.resolve("./controller")];
  const { finalizar } = require("./controller");
  const comandos = [];
  t.mock.method(pool, "connect", async () => ({
    query: async (sql) => {
      comandos.push(sql);
      return { rows: sql.includes("FROM pedidos") ? [{ requisicao_hash: assinaturaPedido(body), resposta_checkout: { pedido: { numero: "PED-1" }, itens: [] } }] : [] };
    }, release() {},
  }));
  let resultado;
  const res = { status(codigo) { assert.equal(codigo, 200); return this; }, json(valor) { resultado = valor; } };
  await finalizar({ body, get: () => "mesma-chave" }, res, (erro) => { throw erro; });
  assert.equal(resultado.repetido, true);
  assert.equal(comandos.some((sql) => /INSERT|UPDATE|FROM tamanhos/.test(sql)), false);
});
