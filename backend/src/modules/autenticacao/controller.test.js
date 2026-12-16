const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { pool } = require("../../config/db");
const { alterarSenha, login } = require("./controller");

function resposta() {
  return {
    body: null,
    json(body) { this.body = body; return this; },
  };
}

test("login válido retorna usuário público e registra auditoria sem credenciais", async (t) => {
  const segredoAnterior = process.env.AUTH_JWT_SECRET;
  process.env.AUTH_JWT_SECRET = "0123456789abcdef0123456789abcdef";
  t.after(() => { process.env.AUTH_JWT_SECRET = segredoAnterior; });
  const chamadas = [];
  t.mock.method(pool, "query", async (sql, valores = []) => {
    chamadas.push({ sql, valores });
    if (sql.startsWith("SELECT")) {
      return { rows: [{ id: 3, nome: "Ana", email: "ana@example.com", senha_hash: "hash", role: "atendente", ativo: true }] };
    }
    return { rows: [] };
  });
  t.mock.method(bcrypt, "compare", async () => true);
  const res = resposta();
  let erro;
  await login({ body: { email: "ana@example.com", senha: "senha-secreta" } }, res, (err) => { erro = err; });

  assert.equal(erro, undefined);
  assert.equal(typeof res.body.token, "string");
  assert.deepEqual(res.body.usuario, { id: 3, nome: "Ana", email: "ana@example.com", role: "atendente", ativo: true, troca_senha_obrigatoria: false });
  assert.equal(Object.hasOwn(res.body.usuario, "senha_hash"), false);
  const log = chamadas.find((chamada) => chamada.sql.includes("INSERT INTO logs_auditoria"));
  assert.deepEqual(log.valores, [3, "LOGIN", "usuarios", 3, null, null]);
  assert.doesNotMatch(log.valores.join(" "), /senha-secreta|hash/);
});

test("login inexistente registra falha sem e-mail nem senha", async (t) => {
  const chamadas = [];
  const comparacoes = [];
  t.mock.method(pool, "query", async (sql, valores = []) => {
    chamadas.push({ sql, valores });
    return { rows: [] };
  });
  t.mock.method(bcrypt, "compare", async (senha, hash) => {
    comparacoes.push({ senha, hash });
    return false;
  });
  let erro;
  await login({ body: { email: "inexistente@example.com", senha: "senha-secreta" } }, resposta(), (err) => { erro = err; });
  assert.equal(erro.statusCode, 401);
  assert.equal(comparacoes.length, 1);
  assert.equal(comparacoes[0].senha, "senha-secreta");
  assert.match(comparacoes[0].hash, /^\$2b\$12\$/);
  const log = chamadas.find((chamada) => chamada.sql.includes("INSERT INTO logs_auditoria"));
  assert.deepEqual(log.valores, [null, "LOGIN_FALHA", "usuarios", null, null, null]);
  assert.doesNotMatch(log.valores.join(" "), /inexistente@example\.com|senha-secreta/);
});

test("senha incorreta, e-mail inexistente, conta sem hash e inativa têm resposta equivalente", async (t) => {
  const usuarios = new Map([
    ["senha-incorreta@example.com", { id: 1, senha_hash: "hash-incorreto", ativo: true }],
    ["sem-hash@example.com", { id: 2, senha_hash: null, ativo: true }],
    ["inativa@example.com", { id: 3, senha_hash: "hash-valido", ativo: false }],
  ]);
  let auditorias = 0;
  const hashesComparados = [];
  t.mock.method(pool, "query", async (sql, valores = []) => {
    if (sql.startsWith("SELECT")) return { rows: usuarios.has(valores[0]) ? [usuarios.get(valores[0])] : [] };
    if (sql.includes("INSERT INTO logs_auditoria")) auditorias += 1;
    return { rows: [] };
  });
  t.mock.method(bcrypt, "compare", async (_senha, hash) => {
    hashesComparados.push(hash);
    return hash === "hash-valido";
  });

  const respostas = [];
  for (const email of [
    "senha-incorreta@example.com",
    "inexistente@example.com",
    "sem-hash@example.com",
    "inativa@example.com",
  ]) {
    let erro;
    await login({ body: { email, senha: "senha-secreta" } }, resposta(), (err) => { erro = err; });
    respostas.push({ statusCode: erro.statusCode, code: erro.code, message: erro.message });
  }

  assert.equal(new Set(respostas.map(JSON.stringify)).size, 1);
  assert.deepEqual(respostas[0], {
    statusCode: 401,
    code: "NAO_AUTENTICADO",
    message: "E-mail ou senha inválidos.",
  });
  assert.equal(auditorias, 4);
  assert.equal(hashesComparados.length, 4);
  assert.deepEqual(hashesComparados.filter((hash) => hash.startsWith("$2b$12$")), [
    hashesComparados[1],
    hashesComparados[2],
  ]);
});

test("login rejeita e-mail inválido ou extenso e senha fora do limite antes da consulta", async (t) => {
  let consultas = 0;
  t.mock.method(pool, "query", async () => { consultas += 1; return { rows: [] }; });
  const casos = [
    { email: "sem-arroba", senha: "12345678" },
    { email: `${"a".repeat(149)}@example.com`, senha: "12345678" },
    { email: "ana@example.com", senha: "1234567" },
    { email: "ana@example.com", senha: "a".repeat(73) },
  ];

  for (const body of casos) {
    let erro;
    await login({ body }, resposta(), (err) => { erro = err; });
    assert.deepEqual(
      { statusCode: erro.statusCode, code: erro.code, message: erro.message },
      { statusCode: 401, code: "NAO_AUTENTICADO", message: "E-mail ou senha inválidos." },
    );
  }
  assert.equal(consultas, 0);
});

test("troca de senha valida a atual, grava hash e auditoria na mesma transação", async (t) => {
  const chamadas = [];
  const conn = {
    async query(sql, valores = []) {
      chamadas.push({ sql, valores });
      if (sql.startsWith("SELECT senha_hash")) return { rows: [{ senha_hash: "hash-atual" }] };
      return { rows: [] };
    },
    release() { chamadas.push({ sql: "RELEASE", valores: [] }); },
  };
  t.mock.method(pool, "connect", async () => conn);
  t.mock.method(bcrypt, "compare", async (senha, hash) => senha === "senha-atual" && hash === "hash-atual");
  t.mock.method(bcrypt, "hash", async () => "hash-novo");
  const res = { statusCode: null, finalizado: false, status(codigo) { this.statusCode = codigo; return this; }, end() { this.finalizado = true; return this; } };
  let erro;

  await alterarSenha(
    { usuario: { id: 7 }, body: { senha_atual: "senha-atual", nova_senha: "senha-nova-segura" } },
    res,
    (err) => { erro = err; },
  );

  assert.equal(erro, undefined);
  assert.equal(res.statusCode, 204);
  assert.equal(res.finalizado, true);
  assert.deepEqual(chamadas.map((item) => item.sql), [
    "BEGIN",
    "SELECT senha_hash FROM usuarios WHERE id = $1 AND ativo = TRUE FOR UPDATE",
    "UPDATE usuarios SET senha_hash = $1, troca_senha_obrigatoria = FALSE WHERE id = $2",
    chamadas[3].sql,
    "COMMIT",
    "RELEASE",
  ]);
  assert.match(chamadas[3].sql, /INSERT INTO logs_auditoria/);
  assert.deepEqual(chamadas[2].valores, ["hash-novo", 7]);
  assert.deepEqual(chamadas[3].valores, [7, "ALTERAR_SENHA", "usuarios", 7, null, null]);
});

test("troca de senha rejeita senha atual incorreta e desfaz a transação", async (t) => {
  const chamadas = [];
  const conn = {
    async query(sql) {
      chamadas.push(sql);
      if (sql.startsWith("SELECT senha_hash")) return { rows: [{ senha_hash: "hash-atual" }] };
      return { rows: [] };
    },
    release() { chamadas.push("RELEASE"); },
  };
  t.mock.method(pool, "connect", async () => conn);
  t.mock.method(bcrypt, "compare", async () => false);
  let erro;
  await alterarSenha(
    { usuario: { id: 7 }, body: { senha_atual: "senha-errada", nova_senha: "senha-nova-segura" } },
    resposta(),
    (err) => { erro = err; },
  );
  assert.equal(erro.statusCode, 401);
  assert.deepEqual(chamadas, [
    "BEGIN",
    "SELECT senha_hash FROM usuarios WHERE id = $1 AND ativo = TRUE FOR UPDATE",
    "ROLLBACK",
    "RELEASE",
  ]);
});
