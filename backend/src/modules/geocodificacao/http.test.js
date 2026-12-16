const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const { errorHandler } = require("../../middlewares/errorHandler");

async function ambiente(t, responder) {
  const provedor = http.createServer(responder).listen(0, "127.0.0.1");
  await new Promise((resolve) => provedor.once("listening", resolve));
  const anterior = process.env.GEOCODING_URL;
  process.env.GEOCODING_URL = `http://127.0.0.1:${provedor.address().port}/reverse`;
  delete require.cache[require.resolve("./routes")];
  const app = express();
  app.use("/api/geocodificacao", require("./routes"));
  app.use(errorHandler);
  const api = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => api.once("listening", resolve));
  t.after(() => {
    for (const servidor of [api, provedor]) { servidor.closeAllConnections(); servidor.close(); }
    if (anterior === undefined) delete process.env.GEOCODING_URL;
    else process.env.GEOCODING_URL = anterior;
  });
  return (latitude) => fetch(`http://127.0.0.1:${api.address().port}/api/geocodificacao/reversa?latitude=${latitude}&longitude=-34.9`);
}

test("endereço recusa novas coordenadas enquanto o provedor está ocupado", async (t) => {
  let avisar;
  const recebeu = new Promise((resolve) => { avisar = resolve; });
  let liberar;
  const consultar = await ambiente(t, (req, res) => {
    liberar = () => res.end(JSON.stringify({ address: { road: "Rua Fictícia" } }));
    avisar();
    if (req.url.includes("lat=-8.02")) liberar();
  });
  const primeira = consultar(-8.01);
  await recebeu;
  const segunda = consultar(-8.02);
  setTimeout(() => liberar(), 100);
  assert.equal((await primeira).status, 200);
  const resposta = await segunda;
  assert.equal(resposta.status, 429);
  assert.match((await resposta.json()).error.message, /manualmente/);
});

test("cache de endereço reutiliza respostas e descarta entradas além de 256 coordenadas", async (t) => {
  let agora = Date.now();
  t.mock.method(Date, "now", () => agora);
  let consultas = 0;
  const consultar = await ambiente(t, (req, res) => {
    res.end(JSON.stringify({ address: { road: `Rua ${++consultas}` } }));
  });
  assert.equal((await (await consultar(0)).json()).endereco, "Rua 1");
  assert.equal((await (await consultar(0)).json()).endereco, "Rua 1");
  for (let i = 1; i <= 256; i++) {
    agora += 1001;
    assert.equal((await consultar(i / 100)).status, 200);
  }
  agora += 1001;
  assert.equal((await (await consultar(0)).json()).endereco, "Rua 258");
  agora += 24 * 60 * 60 * 1000 + 1;
  assert.equal((await (await consultar(0)).json()).endereco, "Rua 259");
});
