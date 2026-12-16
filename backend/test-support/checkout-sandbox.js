// Ambiente exclusivamente de teste: memória, localhost e nenhuma conexão PostgreSQL.
// Não é importado por app.js/server.js. Executar: node test-support/checkout-sandbox.js
const express = require("express");

function criarSandbox() {
  const cadastros = new Map();
  const estado = { preco: 14, ativo: true, aberto: true, perderResposta: false, pedidos: [], itens: [], auditoria: [], cadastros, get clientes() { return cadastros.size; }, promocoes: [] };
  let fila = Promise.resolve();
  let sequencia = 0;
  const tamanho = () => ({ id: 1, nome: "PP", produto_nome: "Açaí na tigela", tipo: "ACAI_TIGELA", preco: estado.precos?.length ? estado.precos.shift() : estado.preco,
    max_frutas: 1, max_caldas: 1, max_acompanhamentos: 4 });
  const opcoes = [{ id: 1, nome: "Banana", tipo: "FRUTA", preco: 0 }, { id: 2, nome: "Oreo", tipo: "ADICIONAL", preco: 3 }];
  function conectar() {
    let liberar;
    let pedido;
    let cliente;
    let itensPedido = [];
    let logsAuditoria = [];
    return {
      async query(sql, valores = []) {
        if (sql.includes("pg_advisory_xact_lock")) {
          const anterior = fila;
          fila = new Promise((resolve) => { liberar = resolve; });
          await anterior;
        } else if (sql === "COMMIT") {
          if (pedido) estado.pedidos.push(pedido);
          if (itensPedido.length) estado.itens.push(...itensPedido);
          if (logsAuditoria.length) estado.auditoria.push(...logsAuditoria);
          if (cliente) cadastros.set(cliente.telefone_normalizado, cliente);
          liberar?.(); liberar = null;
        } else if (sql === "ROLLBACK") {
          pedido = null; itensPedido = []; logsAuditoria = []; cliente = undefined; liberar?.(); liberar = null;
        } else if (sql.includes("FROM pedidos WHERE idempotency_key")) {
          return { rows: estado.pedidos.filter((p) => p.chave === valores[0]) };
        } else if (sql.includes("FROM tamanhos")) {
          return { rows: estado.ativo && valores[0] === 1 ? [tamanho()] : [] };
        } else if (sql.includes("FROM opcoes_catalogo")) {
          return { rows: opcoes.filter((o) => valores[0].includes(o.id)) };
        } else if (sql.includes("FROM promocoes")) {
          return { rows: estado.promocoes };
        } else if (sql.includes("UPDATE promocoes")) {
          return { rows: estado.promocoes.filter((p) => p.id === valores[0]) };
        } else if (sql.includes("INSERT INTO clientes")) {
          if (!sql.includes("ON CONFLICT (telefone_normalizado) DO NOTHING")) {
            throw new Error("O checkout deve preservar o cadastro quando o telefone já existe.");
          }
          if (cadastros.has(valores[2])) return { rows: [] };
          cliente = { id: cadastros.size + 1, nome: valores[0], telefone: valores[1], telefone_normalizado: valores[2], endereco: valores[3] };
          return { rows: [{ id: cliente.id }] };
        } else if (sql === "SELECT id FROM clientes WHERE telefone_normalizado = $1") {
          const cadastro = cadastros.get(valores[0]);
          return { rows: cadastro ? [{ id: cadastro.id }] : [] };
        } else if (sql.includes("nextval")) {
          return { rows: [{ n: ++sequencia }] };
        } else if (sql.includes("INSERT INTO pedidos")) {
          pedido = {
            id: sequencia, numero: valores[0], status: "RECEBIDO",
            cliente_id: valores[1], cliente_nome_snapshot: valores[2], cliente_telefone_snapshot: valores[3], endereco_entrega: valores[4],
            latitude: valores[5], longitude: valores[6], subtotal: valores[9], desconto: valores[10],
            valor_total: valores[11], taxa_pagamento: valores[12], chave: valores[16], troco_para: valores[17] ?? null,
          };
          return { rows: [{ id: pedido.id, numero: pedido.numero, status: pedido.status, subtotal: pedido.subtotal, desconto: pedido.desconto, valor_total: pedido.valor_total, taxa_pagamento: pedido.taxa_pagamento,
            troco_para: pedido.troco_para, latitude: pedido.latitude, longitude: pedido.longitude }] };
        } else if (sql.includes("INSERT INTO itens_pedido")) {
          itensPedido.push({
            pedido_id: valores[0],
            tamanho_id: valores[1],
            produto_nome_snapshot: valores[2],
            produto_tipo_snapshot: valores[3],
            tamanho_nome_snapshot: valores[4],
          });
          return { rows: [{ id: sequencia }] };
        } else if (sql.includes("INSERT INTO logs_auditoria")) {
          logsAuditoria.push({
            usuario_id: valores[0],
            acao: valores[1],
            entidade: valores[2],
            entidade_id: valores[3],
            dados_antes: valores[4] ? JSON.parse(valores[4]) : null,
            dados_depois: valores[5] ? JSON.parse(valores[5]) : null,
          });
        } else if (sql.includes("UPDATE pedidos SET requisicao_hash")) {
          pedido.requisicao_hash = valores[0]; pedido.resposta_checkout = JSON.parse(valores[1]);
        } else if (!/^(BEGIN|INSERT INTO pedido_opcoes|INSERT INTO promocao_utilizacoes|CREATE SEQUENCE)/.test(sql)) {
          throw new Error(`SQL não suportado pelo sandbox: ${sql}`);
        }
        return { rows: [] };
      },
      release() { liberar?.(); },
    };
  }
  const pool = { connect: async () => conectar(), query: async () => ({ rows: [] }) };
  require.cache[require.resolve("../src/config/db")] = { exports: { pool } };
  require.cache[require.resolve("../src/modules/checkout/horario")] = { exports: { statusLoja: () => ({ aberto: estado.aberto }) } };
  require.cache[require.resolve("../src/modules/loja/status")] = { exports: { consultarStatusLoja: async () => ({ aberto: estado.aberto }) } };
  delete require.cache[require.resolve("../src/modules/checkout/controller")];
  const { cotar, finalizar } = require("../src/modules/checkout/controller");
  const { errorHandler } = require("../src/middlewares/errorHandler");
  const app = express();
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Idempotency-Key");
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });
  app.use(express.json());
  app.get("/api/loja/status", (req, res) => res.json({ aberto: estado.aberto }));
  app.get("/api/catalogo", (req, res) => res.json({ produtos: [{ id: 1, nome: "Açaí na tigela", tipo: "ACAI_TIGELA",
    tamanhos: estado.ativo ? [{ id: 1, nome: "PP", preco: estado.preco, regras: { max_frutas: 1, max_caldas: 1, max_acompanhamentos: 4 } }] : [],
    tipos_opcao_permitidos: ["FRUTA", "CALDA", "ACOMPANHAMENTO", "CREME", "ADICIONAL"] }], opcoes }));
  app.post("/api/checkout/cotacao", cotar);
  app.post("/api/checkout", (req, res, next) => {
    const json = res.json.bind(res);
    res.json = (body) => {
      if (estado.perderResposta && body.pedido) { estado.perderResposta = false; res.destroy(); return res; }
      return json(body);
    };
    finalizar(req, res, next);
  });
  app.post("/__test", (req, res) => {
    for (const campo of ["preco", "ativo", "aberto", "perderResposta"]) if (req.body[campo] !== undefined) estado[campo] = req.body[campo];
    res.json({ pedidos: estado.pedidos.length, clientes: estado.clientes });
  });
  app.get("/__test", (req, res) => res.json({ pedidos: estado.pedidos.length, clientes: estado.clientes }));
  app.use(errorHandler);
  return { app, estado };
}

if (require.main === module) {
  criarSandbox().app.listen(4333, "127.0.0.1", () => console.log("Sandbox fictício em http://127.0.0.1:4333 — sem banco real"));
}
module.exports = { criarSandbox };
