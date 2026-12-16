const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { errorHandler } = require("./errorHandler");

async function iniciar(app, t) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${server.address().port}`;
}

test("HTTP retorna erro controlado para JSON inválido e payload acima de 50 KB", async (t) => {
  const app = express();
  app.use(express.json({ limit: "50kb" }));
  app.post("/eco", (req, res) => res.json(req.body));
  app.use(errorHandler);
  const base = await iniciar(app, t);

  const jsonInvalido = await fetch(`${base}/eco`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: '{"nome":',
  });
  assert.equal(jsonInvalido.status, 400);
  assert.deepEqual(await jsonInvalido.json(), {
    error: { code: "JSON_INVALIDO", message: "O corpo da requisição contém JSON inválido." },
  });

  const excessivo = await fetch(`${base}/eco`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ texto: "x".repeat(51 * 1024) }),
  });
  assert.equal(excessivo.status, 413);
  assert.deepEqual(await excessivo.json(), {
    error: { code: "PAYLOAD_MUITO_GRANDE", message: "O corpo da requisição excede o limite permitido." },
  });
});

test("HTTP de produção oculta mensagem e stack de erro inesperado", async (t) => {
  const ambienteAnterior = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  t.after(() => { process.env.NODE_ENV = ambienteAnterior; });
  t.mock.method(console, "error", () => {});

  const app = express();
  app.get("/falha", () => { throw new Error("segredo-interno-do-banco"); });
  app.use(errorHandler);
  const base = await iniciar(app, t);
  const resposta = await fetch(`${base}/falha`);
  const corpo = await resposta.json();

  assert.equal(resposta.status, 500);
  assert.deepEqual(corpo, {
    error: { code: "ERRO_INTERNO", message: "Ocorreu um erro interno. Tente novamente." },
  });
  assert.doesNotMatch(JSON.stringify(corpo), /segredo-interno-do-banco|stack/i);
});

test("HTTP traduz constraints previsíveis do PostgreSQL sem vazar detalhes", async (t) => {
  t.mock.method(console, "error", () => {});
  const app = express();
  app.get("/unico", () => { throw Object.assign(new Error("duplicate"), { code: "23505", constraint: "usuarios_email_key", detail: "e-mail secreto" }); });
  app.get("/tamanho", () => { throw Object.assign(new Error("too long"), { code: "22001", column: "nome" }); });
  app.use(errorHandler);
  const base = await iniciar(app, t);

  const unico = await fetch(`${base}/unico`);
  assert.equal(unico.status, 409);
  assert.deepEqual(await unico.json(), {
    error: { code: "CONFLITO", message: "Já existe um registro com esses dados." },
  });
  const tamanho = await fetch(`${base}/tamanho`);
  assert.equal(tamanho.status, 400);
  assert.deepEqual(await tamanho.json(), {
    error: { code: "REQUISICAO_INVALIDA", message: "Os dados informados violam uma restrição de cadastro." },
  });
});
