const fs = require("node:fs/promises");
const path = require("node:path");
const bcrypt = require("bcryptjs");
const { Client } = require("pg");
const { getDbSslConfig } = require("../../src/config/dbSsl");
require("dotenv").config();

const migrationsDir = path.join(__dirname, "../../src/db/migrations");
const seedsDir = path.join(__dirname, "../../src/db/seeds");
const schemaPattern = /^teste_e2e_[a-z0-9_]+$/;

function cliente() {
  return new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: getDbSslConfig(),
  });
}

async function executarSql(conn, diretorio) {
  const arquivos = (await fs.readdir(diretorio)).filter((arquivo) => arquivo.endsWith(".sql")).sort();
  for (const arquivo of arquivos) await conn.query(await fs.readFile(path.join(diretorio, arquivo), "utf8"));
}

async function preparar() {
  const schema = `teste_e2e_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const conn = cliente();
  await conn.connect();
  try {
    await conn.query(`CREATE SCHEMA ${schema}`);
    await conn.query(`SET search_path TO ${schema}`);
    await executarSql(conn, migrationsDir);
    await executarSql(conn, seedsDir);
    const senha = "teste-e2e-seguro";
    await conn.query(
      "INSERT INTO usuarios(nome,email,senha_hash,role) VALUES($1,$2,$3,'administrador')",
      ["Administrador E2E", "admin-e2e@teste.local", await bcrypt.hash(senha, 4)],
    );
    console.log(JSON.stringify({ schema, email: "admin-e2e@teste.local", senha }));
  } finally {
    await conn.end();
  }
}

async function limpar(schema) {
  if (!schemaPattern.test(schema || "")) throw new Error("Nome de schema E2E inválido.");
  const conn = cliente();
  await conn.connect();
  try {
    await conn.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    console.log(JSON.stringify({ removido: schema }));
  } finally {
    await conn.end();
  }
}

const [acao, schema] = process.argv.slice(2);
if (acao === "setup") preparar().catch(falhar);
else if (acao === "cleanup") limpar(schema).catch(falhar);
else falhar(new Error("Use: node environment.js setup | cleanup <schema>"));

function falhar(erro) {
  console.error(erro.message);
  process.exitCode = 1;
}
