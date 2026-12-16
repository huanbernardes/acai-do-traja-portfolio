// Compara cada preço, não só o total: uma alta e uma redução podem se compensar.
export function cotacaoMudou(itens, cotacao) {
  if (itens.length !== cotacao.itens.length) return true;
  return itens.some((item, i) => {
    const novo = cotacao.itens[i];
    return item.tamanho_id !== novo.tamanho_id || item.quantidade !== novo.quantidade || item.produto_nome !== novo.produto_nome || item.modo_creme !== novo.modo_creme ||
      item.tamanho_nome !== novo.tamanho_nome || Number(item.preco) !== novo.preco ||
      item.opcoes.length !== novo.opcoes.length || item.opcoes.some((opcao, j) => {
        const atual = novo.opcoes[j];
        return opcao.id !== atual.id || quantidadeOpcaoLocal(opcao) !== quantidadeOpcaoLocal(atual) || opcao.nome !== atual.nome || opcao.tipo !== atual.tipo || Number(opcao.preco) !== atual.preco;
      });
  });
}

const quantidadeOpcaoLocal = (opcao) => Number(opcao?.quantidade) || 1;
