const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { criarLimitadores, chaveAutenticada, PERFIS } = require("./rateLimiters");

async function requisitar(url, quantidade, headers) {
  let resposta;
  for (let indice = 0; indice < quantidade; indice += 1) {
    resposta = await fetch(url, { headers });
  }
  return resposta;
}

test("perfis possuem janelas, limites e chaves definidos", () => {
  assert.deepEqual(PERFIS, {
    publico: { windowMs: 60_000, limit: 60 },
    autenticado: { windowMs: 60_000, limit: 120 },
    criacaoPedido: { windowMs: 60_000, limit: 30 },
    login: { windowMs: 900_000, limit: 10 },
  });
  assert.equal(chaveAutenticada({ usuario: { id: 7 }, ip: "127.0.0.1" }), "usuario:7");
  assert.equal(chaveAutenticada({ ip: "127.0.0.1" }), "ip:127.0.0.1");
});

test("cada perfil limita sua própria rota e o autenticado separa usuários", async (t) => {
  const limitadores = criarLimitadores();
  const app = express();
  app.get("/publico", limitadores.publico, (_req, res) => res.sendStatus(204));
  app.get("/pedido", limitadores.criacaoPedido, (_req, res) => res.sendStatus(204));
  app.get("/login", limitadores.login, (_req, res) => res.sendStatus(204));
  app.get("/interno", (req, _res, next) => {
    req.usuario = { id: Number(req.get("x-user")) };
    next();
  }, limitadores.autenticado, (_req, res) => res.sendStatus(204));

  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}`;

  assert.equal((await requisitar(`${base}/publico`, 60)).status, 204);
  assert.equal((await requisitar(`${base}/publico`, 1)).status, 429);
  assert.equal((await requisitar(`${base}/pedido`, 30)).status, 204);
  assert.equal((await requisitar(`${base}/pedido`, 1)).status, 429);
  assert.equal((await requisitar(`${base}/login`, 10)).status, 204);
  assert.equal((await requisitar(`${base}/login`, 1)).status, 429);
  assert.equal((await requisitar(`${base}/interno`, 120, { "x-user": "1" })).status, 204);
  assert.equal((await requisitar(`${base}/interno`, 1, { "x-user": "1" })).status, 429);
  assert.equal((await requisitar(`${base}/interno`, 1, { "x-user": "2" })).status, 204);
});
