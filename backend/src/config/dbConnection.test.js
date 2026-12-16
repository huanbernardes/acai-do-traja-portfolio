const test = require("node:test");
const assert = require("node:assert/strict");
const { getDbConnectionConfig } = require("./dbConnection");

test("runtime usa somente as credenciais DB", () => {
  const config = getDbConnectionConfig({
    env: { DB_HOST: "runtime", DB_PORT: "6543", DB_USER: "app", DB_PASSWORD: "senha", DB_NAME: "banco" },
  });
  assert.deepEqual(config, {
    host: "runtime", port: 6543, user: "app", password: "senha", database: "banco", ssl: false,
  });
});

test("migrations preferem credenciais administrativas e aceitam fallback", () => {
  const config = getDbConnectionConfig({
    admin: true,
    env: {
      DB_HOST: "runtime", DB_USER: "app", DB_PASSWORD: "senha-app", DB_NAME: "banco",
      MIGRATION_DB_USER: "migrador", MIGRATION_DB_PASSWORD: "senha-admin",
    },
  });
  assert.equal(config.host, "runtime");
  assert.equal(config.user, "migrador");
  assert.equal(config.password, "senha-admin");
  assert.equal(config.database, "banco");
});
