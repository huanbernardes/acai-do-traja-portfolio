import { LOJA } from "../config/loja.js";
import { dataCurta, horaCurta } from "./format.js";
import { agruparMontagem, nomeItemPedido } from "./montagem.js";

const ENTREGAS = { DELIVERY: "Delivery", RETIRADA: "Retirada no balcão" };
const PAGAMENTOS = {
  PIX: "PIX",
  DINHEIRO: "Dinheiro",
  CARTAO_CREDITO: "Cartão de crédito",
  CARTAO_DEBITO: "Cartão de débito",
};

const valorOuNulo = (valor) => {
  if (valor == null || valor === "") return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
};

/**
 * Estrutura da comanda interna. Não contém identificação fiscal porque esta
 * impressão organiza a produção/entrega e não substitui NFC-e ou outro documento fiscal.
 */
export function montarDadosComanda({ pedido, itens = [] }, impressoEm = new Date()) {
  const total = Number(pedido.valor_total) || 0;
  const trocoPara = pedido.forma_pagamento === "DINHEIRO" ? valorOuNulo(pedido.troco_para) : null;

  return {
    avisoFiscal: "NÃO É DOCUMENTO FISCAL",
    loja: {
      nome: LOJA.nome,
      telefone: LOJA.telefoneExibicao,
    },
    numero: pedido.numero || `#${pedido.id}`,
    status: pedido.status,
    criadoEm: `${dataCurta(pedido.criado_em)} às ${horaCurta(pedido.criado_em)}`,
    impressoEm: `${dataCurta(impressoEm)} às ${horaCurta(impressoEm)}`,
    cliente: {
      nome: pedido.cliente_nome || "Não informado",
      telefone: pedido.cliente_telefone || null,
    },
    entrega: {
      tipo: ENTREGAS[pedido.tipo_entrega] || pedido.tipo_entrega || "Não informado",
      endereco: pedido.tipo_entrega === "DELIVERY"
        ? (pedido.endereco_entrega || pedido.endereco || "Não informado")
        : null,
    },
    pagamento: {
      forma: PAGAMENTOS[pedido.forma_pagamento] || pedido.forma_pagamento || "Não informado",
      situacao: pedido.forma_pagamento === "PIX"
        ? (pedido.status_pagamento === "CONFIRMADO" ? "Confirmado" : "Aguardando confirmação")
        : null,
      trocoPara,
      levarTroco: trocoPara == null ? null : Math.max(0, trocoPara - total),
      taxa: Number(pedido.taxa_pagamento) || 0,
    },
    promocao: Number(pedido.desconto) > 0 ? {
      titulo: pedido.promocao_titulo_snapshot || "Desconto promocional",
      codigo: pedido.cupom_codigo_snapshot || null,
      subtotal: Number(pedido.subtotal) || total + Number(pedido.desconto || 0) - Number(pedido.taxa_pagamento || 0),
      desconto: Number(pedido.desconto) || 0,
    } : null,
    itens: itens.map((item) => ({
      id: item.id,
      quantidade: Number(item.quantidade) || 1,
      nome: nomeItemPedido(item),
      subtotal: Number(item.subtotal) || 0,
      grupos: agruparMontagem(item.opcoes || [], { modoCreme: item.modo_creme, comPreco: false }),
      observacao: item.observacao || null,
    })),
    total,
  };
}
