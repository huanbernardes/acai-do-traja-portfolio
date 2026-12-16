export const STATUS = {
  RECEBIDO: {
    rotulo: "Recebido",
    coluna: "Novos",
    classe: "bg-pitanga-100 text-pitanga-700",
    acao: { rotulo: "Iniciar preparo", proximo: "EM_PREPARO" },
  },
  EM_PREPARO: {
    rotulo: "Em preparo",
    coluna: "Em preparo",
    classe: "bg-creme-200 text-acai-900",
    acao: { rotulo: "Marcar como pronto", proximo: "PRONTO" },
  },
  PRONTO: {
    rotulo: "Pronto",
    coluna: "Prontos",
    classe: "bg-kiwi-100 text-kiwi-700",
    acao: { rotulo: "Marcar como entregue", proximo: "ENTREGUE" },
  },
  SAIU_ENTREGA: {
    rotulo: "Saiu para entrega",
    coluna: "Saiu para entrega",
    classe: "bg-sky-100 text-sky-900",
    acao: { rotulo: "Marcar como entregue", proximo: "ENTREGUE" },
  },
  ENTREGUE: { rotulo: "Entregue", coluna: "Entregues", classe: "bg-acai-100 text-acai-800", acao: null },
  CANCELADO: { rotulo: "Cancelado", coluna: "Cancelados", classe: "bg-red-100 text-red-800", acao: null },
};

export const COLUNAS_ABERTAS = ["RECEBIDO", "EM_PREPARO", "PRONTO", "SAIU_ENTREGA"];

/** Botão principal do pedido: no delivery, depois de pronto vem "Saiu para entrega". */
export function acaoDoPedido(status, tipoEntrega) {
  if (status === "PRONTO" && tipoEntrega === "DELIVERY") {
    return { rotulo: "Saiu para entrega", proximo: "SAIU_ENTREGA" };
  }
  if (status === "PRONTO") return { rotulo: "Marcar como retirado", proximo: "ENTREGUE" };
  return STATUS[status]?.acao || null;
}
export const PODE_CANCELAR = new Set(["RECEBIDO", "EM_PREPARO", "PRONTO", "SAIU_ENTREGA", "ENTREGUE"]);

export const PAGAMENTOS = {
  PIX: "PIX",
  DINHEIRO: "Dinheiro",
  CARTAO_CREDITO: "Cartão de crédito",
  CARTAO_DEBITO: "Cartão de débito",
};

export const ENTREGAS = { DELIVERY: "Delivery", RETIRADA: "Retirada no balcão" };

export const PAPEIS = { administrador: "Administrador", atendente: "Atendente" };

/** A listagem do backend antigo não trazia o número; cai para o id em vez de mostrar "undefined". */
export const numeroDoPedido = (pedido) => pedido.numero || `#${pedido.id}`;
