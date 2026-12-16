const { Errors } = require("../../utils/AppError");
const { registrarAuditoria } = require("../../utils/auditoria");
const { validarRegras } = require("./regras");

const snapshotTamanho = (tamanho, regras) => ({
  produto_id: tamanho.produto_id,
  nome: tamanho.nome,
  volume_ml: tamanho.volume_ml,
  preco: tamanho.preco == null ? null : Number(tamanho.preco),
  imagem_url: tamanho.imagem_url,
  ativo: tamanho.ativo,
  regras: regras || null,
});

// A mesma transação salva o tamanho e seus limites; nunca publica metade do cadastro.
async function salvarTamanho(pool, id, campos, { usuarioId } = {}) {
  const conn = await pool.connect();
  try {
    await conn.query("BEGIN");
    let atual;
    if (id) {
      const result = await conn.query("SELECT t.*, p.tipo FROM tamanhos t JOIN produtos p ON p.id=t.produto_id WHERE t.id=$1 FOR UPDATE OF t", [id]);
      atual = result.rows[0];
      if (!atual) throw Errors.naoEncontrado("Tamanho não encontrado.");
    } else {
      const result = await conn.query("SELECT tipo FROM produtos WHERE id=$1", [campos.produto_id]);
      if (!result.rows.length) throw Errors.naoEncontrado("Produto não encontrado.");
      atual = result.rows[0];
    }
    const existente = id ? (await conn.query("SELECT max_frutas,max_caldas,max_acompanhamentos FROM regras_tamanho WHERE tamanho_id=$1", [id])).rows[0] : null;
    const regras = campos.regras === undefined ? existente : validarRegras(campos.regras, atual.tipo);
    // Permite desativar um legado incompleto para retirá-lo de circulação.
    if (!id || (campos.ativo ?? atual.ativo)) validarRegras(regras, atual.tipo);
    const result = id
      ? await conn.query(
        `UPDATE tamanhos
         SET nome=COALESCE($1,nome), preco=COALESCE($2,preco), ativo=COALESCE($3,ativo),
             imagem_url=CASE WHEN $4::boolean THEN $5 ELSE imagem_url END
         WHERE id=$6 RETURNING *`,
        [campos.nome ?? null, campos.preco ?? null, campos.ativo ?? null,
          campos.imagem_url !== undefined, campos.imagem_url ?? null, id],
      )
      : await conn.query(
        "INSERT INTO tamanhos(produto_id,nome,volume_ml,preco,imagem_url) VALUES($1,$2,$3,$4,$5) RETURNING *",
        [campos.produto_id, campos.nome, campos.volume_ml, campos.preco, campos.imagem_url ?? null],
      );
    const tamanho = result.rows[0];
    if (campos.regras !== undefined) {
      await conn.query(`INSERT INTO regras_tamanho(tamanho_id,max_frutas,max_caldas,max_acompanhamentos)
        VALUES($1,$2,$3,$4) ON CONFLICT(tamanho_id) DO UPDATE SET
        max_frutas=EXCLUDED.max_frutas,max_caldas=EXCLUDED.max_caldas,max_acompanhamentos=EXCLUDED.max_acompanhamentos`,
      [tamanho.id, regras.max_frutas, regras.max_caldas, regras.max_acompanhamentos]);
    }
    if (usuarioId) {
      await registrarAuditoria({
        usuarioId,
        acao: id ? "TAMANHO_ALTERADO" : "TAMANHO_CRIADO",
        entidade: "tamanhos",
        entidadeId: tamanho.id,
        antes: id ? snapshotTamanho(atual, existente) : null,
        depois: snapshotTamanho(tamanho, regras),
      }, conn);
    }
    await conn.query("COMMIT");
    return { ...tamanho, regras: regras || null };
  } catch (erro) {
    await conn.query("ROLLBACK");
    throw erro;
  } finally {
    conn.release();
  }
}

module.exports = { salvarTamanho };
