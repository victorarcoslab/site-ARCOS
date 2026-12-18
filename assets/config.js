/* Configurações do site arcos lab: troque só os valores abaixo. */
window.ARCOS = {
  // WhatsApp com DDI e DDD, só números. Ex.: "5511999998888". Vazio = botão some.
  whatsapp: "",
  instagram: "arq.arcoslab",

  // Preços (R$)
  precoBase: 4000,          // ambiente até 20 m²
  precoLancamento: 3000,    // condição dos 3 primeiros clientes
  lancamentoAtivo: true,    // false quando as 3 vagas acabarem
  m2Incluidos: 20,
  precoM2Excedente: 150,

  // Link da página do contrato. Vazio = o texto aparece sem link.
  urlContrato: "",

  // Endereço que recebe o briefing e abre o pagamento (back-end).
  // Vazio = modo de prévia: o formulário valida tudo, mas não envia nada.
  endpointBriefing: ""
};
