import { CircleAlert, Info, CheckCircle2 } from "lucide-react";

const VARIANTES = {
  erro: { classe: "border-red-200 bg-red-50 text-red-900", Icone: CircleAlert, papel: "alert" },
  info: { classe: "border-creme-300 bg-creme-100 text-acai-900", Icone: Info, papel: "status" },
  ok: { classe: "border-kiwi-500/40 bg-kiwi-100 text-kiwi-700", Icone: CheckCircle2, papel: "status" },
};

export default function Aviso({ tipo = "info", children, acao, className = "" }) {
  const { classe, Icone, papel } = VARIANTES[tipo];
  return (
    <div role={papel} className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${classe} ${className}`}>
      <Icone size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="flex-1 font-semibold">{children}</div>
      {acao}
    </div>
  );
}
