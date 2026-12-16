import { useEffect } from "react";

const BASE = "Açaí do Traja";

export function useTitulo(titulo) {
  useEffect(() => {
    const anterior = document.title;
    document.title = titulo ? `${titulo} · ${BASE}` : BASE;
    return () => {
      document.title = anterior;
    };
  }, [titulo]);
}
