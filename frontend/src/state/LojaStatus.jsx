import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { buscarStatusLoja } from "../api/loja.js";

const LojaStatusContext = createContext({ status: null, erro: null });

const INTERVALO = 60_000;

/** Consulta se a loja está aberta e repete a cada minuto para acompanhar as fronteiras do expediente. */
export function LojaStatusProvider({ children }) {
  const [estado, setEstado] = useState({ status: null, erro: null });

  useEffect(() => {
    let ativo = true;
    const controle = new AbortController();

    async function consultar() {
      try {
        const status = await buscarStatusLoja(controle.signal);
        if (ativo) setEstado({ status, erro: null });
      } catch (erro) {
        if (ativo && erro?.name !== "AbortError") setEstado((atual) => ({ ...atual, erro: erro.message }));
      }
    }

    consultar();
    const relogio = window.setInterval(consultar, INTERVALO);
    return () => {
      ativo = false;
      controle.abort();
      window.clearInterval(relogio);
    };
  }, []);

  const atualizarStatus = useCallback((status) => setEstado({ status, erro: null }), []);
  const valor = useMemo(() => ({ ...estado, atualizarStatus }), [estado, atualizarStatus]);
  return <LojaStatusContext.Provider value={valor}>{children}</LojaStatusContext.Provider>;
}

export const useLojaStatus = () => useContext(LojaStatusContext);
