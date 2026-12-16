import { CheckCircle2, MessageCircle, Receipt, ShoppingBag } from "lucide-react";
import { linkWhatsapp } from "../config/loja.js";
import { horaCurta, reais } from "../lib/format.js";
import { nomeItemPedido } from "../lib/montagem.js";
import { mensagemPedidoWhatsapp } from "../lib/mensagemPedido.js";
import { totalItem } from "../lib/precos.js";
import { useTitulo } from "../lib/useTitulo.js";
import { previsaoDoPedido } from "../lib/acompanhamento.js";
import { lerUltimoPedido } from "../lib/ultimoPedido.js";
import { Link } from "../router/Router.jsx";
import EstadoVazio from "../components/ui/EstadoVazio.jsx";
import ResumoMontagem from "../components/ui/ResumoMontagem.jsx";
import PagamentoPix from "../components/loja/PagamentoPix.jsx";

const PAGAMENTOS = {
  PIX: "PIX",
  DINHEIRO: "Dinheiro",
  CARTAO_CREDITO: "Cartão de crédito",
  CARTAO_DEBITO: "Cartão de débito",
};

export default function Confirmado() {
  useTitulo("Pedido recebido");
  const pedido = lerUltimoPedido();

  if (!pedido) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <EstadoVazio icone={ShoppingBag} titulo="Nenhum pedido por aqui" texto="Monte seu açaí no cardápio.">
          <Link para="/pedir" className="btn btn-primary">
            Ver cardápio
          </Link>
        </EstadoVazio>
      </div>
    );
  }

  const retirada = pedido.dados?.tipo_entrega === "RETIRADA";
  const previsao = previsaoDoPedido({ tipo_entrega: pedido.dados?.tipo_entrega, status: "RECEBIDO", status_pagamento: pedido.statusPagamento, criado_em: pedido.criadoEm });

  return (
    <div className="mx-auto max-w-lg px-4 py-10 pb-16">
      <div className="text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-kiwi-100 text-kiwi-700">
          <CheckCircle2 size={34} aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-4xl font-extrabold text-acai-900">Pedido recebido!</h1>
        <p className="mt-2 text-acai-950/70">
          {retirada
            ? "Já registramos seu pedido. Acompanhe o andamento e retire no balcão quando estiver pronto."
            : pedido.codigo
              ? "Já registramos seu pedido. Acompanhe o andamento por aqui."
              : "Já registramos seu pedido. Aguarde a confirmação da loja."}
        </p>
      </div>

      <div className="comanda mt-8">
        <div className="px-5 pt-5">
          <p className="text-sm font-bold text-acai-950/60">Número do pedido</p>
          <p className="font-display text-2xl font-extrabold tracking-tight text-acai-900">{pedido.numero}</p>
        </div>
        <ul className="mt-4">
          {pedido.itens.map((item, indice) => (
            <li key={indice} className="tracejado px-5 py-3 text-sm">
              <div className="flex justify-between gap-3">
                <span className="font-extrabold text-acai-900">
                  {item.quantidade} × {nomeItemPedido(item)}
                </span>
                {/* Pedidos guardados por versões antigas do site podem não ter o preço do item. */}
                {Number(item.preco) > 0 && <span className="font-extrabold tabular-nums text-acai-900">{reais(totalItem(item))}</span>}
              </div>
              <ResumoMontagem opcoes={item.opcoes} modoCreme={item.modo_creme} abertoInicialmente />
            </li>
          ))}
        </ul>
        <dl className="tracejado grid grid-cols-[1fr_auto] gap-y-1.5 px-5 py-4 text-sm">
          <dt className="text-acai-950/70">Tipo</dt>
          <dd className="font-bold">{retirada ? "Retirada no balcão" : "Delivery"}</dd>
          <dt className="text-acai-950/70">Pagamento</dt>
          <dd className="font-bold">{PAGAMENTOS[pedido.dados?.forma_pagamento] || "Combinado"}</dd>
          {Number(pedido.desconto) > 0 && (
            <>
              <dt className="text-acai-950/70">Subtotal</dt><dd className="font-bold">{reais(pedido.subtotal)}</dd>
              <dt className="text-kiwi-700">{pedido.beneficio?.titulo || "Desconto"}</dt><dd className="font-bold text-kiwi-700">-{reais(pedido.desconto)}</dd>
            </>
          )}
          {Number(pedido.taxaPagamento) > 0 && (
            <><dt className="text-acai-950/70">Acréscimo do cartão</dt><dd className="font-bold">{reais(pedido.taxaPagamento)}</dd></>
          )}
          {previsao && (
            <>
              <dt className="text-acai-950/70">{previsao.rotulo}</dt>
              <dd className="font-bold tabular-nums">{horaCurta(previsao.de)} – {horaCurta(previsao.ate)}</dd>
            </>
          )}
          <dt className="pt-1 text-base font-extrabold text-acai-900">Total</dt>
          <dd className="pt-1 text-xl font-extrabold tabular-nums">{reais(pedido.total)}</dd>
        </dl>
      </div>

      {pedido.dados?.forma_pagamento === "PIX" && (
        <PagamentoPix total={pedido.total} status={pedido.statusPagamento} />
      )}

      <div className="mt-6 grid gap-3">
        {pedido.codigo && (
          <Link para={`/pedido/${pedido.codigo}`} className="btn btn-cta btn-lg">
            <Receipt size={20} aria-hidden="true" /> Acompanhar meu pedido
          </Link>
        )}
        <Link para="/meus-pedidos" className="btn btn-ghost btn-lg">
          <Receipt size={20} aria-hidden="true" /> Ver meus pedidos
        </Link>
        <a
          href={linkWhatsapp(mensagemPedidoWhatsapp(pedido))}
          target="_blank"
          rel="noreferrer"
          className="btn btn-ghost btn-lg"
        >
          <MessageCircle size={20} aria-hidden="true" /> {pedido.dados?.forma_pagamento === "PIX" ? "Enviar comprovante no WhatsApp" : "Falar no WhatsApp"}
        </a>
        <p className="text-center text-sm text-acai-950/65">Seu pedido já está registrado. O WhatsApp serve para avisar a loja e tirar dúvidas.</p>
        <Link para="/pedir" className="btn btn-ghost btn-lg">
          Fazer outro pedido
        </Link>
      </div>
    </div>
  );
}
