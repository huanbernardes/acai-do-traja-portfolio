const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const logger = require("../utils/logger");
const { requestContext } = require("./requestContext");
const { errorHandler } = require("./errorHandler");

async function iniciar(app, t) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${server.address().port}`;
}

test("propaga ID seguro e registra somente metadados mínimos da requisição", async (t) => {
  const registros = [];
  t.mock.method(logger, "info", (evento, campos) => registros.push({ evento, campos }));
  const app = express();
  app.use(requestContext);
  app.get("/teste", (req, res) => res.json({ requestId: req.requestId }));
  const base = await iniciar(app, t);

  const resposta = await fetch(`${base}/teste?segredo=nao-deve-ir-ao-log`, {
    headers: { "X-Request-Id": "cliente-123", Authorization: "Bearer segredo" },
  });
  const corpo = await resposta.json();
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(resposta.headers.get("x-request-id"), "cliente-123");
  assert.equal(corpo.requestId, "cliente-123");
  assert.equal(registros.length, 1);
  assert.deepEqual(
    { ...registros[0], campos: { ...registros[0].campos, durationMs: 0 } },
    {
      evento: "http_request_completed",
      campos: {
        requestId: "cliente-123",
        method: "GET",
        path: "/teste",
        statusCode: 200,
        durationMs: 0,
      },
    },
  );
  assert.doesNotMatch(JSON.stringify(registros), /segredo|Authorization|query/i);
});

test("substitui ID externo inválido por UUID", async (t) => {
  t.mock.method(logger, "info", () => {});
  const app = express();
  app.use(requestContext);
  app.get("/teste", (req, res) => res.status(204).end());
  const base = await iniciar(app, t);
  const resposta = await fetch(`${base}/teste`, { headers: { "X-Request-Id": "id com espaços" } });

  assert.match(resposta.headers.get("x-request-id"), /^[0-9a-f-]{36}$/);
});

test("logs de sucesso e erro ocultam o código de acompanhamento", async (t) => {
  const registros = [];
  t.mock.method(logger, "info", (_evento, campos) => registros.push(campos));
  t.mock.method(logger, "error", (_evento, campos) => registros.push(campos));
  const app = express();
  const router = express.Router();
  app.use(requestContext);
  router.get("/:codigo", (req, res) => {
    if (req.query.falha) throw new Error(`Falha interna: ${req.params.codigo}`);
    res.status(204).end();
  });
  app.use("/api/acompanhamento", router);
  app.use(errorHandler);
  const base = await iniciar(app, t);
  const codigo = "62569815-747b-4bad-88d9-aa66a92ff12e";

  assert.equal((await fetch(`${base}/api/acompanhamento/${codigo}`)).status, 204);
  assert.equal((await fetch(`${base}/API/ACOMPANHAMENTO/${codigo}?falha=1`)).status, 500);
  assert.deepEqual(registros.map(({ path }) => path), Array(3).fill("/api/acompanhamento/:codigo"));
  assert.ok(!JSON.stringify(registros).includes(codigo));
});
