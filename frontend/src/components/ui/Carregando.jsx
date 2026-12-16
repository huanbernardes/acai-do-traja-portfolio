import { Loader2 } from "lucide-react";

export function Girando({ tamanho = 18 }) {
  return <Loader2 size={tamanho} className="animate-spin" aria-hidden="true" />;
}

export default function Carregando({ texto = "Carregando" }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-acai-800">
      <Girando tamanho={22} />
      <span className="text-sm font-bold">{texto}</span>
    </div>
  );
}
