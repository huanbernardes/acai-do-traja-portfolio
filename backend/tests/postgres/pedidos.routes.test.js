const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { fork } = require("node:child_process");
const bcrypt = require("bcryptjs");
const { Client } = require("pg");
const { getDbSslConfig } = require("../../src/config/dbSsl");
require("dotenv").config();

const migrationsDir = path.join(__dirname, "../../src/db/migrations");
const apiInstance = path.join(__dirname, "fixtures/api-instance.js");
const segredo = "segredo-de-integracao-com-mais-de-32-caracteres";

function cliente() {
  return new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: getDbSslConfig(),
  });
}

async function migrar(conn) {
  const arquivos = (await fs.readdir(migrationsDir)).filter((arquivo) => arquivo.endsWith(".sql")).sort();
  for (const arquivo of arquivos) {
    try {
      await conn.query(await fs.readFile(path.join(migrationsDir, arquivo), "utf8"));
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
      FRONTEND_URL: "http://127.0.0.1",
      AUTH_JWT_SECRET: segredo,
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
      reject(new Error(`A API não iniciou. ${diagnostico}`));
    }, 15000);
    processo.once("error", reject);
    processo.once("exit", (codigo) => {
      clearTimeout(timeout);
      if (codigo !== 0) reject(new Error(`A API encerrou com código ${codigo}. ${diagnostico}`));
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

async function requisitar(api, caminho, { method = "GET", token, body } = {}) {
  return fetch(`${api.url}${caminho}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

async function login(api, email) {
  const resposta = await requisitar(api, "/api/auth/login", {
    method: "POST",
    body: { email, senha: "senha-segura" },
  });
  assert.equal(resposta.status, 200);
  return (await resposta.json()).token;
}

async function criarPedido(conn, numero, status = "RECEBIDO") {
  const resultado = await conn.query(`
    INSERT INTO pedidos (
      numero, status, valor_total, idempotency_key, origem, tipo_entrega,
      forma_pagamento, cliente_nome_snapshot, cliente_telefone_snapshot
    ) VALUES ($1,$2,20,$3,'CHECKOUT','RETIRADA','PIX','Cliente teste','81999999999')
    RETURNING id
  `, [numero, status, `chave-${numero}`]);
  return resultado.rows[0].id;
}

test("rotas internas aplicam autenticação, RBAC, transições e rollback no PostgreSQL", async (t) => {
  const schema = `teste_pedidos_${process.pid}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const conn = cliente();
  await conn.connect();
  await conn.query(`CREATE SCHEMA ${schema}`);
  await conn.query(`SET search_path TO ${schema}`);
  await migrar(conn);

  const hash = await bcrypt.hash("senha-segura", 4);
  const usuarios = await conn.query(`
    INSERT INTO usuarios(nome,email,senha_hash,role) VALUES
      ('Administradora','admin@teste.local',$1,'administrador'),
      ('Atendente','atendente@teste.local',$1,'atendente')
    RETURNING id,email,role
  `, [hash]);
  const administrador = usuarios.rows.find((usuario) => usuario.role === "administrador");
  const atendente = usuarios.rows.find((usuario) => usuario.role === "atendente");
  const api = await iniciarApi(schema);
  t.after(async () => {
    await encerrarApi(api);
    await conn.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await conn.end();
  });

  const tokenAdmin = await login(api, administrador.email);
  const tokenAtendente = await login(api, atendente.email);

  assert.equal((await requisitar(api, "/api/pedidos")).status, 401);
  assert.equal((await requisitar(api, "/api/pedidos", { token: tokenAtendente })).status, 200);

  await conn.query("UPDATE usuarios SET ativo=FALSE WHERE id=$1", [atendente.id]);
  assert.equal((await requisitar(api, "/api/pedidos", { token: tokenAtendente })).status, 403);
  await conn.query("UPDATE usuarios SET ativo=TRUE WHERE id=$1", [atendente.id]);

  await conn.query("UPDATE usuarios SET troca_senha_obrigatoria=TRUE WHERE id=$1", [atendente.id]);
  assert.equal((await requisitar(api, "/api/auth/me", { token: tokenAtendente })).status, 200);
  assert.equal((await requisitar(api, "/api/pedidos", { token: tokenAtendente })).status, 403);
  await conn.query("UPDATE usuarios SET troca_senha_obrigatoria=FALSE WHERE id=$1", [atendente.id]);

  const pixId = await criarPedido(conn, "PED-PIX-1");
  await conn.query("UPDATE pedidos SET status_pagamento='PENDENTE' WHERE id=$1", [pixId]);
  const preparoSemPagamento = await requisitar(api, `/api/pedidos/${pixId}/status`, {
    method: "PATCH", token: tokenAtendente, body: { status: "EM_PREPARO" },
  });
  assert.equal(preparoSemPagamento.status, 200);
  assert.equal((await preparoSemPagamento.json()).pedido.status_pagamento, "PENDENTE");
  const confirmacaoPix = await requisitar(api, `/api/pedidos/${pixId}/pagamento/confirmar`, {
    method: "PATCH", token: tokenAtendente,
  });
  assert.equal(confirmacaoPix.status, 200);
  assert.equal((await confirmacaoPix.json()).pedido.status_pagamento, "CONFIRMADO");
  const preparoComPagamento = await requisitar(api, `/api/pedidos/${pixId}/status`, {
    method: "PATCH", token: tokenAtendente, body: { status: "PRONTO" },
  });
  assert.equal(preparoComPagamento.status, 200);

  const fluxoId = await criarPedido(conn, "PED-INT-1");
  for (const status of ["EM_PREPARO", "PRONTO", "ENTREGUE"]) {
    const resposta = await requisitar(api, `/api/pedidos/${fluxoId}/status`, {
      method: "PATCH", token: tokenAtendente, body: { status },
    });
    assert.equal(resposta.status, 200);
    assert.equal((await resposta.json()).pedido.status, status);
  }
  const entregue = await conn.query("SELECT status,entregue_em FROM pedidos WHERE id=$1", [fluxoId]);
  assert.equal(entregue.rows[0].status, "ENTREGUE");
  assert.ok(entregue.rows[0].entregue_em);

  const historico = await requisitar(api, "/api/pedidos/historico?busca=Atendente&status=ENTREGUE&pagina=1&limite=20", {
    token: tokenAtendente,
  });
  assert.equal(historico.status, 200);
  const corpoHistorico = await historico.json();
  assert.equal(corpoHistorico.paginacao.total, 1);
  assert.equal(corpoHistorico.pedidos[0].numero, "PED-INT-1");

  const canceladoId = await criarPedido(conn, "PED-INT-2", "CANCELADO");
  const reaberturaAtendente = await requisitar(api, `/api/pedidos/${canceladoId}/status`, {
    method: "PATCH", token: tokenAtendente, body: { status: "RECEBIDO" },
  });
  assert.equal(reaberturaAtendente.status, 400);
  const reaberturaAdmin = await requisitar(api, `/api/pedidos/${canceladoId}/status`, {
    method: "PATCH", token: tokenAdmin, body: { status: "RECEBIDO" },
  });
  assert.equal(reaberturaAdmin.status, 200);

  await conn.query(`
    CREATE FUNCTION falhar_auditoria_status() RETURNS trigger AS $$
    BEGIN
      IF NEW.acao = 'PEDIDO_STATUS_ALTERADO' THEN
        RAISE EXCEPTION 'falha de auditoria simulada';
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
    CREATE TRIGGER trg_falhar_auditoria_status
      BEFORE INSERT ON logs_auditoria
      FOR EACH ROW EXECUTE FUNCTION falhar_auditoria_status();
  `);
  const rollbackId = await criarPedido(conn, "PED-INT-3");
  const falha = await requisitar(api, `/api/pedidos/${rollbackId}/status`, {
    method: "PATCH", token: tokenAdmin, body: { status: "EM_PREPARO" },
  });
  assert.equal(falha.status, 500);
  const aposFalha = await conn.query("SELECT status FROM pedidos WHERE id=$1", [rollbackId]);
  assert.equal(aposFalha.rows[0].status, "RECEBIDO");
});
