const { Errors } = require("../../utils/AppError");
const { registrarAuditoria } = require("../../utils/auditoria");

// Cancelamento pode ser feito em qualquer etapa, inclusive depois da entrega.
// Retirada: PRONTO -> ENTREGUE. Delivery: PRONTO -> SAIU_ENTREGA -> ENTREGUE
// (ENTREGUE direto continua aceito para o delivery, caso a loja não use "saiu").
const TRANSICOES = {
  RECEBIDO: ["EM_PREPARO", "CANCELADO"],
  EM_PREPARO: ["PRONTO", "CANCELADO"],
  PRONTO: ["SAIU_ENTREGA", "ENTREGUE", "CANCELADO"],
  SAIU_ENTREGA: ["ENTREGUE", "CANCELADO"],
  ENTREGUE: ["CANCELADO"],
  CANCELADO: [],
};

/** Próximos status permitidos; "saiu para entrega" não existe para retirada. */
function proximosStatus(statusAtual, tipoEntrega) {
  const lista = TRANSICOES[statusAtual] || [];
  return tipoEntrega === "RETIRADA" ? lista.filter((status) => status !== "SAIU_ENTREGA") : lista;
}

function acaoAuditoria(statusAnterior, statusNovo) {
  if (statusNovo === "CANCELADO") return "PEDIDO_CANCELADO";
  if (statusAnterior === "CANCELADO") return "PEDIDO_REABERTO";
  return "PEDIDO_STATUS_ALTERADO";
}

async function alterarStatusPedido(pool, { id, status, usuario }) {
  const conn = await pool.connect();
  try {
    await conn.query("BEGIN");
    const atual = await conn.query(
      "SELECT id, numero, status, tipo_entrega, forma_pagamento, status_pagamento FROM pedidos WHERE id = $1 FOR UPDATE",
      [id],
    );
    if (!atual.rows.length) {
      throw Errors.naoEncontrado("Pedido não encontrado.");
    }

    const pedidoAtual = atual.rows[0];
    const permitidos = usuario.role === "administrador"
      ? Object.keys(TRANSICOES).filter((alvo) => alvo !== pedidoAtual.status
        && !(pedidoAtual.tipo_entrega === "RETIRADA" && alvo === "SAIU_ENTREGA"))
      : proximosStatus(pedidoAtual.status, pedidoAtual.tipo_entrega);

    if (!permitidos.includes(status)) {
      throw Errors.requisicaoInvalida(
        `Não é possível alterar o pedido de ${pedidoAtual.status} para ${status}.`,
      );
    }

    const atualizado = await conn.query(
      `UPDATE pedidos
       SET status = $1,
           atualizado_em = now(),
           entregue_em = CASE
             WHEN $1 = 'ENTREGUE' THEN COALESCE(entregue_em, now())
             WHEN $1 IN ('RECEBIDO', 'EM_PREPARO', 'PRONTO', 'SAIU_ENTREGA') THEN NULL
             ELSE entregue_em
           END,
           em_preparo_em = CASE
             WHEN $1 = 'EM_PREPARO' THEN COALESCE(em_preparo_em, now())
             WHEN $1 = 'RECEBIDO' THEN NULL
             ELSE em_preparo_em
           END,
           pronto_em = CASE
             WHEN $1 = 'PRONTO' THEN COALESCE(pronto_em, now())
             WHEN $1 IN ('RECEBIDO', 'EM_PREPARO') THEN NULL
             ELSE pronto_em
           END,
           saiu_entrega_em = CASE
             WHEN $1 = 'SAIU_ENTREGA' THEN COALESCE(saiu_entrega_em, now())
             WHEN $1 IN ('RECEBIDO', 'EM_PREPARO', 'PRONTO') THEN NULL
             ELSE saiu_entrega_em
           END,
           cancelado_em = CASE
             WHEN $1 = 'CANCELADO' THEN now()
             ELSE NULL
           END
       WHERE id = $2 AND status = $3
       RETURNING *`,
      [status, id, pedidoAtual.status],
    );

    if (!atualizado.rows.length) {
      throw Errors.conflito("O pedido foi atualizado por outra pessoa. Atualize o painel e tente novamente.");
    }

    await registrarAuditoria({
      usuarioId: usuario.id,
      acao: acaoAuditoria(pedidoAtual.status, status),
      entidade: "pedidos",
      entidadeId: id,
      antes: { numero: pedidoAtual.numero, status: pedidoAtual.status },
      depois: { numero: pedidoAtual.numero, status },
    }, conn);

    await conn.query("COMMIT");
    return atualizado.rows[0];
  } catch (erro) {
    await conn.query("ROLLBACK");
    throw erro;
  } finally {
    conn.release();
  }
}

module.exports = { TRANSICOES, proximosStatus, alterarStatusPedido, acaoAuditoria };
