import { useLojaStatus } from "../../state/LojaStatus.jsx";

/** Selo "Aberto agora / Fechado". Enquanto a API não responde, mostra um espaço reservado. */
export default function StatusLoja({ escuro = false }) {
  const { status } = useLojaStatus();

  if (!status) {
    return <span className={`selo esqueleto h-6 w-24 ${escuro ? "bg-white/15" : ""}`} aria-hidden="true" />;
  }

  const aberto = status.aberto;
  const cor = escuro
    ? aberto
      ? "bg-white/12 text-kiwi-500"
      : "bg-white/12 text-pitanga-300"
    : aberto
      ? "bg-kiwi-100 text-kiwi-700"
      : "bg-red-100 text-red-800";

  return (
    <span className={`selo ${cor}`}>
      <span
        aria-hidden="true"
        className={`size-2 rounded-full ${aberto ? "bg-kiwi-500" : "bg-pitanga-500"}`}
      />
      {aberto ? "Aberto agora" : "Fechado"}
    </span>
  );
}
