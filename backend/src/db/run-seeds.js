const fs = require("fs");
const path = require("path");
const { Client } = require("pg");
require("dotenv").config();
const { getDbConnectionConfig } = require("../config/dbConnection");

async function run() {
  const client = new Client(getDbConnectionConfig({ admin: true }));
  await client.connect();

  // Mesmo raciocínio das migrations: sem controle, rodar de novo
  // duplicaria linhas de catálogo (INSERT sem ON CONFLICT).
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_seeds (
      filename VARCHAR(255) PRIMARY KEY,
      aplicado_em TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  const { rows } = await client.query("SELECT filename FROM schema_seeds");
  const aplicados = new Set(rows.map((r) => r.filename));

  const dir = path.join(__dirname, "seeds");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

  for (const file of files) {
    if (aplicados.has(file)) {
      console.log(`Ignorando seed ${file} (já aplicado).`);
      continue;
    }

    console.log(`Aplicando seed ${file}...`);
    const sql = fs.readFileSync(path.join(dir, file), "utf8");

    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query(
        "INSERT INTO schema_seeds (filename) VALUES ($1)",
        [file]
      );
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    }
  }

  console.log("Seeds aplicados com sucesso.");
  await client.end();
}

run().catch((err) => {
  console.error("Falha ao rodar seeds:", err.message);
  process.exit(1);
});
