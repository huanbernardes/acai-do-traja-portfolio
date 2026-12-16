const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { Client } = require("pg");
const { getDbSslConfig } = require("../../src/config/dbSsl");
require("dotenv").config();

const migrationsDir = path.join(__dirname, "../../src/db/migrations");
const migrationDados = path.join(migrationsDir, "027_saneia_usuarios_legados.sql");
const migrationSchema = path.join(migrationsDir, "028_usuarios_credenciais_unicas.sql");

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

async function schemaTemporario(t, prefixo) {
  const conn = cliente();
  const schema = `${prefixo}_${process.pid}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  await conn.connect();
  t.after(async () => {
    await conn.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await conn.end();
  });
  await conn.query(`CREATE SCHEMA ${schema}`);
  await conn.query(`SET search_path TO ${schema}`);
  return { conn, schema };
}

test("migrations saneiam legado e garantem credenciais únicas sem perder referências", async (t) => {
  const { conn, schema } = await schemaTemporario(t, "teste_usuarios");
  await conn.query(`
    CREATE TABLE usuarios (
      id SERIAL PRIMARY KEY,
      nome VARCHAR(120) NOT NULL,
      email VARCHAR(160) NOT NULL UNIQUE,
      senha_hash VARCHAR(255),
      role TEXT NOT NULL,
      ativo BOOLEAN NOT NULL DEFAULT TRUE
    );
    CREATE TABLE pedidos (
      id SERIAL PRIMARY KEY,
      usuario_id INTEGER REFERENCES usuarios(id) ON DELETE RESTRICT
    );
    CREATE TABLE logs_auditoria (
      id SERIAL PRIMARY KEY,
      usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
    );
  `);

  const inseridos = await conn.query(`
    INSERT INTO usuarios (nome, email, senha_hash, role, ativo) VALUES
      ('Ana antiga', ' Ana@Example.com ', NULL, 'atendente', FALSE),
      ('Ana atual', 'ANA@example.com', '$2b$12$hashvalido', 'administrador', TRUE),
      ('Conta legada', 'LEGADO@example.com', NULL, 'atendente', TRUE)
    RETURNING id
  `);
  const [anaAntiga, anaAtual, legado] = inseridos.rows.map((linha) => linha.id);
  await conn.query("INSERT INTO pedidos (usuario_id) VALUES ($1), ($2)", [anaAntiga, anaAtual]);
  await conn.query("INSERT INTO logs_auditoria (usuario_id) VALUES ($1), ($2)", [anaAntiga, anaAtual]);

  await conn.query(await fs.readFile(migrationDados, "utf8"));
  await conn.query(await fs.readFile(migrationSchema, "utf8"));

  const usuarios = await conn.query("SELECT id,email,senha_hash,role,ativo FROM usuarios ORDER BY id");
  assert.equal(usuarios.rows.length, 2);
  assert.deepEqual(usuarios.rows.find((usuario) => usuario.id === anaAtual), {
    id: anaAtual,
    email: "ana@example.com",
    senha_hash: "$2b$12$hashvalido",
    role: "administrador",
    ativo: true,
  });
  assert.deepEqual(usuarios.rows.find((usuario) => usuario.id === legado), {
    id: legado,
    email: "legado@example.com",
    senha_hash: "!CONTA_LEGADA_SEM_CREDENCIAL!",
    role: "atendente",
    ativo: false,
  });

  const referencias = await conn.query(`
    SELECT
      (SELECT array_agg(usuario_id ORDER BY id) FROM pedidos) AS pedidos,
      (SELECT array_agg(usuario_id ORDER BY id) FROM logs_auditoria) AS logs
  `);
  assert.deepEqual(referencias.rows[0].pedidos, [anaAtual, anaAtual]);
  assert.deepEqual(referencias.rows[0].logs, [anaAtual, anaAtual]);

  const coluna = await conn.query(`
    SELECT is_nullable FROM information_schema.columns
    WHERE table_schema = $1 AND table_name = 'usuarios' AND column_name = 'senha_hash'
  `, [schema]);
  assert.equal(coluna.rows[0].is_nullable, "NO");

  await assert.rejects(
    conn.query("INSERT INTO usuarios(nome,email,senha_hash,role) VALUES('Outra Ana','AnA@Example.com','hash','atendente')"),
    (erro) => erro.code === "23505"
  );
});

test("cadeia completa de migrations cria um banco novo coerente", async (t) => {
  const { conn, schema } = await schemaTemporario(t, "teste_migrations");
  const arquivos = (await fs.readdir(migrationsDir))
    .filter((arquivo) => arquivo.endsWith(".sql"))
    .sort();

  for (const arquivo of arquivos) {
    await conn.query("BEGIN");
    try {
      await conn.query(await fs.readFile(path.join(migrationsDir, arquivo), "utf8"));
      await conn.query("COMMIT");
    } catch (erro) {
      await conn.query("ROLLBACK");
      erro.message = `${arquivo}: ${erro.message}`;
      throw erro;
    }
  }

  const coluna = await conn.query(`
    SELECT is_nullable FROM information_schema.columns
    WHERE table_schema = $1 AND table_name = 'usuarios' AND column_name = 'senha_hash'
  `, [schema]);
  assert.equal(coluna.rows[0].is_nullable, "NO");

  const indice = await conn.query(`
    SELECT indexdef FROM pg_indexes
    WHERE schemaname = $1 AND indexname = 'usuarios_email_lower_unique'
  `, [schema]);
  assert.equal(indice.rows.length, 1);
  assert.match(indice.rows[0].indexdef, /UNIQUE INDEX[\s\S]+lower\(\(?email/i);
});
