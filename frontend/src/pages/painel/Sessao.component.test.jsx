import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { useEffect } from "react";

const api = vi.hoisted(() => ({
  buscarUsuario: vi.fn(),
  entrar: vi.fn(),
  sair: vi.fn(),
}));

const client = vi.hoisted(() => ({
  aoNaoAutorizado: null,
  definirAoNaoAutorizado: vi.fn((funcao) => { client.aoNaoAutorizado = funcao; }),
}));

vi.mock("../../api/painel.js", () => api);
vi.mock("../../api/client.js", () => ({ definirAoNaoAutorizado: client.definirAoNaoAutorizado }));

import { SessaoProvider, useSessao } from "./Sessao.jsx";

const CHAVE = "acai-do-traja.auth-token";

function Observador({ aoAtualizar }) {
  const sessao = useSessao();
  useEffect(() => aoAtualizar(sessao), [sessao, aoAtualizar]);
  return <output>{sessao.usuario?.nome || sessao.erroSessao || sessao.aviso || "sem usuário"}</output>;
}

function montar(aoAtualizar) {
  return render(
    <SessaoProvider>
      <Observador aoAtualizar={aoAtualizar} />
    </SessaoProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  api.buscarUsuario.mockReset();
  api.entrar.mockReset();
  api.sair.mockReset();
  client.definirAoNaoAutorizado.mockClear();
  client.aoNaoAutorizado = null;
});

afterEach(() => cleanup());

describe("SessaoProvider", () => {
  it("restaura token persistido e consulta o usuário atual", async () => {
    window.localStorage.setItem(CHAVE, "token-persistido");
    api.buscarUsuario.mockResolvedValue({ usuario: { id: 1, nome: "Administradora" } });
    let atual;

    montar((sessao) => { atual = sessao; });

    await waitFor(() => expect(atual.usuario?.nome).toBe("Administradora"));
    expect(api.buscarUsuario).toHaveBeenCalledWith("token-persistido");
    expect(atual.token).toBe("token-persistido");
    expect(atual.verificando).toBe(false);
  });

  it("encerra a sessão quando qualquer rota autenticada informa 401", async () => {
    window.localStorage.setItem(CHAVE, "token-expirado");
    api.buscarUsuario.mockReturnValue(new Promise(() => {}));
    let atual;

    montar((sessao) => { atual = sessao; });
    await waitFor(() => expect(client.aoNaoAutorizado).toBeTypeOf("function"));

    act(() => client.aoNaoAutorizado());

    await waitFor(() => expect(atual.token).toBeNull());
    expect(atual.aviso).toBe("Sua sessão expirou. Entre novamente.");
    expect(window.localStorage.getItem(CHAVE)).toBeNull();
  });

  it("preserva o token após falha de rede e permite tentar novamente", async () => {
    window.localStorage.setItem(CHAVE, "token-offline");
    api.buscarUsuario
      .mockRejectedValueOnce({ status: 0, message: "Sem conexão com o servidor." })
      .mockResolvedValueOnce({ usuario: { id: 2, nome: "Atendente" } });
    let atual;

    montar((sessao) => { atual = sessao; });
    await waitFor(() => expect(atual.erroSessao).toBe("Sem conexão com o servidor."));
    expect(atual.token).toBe("token-offline");

    act(() => atual.tentarNovamente());

    await waitFor(() => expect(atual.usuario?.nome).toBe("Atendente"));
    expect(api.buscarUsuario).toHaveBeenCalledTimes(2);
    expect(atual.erroSessao).toBe("");
    expect(atual.verificando).toBe(false);
  });

  it("continua em memória quando o localStorage está indisponível", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("storage bloqueado"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("storage bloqueado"); });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => { throw new Error("storage bloqueado"); });
    api.entrar.mockResolvedValue({
      token: "token-em-memoria",
      usuario: { id: 3, nome: "Operadora" },
    });
    let atual;

    montar((sessao) => { atual = sessao; });
    await act(async () => atual.entrar("operadora@teste.local", "senha-segura"));

    expect(atual.token).toBe("token-em-memoria");
    expect(atual.usuario.nome).toBe("Operadora");
    expect(api.entrar).toHaveBeenCalledWith("operadora@teste.local", "senha-segura");
  });
});
