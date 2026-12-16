// Atualize a data ao revisar o conteúdo. Dados da loja vêm de config/loja.js.
export const ATUALIZACAO_POLITICAS = "02 de dezembro de 2026";

export const DOCUMENTOS_LEGAIS = {
  "/privacidade": {
    link: "Privacidade",
    titulo: "Política de privacidade",
    resumo: "Você pede sem criar conta. Aqui explicamos o que acontece com os dados do seu pedido.",
    secoes: [
      { titulo: "Quem cuida dos seus dados", paragrafos: [
        "O Açaí do Traja é responsável pelo uso dos dados para atender os pedidos feitos neste site. Para dúvidas ou solicitações de privacidade, fale com a loja pelo contato indicado nesta página.",
      ] },
      { titulo: "Quais dados são usados", itens: [
        "Nome e telefone: identificar o pedido e entrar em contato sobre preparo, pagamento, retirada ou entrega.",
        "Endereço e referência: realizar a entrega. Na retirada, o endereço de entrega não é necessário.",
        "Localização: apenas se você acionar o recurso e permitir no navegador. As coordenadas ajudam a preencher o endereço e podem acompanhar o pedido para orientar a entrega. Você pode digitar o endereço manualmente e remover a localização antes de enviar.",
        "Itens, adicionais, observações, valores, cupom, forma e situação do pagamento: montar e acompanhar o pedido. O site não solicita senha bancária nem número completo ou código de segurança do cartão.",
        "Dados técnicos de acesso, como IP e registros de requisições: funcionamento, diagnóstico de falhas e proteção contra abuso. O carrinho e os pedidos recentes também podem ficar salvos neste navegador.",
      ] },
      { titulo: "Por que precisamos desses dados", paragrafos: [
        "Os dados necessários ao pedido são tratados para atender sua solicitação e executar a compra. Também podem ser usados para cumprir obrigações legais e exercer direitos. Usar o site não representa consentimento genérico para qualquer finalidade.",
        "Sem nome e telefone não conseguimos registrar o pedido; para entrega também precisamos do endereço. Não é criada uma conta de cliente com login e senha. O registro da compra fica no sistema da loja.",
      ] },
      { titulo: "Quem pode receber as informações", paragrafos: [
        "A equipe da loja e quem realiza a entrega usam as informações necessárias ao atendimento. A comanda pode ser impressa com nome, telefone, itens e endereço, quando houver entrega.",
        "Serviços de hospedagem e banco de dados processam informações para manter o sistema. Ao usar a localização, as coordenadas são enviadas ao serviço de consulta de endereço, configurado por padrão com OpenStreetMap/Nominatim. Links de WhatsApp, Instagram e mapas abrem serviços externos, sujeitos às políticas desses serviços.",
        "A localização dos servidores e eventual processamento fora do Brasil dependem dos prestadores de infraestrutura. Solicite à loja informações sobre esses prestadores e as condições aplicáveis ao seu pedido.",
      ] },
      { titulo: "Conservação e seus direitos", paragrafos: [
        "Os registros são conservados pelo tempo necessário ao atendimento, às obrigações legais e ao exercício de direitos. A exclusão não é automática ao fechar o navegador. Limpar os dados do site no aparelho também não apaga os registros da loja.",
        "Você pode solicitar confirmação do tratamento, acesso, correção, informação sobre compartilhamento, portabilidade quando aplicável e anonimização, bloqueio ou eliminação nas hipóteses legais. Se houver tratamento baseado em consentimento, pode revogá-lo. Solicitações podem exigir verificação de identidade proporcional, para proteger seus dados. Também é possível recorrer à ANPD.",
      ] },
      { titulo: "Cuidados ao preencher", paragrafos: [
        "Informe apenas o necessário ao pedido. Evite inserir documentos, dados bancários ou informações de saúde nas observações. Para dúvidas sobre ingredientes e restrições alimentares, converse com a loja antes de comprar.",
      ] },
    ],
  },
  "/termos-de-uso": {
    link: "Termos de Uso",
    titulo: "Termos de uso e pedidos",
    resumo: "As condições para consultar o cardápio, montar seu pedido e falar com a loja.",
    secoes: [
      { titulo: "Compra sem conta", paragrafos: [
        "O site permite consultar o cardápio, escolher produtos e enviar um pedido ao Açaí do Traja sem criar conta. O acesso com senha é reservado à equipe da loja. Informe dados corretos e que você esteja autorizado a usar.",
      ] },
      { titulo: "Produtos, preços e confirmação", paragrafos: [
        "Confira tamanho, composição, quantidade, observações, entrega ou retirada e total antes de confirmar. Os adicionais pagos e os acréscimos apresentados no resumo compõem o valor da compra. Fotos ilustram os produtos; ingredientes e disponibilidade devem ser conferidos no cardápio e com a loja.",
        "O sistema confere preços e disponibilidade no envio. Se houver alteração, apresenta o pedido atualizado para nova confirmação. Guarde o número e o link de acompanhamento exibidos após o registro. Se a resposta demorar, use a opção de retomar a confirmação ou fale com a loja antes de fazer outro pedido.",
      ] },
      { titulo: "Pagamento, preparo e entrega", paragrafos: [
        "As formas de pagamento disponíveis aparecem na finalização. No Pix, o pagamento é feito no aplicativo da sua instituição, com os dados apresentados no site; confira o recebedor. A confirmação do recebimento é feita pela loja e é independente do andamento do preparo. Iniciar o preparo não significa que o Pix foi confirmado.",
        "Confira o endereço para entrega ou o local de retirada. A previsão exibida é uma estimativa; acompanhe o status e entre em contato se houver atraso ou necessidade de ajuste. A loja deve respeitar as condições da oferta e informar problemas que afetem o atendimento.",
      ] },
      { titulo: "Alterações, cancelamentos e problemas", paragrafos: [
        "Para corrigir um pedido enviado, cancelar, exercer o direito de arrependimento quando aplicável ou solicitar reembolso, fale com a loja pelo WhatsApp e informe o número do pedido. O site não oferece um botão de cancelamento para o cliente. A loja verificará o pedido e orientará a solução, conforme a legislação de consumo.",
        "Produto incorreto, problema de qualidade, cobrança indevida ou atraso devem ser comunicados à loja. Estes termos não afastam garantias nem direitos previstos no Código de Defesa do Consumidor.",
      ] },
      { titulo: "Uso responsável e atualizações", paragrafos: [
        "Não envie pedidos falsos, dados de terceiros sem autorização ou conteúdo que prejudique o atendimento. Não tente acessar o painel interno sem permissão.",
        "Estes termos podem ser atualizados para refletir mudanças no serviço. A data da versão aparece nesta página. Mudanças posteriores não alteram retroativamente as condições de um pedido já confirmado.",
      ] },
    ],
  },
  "/cookies": {
    link: "Cookies",
    titulo: "Cookies e dados no navegador",
    resumo: "O que este site guarda no seu aparelho e como você pode controlar essas informações.",
    secoes: [
      { titulo: "Como a aplicação funciona", paragrafos: [
        "Esta versão usa armazenamento local do navegador, chamado localStorage, para manter o carrinho, recuperar tentativas de envio e mostrar pedidos recentes. Ele é diferente de cookies, mas também pode guardar dados pessoais. A aplicação não implementa ferramentas de anúncios, pixels de publicidade ou medição de audiência.",
      ] },
      { titulo: "O que pode ficar salvo", itens: [
        "Carrinho: produtos, escolhas, quantidades e observações até ser alterado, concluído ou removido.",
        "Tentativa de pedido: os dados preenchidos, inclusive contato, endereço e localização se informada, podem ser guardados para retomar um envio e evitar pedidos duplicados em caso de falha.",
        "Pedidos recentes: dados de contato, resumo da compra e link de acompanhamento, usados para consultar e repetir pedidos. O histórico local mantém até 20 pedidos recentes, além de dados de compatibilidade da versão anterior.",
        "No computador da equipe: sessão do painel e preferências de som e impressão, quando essas funções forem utilizadas.",
      ] },
      { titulo: "Duração e controle", paragrafos: [
        "O armazenamento local pode permanecer após fechar o navegador; cada recurso atualiza ou remove seus próprios dados durante o uso. Para removê-los manualmente, abra as configurações de privacidade do navegador e limpe os dados deste site. Em aparelho compartilhado, outras pessoas com acesso ao mesmo perfil podem ver os pedidos salvos.",
        "Limpar os dados remove o carrinho, o histórico e as informações de recuperação deste aparelho, mas não cancela pedidos nem apaga os registros no sistema da loja. Se houver envio pendente, confira com a loja antes de limpar, para não perder a recuperação do mesmo pedido. Bloquear o armazenamento pode impedir a finalização segura da compra.",
      ] },
      { titulo: "Serviços externos", paragrafos: [
        "Ao abrir links externos, como WhatsApp, Instagram ou mapas, esses serviços podem usar seus próprios cookies e tecnologias. As práticas deles são descritas nas respectivas políticas. Se novas ferramentas opcionais de rastreamento forem adicionadas ao site, esta política e os controles de escolha precisarão ser revistos antes da ativação.",
      ] },
    ],
  },
  "/seguranca": {
    link: "Segurança",
    titulo: "Segurança no seu pedido",
    resumo: "Cuidados para pedir, pagar e acompanhar sua compra com mais segurança.",
    secoes: [
      { titulo: "Proteções da aplicação", paragrafos: [
        "O painel da equipe exige autenticação e limita ações conforme o perfil do operador. O servidor valida os dados e preços do pedido e aplica limites de requisições. O envio utiliza um identificador para permitir a recuperação da mesma tentativa, reduzindo o risco de duplicação. Essas medidas não eliminam todos os riscos de um serviço online.",
      ] },
      { titulo: "Proteja seus dados e pagamentos", itens: [
        "Confira o endereço do site e a indicação de conexão segura (HTTPS) no navegador antes de informar dados.",
        "O site não pede senha bancária, código de autenticação, número completo do cartão ou código de segurança. No Pix, confira o nome do recebedor no aplicativo do banco antes de pagar.",
        "O link de acompanhamento permite consultar informações da compra. Compartilhe somente com quem precisa acompanhar o pedido.",
        "Em aparelhos compartilhados, cuide do histórico salvo no navegador. Use o canal da loja para confirmar qualquer mensagem suspeita.",
      ] },
      { titulo: "Suspeita de problema", paragrafos: [
        "Se identificar cobrança suspeita, acesso indevido ou exposição de dados, entre em contato com a loja pelo WhatsApp indicado nesta página. Informe o número do pedido e descreva o ocorrido, sem enviar senhas ou códigos bancários.",
        "Se o envio travar, retome a confirmação do mesmo pedido. Evite pagar ou enviar uma nova compra antes de verificar a situação com a loja.",
      ] },
    ],
  },
};
