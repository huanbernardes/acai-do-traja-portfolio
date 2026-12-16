import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  ChefHat,
  Bike,
  CheckCheck,
  Clock,
  MapPin,
  MessageCircle,
  PackageCheck,
  Receipt,
  RefreshCw,
  SearchX,
  X,
} from "lucide-react";
import { buscarAcompanhamento } from "../api/loja.js";
import { LOJA, linkMapa, linkWhatsapp } from "../config/loja.js";
import { destaqueDoStatus, etapasDoPedido, previsaoDoPedido, primeiroNome, progressoDoPedido, STATUS_FINAIS } from "../lib/acompanhamento.js";
import { horaCurta, reais } from "../lib/format.js";
import { nomeItemPedido } from "../lib/montagem.js";
import { useTitulo } from "../lib/useTitulo.js";
import { usePolling } from "../lib/usePolling.js";
import { Link } from "../router/Router.jsx";
import Aviso from "../components/ui/Aviso.jsx";
import EstadoVazio from "../components/ui/EstadoVazio.jsx";
import Logo from "../components/ui/Logo.jsx";
import ResumoMontagem from "../components/ui/ResumoMontagem.jsx";
import PagamentoPix from "../components/loja/PagamentoPix.jsx";

const INTERVALO = 10000;

const PAGAMENTOS = {
  PIX: "PIX",
  DINHEIRO: "Dinheiro",
  CARTAO_CREDITO: "Cartão de crédito",
  CARTAO_DEBITO: "Cartão de débito",
};

const TONS = {
  recebido: { caixa: "bg-acai-800 text-white", icone: "bg-white/15 text-white", suave: "text-acai-100", barra: "bg-white", trilho: "bg-white/20" },
  preparo: { caixa: "bg-creme-100 text-acai-900 border border-creme-300", icone: "bg-white text-acai-800", suave: "text-acai-950/70", barra: "bg-pitanga-600", trilho: "bg-acai-800/15" },
  entrega: { caixa: "bg-sky-100 text-sky-950 border border-sky-300", icone: "bg-white text-sky-800", suave: "text-sky-950/75", barra: "bg-sky-700", trilho: "bg-sky-700/20" },
  pronto: { caixa: "bg-kiwi-100 text-kiwi-700 border border-kiwi-500/40", icone: "bg-white text-kiwi-700", suave: "text-kiwi-700/85", barra: "bg-kiwi-700", trilho: "bg-kiwi-700/20" },
  entregue: { caixa: "bg-acai-100 text-acai-900", icone: "bg-white text-acai-800", suave: "text-acai-950/70", barra: "bg-acai-800", trilho: "bg-acai-800/15" },
  cancelado: { caixa: "bg-red-100 text-red-900 border border-red-300", icone: "bg-white text-red-700", suave: "text-red-900/80", barra: "bg-red-700", trilho: "bg-red-700/20" },
};

const ICONES = {
  recebido: Receipt,
  preparo: ChefHat,
  pronto: PackageCheck,
  entrega: Bike,
  entregue: CheckCheck,
  cancelado: X,
};

function Destaque({ pedido, atualizadoEm }) {
  const destaque = destaqueDoStatus(pedido);
  const tom = TONS[destaque.tom];
  const Icone = ICONES[destaque.tom];
  const progresso = progressoDoPedido(pedido);
  const previsao = previsaoDoPedido(pedido);
  const nome = primeiroNome(pedido.primeiro_nome);

  return (
    <section className={`rounded-3xl p-5 sm:p-7 ${tom.caixa}`} role="status" aria-live="polite">
      <div className="flex items-start gap-4">
        <span className={`grid size-14 shrink-0 place-items-center rounded-full sm:size-16 ${tom.icone}`}>
          <Icone size={28} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          {nome && <p className={`text-sm font-bold ${tom.suave}`}>Olá, {nome}</p>}
          <h1 className="text-2xl leading-tight font-extrabold sm:text-3xl">{destaque.titulo}</h1>
          {destaque.texto && <p className={`mt-1 ${tom.suave}`}>{destaque.texto}</p>}
        </div>
      </div>

      {previsao && (
        <div className="mt-5 rounded-2xl bg-white/70 px-4 py-3 text-acai-900">
          <p className="flex items-center gap-1.5 text-xs font-bold text-acai-950/65">
            <Clock size={14} aria-hidden="true" /> {previsao.rotulo}
          </p>
          <p className="font-display text-xl font-extrabold tabular-nums">
            Hoje · {horaCurta(previsao.de)} – {horaCurta(previsao.ate)}
          </p>
          {previsao.atrasado && (
            <p className="mt-1 text-sm font-bold text-pitanga-700">
              Está levando um pouco mais que o previsto. Se precisar, chame a loja pelo WhatsApp.
            </p>
          )}
        </div>
      )}

      {pedido.status !== "CANCELADO" && (
        <div className="mt-5 flex gap-1.5" aria-hidden="true">
          {Array.from({ length: progresso.total }, (_, i) => i + 1).map((posicao) => (
            <span
              key={posicao}
              className={`h-1.5 flex-1 rounded-full ${posicao <= progresso.atual ? tom.barra : tom.trilho} ${
                posicao === progresso.atual && pedido.status !== "ENTREGUE" ? "animate-pulse" : ""
              }`}
            />
          ))}
        </div>
      )}

      <p className={`mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold ${tom.suave}`}>
        <span>
          Pedido {pedido.numero} · feito às {horaCurta(pedido.criado_em)}
        </span>
        {!STATUS_FINAIS.has(pedido.status) && atualizadoEm && (
          <span className="inline-flex items-center gap-1">
            <RefreshCw size={12} aria-hidden="true" /> Atualiza sozinho · {horaCurta(atualizadoEm)}
          </span>
        )}
      </p>
    </section>
  );
}

function Marcador({ estado }) {
  if (estado === "feita") {
    return (
      <span className="grid size-8 place-items-center rounded-full bg-kiwi-700 text-white">
        <Check size={17} strokeWidth={3} aria-hidden="true" />
      </span>
    );
  }
  if (estado === "atual") {
    return (
      <span className="pulsa grid size-8 place-items-center rounded-full bg-pitanga-600 text-white">
        <span className="size-2.5 rounded-full bg-white" />
      </span>
    );
  }
  if (estado === "cancelada") {
    return (
      <span className="grid size-8 place-items-center rounded-full bg-red-700 text-white">
        <X size={17} strokeWidth={3} aria-hidden="true" />
      </span>
    );
  }
  return <span className="size-8 rounded-full border-2 border-acai-800/20 bg-white" />;
}

function LinhaDoTempo({ pedido }) {
  const etapas = etapasDoPedido(pedido);
  return (
    <section className="comanda mt-5 p-5 sm:p-6" aria-label="Etapas do pedido">
      <h2 className="text-lg font-extrabold text-acai-900">Acompanhe seu pedido</h2>
      <ol className="mt-5">
        {etapas.map((etapa, indice) => {
          const ultima = indice === etapas.length - 1;
          const pendente = etapa.estado === "pendente";
          return (
            <li key={etapa.id} className="relative flex gap-4 pb-7 last:pb-0" aria-current={etapa.estado === "atual" ? "step" : undefined}>
              {!ultima && (
                <span
                  aria-hidden="true"
                  className={`absolute top-9 bottom-1 left-4 w-0.5 -translate-x-1/2 ${
                    etapa.estado === "feita" ? "bg-kiwi-700/60" : "bg-acai-800/15"
                  }`}
                />
              )}
              <Marcador estado={etapa.estado} />
              <div className="min-w-0 flex-1 pt-0.5">
                <div className="flex items-baseline justify-between gap-3">
                  <p
                    className={`font-extrabold ${
                      pendente ? "text-acai-950/40" : etapa.estado === "cancelada" ? "text-red-800" : "text-acai-900"
                    }`}
                  >
                    {etapa.titulo}
                  </p>
                  {etapa.hora && <span className="text-sm font-bold text-acai-950/60 tabular-nums">{horaCurta(etapa.hora)}</span>}
                </div>
                <p className={`mt-0.5 text-sm ${pendente ? "text-acai-950/35" : "text-acai-950/70"}`}>{etapa.texto}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function ResumoDoPedido({ pedido, itens }) {
  const retirada = pedido.tipo_entrega === "RETIRADA";
  return (
    <div className="comanda">
      <div className="px-5 pt-5">
        <p className="text-sm font-bold text-acai-950/60">Número do pedido</p>
        <p className="font-display text-2xl font-extrabold tracking-tight text-acai-900">{pedido.numero}</p>
      </div>
      <ul className="mt-4">
        {itens.map((item, indice) => (
          <li key={indice} className="tracejado px-5 py-3 text-sm">
            <div className="flex justify-between gap-3">
              <span className="font-extrabold text-acai-900">
                {item.quantidade} × {nomeItemPedido(item)}
              </span>
              <span className="font-extrabold tabular-nums text-acai-900">{reais(item.subtotal)}</span>
            </div>
            <ResumoMontagem opcoes={item.opcoes} modoCreme={item.modo_creme} />
          </li>
        ))}
      </ul>
      <dl className="tracejado grid grid-cols-[1fr_auto] gap-y-1.5 px-5 py-4 text-sm">
        <dt className="text-acai-950/70">Tipo</dt>
        <dd className="font-bold">{retirada ? "Retirada no balcão" : "Delivery"}</dd>
        <dt className="text-acai-950/70">Pagamento</dt>
        <dd className="font-bold">{PAGAMENTOS[pedido.forma_pagamento] || "Combinado"}</dd>
        {Number(pedido.desconto) > 0 && (
          <>
            <dt className="text-acai-950/70">Subtotal</dt><dd className="font-bold">{reais(pedido.subtotal)}</dd>
            <dt className="text-kiwi-700">{pedido.promocao_titulo || "Desconto"}</dt><dd className="font-bold text-kiwi-700">-{reais(pedido.desconto)}</dd>
          </>
        )}
        {Number(pedido.taxa_pagamento) > 0 && (
          <><dt className="text-acai-950/70">Acréscimo do cartão</dt><dd className="font-bold">{reais(pedido.taxa_pagamento)}</dd></>
        )}
        <dt className="pt-1 text-base font-extrabold text-acai-900">Total</dt>
        <dd className="pt-1 text-xl font-extrabold tabular-nums">{reais(pedido.valor_total)}</dd>
      </dl>
    </div>
  );
}

export default function Acompanhar({ codigo }) {
  const [dados, setDados] = useState(null);
  const [naoEncontrado, setNaoEncontrado] = useState(false);
  const [semConexao, setSemConexao] = useState("");
  const [atualizadoEm, setAtualizadoEm] = useState(null);
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  const carregar = useCallback(async () => {
    try {
      const resposta = await buscarAcompanhamento(codigo);
      if (!vivo.current) return;
      setDados(resposta);
      setSemConexao("");
      setNaoEncontrado(false);
      setAtualizadoEm(new Date().toISOString());
    } catch (erro) {
      if (!vivo.current || erro?.name === "AbortError") return;
      if (erro.status === 404) setNaoEncontrado(true);
      else setSemConexao(erro.message);
    }
  }, [codigo]);

  const pedido = dados?.pedido;
  const encerrado = naoEncontrado || (pedido && STATUS_FINAIS.has(pedido.status));
  usePolling(carregar, INTERVALO, !encerrado);

  useTitulo(pedido ? `${destaqueDoStatus(pedido).titulo} · ${pedido.numero}` : "Acompanhar pedido");

  const aoVivo = pedido && !STATUS_FINAIS.has(pedido.status);
  const retiradaPronta = pedido?.tipo_entrega === "RETIRADA" && pedido.status === "PRONTO";
  const mensagemLoja = pedido ? `Olá! Tenho uma dúvida sobre o pedido ${pedido.numero}.` : undefined;

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 bg-acai-900 text-white shadow-md shadow-acai-950/20">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Link para="/" className="flex items-center gap-2.5" aria-label={`${LOJA.nome}, voltar ao início`}>
            <Logo tamanho={38} className="ring-2 ring-creme-100/80" />
            <span className="hidden font-display text-lg font-extrabold sm:inline">{LOJA.nome}</span>
          </Link>
          <Link para="/pedir" className="btn btn-ghost-escuro btn-sm ml-auto">
            Fazer novo pedido
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-6 pb-16 sm:pt-10">
        {!dados && !naoEncontrado && (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]" aria-hidden="true">
            <div>
              <div className="esqueleto h-44" />
              <div className="esqueleto mt-5 h-72" />
            </div>
            <div className="esqueleto h-80" />
          </div>
        )}

        {!dados && semConexao && (
          <Aviso
            tipo="erro"
            className="mt-5"
            acao={
              <button type="button" onClick={carregar} className="btn btn-perigo btn-sm">
                Tentar de novo
              </button>
            }
          >
            {semConexao}
          </Aviso>
        )}

        {naoEncontrado && (
          <div className="mx-auto max-w-lg">
            <EstadoVazio icone={SearchX} titulo="Não encontramos esse pedido" texto="Confira se o link está completo ou fale com a loja.">
              <div className="mt-2 flex flex-wrap justify-center gap-2">
                <a href={linkWhatsapp()} target="_blank" rel="noreferrer" className="btn btn-ghost">
                  <MessageCircle size={18} aria-hidden="true" /> Falar com a loja
                </a>
                <Link para="/pedir" className="btn btn-primary">
                  Ver cardápio
                </Link>
              </div>
            </EstadoVazio>
          </div>
        )}

        {dados && (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
            <div>
              {aoVivo && semConexao && (
                <Aviso tipo="info" className="mb-4">
                  Sem conexão no momento. Continuamos tentando e mostramos o último andamento que recebemos.
                </Aviso>
              )}
              <Destaque pedido={pedido} atualizadoEm={atualizadoEm} />
              <LinhaDoTempo pedido={pedido} />
            </div>

            <aside className="grid gap-4 lg:sticky lg:top-24" aria-label="Resumo do pedido">
              <ResumoDoPedido pedido={pedido} itens={dados.itens} />

              {pedido.forma_pagamento === "PIX" && pedido.status !== "CANCELADO" && ["PENDENTE", "CONFIRMADO"].includes(pedido.status_pagamento) && (
                <PagamentoPix total={pedido.valor_total} status={pedido.status_pagamento} />
              )}

              {(retiradaPronta || pedido.tipo_entrega === "RETIRADA") && pedido.status !== "CANCELADO" && pedido.status !== "ENTREGUE" && (
                <div className={`rounded-2xl border p-4 text-sm ${retiradaPronta ? "border-kiwi-500/50 bg-kiwi-100" : "border-acai-800/10 bg-white"}`}>
                  <p className="flex items-center gap-2 font-extrabold text-acai-900">
                    <MapPin size={16} aria-hidden="true" /> Retire aqui
                  </p>
                  <p className="mt-1 text-acai-950/75">
                    {LOJA.endereco[0]}, {LOJA.endereco[1]}
                  </p>
                  <a href={linkMapa()} target="_blank" rel="noreferrer" className="mt-2 inline-block font-extrabold text-pitanga-700 hover:underline">
                    Abrir no mapa
                  </a>
                </div>
              )}

              <a href={linkWhatsapp(mensagemLoja)} target="_blank" rel="noreferrer" className="btn bg-[#1f9e4d] text-white btn-lg hover:bg-[#188040]">
                <MessageCircle size={20} aria-hidden="true" /> Falar com a loja
              </a>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
