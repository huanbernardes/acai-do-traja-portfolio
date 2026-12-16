const { Client } = require("pg");
require("dotenv").config();
const { getDbConnectionConfig } = require("../config/dbConnection");

const RETENCAO_DIAS = 365;
const CONFIRMACAO = "EXPURGAR-AUDITORIA";

async function run() {
  const client = new Client(getDbConnectionConfig({ admin: true }));
  await client.connect();
  try {
    const { rows } = await client.query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE criado_em < now() - ($1 * interval '1 day'))::int AS expirados,
         MIN(criado_em) AS registro_mais_antigo
       FROM logs_auditoria`,
      [RETENCAO_DIAS],
    );
    console.log(`Política: preservar ${RETENCAO_DIAS} dias de auditoria.`);
    console.log("Prévia:", rows[0]);

    if (!process.argv.includes(`--confirm=${CONFIRMACAO}`)) {
      console.log(`Nenhum registro foi removido. Para executar: node src/db/prune-audit.js --confirm=${CONFIRMACAO}`);
      return;
    }

    await client.query("BEGIN");
    try {
      await client.query("SET LOCAL statement_timeout = '30s'");
      await client.query("SELECT pg_advisory_xact_lock(hashtext('acai-prune-audit'))");
      const removidos = await client.query(
        "DELETE FROM logs_auditoria WHERE criado_em < now() - ($1 * interval '1 day')",
        [RETENCAO_DIAS],
      );
      await client.query("COMMIT");
      console.log(`Expurgo concluído: ${removidos.rowCount} registro(s) removido(s).`);
    } catch (erro) {
      await client.query("ROLLBACK");
      throw erro;
    }
  } finally {
    await client.end();
  }
}

run().catch((erro) => {
  console.error("Falha ao aplicar a retenção da auditoria:", erro.message);
  process.exitCode = 1;
});
