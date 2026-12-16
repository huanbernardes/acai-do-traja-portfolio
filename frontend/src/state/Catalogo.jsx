import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { buscarCatalogo } from "../api/loja.js";

const CatalogoContext = createContext(null);

export function CatalogoProvider({ children }) {
  const [estado, setEstado] = useState({ dados: null, carregando: true, erro: null });

  const buscar = useCallback(async (signal) => {
    try {
      const dados = await buscarCatalogo(signal);
      setEstado({ dados, carregando: false, erro: null });
    } catch (erro) {
      if (erro?.name === "AbortError") return;
      setEstado((atual) => ({ ...atual, carregando: false, erro: erro.message }));
    }
  }, []);

  useEffect(() => {
    const controle = new AbortController();
    buscarCatalogo(controle.signal)
      .then((dados) => setEstado({ dados, carregando: false, erro: null }))
      .catch((erro) => {
        if (erro?.name !== "AbortError") {
          setEstado((atual) => ({ ...atual, carregando: false, erro: erro.message }));
        }
      });
    return () => controle.abort();
  }, []);

  const recarregar = useCallback(() => {
    setEstado((atual) => ({ ...atual, carregando: true, erro: null }));
    buscar();
  }, [buscar]);

  const valor = useMemo(() => ({ ...estado, recarregar }), [estado, recarregar]);
  return <CatalogoContext.Provider value={valor}>{children}</CatalogoContext.Provider>;
}

export function useCatalogo() {
  const contexto = useContext(CatalogoContext);
  if (!contexto) throw new Error("useCatalogo precisa estar dentro de <CatalogoProvider>.");
  return contexto;
}
