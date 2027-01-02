# Zero — sistema para Foundry VTT v14 (v0.9.22)

Sistema d20 Zero (Black Cat): árvore de perícias (Pia › Aracnoide › Dura-mater), aspectos, magia por essência/sobrecarga,
importador do grimório e fichas no visual Black Cat (painéis creme, cabeçalho vinho, abas escuras com sublinhado dourado).

## Instalação
No Foundry: **Sistemas de Jogo** › **Instalar Sistema** › cole a URL do manifesto no campo inferior e instale:

```
https://github.com/darickfaraujo-wq/Zero/releases/latest/download/system.json
```

Instalação manual: baixe o `zero.zip` da página de *Releases*, extraia em `Data/systems/zero/` e reinicie o Foundry. Crie um mundo com o sistema **Zero**.
Requer **Foundry v14** (`system.json`). O sistema usa APIs atuais (ApplicationV2, DataModels, `renderChatMessageHTML`, DialogV2).

## Importar o grimório
1. Como mestre, abra a aba **Itens** › **Importar JSON** (ou `game.zero.api.importItems(json, { destination: "world" | "packs" })`).
2. Escolha o arquivo (ou cole o JSON) e o destino: diretório do mundo ou compêndios **Zero | Grimório** (talentos, magias, equipamentos).
3. Leia a prévia (criar / atualizar / sem mudanças / conflitos / avisos) e confirme.

Reimportar o mesmo arquivo não cria nem altera nada. Campos que o jogador mexeu (aprendido, equipado) são preservados.
O seu `grimorio-2026-11-21.json` (78 talentos, 38 magias, 16 equipamentos) é coberto por teste automático.

| No JSON | No sistema |
|---|---|
| `nome`, `descricao`, `tags`, `custo_pontos`, `id` | nome, descrição (HTML seguro), tags, `cost`, `sourceId` |
| Magia `nivel` "1"–"3" | `level`; sobrecarga e limiar vêm da tabela por nível |
| Magia `nivel` "Fundamental" | nível 0 (categoria própria), sobrecarga 0 editável |
| Magia `custo_essencia` | `essenceCost` — **custo próprio da magia** (antes era sobrescrito por 10 × nível) |
| `upgrades`, `modo_custo_upgrade`, `custo_upgrade_unico` | upgrades compráveis; modo "único" = um preço pago uma vez |
| `requisitos`, `requisitos_refs` | pré-requisitos verificados ao aprender (atributo, perícia, classe/subclasse, talento) |
| Equipamento com `dano` / tag Arma | item **Arma**: `"1d4+mod"` → `1d4+@mod`; `"1d6/1d8/1d12"` → variantes; tipo de dano |
| `atributo` "Str/Dex" | atributo de ataque **acuidade** (maior entre Força e Destreza) |
| `atributo` "11+dex", "14+dex", "18" | CA base da armadura (`armorBase` + soma Destreza ou não) |
| Tag Catalizador | arma que também é **canalizador** (libera magias que exigem canalizador) |

## O que mudou nesta versão
Veja `CHANGELOG.md`. Resumo: importador reescrito para o formato real; árvore de perícias fiel à ficha HTML (marcações V/I/Y/T/c/n e
especializações); testes d20 por uma única função; socket para o mestre aplicar dano/efeitos pedidos por jogadores; DataModels;
fichas em ApplicationV2; `template.json` removido; código dividido em módulos; visual Black Cat.

### Novidades da 0.9.0
- **Apagar atividade** funciona (e partes de dano/efeitos); sentidos e escolhas de raça também apagam de verdade.
- **Recuperação:** *Recuperar essência* e *Recuperar sobrecarga* (valor fixo por clique = essência inicial × T × 10%; em combate ficam bloqueados). Descanso curto = essência inicial × T; longo = × 3, para essência e sobrecarga. A base é sempre a essência inicial, nunca o máximo aumentado pela perícia Essência.
- **Barra de sobrecarga** (100% = 40) com marcas dos limiares dos níveis 9 a 1; no modo de edição, Vida, Stamina, Essência e Sobrecarga atuais viram campos numéricos.
- **Máximo dos aspectos** (Veneno, Radiante, Morte, Quentura, Congelamento): 10 por padrão, definido na raça e alterado por talentos ativos (`definir`/`somar`); o botão **Máx** é um ajuste manual (com **Auto** para limpar). Sangue e Sombra seguem em %. Fichas antigas são convertidas uma única vez (40/100 → 4/10).
- **Atividades:** *Exige acerto* em dano/cura/efeito; encadeamento sem cobrar duas vezes; campo *Corpo a corpo* usado por Paralisado, Inconsciente e Caído.
- **Condições:** Cego/Surdo/Mudo falham sozinhos em testes do sentido (escolha no diálogo do teste); Caído move a iniciativa para o fim se ainda não agiu.
- **Valores de regra não alterados pela escala 10** (conferir com a mesa): Quentura/Congelamento −3 por descanso, Radiante +1 por dia em estágio 3, limite de ±100 por efeito de aspecto e as quantidades dos efeitos já configurados em itens.
- **Dura-maters com especialização:** nível geral = soma das especializações (não é upável). O acerto soma só a especialização escolhida; aprender/evoluir/treinar perguntam qual especialização sobe e (evoluir/treinar) se a dificuldade usa o nível geral ou o da especialização. O nível geral antigo vira a especialização "Geral" (uma única vez).
- **Multi-ataque, consumível e recarga:** novas atividades (ver o item de atividades). Exemplo de uso: uma arma com a atividade *Disparo* (consumível: pente 6/6, gasta 1), uma atividade *Recarga* (recarrega 1, 2 ou o pente todo, gastando a ação escolhida) e um *Multi-ataque* que dispara 3 vezes. O botão **Reabastecer** do cartão enche ou soma ao valor.
- **Vida temporária** (barra sob a Vida; absorve o dano antes da Vida; Necrose impede de receber) e **carga** (peso em kg; capacidade = Força efetiva × 7 + bônus; só informa, sem penalidades).
- **Compêndios oficiais:** ao abrir o mundo como mestre, o sistema popula "Zero | Grimório" com os talentos, magias e equipamentos oficiais (e os contêineres), já com atividades, consumíveis, recargas e marcas. Para ressincronizar: `game.zero.api.syncOfficialCompendia()`.
- **Slots e contêineres:** cada item tem tamanho (P=1 … E=5 slots) e peso em kg; contêineres limitam slots e kg; use o botão de caixa na linha do item para guardar/tirar. Itens em lote pesam menos conforme são usados e somem ao zerar, exceto se marcados "em caixa".
- **Marcas no corpo:** aba de aspectos; magias de Desenhos gastam 1 uso do Instrumento de Marcação.
- **Esta rodada:** grimório de 2026-12-06 (contêineres do arquivo), sobrecarga correta e barra invertida, dura-maters sem "nível geral" (especializações escolhidas nas configurações), pentes, kits ligados a perícias, contêineres com grade de slots, melhorias que liberam atividades, descrições sem Markdown, talentos com atividades, mensagens só para mestres, rolagens privadas/cegas, confirmar acerto só para mestre, edição só para mestre e interface para celular.
- **Pendente:** Respiração/fôlego.

### Ajustes da 0.8.3
- A mensagem permanente de modo/criação foi removida. A criação só exige as sete rolagens; associar cada resultado a um atributo é opcional.
- Edição de nível e sucessos de dura-mater ganhou colunas/campos mais largos.
- (Substituído na 0.9.0) A recuperação deixou de depender das horas do mundo: veja as novidades da 0.9.0.
- Características raciais compatíveis aplicam bônus derivados sem alterar os valores-base. Na criação, é possível marcar uma característica como já aplicada manualmente, evitando duplicação. Efeitos que dependem de escolhas ou contexto permanecem identificados para ajuste manual.
- Atividades podem chamar outras atividades do mesmo item por botões separados no chat. Custos de essência/stamina podem somar ao custo-base do item ou substituí-lo; itens com atividades também têm custo-base de stamina.
- Condições de petrificação aplicam resistência a dano e bloqueiam alterações de Veneno/Sangue; inconsciência zera Evasão, e condições do alvo ajustam a rolagem no momento de aplicar o ataque. Sentidos ativos reduzem a desvantagem contra alvo invisível.
- Cartões do chat usam paleta vinho/creme em vez do fundo/texto cinza.

## Criação × edição (0.8.0)
Dois conceitos diferentes:
- **Criação**: o personagem ainda está sendo montado (selo "Em criação"). Só o mestre volta uma ficha pronta para a criação (botão na aba Ficha; a trava vale também no `_preUpdate`).
- **Modo de edição**: interruptor no cabeçalho de uma ficha **pronta** (cadeado). Desligado, a ficha só joga: testes, ataques, magias, descansos, tratar/curar feridas, favoritar. Ligado, destrava as alterações da ficha (aprender, evoluir, adicionar/remover itens, aspectos, condições…). Na criação a edição está sempre ligada.

| | **Em criação** | **Ficha criada** |
|---|---|---|
| Usar dura-mater, atributo, habilidade ou magia | **bloqueado** | liberado |
| Atributos | rolagem 21d4; atribuição opcional | só o mestre edita |
| Sucessos | 1 ponto compra 1 sucesso | vêm dos testes (botão *Confirmar* do chat); não se compram |
| Tentativas | 1 ponto compra 1 tentativa **de uma aracnoide** | *Gerar tentativas* na aracnoide (d10 por ponto de sucesso dela) |
| Evoluir dura-mater | gasta uma tentativa da aracnoide | idem |
| Talentos e magias | custam pontos | custam pontos (concedidos pelo mestre) |
| Armas e equipamentos | custam pontos | **gratuitos** |
| Qualidades de raça | escolhidas aqui | **travadas** |

**Tentativas por aracnoide:** gerar tentativas consome os pontos de sucesso *da aracnoide* e mantém as tentativas; a opção some até a aracnoide ganhar outro ponto, e gerar de novo **pede confirmação** e substitui as tentativas anteriores. Evoluir uma dura-mater com sucesso zera as tentativas *daquela* aracnoide; falhar gasta 1. Subir uma pia-mater **pede confirmação** e zera os sucessos de todas as dura-maters e aracnoides dela.

**Testes:** só se informam as vantagens e as desvantagens (acumuláveis; uma vantagem anula uma desvantagem). Condições, exaustão e aspectos somam sozinhos. O teste não mostra CD e traz o botão de confirmar o sucesso. Clicar no nome da dura-mater abre um menu com *Fazer teste*.

## Novidades da 0.8.0
- **Atividades (estilo D&D)** em armas, equipamentos, magias, talentos e características: *Ataque*, *Dano*, *Salvaguarda*, *Cura*, *Efeito* (aspecto, stamina, vida, condição) e *Utilidade*, todas com campos de formulário (sem JSON). Itens e importações antigos migram sozinhos.
- **Tipos de dano em caixa de seleção**, com o compêndio *Zero | Tipos de dano* (os 13 do D&D). Criar um item do tipo **Tipo de dano** o adiciona à lista na hora; o campo *Dano físico* decide quem sofre a redução de dano físico.
- **Acerto e confirmação:** o cartão mostra o valor do acerto e o botão de confirmar (Acerto Armado para armas, Precisão mágica para magias de ataque, Força mágica para salvaguardas).
- **Alvo escolhido depois:** *Aplicar* usa os tokens selecionados no momento do clique e pergunta antes (acerto contra CA/Evasão, resultado da salvaguarda, qual ferida curar e se conta como tratamento).
- **Ferimentos:** tratar pergunta a cura e em quais descansos vale o bônus (curto, longo ou ambos); curar ferida; descansos na própria aba; **Efeitos das feridas** (mestre): regras que você define, por exemplo "cada ferida reduz 1% do Sangue por rodada". Nenhuma vem pronta.
- **Movimento** na ficha (ft e metros), afetado por raça, escolhas de raça (Lobo = 40 ft, Pele escamosa = −10 ft e +2 de CA), bônus manual, condições, exaustão e Congelamento.
- **Condições e sentidos** (do seu `condicoes.html`) com efeitos aplicados: movimento, ações, vantagens/desvantagens, falhas automáticas.
- **Ficha de criatura** própria e enxuta (sem criação, pontos, raça/classe, talentos nem ferimentos; valores informados direto).
- **Catalizador** agora é um item (equipamento canalizador); o campo "Canalizador" saiu da ficha.
- **Modo de edição**, pias-mater que continuam recolhidas e rolagem preservada ao modificar uma dura-mater, e especializações com nível próprio (cada uma tem seu botão de evoluir).
- Mensagens do chat sem textos explicativos.

## Novidades da 0.7.0
- **Perícias favoritas:** marcador ao lado de cada perícia; as favoritas aparecem no centro da aba Ficha, com rolar, aprender, aprimorar e treinar.
- **Qualidades de raça:** Amaldiçoado (2 a 9 maldições), Ayaa (1 parte animal) e Draconato (1 elemento) são escolhidas na ficha; a criação só termina com as escolhas completas.
- **Aspectos numéricos:** valor / máximo editável (o máximo é o valor de 100%). Sangue e Sombra seguem em %. *Valor* aceita `+10`, `-5` (somam ao atual) ou `30` (define). Mensagem sussurrada ao mestre e aos donos quando um aspecto ou interação ativa, desativa ou muda de estágio.
- **Ataque:** funciona sem alvo (mostra o total e rola o dano), com alvo e com outro token do mesmo personagem; também durante a criação.
- **Turno do Foundry:** a ficha mostra rodada e turno, atualiza sozinha, rola iniciativa, encerra o turno (jogador pede ao mestre) e as ações voltam no início do seu turno.
- **Ferimentos:** registrar (com ou sem reduzir a Vida) e remover pela ficha.
- **Visual:** ícones da janela corrigidos, abas maiores, botões das perícias em linha.
- **Bugs corrigidos:** painel "Criação guiada" aparecia sem os passos; criação não conseguia evoluir perícias (faltava comprar tentativa); falha no aprimoramento não gastava a tentativa.

## Valor de classe agora é valor de subclasse (0.6.1)
O multiplicador de vida/stamina pertence à **subclasse**; cada subclasse recebe o valor da sua classe:
Marcial (Assassino, Tribal, Asceta) = 1,3 · Místico (Merki, Vigário, Supressor) = 1 · Manipulador (Arcanista, Biomante, Pactualista) = 0,7.
O seletor de subclasse na ficha mostra o valor (×1,3) e o item **Subclasse** tem o campo *Valor*; o item **Classe** não tem mais multiplicador.
Mundos antigos: ao abrir o mundo, o GM ativo grava o valor nas subclasses do compêndio "Zero | Subclasses" que ainda não o tenham;
enquanto isso, o valor da classe de origem é usado como reserva, então a vida dos personagens existentes não muda.

## Regras e suposições (confirme com a mesa)
Onde o material era ambíguo escolhi a opção mais simples e deixei editável:
- **Marca I (praticar):** por padrão, sucesso em teste de uso **não** gera ponto de sucesso nessas perícias; elas evoluem pelo botão **Treinar**
  (sem gastar tentativa; os pontos de sucesso da dura-mater se perdem passando ou não; **Aprendizado** soma ao total). Configurável em *Configurações do sistema*.
- **Marca V:** perícia sem nível não pode ser usada; **Aprender** leva 0 → 1 por 1 ponto (grátis "na história" para o mestre).
- **Marca n (passiva):** sem botão de rolagem, mas **Acerto Armado/Precisão mágica/Artilharia** continuam servindo de acerto em ataques.
- **Especializações:** o nível efetivo da dura-mater é nível base + soma das especializações; ao subir, escolhe-se qual especialização sobe.
- **Ataque:** ao *Aplicar*, o acerto precisa superar a CA; um 20 (crítico) nunca erra — se o total ficar abaixo da CA, o dano vai só à Stamina. Dano e salvaguarda sem ataque caem em Stamina e Vida (ou só em uma, conforme o campo *Aplica em* da atividade).
- **Salvaguarda:** a CD padrão é `10 + @mag + @conj` (Força mágica + modificador de conjuração); é só um ponto de partida e pode ser mudada em cada atividade. Quem passa sofre metade ou nada, conforme a atividade.
- **Magias importadas** com dano ganham uma atividade de *Dano*; mude para *Ataque* ou *Salvaguarda* se for o caso (o grimório não diz).
- **Efeitos das condições** aplicados sozinhos: movimento, ações, vantagens/desvantagens em ataques e testes, falhas automáticas e concentração. O que depende do atacante (ser atacado com vantagem) fica só no texto da condição.
- **Movimento:** em pés (5 ft = 1,5 m). Exaustão nível 2+ reduz à metade (5 ft ou menos cai para 0); condições de imobilidade e Congelamento a 150% zeram.
- **Bônus de descanso:** o bônus de cura de uma ferida tratada só vale nos descansos marcados no tratamento, com o nível informado (5% da Vida máxima por nível).
- **Tentativas sem aracnoide global:** fichas antigas começam com 0 tentativas em cada aracnoide.
- **Redução de dano físico** (da ficha HTML): tabela T de *Constituição › Física* sempre; soma a tabela T de *Defesa* quando o personagem está **Defendendo**.
- **Armadura:** vale a de maior CA entre as equipadas ("14+dex" soma a Destreza inteira, sem teto, como no JSON). Escudos do grimório vêm com bônus de CA 0 (o JSON não informa) — edite no item.
- **Custo único de upgrade:** o primeiro upgrade comprado paga o valor único; os seguintes não custam mais.
- **Talentos/magias com custo:** precisam ser **Aprendidos** (gasta pontos) antes de conjurar/usar. Itens com custo 0 valem direto.
- Magias importadas **não** exigem canalizador (o JSON não diz); marque no item quando necessário.

### Diferenças encontradas em relação à ficha HTML (tratadas)
- *Antecipação* era uma dura-mater no Zero antigo; na ficha é **especialização de Leitura**. Fichas antigas são migradas automaticamente (o nível vira especialização).
- *Condicionamento* tinha atributo Constituição no Zero antigo; na ficha é **passiva** (sem rolagem).
- Total: **71 dura-maters** (o Zero antigo tinha 72). Etéreo/Magia tem as mesmas 7 perícias da ficha.

### Bugs do sistema anterior corrigidos
- Importador falhava com o JSON real ("item sem nome") e sobrescrevia o custo de essência.
- Reverter/restaurar nível deixava lixo em `levelHistory`/`redoLevels` (o Foundry mescla objetos e não remove chaves).
- A perda de Vida máxima por Morte era desfeita a cada recálculo da ficha.
- Jogador não conseguia aplicar dano a alvo que não possuía (agora vai pelo mestre ativo via socket, com validação de permissão).
- `preCreateActor` zerava vida/stamina de atores duplicados/importados (agora só atores novos).
- Dano aplicava Stamina e Vida em duas gravações (agora uma só); atualização do tempo do mundo varria todos os atores (agora só o GM ativo e só quem precisa).

## Testes
`npm test` (Node 18+; sem dependências): regras, importador com o grimório real, e um **mini-Foundry simulado** que carrega o sistema,
roda o hook `init`, exercita o ator (criação, perícias, treino, talentos, magia, ataque, tempo, aspectos), renderiza as fichas com um
renderizador Handlebars mínimo e confere que nenhum campo do template está indefinido. `npm run preview` gera `.preview/*.html` (os testes gravam só em uma pasta temporária).

> **Importante:** nada disso substitui testar no Foundry v14 real. Veja o roteiro abaixo.

## Roteiro de teste manual no Foundry v14
1. Crie um mundo Zero; abra o console (F12) e confirme que não há erros ao carregar. Em *Configurações › Sistema* veja as duas opções.
2. **Personagem:** Atores › *Criar personagem*. Defina raça/classe/subclasse/divindade; **Rolar 21d4**; atribua os resultados se desejar; **Finalizar criação**. Experimente aplicar uma característica racial e depois marcá-la como já aplicada manualmente.
3. **Importar:** Itens › *Importar JSON* › grimório › destino mundo › confirme a prévia (esperado: 132 a criar, 2 avisos). Importe de novo: 0 criar / 0 atualizar.
4. **Biblioteca:** na ficha, aba Talentos › *Biblioteca* › adicione um talento com requisito; veja o requisito faltante; *Aprender* e confira os pontos.
5. **Perícias:** (criação) comprar sucesso e tentativa em uma aracnoide e evoluir; confirme que testes ficam bloqueados. Depois de finalizar: *Aprender* uma perícia V; clicar no nome da dura-mater e fazer um teste (só vantagens/desvantagens); rolar um teste, *Confirmar sucesso* no chat; juntar tentativas, *Aprimorar* uma perícia com especializações (escolha a especialização); *Treinar* uma perícia I; reverter e restaurar um nível.
6. **Magia:** aprender e conjurar uma magia (essência e sobrecarga no chat); equipar o Catalizador e conjurar uma magia que exige canalizador.
7. **Combate multijogador:** jogador A (atacante) seleciona o token do alvo (do mestre) › *Atacar* › **Aplicar dano** no chat. Esperado: dano aplicado pelo mestre sem erro de permissão; alvo com Constituição Física mostra redução.
8. **Combate:** iniciar combate (iniciativa = 1d20 + Sabedoria + Iniciativa), avançar turnos (ações resetam), avançar rodadas com Quentura ativa.
9. **Recuperação:** com Recuperação mágica nível 2 e essência inicial 180, gaste essência e clique **Recuperar essência** (+3,24 por clique, sem avançar o tempo); idem **Recuperar sobrecarga**. Em combate os botões ficam bloqueados. Sem a perícia, essência cheia ou sobrecarga zerada, aparece o motivo. Descanso curto recupera 33 e o longo 98 (cartão mostra os valores).
10. **Atividades:** abra uma arma; confira a atividade de *Ataque* (dano com tipo na caixa de seleção); configure outra atividade como chamada, use o ataque e acione o botão separado no chat. Confira custos somados e substituídos; crie um item *Tipo de dano* e veja-o na lista.
11. **Ferimentos:** registre um ferimento, trate (cura + bônus curto/longo), faça descansos; como mestre, crie uma regra em *Efeitos das feridas* e avance uma rodada.
12. **Condições:** aplique *Agarrado* e veja o movimento zerar; crie uma criatura e confira a ficha enxuta.
13. **Apagar atividade:** em uma arma com 2+ atividades (uma chamando a outra), apague uma; confira que sumiu e que o bloco não abriu/fechou; recarregue (F5), reabra e confira o console. Repita para parte de dano e efeito.
14. **Barra e edição:** veja a barra de sobrecarga (marcas 17…40) na ficha e na criatura; ligue o modo de edição, altere Vida/Stamina/Essência/Sobrecarga como jogador dono e confira limites.
15. **Aspectos:** confira máximo 10; edite o máximo de uma raça no compêndio; crie um talento com modificador, aprenda/desaprenda e veja o máximo mudar; use **Máx** e **Auto**. Abra um mundo antigo e confira 40/100 → 4/10 só uma vez.
16. **Acerto e encadeamento:** crie um efeito com *Exige acerto*, aplique em alvo com CA maior (errou: nada; como mestre, "Aplicar mesmo assim"). Em uma magia, use um ataque que chama um efeito: essência/sobrecarga/ação cobrados uma vez.
17. **Condições:** Paralisado/Inconsciente/Caído atacados corpo a corpo e à distância (atividade marcada como *Corpo a corpo*); Cego/Surdo/Mudo em teste com a opção de sentido; ficar Caído em combate antes de agir e conferir a iniciativa.
18. **Especializações:** em uma ficha com Acerto armado com 2 especializações, ataque escolhendo uma (o cartão mostra "Especialização X (nível N)" e o bônus é só dela); evolua uma dura-mater com especialização e confira as duas perguntas; abra uma ficha antiga com nível geral + especializações e veja a especialização "Geral" no lugar.
19. **Consumível e multi-ataque:** crie um ataque consumível (6/6), use até acabar (deve recusar), reabasteça pelo chat, crie uma recarga e um multi-ataque ×3 e confira: uma ação, três cartões, três botões *Aplicar* (aplique em alvos diferentes) e o valor caindo 3. Repita com uma magia (a essência é cobrada uma vez).
20. **Vida temporária e carga:** conceda vida temporária (+ na barra), aplique dano maior que ela e confira que só o resto reduz a Vida; no modo de edição altere o valor. Dê peso e quantidade a armas/equipamentos e confira a Carga na aba de equipamento (e o excesso ao passar da capacidade).
21. **Compêndios oficiais:** abra o mundo como mestre e confira "Zero | Grimório" (talentos, magias, equipamentos). Arraste uma Arma de Fogo Curta e uma Munição .45 para um personagem: dispare (o pente cai), recarregue (a munição cai) e use a Rajada. Arraste um Instrumento de Marcação e uma magia de Desenhos: conjure, aplique em um alvo e veja a marca no painel "Marcas no corpo". Guarde itens em uma Bolsa de Cinto (3 slots).
22. **Pente e kits:** marque uma Munição .45 e uma Arma de Fogo como "Pente" (a munição com 10 e a arma com capacidade 10): recarregue e veja que puxa o pente inteiro; com valores diferentes ele pergunta. Ligue um Kit a uma perícia e use o kit (pergunta o teste) e teste a perícia (pergunta o kit).
23. **Contêineres:** abra uma Maleta de Ferramentas (grade de 6 slots), arraste itens do inventário para ela e use "tirar". **Mensagens:** como jogador confira que não aparecem avisos de evolução/status e que o botão "Confirmar sucesso" some; faça uma rolagem cega e uma privada. **Celular:** abra a ficha em uma janela estreita e confira as abas e os botões.
24. **Migração:** abra um mundo criado com o zero antigo; confirme a notificação de fichas migradas e que *Antecipação* virou especialização de Leitura.

## Limitações conhecidas
- Efeitos de raça que dependem de escolha variável ou adjudicação (distribuição de atributos, resistência, dano de Arraia, terreno, ordens, etc.) são sinalizados para aplicação manual; os bônus determinísticos implementados são reversíveis e não alteram valores-base.
- Condições contextuais (a distância real para Caído — usa o campo *Corpo a corpo* da atividade —, motivo do medo, alvo específico de Enfeitiçado, respirar em ar tóxico) continuam exigindo decisão da mesa; efeitos objetivos de movimento, ações, testes, dano, Evasão e imutabilidade de Veneno/Sangue são automáticos.
- Textos da interface ainda estão em português fixo no código (só tipos de documento e configurações usam `lang/pt-BR.json`).
- Aplicar dano direto pelo menu de contexto do token não foi implementado (use o botão no chat, a ficha ou `game.zero.api`).
- Divindades e efeitos de raça não listados como automáticos são informativos.
- Escudos: bônus de CA 0 por falta de dado no grimório.
