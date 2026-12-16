const test = require("node:test");
const assert = require("node:assert/strict");

test("configuração JWT exige segredo forte", () => {
  const anterior = process.env.AUTH_JWT_SECRET;
  process.env.AUTH_JWT_SECRET = "curto";
  delete require.cache[require.resolve("./auth")];
  const { getJwtSecret } = require("./auth");
  assert.throws(() => getJwtSecret(), /32 caracteres/);
  process.env.AUTH_JWT_SECRET = "0123456789abcdef0123456789abcdef";
  assert.equal(getJwtSecret().length, 32);
  process.env.AUTH_JWT_SECRET = anterior;
});
