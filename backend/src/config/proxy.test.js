const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { configurarProxy } = require("./proxy");
const { criarLimitadores } = require("../middlewares/rateLimiters");

async function iniciar(t, env) {
  const app = express();
  configurarProxy(app, env);
  app.get("/ip", (_req, res) => res.json({ ip: _req.ip }));
  app.get("/limitado", criarLimitadores().publico, (_req, res) => res.sendStatus(204));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${server.address().port}`;
}

test("Render público identifica visitante sem depender da quantidade de proxies", async (t) => {
  const base = await iniciar(t, { RENDER: "true", RENDER_SERVICE_TYPE: "web" });
  for (const forwarded of ["198.18.0.1, 10.0.0.2, 10.0.0.3", "192.0.2.17, 198.18.0.1, 10.0.0.2, 10.0.0.3"]) {
    const res = await fetch(`${base}/ip`, { headers: { "CF-Connecting-IP": "198.18.0.1", "X-Forwarded-For": forwarded } });
    assert.equal((await res.json()).ip, "198.18.0.1");
  }
});

test("alterar XFF não renova o limite e visitantes distintos possuem contadores próprios", async (t) => {
  const base = await iniciar(t, { RENDER: "true", RENDER_SERVICE_TYPE: "web" });
  for (let n = 1; n <= 60; n += 1) {
    const res = await fetch(`${base}/limitado`, { headers: { "CF-Connecting-IP": "198.18.0.1", "X-Forwarded-For": `192.0.2.${n}` } });
    assert.equal(res.status, 204);
  }
  const bloqueada = await fetch(`${base}/limitado`, { headers: { "CF-Connecting-IP": "198.18.0.1", "X-Forwarded-For": "203.0.113.99" } });
  assert.equal(bloqueada.status, 429);
  const outroVisitante = await fetch(`${base}/limitado`, { headers: { "CF-Connecting-IP": "198.18.0.2", "X-Forwarded-For": "203.0.113.99" } });
  assert.equal(outroVisitante.status, 204);
});

test("ambiente local e serviço privado ignoram cabeçalhos de IP", async (t) => {
  for (const env of [{}, { RENDER: "false", RENDER_SERVICE_TYPE: "web" }, { RENDER: "true", RENDER_SERVICE_TYPE: "pserv" }]) {
    const base = await iniciar(t, env);
    const res = await fetch(`${base}/ip`, { headers: { "CF-Connecting-IP": "198.18.0.1", "X-Forwarded-For": "192.0.2.17" } });
    assert.equal((await res.json()).ip, "127.0.0.1");
  }
});

test("cabeçalho ausente ou inválido usa socket; visitante IPv6 é aceito", async (t) => {
  const base = await iniciar(t, { RENDER: "true", RENDER_SERVICE_TYPE: "web" });
  for (const cf of [null, "inválido", "198.18.0.1, 198.18.0.2", "198.18.0.1:443"]) {
    const headers = { "X-Forwarded-For": "192.0.2.17", "True-Client-IP": "192.0.2.17", "X-Real-IP": "192.0.2.17" };
    if (cf !== null) headers["CF-Connecting-IP"] = cf;
    const res = await fetch(`${base}/ip`, { headers });
    assert.equal((await res.json()).ip, "127.0.0.1");
  }
  const ipv6 = await fetch(`${base}/ip`, { headers: { "CF-Connecting-IP": "2001:db8::1234", "X-Forwarded-For": "192.0.2.17" } });
  assert.equal((await ipv6.json()).ip, "2001:db8::1234");
});
