// specs/seguranca/design.md: formato padronizado de erro.
// Toda regra de negócio que precisa recusar algo lança um AppError,
// nunca deixa um erro genérico do driver/ORM vazar até o cliente.
class AppError extends Error {
  constructor(statusCode, code, message) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

const Errors = {
  invalido: (msg) => new AppError(400, "REQUISICAO_INVALIDA", msg),
  requisicaoInvalida: (msg) => new AppError(400, "REQUISICAO_INVALIDA", msg), // alias de invalido
  naoAutenticado: (msg = "Não autenticado.") => new AppError(401, "NAO_AUTENTICADO", msg),
  semPermissao: (msg = "Sem permissão para esta ação.") => new AppError(403, "SEM_PERMISSAO", msg),
  naoEncontrado: (msg = "Recurso não encontrado.") => new AppError(404, "NAO_ENCONTRADO", msg),
  conflito: (msg) => new AppError(409, "CONFLITO", msg),
  regraInvalida: (msg) => new AppError(422, "REGRA_INVALIDA", msg),
};

module.exports = { AppError, Errors };
