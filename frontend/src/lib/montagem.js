import { reais } from "./format.js";

export const GRUPOS = [
  { tipo: "FRUTA", titulo: "Frutas" },
  { tipo: "CALDA", titulo: "Caldas" },
  { tipo: "ACOMPANHAMENTO", titulo: "Acompanhamentos" },
  { tipo: "CREME", titulo: "Cremes" },
  { tipo: "ADICIONAL", titulo: "Adicionais premium" },
  { tipo: "ADICIONAL_COMUM", titulo: "Adicionais comuns" },
];

export const MODOS_CREME = [
  {
    id: "MEIO_A_MEIO",
    rotulo: "Meio a meio",
    descricao: "50% açaí + 50% de 1 creme",
    maxCremes: 1,
  },
  {
    id: "CREME_COMPLETO",
    rotulo: "Creme completo",
    descricao: "100% creme, com 1 ou 2 sabores",
    maxCremes: 2,
  },
];

export const MODOS_ACAI = [
  {
    id: "ACAI_TRADICIONAL",
    rotulo: "Açaí tradicional",
    descricao: "100% açaí",
    maxCremes: 0,
  },
  {
    id: "MEIO_A_MEIO",
    rotulo: "Meio a meio",
    descricao: "Metade açaí e metade creme. O preço aparece ao escolher o sabor.",
    maxCremes: 1,
  },
];

export const nomeModoCreme = (modo) => MODOS_CREME.find((item) => item.id === modo)?.rotulo || null;

const quantidadeDe = (opcao) => Number(opcao?.quantidade) || 1;
const precoDe = (opcao) => Number(opcao?.preco ?? opcao?.preco_unitario ?? opcao?.preco_snapshot) || 0;
const ordemDe = (opcao) => Number.isSafeInteger(Number(opcao?.ordem)) ? Number(opcao.ordem) : Number.MAX_SAFE_INTEGER;

/** Ordena como o catálogo do painel; o nome resolve empates e dados antigos. */
export function ordenarOpcoes(opcoes = []) {
  return [...opcoes].sort((a, b) => ordemDe(a) - ordemDe(b)
    || String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR", { sensitivity: "base" }));
}

const plural = (quantidade, singular, pluralizado) => `${quantidade} ${quantidade === 1 ? singular : pluralizado}`;

/** Resume a composição de creme para o carrinho e para a cozinha. */
export function descreverCremes(opcoes = [], modoCreme = null) {
  const cremes = ordenarOpcoes(opcoes.filter((o) => o.tipo === "CREME"));
  const nomes = cremes.flatMap((o) => Array(quantidadeDe(o)).fill(o.nome));
  if (nomes.length === 0) return null;
  const incluidos = cremes.every((o) => precoDe(o) === 0);
  if (incluidos) {
    const unicos = [...new Set(nomes)];
    if (modoCreme === "MEIO_A_MEIO") return `Meio a meio: açaí + ${unicos[0]}`;
    if (modoCreme === "CREME_COMPLETO") return `Creme completo: ${unicos.join(" e ")}`;
    return unicos.length === 1 ? `Creme: ${unicos[0]}` : `Cremes: ${unicos.join(" e ")}`;
  }
  if (nomes.length === 1) return nomes[0];
  return nomes[0] === nomes[1] ? nomes[0] : `${nomes[0]} e ${nomes[1]}`;
}

/**
 * Opções de um item em texto, com a base (creme) na frente. `formatar` cuida das demais opções;
 * com `comPreco`, o valor do creme mais caro aparece ao lado da base.
 */
export function listarOpcoes(opcoes = [], { formatar, comPreco = false, modoCreme = null } = {}) {
  const base = descreverCremes(opcoes, modoCreme);
  const maiorCreme = opcoes.filter((o) => o.tipo === "CREME").reduce((maior, o) => Math.max(maior, precoDe(o)), 0);
  const demais = ordenarOpcoes(opcoes.filter((o) => o.tipo !== "CREME")).map(formatar || ((o) => (quantidadeDe(o) > 1 ? `${quantidadeDe(o)}× ${o.nome}` : o.nome)));
  return [base && (comPreco && maiorCreme > 0 ? `${base} (+${reais(maiorCreme)})` : base), ...demais].filter(Boolean);
}

function textoOpcaoResumo(opcao, comPreco) {
  const quantidade = quantidadeDe(opcao);
  const preco = precoDe(opcao);
  const nome = `${quantidade > 1 ? `${quantidade}× ` : ""}${opcao.nome}`;
  return comPreco && preco > 0 ? `${nome} (+${reais(preco * (opcao.tipo === "CREME" ? 1 : quantidade))})` : nome;
}

/** Estrutura única para carrinho, confirmação e operação da cozinha. */
export function agruparMontagem(opcoes = [], { modoCreme = null, comPreco = true } = {}) {
  const grupos = [];
  const cremes = opcoes.filter((opcao) => opcao.tipo === "CREME");
  const montagem = descreverCremes(cremes, modoCreme);
  if (montagem) {
    const maiorCreme = cremes.reduce((maior, opcao) => Math.max(maior, precoDe(opcao)), 0);
    grupos.push({
      tipo: "MONTAGEM",
      rotulo: "Montagem",
      pago: false,
      itens: [comPreco && maiorCreme > 0 ? `${montagem} (+${reais(maiorCreme)})` : montagem],
    });
  }

  for (const grupo of GRUPOS.filter((item) => item.tipo !== "CREME")) {
    const itens = ordenarOpcoes(opcoes.filter((opcao) => opcao.tipo === grupo.tipo));
    if (!itens.length) continue;
    grupos.push({
      tipo: grupo.tipo,
      rotulo: grupo.tipo === "ADICIONAL" ? "Adicionais pagos" : grupo.titulo,
      pago: ["ADICIONAL", "ADICIONAL_COMUM"].includes(grupo.tipo),
      itens: itens.map((opcao) => textoOpcaoResumo(opcao, comPreco)),
    });
  }
  return grupos;
}

export function resumoCurtoMontagem(opcoes = [], modoCreme = null) {
  const partes = [];
  const modo = nomeModoCreme(modoCreme);
  if (modo) partes.push(modo);

  const contar = (tipo) => opcoes
    .filter((opcao) => opcao.tipo === tipo)
    .reduce((total, opcao) => total + quantidadeDe(opcao), 0);
  const cremes = new Set(opcoes.filter((opcao) => opcao.tipo === "CREME").map((opcao) => opcao.nome)).size;
  const frutas = contar("FRUTA");
  const caldas = contar("CALDA");
  const acompanhamentos = contar("ACOMPANHAMENTO");
  const adicionais = contar("ADICIONAL") + contar("ADICIONAL_COMUM");
  if (cremes) partes.push(plural(cremes, "sabor", "sabores"));
  if (frutas) partes.push(plural(frutas, "fruta", "frutas"));
  if (caldas) partes.push(plural(caldas, "calda", "caldas"));
  if (acompanhamentos) partes.push(plural(acompanhamentos, "acompanhamento", "acompanhamentos"));
  if (adicionais) partes.push(plural(adicionais, "adicional pago", "adicionais pagos"));
  return partes.join(" · ");
}

export const NOMES_SECAO = {
  ACAI_TIGELA: "Traja na tigela",
  ACAI_COM_CREME: "Cremes do Traja",
  MELHORADO: "Melhorados (Açaí na garrafa)",
  BROWNIE: "Brownies",
  BEBIDA: "Bebidas",
};

const ORDEM_SECAO = ["ACAI_TIGELA", "ACAI_COM_CREME", "MELHORADO", "BROWNIE", "BEBIDA"];

export function descricaoProduto(tipo) {
  if (tipo === "ACAI_TIGELA") return "Escolha açaí tradicional ou meio a meio com um creme, além de frutas, caldas e acompanhamentos.";
  if (tipo === "ACAI_COM_CREME") return "Escolha 1 ou 2 sabores. Peça creme completo ou meio a meio com açaí.";
  if (tipo === "MELHORADO") return "Escolha o tamanho e a calda.";
  if (tipo === "BROWNIE") return "Brownies preparados para adoçar seu pedido.";
  if (tipo === "BEBIDA") return "Bebidas para acompanhar seu pedido.";
  return "Escolha seu produto.";
}

export function nomeProduto(produto) {
  if (produto?.tipo === "ACAI_COM_CREME") return "Cremes do Traja";
  if (produto?.tipo === "ACAI_TIGELA") return "Traja na tigela";
  return produto?.nome || "Produto";
}

export function acaoProduto(tipo) {
  if (tipo === "ACAI_TIGELA") return "Montar meu Traja";
  if (tipo === "ACAI_COM_CREME") return "Escolher meus cremes";
  if (tipo === "MELHORADO") return "Montar melhorado";
  return "Adicionar ao pedido";
}

export function nomeItemVitrine(produto, tamanho) {
  if (["BROWNIE", "BEBIDA"].includes(produto?.tipo)) return produto.nome;
  return `${nomeProduto(produto)} ${tamanho?.nome || ""}`.trim();
}

/**
 * Nome legível em carrinho, confirmação, acompanhamento e painel; "Unidade" é só modelagem.
 * Brownie aparece como "Brownie de Nesquik" e vale para qualquer sabor que o dono cadastrar depois.
 */
export function nomeItemPedido(item) {
  const tipo = item?.produto_tipo ?? item?.tipo;
  const tamanho = item?.tamanho_nome ?? item?.nome_snapshot;
  let produto = item?.produto_nome;
  if (tipo === "ACAI_TIGELA") produto = "Traja na tigela";
  if (tipo === "ACAI_COM_CREME") produto = "Cremes do Traja";
  if (tipo === "BROWNIE" && produto && !/^brownies?\b/i.test(produto)) produto = `Brownie de ${produto}`;
  return [produto, tamanho && tamanho.toLowerCase() !== "unidade" ? tamanho : null].filter(Boolean).join(" ");
}

export function descricaoItemVitrine(produto, tamanho) {
  if (produto?.descricao) return produto.descricao;
  const regras = resumoRegras(tamanho);
  if (produto?.tipo === "ACAI_COM_CREME") {
    return regras ? `Inclui 1 ou 2 cremes, ${regras}.` : "Inclui 1 ou 2 cremes.";
  }
  if (produto?.tipo === "MELHORADO") return "Inclui até 1 calda.";
  return regras ? `Inclui até ${regras}.` : descricaoProduto(produto?.tipo);
}

/**
 * Quantas opções de cada tipo o cliente pode marcar. Infinity = sem limite.
 * Cremes não consomem nem bloqueiam os limites gratuitos do tamanho.
 */
export function limiteDoTipo(tipo, tamanho, produto) {
  if (!tamanho) return 0;
  if (tipo === "FRUTA") return tamanho.regras?.max_frutas ?? 0;
  if (tipo === "CALDA") return tamanho.regras?.max_caldas ?? 0;
  if (tipo === "ACOMPANHAMENTO") return tamanho.regras?.max_acompanhamentos ?? 0;
  if (tipo === "CREME") {
    if (produto?.tipo === "ACAI_COM_CREME") return 2;
    if (produto?.tipo === "ACAI_TIGELA") return 1;
    return 0;
  }
  return Infinity;
}

export function opcoesDoGrupo(catalogo, produto, tipo) {
  const permitidos = produto.tipos_opcao_permitidos;
  if (permitidos && !permitidos.includes(tipo)) return [];
  const lista = (catalogo?.opcoes || [])
    .filter((o) => o.tipo === tipo)
    .map((o) => tipo === "CREME" && produto?.tipo === "ACAI_COM_CREME" ? { ...o, preco: 0 } : o);
  return lista.sort((a, b) =>
    Number(a.ordem || 0) - Number(b.ordem || 0)
      || (tipo === "ADICIONAL" ? b.preco - a.preco : 0)
      || a.nome.localeCompare(b.nome),
  );
}

/** "3 frutas, 2 caldas e 10 acompanhamentos" a partir das regras do tamanho. */
export function resumoRegras(tamanho) {
  const r = tamanho.regras;
  if (!r) return "";
  const partes = [];
  if (r.max_frutas > 0) partes.push(`${r.max_frutas} ${r.max_frutas === 1 ? "fruta" : "frutas"}`);
  if (r.max_caldas > 0) partes.push(`${r.max_caldas} ${r.max_caldas === 1 ? "calda" : "caldas"}`);
  if (r.max_acompanhamentos > 0) {
    partes.push(`${r.max_acompanhamentos} ${r.max_acompanhamentos === 1 ? "acompanhamento" : "acompanhamentos"}`);
  }
  if (partes.length <= 1) return partes.join("");
  return `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}`;
}

export function menorPreco(produto) {
  const precos = produto.tamanhos.map((t) => t.preco);
  return precos.length ? Math.min(...precos) : null;
}

/** Agrupa os produtos do catálogo por tipo, na ordem em que aparecem. */
export function produtosPorSecao(produtos = []) {
  const mapa = new Map();
  for (const produto of produtos) {
    if (!produto.tamanhos.length) continue;
    const lista = mapa.get(produto.tipo) || [];
    lista.push(produto);
    mapa.set(produto.tipo, lista);
  }
  return [...mapa.entries()]
    .map(([tipo, itens]) => ({
      tipo,
      titulo: NOMES_SECAO[tipo] || tipo,
      produtos: itens,
    }))
    .sort((a, b) => {
      const posicaoA = ORDEM_SECAO.indexOf(a.tipo);
      const posicaoB = ORDEM_SECAO.indexOf(b.tipo);
      return (posicaoA < 0 ? Infinity : posicaoA) - (posicaoB < 0 ? Infinity : posicaoB);
    });
}

/** Limite legado usado enquanto um catálogo antigo ainda não informa o limite individual. */
export const MAX_REPETICAO = 2;

/** Retorna o limite de repetição configurado para uma opção do catálogo. */
export function limiteRepeticaoOpcao(opcao) {
  const limite = Number(opcao?.max_por_item);
  return Number.isSafeInteger(limite) && limite > 0 ? limite : MAX_REPETICAO;
}

/** Lista de sabores/itens em texto curto: "Nesquik e Ninho", "Água, Coquinha e Suco". */
export function listaEmTexto(nomes) {
  if (nomes.length <= 1) return nomes.join("");
  return `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}`;
}

/**
 * Uma entrada por categoria para a primeira tela: título, "a partir de" e, nas categorias
 * que são vários produtos simples (brownies, bebidas), os nomes deles, tudo em um só bloco.
 */
export function categoriasDaVitrine(produtos = []) {
  return produtosPorSecao(produtos).map((secao) => {
    const precos = secao.produtos.flatMap((p) => p.tamanhos.map((t) => t.preco));
    const simples = ["BROWNIE", "BEBIDA"].includes(secao.tipo);
    return {
      tipo: secao.tipo,
      titulo: secao.titulo,
      aPartirDe: precos.length ? Math.min(...precos) : null,
      imagem: secao.produtos.find((p) => p.imagem_url)?.imagem_url
        || secao.produtos.flatMap((p) => p.tamanhos).find((t) => t.imagem_url)?.imagem_url
        || null,
      detalhe: simples ? listaEmTexto(secao.produtos.map((p) => p.nome)) : null,
    };
  });
}
