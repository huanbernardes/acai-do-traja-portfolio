const { Client } = require("pg");
require("dotenv").config();
const { getDbConnectionConfig } = require("../config/dbConnection");
const { ROLE_RUNTIME } = require("./runtime-role");

async function executar() {
  const client = new Client(getDbConnectionConfig({ admin: true }));
  await client.connect();
  try {
    const { rows } = await client.query(
      `SELECT rolname, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolreplication
       FROM pg_roles WHERE rolname=$1`,
      [ROLE_RUNTIME],
    );
    console.log(JSON.stringify(rows[0] || { rolname: ROLE_RUNTIME, existe: false }));
  } finally {
    await client.end();
  }
}

executar().catch((erro) => {
  console.error("Falha ao auditar role de runtime:", erro.message);
  process.exit(1);
});
