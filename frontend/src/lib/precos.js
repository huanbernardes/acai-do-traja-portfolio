export const quantidadeOpcao = (opcao) => Number(opcao?.quantidade) || 1;

/** Valor mostrado ao lado de uma opção selecionada no montador. */
export function valorCobradoOpcao(opcao) {
  const preco = Number(opcao?.preco) || 0;
  return opcao?.tipo === "CREME" ? preco : preco * quantidadeOpcao(opcao);
}

// Espelha o cálculo do backend (checkout/controller.js): o servidor recalcula tudo,
// aqui é só para mostrar o valor ao cliente. Cremes: cobra apenas o mais caro.
export function precoUnitario(item) {
  const opcoes = item.opcoes || [];
  const maiorCreme = item.tipo === "ACAI_COM_CREME" ? 0 : opcoes
    .filter((o) => o.tipo === "CREME")
    .reduce((maior, o) => Math.max(maior, Number(o.preco) || 0), 0);
  const demais = opcoes
    .filter((o) => o.tipo !== "CREME")
    .reduce((soma, o) => soma + (Number(o.preco) || 0) * quantidadeOpcao(o), 0);
  return (Number(item.preco) || 0) + demais + maiorCreme;
}

export const totalItem = (item) => precoUnitario(item) * item.quantidade;

export const totalCarrinho = (itens) => itens.reduce((soma, item) => soma + totalItem(item), 0);

export const quantidadeTotal = (itens) => itens.reduce((soma, item) => soma + item.quantidade, 0);
