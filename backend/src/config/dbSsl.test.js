const test = require("node:test");
const assert = require("node:assert/strict");
const { getDbSslConfig } = require("./dbSsl");

test("SSL do PostgreSQL fica desligado sem DB_SSL=true", () => {
  assert.equal(getDbSslConfig({ DB_SSL: "false" }), false);
  assert.equal(getDbSslConfig({}), false);
});

test("SSL mantém compatibilidade sem CA explícita", () => {
  assert.deepEqual(getDbSslConfig({ DB_SSL: "true" }), { rejectUnauthorized: false });
});

test("CA configurada ativa verificação do certificado e aceita quebra escapada", () => {
  assert.deepEqual(
    getDbSslConfig({ DB_SSL: "true", DB_SSL_CA: "  -----BEGIN CERTIFICATE-----\\nabc\\n-----END CERTIFICATE-----  " }),
    {
      rejectUnauthorized: true,
      ca: "-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----",
    },
  );
});
