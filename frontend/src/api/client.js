export const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:3333").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(mensagem, status = 0, code = "") {
    super(mensagem);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

let aoNaoAutorizado = null;

/** O painel registra aqui o que fazer quando o token vence (401 numa rota autenticada). */
export function definirAoNaoAutorizado(funcao) {
  aoNaoAutorizado = funcao;
}

function mensagemPadrao(status) {
  if (status === 401) return "Sua sessão expirou. Entre novamente.";
  if (status === 403) return "Você não tem permissão para fazer isso.";
  if (status === 404) return "Não encontramos o que você procura.";
  if (status === 429) return "Muitas tentativas seguidas. Aguarde um instante e tente de novo.";
  if (status >= 500) return "O servidor teve um problema. Tente de novo em instantes.";
  return "Não foi possível concluir a ação.";
}

export async function requisitar(caminho, { metodo = "GET", corpo, token, cabecalhos, signal } = {}) {
  const headers = { ...cabecalhos };
  if (corpo !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let resposta;
  try {
    resposta = await fetch(`${API_URL}${caminho}`, {
      method: metodo,
      headers,
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
      signal,
    });
  } catch (erro) {
    if (erro?.name === "AbortError") throw erro;
    throw new ApiError("Sem conexão com o servidor. Confira a internet e tente de novo.");
  }

  if (resposta.status === 204) return null;

  let dados = null;
  try {
    dados = await resposta.json();
  } catch {
    /* corpo vazio ou não-JSON */
  }

  if (!resposta.ok) {
    if (resposta.status === 401 && token && aoNaoAutorizado) aoNaoAutorizado();
    throw new ApiError(dados?.error?.message || mensagemPadrao(resposta.status), resposta.status, dados?.error?.code);
  }
  return dados;
}
