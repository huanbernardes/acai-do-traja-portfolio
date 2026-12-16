import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const RouterContext = createContext(null);

function caminhoAtual() {
  // Links antigos do painel (/#painel) continuam funcionando.
  if (window.location.hash === "#painel") window.history.replaceState({}, "", "/painel");
  const caminho = window.location.pathname.replace(/\/+$/, "");
  return caminho || "/";
}

export function RouterProvider({ children }) {
  const [caminho, setCaminho] = useState(caminhoAtual);

  useEffect(() => {
    const aoVoltar = () => setCaminho(caminhoAtual());
    window.addEventListener("popstate", aoVoltar);
    return () => window.removeEventListener("popstate", aoVoltar);
  }, []);

  const navegar = useCallback((destino, { substituir = false } = {}) => {
    if (substituir) window.history.replaceState({}, "", destino);
    else window.history.pushState({}, "", destino);
    setCaminho(destino.split(/[?#]/)[0].replace(/\/+$/, "") || "/");
    window.scrollTo(0, 0);
  }, []);

  const valor = useMemo(() => ({ caminho, navegar }), [caminho, navegar]);
  return <RouterContext.Provider value={valor}>{children}</RouterContext.Provider>;
}

function useRouter() {
  const contexto = useContext(RouterContext);
  if (!contexto) throw new Error("useRouter precisa estar dentro de <RouterProvider>.");
  return contexto;
}

export const useCaminho = () => useRouter().caminho;
export const useNavegar = () => useRouter().navegar;

export function Link({ para, children, onClick, ...resto }) {
  const navegar = useNavegar();
  function aoClicar(evento) {
    onClick?.(evento);
    if (evento.defaultPrevented || evento.button !== 0) return;
    if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return;
    evento.preventDefault();
    navegar(para);
  }
  return (
    <a href={para} onClick={aoClicar} {...resto}>
      {children}
    </a>
  );
}
