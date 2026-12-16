const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { pool } = require("../../config/db");
const { criar, atualizar } = require("./controller");

function resposta() {
  return {
    statusCode: 200,
    body: null,
    status(codigo) { this.statusCode = codigo; return this; },
    json(body) { this.body = body; return this; },
  };
}

test("criação de usuário audita somente campos permitidos na mesma transação", async (t) => {
  const chamadas = [];
  const conn = {
    async query(sql, valores = []) {
      chamadas.push({ sql, valores });
      if (sql.startsWith("SELECT id FROM usuarios")) return { rows: [] };
      if (sql.includes("INSERT INTO usuarios")) {
        return { rows: [{ id: 8, nome: "Ana", email: "ana@example.com", role: "atendente", ativo: true }] };
      }
      return { rows: [] };
    },
    release() { chamadas.push({ sql: "RELEASE", valores: [] }); },
  };
  t.mock.method(pool, "connect", async () => conn);
  t.mock.method(bcrypt, "hash", async () => "hash-secreto");
  const res = resposta();
  let erro;
  await criar({
    body: { nome: "Ana", email: "ana@example.com", senha: "senha-secreta", role: "atendente" },
    usuario: { id: 1 },
  }, res, (err) => { erro = err; });

  assert.equal(erro, undefined);
  assert.equal(res.statusCode, 201);
  assert.match(chamadas.find((chamada) => chamada.sql.includes("INSERT INTO usuarios")).sql, /troca_senha_obrigatoria/);
  const log = chamadas.find((chamada) => chamada.sql.includes("INSERT INTO logs_auditoria"));
  assert.deepEqual(JSON.parse(log.valores[5]), { nome: "Ana", role: "atendente", ativo: true });
  assert.doesNotMatch(log.valores.join(" "), /senha-secreta|hash-secreto|ana@example\.com/);
  assert.deepEqual(chamadas.slice(-2).map((chamada) => chamada.sql), ["COMMIT", "RELEASE"]);
});

test("edição de papel e disponibilidade registra antes/depois", async (t) => {
  const chamadas = [];
  const conn = {
    async query(sql, valores = []) {
      chamadas.push({ sql, valores });
      if (sql.includes("SELECT id, nome, email, role, ativo")) {
        return { rows: [{ id: 8, nome: "Ana", email: "ana@example.com", role: "atendente", ativo: true }] };
      }
      if (sql.includes("UPDATE usuarios")) {
        return { rows: [{ id: 8, nome: valores[0], email: valores[1], role: valores[2], ativo: valores[3] }] };
      }
      return { rows: [] };
    },
    release() { chamadas.push({ sql: "RELEASE", valores: [] }); },
  };
  t.mock.method(pool, "connect", async () => conn);
  const res = resposta();
  let erro;
  await atualizar({
    params: { id: "8" },
    body: { role: "administrador", ativo: false },
    usuario: { id: 1 },
  }, res, (err) => { erro = err; });
  assert.equal(erro, undefined);
  const log = chamadas.find((chamada) => chamada.sql.includes("INSERT INTO logs_auditoria"));
  assert.deepEqual(JSON.parse(log.valores[4]), { nome: "Ana", role: "atendente", ativo: true });
  assert.deepEqual(JSON.parse(log.valores[5]), { nome: "Ana", role: "administrador", ativo: false });
});

test("falha de auditoria desfaz criação de usuário", async (t) => {
  const chamadas = [];
  const conn = {
    async query(sql) {
      chamadas.push(sql);
      if (sql.startsWith("SELECT id FROM usuarios")) return { rows: [] };
      if (sql.includes("INSERT INTO usuarios")) {
        return { rows: [{ id: 8, nome: "Ana", email: "ana@example.com", role: "atendente", ativo: true }] };
      }
      if (sql.includes("INSERT INTO logs_auditoria")) throw new Error("Falha simulada");
      return { rows: [] };
    },
    release() { chamadas.push("RELEASE"); },
  };
  t.mock.method(pool, "connect", async () => conn);
  t.mock.method(bcrypt, "hash", async () => "hash-secreto");
  let erro;
  await criar({
    body: { nome: "Ana", email: "ana@example.com", senha: "senha-secreta", role: "atendente" },
    usuario: { id: 1 },
  }, resposta(), (err) => { erro = err; });
  assert.match(erro.message, /Falha simulada/);
  assert.equal(chamadas.includes("COMMIT"), false);
  assert.deepEqual(chamadas.slice(-2), ["ROLLBACK", "RELEASE"]);
});

test("administrador não pode desativar nem rebaixar a própria conta", async (t) => {
  let conexoes = 0;
  t.mock.method(pool, "connect", async () => { conexoes += 1; throw new Error("não deveria conectar"); });

  for (const body of [{ ativo: false }, { role: "atendente" }]) {
    let erro;
    await atualizar({
      params: { id: "7" },
      body,
      usuario: { id: 7, role: "administrador" },
    }, resposta(), (err) => { erro = err; });
    assert.equal(erro.statusCode, 400);
    assert.match(erro.message, /própria conta/);
  }
  assert.equal(conexoes, 0);
});

test("criação de usuário rejeita nome, e-mail e senha fora dos limites antes do hash", async (t) => {
  let hashes = 0;
  let conexoes = 0;
  t.mock.method(bcrypt, "hash", async () => { hashes += 1; return "hash"; });
  t.mock.method(pool, "connect", async () => { conexoes += 1; throw new Error("não deveria conectar"); });
  const casos = [
    { nome: "n".repeat(121), email: "ana@example.com", senha: "12345678", role: "atendente" },
    { nome: "Ana", email: `${"a".repeat(149)}@example.com`, senha: "12345678", role: "atendente" },
    { nome: "Ana", email: "ana@example.com", senha: "1234567", role: "atendente" },
    { nome: "Ana", email: "ana@example.com", senha: "á".repeat(37), role: "atendente" },
  ];

  for (const body of casos) {
    let erro;
    await criar({ body, usuario: { id: 1 } }, resposta(), (err) => { erro = err; });
    assert.equal(erro.statusCode, 400);
  }
  assert.equal(hashes, 0);
  assert.equal(conexoes, 0);
});
