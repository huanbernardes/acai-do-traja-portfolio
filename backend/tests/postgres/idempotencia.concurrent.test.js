const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { fork } = require("node:child_process");
const { Client } = require("pg");
const { getDbSslConfig } = require("../../src/config/dbSsl");
require("dotenv").config();

const { assinaturaPedido, recuperarPedido } = require("../../src/modules/checkout/idempotencia");

const body = {
  nome: "Cliente concorrente",
  telefone: "81999999999",
  tipo_entrega: "RETIRADA",
  forma_pagamento: "PIX",
  itens: [{ tamanho_id: 1, quantidade: 1, opcoes: [] }],
};

function novoCliente() {
  return new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: getDbSslConfig(),
  });
}

const migrationsDir = path.join(__dirname, "../../src/db/migrations");
const seedsDir = path.join(__dirname, "../../src/db/seeds");
const apiInstance = path.join(__dirname, "fixtures/api-instance.js");

async function executarSqlOrdenado(conn, diretorio) {
  const arquivos = (await fs.readdir(diretorio)).filter((arquivo) => arquivo.endsWith(".sql")).sort();
  for (const arquivo of arquivos) {
    try {
      await conn.query(await fs.readFile(path.join(diretorio, arquivo), "utf8"));
    } catch (erro) {
      erro.message = `${arquivo}: ${erro.message}`;
      throw erro;
    }
  }
}

function iniciarApi(schema) {
  const processo = fork(apiInstance, [], {
    cwd: path.join(__dirname, "../.."),
    env: {
      ...process.env,
      NODE_ENV: "test",
      FORCAR_LOJA_ABERTA_TESTES: "true",
      FRONTEND_URL: "http://127.0.0.1",
      AUTH_JWT_SECRET: process.env.AUTH_JWT_SECRET || "segredo-de-teste-com-mais-de-32-caracteres",
      PGOPTIONS: `-c search_path=${schema}`,
    },
    stdio: ["ignore", "pipe", "pipe", "ipc"],
  });
  let diagnostico = "";
  processo.stdout.on("data", (dados) => { diagnostico += dados; });
  processo.stderr.on("data", (dados) => { diagnostico += dados; });
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      processo.kill();
      reject(new Error(`A instância da API não iniciou. ${diagnostico}`));
    }, 15000);
    processo.once("error", reject);
    processo.once("exit", (codigo) => {
      clearTimeout(timeout);
      if (codigo !== 0) reject(new Error(`A instância da API encerrou com código ${codigo}. ${diagnostico}`));
    });
    processo.once("message", (mensagem) => {
      if (mensagem?.tipo !== "pronta") return;
      clearTimeout(timeout);
      resolve({ processo, url: `http://127.0.0.1:${mensagem.porta}` });
    });
  });
}

async function encerrarApi(api) {
  if (!api || api.processo.exitCode !== null) return;
  api.processo.send({ tipo: "encerrar" });
  await Promise.race([
    new Promise((resolve) => api.processo.once("exit", resolve)),
    new Promise((resolve) => setTimeout(() => { api.processo.kill(); resolve(); }, 3000)),
  ]);
}

async function postar(url, caminho, payload, chave) {
  return fetch(`${url}${caminho}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(chave ? { "Idempotency-Key": chave } : {}),
    },
    body: JSON.stringify(payload),
  });
}

async function conectarNoSchema(schema) {
  const conn = novoCliente();
  await conn.connect();
  await conn.query(`SET search_path TO ${schema}`);
  return conn;
}

test("conexões concorrentes compartilham lock, resposta e conflito de idempotência", async (t) => {
  const schema = `teste_idempotencia_${process.pid}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const preparacao = novoCliente();
  await preparacao.connect();
  await preparacao.query(`CREATE SCHEMA ${schema}`);
  await preparacao.query(`
    CREATE TABLE ${schema}.pedidos (
      id SERIAL PRIMARY KEY,
      idempotency_key VARCHAR(64) NOT NULL UNIQUE,
      requisicao_hash VARCHAR(64),
      resposta_checkout JSONB
    )
  `);

  const conexoes = await Promise.all([
    conectarNoSchema(schema),
    conectarNoSchema(schema),
    conectarNoSchema(schema),
  ]);
  t.after(async () => {
    await Promise.allSettled(conexoes.map((conn) => conn.end()));
    await preparacao.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await preparacao.end();
  });

  const chave = `checkout-${Date.now()}`;
  const hash = assinaturaPedido(body);
  const respostaOriginal = {
    pedido: { id: 1, numero: "PED-CONCORRENTE", valor_total: 14 },
    cliente: { nome: body.nome },
    itens: [{ tamanho_id: 1, quantidade: 1 }],
  };

  let primeiroComLock;
  const lockAdquirido = new Promise((resolve) => { primeiroComLock = resolve; });

  const vencedor = (async () => {
    const conn = conexoes[0];
    await conn.query("BEGIN ISOLATION LEVEL READ COMMITTED");
    assert.equal(await recuperarPedido(conn, chave, hash), null);
    primeiroComLock();
    await new Promise((resolve) => setTimeout(resolve, 200));
    await conn.query(
      "INSERT INTO pedidos(idempotency_key,requisicao_hash,resposta_checkout) VALUES($1,$2,$3::jsonb)",
      [chave, hash, JSON.stringify(respostaOriginal)]
    );
    await conn.query("COMMIT");
    return respostaOriginal;
  })();

  await lockAdquirido;
  const repeticao = (async () => {
    const conn = conexoes[1];
    await conn.query("BEGIN ISOLATION LEVEL READ COMMITTED");
    const resposta = await recuperarPedido(conn, chave, hash);
    await conn.query("COMMIT");
    return resposta;
  })();

  const [primeiraResposta, segundaResposta] = await Promise.all([vencedor, repeticao]);
  assert.deepEqual(segundaResposta.pedido, primeiraResposta.pedido);
  assert.equal(segundaResposta.repetido, true);

  const contagem = await preparacao.query(
    `SELECT COUNT(*)::int AS total FROM ${schema}.pedidos WHERE idempotency_key=$1`,
    [chave]
  );
  assert.equal(contagem.rows[0].total, 1);

  const conflitante = conexoes[2];
  await conflitante.query("BEGIN ISOLATION LEVEL READ COMMITTED");
  await assert.rejects(
    recuperarPedido(conflitante, chave, assinaturaPedido({ ...body, nome: "Outra pessoa" })),
    { statusCode: 409, code: "CHAVE_IDEMPOTENCIA_CONFLITANTE" }
  );
  await conflitante.query("ROLLBACK");
});

test("duas instâncias da API criam um único pedido para a mesma tentativa", async (t) => {
  const schema = `teste_api_idem_${process.pid}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const preparacao = novoCliente();
  await preparacao.connect();
  await preparacao.query(`CREATE SCHEMA ${schema}`);
  await preparacao.query(`SET search_path TO ${schema}`);
  await executarSqlOrdenado(preparacao, migrationsDir);
  await executarSqlOrdenado(preparacao, seedsDir);

  const apis = [];
  t.after(async () => {
    await Promise.allSettled(apis.map(encerrarApi));
    await preparacao.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await preparacao.end();
  });
  apis.push(await iniciarApi(schema), await iniciarApi(schema));

  const tamanho = await preparacao.query(`
    SELECT t.id FROM tamanhos t
    JOIN produtos p ON p.id = t.produto_id
    WHERE p.tipo = 'ACAI_TIGELA' AND t.nome = 'PP'
    ORDER BY t.id LIMIT 1
  `);
  const itens = [{ tamanho_id: tamanho.rows[0].id, quantidade: 1, opcoes: [] }];
  const cotacaoResposta = await postar(apis[0].url, "/api/checkout/cotacao", { itens });
  assert.equal(cotacaoResposta.status, 200);
  const cotacao = await cotacaoResposta.json();
  const pedido = {
    nome: "Cliente entre instâncias",
    telefone: "81999999999",
    tipo_entrega: "RETIRADA",
    forma_pagamento: "PIX",
    itens,
    cotacao_hash: cotacao.hash,
  };
  const chave = `api-concorrente-${Date.now()}`;

  const respostas = await Promise.all(apis.map((api) => postar(api.url, "/api/checkout", pedido, chave)));
  assert.deepEqual(respostas.map((resposta) => resposta.status).sort(), [200, 201]);
  const corpos = await Promise.all(respostas.map((resposta) => resposta.json()));
  assert.deepEqual(corpos[0].pedido, corpos[1].pedido);

  const contagem = await preparacao.query("SELECT COUNT(*)::int AS total FROM pedidos WHERE idempotency_key=$1", [chave]);
  assert.equal(contagem.rows[0].total, 1);

  const conflito = await postar(apis[1].url, "/api/checkout", { ...pedido, nome: "Outra intenção" }, chave);
  assert.equal(conflito.status, 409);
  const corpoConflito = await conflito.json();
  assert.equal(corpoConflito.error.code, "CHAVE_IDEMPOTENCIA_CONFLITANTE");
});
