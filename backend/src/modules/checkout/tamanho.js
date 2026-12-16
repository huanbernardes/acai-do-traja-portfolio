const { Errors } = require("../../utils/AppError");
const { regrasValidas } = require("../catalogo/regras");

async function buscarTamanho(conn, tamanhoId) {
  const result = await conn.query(
    `SELECT t.id, t.nome, t.volume_ml, t.preco, p.nome AS produto_nome, p.tipo, r.max_frutas, r.max_caldas, r.max_acompanhamentos
     FROM tamanhos t JOIN produtos p ON p.id = t.produto_id
     LEFT JOIN regras_tamanho r ON r.tamanho_id = t.id
     WHERE t.id = $1 AND t.ativo = TRUE AND p.ativo = TRUE`,
    [tamanhoId]
  );
  if (!result.rows.length) throw Errors.requisicaoInvalida("Um item do carrinho não está mais disponível.");
  if (!regrasValidas(result.rows[0], result.rows[0].tipo)) {
    throw Errors.requisicaoInvalida("Um tamanho está com as regras de montagem incompletas. Atualize o cardápio ou entre em contato com a loja.");
  }
  return result.rows[0];
}

module.exports = { buscarTamanho };
