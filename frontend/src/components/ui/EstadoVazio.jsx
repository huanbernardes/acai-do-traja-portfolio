export default function EstadoVazio({ icone: Icone, titulo, texto, children }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      {Icone && (
        <span className="grid size-14 place-items-center rounded-full bg-acai-100 text-acai-800">
          <Icone size={26} aria-hidden="true" />
        </span>
      )}
      <h3 className="text-lg font-extrabold text-acai-900">{titulo}</h3>
      {texto && <p className="max-w-sm text-sm text-acai-950/70">{texto}</p>}
      {children}
    </div>
  );
}
