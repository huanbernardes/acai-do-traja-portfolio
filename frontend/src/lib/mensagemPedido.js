import { LOJA } from "../config/loja.js";
import { reais } from "./format.js";

const TIPOS = { DELIVERY: "Delivery", RETIRADA: "Retirada" };

/**
 * Texto que o cliente envia à loja pelo WhatsApp depois de fazer o pedido.
 * O pedido já está salvo no sistema: a mensagem só avisa a loja, não registra nada.
 */
export function mensagemPedidoWhatsapp(pedido) {
  const tipo = TIPOS[pedido.dados?.tipo_entrega];
  return [
    `Olá! Acabei de fazer um pedido pelo site do ${LOJA.nome}.`,
    `Pedido: ${pedido.numero}`,
    tipo && `Tipo: ${tipo}`,
    `Total: ${reais(pedido.total)}`,
    "Aguardo a confirmação.",
  ]
    .filter(Boolean)
    .join("\n");
}
