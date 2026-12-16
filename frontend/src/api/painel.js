import { requisitar } from "./client.js";

export const entrar = (email, senha) =>
  requisitar("/api/auth/login", { metodo: "POST", corpo: { email, senha } });

export const buscarUsuario = (token) => requisitar("/api/auth/me", { token });

export const sair = (token) => requisitar("/api/auth/logout", { metodo: "POST", token });

export const alterarSenha = (token, senhaAtual, novaSenha) =>
  requisitar("/api/auth/senha", {
    metodo: "PATCH",
    token,
    corpo: { senha_atual: senhaAtual, nova_senha: novaSenha },
  });

export const listarPedidos = (token, signal) => requisitar("/api/pedidos", { token, signal });

export const buscarHistoricoPedidos = (token, filtros, signal) => {
  const busca = new URLSearchParams();
  Object.entries(filtros).forEach(([chave, valor]) => {
    if (valor !== "" && valor !== null && valor !== undefined) busca.set(chave, String(valor));
  });
  return requisitar(`/api/pedidos/historico?${busca}`, { token, signal });
};

export const buscarResumoHoje = (token, signal) =>
  requisitar("/api/pedidos/resumo/hoje", { token, signal });

export const buscarDashboard = (token, inicio, fim, signal) => {
  const busca = new URLSearchParams({ inicio, fim });
  return requisitar(`/api/pedidos/dashboard?${busca}`, { token, signal });
};

export const buscarPedido = (token, id, signal) =>
  requisitar(`/api/pedidos/${id}`, { token, signal });

export const mudarStatusPedido = (token, id, status) =>
  requisitar(`/api/pedidos/${id}/status`, { metodo: "PATCH", token, corpo: { status } });

export const confirmarPagamentoPix = (token, id) =>
  requisitar(`/api/pedidos/${id}/pagamento/confirmar`, { metodo: "PATCH", token });

export const atualizarModoLoja = (token, modo) =>
  requisitar("/api/admin/loja/status", { metodo: "PATCH", token, corpo: { modo } });

// Catálogo administrativo (somente administrador). Recursos: produtos, tamanhos, opcoes, categorias.
export const listarCatalogoAdmin = (token, recurso) =>
  requisitar(`/api/admin/catalogo/${recurso}`, { token });

export const criarNoCatalogo = (token, recurso, dados) =>
  requisitar(`/api/admin/catalogo/${recurso}`, { metodo: "POST", token, corpo: dados });

export const atualizarNoCatalogo = (token, recurso, id, dados) =>
  requisitar(`/api/admin/catalogo/${recurso}/${id}`, { metodo: "PATCH", token, corpo: dados });

export const listarPromocoes = (token) => requisitar("/api/admin/promocoes", { token });
export const criarPromocao = (token, dados) => requisitar("/api/admin/promocoes", { metodo: "POST", token, corpo: dados });
export const atualizarPromocao = (token, id, dados) => requisitar(`/api/admin/promocoes/${id}`, { metodo: "PATCH", token, corpo: dados });

// Equipe do painel (somente administrador).
export const listarUsuarios = (token, signal) => requisitar("/api/usuarios", { token, signal });

export const criarUsuario = (token, dados) =>
  requisitar("/api/usuarios", { metodo: "POST", token, corpo: dados });

export const atualizarUsuario = (token, id, dados) =>
  requisitar(`/api/usuarios/${id}`, { metodo: "PATCH", token, corpo: dados });
