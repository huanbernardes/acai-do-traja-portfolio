# Impressão automática na loja (Windows + USB)

1. Instale o driver da impressora e confirme uma página de teste do Windows. O modelo ainda precisa ser informado para validar largura e driver; a conexão informada foi USB.
2. Execute `powershell -File docs/Abrir-Painel-Impressao.ps1 -Url "https://SEU-SITE/painel" -Configurar`.
3. Entre no painel. Abra um pedido descartável e clique em **Imprimir pedido**. Selecione a impressora USB, papel de 80 mm (ou ajuste à largura real), escala 100%, sem cabeçalhos/rodapés. Verifique se sai apenas a comanda. O CSS atual usa 80 mm.
4. Feche a janela desse perfil do Chrome. Execute o mesmo comando sem `-Configurar`. Ele usa um perfil separado, com `--kiosk-printing`, para enviar a comanda sem confirmação. Use esse atalho apenas para o sistema da loja.
5. Em **Pedidos**, clique em **Ativar impressão automática**. Faça um pedido de teste, inclusive Pix pendente, e confira a saída no papel. Teste dois pedidos seguidos e retorno às etapas anteriores sem reimpressão.

A ativação começa nos próximos pedidos, sem despejar o histórico na impressora. A preferência e os envios ficam neste perfil do navegador. Mantenha o painel aberto e o computador ligado; funciona também ao consultar Catálogo/Dashboard. A consulta ocorre a cada 5 segundos, mas internet e suspensão/limitação do navegador podem atrasar a impressão. Ao retomar, verifica os últimos 200 pedidos retornados pelo painel.

Use impressão automática em apenas um computador. Abas do mesmo perfil compartilham uma trava e o registro de envios; computadores e perfis diferentes não compartilham esse registro.

O navegador não informa se o papel saiu nem distingue impressão de cancelamento do diálogo. Cada tentativa é registrada antes do envio para evitar duplicação automática em recargas e falhas. Em erro, a automação pausa e mostra um aviso. Verifique o papel e use **Detalhes → Imprimir pedido** para reenviar. Se cancelar o diálogo no modo de configuração, reimprima manualmente.

A confirmação do Pix continua manual e independente do preparo. A comanda mostra quando o pagamento está pendente.

### Se não imprimir ao chegar um pedido

- Aguarde o carregamento da lista e confira se aparece **Impressão automática ligada**. Depois da atualização, desligue e ligue uma vez: a nova ativação identifica pedidos pelo ID do servidor, sem depender do relógio do computador. Os pedidos já carregados ficam fora da fila; use a impressão manual para pendências antigas.
- Se abrir a prévia em vez de sair direto no papel, feche a janela do perfil de impressão e abra novamente pelo script **sem `-Configurar`**. Abrir o site numa aba comum não habilita `--kiosk-printing`. O modo sem confirmação depende dessa configuração do Chrome, não apenas do botão do painel.
- Se aparecer **Impressão automática pausada**, leia o erro, confira a impressora e reenvie o pedido pelos detalhes antes de reativar. O sistema não confirma a saída física no papel.
- A consulta de pedidos continua funcionando mesmo quando o resumo de vendas estiver indisponível. Mantenha o computador ligado, conectado e sem suspensão.

## Publicação

Publique backend/frontend juntos e aplique `npm run migrate` no backend antes de liberar o novo catálogo. A migração `045_adicionais_comuns.sql` copia as frutas e acompanhamentos existentes como extras de R$ 2,00, preservando os incluídos. O dono pode alterar preço, disponibilidade e repetição em **Catálogo → Adicionais comuns**. Instalações novas também recebem os extras pelo seed `004_adicionais_comuns.sql`.

Referência do Chromium: https://chromium.googlesource.com/chromium/src.git/+/efe01e507637e822f481f1ce155d79d5333183ce
