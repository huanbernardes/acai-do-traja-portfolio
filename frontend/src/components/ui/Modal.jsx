import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

const PAINEL = {
  folha: "max-h-[92dvh] w-full rounded-t-3xl md:max-w-xl md:rounded-3xl",
  lateral: "ml-auto h-full w-full max-w-md md:rounded-l-3xl",
};
const ALINHAMENTO = {
  folha: "items-end md:items-center",
  lateral: "items-stretch",
};

/**
 * Modal sobre o <dialog> nativo: o navegador cuida do foco preso, do Esc e do fundo inerte.
 * Monte-o só enquanto estiver aberto ({aberto && <Modal .../>}).
 */
export default function Modal({ titulo, subtitulo, onFechar, variante = "folha", rodape, fecharAoClicarFora = true, children }) {
  const ref = useRef(null);
  const idTitulo = useId();

  useEffect(() => {
    const dialogo = ref.current;
    const anterior = document.activeElement;
    if (!dialogo.open) dialogo.showModal();
    // Sem isto o navegador foca o botão de fechar e desenha o anel de foco nele.
    dialogo.querySelector("[data-foco-inicial]")?.focus({ preventScroll: true });
    return () => {
      if (dialogo.open) dialogo.close();
      anterior?.focus?.();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      onCancel={(evento) => {
        evento.preventDefault();
        onFechar();
      }}
      onClick={(evento) => {
        if (fecharAoClicarFora && evento.target === ref.current) onFechar();
      }}
      className={`m-0 h-full max-h-none w-full max-w-none justify-center bg-acai-950/60 p-0 open:flex ${ALINHAMENTO[variante]}`}
    >
      <div
        tabIndex={-1}
        data-foco-inicial
        className={`modal-painel flex min-h-0 flex-col bg-papel shadow-2xl outline-none ${PAINEL[variante]}`}
      >
        <header className="flex items-start justify-between gap-3 border-b border-acai-800/10 px-5 py-4">
          <div className="min-w-0">
            <h2 id={idTitulo} className="text-xl leading-tight font-extrabold text-acai-900">
              {titulo}
            </h2>
            {subtitulo && <p className="mt-0.5 text-sm text-acai-950/65">{subtitulo}</p>}
          </div>
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar"
            className="-mr-2 -mt-1 rounded-full p-2 text-acai-800 hover:bg-acai-100"
          >
            <X size={22} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {rodape && <footer className="border-t border-acai-800/10 bg-white px-5 py-4">{rodape}</footer>}
      </div>
    </dialog>
  );
}
