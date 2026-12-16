const bcrypt = require("bcryptjs");
const { SignJWT } = require("jose");
const { pool } = require("../../config/db");
const { getJwtSecret, jwtIssuer, jwtAudience, jwtExpiresIn } = require("../../config/auth");
const { Errors } = require("../../utils/AppError");
const { registrarAuditoria } = require("../../utils/auditoria");
const { emailNormalizado, senhaValida } = require("../../utils/validacao");

const credenciaisInvalidas = () => Errors.naoAutenticado("E-mail ou senha inválidos.");
// Mantém uma operação bcrypt mesmo quando o usuário ou o hash não existem,
// reduzindo a diferença temporal observável entre as falhas de credencial.
const HASH_FICTICIO = "$2b$12$XHjY/KjFJukS5QMLrCqgp.q03sU2I6o4X3ZSqeGmusEv5nmLDFQD6";

function usuarioPublico({ id, nome, email, role, ativo, troca_senha_obrigatoria }) {
  return { id, nome, email, role, ativo, troca_senha_obrigatoria: Boolean(troca_senha_obrigatoria) };
}

async function login(req, res, next) {
  try {
    const { email, senha } = req.body || {};
    const emailValido = emailNormalizado(email);
    if (!emailValido || !senhaValida(senha)) {
      throw credenciaisInvalidas();
    }
    const result = await pool.query(
      "SELECT id, nome, email, senha_hash, role, ativo, troca_senha_obrigatoria FROM usuarios WHERE LOWER(email) = LOWER($1) LIMIT 1",
      [emailValido]
    );
    const usuario = result.rows[0];
    const senhaCorreta = await bcrypt.compare(senha, usuario?.senha_hash || HASH_FICTICIO);
    if (!usuario?.senha_hash || !senhaCorreta || !usuario.ativo) {
      await registrarAuditoria({ acao: "LOGIN_FALHA", entidade: "usuarios" });
      throw credenciaisInvalidas();
    }
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setIssuer(jwtIssuer)
      .setAudience(jwtAudience)
      .setSubject(String(usuario.id))
      .setIssuedAt()
      .setExpirationTime(jwtExpiresIn)
      .sign(getJwtSecret());
    await registrarAuditoria({ usuarioId: usuario.id, acao: "LOGIN", entidade: "usuarios", entidadeId: usuario.id });
    return res.json({ token, usuario: usuarioPublico(usuario) });
  } catch (err) {
    next(err);
  }
}

async function alterarSenha(req, res, next) {
  const { senha_atual: senhaAtual, nova_senha: novaSenha } = req.body || {};
  if (!senhaValida(senhaAtual) || !senhaValida(novaSenha)) {
    return next(Errors.requisicaoInvalida("Informe a senha atual e uma nova senha com 8 caracteres ou mais."));
  }
  if (senhaAtual === novaSenha) {
    return next(Errors.requisicaoInvalida("A nova senha deve ser diferente da senha atual."));
  }

  let conn;
  try {
    conn = await pool.connect();
    await conn.query("BEGIN");
    const result = await conn.query(
      "SELECT senha_hash FROM usuarios WHERE id = $1 AND ativo = TRUE FOR UPDATE",
      [req.usuario.id],
    );
    const senhaHash = result.rows[0]?.senha_hash;
    const confere = senhaHash ? await bcrypt.compare(senhaAtual, senhaHash) : false;
    if (!confere) throw Errors.naoAutenticado("Senha atual incorreta.");

    const novoHash = await bcrypt.hash(novaSenha, 12);
    await conn.query(
      "UPDATE usuarios SET senha_hash = $1, troca_senha_obrigatoria = FALSE WHERE id = $2",
      [novoHash, req.usuario.id],
    );
    await registrarAuditoria(
      { usuarioId: req.usuario.id, acao: "ALTERAR_SENHA", entidade: "usuarios", entidadeId: req.usuario.id },
      conn,
    );
    await conn.query("COMMIT");
    return res.status(204).end();
  } catch (err) {
    if (conn) await conn.query("ROLLBACK");
    return next(err);
  } finally {
    conn?.release();
  }
}

function me(req, res) {
  return res.json({ usuario: usuarioPublico(req.usuario) });
}

function logout(req, res) {
  return res.status(204).end();
}

module.exports = {
  login,
  alterarSenha,
  logout,
  me,
  usuarioPublico,
};
