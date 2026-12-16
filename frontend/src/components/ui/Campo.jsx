import { useId } from "react";

/** Rótulo + controle + mensagem de erro, ligados por id para leitores de tela. */
export default function Campo({ rotulo, erro, dica, children }) {
  const id = useId();
  const idErro = `${id}-erro`;
  const idDica = `${id}-dica`;
  const descricao = [erro && idErro, dica && idDica].filter(Boolean).join(" ") || undefined;

  return (
    <div>
      <label htmlFor={id} className="rotulo">
        {rotulo}
      </label>
      {children({ id, "aria-invalid": erro ? true : undefined, "aria-describedby": descricao })}
      {dica && !erro && (
        <p id={idDica} className="mt-1.5 text-sm text-acai-950/60">
          {dica}
        </p>
      )}
      {erro && (
        <p id={idErro} className="erro-campo">
          {erro}
        </p>
      )}
    </div>
  );
}
