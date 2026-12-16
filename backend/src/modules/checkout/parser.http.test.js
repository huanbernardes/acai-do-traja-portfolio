const test = require("node:test");
const assert = require("node:assert/strict");
const { gzipSync } = require("node:zlib");
const app = require("../../app");

test("checkout rejeita JSON comprimido e continua aceitando JSON sem compressão", async (t) => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const url = `http://127.0.0.1:${server.address().port}/api/checkout`;
  const comprimida = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Content-Encoding": "gzip" },
    body: gzipSync("{}"),
  });
  assert.equal(comprimida.status, 415);
  assert.equal((await comprimida.json()).error.code, "CODIFICACAO_NAO_SUPORTADA");

  const comum = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
  });
  assert.equal(comum.status, 400);
  assert.match((await comum.json()).error.message, /Informe nome/);
});
