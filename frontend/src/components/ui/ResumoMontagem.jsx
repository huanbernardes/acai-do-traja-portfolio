import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { agruparMontagem, resumoCurtoMontagem } from "../../lib/montagem.js";

export default function ResumoMontagem({ opcoes = [], modoCreme = null, abertoInicialmente = false, comPreco = true }) {
  const [aberto, setAberto] = useState(abertoInicialmente);
  const grupos = agruparMontagem(opcoes, { modoCreme, comPreco });
  const resumo = resumoCurtoMontagem(opcoes, modoCreme);
  if (!grupos.length) return null;

  return (
    <div className="mt-2 text-sm">
      {!aberto && <p className="leading-snug text-acai-950/70">{resumo}</p>}

      {aberto && (
        <dl className="grid gap-2.5">
          {grupos.map((grupo) => (
            <div
              key={grupo.tipo}
              className={grupo.pago ? "rounded-lg border border-pitanga-200 bg-pitanga-50 px-2.5 py-2" : "grid gap-0.5"}
            >
              <dt className={`text-xs font-extrabold uppercase tracking-wide ${grupo.pago ? "text-pitanga-700" : "text-acai-950/55"}`}>
                {grupo.rotulo}
              </dt>
              <dd className="leading-snug text-acai-950/80">{grupo.itens.join(", ")}</dd>
            </div>
          ))}
        </dl>
      )}

      <button
        type="button"
        onClick={() => setAberto((valor) => !valor)}
        className="mt-2 inline-flex items-center gap-1 text-xs font-extrabold text-acai-800 hover:underline"
        aria-expanded={aberto}
      >
        {aberto ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
        {aberto ? "Ocultar montagem" : "Ver montagem completa"}
      </button>
    </div>
  );
}
