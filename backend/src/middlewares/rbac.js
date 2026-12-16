const { Errors } = require("../utils/AppError");

// specs/seguranca/design.md: RF-SEC-001, RF-SEC-002.
// Lê exclusivamente req.usuario.role, carregado do banco pelo
// módulo autenticacao. Nunca lê papel de body/query/header.
function requireRole(...papeisPermitidos) {
  return (req, res, next) => {
    if (!req.usuario) return next(Errors.naoAutenticado());
    if (!papeisPermitidos.includes(req.usuario.role)) {
      return next(Errors.semPermissao());
    }
    next();
  };
}

module.exports = { requireRole };
