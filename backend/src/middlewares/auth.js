const { jwtVerify } = require("jose");
const { pool } = require("../config/db");
const { getJwtSecret, jwtIssuer, jwtAudience } = require("../config/auth");
const { Errors } = require("../utils/AppError");

async function verifyToken(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) throw Errors.naoAutenticado("Token não informado.");

    const { payload } = await jwtVerify(token, getJwtSecret(), {
      issuer: jwtIssuer,
      audience: jwtAudience,
    });
    const usuarioId = Number(payload.sub);
    if (!Number.isSafeInteger(usuarioId) || usuarioId < 1) {
      throw Errors.naoAutenticado("Token inválido ou expirado.");
    }
    req.usuarioId = usuarioId;
    next();
  } catch (err) {
    if (err.statusCode) return next(err);
    next(Errors.naoAutenticado("Token inválido ou expirado."));
  }
}

async function loadUsuario(req, res, next) {
  try {
    const result = await pool.query(
      "SELECT id, nome, email, role, ativo, troca_senha_obrigatoria FROM usuarios WHERE id = $1 LIMIT 1",
      [req.usuarioId]
    );
    if (!result.rows.length) throw Errors.naoAutenticado("Token inválido ou expirado.");
    req.usuario = result.rows[0];
    next();
  } catch (err) {
    next(err);
  }
}

// RF-AUTH-004: usuário inativo perde acesso imediatamente.
function requireAtivo(req, res, next) {
  if (!req.usuario?.ativo) {
    return next(Errors.semPermissao("Usuário inativo."));
  }
  next();
}

function requireSenhaAtualizada(req, res, next) {
  if (req.usuario?.troca_senha_obrigatoria) {
    return next(Errors.semPermissao("Troque a senha provisória antes de acessar o painel."));
  }
  next();
}

module.exports = { verifyToken, loadUsuario, requireAtivo, requireSenhaAtualizada };
