import { createContext, useContext, useEffect, useMemo, useReducer } from "react";
import { lerJSON, gravarJSON, remover } from "../lib/storage.js";
import { novoId } from "../lib/id.js";
import { quantidadeTotal, totalCarrinho } from "../lib/precos.js";

const CHAVE = "acai-do-traja.carrinho.v2";
const CHAVES_ANTIGAS = ["acai-do-traja.cart", "acai-do-traja.last-order", "acai-do-traja.confirmacao"];
const LIMITE_POR_ITEM = 20;

function itemValido(item) {
  return (
    item &&
    Number.isSafeInteger(item.tamanho_id) &&
    typeof item.produto_nome === "string" &&
    Number.isInteger(item.quantidade) &&
    item.quantidade > 0 &&
    Array.isArray(item.opcoes)
  );
}

function carregarInicial() {
  CHAVES_ANTIGAS.forEach(remover); // formatos da versão anterior, incompatíveis
  const salvo = lerJSON(CHAVE, []);
  return Array.isArray(salvo) ? salvo.filter(itemValido) : [];
}

function reducer(itens, acao) {
  switch (acao.tipo) {
    case "adicionar":
      return [...itens, { ...acao.item, uid: novoId() }];
    case "definirQuantidade": {
      const quantidade = Math.min(LIMITE_POR_ITEM, Math.max(1, acao.quantidade));
      return itens.map((item) => (item.uid === acao.uid ? { ...item, quantidade } : item));
    }
    case "atualizar":
      return itens.map((item) => (item.uid === acao.uid ? { ...acao.item, uid: acao.uid } : item));
    case "remover":
      return itens.filter((item) => item.uid !== acao.uid);
    case "substituir":
      return acao.itens.map((item) => ({ ...item, uid: novoId() }));
    case "limpar":
      return [];
    default:
      return itens;
  }
}

const CarrinhoContext = createContext(null);

export function CarrinhoProvider({ children }) {
  const [itens, despachar] = useReducer(reducer, undefined, carregarInicial);

  useEffect(() => {
    gravarJSON(CHAVE, itens);
  }, [itens]);

  const valor = useMemo(
    () => ({
      itens,
      total: totalCarrinho(itens),
      quantidade: quantidadeTotal(itens),
      adicionar: (item) => despachar({ tipo: "adicionar", item }),
      definirQuantidade: (uid, quantidade) => despachar({ tipo: "definirQuantidade", uid, quantidade }),
      atualizar: (uid, item) => despachar({ tipo: "atualizar", uid, item }),
      remover: (uid) => despachar({ tipo: "remover", uid }),
      substituir: (novos) => despachar({ tipo: "substituir", itens: novos }),
      limpar: () => despachar({ tipo: "limpar" }),
    }),
    [itens],
  );

  return <CarrinhoContext.Provider value={valor}>{children}</CarrinhoContext.Provider>;
}

export function useCarrinho() {
  const contexto = useContext(CarrinhoContext);
  if (!contexto) throw new Error("useCarrinho precisa estar dentro de <CarrinhoProvider>.");
  return contexto;
}
