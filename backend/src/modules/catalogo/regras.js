const { Errors } = require("../../utils/AppError");

const CAMPOS = ["max_frutas", "max_caldas", "max_acompanhamentos"];

function regrasValidas(regras, tipo) {
  // Compatível com INTEGER do PostgreSQL, sem coerção de strings, null ou booleanos.
  if (!regras || !CAMPOS.every((campo) => Number.isSafeInteger(regras[campo]) && regras[campo] >= 0 && regras[campo] <= 2147483647)) return false;
  if (tipo === "MELHORADO") {
    return regras.max_frutas === 0 && regras.max_caldas === 1 && regras.max_acompanhamentos === 0;
  }
  if (tipo === "BROWNIE" || tipo === "BEBIDA") {
    return CAMPOS.every((campo) => regras[campo] === 0);
  }
  return tipo === "ACAI_TIGELA" || tipo === "ACAI_COM_CREME";
}

function validarRegras(regras, tipo) {
  if (!regrasValidas(regras, tipo)) {
    const mensagem = tipo === "MELHORADO"
      ? "Melhorado exige limites de 0 frutas, 1 calda e 0 acompanhamentos."
      : (tipo === "BROWNIE" || tipo === "BEBIDA")
        ? "Produtos simples exigem limites de montagem iguais a zero."
        : "Informe todos os limites de montagem como números inteiros não negativos.";
    throw Errors.requisicaoInvalida(mensagem);
  }
  return Object.fromEntries(CAMPOS.map((campo) => [campo, regras[campo]]));
}

module.exports = { regrasValidas, validarRegras };
