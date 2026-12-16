const { Client } = require("pg");
require("dotenv").config();
const { getDbConnectionConfig } = require("../config/dbConnection");
const { ROLE_RUNTIME, senhaValida } = require("./runtime-role");

const MATRIZ = {
  usuarios: ["SELECT", "INSERT", "UPDATE"],
  clientes: ["SELECT", "INSERT", "UPDATE"],
  produtos: ["SELECT", "INSERT", "UPDATE"],
  tamanhos: ["SELECT", "INSERT", "UPDATE"],
  opcoes_catalogo: ["SELECT", "INSERT", "UPDATE"],
  regras_tamanho: ["SELECT", "INSERT", "UPDATE"],
  pedidos: ["SELECT", "INSERT", "UPDATE"],
  configuracoes_loja: ["SELECT", "INSERT", "UPDATE"],
  promocoes: ["SELECT", "INSERT", "UPDATE"],
  categorias: ["SELECT"],
  itens_pedido: ["SELECT", "INSERT"],
  pedido_opcoes: ["SELECT", "INSERT"],
  promocao_utilizacoes: ["SELECT", "INSERT"],
  logs_auditoria: ["INSERT"],
};

async function executar() {
  const senha = process.env.RUNTIME_DB_PASSWORD;
  if (!senhaValida(senha)) throw new Error("RUNTIME_DB_PASSWORD ausente ou inválida.");
  const base = getDbConnectionConfig({ admin: false });
  const separador = String(base.user || "").indexOf(".");
  const usuarioConexao = separador >= 0
    ? `${ROLE_RUNTIME}${String(base.user).slice(separador)}`
    : ROLE_RUNTIME;
  const config = {
    ...base,
    user: usuarioConexao,
    password: senha,
  };
  const client = new Client(config);
  await client.connect();
  try {
    const identidade = await client.query(`
      SELECT current_user AS usuario,
             has_database_privilege(current_user, current_database(), 'CONNECT') AS conecta,
             has_schema_privilege(current_user, 'public', 'USAGE') AS usa_schema,
             has_schema_privilege(current_user, 'public', 'CREATE') AS cria_schema
    `);
    const atual = identidade.rows[0];
    if (atual.usuario !== ROLE_RUNTIME || !atual.conecta || !atual.usa_schema || atual.cria_schema) {
      throw new Error("Atributos efetivos de conexão/schema não correspondem ao perfil mínimo.");
    }

    for (const [tabela, permitidos] of Object.entries(MATRIZ)) {
      for (const privilegio of ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER"]) {
        const { rows } = await client.query(
          "SELECT has_table_privilege(current_user, $1, $2) AS permitido",
          [`public.${tabela}`, privilegio],
        );
        if (rows[0].permitido !== permitidos.includes(privilegio)) {
          throw new Error(`Privilégio inesperado: ${tabela}.${privilegio}.`);
        }
      }
    }

    await client.query("SELECT id FROM produtos LIMIT 1");
    await client.query("BEGIN");
    await client.query("UPDATE produtos SET nome=nome WHERE FALSE");
    await client.query(
      "INSERT INTO logs_auditoria (acao, entidade, entidade_id) VALUES ('AUDITORIA_ROLE_RUNTIME', 'sistema', 1)",
    );
    await client.query("ROLLBACK");
    console.log(JSON.stringify({ role: ROLE_RUNTIME, conexao: "ok", privilegios: "mínimos", operacoes: "ok" }));
  } finally {
    await client.end();
  }
}

executar().catch((erro) => {
  console.error("Falha ao testar role de runtime:", erro.message);
  process.exit(1);
});
