const { pool } = require("../../config/db");
const { Errors } = require("../../utils/AppError");
const { registrarAuditoria } = require("../../utils/auditoria");
const bcrypt = require("bcryptjs");
const {
  LIMITES,
  textoObrigatorio,
  emailNormalizado,
  senhaValida,
} = require("../../utils/validacao");

async function listar(req, res, next) {
  try {
    const result = await pool.query(`
      SELECT
        id,
        nome,
        email,
        role,
        ativo,
        troca_senha_obrigatoria,
        criado_em,
        atualizado_em
      FROM usuarios
      ORDER BY nome ASC
    `);

    return res.json({
      usuarios: result.rows,
    });
  } catch (err) {
    next(err);
  }
}

async function criar(req, res, next) {
  let conn;
  try {
    const { nome, email, senha, role } = req.body || {};
    if (nome === undefined || email === undefined || senha === undefined || role === undefined) {
      return next(
        Errors.requisicaoInvalida(
          "Nome, e-mail, senha e função são obrigatórios."
        )
      );
    }

    const nomeNormalizado = textoObrigatorio(nome, "Nome", LIMITES.nomeUsuario);
    const emailValido = emailNormalizado(email);
    if (!emailValido) return next(Errors.requisicaoInvalida(`Informe um e-mail válido com até ${LIMITES.email} caracteres.`));
    if (!senhaValida(senha)) {
      return next(Errors.requisicaoInvalida(`A senha deve ter ao menos ${LIMITES.senhaCaracteresMin} caracteres e no máximo ${LIMITES.senhaBytes} bytes.`));
    }

    if (!["administrador", "atendente"].includes(role)) {
      return next(
        Errors.requisicaoInvalida(
          "A função deve ser administrador ou atendente."
        )
      );
    }

    const senhaHash = await bcrypt.hash(senha, 12);
    conn = await pool.connect();
    await conn.query("BEGIN");

    const existente = await conn.query(
      "SELECT id FROM usuarios WHERE LOWER(email) = $1 LIMIT 1",
      [emailValido]
    );
    if (existente.rows.length) {
      throw Errors.conflito("Já existe um usuário cadastrado com este e-mail.");
    }

    const result = await conn.query(
      `
      INSERT INTO usuarios (nome, email, senha_hash, role, troca_senha_obrigatoria)
      VALUES ($1, $2, $3, $4, TRUE)
      RETURNING id, nome, email, role, ativo, troca_senha_obrigatoria, criado_em, atualizado_em
      `,
      [nomeNormalizado, emailValido, senhaHash, role]
    );

    const usuario = result.rows[0];
    await registrarAuditoria({
      usuarioId: req.usuario.id,
      acao: "USUARIO_CRIADO",
      entidade: "usuarios",
      entidadeId: usuario.id,
      depois: { nome: usuario.nome, role: usuario.role, ativo: usuario.ativo },
    }, conn);
    await conn.query("COMMIT");

    return res.status(201).json({
      usuario,
    });
  } catch (err) {
    if (conn) await conn.query("ROLLBACK");
    next(err);
  } finally {
    if (conn) conn.release();
  }
}

async function atualizar(req, res, next) {
  let conn;
  try {
    const { id } = req.params;
    const { nome, email, role, ativo } = req.body || {};

    if (nome === undefined && email === undefined && role === undefined && ativo === undefined) {
      return next(
        Errors.requisicaoInvalida(
          "Informe pelo menos um campo para alteração."
        )
      );
    }

    if (
      role !== undefined &&
      !["administrador", "atendente"].includes(role)
    ) {
      return next(
        Errors.requisicaoInvalida(
          "A função deve ser administrador ou atendente."
        )
      );
    }

    const nomeNormalizado = nome === undefined ? undefined : textoObrigatorio(nome, "Nome", LIMITES.nomeUsuario);
    const emailValido = email === undefined ? undefined : emailNormalizado(email);
    if (email !== undefined && !emailValido) return next(Errors.requisicaoInvalida(`Informe um e-mail válido com até ${LIMITES.email} caracteres.`));
    if (ativo !== undefined && typeof ativo !== "boolean") return next(Errors.requisicaoInvalida("O estado ativo deve ser verdadeiro ou falso."));

    if (
      Number(id) === req.usuario.id &&
      ((role !== undefined && role !== "administrador") || ativo === false)
    ) {
      return next(
        Errors.requisicaoInvalida("Você não pode desativar nem mudar a função da própria conta.")
      );
    }

    conn = await pool.connect();
    await conn.query("BEGIN");
    const atual = await conn.query(
      "SELECT id, nome, email, role, ativo FROM usuarios WHERE id = $1 LIMIT 1 FOR UPDATE",
      [id]
    );

    if (!atual.rows.length) {
      throw Errors.naoEncontrado("Usuário não encontrado.");
    }

    const usuarioAtual = atual.rows[0];

    const novoNome = nomeNormalizado ?? usuarioAtual.nome;
    const novoEmail = emailValido ?? usuarioAtual.email;
    const novoRole = role !== undefined ? role : usuarioAtual.role;
    const novoAtivo = ativo !== undefined ? ativo : usuarioAtual.ativo;

    if (novoEmail !== usuarioAtual.email) {
      const existente = await conn.query(
        "SELECT id FROM usuarios WHERE LOWER(email) = $1 AND id <> $2 LIMIT 1",
        [novoEmail, id]
      );
      if (existente.rows.length) {
        throw Errors.conflito("Já existe um usuário cadastrado com este e-mail.");
      }
    }

    const result = await conn.query(
      `
      UPDATE usuarios
      SET nome = $1,
          email = $2,
          role = $3,
          ativo = $4
      WHERE id = $5
      RETURNING id, nome, email, role, ativo, troca_senha_obrigatoria, criado_em, atualizado_em
      `,
      [novoNome, novoEmail, novoRole, novoAtivo, id]
    );

    const usuario = result.rows[0];
    await registrarAuditoria({
      usuarioId: req.usuario.id,
      acao: "USUARIO_ALTERADO",
      entidade: "usuarios",
      entidadeId: usuario.id,
      antes: { nome: usuarioAtual.nome, role: usuarioAtual.role, ativo: usuarioAtual.ativo },
      depois: { nome: usuario.nome, role: usuario.role, ativo: usuario.ativo },
    }, conn);
    await conn.query("COMMIT");

    return res.json({
      usuario,
    });
  } catch (err) {
    if (conn) await conn.query("ROLLBACK");
    next(err);
  } finally {
    if (conn) conn.release();
  }
}

module.exports = {
  listar,
  criar,
  atualizar,
};
