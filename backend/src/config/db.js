const { Pool } = require("pg");
require("dotenv").config();
const { getDbConnectionConfig } = require("./dbConnection");

// specs/seguranca/design.md: usuário de banco com permissões mínimas
// (nunca root/postgres em produção). O pool é compartilhado por toda
// a app. Em produção, habilite DB_SSL conforme o provedor PostgreSQL.
const pool = new Pool({
  ...getDbConnectionConfig(),
  max: 10,
  connectionTimeoutMillis: 10000,
});

async function ping() {
  try {
    const { rows } = await pool.query("SELECT 1 AS ok");
    return rows[0].ok === 1;
  } catch (erro) {
    console.error("Falha ao conectar no banco:", erro.message);
    return false;

}
}

module.exports = { pool, ping };
