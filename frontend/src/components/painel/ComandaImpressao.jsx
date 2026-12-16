import { createPortal } from "react-dom";
import { reais } from "../../lib/format.js";
import { montarDadosComanda } from "../../lib/comandaImpressao.js";

export default function ComandaImpressao({ detalhe, status, destino = document.body }) {
  const dados = montarDadosComanda({
    ...detalhe,
    pedido: { ...detalhe.pedido, status },
  });

  return createPortal(
    <article className="comanda-impressao" aria-hidden="true">
      <header className="comanda-impressao__centro">
        <img
          className="comanda-impressao__logo"
          src="/logo-comanda.png"
          alt="Logo do Açaí do Traja em preto e branco"
        />
        <h1>{dados.loja.nome}</h1>
        <p>{dados.loja.telefone}</p>
        <p className="comanda-impressao__fiscal">Comanda interna · {dados.avisoFiscal}</p>
      </header>

      <div className="comanda-impressao__pedido comanda-impressao__centro">
        <strong>{dados.numero}</strong>
        <p>{dados.criadoEm}</p>
        <strong className="comanda-impressao__entrega">{dados.entrega.tipo}</strong>
      </div>
      <p className="comanda-impressao__rotulo">CLIENTE</p>
      <p className="comanda-impressao__cliente">{dados.cliente.nome}</p>
      {dados.cliente.telefone && <p>{dados.cliente.telefone}</p>}
      {dados.entrega.endereco && <p>ENDEREÇO: {dados.entrega.endereco}</p>}
      <div className="comanda-impressao__separador" />
      <p>PAGAMENTO: {dados.pagamento.forma}</p>
      {dados.pagamento.taxa > 0 && <p>ACRÉSCIMO CARTÃO: {reais(dados.pagamento.taxa)}</p>}
      {dados.pagamento.situacao && <strong>PIX: {dados.pagamento.situacao.toUpperCase()}</strong>}
      {dados.pagamento.trocoPara != null && (
        <>
          <p>TROCO PARA: {reais(dados.pagamento.trocoPara)}</p>
          <p className="comanda-impressao__destaque"><strong>LEVAR TROCO: {reais(dados.pagamento.levarTroco)}</strong></p>
        </>
      )}

      <div className="comanda-impressao__separador" />
      <div className="comanda-impressao__linha"><strong>ITEM</strong><strong>VALOR</strong></div>
      {dados.itens.map((item) => (
        <section key={item.id} className="comanda-impressao__item">
          <div className="comanda-impressao__linha comanda-impressao__linha--item">
            <strong>{item.quantidade} × {item.nome}</strong>
            <strong>{reais(item.subtotal)}</strong>
          </div>
          {item.grupos.map((grupo) => (
            <p key={grupo.tipo}><b>{grupo.rotulo}:</b> {grupo.itens.join(", ")}</p>
          ))}
          {item.observacao && <p className="comanda-impressao__destaque"><strong>OBS.: {item.observacao}</strong></p>}
        </section>
      ))}
      <div className="comanda-impressao__separador" />
      {dados.promocao && (
        <>
          <div className="comanda-impressao__linha"><span>SUBTOTAL</span><span>{reais(dados.promocao.subtotal)}</span></div>
          <div className="comanda-impressao__linha"><strong>{dados.promocao.titulo}{dados.promocao.codigo ? ` (${dados.promocao.codigo})` : ""}</strong><strong>-{reais(dados.promocao.desconto)}</strong></div>
        </>
      )}
      <div className="comanda-impressao__linha comanda-impressao__total">
        <strong>TOTAL</strong><strong>{reais(dados.total)}</strong>
      </div>
      <p className="comanda-impressao__centro">Obrigado pela preferência!</p>

      <div className="comanda-impressao__separador" />
      <div className="comanda-impressao__metadados">
        <p>IMPRESSO EM {dados.impressoEm}</p>
        <p>STATUS: {dados.status}</p>
      </div>
    </article>,
    destino,
  );
}
