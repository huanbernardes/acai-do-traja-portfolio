function normalizarCa(valor) {
  if (typeof valor !== "string") return "";
  return valor.trim().replace(/\\n/g, "\n");
}

function getDbSslConfig(env = process.env) {
  if (env.DB_SSL !== "true") return false;

  const ca = normalizarCa(env.DB_SSL_CA);
  if (ca) return { rejectUnauthorized: true, ca };

  // Compatibilidade temporária com provedores que exigem TLS, mas cuja CA
  // ainda não foi configurada no ambiente. O deploy documenta este risco.
  return { rejectUnauthorized: false };
}

module.exports = { getDbSslConfig };
