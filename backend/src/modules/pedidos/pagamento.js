const { Errors } = require("../../utils/AppError");
const { registrarAuditoria } = require("../../utils/auditoria");

async function confirmarPagamentoPix(pool, { id, usuario }) {
  const conn = await pool.connect();
  try {
    await conn.query("BEGIN");
    const atual = await conn.query(
      `SELECT *
       FROM pedidos WHERE id = $1 FOR UPDATE`,
      [id],
    );
    if (!atual.rows.length) throw Errors.naoEncontrado("Pedido não encontrado.");

    const pedido = atual.rows[0];
    if (pedido.forma_pagamento !== "PIX") {
      throw Errors.requisicaoInvalida("Este pedido não utiliza Pix.");
    }
    if (pedido.status === "CANCELADO") {
      throw Errors.requisicaoInvalida("Não é possível confirmar o pagamento de um pedido cancelado.");
    }
    if (pedido.status_pagamento === "CONFIRMADO") {
      await conn.query("COMMIT");
      return pedido;
    }

    const atualizado = await conn.query(
      `UPDATE pedidos
       SET status_pagamento = 'CONFIRMADO', pagamento_confirmado_em = now(),
           pagamento_confirmado_por = $2, atualizado_em = now(),
           resposta_checkout = CASE
             WHEN resposta_checkout IS NULL THEN NULL
             ELSE jsonb_set(resposta_checkout, '{pedido,status_pagamento}', '"CONFIRMADO"'::jsonb, true)
           END
       WHERE id = $1
       RETURNING *`,
      [id, usuario.id],
    );

    await registrarAuditoria({
      usuarioId: usuario.id,
      acao: "PAGAMENTO_PIX_CONFIRMADO",
      entidade: "pedidos",
      entidadeId: id,
      antes: { numero: pedido.numero, status_pagamento: pedido.status_pagamento },
      depois: { numero: pedido.numero, status_pagamento: "CONFIRMADO" },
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

module.exports = { confirmarPagamentoPix };
