const express = require("express");
const { pool } = require("../../config/db");
const { verifyToken, loadUsuario, requireAtivo, requireSenhaAtualizada } = require("../../middlewares/auth");
const { requireRole } = require("../../middlewares/rbac");
const rateLimiters = require("../../middlewares/rateLimiters");
const { Errors } = require("../../utils/AppError");
const { textoObrigatorio, textoOpcional } = require("../../utils/validacao");
const { CAMPOS, normalizarCodigo, salvarPromocao } = require("./service");

const router = express.Router();
const protecao = [verifyToken, loadUsuario, requireAtivo, rateLimiters.autenticado, requireSenhaAtualizada, requireRole("administrador")];
const booleano = (valor, padrao) => valor === undefined ? padrao : valor;
const numero = (valor, campo, { minimo = 0, maximo = Number.MAX_SAFE_INTEGER, inteiro = false, nulo = false } = {}) => {
  if (nulo && (valor === null || valor === "" || valor === undefined)) return null;
  const n = Number(valor);
  if (!Number.isFinite(n) || n < minimo || n > maximo || (inteiro && !Number.isSafeInteger(n))) throw Errors.requisicaoInvalida(`${campo} inválido.`);
  return n;
};
const data = (valor, campo) => {
  if (valor === null || valor === "" || valor === undefined) return null;
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) throw Errors.requisicaoInvalida(`${campo} inválida.`);
  return d.toISOString();
};
const informadoOuAnterior = (body, campo, anterior) => Object.prototype.hasOwnProperty.call(body || {}, campo) ? body[campo] : anterior?.[campo];

function validar(body, anterior = null) {
  const tipo = anterior?.tipo || body?.tipo;
  if (!['COMBO', 'CUPOM'].includes(tipo)) throw Errors.requisicaoInvalida("Tipo de promoção inválido.");
  const comum = {
    tipo,
    titulo: textoObrigatorio(body?.titulo ?? anterior?.titulo, "Título", 100),
    descricao: textoOpcional(informadoOuAnterior(body, "descricao", anterior), "Descrição", 250),
    imagem_url: textoOpcional(informadoOuAnterior(body, "imagem_url", anterior), "URL da imagem", 500),
    pedido_minimo: numero(informadoOuAnterior(body, "pedido_minimo", anterior) ?? 0, "Pedido mínimo"),
    limite_usos: numero(informadoOuAnterior(body, "limite_usos", anterior), "Limite de usos", { minimo: 1, inteiro: true, nulo: true }),
    max_aplicacoes_pedido: numero(body?.max_aplicacoes_pedido ?? anterior?.max_aplicacoes_pedido ?? 1, "Máximo por pedido", { minimo: 1, maximo: 20, inteiro: true }),
    exibir_inicio: booleano(body?.exibir_inicio, anterior?.exibir_inicio ?? true),
    inicio_em: data(informadoOuAnterior(body, "inicio_em", anterior), "Data inicial"),
    fim_em: data(informadoOuAnterior(body, "fim_em", anterior), "Data final"),
    ativo: booleano(body?.ativo, anterior?.ativo ?? true),
  };
  if (typeof comum.exibir_inicio !== "boolean" || typeof comum.ativo !== "boolean") throw Errors.requisicaoInvalida("Disponibilidade inválida.");
  if (comum.inicio_em && comum.fim_em && comum.inicio_em >= comum.fim_em) throw Errors.requisicaoInvalida("A data final deve ser posterior à inicial.");
  if (tipo === "COMBO") return {
    ...comum, codigo: null,
    tamanho_id: numero(body?.tamanho_id ?? anterior?.tamanho_id, "Tamanho", { minimo: 1, inteiro: true }),
    quantidade_combo: numero(body?.quantidade_combo ?? anterior?.quantidade_combo, "Quantidade do combo", { minimo: 1, maximo: 20, inteiro: true }),
    preco_promocional: numero(body?.preco_promocional ?? anterior?.preco_promocional, "Preço promocional", { minimo: 0.01 }),
    desconto_tipo: null, desconto_valor: null, desconto_maximo: null,
  };
  const descontoTipo = body?.desconto_tipo ?? anterior?.desconto_tipo;
  if (!['PERCENTUAL', 'VALOR_FIXO'].includes(descontoTipo)) throw Errors.requisicaoInvalida("Tipo de desconto inválido.");
  const tamanhoInformado = informadoOuAnterior(body, "tamanho_id", anterior);
  const tamanhoId = anterior && tamanhoInformado == null
    ? null
    : numero(tamanhoInformado, "Tamanho", { minimo: 1, inteiro: true });
  return {
    ...comum,
    codigo: normalizarCodigo(body?.codigo ?? anterior?.codigo),
    tamanho_id: tamanhoId, quantidade_combo: null, preco_promocional: null,
    desconto_tipo: descontoTipo,
    desconto_valor: numero(body?.desconto_valor ?? anterior?.desconto_valor, "Desconto", { minimo: 0.01, maximo: descontoTipo === 'PERCENTUAL' ? 100 : Number.MAX_SAFE_INTEGER }),
    desconto_maximo: descontoTipo === 'PERCENTUAL' ? numero(informadoOuAnterior(body, "desconto_maximo", anterior), "Desconto máximo", { minimo: 0.01, nulo: true }) : null,
  };
}

router.get("/", protecao, async (req, res, next) => {
  try { res.json({ promocoes: (await pool.query(`SELECT ${CAMPOS} FROM promocoes ORDER BY ativo DESC,id`)).rows }); }
  catch (erro) { next(erro); }
});
router.post("/", protecao, async (req, res, next) => {
  try { res.status(201).json({ promocao: await salvarPromocao(pool, null, validar(req.body), req.usuario.id) }); }
  catch (erro) { next(erro); }
});
router.patch("/:id", protecao, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) throw Errors.requisicaoInvalida("Promoção inválida.");
    const atual = (await pool.query("SELECT * FROM promocoes WHERE id=$1", [id])).rows[0];
    if (!atual) throw Errors.naoEncontrado("Promoção não encontrada.");
    res.json({ promocao: await salvarPromocao(pool, id, validar(req.body, atual), req.usuario.id) });
  } catch (erro) { next(erro); }
});

module.exports = router;
