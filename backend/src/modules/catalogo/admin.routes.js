const express = require("express");
const { pool } = require("../../config/db");
const { verifyToken, loadUsuario, requireAtivo, requireSenhaAtualizada } = require("../../middlewares/auth");
const { requireRole } = require("../../middlewares/rbac");
const rateLimiters = require("../../middlewares/rateLimiters");
const { Errors } = require("../../utils/AppError");
const { salvarTamanho } = require("./tamanhos");
const { criarProduto, atualizarProduto, criarOpcao, atualizarOpcao } = require("./admin.service");
const { LIMITES, textoObrigatorio, textoOpcional } = require("../../utils/validacao");

const router = express.Router();
const protecao = [verifyToken, loadUsuario, requireAtivo, rateLimiters.autenticado, requireSenhaAtualizada, requireRole("administrador")];
const TIPOS_PRODUTO = new Set(["ACAI_TIGELA", "ACAI_COM_CREME", "MELHORADO", "BROWNIE", "BEBIDA"]);
const TIPOS_OPCAO = new Set(["FRUTA", "CALDA", "ACOMPANHAMENTO", "CREME", "ADICIONAL", "ADICIONAL_COMUM"]);
const TIPOS_GRATIS = new Set(["FRUTA", "CALDA", "ACOMPANHAMENTO"]);
function idValido(valor) { return Number.isSafeInteger(Number(valor)) && Number(valor) > 0; }
function preco(valor, campo = "Preço", permitirGratis = false) { const numero = Number(valor); if (!Number.isFinite(numero) || (permitirGratis ? numero < 0 : numero <= 0)) throw Errors.requisicaoInvalida(`${campo} deve ser ${permitirGratis ? "zero ou positivo" : "positivo"}.`); return numero; }
function ativoValido(valor) { if (valor !== undefined && typeof valor !== "boolean") throw Errors.requisicaoInvalida("O campo ativo deve ser verdadeiro ou falso."); }
function ordemValida(valor) { const numero = Number(valor); if (!Number.isSafeInteger(numero) || numero < 0) throw Errors.requisicaoInvalida("A ordem deve ser um número inteiro não negativo."); return numero; }
function maxPorItemValido(valor) { const numero = Number(valor); if (!Number.isSafeInteger(numero) || numero < 1 || numero > 20) throw Errors.requisicaoInvalida("O máximo por item deve ser um inteiro entre 1 e 20."); return numero; }

router.get("/produtos", protecao, async (req, res, next) => { try { const result = await pool.query("SELECT * FROM produtos ORDER BY id"); res.json({ produtos: result.rows }); } catch (err) { next(err); } });
router.post("/produtos", protecao, async (req, res, next) => { try { const nome = textoObrigatorio(req.body?.nome, "Nome", LIMITES.nomeProduto); const tipo = req.body?.tipo; if (!TIPOS_PRODUTO.has(tipo)) throw Errors.requisicaoInvalida("Tipo de produto inválido."); const simples = tipo === "BROWNIE" || tipo === "BEBIDA"; const produto = await criarProduto(pool, { nome, tipo, descricao: textoOpcional(req.body?.descricao, "Descrição", LIMITES.descricaoProduto), imagem_url: textoOpcional(req.body?.imagem_url, "URL da imagem", LIMITES.imagemProduto), preco: simples ? preco(req.body?.preco, "Preço inicial") : null }, req.usuario.id); res.status(201).json({ produto }); } catch (err) { next(err); } });
router.patch("/produtos/:id", protecao, async (req, res, next) => { try { if (!idValido(req.params.id)) throw Errors.requisicaoInvalida("Identificador de produto inválido."); const { nome, descricao, imagem_url, ativo } = req.body || {}; if (nome === undefined && descricao === undefined && imagem_url === undefined && ativo === undefined) throw Errors.requisicaoInvalida("Informe ao menos um campo para alteração."); ativoValido(ativo); const produto = await atualizarProduto(pool, Number(req.params.id), { nome: nome === undefined ? undefined : textoObrigatorio(nome, "Nome", LIMITES.nomeProduto), descricao: descricao === undefined ? undefined : textoOpcional(descricao, "Descrição", LIMITES.descricaoProduto), imagem_url: imagem_url === undefined ? undefined : textoOpcional(imagem_url, "URL da imagem", LIMITES.imagemProduto), ativo }, req.usuario.id); res.json({ produto }); } catch (err) { next(err); } });

router.get("/tamanhos", protecao, async (req, res, next) => {
  try {
    const result = await pool.query(`SELECT t.*, CASE WHEN r.id IS NULL THEN NULL ELSE
      json_build_object('max_frutas',r.max_frutas,'max_caldas',r.max_caldas,'max_acompanhamentos',r.max_acompanhamentos)
      END AS regras FROM tamanhos t LEFT JOIN regras_tamanho r ON r.tamanho_id=t.id ORDER BY t.produto_id,t.preco`);
    res.json({ tamanhos: result.rows });
  } catch (err) { next(err); }
});
router.post("/tamanhos", protecao, async (req, res, next) => {
  try {
    const { produto_id, nome, volume_ml, preco: valor, imagem_url, regras } = req.body || {};
    if (!idValido(produto_id)) throw Errors.requisicaoInvalida("Produto inválido.");
    const volume = volume_ml === undefined || volume_ml === null || volume_ml === "" ? null : Number(volume_ml);
    if (volume !== null && (!Number.isSafeInteger(volume) || volume <= 0)) throw Errors.requisicaoInvalida("Volume inválido.");
    const tamanho = await salvarTamanho(pool, null, {
      produto_id: Number(produto_id), nome: textoObrigatorio(nome, "Nome", LIMITES.nomeTamanho),
      volume_ml: volume, preco: preco(valor),
      imagem_url: textoOpcional(imagem_url, "URL da imagem", LIMITES.imagemProduto), regras,
    }, { usuarioId: req.usuario.id });
    res.status(201).json({ tamanho });
  } catch (err) { next(err); }
});
router.patch("/tamanhos/:id", protecao, async (req, res, next) => {
  try {
    if (!idValido(req.params.id)) throw Errors.requisicaoInvalida("Identificador de tamanho inválido.");
    const { nome, preco: valor, imagem_url, ativo, regras } = req.body || {};
    if (nome === undefined && valor === undefined && imagem_url === undefined && ativo === undefined && regras === undefined) throw Errors.requisicaoInvalida("Informe ao menos um campo para alteração.");
    ativoValido(ativo);
    const tamanho = await salvarTamanho(pool, Number(req.params.id), {
      nome: nome === undefined ? undefined : textoObrigatorio(nome, "Nome", LIMITES.nomeTamanho),
      preco: valor === undefined ? undefined : preco(valor),
      imagem_url: imagem_url === undefined ? undefined : textoOpcional(imagem_url, "URL da imagem", LIMITES.imagemProduto),
      ativo, regras,
    }, { usuarioId: req.usuario.id });
    res.json({ tamanho });
  } catch (err) { next(err); }
});

router.get("/categorias", protecao, async (req, res, next) => { try { const result = await pool.query("SELECT id,nome,ativo FROM categorias ORDER BY nome"); res.json({ categorias: result.rows }); } catch (err) { next(err); } });
router.get("/opcoes", protecao, async (req, res, next) => { try { const result = await pool.query("SELECT * FROM opcoes_catalogo ORDER BY tipo,ordem,nome,id"); res.json({ opcoes: result.rows }); } catch (err) { next(err); } });
router.post("/opcoes", protecao, async (req, res, next) => { try { const { categoria_id, tipo, nome, preco_adicional, max_por_item } = req.body || {}; if (!idValido(categoria_id) || !TIPOS_OPCAO.has(tipo)) throw Errors.requisicaoInvalida("Categoria ou tipo de opção inválido."); const valor = preco_adicional === undefined || preco_adicional === null || preco_adicional === "" ? null : preco(preco_adicional); if ((TIPOS_GRATIS.has(tipo) && valor !== null) || (!TIPOS_GRATIS.has(tipo) && valor === null)) throw Errors.requisicaoInvalida("Preço só é informado para cremes e adicionais."); const opcao = await criarOpcao(pool, { categoria_id: Number(categoria_id), tipo, nome: textoObrigatorio(nome, "Nome", LIMITES.nomeOpcao), preco_adicional: valor, max_por_item: max_por_item === undefined || max_por_item === "" ? 2 : maxPorItemValido(max_por_item) }, req.usuario.id); res.status(201).json({ opcao }); } catch (err) { next(err); } });
router.patch("/opcoes/:id", protecao, async (req, res, next) => { try { if (!idValido(req.params.id)) throw Errors.requisicaoInvalida("Identificador de opção inválido."); const { nome, preco_adicional, ativo, ordem, max_por_item } = req.body || {}; if (nome === undefined && preco_adicional === undefined && ativo === undefined && ordem === undefined && max_por_item === undefined) throw Errors.requisicaoInvalida("Informe ao menos um campo para alteração."); ativoValido(ativo); const opcao = await atualizarOpcao(pool, Number(req.params.id), { nome: nome === undefined ? undefined : textoObrigatorio(nome, "Nome", LIMITES.nomeOpcao), preco_adicional: preco_adicional === undefined ? undefined : preco(preco_adicional, "Preço", true), ativo, ordem: ordem === undefined ? undefined : ordemValida(ordem), max_por_item: max_por_item === undefined ? undefined : maxPorItemValido(max_por_item) }, req.usuario.id); res.json({ opcao }); } catch (err) { next(err); } });
module.exports = router;
