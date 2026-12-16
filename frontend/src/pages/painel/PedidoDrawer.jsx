import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, MapPin, MessageCircle, Phone, Printer } from "lucide-react";
import { buscarPedido, confirmarPagamentoPix, mudarStatusPedido } from "../../api/painel.js";
import { linkWhatsappCliente } from "../../config/loja.js";
import { horaCurta, reais, tempoRelativo } from "../../lib/format.js";
import { nomeItemPedido } from "../../lib/montagem.js";
import { useToast } from "../../state/Toast.jsx";
import Aviso from "../../components/ui/Aviso.jsx";
import Carregando from "../../components/ui/Carregando.jsx";
import Modal from "../../components/ui/Modal.jsx";
import ResumoMontagem from "../../components/ui/ResumoMontagem.jsx";
import { imprimirPedido } from "../../lib/imprimirPedido.jsx";
import { useSessao } from "./Sessao.jsx";
import { ENTREGAS, PAGAMENTOS, PODE_CANCELAR, STATUS, acaoDoPedido, numeroDoPedido } from "./status.js";

export default function PedidoDrawer({ pedido, onFechar, onMudou }) {
  const { token, usuario } = useSessao();
  const avisar = useToast();

  const [detalhe, setDetalhe] = useState(null);
  const [imprimindo, setImprimindo] = useState(false);
  const [erro, setErro] = useState("");
  const [status, setStatus] = useState(pedido.status);
  const [mudando, setMudando] = useState(false);
  const [confirmandoCancelamento, setConfirmandoCancelamento] = useState(false);
  const [statusPagamento, setStatusPagamento] = useState(pedido.status_pagamento);
  const [confirmandoPagamento, setConfirmandoPagamento] = useState(false);

  useEffect(() => {
    const controle = new AbortController();
    buscarPedido(token, pedido.id, controle.signal)
      .then((resultado) => {
        setDetalhe(resultado);
        setStatus(resultado.pedido.status);
        setStatusPagamento(resultado.pedido.status_pagamento);
      })
      .catch((falha) => falha?.name !== "AbortError" && setErro(falha.message));
    return () => controle.abort();
  }, [token, pedido.id]);

  const info = STATUS[status];
  const cliente = detalhe?.pedido;
  const acao = acaoDoPedido(status, cliente?.tipo_entrega || pedido.tipo_entrega);
  const telefone = cliente?.cliente_telefone || pedido.cliente_telefone;
  const linkWpp = linkWhatsappCliente(telefone);
  const trocoPara = cliente?.forma_pagamento === "DINHEIRO" ? Number(cliente?.troco_para) : 0;
  const valorDoTroco = Math.max(0, trocoPara - Number(cliente?.valor_total));
  const pixPendente = cliente?.forma_pagamento === "PIX" && statusPagamento === "PENDENTE";

  async function confirmarPix() {
    setConfirmandoPagamento(true);
    try {
      const resposta = await confirmarPagamentoPix(token, pedido.id);
      setStatusPagamento(resposta.pedido.status_pagamento);
      setDetalhe((atual) => ({ ...atual, pedido: { ...atual.pedido, ...resposta.pedido } }));
      onMudou(resposta.pedido);
      avisar(`Pagamento Pix do pedido ${numeroDoPedido(pedido)} confirmado.`);
    } catch (falha) {
      avisar(falha.message, "erro");
    } finally {
      setConfirmandoPagamento(false);
    }
  }

  async function mudar(novoStatus) {
    setMudando(true);
    try {
      const resposta = await mudarStatusPedido(token, pedido.id, novoStatus);
      setStatus(resposta.pedido.status);
      setDetalhe((atual) => atual ? { ...atual, pedido: { ...atual.pedido, ...resposta.pedido } } : atual);
      setConfirmandoCancelamento(false);
      onMudou(resposta.pedido);
      avisar(`Pedido ${numeroDoPedido(pedido)}: ${STATUS[resposta.pedido.status].rotulo.toLowerCase()}.`);
    } catch (falha) {
      avisar(falha.message, "erro");
    } finally {
      setMudando(false);
    }
  }

  const podeReabrir = status === "CANCELADO" && usuario?.role === "administrador";

  const rodape = (
    <div className="grid gap-2">
      {usuario?.role === "administrador" && (
        <label className="grid gap-1 text-sm font-bold">
          Alterar etapa do pedido
          <select className="campo" value={status} disabled={mudando || !detalhe} onChange={(evento) => {
            if (evento.target.value === "CANCELADO") setConfirmandoCancelamento(true);
            else mudar(evento.target.value);
          }}>
            {Object.entries(STATUS).filter(([alvo]) => alvo !== "SAIU_ENTREGA" || (cliente?.tipo_entrega || pedido.tipo_entrega) !== "RETIRADA")
              .map(([alvo, dados]) => <option key={alvo} value={alvo}>{dados.rotulo}</option>)}
          </select>
          <span className="text-xs font-normal text-acai-950/60">Pode avançar ou voltar. O pagamento é confirmado separadamente.</span>
        </label>
      )}
      <button type="button" disabled={!detalhe || imprimindo} onClick={async () => {
        setImprimindo(true);
        try { await imprimirPedido({ ...detalhe, pedido: { ...detalhe.pedido, status } }); }
        catch (falha) { avisar(falha.message, "erro"); }
        finally { setImprimindo(false); }
      }} className="btn btn-ghost">
        <Printer size={18} aria-hidden="true" /> Imprimir pedido
      </button>
      {pixPendente && (
        <button type="button" disabled={confirmandoPagamento} onClick={confirmarPix} className="btn btn-cta btn-lg">
          {confirmandoPagamento ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />}
          Confirmar recebimento do Pix
        </button>
      )}
      {acao && (
        <button type="button" disabled={mudando} onClick={() => mudar(acao.proximo)} className="btn btn-primary btn-lg">
          {mudando && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
          {acao.rotulo}
        </button>
      )}
      {PODE_CANCELAR.has(status) &&
        (confirmandoCancelamento ? (
          <div className="grid grid-cols-2 gap-2">
            {status === "ENTREGUE" && (
              <p className="col-span-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-900" role="status">
                Este pedido já foi entregue. Ao cancelar, o valor deixará de compor o faturamento.
              </p>
            )}
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmandoCancelamento(false)}>
              Manter pedido
            </button>
            <button type="button" disabled={mudando} className="btn bg-red-700 text-white hover:bg-red-800" onClick={() => mudar("CANCELADO")}>
              Confirmar cancelamento
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-perigo" onClick={() => setConfirmandoCancelamento(true)}>
            Cancelar pedido
          </button>
        ))}
      {podeReabrir && (
        <button type="button" disabled={mudando} className="btn btn-ghost" onClick={() => mudar("RECEBIDO")}>
          Reabrir pedido
        </button>
      )}
      {!acao && !podeReabrir && (
        <button type="button" className="btn btn-ghost" onClick={onFechar}>
          Fechar
        </button>
      )}
    </div>
  );

  return (
    <>
      <Modal
        variante="lateral"
        titulo={`Pedido ${numeroDoPedido(pedido)}`}
        subtitulo={`Feito ${tempoRelativo(pedido.criado_em)}, às ${horaCurta(pedido.criado_em)}`}
        onFechar={onFechar}
        rodape={rodape}
      >
        <span className={`selo ${info?.classe}`}>{info?.rotulo}</span>

        {erro && <Aviso tipo="erro" className="mt-4">{erro}</Aviso>}
        {!detalhe && !erro && <Carregando texto="Carregando pedido" />}

        {detalhe && (
          <div className="mt-4 grid gap-5">
          <section>
            <h3 className="text-base font-extrabold text-acai-900">Cliente</h3>
            <p className="mt-1 font-bold">{cliente.cliente_nome || "Não informado"}</p>
            {telefone && (
              <div className="mt-2 flex flex-wrap gap-2">
                <a href={`tel:${telefone.replace(/\D/g, "")}`} className="btn btn-ghost btn-sm">
                  <Phone size={15} aria-hidden="true" /> {telefone}
                </a>
                {linkWpp && (
                  <a href={linkWpp} target="_blank" rel="noreferrer" className="btn btn-sm bg-[#1f9e4d] text-white hover:bg-[#188040]">
                    <MessageCircle size={15} aria-hidden="true" /> WhatsApp
                  </a>
                )}
              </div>
            )}
          </section>

          <section>
            <h3 className="text-base font-extrabold text-acai-900">Entrega e pagamento</h3>
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-acai-950/60">Tipo</dt>
              <dd className="font-bold">{ENTREGAS[cliente.tipo_entrega] || cliente.tipo_entrega || "Não informado"}</dd>
              {cliente.tipo_entrega !== "RETIRADA" && (
                <>
                  <dt className="text-acai-950/60">Endereço</dt>
                  <dd className="font-bold">
                    {cliente.endereco_entrega || cliente.endereco || "Não informado"}
                    {cliente.latitude != null && cliente.longitude != null && (
                      <a
                        href={`https://www.google.com/maps?q=${cliente.latitude},${cliente.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 flex w-fit items-center gap-1.5 text-sm text-pitanga-700 hover:underline"
                      >
                        <MapPin size={15} aria-hidden="true" /> Abrir localização no mapa
                      </a>
                    )}
                  </dd>
                </>
              )}
              <dt className="text-acai-950/60">Pagamento</dt>
              <dd className="font-bold">{PAGAMENTOS[cliente.forma_pagamento] || cliente.forma_pagamento || "Não informado"}</dd>
              {cliente.forma_pagamento === "PIX" && ["PENDENTE", "CONFIRMADO"].includes(statusPagamento) && (
                <>
                  <dt className="text-acai-950/60">Situação</dt>
                  <dd className={`font-extrabold ${statusPagamento === "CONFIRMADO" ? "text-kiwi-700" : "text-pitanga-700"}`}>
                    {statusPagamento === "CONFIRMADO" ? "Pagamento confirmado" : "Aguardando confirmação"}
                  </dd>
                </>
              )}
              {trocoPara > 0 && (
                <>
                  <dt className="text-acai-950/60">Troco para</dt>
                  <dd className="font-extrabold text-amber-800">{reais(trocoPara)}</dd>
                  <dt className="text-acai-950/60">Levar de troco</dt>
                  <dd className="font-extrabold text-amber-800">{reais(valorDoTroco)}</dd>
                </>
              )}
            </dl>
          </section>

          <section>
            <h3 className="text-base font-extrabold text-acai-900">Itens</h3>
            <ul className="comanda mt-2">
              {detalhe.itens.map((item) => (
                <li key={item.id} className="tracejado px-4 py-3 first:border-0">
                  <div className="flex justify-between gap-3">
                    <p className="font-extrabold text-acai-900">
                      {item.quantidade} × {nomeItemPedido(item)}
                    </p>
                    <p className="font-extrabold tabular-nums">{reais(item.subtotal)}</p>
                  </div>
                  <ResumoMontagem opcoes={item.opcoes} modoCreme={item.modo_creme} abertoInicialmente />
                  {item.observacao && (
                    <p className="mt-1 rounded-md bg-creme-200/70 px-2 py-1 text-sm font-bold text-acai-900">Obs.: {item.observacao}</p>
                  )}
                </li>
              ))}
              {Number(cliente.desconto) > 0 && (
                <li className="tracejado grid grid-cols-[1fr_auto] gap-1 px-4 py-3 text-sm">
                  <span>Subtotal</span><b>{reais(cliente.subtotal)}</b>
                  <span className="text-kiwi-700">{cliente.promocao_titulo_snapshot || "Desconto promocional"}{cliente.cupom_codigo_snapshot ? ` (${cliente.cupom_codigo_snapshot})` : ""}</span>
                  <b className="text-kiwi-700">-{reais(cliente.desconto)}</b>
                </li>
              )}
              <li className="tracejado flex items-baseline justify-between px-4 py-3">
                <span>
                  <b className="block font-extrabold text-acai-900">Total</b>
                  {Number(cliente.taxa_pagamento) > 0 && <small className="text-acai-950/60">Inclui {reais(cliente.taxa_pagamento)} do cartão</small>}
                </span>
                <span className="text-xl font-extrabold tabular-nums">{reais(cliente.valor_total)}</span>
              </li>
            </ul>
          </section>
          </div>
        )}
      </Modal>

    </>
  );
}
