/* Gerado a partir de HTML__mais_de_um__DO_SISTEMA_E_AFINS.md. Não edite à mão: altere o conteúdo no material de referência. */
export const RACE_DETAILS = {
 "arctive": {
  "name": "Arctive",
  "value": 4,
  "color": "#2a7f8f",
  "html": "<p>Seres humanoides pequenos e astutos, com forte memória, principalmente sobre criaturas encontradas. Costumam viajar sozinhos ou em pequenos grupos, catalogando o que encontram. Com o passar da vida, é comum terem problemas de visão.</p><ul><li><b>Vida:</b> 60–80 anos</li><li><b>Altura:</b> 1 m – 1,2 m</li><li><b>Peso:</b> 20 kg – 35 kg</li><li><b>Deslocamento:</b> 20 ft</li></ul><h3>Principais características</h3><ul><li><b>✎ Catalogador +1</b> — Perícia principal: descobre informações sobre uma criatura sem precisar de estudo aprofundado. Dependendo da circunstância, pode revelar fraquezas só de olhar.</li><li><b>◉ Visão no escuro</b> — Enxerga no escuro em um raio de 50 ft ao redor.</li></ul>",
  "choices": []
 },
 "amaldicoado": {
  "name": "Amaldiçoado",
  "value": 6,
  "color": "#5b2a86",
  "html": "<p>Raça humanoide semelhante aos humanos, mas com corpo e mente cobertos por maldições. A maioria não sabe quando foi amaldiçoada, ou se já nasceu assim. Estatura e peso podem mudar por causa das maldições.</p><ul><li><b>Vida:</b> 80–90 anos</li><li><b>Altura:</b> 1,60 m – 1,85 m</li><li><b>Peso:</b> 60 kg – 100 kg</li><li><b>Deslocamento:</b> 30 ft</li></ul>",
  "choices": [
   {
    "key": "amaldicoado_0",
    "title": "Regras das maldições",
    "hint": "Cada amaldiçoado tem de duas a todas as maldições. Se um status chegar a 0 e a maldição cobrar pontos nesse status, ela não é imposta.",
    "min": 2,
    "max": 9,
    "options": [
     {
      "id": "acorrentado",
      "icon": "⛓",
      "title": "Acorrentado",
      "text": "",
      "penalty": "−2 carisma, −5 força e −5 destreza.",
      "bonus": "+8 pontos para distribuir entre inteligência e sabedoria, sem afetar o limite máximo (24).",
      "look": "Correntes presas ao corpo, de vários tamanhos e lugares."
     },
     {
      "id": "pele_escamosa",
      "icon": "❖",
      "title": "Pele escamosa",
      "text": "",
      "penalty": "−2 carisma e −10 ft de deslocamento.",
      "bonus": "+2 de CA base e vantagem para resistir a agarrões.",
      "look": "Escamas viscosas espalhadas aleatoriamente pela pele."
     },
     {
      "id": "bracos_multiplos",
      "icon": "✋",
      "title": "Braços múltiplos",
      "text": "",
      "penalty": "1 braço extra: −2 constituição, −1 inteligência ou sabedoria, −2 carisma. 2 braços extras: −4 constituição, −2 inteligência ou sabedoria, −3 carisma.",
      "bonus": "Carrega mais itens. Com quatro braços, ganha multiataque: se a arma permite dois ataques, faz um terceiro caso tenha outra variante dela (ex.: três adagas).",
      "look": "Braços extras saindo do corpo."
     },
     {
      "id": "esquecidos",
      "icon": "☁",
      "title": "Esquecidos",
      "text": "",
      "penalty": "Perde aleatoriamente parte da memória, como se perdesse parte da sombra.",
      "bonus": "+3 em testes de concentração.",
      "look": ""
     },
     {
      "id": "escravo",
      "icon": "⚑",
      "title": "Escravo",
      "text": "",
      "penalty": "+1 desvantagem em todos os testes, recebe ordens aleatórias que não pode recusar (mesmo contra sua vontade) e −1 carisma.",
      "bonus": "Vantagem em testes para cumprir a ordem e pode ordenar a si mesmo uma ordem de valor igual ou menor, com +1 vantagem até cumpri-la.",
      "look": ""
     },
     {
      "id": "fragil",
      "icon": "✚",
      "title": "Frágil",
      "text": "",
      "penalty": "−1 carisma e não pode obter resistência de nenhuma forma.",
      "bonus": "Retribui parte do dano físico sofrido, até 10% da vida máxima do personagem ou do alvo (o que for menor).",
      "look": "Aparência realmente frágil."
     },
     {
      "id": "instavel",
      "icon": "≈",
      "title": "Instável",
      "text": "",
      "penalty": "−2 carisma, −2 constituição e pode derrubar itens aleatoriamente.",
      "bonus": "Não pode ser flanqueado; ao cair, faz teste (1d100, resultado 50+) para anular ou resistir ao dano de queda.",
      "look": "Parece teletransportar-se a uma distância mínima."
     },
     {
      "id": "perseguido_pela_morte",
      "icon": "☠",
      "title": "Perseguido pela Morte",
      "text": "",
      "penalty": "Ao voltar da morte por passar no teste, sofre um efeito narrativo negativo.",
      "bonus": "+1 vantagem na mecânica contra a morte.",
      "look": ""
     },
     {
      "id": "fraqueza",
      "icon": "⚖",
      "title": "Fraqueza",
      "text": "",
      "penalty": "2 ou 3 fraquezas aleatórias, definidas antes das resistências (2 fraquezas → 1 resistência; 3 → 2).",
      "bonus": "1 ou 2 resistências aleatórias.",
      "look": ""
     }
    ]
   }
  ]
 },
 "ayaa": {
  "name": "Ayaa",
  "value": 7,
  "color": "#ff8b00",
  "html": "<p>Humanoides de aparência semelhante à humana, com características físicas de animais. Têm pelo menos um traço visual animal, com anatomia muito próxima à humana. Todos compartilham um sentido bestial: proficiência em sobrevivência e previsão de perigo.</p><ul><li><b>Vida:</b> 80–120 anos</li><li><b>Altura:</b> 1 m – 2,2 m</li><li><b>Peso:</b> 40 kg – 150 kg</li><li><b>Deslocamento:</b> 35 ft</li></ul>",
  "choices": [
   {
    "key": "ayaa_0",
    "title": "Escolha uma parte animal",
    "hint": "",
    "min": 1,
    "max": 1,
    "options": [
     {
      "id": "raposa",
      "icon": "♦",
      "title": "Raposa",
      "text": "+1 inteligência, +1 destreza e +1 nível em furtividade.",
      "penalty": "",
      "bonus": "",
      "look": "Caudas longas e fofas, orelhas triangulares pontudas, cores laranja ou vermelha."
     },
     {
      "id": "lobo",
      "icon": "♞",
      "title": "Lobo",
      "text": "40 ft de movimento inicial e +1 em intuição, com vantagem em intuição se um aliado estiver a até 10 ft.",
      "penalty": "",
      "bonus": "",
      "look": "Cabelos mais longos, orelhas grossas, cauda densa, cores brancas ou pretas."
     },
     {
      "id": "zebra",
      "icon": "▥",
      "title": "Zebra",
      "text": "+1 força e +2 constituição.",
      "penalty": "",
      "bonus": "",
      "look": "Pele com padrões claros e escuros, cabelo mais volumoso no centro."
     },
     {
      "id": "urso",
      "icon": "✊",
      "title": "Urso",
      "text": "+2 força e +1 nível em grappling (desarmado).",
      "penalty": "",
      "bonus": "",
      "look": "Orelhas e cauda arredondadas."
     },
     {
      "id": "cabra",
      "icon": "▲",
      "title": "Cabra",
      "text": "+2 acrobacia, imunidade a terreno difícil por relevo e +1 em inteligência ou sabedoria.",
      "penalty": "",
      "bonus": "",
      "look": "Chifres arredondados, pernas anguladas e/ou com casco."
     },
     {
      "id": "tartaruga",
      "icon": "⬢",
      "title": "Tartaruga",
      "text": "+2 de CA e prende a respiração por horas.",
      "penalty": "",
      "bonus": "",
      "look": "Tons esverdeados e casco nas costas."
     },
     {
      "id": "arraia",
      "icon": "≋",
      "title": "Arraia",
      "text": "Cauda pontiaguda: 1d4 perfurante + veneno (3 pontos), +1d4 elétrico na chuva/água. Respira na água. Acerto igual ao mod. de destreza completo.",
      "penalty": "",
      "bonus": "",
      "look": "Cauda obrigatória, ligações torácicas e guelras."
     }
    ]
   }
  ]
 },
 "constructo": {
  "name": "Constructo",
  "value": 15,
  "color": "#6e6e6e",
  "html": "<p>Seres conscientes feitos de pedra ou metal, naturalmente lentos e pesados. São mais construções que uma raça biológica, pois não têm método de reprodução. Vivem até o material do corpo se desgastar, e podem substituí-lo para viver ainda mais.</p><ul><li><b>Vida:</b> Até o desgaste do material</li><li><b>Altura:</b> 1,8 m – 3,2 m</li><li><b>Peso:</b> 290 kg – 400 kg</li><li><b>Deslocamento:</b> 15 ft</li></ul><h3>Principais características</h3><ul><li><b>◈ Sem alma</b> — Imune a dano de alma, a veneno e a falta de sangue. Ainda pode sofrer efeitos normais, como sono e amedrontado.</li><li><b>▣ Corpo blindado</b> — +2 de CA.</li><li><b>ϟ Condutor</b> — Fraco contra eletricidade.</li><li><b>⚙ Rigidez</b> — +1 desvantagem em testes de destreza.</li></ul>",
  "choices": []
 },
 "draconato": {
  "name": "Draconato",
  "value": 13,
  "color": "#850000",
  "html": "<p>Raça humanoide de pele escamosa. Suas origens são desconhecidas, mas muitos dizem que descendem de dragões ou wyverns, teoria comumente aceita, ainda que sem prova.</p><ul><li><b>Vida:</b> 300–500 anos</li><li><b>Altura:</b> 1,70 m – 2,50 m</li><li><b>Peso:</b> 90 kg – 160 kg</li><li><b>Deslocamento:</b> 30 ft</li></ul><h3>Principais características</h3><ul><li><b>◆ Pele resistente</b> — +1 de CA.</li><li><b>✹ Resistência elemental</b> — Todo draconato resiste a um elemento, marcado pela cor. As cores mudam conforme evoluem: os físicos escurecem até o preto, os demais ficam mais opacos.</li></ul>",
  "choices": [
   {
    "key": "draconato_1",
    "title": "Elemento e coloração",
    "hint": "",
    "min": 1,
    "max": 1,
    "options": [
     {
      "id": "contundente_perfurante_ou_cortante",
      "icon": "⚔",
      "title": "Contundente, perfurante ou cortante",
      "text": "Cinza",
      "penalty": "",
      "bonus": "",
      "look": ""
     },
     {
      "id": "acido",
      "icon": "☣",
      "title": "Ácido",
      "text": "Verde",
      "penalty": "",
      "bonus": "",
      "look": ""
     },
     {
      "id": "fogo",
      "icon": "♨",
      "title": "Fogo",
      "text": "Vermelho",
      "penalty": "",
      "bonus": "",
      "look": ""
     },
     {
      "id": "frio",
      "icon": "❄",
      "title": "Frio",
      "text": "Azul",
      "penalty": "",
      "bonus": "",
      "look": ""
     },
     {
      "id": "relampago",
      "icon": "ϟ",
      "title": "Relâmpago",
      "text": "Azul",
      "penalty": "",
      "bonus": "",
      "look": ""
     }
    ]
   }
  ]
 },
 "humano": {
  "name": "Humano",
  "value": 5,
  "color": "#111111",
  "html": "<p>Ser desprezível de rápida adaptação, principalmente por seu costume de se agrupar em grandes grupos e dividir tarefas.</p><ul><li><b>Vida:</b> 50–100 anos</li><li><b>Altura:</b> 1,60 m – 1,80 m</li><li><b>Peso:</b> 50 kg – 100 kg</li><li><b>Deslocamento:</b> 30 ft</li></ul><h3>Principais características</h3><ul><li><b>✚ Adaptação</b> — Aptidões em diferentes áreas: aloca +3 pontos distribuídos em um a três status.</li><li><b>♟ Dura-maters</b> — +1 nível em até 3 dura-maters (não custam pontos, mas entram no nível de evolução).</li></ul>",
  "choices": []
 }
};
