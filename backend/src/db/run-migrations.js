const fs = require("fs");
const path = require("path");
const { Client } = require("pg");
require("dotenv").config();
const { getDbConnectionConfig } = require("../config/dbConnection");

async function run() {
  const client = new Client(getDbConnectionConfig({ admin: true }));
  await client.connect();

  // Tabela de controle: sem ela, rodar o script duas vezes tentaria
  // recriar tudo de novo (CREATE INDEX e CREATE TRIGGER não têm
  // "IF NOT EXISTS"/proteção nativa contra duplicidade no Postgres).
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename VARCHAR(255) PRIMARY KEY,
      aplicado_em TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  const { rows } = await client.query("SELECT filename FROM schema_migrations");
  const aplicadas = new Set(rows.map((r) => r.filename));

  const dir = path.join(__dirname, "migrations");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

  for (const file of files) {
    if (aplicadas.has(file)) {
      console.log(`Ignorando ${file} (já aplicada).`);
      continue;
    }

    console.log(`Aplicando ${file}...`);
    const sql = fs.readFileSync(path.join(dir, file), "utf8");

    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query(
        "INSERT INTO schema_migrations (filename) VALUES ($1)",
        [file]
      );
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    }
  }

  console.log("Migrations aplicadas com sucesso.");
  await client.end();
}

run().catch((err) => {
  console.error("Falha ao rodar migrations:", err.message);
  process.exit(1);
});
