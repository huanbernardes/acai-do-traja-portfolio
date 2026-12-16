const { getDbSslConfig } = require("./dbSsl");

function getDbConnectionConfig({ admin = false, env = process.env } = {}) {
  const prefixo = admin ? "MIGRATION_" : "";
  const valor = (nome) => env[`${prefixo}${nome}`] || env[nome];

  return {
    host: valor("DB_HOST"),
    port: Number(valor("DB_PORT") || 5432),
    user: valor("DB_USER"),
    password: valor("DB_PASSWORD"),
    database: valor("DB_NAME"),
    ssl: getDbSslConfig(env),
  };
}

module.exports = { getDbConnectionConfig };
