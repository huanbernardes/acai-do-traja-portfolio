const { randomUUID } = require("node:crypto");
const { Errors } = require("../../utils/AppError");
const { registrarAuditoria } = require("../../utils/auditoria");

const CAMPOS = `id, chave, tipo, titulo, descricao, imagem_url, codigo, tamanho_id,
  quantidade_combo, preco_promocional, desconto_tipo, desconto_valor,
  desconto_maximo, pedido_minimo, limite_usos, usos, max_aplicacoes_pedido,
  exibir_inicio, inicio_em, fim_em, ativo, criado_em, atualizado_em`;

const condicaoAtiva = (alias = "") => `${alias}ativo = TRUE
  AND (${alias}inicio_em IS NULL OR ${alias}inicio_em <= clock_timestamp())
  AND (${alias}fim_em IS NULL OR ${alias}fim_em > clock_timestamp())
  AND (${alias}limite_usos IS NULL OR ${alias}usos < ${alias}limite_usos)`;

function dinheiroCentavos(valor) {
  return Math.round(Number(valor || 0) * 100);
}

function normalizarCodigo(valor) {
  const codigo = String(valor || "").trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,30}$/.test(codigo)) {
    throw Errors.requisicaoInvalida("O cupom deve ter de 3 a 30 letras, números, _ ou -.");
  }
  return codigo;
}

function subtotalElegivelCupom(promocao, preparados, subtotalCentavos) {
  if (promocao.tamanho_id == null) return subtotalCentavos;
  return preparados
    .filter((item) => Number(item.tamanho.id) === Number(promocao.tamanho_id))
    .reduce((total, item) => total + dinheiroCentavos(item.valor_unitario) * Number(item.quantidade), 0);
}

function descontoDoCupom(promocao, subtotalCentavos, preparados = []) {
  if (subtotalCentavos < dinheiroCentavos(promocao.pedido_minimo)) {
    throw Errors.requisicaoInvalida(`Este cupom exige pedido mínimo de R$ ${Number(promocao.pedido_minimo).toFixed(2).replace(".", ",")}.`);
  }
  const subtotalElegivel = subtotalElegivelCupom(promocao, preparados, subtotalCentavos);
  if (subtotalElegivel <= 0) throw Errors.requisicaoInvalida("Este cupom não é válido para os itens do carrinho.");
  let desconto = promocao.desconto_tipo === "PERCENTUAL"
    ? Math.round(subtotalElegivel * Number(promocao.desconto_valor) / 100)
    : dinheiroCentavos(promocao.desconto_valor);
  if (promocao.desconto_maximo != null) desconto = Math.min(desconto, dinheiroCentavos(promocao.desconto_maximo));
  return Math.min(subtotalElegivel, Math.max(0, desconto));
}

function descontoDoCombo(promocao, preparados) {
  const elegiveis = preparados.filter((item) => Number(item.tamanho.id) === Number(promocao.tamanho_id));
  const unidades = elegiveis.reduce((total, item) => total + item.quantidade, 0);
  const quantidade = Number(promocao.quantidade_combo);
  const aplicacoes = Math.min(Math.floor(unidades / quantidade), Number(promocao.max_aplicacoes_pedido || 1));
  if (!aplicacoes) return 0;
  const precoBase = dinheiroCentavos(elegiveis[0].tamanho.preco);
  const porAplicacao = Math.max(0, precoBase * quantidade - dinheiroCentavos(promocao.preco_promocional));
  return porAplicacao * aplicacoes;
}

const beneficioPublico = (promocao, descontoCentavos) => ({
  id: Number(promocao.id),
  tipo: promocao.tipo,
  titulo: promocao.titulo,
  codigo: promocao.tipo === "CUPOM" ? promocao.codigo : null,
  valor_desconto: descontoCentavos / 100,
});

async function calcularMelhorBeneficio(conn, preparados, subtotalCentavos, cupomInformado) {
  const combos = await conn.query(`SELECT ${CAMPOS} FROM promocoes WHERE tipo='COMBO' AND ${condicaoAtiva()} ORDER BY id`);
  const candidatos = combos.rows
    .map((promocao) => ({ promocao, desconto: subtotalCentavos >= dinheiroCentavos(promocao.pedido_minimo) ? descontoDoCombo(promocao, preparados) : 0 }))
    .filter((item) => item.desconto > 0);

  if (cupomInformado) {
    const codigo = normalizarCodigo(cupomInformado);
    const cupom = await conn.query(`SELECT ${CAMPOS} FROM promocoes WHERE tipo='CUPOM' AND lower(codigo)=lower($1) AND ${condicaoAtiva()}`, [codigo]);
    if (!cupom.rows.length) throw Errors.requisicaoInvalida("Cupom inválido, esgotado ou fora da validade.");
    candidatos.push({ promocao: cupom.rows[0], desconto: descontoDoCupom(cupom.rows[0], subtotalCentavos, preparados) });
  }

  candidatos.sort((a, b) => b.desconto - a.desconto || Number(a.promocao.id) - Number(b.promocao.id));
  const melhor = candidatos[0];
  return melhor ? { promocao: melhor.promocao, publico: beneficioPublico(melhor.promocao, melhor.desconto), descontoCentavos: melhor.desconto } : null;
}

async function registrarUtilizacao(conn, beneficio, pedidoId) {
  if (!beneficio) return;
  // A validade deve ser avaliada depois de qualquer espera pelo registro.
  await conn.query("SELECT id FROM promocoes WHERE id=$1 FOR UPDATE", [beneficio.promocao.id]);
  const atualizada = await conn.query(
    `UPDATE promocoes AS p SET usos=p.usos+1, atualizado_em=now()
     WHERE p.id=$1 AND ${condicaoAtiva("p.")}
       AND NOT EXISTS (
         SELECT 1 FROM jsonb_populate_record(NULL::promocoes, $2::jsonb) AS cotada
         WHERE (p.tipo,p.titulo,p.codigo,p.tamanho_id,p.quantidade_combo,p.preco_promocional,
                p.desconto_tipo,p.desconto_valor,p.desconto_maximo,p.pedido_minimo,
                p.max_aplicacoes_pedido)
           IS DISTINCT FROM
               (cotada.tipo,cotada.titulo,cotada.codigo,cotada.tamanho_id,cotada.quantidade_combo,cotada.preco_promocional,
                cotada.desconto_tipo,cotada.desconto_valor,cotada.desconto_maximo,cotada.pedido_minimo,
                cotada.max_aplicacoes_pedido)
       ) RETURNING p.id`,
    [beneficio.promocao.id, JSON.stringify(beneficio.promocao)],
  );
  if (!atualizada.rows.length) throw Errors.conflito("A promoção mudou ou acabou enquanto o pedido era confirmado. Revise o total.");
  await conn.query(
    `INSERT INTO promocao_utilizacoes(promocao_id,pedido_id,titulo_snapshot,codigo_snapshot,desconto_snapshot)
     VALUES($1,$2,$3,$4,$5)`,
    [beneficio.promocao.id, pedidoId, beneficio.promocao.titulo, beneficio.promocao.codigo, beneficio.descontoCentavos / 100],
  );
}

async function listarPublicas(conn) {
  const { rows } = await conn.query(
    `SELECT p.id,p.tipo,p.titulo,p.descricao,p.imagem_url,p.codigo,p.tamanho_id,
            p.quantidade_combo,p.preco_promocional,p.desconto_tipo,p.desconto_valor,
            p.desconto_maximo,p.pedido_minimo,p.inicio_em,p.fim_em,
            t.nome AS tamanho_nome,pr.nome AS produto_nome
     FROM promocoes p
     LEFT JOIN tamanhos t ON t.id=p.tamanho_id
     LEFT JOIN produtos pr ON pr.id=t.produto_id
     WHERE p.exibir_inicio=TRUE AND ${condicaoAtiva("p.")}
     ORDER BY p.id`,
  );
  return rows.map((p) => ({
    ...p,
    preco_promocional: p.preco_promocional == null ? null : Number(p.preco_promocional),
    desconto_valor: p.desconto_valor == null ? null : Number(p.desconto_valor),
    desconto_maximo: p.desconto_maximo == null ? null : Number(p.desconto_maximo),
    pedido_minimo: Number(p.pedido_minimo),
  }));
}

function snapshot(promocao) {
  if (!promocao) return null;
  return Object.fromEntries(["tipo", "titulo", "descricao", "imagem_url", "codigo", "tamanho_id", "quantidade_combo", "preco_promocional", "desconto_tipo", "desconto_valor", "desconto_maximo", "pedido_minimo", "limite_usos", "max_aplicacoes_pedido", "exibir_inicio", "inicio_em", "fim_em", "ativo"].map((campo) => [campo, promocao[campo]]));
}

async function salvarPromocao(pool, id, campos, usuarioId) {
  const conn = await pool.connect();
  try {
    await conn.query("BEGIN");
    const anterior = id ? (await conn.query("SELECT * FROM promocoes WHERE id=$1 FOR UPDATE", [id])).rows[0] : null;
    if (id && !anterior) throw Errors.naoEncontrado("Promoção não encontrada.");
    const dados = { ...(anterior || {}), ...campos };
    if (dados.tamanho_id != null) {
      const tamanho = (await conn.query("SELECT preco FROM tamanhos WHERE id=$1", [dados.tamanho_id])).rows[0];
      if (!tamanho) throw Errors.requisicaoInvalida("O tamanho escolhido não existe.");
      if (dados.tipo === "COMBO" && dinheiroCentavos(dados.preco_promocional) >= dinheiroCentavos(tamanho.preco) * Number(dados.quantidade_combo)) {
        throw Errors.requisicaoInvalida("O preço do combo deve ser menor que a soma dos preços-base.");
      }
    }
    const result = id
      ? await conn.query(
        `UPDATE promocoes SET titulo=$1,descricao=$2,imagem_url=$3,codigo=$4,tamanho_id=$5,
          quantidade_combo=$6,preco_promocional=$7,desconto_tipo=$8,desconto_valor=$9,
          desconto_maximo=$10,pedido_minimo=$11,limite_usos=$12,max_aplicacoes_pedido=$13,
          exibir_inicio=$14,inicio_em=$15,fim_em=$16,ativo=$17,atualizado_em=now()
         WHERE id=$18 RETURNING *`,
        [dados.titulo,dados.descricao,dados.imagem_url,dados.codigo,dados.tamanho_id,dados.quantidade_combo,dados.preco_promocional,dados.desconto_tipo,dados.desconto_valor,dados.desconto_maximo,dados.pedido_minimo,dados.limite_usos,dados.max_aplicacoes_pedido,dados.exibir_inicio,dados.inicio_em,dados.fim_em,dados.ativo,id],
      )
      : await conn.query(
        `INSERT INTO promocoes(chave,tipo,titulo,descricao,imagem_url,codigo,tamanho_id,quantidade_combo,
          preco_promocional,desconto_tipo,desconto_valor,desconto_maximo,pedido_minimo,limite_usos,
          max_aplicacoes_pedido,exibir_inicio,inicio_em,fim_em,ativo)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING *`,
        [`admin-${randomUUID()}`,dados.tipo,dados.titulo,dados.descricao,dados.imagem_url,dados.codigo,dados.tamanho_id,dados.quantidade_combo,dados.preco_promocional,dados.desconto_tipo,dados.desconto_valor,dados.desconto_maximo,dados.pedido_minimo,dados.limite_usos,dados.max_aplicacoes_pedido,dados.exibir_inicio,dados.inicio_em,dados.fim_em,dados.ativo],
      );
    const promocao = result.rows[0];
    await registrarAuditoria({ usuarioId, acao: id ? "PROMOCAO_ALTERADA" : "PROMOCAO_CRIADA", entidade: "promocoes", entidadeId: promocao.id, antes: snapshot(anterior), depois: snapshot(promocao) }, conn);
    await conn.query("COMMIT");
    return promocao;
  } catch (erro) {
    await conn.query("ROLLBACK");
    throw erro;
  } finally { conn.release(); }
}

module.exports = { calcularMelhorBeneficio, descontoDoCombo, descontoDoCupom, listarPublicas, normalizarCodigo, registrarUtilizacao, salvarPromocao, CAMPOS };
