const { Client } = require("pg");
require("dotenv").config();
const { getDbConnectionConfig } = require("../config/dbConnection");

const ROLE_RUNTIME = "acai_app_runtime";
const TABELAS_LEITURA_ESCRITA = [
  "usuarios", "clientes", "produtos", "tamanhos", "opcoes_catalogo",
  "regras_tamanho", "pedidos", "configuracoes_loja",
  "promocoes",
];
const TABELAS_LEITURA_INSERCAO = ["itens_pedido", "pedido_opcoes", "promocao_utilizacoes"];

function identificador(valor) {
  return `"${String(valor).replace(/"/g, '""')}"`;
}

function senhaValida(senha) {
  return typeof senha === "string" && senha.length >= 24 && senha.length <= 200 && !senha.includes("\0");
}

function literal(valor) {
  return `'${valor.replace(/'/g, "''")}'`;
}

async function provisionarRole(client, { criar = false, senha, database }) {
  if (criar && !senhaValida(senha)) {
    throw new Error("RUNTIME_DB_PASSWORD deve ter entre 24 e 200 caracteres.");
  }

  await client.query("BEGIN");
  try {
    const existente = await client.query(
      "SELECT rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolreplication FROM pg_roles WHERE rolname=$1",
      [ROLE_RUNTIME],
    );
    if (!existente.rows.length) {
      if (!criar) throw new Error(`Role ${ROLE_RUNTIME} ainda não existe. Execute o comando de criação.`);
      await client.query(`CREATE ROLE ${ROLE_RUNTIME} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION INHERIT PASSWORD ${literal(senha)}`);
    } else {
      const role = existente.rows[0];
      if (!role.rolcanlogin || role.rolsuper || role.rolcreatedb || role.rolcreaterole || role.rolreplication) {
        throw new Error(`Role ${ROLE_RUNTIME} existe, mas seus atributos não correspondem ao perfil restrito.`);
      }
    }
    await client.query(`REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM ${ROLE_RUNTIME}`);
    await client.query(`REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM ${ROLE_RUNTIME}`);
    await client.query(`REVOKE CREATE ON SCHEMA public FROM ${ROLE_RUNTIME}`);
    await client.query(`GRANT CONNECT ON DATABASE ${identificador(database)} TO ${ROLE_RUNTIME}`);
    await client.query(`GRANT USAGE ON SCHEMA public TO ${ROLE_RUNTIME}`);
    await client.query(`GRANT SELECT, INSERT, UPDATE ON TABLE ${TABELAS_LEITURA_ESCRITA.join(", ")} TO ${ROLE_RUNTIME}`);
    await client.query(`GRANT SELECT ON TABLE categorias TO ${ROLE_RUNTIME}`);
    await client.query(`GRANT SELECT, INSERT ON TABLE ${TABELAS_LEITURA_INSERCAO.join(", ")} TO ${ROLE_RUNTIME}`);
    await client.query(`GRANT INSERT ON TABLE logs_auditoria TO ${ROLE_RUNTIME}`);
    await client.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${ROLE_RUNTIME}`);

    await client.query("COMMIT");
  } catch (erro) {
    await client.query("ROLLBACK");
    throw erro;
  }
}

async function executar() {
  const criar = process.argv.includes("--create");
  const config = getDbConnectionConfig({ admin: true });
  const client = new Client(config);
  await client.connect();
  try {
    await provisionarRole(client, {
      criar,
      senha: process.env.RUNTIME_DB_PASSWORD,
      database: config.database,
    });
    console.log(criar
      ? `Role ${ROLE_RUNTIME} criada com login e privilégios mínimos.`
      : `Privilégios da role ${ROLE_RUNTIME} sincronizados.`);
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  executar().catch((erro) => {
    console.error("Falha ao provisionar role de runtime:", erro.message);
    process.exit(1);
  });
}

module.exports = { ROLE_RUNTIME, provisionarRole, senhaValida };
