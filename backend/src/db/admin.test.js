const test = require("node:test");
const assert = require("node:assert/strict");

const { salvarAdministrador } = require("./admin");

test("bootstrap usa a unicidade case-insensitive para atualizar a conta existente", async () => {
  let consulta;
  const banco = {
    query: async (sql, parametros) => {
      consulta = { sql, parametros };
      return { rows: [{ id: 7, email: "admin@example.com" }] };
    },
  };

  const usuario = await salvarAdministrador(banco, {
    nome: "Administrador",
    email: "admin@example.com",
    senhaHash: "hash-bcrypt",
  });

  assert.equal(usuario.id, 7);
  assert.match(consulta.sql, /ON CONFLICT\s*\(\(LOWER\(email\)\)\)/i);
  assert.deepEqual(consulta.parametros, ["Administrador", "admin@example.com", "hash-bcrypt"]);
});
