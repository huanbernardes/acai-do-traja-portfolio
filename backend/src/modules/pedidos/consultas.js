const { Errors } = require("../../utils/AppError");

const RESUMO_PEDIDO = `SELECT
  p.id, p.numero, p.status, p.status_pagamento, p.tipo_entrega, p.forma_pagamento,
  p.subtotal, p.desconto, p.valor_total, p.taxa_pagamento, p.promocao_titulo_snapshot, p.cupom_codigo_snapshot,
  p.criado_em, p.entregue_em, p.endereco_entrega, p.troco_para,
  p.cliente_nome_snapshot AS cliente_nome,
  p.cliente_telefone_snapshot AS cliente_telefone,
  COALESCE(resumo.itens, '[]'::jsonb) AS itens_resumo
FROM pedidos p
LEFT JOIN LATERAL (
  SELECT jsonb_agg(
    jsonb_build_object(
      'produto_nome', item.produto_nome_snapshot,
      'produto_tipo', item.produto_tipo_snapshot,
      'tamanho_nome', item.nome_snapshot,
      'quantidade', item.quantidade,
      'valor', (
        item.preco_snapshot
        + COALESCE(valores.valor_demais, 0)
        + COALESCE(valores.maior_creme, 0)
      ) * item.quantidade
    ) ORDER BY item.id
  ) AS itens
  FROM itens_pedido item
  LEFT JOIN LATERAL (
    SELECT
      SUM(opcao.preco_snapshot * opcao.quantidade)
        FILTER (WHERE opcao.tipo <> 'CREME') AS valor_demais,
      MAX(opcao.preco_snapshot)
        FILTER (WHERE opcao.tipo = 'CREME') AS maior_creme
    FROM pedido_opcoes opcao
    WHERE opcao.item_pedido_id = item.id
  ) valores ON TRUE
  WHERE item.pedido_id = p.id
) resumo ON TRUE`;

const SQL_LISTAR_PEDIDOS = `${RESUMO_PEDIDO}
WHERE ($1::text IS NULL OR p.status = $1)
ORDER BY p.criado_em DESC
LIMIT 200`;

const SQL_HISTORICO_PEDIDOS = `WITH pedidos_resumidos AS (
  ${RESUMO_PEDIDO}
)
SELECT p.*, COUNT(*) OVER()::int AS total_registros
FROM pedidos_resumidos p
WHERE ($1::text IS NULL OR p.status = $1)
  AND ($2::date IS NULL OR (p.criado_em AT TIME ZONE 'America/Fortaleza')::date >= $2::date)
  AND ($3::date IS NULL OR (p.criado_em AT TIME ZONE 'America/Fortaleza')::date <= $3::date)
  AND (
    $4::text IS NULL
    OR p.numero ILIKE '%' || $4 || '%'
    OR p.cliente_nome ILIKE '%' || $4 || '%'
    OR p.cliente_telefone ILIKE '%' || $4 || '%'
    OR EXISTS (
      SELECT 1
      FROM logs_auditoria log
      JOIN usuarios operador ON operador.id = log.usuario_id
      WHERE log.entidade = 'pedidos'
        AND log.entidade_id = p.id
        AND (operador.nome ILIKE '%' || $4 || '%' OR operador.email ILIKE '%' || $4 || '%')
    )
  )
ORDER BY p.criado_em DESC
LIMIT $5 OFFSET $6`;

function dataValida(valor) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor || "")) return false;
  const data = new Date(`${valor}T00:00:00.000Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === valor;
}

function filtrosHistorico(query = {}, statusValidos = new Set()) {
  const status = typeof query.status === "string" && query.status.trim() ? query.status.trim() : null;
  if (status && !statusValidos.has(status)) throw Errors.requisicaoInvalida("Status de pedido inválido.");

  const inicio = typeof query.inicio === "string" && query.inicio ? query.inicio : null;
  const fim = typeof query.fim === "string" && query.fim ? query.fim : null;
  if ((inicio && !dataValida(inicio)) || (fim && !dataValida(fim))) {
    throw Errors.requisicaoInvalida("Informe o período no formato AAAA-MM-DD.");
  }
  if (inicio && fim && inicio > fim) throw Errors.requisicaoInvalida("A data inicial deve ser anterior à data final.");

  const buscaBruta = typeof query.busca === "string" ? query.busca.trim() : "";
  if (buscaBruta.length > 80) throw Errors.requisicaoInvalida("A busca deve ter no máximo 80 caracteres.");
  const pagina = Number(query.pagina || 1);
  const limite = Number(query.limite || 20);
  if (!Number.isSafeInteger(pagina) || pagina < 1 || !Number.isSafeInteger(limite) || limite < 1 || limite > 50) {
    throw Errors.requisicaoInvalida("Paginação inválida.");
  }

  const busca = buscaBruta ? buscaBruta.replace(/[\\%_]/g, "\\$&") : null;
  return { status, inicio, fim, busca, pagina, limite };
}

async function listarPedidos(pool, status = null) {
  const { rows } = await pool.query(SQL_LISTAR_PEDIDOS, [status]);
  return rows;
}

async function consultarHistorico(pool, filtros) {
  const deslocamento = (filtros.pagina - 1) * filtros.limite;
  const { rows } = await pool.query(SQL_HISTORICO_PEDIDOS, [
    filtros.status,
    filtros.inicio,
    filtros.fim,
    filtros.busca,
    filtros.limite,
    deslocamento,
  ]);
  const total = rows[0]?.total_registros || 0;
  return {
    pedidos: rows.map(({ total_registros, ...pedido }) => pedido),
    paginacao: { pagina: filtros.pagina, limite: filtros.limite, total },
  };
}

module.exports = {
  consultarHistorico,
  filtrosHistorico,
  listarPedidos,
  SQL_HISTORICO_PEDIDOS,
  SQL_LISTAR_PEDIDOS,
};
