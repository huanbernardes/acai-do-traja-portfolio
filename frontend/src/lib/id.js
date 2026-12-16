/** crypto.randomUUID só existe em contexto seguro (https/localhost); isto cobre o resto. */
export function novoId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const aleatorio = () => Math.random().toString(16).slice(2, 10);
  return `${Date.now().toString(16)}-${aleatorio()}-${aleatorio()}`;
}
