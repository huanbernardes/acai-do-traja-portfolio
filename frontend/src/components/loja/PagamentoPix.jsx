import { useEffect, useState } from "react";
import { Check, Copy, Loader2, ShieldCheck } from "lucide-react";
import QRCode from "qrcode";
import { buscarConfiguracaoPix } from "../../api/loja.js";
import { reais } from "../../lib/format.js";
import Aviso from "../ui/Aviso.jsx";

async function copiarTexto(texto) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(texto);
  const campo = document.createElement("textarea");
  campo.value = texto;
  campo.setAttribute("readonly", "");
  campo.style.position = "fixed";
  campo.style.opacity = "0";
  document.body.appendChild(campo);
  campo.select();
  const copiou = document.execCommand("copy");
  campo.remove();
  if (!copiou) throw new Error("Não foi possível copiar.");
}

export default function PagamentoPix({ total, status = "PENDENTE" }) {
  const [configuracao, setConfiguracao] = useState(null);
  const [qrCode, setQrCode] = useState("");
  const [erro, setErro] = useState("");
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (status === "CONFIRMADO") return undefined;
    const controle = new AbortController();
    let ativo = true;
    buscarConfiguracaoPix(total, controle.signal)
      .then(async (dados) => {
        if (!ativo) return;
        setConfiguracao(dados);
        if (!dados.disponivel) return;
        const imagem = await QRCode.toDataURL(dados.copia_cola, {
          width: 320,
          margin: 2,
          errorCorrectionLevel: "M",
          color: { dark: "#2f0a46", light: "#ffffff" },
        });
        if (ativo) setQrCode(imagem);
      })
      .catch((falha) => {
        if (ativo && falha?.name !== "AbortError") setErro(falha.message);
      });
    return () => {
      ativo = false;
      controle.abort();
    };
  }, [status, total]);

  if (status === "CONFIRMADO") {
    return (
      <Aviso tipo="ok" className="mt-5">
        <span className="inline-flex items-center gap-2 font-extrabold"><ShieldCheck size={18} aria-hidden="true" /> Pagamento Pix confirmado pela loja.</span>
      </Aviso>
    );
  }

  async function copiar() {
    try {
      await copiarTexto(configuracao.copia_cola);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 3000);
    } catch {
      setErro("Não conseguimos copiar automaticamente. Selecione o código abaixo e copie.");
    }
  }

  return (
    <section className="mt-5 rounded-3xl border border-pitanga-300 bg-creme-100 p-5" aria-labelledby="titulo-pix">
      <p className="text-xs font-extrabold tracking-wide text-pitanga-700 uppercase">Aguardando pagamento</p>
      <h2 id="titulo-pix" className="mt-1 text-xl font-extrabold text-acai-900">Pague {reais(total)} por Pix</h2>
      <p className="mt-1 text-sm text-acai-950/70">Use o QR Code ou copie o código. O valor do pedido já vai preenchido; confira antes de concluir no banco.</p>

      {!configuracao && !erro && <p className="mt-4 flex items-center gap-2 text-sm font-bold"><Loader2 size={17} className="animate-spin" /> Carregando Pix…</p>}
      {erro && <Aviso tipo="erro" className="mt-4">{erro}</Aviso>}
      {configuracao && !configuracao.disponivel && (
        <Aviso tipo="info" className="mt-4">O Pix está temporariamente indisponível. Fale com a loja antes de pagar.</Aviso>
      )}
      {configuracao?.disponivel && (
        <>
          {qrCode && <img src={qrCode} alt="QR Code Pix da loja" className="mx-auto mt-4 size-56 rounded-2xl bg-white p-2" />}
          <p className="mt-3 text-center text-sm text-acai-950/70">Recebedor: <b className="text-acai-900">{configuracao.recebedor}</b></p>
          <label className="mt-4 block text-sm font-extrabold text-acai-900" htmlFor="pix-copia-cola">Pix Copia e Cola</label>
          <textarea id="pix-copia-cola" readOnly value={configuracao.copia_cola} rows={3} className="campo mt-1 w-full resize-none font-mono text-xs" onFocus={(evento) => evento.currentTarget.select()} />
          <button type="button" onClick={copiar} className="btn btn-primary mt-3 w-full" aria-live="polite">
            {copiado ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
            {copiado ? "Código copiado" : "Copiar código Pix"}
          </button>
          <p className="mt-3 text-xs text-acai-950/65">Depois de pagar, envie o comprovante pelo WhatsApp. A loja confirmará o recebimento. O preparo pode começar enquanto a confirmação está pendente.</p>
        </>
      )}
    </section>
  );
}
