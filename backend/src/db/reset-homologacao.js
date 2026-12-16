const { Client } = require("pg");
require("dotenv").config();
const { getDbConnectionConfig } = require("../config/dbConnection");

const CONFIRMACAO = "ZERAR-HOMOLOGACAO";

async function contagens(client) {
  const { rows } = await client.query(`
    SELECT
      (SELECT COUNT(*)::int FROM pedidos) AS pedidos,
      (SELECT COUNT(*)::int FROM itens_pedido) AS itens_pedido,
      (SELECT COUNT(*)::int FROM pedido_opcoes) AS pedido_opcoes,
      (SELECT COUNT(*)::int FROM clientes) AS clientes,
      (SELECT COUNT(*)::int FROM logs_auditoria WHERE entidade = 'pedidos') AS auditorias_pedidos
  `);
  return rows[0];
}

async function run() {
  const client = new Client(getDbConnectionConfig({ admin: true }));
  await client.connect();

  try {
    const ambiente = (await client.query(
      "SELECT current_database() AS banco, current_user AS usuario"
    )).rows[0];
    const antes = await contagens(client);

    console.log("Banco alvo:", ambiente.banco);
    console.log("Usuário administrativo:", ambiente.usuario);
    console.log("Contagens atuais:", antes);

    if (!process.argv.includes(`--confirm=${CONFIRMACAO}`)) {
      console.log(`Prévia concluída. Para executar: node src/db/reset-homologacao.js --confirm=${CONFIRMACAO}`);
      return;
    }

    await client.query("BEGIN");
    try {
      await client.query("SET LOCAL statement_timeout = '30s'");
      await client.query("SELECT pg_advisory_xact_lock(hashtext('acai-reset-homologacao'))");

      const pedidos = await client.query("DELETE FROM pedidos");

      await client.query("ALTER SEQUENCE pedidos_numero_seq RESTART WITH 1");

      const depois = await contagens(client);
      if (depois.pedidos !== 0 || depois.itens_pedido !== 0 || depois.pedido_opcoes !== 0) {
        throw new Error(`A validação final encontrou dados remanescentes: ${JSON.stringify(depois)}`);
      }

      await client.query("COMMIT");
      console.log("Limpeza concluída:", {
        pedidos: pedidos.rowCount,
        clientes_preservados: depois.clientes,
        auditorias_preservadas: depois.auditorias_pedidos,
      });
      console.log("Contagens finais:", depois);
    } catch (erro) {
      await client.query("ROLLBACK");
      throw erro;
    }
  } finally {
    await client.end();
  }
}

run().catch((erro) => {
  console.error("Falha ao zerar os dados de homologação:", erro.message);
  process.exitCode = 1;
});
