export default function Interruptor({ ativo, aoMudar, rotulo, desabilitado = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ativo}
      aria-label={rotulo}
      disabled={desabilitado}
      onClick={aoMudar}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${ativo ? "bg-kiwi-700" : "bg-acai-300"}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform ${ativo ? "translate-x-5" : ""}`}
      />
    </button>
  );
}
