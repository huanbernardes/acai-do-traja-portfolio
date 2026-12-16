const test = require("node:test");
const assert = require("node:assert/strict");
const { criarOrigensPermitidas, criarCorsOptions } = require("./security");

test("CORS aceita localhost somente fora de produção", () => {
  const desenvolvimento = criarOrigensPermitidas({
    NODE_ENV: "development",
    FRONTEND_URL: "https://homologacao.example.com",
    CORS_ALLOWED_ORIGINS: "https://preview.example.com,http://127.0.0.1:4173",
  });
  assert.deepEqual(desenvolvimento, [
    "https://homologacao.example.com",
    "https://preview.example.com",
    "http://127.0.0.1:4173",
    "http://localhost:5173",
  ]);

  const producao = criarOrigensPermitidas({
    NODE_ENV: "production",
    FRONTEND_URL: "https://acai.example.com",
    CORS_ALLOWED_ORIGINS: "https://admin.example.com,http://localhost:5173,http://127.0.0.1:4173,http://[::1]:5173",
  });
  assert.deepEqual(producao, ["https://acai.example.com", "https://admin.example.com"]);
});

test("CORS permite origem configurada e chamada sem Origin, mas bloqueia desconhecida", () => {
  const options = criarCorsOptions({ NODE_ENV: "production", FRONTEND_URL: "https://acai.example.com" });
  const verificar = (origem) => new Promise((resolve) => options.origin(origem, (erro, permitido) => resolve({ erro, permitido })));

  return Promise.all([
    verificar("https://acai.example.com"),
    verificar(undefined),
    verificar("https://malicioso.example.com"),
  ]).then(([permitida, semOrigem, bloqueada]) => {
    assert.deepEqual(permitida, { erro: null, permitido: true });
    assert.deepEqual(semOrigem, { erro: null, permitido: true });
    assert.match(bloqueada.erro.message, /não permitida/);
    assert.equal(bloqueada.erro.statusCode, 403);
    assert.equal(bloqueada.erro.code, "SEM_PERMISSAO");
    assert.equal(bloqueada.permitido, undefined);
  });
});
