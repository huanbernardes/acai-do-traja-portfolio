import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Gift, History, Receipt, ShoppingBag, WandSparkles } from "lucide-react";
import { LOJA } from "../config/loja.js";
import { reais, pluralizar } from "../lib/format.js";
import { produtosPorSecao } from "../lib/montagem.js";
import { pedidoRecente } from "../lib/ultimoPedido.js";
import { useTitulo } from "../lib/useTitulo.js";
import { Link, useNavegar } from "../router/Router.jsx";
import { useCarrinho } from "../state/Carrinho.jsx";
import { useCatalogo } from "../state/Catalogo.jsx";
import { useToast } from "../state/Toast.jsx";
import Comanda from "../components/loja/Comanda.jsx";
import MontagemModal from "../components/loja/MontagemModal.jsx";
import ProdutoCard from "../components/loja/ProdutoCard.jsx";
import { useRepetirUltimo } from "../components/loja/useRepetirUltimo.js";
import Aviso from "../components/ui/Aviso.jsx";
import Logo from "../components/ui/Logo.jsx";
import Modal from "../components/ui/Modal.jsx";
import StatusLoja from "../components/ui/StatusLoja.jsx";

function BotaoRepetir({ ultimo, repetir, pronto, className = "" }) {
  if (!ultimo) return null;
  return (
    <button type="button" onClick={repetir} disabled={!pronto} className={`btn btn-ghost ${className}`}>
      <History size={18} aria-hidden="true" /> Repetir último pedido
    </button>
  );
}

function PromocaoCard({ promocao, onAcao }) {
  const combo = promocao.tipo === "COMBO";
  const detalhe = combo
    ? `${promocao.quantidade_combo} por ${reais(promocao.preco_promocional)}`
    : `Cupom ${promocao.codigo}`;
  return (
    <article className="cardapio-oferta relative isolate min-h-48 overflow-hidden rounded-2xl p-5 text-white shadow-md">
      {promocao.imagem_url ? (
        <img src={promocao.imagem_url} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" loading="lazy" />
      ) : (
        <Gift aria-hidden="true" strokeWidth={1.2} className="absolute -right-5 -bottom-6 -z-10 size-36 rotate-[-12deg] text-white/15" />
      )}
      <span aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-r from-acai-950/95 via-acai-900/88 to-pitanga-700/65" />
      <div className="flex h-full flex-col items-start">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-extrabold text-creme-100 backdrop-blur-sm">
          <Gift size={14} aria-hidden="true" /> Oferta especial
        </span>
        <h2 className="mt-3 font-display text-xl leading-tight font-extrabold">{promocao.titulo}</h2>
        {promocao.descricao && <p className="mt-1 line-clamp-2 text-sm text-white/75">{promocao.descricao}</p>}
        <div className="mt-auto flex w-full items-end justify-between gap-3 pt-4">
          <strong className="text-lg text-creme-100">{detalhe}</strong>
          <button type="button" onClick={() => onAcao(promocao)} className="btn btn-creme btn-sm shrink-0">
            {combo ? <><WandSparkles size={15} aria-hidden="true" /> Montar</> : <><Copy size={15} aria-hidden="true" /> Copiar</>}
          </button>
        </div>
      </div>
    </article>
  );
}

export default function Loja() {
  useTitulo("Cardápio");
  const navegar = useNavegar();
  const { dados, carregando, erro, recarregar } = useCatalogo();
  const carrinho = useCarrinho();
  const repetirUltimo = useRepetirUltimo();

  const avisar = useToast();
  const [produto, setProduto] = useState(null);
  const [tamanhoInicial, setTamanhoInicial] = useState(null);
  const [tamanhoPromocional, setTamanhoPromocional] = useState(null);
  const [itemEmEdicao, setItemEmEdicao] = useState(null);
  const [carrinhoAberto, setCarrinhoAberto] = useState(false);
  const produtoInicial = useRef(new URLSearchParams(window.location.search).get("produto"));
  const abriuProdutoInicial = useRef(false);
  const secaoInicial = useRef(new URLSearchParams(window.location.search).get("secao"));
  const promocaoInicial = useRef(new URLSearchParams(window.location.search).get("promocao"));
  const [promocaoAtiva, setPromocaoAtiva] = useState(null);
  const recente = pedidoRecente();

  const secoes = useMemo(() => produtosPorSecao(dados?.produtos), [dados]);
  const promocoes = dados?.promocoes || [];

  function abrirMontagem(novo, tamanho = null, promocional = false) {
    setItemEmEdicao(null);
    setTamanhoInicial(tamanho);
    setTamanhoPromocional(promocional ? tamanho : null);
    setProduto(novo);
  }

  async function iniciarPromocao(promocao) {
    if (promocao.tipo === "CUPOM") {
      try {
        if (!navigator.clipboard?.writeText) throw new Error("Área de transferência indisponível");
        await navigator.clipboard.writeText(promocao.codigo);
        avisar(`Cupom ${promocao.codigo} copiado. Use-o ao finalizar o pedido.`);
      } catch {
        avisar(`Anote o cupom ${promocao.codigo} e use-o ao finalizar o pedido.`);
      }
      return;
    }
    const produtoAlvo = dados?.produtos.find((item) => item.tamanhos.some((tamanho) => Number(tamanho.id) === Number(promocao.tamanho_id)));
    const tamanhoAlvo = produtoAlvo?.tamanhos.find((tamanho) => Number(tamanho.id) === Number(promocao.tamanho_id));
    if (!produtoAlvo || !tamanhoAlvo) {
      avisar("Esta promoção não está disponível no momento.", "erro");
      return;
    }
    setPromocaoAtiva(promocao);
    abrirMontagem(produtoAlvo, tamanhoAlvo, true);
  }

  useEffect(() => {
    if (abriuProdutoInicial.current || !produtoInicial.current || !dados?.produtos) return;
    abriuProdutoInicial.current = true;
    const encontrado = dados.produtos.find(
      (item) => item.tipo === produtoInicial.current || String(item.id) === produtoInicial.current,
    );
    window.history.replaceState({}, "", "/pedir");
    if (!encontrado) {
      avisar("Este produto não está disponível no momento.", "erro");
      return;
    }
    setItemEmEdicao(null);
    setTamanhoInicial(null);
    setTamanhoPromocional(null);
    setProduto(encontrado);
  }, [avisar, dados]);

  // Vindo da primeira tela, rola direto até a categoria escolhida.
  useEffect(() => {
    if (!secaoInicial.current || !secoes.length) return;
    const alvo = document.getElementById(`secao-${secaoInicial.current}`);
    secaoInicial.current = null;
    window.history.replaceState({}, "", "/pedir");
    if (alvo) requestAnimationFrame(() => alvo.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [secoes]);

  useEffect(() => {
    if (!promocaoInicial.current || !dados?.promocoes || !dados?.produtos) return;
    const id = Number(promocaoInicial.current);
    promocaoInicial.current = null;
    window.history.replaceState({}, "", "/pedir");
    const promocao = dados.promocoes.find((item) => item.tipo === "COMBO" && Number(item.id) === id);
    const produtoAlvo = dados.produtos.find((item) => item.tamanhos.some((tamanho) => Number(tamanho.id) === Number(promocao?.tamanho_id)));
    const tamanhoAlvo = produtoAlvo?.tamanhos.find((tamanho) => Number(tamanho.id) === Number(promocao?.tamanho_id));
    if (!promocao || !produtoAlvo || !tamanhoAlvo) return avisar("Esta promoção não está disponível no momento.", "erro");
    setPromocaoAtiva(promocao);
    abrirMontagem(produtoAlvo, tamanhoAlvo, true);
  }, [avisar, dados]);

  const fecharMontagem = () => {
    setProduto(null);
    setTamanhoInicial(null);
    setTamanhoPromocional(null);
    setItemEmEdicao(null);
  };
  const editar = (item) => {
    const doItem = dados?.produtos.find((p) => p.tamanhos.some((t) => t.id === item.tamanho_id));
    if (!doItem) {
      avisar("Este item não está mais disponível para edição.", "erro");
      return;
    }
    setCarrinhoAberto(false);
    setItemEmEdicao(item);
    setTamanhoInicial(null);
    setTamanhoPromocional(null);
    setProduto(doItem);
  };
  const irParaCheckout = () => {
    setCarrinhoAberto(false);
    navegar("/pedir/finalizar");
  };

  const botaoRepetirNoVazio = (
    <BotaoRepetir {...repetirUltimo} className="btn-sm mt-4" />
  );

  return (
    <div className="cardapio-page min-h-dvh">
      <header className="cardapio-header sticky top-0 z-20 bg-acai-900 text-white shadow-md shadow-acai-950/20">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Link para="/" className="flex items-center gap-2.5" aria-label={`${LOJA.nome}, voltar ao início`}>
            <Logo tamanho={38} className="ring-2 ring-creme-100/80" />
            <span className="hidden font-display text-lg font-extrabold sm:inline">{LOJA.nome}</span>
          </Link>
          <span className="ml-auto flex items-center gap-2">
            {recente && (
              <Link para="/meus-pedidos" className="btn btn-creme btn-sm">
                <Receipt size={16} aria-hidden="true" /> <span className="max-sm:hidden">Meus pedidos</span>
              </Link>
            )}
            <StatusLoja escuro />
          </span>
        </div>
      </header>

      <main className="relative mx-auto grid max-w-6xl gap-10 px-4 pt-6 pb-32 lg:grid-cols-[minmax(0,1fr)_23rem] lg:pt-8 lg:pb-16">
        <div className="min-w-0">
          <ol className="cardapio-passos grid grid-cols-3 overflow-hidden rounded-2xl border border-acai-800/10 bg-white shadow-sm" aria-label="Como fazer seu pedido">
            {[
              ["1", "Escolha", ShoppingBag],
              ["2", "Personalize", WandSparkles],
              ["3", "Finalize", Check],
            ].map(([numero, rotulo, Icone]) => (
              <li key={numero} className="cardapio-passo flex min-w-0 items-center justify-center gap-1 px-1 py-3 sm:gap-3 sm:px-2 sm:py-3.5">
                <span className="cardapio-passo__icone grid size-8 shrink-0 place-items-center rounded-full bg-acai-50 text-acai-800 sm:size-9">
                  <Icone size={16} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[0.55rem] font-extrabold tracking-[0.08em] text-pitanga-600 uppercase sm:text-[0.65rem] sm:tracking-widest">Passo {numero}</span>
                  <span className="block truncate text-[0.69rem] font-extrabold text-acai-900 sm:text-sm">{rotulo}</span>
                </span>
              </li>
            ))}
          </ol>

          {promocoes.length > 0 && (
            <section className="cardapio-ofertas mt-6" aria-labelledby="titulo-ofertas-cardapio">
              <div>
                <div>
                  <p className="text-xs font-extrabold tracking-[0.14em] text-pitanga-600 uppercase">Vale aproveitar</p>
                  <h2 id="titulo-ofertas-cardapio" className="mt-1 text-2xl font-extrabold text-acai-900">Ofertas em destaque</h2>
                </div>
              </div>
              <div className="cardapio-ofertas__trilho mt-4">
                {promocoes.map((promocao) => (
                  <PromocaoCard key={promocao.id} promocao={promocao} onAcao={iniciarPromocao} />
                ))}
              </div>
            </section>
          )}

          {promocaoAtiva && (() => {
            const montados = carrinho.itens.filter((item) => Number(item.tamanho_id) === Number(promocaoAtiva.tamanho_id)).reduce((soma, item) => soma + item.quantidade, 0);
            const completo = montados >= Number(promocaoAtiva.quantidade_combo);
            const produtoAlvo = dados.produtos.find((item) => item.tamanhos.some((tamanho) => Number(tamanho.id) === Number(promocaoAtiva.tamanho_id)));
            const tamanhoAlvo = produtoAlvo?.tamanhos.find((tamanho) => Number(tamanho.id) === Number(promocaoAtiva.tamanho_id));
            return (
              <section className="mt-6 rounded-2xl border border-pitanga-600/25 bg-creme-100 p-4">
                <p className="flex items-center gap-2 font-extrabold text-acai-900"><Gift size={18} /> {promocaoAtiva.titulo}</p>
                <p className="mt-1 text-sm text-acai-950/70">Monte cada açaí separadamente. Progresso: {Math.min(montados, promocaoAtiva.quantidade_combo)} de {promocaoAtiva.quantidade_combo}.</p>
                <button type="button" className="btn btn-primary btn-sm mt-3" onClick={() => completo ? irParaCheckout() : abrirMontagem(produtoAlvo, tamanhoAlvo, true)}>
                  {completo ? "Finalizar com a promoção" : montados ? "Montar o próximo açaí" : "Montar primeiro açaí"}
                </button>
              </section>
            );
          })()}

          {secoes.length > 1 && (
            <nav aria-label="Seções do cardápio" className="cardapio-nav mt-5 flex gap-2 overflow-x-auto py-1">
              {secoes.map((secao, indice) => (
                <a key={secao.tipo} href={`#secao-${secao.tipo}`} className="cardapio-nav__chip chip shrink-0" style={{ "--chip-index": indice }}>
                  {secao.titulo}
                </a>
              ))}
            </nav>
          )}

          {erro && (
            <Aviso
              tipo="erro"
              className="mt-8"
              acao={
                <button type="button" onClick={recarregar} className="btn btn-perigo btn-sm">
                  Tentar de novo
                </button>
              }
            >
              Não foi possível carregar o cardápio. {erro}
            </Aviso>
          )}

          {carregando && !dados && (
            <div className="mt-8 grid gap-4 sm:grid-cols-2" aria-hidden="true">
              <div className="esqueleto h-64" />
              <div className="esqueleto h-64" />
            </div>
          )}

          {dados && secoes.length === 0 && (
            <Aviso tipo="info" className="mt-8">
              O cardápio está sendo atualizado. Volte em alguns minutos.
            </Aviso>
          )}

          <div className="mt-6 grid gap-10">
            {secoes.map((secao, indiceSecao) => (
              <section key={secao.tipo} id={`secao-${secao.tipo}`} className="cardapio-secao scroll-mt-32" style={{ "--secao-index": indiceSecao }}>
                <div className="flex items-center gap-3">
                  <span className="cardapio-secao__numero text-sm font-black text-pitanga-600" aria-hidden="true">{String(indiceSecao + 1).padStart(2, "0")}</span>
                  <h2 className="font-display text-2xl font-extrabold text-acai-900 sm:text-3xl">{secao.titulo}</h2>
                  <span className="h-px flex-1 bg-linear-to-r from-acai-800/20 to-transparent" aria-hidden="true" />
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {secao.produtos.flatMap((item) => item.tamanhos.map((tamanho, indice) => (
                    <ProdutoCard key={tamanho.id} produto={item} tamanho={tamanho} onMontar={abrirMontagem} indice={indice} />
                  )))}
                </div>
              </section>
            ))}
          </div>
        </div>

        <aside className="cardapio-comanda hidden lg:block" aria-label="Seu pedido">
          <div className="sticky top-24">
            <Comanda aoFinalizar={irParaCheckout} onEditar={editar} vazio={botaoRepetirNoVazio} />
          </div>
        </aside>
      </main>

      {carrinho.itens.length > 0 && (
        <button
          type="button"
          onClick={() => setCarrinhoAberto(true)}
          className="cardapio-carrinho-mobile fixed inset-x-3 bottom-3 z-30 flex items-center gap-3 rounded-2xl bg-acai-800 px-4 py-3.5 text-left text-white shadow-xl shadow-acai-950/40 lg:hidden"
          style={{ marginBottom: "env(safe-area-inset-bottom)" }}
        >
          <span className="relative grid size-10 place-items-center rounded-full bg-white/15">
            <ShoppingBag size={20} aria-hidden="true" />
            <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-pitanga-500 px-1 text-xs font-extrabold">
              {carrinho.quantidade}
            </span>
          </span>
          <span className="flex-1">
            <span className="block text-sm font-bold">Ver meu pedido</span>
            <span className="block text-xs text-acai-100">{pluralizar(carrinho.quantidade, "item", "itens")}</span>
          </span>
          <b className="text-lg tabular-nums">{reais(carrinho.total)}</b>
        </button>
      )}

      {produto && <MontagemModal key={itemEmEdicao?.uid || `${produto.id}-${tamanhoInicial?.id || "novo"}-${tamanhoPromocional?.id || "normal"}`} produto={produto} tamanhoInicial={tamanhoInicial} tamanhoPromocional={tamanhoPromocional} item={itemEmEdicao} onFechar={fecharMontagem} />}
      {carrinhoAberto && (
        <Modal titulo="Seu pedido" onFechar={() => setCarrinhoAberto(false)}>
          <Comanda aoFinalizar={irParaCheckout} onEditar={editar} titulo={null} />
        </Modal>
      )}
    </div>
  );
}
