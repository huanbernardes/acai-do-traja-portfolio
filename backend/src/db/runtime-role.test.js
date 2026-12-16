const test = require("node:test");
const assert = require("node:assert/strict");
const { provisionarRole, senhaValida } = require("./runtime-role");

test("senha da role exige comprimento operacional seguro", () => {
  assert.equal(senhaValida("curta"), false);
  assert.equal(senhaValida("x".repeat(24)), true);
  assert.equal(senhaValida(`segura-${"x".repeat(30)}'com-aspas`), true);
  assert.equal(senhaValida(`segura-${"x".repeat(30)}\0`), false);
});

test("provisionamento revoga privilégios amplos e concede somente o necessário", async () => {
  const comandos = [];
  const client = { query: async (sql) => {
    comandos.push(sql);
    if (String(sql).startsWith("SELECT rolcanlogin")) {
      return { rows: [{ rolcanlogin: true, rolsuper: false, rolcreatedb: false, rolcreaterole: false, rolreplication: false }] };
    }
    return { rows: [] };
  } };
  await provisionarRole(client, { database: "postgres" });

  assert.equal(comandos[0], "BEGIN");
  assert.equal(comandos.at(-1), "COMMIT");
  assert.ok(comandos.some((sql) => sql.includes("REVOKE ALL PRIVILEGES ON ALL TABLES")));
  assert.ok(comandos.some((sql) => sql.includes("GRANT INSERT ON TABLE logs_auditoria")));
  assert.equal(comandos.some((sql) => /GRANT\s+(ALL|CREATE|DELETE|TRUNCATE)/.test(sql)), false);
  assert.equal(comandos.some((sql) => sql.includes("CREATE ROLE")), false);
});

test("criação define atributos restritos e escapa a senha", async () => {
  const comandos = [];
  const client = { query: async (sql) => { comandos.push(sql); return { rows: [] }; } };
  const senha = `segura-${"x".repeat(24)}'aspas`;
  await provisionarRole(client, { criar: true, senha, database: "postgres" });
  const criacao = comandos.find((sql) => sql.includes("CREATE ROLE"));

  assert.match(criacao, /LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION INHERIT PASSWORD '.*''aspas'/);
  assert.equal(comandos.at(-1), "COMMIT");
});
