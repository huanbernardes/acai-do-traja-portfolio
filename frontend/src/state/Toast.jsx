import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, CircleAlert, X } from "lucide-react";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [avisos, setAvisos] = useState([]);
  const proximoId = useRef(0);
  const areaRef = useRef(null);

  // O container é um popover: fica na camada superior do navegador, acima de qualquer <dialog> aberto.
  // Reabrir a cada aviso garante que ele passe na frente de um modal aberto depois dele.
  useEffect(() => {
    const area = areaRef.current;
    if (!area?.showPopover) return;
    try {
      if (area.matches(":popover-open")) area.hidePopover();
      if (avisos.length) area.showPopover();
    } catch {
      /* navegador sem suporte: o aviso continua visível, só não fica acima de modais */
    }
  }, [avisos]);

  const fechar = useCallback((id) => setAvisos((lista) => lista.filter((a) => a.id !== id)), []);

  const avisar = useCallback(
    (mensagem, tipo = "ok") => {
      const id = ++proximoId.current;
      setAvisos((lista) => [...lista.slice(-2), { id, mensagem, tipo }]);
      window.setTimeout(() => fechar(id), tipo === "erro" ? 6000 : 3500);
    },
    [fechar],
  );

  const valor = useMemo(() => ({ avisar }), [avisar]);

  return (
    <ToastContext.Provider value={valor}>
      {children}
      <div
        ref={areaRef}
        popover="manual"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-3 bottom-auto z-[100] m-0 h-auto w-full max-w-none flex-col items-center gap-2 overflow-visible border-0 bg-transparent p-0 px-3 [&:popover-open]:flex"
      >
        {avisos.map((aviso) => (
          <div
            key={aviso.id}
            role={aviso.tipo === "erro" ? "alert" : "status"}
            className={`toast pointer-events-auto flex max-w-md items-start gap-2.5 rounded-xl px-4 py-3 text-sm font-semibold shadow-lg ${
              aviso.tipo === "erro" ? "bg-red-700 text-white" : "bg-acai-900 text-white"
            }`}
          >
            {aviso.tipo === "erro" ? (
              <CircleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-kiwi-500" aria-hidden="true" />
            )}
            <span className="flex-1">{aviso.mensagem}</span>
            <button
              type="button"
              onClick={() => fechar(aviso.id)}
              aria-label="Fechar aviso"
              className="-m-1 rounded p-1 opacity-70 hover:opacity-100"
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const contexto = useContext(ToastContext);
  if (!contexto) throw new Error("useToast precisa estar dentro de <ToastProvider>.");
  return contexto.avisar;
}
