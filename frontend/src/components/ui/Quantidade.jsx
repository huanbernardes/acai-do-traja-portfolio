import { Minus, Plus } from "lucide-react";

export default function Quantidade({ valor, onMudar, minimo = 1, maximo = 20, rotulo = "item" }) {
  const botao =
    "grid size-9 place-items-center rounded-full border border-acai-800/25 bg-white text-acai-800 hover:bg-acai-50 disabled:opacity-40 disabled:hover:bg-white";
  return (
    <div className="inline-flex items-center gap-2.5">
      <button
        type="button"
        className={botao}
        disabled={valor <= minimo}
        onClick={() => onMudar(valor - 1)}
        aria-label={`Diminuir quantidade de ${rotulo}`}
      >
        <Minus size={16} />
      </button>
      <output className="min-w-6 text-center text-base font-extrabold tabular-nums" aria-live="polite">
        {valor}
      </output>
      <button
        type="button"
        className={botao}
        disabled={valor >= maximo}
        onClick={() => onMudar(valor + 1)}
        aria-label={`Aumentar quantidade de ${rotulo}`}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}
