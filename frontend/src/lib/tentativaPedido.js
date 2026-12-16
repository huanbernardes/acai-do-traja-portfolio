const CHAVE = "acai-do-traja.checkout-pendente.v1";
const CONCLUSAO = "acai-do-traja.checkout-concluido.v1";

export function lerConclusao(storage = window.localStorage) {
  const bruto = storage.getItem(CONCLUSAO);
  return bruto ? JSON.parse(bruto) : null;
}

export function salvarConclusao(tentativa, storage = window.localStorage) {
  storage.setItem(CONCLUSAO, JSON.stringify({ chave: tentativa.chave, carrinhoId: tentativa.carrinhoId }));
}

export function lerTentativa(storage = window.localStorage) {
  const bruto = storage.getItem(CHAVE);
  if (!bruto) return null;
  const valor = JSON.parse(bruto);
  if (!valor?.chave || !valor?.payload || !Array.isArray(valor.payload.itens) || !valor.cotacao?.itens) {
    throw new Error("Não foi possível recuperar a tentativa anterior. Confira com a loja antes de fazer outro pedido.");
  }
  return valor;
}

export function salvarTentativa(tentativa, storage = window.localStorage) {
  // Diferente do carrinho, não podemos ignorar falha de persistência antes de enviar.
  const json = JSON.stringify(tentativa);
  storage.setItem(CHAVE, json);
  if (storage.getItem(CHAVE) !== json) throw new Error("Não foi possível salvar a tentativa com segurança. Nenhum pedido foi enviado.");
}

export function removerTentativa(chave, storage = window.localStorage) {
  if (lerTentativa(storage)?.chave === chave) storage.removeItem(CHAVE);
}
