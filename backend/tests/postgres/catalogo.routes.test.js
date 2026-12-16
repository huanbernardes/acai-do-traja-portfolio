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

test("rotas administrativas do catálogo aplicam RBAC, persistem relações e revertem falha de auditoria", async (t) => {
  const schema = `teste_catalogo_${process.pid}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const conn = cliente();
  await conn.connect();
  await conn.query(`CREATE SCHEMA ${schema}`);
  await conn.query(`SET search_path TO ${schema}`);
  await migrar(conn);

  const hash = await bcrypt.hash("senha-segura", 4);
  const usuarios = await conn.query(`
    INSERT INTO usuarios(nome,email,senha_hash,role) VALUES
      ('Administradora','admin.catalogo@teste.local',$1,'administrador'),
      ('Atendente','atendente.catalogo@teste.local',$1,'atendente')
    RETURNING id,email,role
  `, [hash]);
  const administrador = usuarios.rows.find((usuario) => usuario.role === "administrador");
  const atendente = usuarios.rows.find((usuario) => usuario.role === "atendente");
  const categoria = (await conn.query("INSERT INTO categorias(nome) VALUES('Adicionais de teste') RETURNING id")).rows[0];
  const api = await iniciarApi(schema);

  t.after(async () => {
    await encerrarApi(api);
    await conn.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await conn.end();
  });

  const tokenAdmin = await login(api, administrador.email);
  const tokenAtendente = await login(api, atendente.email);

  assert.equal((await requisitar(api, "/api/admin/catalogo/produtos")).status, 401);
  assert.equal((await requisitar(api, "/api/admin/catalogo/produtos", { token: tokenAtendente })).status, 403);

  const criarBrownie = await requisitar(api, "/api/admin/catalogo/produtos", {
    method: "POST",
    token: tokenAdmin,
    body: { nome: "Brownie integração", tipo: "BROWNIE", descricao: "Sabor de teste", preco: 8.5 },
  });
  assert.equal(criarBrownie.status, 201);
  const brownie = (await criarBrownie.json()).produto;

  const estruturaBrownie = await conn.query(`
    SELECT p.nome,p.tipo,t.nome AS tamanho,t.preco,
           r.max_frutas,r.max_caldas,r.max_acompanhamentos
    FROM produtos p
    JOIN tamanhos t ON t.produto_id=p.id
    JOIN regras_tamanho r ON r.tamanho_id=t.id
    WHERE p.id=$1
  `, [brownie.id]);
  assert.deepEqual(estruturaBrownie.rows[0], {
    nome: "Brownie integração",
    tipo: "BROWNIE",
    tamanho: "Unidade",
    preco: "8.50",
    max_frutas: 0,
    max_caldas: 0,
    max_acompanhamentos: 0,
  });

  const criarAcai = await requisitar(api, "/api/admin/catalogo/produtos", {
    method: "POST", token: tokenAdmin, body: { nome: "Açaí integração", tipo: "ACAI_TIGELA" },
  });
  assert.equal(criarAcai.status, 201);
  const acai = (await criarAcai.json()).produto;
  const criarTamanho = await requisitar(api, "/api/admin/catalogo/tamanhos", {
    method: "POST",
    token: tokenAdmin,
    body: {
      produto_id: acai.id,
      nome: "Teste",
      preco: 12,
      regras: { max_frutas: 1, max_caldas: 1, max_acompanhamentos: 2 },
    },
  });
  assert.equal(criarTamanho.status, 201);
  const tamanho = (await criarTamanho.json()).tamanho;
  assert.deepEqual(tamanho.regras, { max_frutas: 1, max_caldas: 1, max_acompanhamentos: 2 });

  const criarOpcao = await requisitar(api, "/api/admin/catalogo/opcoes", {
    method: "POST",
    token: tokenAdmin,
    body: { categoria_id: categoria.id, tipo: "ADICIONAL", nome: "Extra integração", preco_adicional: 2.5 },
  });
  assert.equal(criarOpcao.status, 201);
  const opcao = (await criarOpcao.json()).opcao;

  assert.equal((await requisitar(api, `/api/admin/catalogo/produtos/${brownie.id}`, {
    method: "PATCH", token: tokenAdmin, body: { ativo: false },
  })).status, 200);
  assert.equal((await requisitar(api, `/api/admin/catalogo/tamanhos/${tamanho.id}`, {
    method: "PATCH", token: tokenAdmin, body: { preco: 13 },
  })).status, 200);
  assert.equal((await requisitar(api, `/api/admin/catalogo/opcoes/${opcao.id}`, {
    method: "PATCH", token: tokenAdmin, body: { preco_adicional: 3 },
  })).status, 200);

  const acoes = (await conn.query("SELECT acao FROM logs_auditoria ORDER BY id")).rows.map((linha) => linha.acao);
  for (const acao of ["PRODUTO_CRIADO", "TAMANHO_CRIADO", "OPCAO_CRIADA", "PRODUTO_ALTERADO", "TAMANHO_ALTERADO", "OPCAO_ALTERADA"]) {
    assert.ok(acoes.includes(acao), `ação ${acao} deveria ter sido auditada`);
  }

  await conn.query(`
    CREATE FUNCTION falhar_auditoria_catalogo() RETURNS trigger AS $$
    BEGIN
      IF NEW.acao = 'PRODUTO_CRIADO' THEN
        RAISE EXCEPTION 'falha de auditoria simulada';
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
    CREATE TRIGGER trg_falhar_auditoria_catalogo
      BEFORE INSERT ON logs_auditoria
      FOR EACH ROW EXECUTE FUNCTION falhar_auditoria_catalogo();
  `);
  const falha = await requisitar(api, "/api/admin/catalogo/produtos", {
    method: "POST", token: tokenAdmin, body: { nome: "Produto deve reverter", tipo: "BEBIDA", preco: 4 },
  });
  assert.equal(falha.status, 500);
  assert.equal((await conn.query("SELECT COUNT(*)::int AS total FROM produtos WHERE nome='Produto deve reverter'")).rows[0].total, 0);
});
