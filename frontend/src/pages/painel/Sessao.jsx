import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { definirAoNaoAutorizado } from "../../api/client.js";
import { buscarUsuario, entrar as apiEntrar, sair as apiSair } from "../../api/painel.js";
import { gravarTexto, lerTexto, remover } from "../../lib/storage.js";

// Mesma chave da versão anterior: quem já estava logado continua logado.
const CHAVE = "acai-do-traja.auth-token";

const SessaoContext = createContext(null);

export function SessaoProvider({ children }) {
  const [token, setToken] = useState(() => lerTexto(CHAVE));
  const [usuario, setUsuario] = useState(null);
  const [verificando, setVerificando] = useState(() => Boolean(lerTexto(CHAVE)));
  const [aviso, setAviso] = useState("");
  const [erroSessao, setErroSessao] = useState("");
  const [tentativa, setTentativa] = useState(0);
  // Token cujo usuário já veio no login: não precisa consultar /me de novo.
  const tokenConhecido = useRef(null);

  const encerrar = useCallback((mensagem = "") => {
    remover(CHAVE);
    tokenConhecido.current = null;
    setToken(null);
    setUsuario(null);
    setVerificando(false);
    setErroSessao("");
    setAviso(mensagem);
  }, []);

  // Qualquer 401 numa rota autenticada derruba a sessão em vez de deixar telas quebradas.
  useEffect(() => {
    definirAoNaoAutorizado(() => encerrar("Sua sessão expirou. Entre novamente."));
    return () => definirAoNaoAutorizado(null);
  }, [encerrar]);

  useEffect(() => {
    if (!token || tokenConhecido.current === token) return undefined;
    let ativo = true;
    buscarUsuario(token)
      .then((dados) => ativo && setUsuario(dados.usuario))
      .catch((erro) => {
        if (ativo && erro.status !== 401) setErroSessao(erro.message);
      })
      .finally(() => ativo && setVerificando(false));
    return () => {
      ativo = false;
    };
  }, [token, tentativa]);

  const entrar = useCallback(async (email, senha) => {
    const dados = await apiEntrar(email, senha);
    gravarTexto(CHAVE, dados.token);
    tokenConhecido.current = dados.token;
    setAviso("");
    setUsuario(dados.usuario);
    setToken(dados.token);
  }, []);

  const sair = useCallback(async () => {
    try {
      if (token) await apiSair(token);
    } catch {
      /* mesmo que o servidor não responda, a sessão local é encerrada */
    }
    encerrar();
  }, [token, encerrar]);

  const valor = useMemo(
    () => ({
      token,
      usuario,
      verificando,
      aviso,
      erroSessao,
      entrar,
      sair,
      tentarNovamente: () => {
        setErroSessao("");
        setVerificando(true);
        setTentativa((n) => n + 1);
      },
    }),
    [token, usuario, verificando, aviso, erroSessao, entrar, sair],
  );

  return <SessaoContext.Provider value={valor}>{children}</SessaoContext.Provider>;
}

export function useSessao() {
  const contexto = useContext(SessaoContext);
  if (!contexto) throw new Error("useSessao precisa estar dentro de <SessaoProvider>.");
  return contexto;
}
