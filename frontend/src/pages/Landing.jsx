import { Cherry, Cookie, CupSoda, Gift, IceCreamBowl, IceCreamCone, Info, Mail, MessageCircle, Receipt, ShoppingBag, Utensils } from "lucide-react";
import { useEffect, useState } from "react";
import { LOJA, linkWhatsapp } from "../config/loja.js";
import { reais } from "../lib/format.js";
import { categoriasDaVitrine } from "../lib/montagem.js";
import { pedidoRecente } from "../lib/ultimoPedido.js";
import { useTitulo } from "../lib/useTitulo.js";
import { Link, useNavegar } from "../router/Router.jsx";
import { useCatalogo } from "../state/Catalogo.jsx";
import InfoLojaModal from "../components/loja/InfoLojaModal.jsx";
import Logo from "../components/ui/Logo.jsx";
import StatusLoja from "../components/ui/StatusLoja.jsx";
import { LinksLegais } from "../components/ui/RodapeLegal.jsx";
import { IconeInstagram } from "../components/ui/Icones.jsx";

// Cada categoria ganha cor e ícone próprios; sem foto cadastrada, o bloco continua bonito.
const VISUAL = {
  ACAI_TIGELA: { icone: IceCreamBowl, fundo: "from-acai-700 to-acai-950" },
  ACAI_COM_CREME: { icone: IceCreamCone, fundo: "from-pitanga-500 to-acai-800" },
  MELHORADO: { icone: Cherry, fundo: "from-pitanga-600 to-pitanga-700" },
  BROWNIE: { icone: Cookie, fundo: "from-[#7a4528] to-[#2c0f42]" },
  BEBIDA: { icone: CupSoda, fundo: "from-acai-800 to-[#16507a]" },
};

function CategoriaCard({ categoria, onEscolher }) {
  const visual = VISUAL[categoria.tipo] || { icone: Utensils, fundo: "from-acai-700 to-acai-950" };
  const Icone = visual.icone;
  return (
    <button
      type="button"
      onClick={() => onEscolher(categoria.tipo)}
      data-reveal
      className={`categoria-card group relative isolate flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-3xl bg-linear-to-br p-4 text-left text-white shadow-md transition focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-pitanga-500 last:odd:max-sm:col-span-2 last:odd:max-sm:aspect-[8/5] ${visual.fundo}`}
    >
      {categoria.imagem ? (
        <img src={categoria.imagem} alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover transition duration-300 group-hover:scale-105" />
      ) : (
        <Icone aria-hidden="true" strokeWidth={1.4} className="absolute -top-2 -right-3 -z-10 size-28 -rotate-12 text-white/20 transition duration-300 group-hover:scale-110 sm:size-32" />
      )}
      <span aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-t from-black/60 via-black/10 to-transparent" />
      <h3 className="font-display text-xl leading-tight font-extrabold sm:text-2xl">{categoria.tipo === "MELHORADO" ? "Melhorados" : categoria.titulo}</h3>
      {categoria.detalhe && <p className="mt-1 line-clamp-2 text-sm text-white/85">{categoria.detalhe}</p>}
      {categoria.aPartirDe != null && (
        <p className="mt-2 text-sm font-extrabold text-creme-100">
          <span className="font-bold text-white/70">a partir de </span>
          {reais(categoria.aPartirDe)}
        </p>
      )}
    </button>
  );
}

function FuncionamentoComanda() {
  const linhas = [
    ["Atendimento", LOJA.horarioResumo],
    ["Retirada", `${LOJA.endereco[0]}, Ouro Preto`],
    ["Pagamento", "PIX, cartão ou dinheiro"],
  ];
  return (
    <div className="comanda w-full max-w-sm text-acai-950">
      <div className="flex items-center justify-between gap-3 px-5 pt-14">
        <h2 className="text-lg font-extrabold text-acai-900">Hoje no Traja</h2>
        <StatusLoja />
      </div>
      <dl className="mt-3 px-5 pb-5">
        {linhas.map(([rotulo, valor]) => (
          <div key={rotulo} className="tracejado grid grid-cols-[6.5rem_1fr] gap-3 py-2.5 text-sm first:mt-0">
            <dt className="font-bold text-acai-950/60">{rotulo}</dt>
            <dd className="font-bold text-acai-900">{valor}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function Landing() {
  useTitulo("");
  const navegar = useNavegar();
  const { dados, carregando } = useCatalogo();
  const recente = pedidoRecente();
  const [infoAberta, setInfoAberta] = useState(() => window.location.hash === "#informacoes");
  const categorias = categoriasDaVitrine(dados?.produtos);
  const promocoes = dados?.promocoes || [];
  const pedir = (tipo) => navegar(tipo ? `/pedir?secao=${encodeURIComponent(tipo)}` : "/pedir");

  useEffect(() => {
    const sincronizarInformacoes = () => setInfoAberta(window.location.hash === "#informacoes");
    window.addEventListener("popstate", sincronizarInformacoes);
    window.addEventListener("hashchange", sincronizarInformacoes);
    return () => {
      window.removeEventListener("popstate", sincronizarInformacoes);
      window.removeEventListener("hashchange", sincronizarInformacoes);
    };
  }, []);

  useEffect(() => {
    const elementos = [...document.querySelectorAll("[data-reveal]")];
    if (!("IntersectionObserver" in window)) {
      elementos.forEach((elemento) => elemento.classList.add("is-visible"));
      return undefined;
    }
    const observador = new IntersectionObserver((entradas) => {
      entradas.forEach((entrada) => {
        if (!entrada.isIntersecting) return;
        entrada.target.classList.add("is-visible");
        observador.unobserve(entrada.target);
      });
    }, { threshold: 0.14 });
    elementos.forEach((elemento) => observador.observe(elemento));
    return () => observador.disconnect();
  }, [dados]);

  const abrirInformacoes = () => {
    if (window.location.hash !== "#informacoes") window.history.pushState({}, "", "/#informacoes");
    setInfoAberta(true);
  };

  const fecharInformacoes = () => {
    if (window.location.hash === "#informacoes") window.history.replaceState({}, "", "/");
    setInfoAberta(false);
  };

  return (
    <>
      <main>
      <section className="hero-traja relative isolate overflow-hidden bg-acai-900 text-white">
        <div className="hero-traja__luz" aria-hidden="true" />
        <div className="hero-traja__graos" aria-hidden="true" />
        <div className="mx-auto max-w-6xl px-5 pt-5 pb-16 md:pb-24">
          <header className="flex items-center gap-3">
            <Logo tamanho={44} className="ring-2 ring-creme-100/80" />
            <span className="font-display text-xl font-extrabold tracking-tight">{LOJA.nome}</span>
            <span className={`${recente ? "" : "ml-auto "}hidden sm:inline`}>
              <StatusLoja escuro />
            </span>
            {recente && (
              <Link para="/meus-pedidos" className="btn btn-creme btn-sm max-sm:ml-auto">
                <Receipt size={16} aria-hidden="true" /> <span className="max-[380px]:hidden">Meus pedidos</span>
              </Link>
            )}
            <button
              type="button"
              aria-label="Informações da loja"
              onClick={abrirInformacoes}
              className={`btn btn-ghost-escuro btn-sm max-sm:size-10 max-sm:p-0 ${recente ? "" : "max-sm:ml-auto"}`}
            >
              <Info size={16} aria-hidden="true" /> <span className="hidden sm:inline">Informações</span>
            </button>
          </header>

          <div className="mt-12 grid items-center gap-12 md:mt-16 md:grid-cols-[1.15fr_0.85fr]">
            <div className="hero-traja__texto">
              <p className="hero-traja__cidade text-sm font-bold text-pitanga-300">{LOJA.cidade}</p>
              <h1 className="mt-3 font-display text-[2.6rem] leading-[1.02] font-extrabold sm:text-6xl">
                O <span className="hero-traja__destaque">Number One</span> de Olinda.
              </h1>
              <p className="mt-5 max-w-md text-lg text-acai-100">
                Monte do seu jeito e receba onde estiver.
              </p>
              <div className="hero-traja__acoes mt-8 flex flex-col gap-3 sm:flex-row">
                <button type="button" onClick={() => pedir()} className="btn btn-creme btn-lg shadow-lg shadow-black/25">
                  <ShoppingBag size={20} aria-hidden="true" /> Montar meu açaí agora
                </button>
                <a href="#cardapio" className="btn btn-ghost-escuro btn-lg">
                  Ver categorias
                </a>
              </div>
            </div>

            <div className="hero-traja__visual relative mx-auto flex w-full max-w-sm justify-center pt-24 md:pt-28">
              <span className="hero-traja__selo hero-traja__selo--acai" aria-hidden="true">Açaí cremoso</span>
              <span className="hero-traja__selo hero-traja__selo--feito" aria-hidden="true">Feito do seu jeito</span>
              <Logo
                tamanho={148}
                className="hero-traja__logo absolute top-0 left-4 z-10 rotate-[-7deg] border-4 border-creme-100 shadow-xl shadow-black/40 md:left-0"
              />
              <div className="hero-traja__comanda w-full"><FuncionamentoComanda /></div>
            </div>
          </div>
        </div>
        <div className="hero-traja__onda" aria-hidden="true" />
      </section>

      <div className="vitrine-inicial">
      <div className="vitrine-inicial__decoracao" aria-hidden="true">
        <Cherry className="vitrine-inicial__fruta vitrine-inicial__fruta--cereja" strokeWidth={1} />
        <IceCreamBowl className="vitrine-inicial__fruta vitrine-inicial__fruta--tigela" strokeWidth={1} />
        <span className="vitrine-inicial__sementes vitrine-inicial__sementes--esquerda" />
        <span className="vitrine-inicial__sementes vitrine-inicial__sementes--direita" />
      </div>
      {promocoes.length > 0 && (
        <section className="mx-auto max-w-6xl px-5 pt-10">
          <div className="grid gap-4 sm:grid-cols-2">
            {promocoes.map((promocao) => (
              <article key={promocao.id} data-reveal className="oferta-card relative overflow-hidden rounded-3xl bg-linear-to-br from-pitanga-600 to-acai-900 p-6 text-white shadow-lg">
                {promocao.imagem_url && <img src={promocao.imagem_url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />}
                <div className="relative">
                  <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-sm font-extrabold"><Gift size={16} /> Oferta da semana</span>
                  <h2 className="mt-4 font-display text-2xl font-extrabold">{promocao.titulo}</h2>
                  {promocao.descricao && <p className="mt-2 max-w-lg text-sm text-white/85">{promocao.descricao}</p>}
                  {promocao.tipo === "CUPOM" && promocao.codigo && <p className="mt-3 font-extrabold">Cupom: {promocao.codigo}</p>}
                  <button type="button" onClick={() => navegar(promocao.tipo === "COMBO" ? `/pedir?promocao=${promocao.id}` : "/pedir")} className="btn btn-creme mt-5">
                    {promocao.tipo === "COMBO" ? "Montar promoção" : "Escolher meu pedido"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <section id="cardapio" className="mx-auto max-w-6xl scroll-mt-4 px-5 py-14">
        <div data-reveal>
          <h2 className="text-3xl font-extrabold text-acai-900 sm:text-4xl">O que vai ser hoje?</h2>
          <p className="mt-2 max-w-lg text-acai-950/70">Toque numa categoria para ver as opções e os preços.</p>
        </div>

        {carregando && !dados && (
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 sm:gap-4" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((indice) => (
              <div key={indice} className="esqueleto aspect-[4/5] rounded-3xl" />
            ))}
          </div>
        )}

        {categorias.length > 0 && (
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {categorias.map((categoria) => (
              <CategoriaCard key={categoria.tipo} categoria={categoria} onEscolher={pedir} />
            ))}
          </div>
        )}
      </section>
      </div>

      <section className="bg-creme-100">
        <div data-reveal className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-5 py-14 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-3xl font-extrabold text-acai-900 sm:text-4xl">Bateu a vontade?</h2>
            <p className="mt-2 text-acai-950/75">Seu açaí está a poucos toques de distância.</p>
          </div>
          <button type="button" onClick={() => pedir()} className="btn btn-primary btn-lg">
            <ShoppingBag size={20} aria-hidden="true" /> Montar meu açaí agora
          </button>
        </div>
      </section>
      </main>

      <footer className="bg-acai-950 text-acai-100">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Logo tamanho={40} />
            <div>
              <p className="font-display font-extrabold text-white">{LOJA.nome}</p>
              <p className="text-sm">{LOJA.endereco[0]}, {LOJA.endereco[1]}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <a href={LOJA.instagram} target="_blank" rel="noreferrer" className="btn btn-ghost-escuro btn-sm">
              <IconeInstagram size={18} /> Instagram
            </a>
            <a href={linkWhatsapp()} target="_blank" rel="noreferrer" className="btn btn-ghost-escuro btn-sm">
              <MessageCircle size={18} aria-hidden="true" /> WhatsApp
            </a>
            <a href={`mailto:${LOJA.email}`} className="btn btn-ghost-escuro btn-sm">
              <Mail size={18} aria-hidden="true" /> E-mail
            </a>
          </div>
        </div>
        <div className="border-t border-white/10 px-5 pt-4">
          <LinksLegais />
        </div>
        <p className="px-5 py-4 text-center text-xs text-acai-300">
          © {new Date().getFullYear()} {LOJA.nome}
        </p>
      </footer>

      {infoAberta && <InfoLojaModal onFechar={fecharInformacoes} />}
    </>
  );
}
