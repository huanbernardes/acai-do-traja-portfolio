const { Errors } = require("../../utils/AppError");

const FUSO_LOJA = "America/Fortaleza";
const UM_DIA = 24 * 60 * 60 * 1000;

function hojeNaLoja() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO_LOJA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function dataValida(valor) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor || "")) return false;
  const data = new Date(`${valor}T00:00:00.000Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === valor;
}

function periodoDashboard(query = {}) {
  const hoje = hojeNaLoja();
  const inicio = typeof query.inicio === "string" && query.inicio ? query.inicio : `${hoje.slice(0, 8)}01`;
  const fim = typeof query.fim === "string" && query.fim ? query.fim : hoje;

  if (!dataValida(inicio) || !dataValida(fim)) {
    throw Errors.requisicaoInvalida("Informe o período no formato AAAA-MM-DD.");
  }

  const inicioUtc = new Date(`${inicio}T00:00:00.000Z`);
  const fimUtc = new Date(`${fim}T00:00:00.000Z`);
  const dias = Math.round((fimUtc - inicioUtc) / UM_DIA) + 1;
  if (dias <= 0) throw Errors.requisicaoInvalida("A data inicial deve ser anterior à data final.");
  if (dias > 366) throw Errors.requisicaoInvalida("O período máximo do dashboard é de 366 dias.");

  return { inicio, fim };
}

function numero(valor) {
  return Number(valor) || 0;
}

async function consultarResumoHoje(pool) {
  const { rows } = await pool.query(`
    WITH limites AS (
      SELECT
        date_trunc('day', now() AT TIME ZONE '${FUSO_LOJA}')
          AT TIME ZONE '${FUSO_LOJA}' AS inicio,
        (date_trunc('day', now() AT TIME ZONE '${FUSO_LOJA}') + interval '1 day')
          AT TIME ZONE '${FUSO_LOJA}' AS fim
    )
    SELECT
      COUNT(*) FILTER (WHERE criado_em >= limites.inicio AND criado_em < limites.fim)::int AS total,
      COUNT(*) FILTER (WHERE status = 'RECEBIDO' AND criado_em >= limites.inicio AND criado_em < limites.fim)::int AS recebidos,
      COUNT(*) FILTER (WHERE status = 'EM_PREPARO' AND criado_em >= limites.inicio AND criado_em < limites.fim)::int AS em_preparo,
      COUNT(*) FILTER (WHERE status = 'PRONTO' AND criado_em >= limites.inicio AND criado_em < limites.fim)::int AS prontos,
      COUNT(*) FILTER (WHERE status = 'SAIU_ENTREGA' AND criado_em >= limites.inicio AND criado_em < limites.fim)::int AS em_entrega,
      COUNT(*) FILTER (WHERE status = 'ENTREGUE' AND entregue_em >= limites.inicio AND entregue_em < limites.fim)::int AS entregues,
      COUNT(*) FILTER (WHERE status = 'CANCELADO' AND criado_em >= limites.inicio AND criado_em < limites.fim)::int AS cancelados,
      COALESCE(SUM(valor_total) FILTER (
        WHERE status = 'ENTREGUE' AND entregue_em >= limites.inicio AND entregue_em < limites.fim
      ), 0) AS faturamento
    FROM pedidos
    CROSS JOIN limites
  `);

  return {
    ...rows[0],
    faturamento: numero(rows[0].faturamento),
  };
}

async function consultarDashboard(pool, inicio, fim) {
  const intervaloCriacao = `(criado_em AT TIME ZONE '${FUSO_LOJA}')::date BETWEEN $1::date AND $2::date`;
  const intervaloEntrega = `(entregue_em AT TIME ZONE '${FUSO_LOJA}')::date BETWEEN $1::date AND $2::date`;

  const [resumoResult, diasResult, pagamentosResult, itensVendidosResult] = await Promise.all([
    pool.query(
      `SELECT
        COUNT(*) FILTER (WHERE ${intervaloCriacao})::int AS pedidos_criados,
        COUNT(*) FILTER (WHERE status = 'CANCELADO' AND ${intervaloCriacao})::int AS cancelados,
        COUNT(*) FILTER (
          WHERE status IN ('RECEBIDO', 'EM_PREPARO', 'PRONTO', 'SAIU_ENTREGA') AND ${intervaloCriacao}
        )::int AS em_aberto,
        COUNT(*) FILTER (WHERE status = 'ENTREGUE' AND ${intervaloEntrega})::int AS vendas_entregues,
        COALESCE(SUM(valor_total) FILTER (
          WHERE status = 'ENTREGUE' AND ${intervaloEntrega}
        ), 0) AS faturamento
      FROM pedidos`,
      [inicio, fim],
    ),
    pool.query(
      `WITH calendario AS (
        SELECT generate_series($1::date, $2::date, interval '1 day')::date AS data
      ), criados AS (
        SELECT
          (criado_em AT TIME ZONE '${FUSO_LOJA}')::date AS data,
          COUNT(*)::int AS pedidos_criados,
          COUNT(*) FILTER (WHERE status = 'CANCELADO')::int AS cancelados
        FROM pedidos
        WHERE ${intervaloCriacao}
        GROUP BY 1
      ), entregues AS (
        SELECT
          (entregue_em AT TIME ZONE '${FUSO_LOJA}')::date AS data,
          COUNT(*)::int AS vendas_entregues,
          COALESCE(SUM(valor_total), 0) AS faturamento
        FROM pedidos
        WHERE status = 'ENTREGUE' AND ${intervaloEntrega}
        GROUP BY 1
      )
      SELECT
        calendario.data::text,
        COALESCE(criados.pedidos_criados, 0)::int AS pedidos_criados,
        COALESCE(entregues.vendas_entregues, 0)::int AS vendas_entregues,
        COALESCE(criados.cancelados, 0)::int AS cancelados,
        COALESCE(entregues.faturamento, 0) AS faturamento
      FROM calendario
      LEFT JOIN criados USING (data)
      LEFT JOIN entregues USING (data)
      ORDER BY calendario.data`,
      [inicio, fim],
    ),
    pool.query(
      `SELECT
        forma_pagamento,
        COUNT(*)::int AS vendas,
        COALESCE(SUM(valor_total), 0) AS faturamento
      FROM pedidos
      WHERE status = 'ENTREGUE' AND ${intervaloEntrega}
      GROUP BY forma_pagamento
      ORDER BY faturamento DESC, forma_pagamento`,
      [inicio, fim],
    ),
    pool.query(
      `SELECT
        item.produto_nome_snapshot AS produto_nome,
        item.produto_tipo_snapshot AS produto_tipo,
        item.nome_snapshot AS tamanho_nome,
        SUM(item.quantidade)::int AS quantidade
      FROM itens_pedido item
      JOIN pedidos pedido ON pedido.id = item.pedido_id
      WHERE pedido.status = 'ENTREGUE'
        AND (pedido.entregue_em AT TIME ZONE '${FUSO_LOJA}')::date BETWEEN $1::date AND $2::date
      GROUP BY item.produto_nome_snapshot, item.produto_tipo_snapshot, item.nome_snapshot
      ORDER BY
        item.produto_nome_snapshot,
        CASE upper(item.nome_snapshot)
          WHEN 'PP' THEN 1
          WHEN 'P' THEN 2
          WHEN 'M' THEN 3
          WHEN 'G' THEN 4
          WHEN 'GG' THEN 5
          ELSE 6
        END,
        item.nome_snapshot`,
      [inicio, fim],
    ),
  ]);

  const bruto = resumoResult.rows[0];
  const vendasEntregues = numero(bruto.vendas_entregues);
  const faturamento = numero(bruto.faturamento);

  return {
    periodo: { inicio, fim },
    resumo: {
      pedidos_criados: numero(bruto.pedidos_criados),
      vendas_entregues: vendasEntregues,
      cancelados: numero(bruto.cancelados),
      em_aberto: numero(bruto.em_aberto),
      faturamento,
      ticket_medio: vendasEntregues ? faturamento / vendasEntregues : 0,
    },
    por_dia: diasResult.rows.map((dia) => ({
      ...dia,
      pedidos_criados: numero(dia.pedidos_criados),
      vendas_entregues: numero(dia.vendas_entregues),
      cancelados: numero(dia.cancelados),
      faturamento: numero(dia.faturamento),
    })),
    formas_pagamento: pagamentosResult.rows.map((forma) => ({
      ...forma,
      vendas: numero(forma.vendas),
      faturamento: numero(forma.faturamento),
    })),
    itens_vendidos: itensVendidosResult.rows.map((item) => ({
      ...item,
      quantidade: numero(item.quantidade),
    })),
  };
}

module.exports = { consultarDashboard, consultarResumoHoje, dataValida, periodoDashboard };
