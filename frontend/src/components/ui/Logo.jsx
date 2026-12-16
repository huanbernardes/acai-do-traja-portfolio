import { LOJA } from "../../config/loja.js";

export default function Logo({ tamanho = 44, className = "" }) {
  return (
    <img
      src="/logo.png"
      alt={`Logotipo do ${LOJA.nome}`}
      width={tamanho}
      height={tamanho}
      className={`shrink-0 rounded-full ${className}`}
      style={{ width: tamanho, height: tamanho }}
    />
  );
}
