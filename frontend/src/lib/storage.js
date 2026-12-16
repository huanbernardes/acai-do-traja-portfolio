// localStorage pode falhar (modo privado, cota cheia). Nada aqui pode derrubar a tela.
export function lerJSON(chave, padrao) {
  try {
    const bruto = window.localStorage.getItem(chave);
    return bruto === null ? padrao : JSON.parse(bruto);
  } catch {
    return padrao;
  }
}

export function gravarJSON(chave, valor) {
  try {
    window.localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    /* sem persistência, o app segue funcionando em memória */
  }
}

export function lerTexto(chave) {
  try {
    return window.localStorage.getItem(chave);
  } catch {
    return null;
  }
}

export function gravarTexto(chave, valor) {
  try {
    window.localStorage.setItem(chave, valor);
  } catch {
    /* idem */
  }
}

export function remover(chave) {
  try {
    window.localStorage.removeItem(chave);
  } catch {
    /* idem */
  }
}
