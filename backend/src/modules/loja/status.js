const { pool } = require("../../config/db");
const { Errors } = require("../../utils/AppError");
const { registrarAuditoria } = require("../../utils/auditoria");
const { statusLoja: statusPorHorario } = require("../checkout/horario");

const MODOS = new Set(["AUTOMATICO", "ABERTA", "FECHADA"]);

function combinarStatus(horario, modo = "AUTOMATICO") {
  const aberto = modo === "ABERTA" ? true : modo === "FECHADA" ? false : horario.aberto;
  return {
    ...horario,
    aberto,
    modo,
    automatico_aberto: horario.aberto,
    mensagem: aberto
      ? modo === "ABERTA" ? "Aberto manualmente" : "Aberto agora"
      : modo === "FECHADA" ? "Fechado manualmente" : "Que pena, no momento não estamos atendendo.",
  };
}

async function consultarStatusLoja(conn = pool, { data, env, bloquear = false } = {}) {
  const horario = statusPorHorario(data, env);
  const result = await conn.query(`SELECT modo_funcionamento FROM configuracoes_loja WHERE id=1${bloquear ? " FOR SHARE" : ""}`);
  return combinarStatus(horario, result.rows[0]?.modo_funcionamento || "AUTOMATICO");
}

async function alterarModoLoja(conn, { modo, usuarioId }) {
  let transacaoIniciada = false;
  try {
    if (!MODOS.has(modo)) throw Errors.requisicaoInvalida("Modo de funcionamento inválido.");
    await conn.query("BEGIN");
    transacaoIniciada = true;
    const atual = await conn.query("SELECT modo_funcionamento FROM configuracoes_loja WHERE id=1 FOR UPDATE");
    const anterior = atual.rows[0]?.modo_funcionamento || "AUTOMATICO";
    const result = await conn.query(
      `INSERT INTO configuracoes_loja (id, modo_funcionamento, atualizado_por, atualizado_em)
       VALUES (1, $1, $2, now())
       ON CONFLICT (id) DO UPDATE
       SET modo_funcionamento=EXCLUDED.modo_funcionamento,
           atualizado_por=EXCLUDED.atualizado_por,
           atualizado_em=now()
       RETURNING modo_funcionamento`,
      [modo, usuarioId],
    );
    await registrarAuditoria({
      usuarioId,
      acao: "MODO_LOJA_ALTERADO",
      entidade: "configuracoes_loja",
      entidadeId: 1,
      antes: { modo_funcionamento: anterior },
      depois: { modo_funcionamento: modo },
    }, conn);
    await conn.query("COMMIT");
    return result.rows[0].modo_funcionamento;
  } catch (erro) {
    if (transacaoIniciada) await conn.query("ROLLBACK");
    throw erro;
  } finally {
    conn.release?.();
  }
}

module.exports = { MODOS, alterarModoLoja, combinarStatus, consultarStatusLoja };
