import { useCallback, useMemo } from "react";
import { quantidadeOpcao } from "../../lib/precos.js";
import { lerUltimoPedido } from "../../lib/ultimoPedido.js";
import { useCarrinho } from "../../state/Carrinho.jsx";
import { useCatalogo } from "../../state/Catalogo.jsx";
import { useToast } from "../../state/Toast.jsx";

/**
 * Refaz o carrinho a partir do último pedido enviado neste aparelho.
 * Os preços vêm do cardápio de agora, e o que saiu do cardápio é descartado.
 */
export function useRepetirUltimo() {
  const { dados } = useCatalogo();
  const { substituir } = useCarrinho();
  const avisar = useToast();
  const ultimo = useMemo(() => lerUltimoPedido(), []);

  const repetir = useCallback(() => {
    if (!ultimo || !dados) return;
    const tamanhos = new Map();
    for (const produto of dados.produtos) {
      for (const tamanho of produto.tamanhos) tamanhos.set(tamanho.id, { produto, tamanho });
    }
    const opcoes = new Map(dados.opcoes.map((o) => [o.id, o]));

    let descartados = 0;
    const itens = [];
    for (const salvo of ultimo.itens) {
      const achado = tamanhos.get(salvo.tamanho_id);
      if (!achado) {
        descartados += 1;
        continue;
      }
      const opcoesAtuais = [];
      for (const anterior of salvo.opcoes) {
        const opcao = opcoes.get(anterior.id);
        if (opcao) {
          opcoesAtuais.push({ id: opcao.id, tipo: opcao.tipo, nome: opcao.nome, preco: opcao.preco, quantidade: quantidadeOpcao(anterior) });
        } else descartados += 1;
      }
      itens.push({
        tamanho_id: salvo.tamanho_id,
        produto_nome: achado.produto.nome,
        tamanho_nome: achado.tamanho.nome,
        tipo: achado.produto.tipo,
        preco: achado.tamanho.preco,
        quantidade: salvo.quantidade,
        modo_creme: salvo.modo_creme || null,
        opcoes: opcoesAtuais,
        observacao: salvo.observacao || null,
      });
    }

    if (!itens.length) {
      avisar("Os itens do último pedido não estão mais no cardápio.", "erro");
      return;
    }
    substituir(itens);
    avisar(
      descartados
        ? "Último pedido adicionado. Algumas opções saíram do cardápio e foram ignoradas."
        : "Último pedido adicionado ao seu pedido.",
    );
  }, [ultimo, dados, substituir, avisar]);

  return { ultimo, repetir, pronto: Boolean(dados) };
}
