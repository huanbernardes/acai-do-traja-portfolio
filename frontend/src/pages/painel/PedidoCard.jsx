import { useState } from "react";
import { Loader2, Phone } from "lucide-react";
import { reais, tempoRelativo } from "../../lib/format.js";
import { ENTREGAS, PAGAMENTOS, acaoDoPedido, numeroDoPedido } from "./status.js";

export default function PedidoCard({ pedido, novo, onAbrir, onAvancar }) {
  const [mudando, setMudando] = useState(false);
  const acao = acaoDoPedido(pedido.status, pedido.tipo_entrega);
  const numero = numeroDoPedido(pedido);
  const entrega = [ENTREGAS[pedido.tipo_entrega], PAGAMENTOS[pedido.forma_pagamento]].filter(Boolean).join(", ");
  const trocoPara = pedido.forma_pagamento === "DINHEIRO" ? Number(pedido.troco_para) : 0;
  const valorDoTroco = Math.max(0, trocoPara - Number(pedido.valor_total));
  const pixPendente = pedido.forma_pagamento === "PIX" && pedido.status_pagamento === "PENDENTE";

  async function avancar() {
    setMudando(true);
    try {
      await onAvancar(pedido, acao.proximo);
    } finally {
      setMudando(false);
    }
  }

  return (
    <article className={`comanda p-4 ${novo ? "pulsa border-pitanga-500" : ""}`} aria-label={`Pedido ${numero}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-display text-lg leading-tight font-extrabold text-acai-900">{numero}</h3>
          <p className="text-xs font-bold text-acai-950/60">{tempoRelativo(pedido.criado_em)}</p>
        </div>
        {novo && <span className="selo bg-pitanga-600 text-white">Novo</span>}
      </div>

      <div className="tracejado mt-3 pt-3 text-sm">
        <p className="font-extrabold text-acai-900">{pedido.cliente_nome || "Cliente não informado"}</p>
        {pedido.cliente_telefone && (
          <p className="mt-0.5 flex items-center gap-1.5 text-acai-950/70">
            <Phone size={13} aria-hidden="true" /> {pedido.cliente_telefone}
          </p>
        )}
        {entrega && <p className="mt-0.5 text-acai-950/70">{entrega}</p>}
        {trocoPara > 0 && (
          <p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 font-extrabold text-amber-950">
            Troco para {reais(trocoPara)} <span className="block text-xs font-bold">Levar {reais(valorDoTroco)} de troco</span>
          </p>
        )}
        {pixPendente && <p className="mt-2 rounded-lg border border-pitanga-300 bg-pitanga-100 px-2.5 py-2 text-xs font-extrabold text-pitanga-700">Pix aguardando confirmação</p>}
        <p className="mt-2 text-lg font-extrabold tabular-nums">{reais(pedido.valor_total)}</p>
      </div>

      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => onAbrir(pedido)} className="btn btn-ghost btn-sm flex-1">
          Detalhes
        </button>
        {acao && (
          <button type="button" onClick={avancar} disabled={mudando} className="btn btn-primary btn-sm flex-[1.4]">
            {mudando && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
            {acao.rotulo}
          </button>
        )}
      </div>
    </article>
  );
}
