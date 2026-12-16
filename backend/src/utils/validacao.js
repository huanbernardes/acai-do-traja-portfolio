const { Errors } = require("./AppError");

const LIMITES = Object.freeze({
  nomeUsuario: 120,
  email: 160,
  senhaCaracteresMin: 8,
  senhaBytes: 72,
  nomeCliente: 120,
  telefone: 30,
  telefoneDigitosMin: 10,
  telefoneDigitosMax: 15,
  endereco: 500,
  nomeProduto: 80,
  descricaoProduto: 300,
  imagemProduto: 500,
  nomeTamanho: 30,
  nomeOpcao: 80,
  observacao: 250,
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const comprimento = (valor) => Array.from(valor).length;

function textoObrigatorio(valor, campo, maximo) {
  if (typeof valor !== "string" || !valor.trim()) {
    throw Errors.requisicaoInvalida(`${campo} é obrigatório.`);
  }
  const normalizado = valor.trim();
  if (comprimento(normalizado) > maximo) {
    throw Errors.requisicaoInvalida(`${campo} deve ter no máximo ${maximo} caracteres.`);
  }
  return normalizado;
}

function textoOpcional(valor, campo, maximo) {
  if (valor === undefined || valor === null || valor === "") return null;
  if (typeof valor !== "string") {
    throw Errors.requisicaoInvalida(`${campo} deve ser um texto.`);
  }
  const normalizado = valor.trim();
  if (!normalizado) return null;
  if (comprimento(normalizado) > maximo) {
    throw Errors.requisicaoInvalida(`${campo} deve ter no máximo ${maximo} caracteres.`);
  }
  return normalizado;
}

function emailNormalizado(valor) {
  if (typeof valor !== "string") return null;
  const normalizado = valor.trim().toLowerCase();
  if (!normalizado || comprimento(normalizado) > LIMITES.email || !EMAIL_RE.test(normalizado)) return null;
  return normalizado;
}

function senhaValida(senha) {
  return typeof senha === "string"
    && comprimento(senha) >= LIMITES.senhaCaracteresMin
    && Buffer.byteLength(senha, "utf8") <= LIMITES.senhaBytes;
}

function traduzirErroPostgres(erro) {
  if (!erro || typeof erro.code !== "string") return null;
  if (erro.code === "23505") {
    return Errors.conflito("Já existe um registro com esses dados.");
  }
  if (erro.code === "23503") {
    return Errors.conflito("O registro informado possui um vínculo inválido ou ainda está em uso.");
  }
  if (["23502", "23514", "22001", "22P02"].includes(erro.code)) {
    return Errors.requisicaoInvalida("Os dados informados violam uma restrição de cadastro.");
  }
  return null;
}

module.exports = {
  LIMITES,
  textoObrigatorio,
  textoOpcional,
  emailNormalizado,
  senhaValida,
  traduzirErroPostgres,
};
