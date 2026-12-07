/* Gerado a partir de HTML__mais_de_um__DO_SISTEMA_E_AFINS.md. Não edite à mão: altere o conteúdo no material de referência. */
export const ASPECT_INFO = {
 "veneno": {
  "icon": "☣",
  "description": "Acúmulo de toxinas no corpo.",
  "note": "",
  "worsensWhenRising": true,
  "stages": [
   {
    "threshold": "33%",
    "name": "Envenenado",
    "lines": [
     "Teste de Constituição CD 10. Se falhar, adquire uma doença comum temporária.",
     "Testado a cada turno ou minuto, até o máximo de 3 vezes (5 vezes se estiver Resfriado por Congelamento)."
    ]
   },
   {
    "threshold": "67%",
    "name": "Tóxico",
    "lines": [
     "Adquire uma doença grave.",
     "O limite de doenças comuns temporárias é duplicado e o tempo atual das doenças que já tiver é dobrado."
    ]
   },
   {
    "threshold": "100%",
    "name": "Contagiado",
    "lines": [
     "Os rins começam a falhar. O personagem:",
     "- falha automaticamente em testes de Força;",
     "- falha automaticamente em testes de respiração;",
     "- começa a alucinar;",
     "- pode morrer."
    ]
   }
  ],
  "interactions": [
   {
    "with": "congelamento",
    "name": "Metabolismo Lento"
   },
   {
    "with": "quentura",
    "name": "Septicemia Acelerada"
   },
   {
    "with": "morte",
    "name": "Putrefação Viva"
   }
  ]
 },
 "radiante": {
  "icon": "☀",
  "description": "Quanto maior, mais forte a influência da luz sobre o alvo.",
  "note": "",
  "worsensWhenRising": true,
  "stages": [
   {
    "threshold": "33%",
    "name": "Iluminado",
    "lines": [
     "O corpo do alvo começa a brilhar. Nesse estado, ele não consegue ficar oculto."
    ]
   },
   {
    "threshold": "67%",
    "name": "Êxtase Devocional",
    "lines": [
     "Teste de Alma CD 18. Se falhar:",
     "- a sanidade diminui, equivalente ao valor entre o resultado e a CD;",
     "- flashes aparecem em sua mente;",
     "- passa a adorar uma entidade de luz aleatória.",
     "As entidades de luz podem interferir para ganhar sua adoração. A CD muda conforme a circunstância; o teste é refeito a cada minuto (4 turnos), depois do valor diminuir."
    ]
   },
   {
    "threshold": "100%",
    "name": "Lunático pelo Sol",
    "lines": [
     "O alvo perde completamente o controle do corpo e se torna um lunático da divindade de luz.",
     "Ao atingir 100%, o aspecto não se reduz naturalmente e aumenta em 1 a cada dia."
    ]
   }
  ],
  "interactions": [
   {
    "with": "sombra",
    "name": "Purificação Forçada"
   },
   {
    "with": "morte",
    "name": "Combustão Espiritual"
   }
  ]
 },
 "morte": {
  "icon": "☠",
  "description": "Degradação vital do corpo. Quanto maior, mais perto da morte completa.",
  "note": "",
  "worsensWhenRising": true,
  "stages": [
   {
    "threshold": "33%",
    "name": "Necrose",
    "lines": [
     "O corpo começa a necrosar. O alvo:",
     "- não pode receber vida temporária;",
     "- recebe 1/4 (25%) a mais de dano de efeitos de dano contínuo."
    ]
   },
   {
    "threshold": "67%",
    "name": "Morrendo",
    "lines": [
     "A cada minuto (4 rodadas), teste de Constituição CD 15 (a CD pode mudar conforme a circunstância). Se falhar:",
     "- perde 1d4 da vida máxima/atual;",
     "- a vida máxima é reduzida permanentemente.",
     "Se passar, o efeito segue até receber tratamento."
    ]
   },
   {
    "threshold": "100%",
    "name": "Morto",
    "lines": [
     "Os pontos de vida atuais do alvo caem a 0 imediatamente.",
     "Se possuir efeito de renascimento, ele é ativado. Depois, o aspecto volta para 67% (arredondado para baixo)."
    ]
   }
  ],
  "interactions": [
   {
    "with": "sangue",
    "name": "Falência Vital"
   },
   {
    "with": "sombra",
    "name": "Dissolução Existencial"
   },
   {
    "with": "radiante",
    "name": "Combustão Espiritual"
   },
   {
    "with": "veneno",
    "name": "Putrefação Viva"
   }
  ]
 },
 "quentura": {
  "icon": "♨",
  "description": "Calor acumulado no corpo.",
  "note": "Resistência a fogo não se aplica a este aspecto. Imunidade o anula completamente.",
  "worsensWhenRising": true,
  "stages": [
   {
    "threshold": "33%",
    "name": "Quente",
    "lines": [
     "Teste de Constituição a cada turno. Se falhar, derruba o que estiver segurando (um teste por item).",
     "A defesa mágica máxima por turno é reduzida em 10%."
    ]
   },
   {
    "threshold": "67%",
    "name": "Superaquecendo",
    "lines": [
     "Leva 1d6 de dano por turno, a cada rodada, direto na vida. Esse dano não pode ser resistido, anulado, reduzido nem protegido.",
     "Em febre: desvantagem em todos os ataques e testes físicos, resistência a vírus e sede que aumenta drasticamente a cada segundo."
    ]
   },
   {
    "threshold": "100%",
    "name": "Pegando Fogo",
    "lines": [
     "O dano sobe para 1d10 em vez de 1d6.",
     "Falência dos órgãos: precisa urgentemente de tratamento médico, ou começa a perder órgãos.",
     "Teste de Constituição CD 21. Se falhar, perde a consciência até receber tratamento; se demorar, pode morrer.",
     "Ao chegar a 150%, o personagem morre."
    ]
   }
  ],
  "interactions": [
   {
    "with": "congelamento",
    "name": "Choque Térmico"
   },
   {
    "with": "sangue",
    "name": "Colapso Hipovolêmico"
   },
   {
    "with": "veneno",
    "name": "Septicemia Acelerada"
   }
  ]
 },
 "congelamento": {
  "icon": "❄",
  "description": "Frio acumulado no corpo.",
  "note": "Resistência a frio não se aplica a este aspecto. Imunidade o anula completamente.",
  "worsensWhenRising": true,
  "stages": [
   {
    "threshold": "33%",
    "name": "Resfriado",
    "lines": [
     "Desvantagem em testes físicos.",
     "Vantagem em testes de respiração, mas sem respirar por mais tempo.",
     "Contrai doenças infecciosas com mais facilidade."
    ]
   },
   {
    "threshold": "67%",
    "name": "Congelando",
    "lines": [
     "Metade do movimento máximo, mínimo de 5 ft. Perde a vantagem em testes de respiração.",
     "Todas as ações físicas com desvantagem.",
     "Ambas as barras de defesa regeneram 10% menos por turno (ex.: de 10 passa a 9)."
    ]
   },
   {
    "threshold": "100%",
    "name": "Fora do Tempo",
    "lines": [
     "Teste de Constituição CD 21 a cada turno. Se falhar, não realiza nenhuma ação, incluindo ataques e movimentos. Recebe +1 nível de exaustão.",
     "A regeneração do aspecto é zerada: sem recuperação natural.",
     "A cada 33% acima de 100%: +1 nível de exaustão e desvantagem nos testes para agir.",
     "Aos 150%, o alvo fica completamente imóvel.",
     "Leva 1d4 de dano por rodada, +1d4 a cada 10% acima de 100%."
    ]
   }
  ],
  "interactions": [
   {
    "with": "quentura",
    "name": "Choque Térmico"
   },
   {
    "with": "veneno",
    "name": "Metabolismo Lento"
   },
   {
    "with": "sangue",
    "name": "Cristalização Hemática"
   }
  ]
 },
 "sangue": {
  "icon": "♥",
  "description": "Funciona ao contrário: quanto menor, pior. Também é a quantidade mínima para a sobrevivência.",
  "note": "",
  "worsensWhenRising": false,
  "stages": [
   {
    "threshold": "100%",
    "name": "Normal",
    "lines": [
     "Nada acontece."
    ]
   },
   {
    "threshold": "80%",
    "name": "Vertigem Hemática",
    "lines": [
     "Tontura: testes de concentração com desvantagem."
    ]
   },
   {
    "threshold": "70%",
    "name": "Hemorragia",
    "lines": [
     "Estado de confusão: não consegue manter a concentração."
    ]
   },
   {
    "threshold": "50%",
    "name": "Hipovolêmico",
    "lines": [
     "Teste de Constituição. Se falhar, perde a consciência.",
     "Ao chegar a 30%, resulta em morte."
    ]
   }
  ],
  "interactions": [
   {
    "with": "congelamento",
    "name": "Cristalização Hemática"
   },
   {
    "with": "quentura",
    "name": "Colapso Hipovolêmico"
   },
   {
    "with": "morte",
    "name": "Falência Vital"
   },
   {
    "with": "sombra",
    "name": "Esvaecimento"
   }
  ]
 },
 "sombra": {
  "icon": "◐",
  "description": "Funciona ao contrário: quanto menor, pior. Também é a quantidade mínima para a sobrevivência.",
  "note": "",
  "worsensWhenRising": false,
  "stages": [
   {
    "threshold": "100%",
    "name": "Normal",
    "lines": [
     "Nada acontece."
    ]
   },
   {
    "threshold": "75%",
    "name": "Despersonalização",
    "lines": [
     "Desvantagem em testes de Inteligência e Sabedoria."
    ]
   },
   {
    "threshold": "50%",
    "name": "Esquecimento",
    "lines": [
     "Teste de Inteligência, sem desvantagem, CD 18. É periódico, com frequência definida pelo mestre (pelo menos uma vez por dia). Se falhar, uma memória comum é esquecida permanentemente.",
     "- falha por 2/3 (≥ 12): a memória pode ser recuperada junto com a Sombra;",
     "- falha crítica: memórias importantes são perdidas permanentemente.",
     "As memórias podem ser escolhidas pelo jogador ou pelo mestre.",
     "Desvantagem em testes de Luz/Radiante ou em salvaguardas de magias desses elementos."
    ]
   },
   {
    "threshold": "25%",
    "name": "Mente Perdida",
    "lines": [
     "Teste de Inteligência, sem desvantagem, CD 21.",
     "- falhou: uma memória importante é perdida, inclusive por quem a conhece mas não participou, de forma permanente;",
     "- passou: uma memória comum é perdida. Teste de Sorte: se passar, a perda é temporária; se falhar, permanente."
    ]
   },
   {
    "threshold": "0%",
    "name": "Inexistente",
    "lines": [
     "Ninguém se lembra de quem o personagem é, nem ele mesmo.",
     "Se a Sombra não for recuperada, o efeito é resetado e as memórias são perdidas novamente em um tempo determinado pelo mestre."
    ]
   }
  ],
  "interactions": [
   {
    "with": "morte",
    "name": "Dissolução Existencial"
   },
   {
    "with": "sangue",
    "name": "Esvaecimento"
   },
   {
    "with": "radiante",
    "name": "Purificação Forçada"
   }
  ]
 }
};

export const INTERACTION_INFO = [
 {
  "name": "Esvaecimento",
  "icon": "◌",
  "aspects": [
   "sombra",
   "sangue"
  ],
  "condition": "Soma de Sombra e Sangue abaixo de 100%",
  "lines": [
   "O alvo começa a desaparecer da realidade e tem vantagem em testes de furtividade."
  ]
 },
 {
  "name": "Combustão Espiritual",
  "icon": "✹",
  "aspects": [
   "morte",
   "radiante"
  ],
  "condition": "Morte e Radiante/Luz no 1º nível",
  "lines": [
   "4d6 de dano radiante e 4d6 de dano necrótico, aplicados na defesa e sem redução por resistência.",
   "Se Morte estiver no 2º nível, o dano é dobrado."
  ]
 },
 {
  "name": "Purificação Forçada",
  "icon": "✧",
  "aspects": [
   "sombra",
   "radiante"
  ],
  "condition": "Perda de memória por Sombra e Radiante/Luz no 2º nível",
  "lines": [
   "Os testes do efeito de Radiante/Luz são feitos com desvantagem.",
   "Com Sombra em 0%, esses testes são falhas imediatas."
  ]
 },
 {
  "name": "Dissolução Existencial",
  "icon": "❍",
  "aspects": [
   "morte",
   "sombra"
  ],
  "condition": "Morte no 2º estado e algum estado de perda de memória por Sombra",
  "lines": [
   "Efeitos de reviver podem falhar: faz-se um teste de Sorte.",
   "No último estado, o alvo não pode ser revivido, a menos que a magia diga o contrário."
  ]
 },
 {
  "name": "Putrefação Viva",
  "icon": "☣",
  "aspects": [
   "morte",
   "veneno"
  ],
  "condition": "Morte e Veneno no 1º estado",
  "lines": [
   "As doenças se tornam incuráveis.",
   "Dura até um dos aspectos cair abaixo do nível 1."
  ]
 },
 {
  "name": "Falência Vital",
  "icon": "✚",
  "aspects": [
   "morte",
   "sangue"
  ],
  "condition": "Pelo menos o 1º nível de Morte e de Sangue",
  "lines": [
   "Os testes causados pelo efeito de Morte têm +1 desvantagem.",
   "Se um dos dois estiver no 2º nível: o dano à vida máxima é dobrado e os testes têm +2 desvantagens."
  ]
 },
 {
  "name": "Septicemia Acelerada",
  "icon": "☢",
  "aspects": [
   "quentura",
   "veneno"
  ],
  "condition": "No mínimo o 1º nível de Quentura e de Veneno",
  "lines": [
   "Testes contra toxinas são feitos com desvantagem.",
   "O limite máximo aumenta em +1."
  ]
 },
 {
  "name": "Colapso Hipovolêmico",
  "icon": "⇩",
  "aspects": [
   "quentura",
   "sangue"
  ],
  "condition": "Quentura no 2º nível e Sangue abaixo de 70%",
  "lines": [
   "O alvo pode desmaiar: teste de Constituição CD 21 − modificador de Constituição (ex.: com +1, a CD é 20).",
   "A desidratação aumenta ainda mais rápido."
  ]
 },
 {
  "name": "Cristalização Hemática",
  "icon": "◇",
  "aspects": [
   "sangue",
   "congelamento"
  ],
  "condition": "Sangue abaixo de 50% e pelo menos o 1º estado de Congelamento",
  "lines": [
   "A chance de perder a consciência e/ou morrer aumenta: os testes para evitar isso têm +1 desvantagem."
  ]
 },
 {
  "name": "Metabolismo Lento",
  "icon": "◔",
  "aspects": [
   "congelamento",
   "veneno"
  ],
  "condition": "Ativa assim que se adquire o 1º nível de Congelamento",
  "lines": [
   "Todo fator que aumenta Veneno é dobrado, limitado a +3 por fator.",
   "2º nível de Congelamento: o limite sobe para 6.",
   "3º nível: o aumento é dobrado, sem limite máximo."
  ]
 },
 {
  "name": "Choque Térmico",
  "icon": "⚡",
  "aspects": [
   "congelamento",
   "quentura"
  ],
  "condition": "Congelamento e Quentura no 1º nível",
  "lines": [
   "Ambos diminuem 3 pontos. O alvo sofre 3d6 de fogo e 3d6 de frio, aplicados na barra de defesa.",
   "Um no 2º estado e o outro chegando ao 1º: 6d6 de fogo e 6d6 de frio.",
   "Ambos no 2º nível, ou um no 3º (100%): 12d6 de fogo e 12d6 de frio.",
   "Redução: se um estiver no 2º e outro no 1º, o do 2º volta 3 pontos (ou o suficiente para ficar 1 ponto abaixo do 2º nível) e o do 1º diminui 3. Se na rodada seguinte (25 segundos depois) ambos estiverem no 1º, o choque se aplica de novo. Quem estiver no 3º nível perde 3 pontos."
  ]
 }
];
