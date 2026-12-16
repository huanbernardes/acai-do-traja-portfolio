export const LIMITES_PEDIDO = Object.freeze({
  endereco: 500,
  observacao: 250,
});

const comprimento = (valor) => Array.from(typeof valor === "string" ? valor : "").length;

export function validarLimitesPedido({ tipo_entrega, endereco, itens = [] }) {
  const erros = {};
  if (tipo_entrega === "DELIVERY" && comprimento(endereco) > LIMITES_PEDIDO.endereco) {
    erros.endereco = `O endereço deve ter no máximo ${LIMITES_PEDIDO.endereco} caracteres.`;
  }
  if (itens.some((item) => comprimento(item?.observacao) > LIMITES_PEDIDO.observacao)) {
    erros.itens = `A observação de cada item deve ter no máximo ${LIMITES_PEDIDO.observacao} caracteres. Edite o item antes de continuar.`;
  }
  return erros;
}

export function erroEncerraTentativa(erro) {
  return [400, 413, 422].includes(erro?.status)
    || (erro?.status === 409 && erro?.code === "CONFLITO");
}
