# Changelog

## 0.9.22
- **Aparência própria para cada item do compêndio** com atividades (magias, talentos, armas, escudos, equipamentos e efeitos encadeados): camadas do JB2A e sons do PSFX escolhidos pelo item.
- Sem os módulos, o desenho do sistema continua, agora com sons em camadas (conjuração, trajeto e impacto). Sons novos: moedas, recarga, pano, ferramentas e zunido.
- Talentos, equipamentos e recargas, antes sem animação, passam a ter. Escolher animação, vídeo, cor ou som na atividade continua valendo.

## 0.9.21
- **Sequencer + JB2A:** com os módulos ativos, as animações do sistema passam a tocar as do acervo (golpes, disparos, magias, curas, vozes e áreas em loop de gelo, fogo, sombra e tempestade). Nada do acervo é copiado para o sistema.
- Cada atividade pode escolher uma animação do acervo (lista com prévia), um vídeo seu ou o desenho do sistema. Opacidade, quantidade, tamanho e cor valem também nelas.
- Configuração do mundo para desligar o acervo.

## 0.9.20
- **Visual de desenho à mão** em todas as animações e áreas: 12 desenhos por segundo, borda de pincel que treme, cores chapadas sem brilho somado e contorno de tinta.
- Pinceladas quebradas nos uivos, rugidos e ondas; cristais de gelo em tufos desiguais; chamas em línguas de alturas diferentes.

## 0.9.19
- **Áreas novas:** emanação (todas as direções, um arco, 4 ou 8 retas; pode acompanhar quem usa), cone, linha, cruz e anel.
- **Duração 0:** com animação, a área aparece e some; emanação, cone e linha avançam como onda até o fim. Sem animação, continua 1 rodada em combate.
- **Transparência:** opacidade por atividade e uma opção por jogador. Cada atividade também escolhe quantidade, tamanho e cor secundária.
- **Animações e sons novos:** lote 1 de magias (Projétil Necrosado, Área Congelada, Torre de fogo, Corrosão, Silencio), uivo, rugido de fera e de dragão, guincho, lamento e canto da Falsa Hydra. Sons sintetizados por código.
- Ficha de criatura: clicar no nome ou na imagem de item, talento ou magia abre as atividades.
- Área Congelada oficial passa a ser uma emanação de 1 casa.

## 0.9.18
- **Duração corrigida:** condições, marcas e áreas contavam na virada da rodada e acabavam antes da hora. Agora N rodadas acabam quando o turno em que foram aplicadas volta N rodadas depois.
- A contagem vale também para alvos fora do rastreador de combate; o que é aplicado ou erguido fora de combate começa a contar quando o combate começa; o fim do combate encerra as contagens dele.
- Marcas com duração escrita («4 rodadas») passam a contar; remover uma condição ou marca à mão apaga a contagem antiga.
- Campo **Duração** (rodadas ou turnos) em cada atividade; em 0 vale a duração escrita no item. O que resta aparece nas marcas e condições da ficha.
- **Ficha de item** com abas, editor de descrição do Foundry, lista de atividades e editor por atividade (Identidade, Ativação, Efeito, Visual e som).
- Som próprio, imagem no chão e ícone da atividade escolhidos pelo navegador de arquivos do Foundry. Som próprio agora funciona em invocações e com endereços http.

## 0.9.17
- **Magias com uma atividade só:** ao atualizar os itens oficiais, as atividades oficiais que saíram das definições (como a antiga «Pilar de chamas (Duração)» da Torre de Fogo, que duplicava a área) são removidas sozinhas; as atividades criadas pelo mestre são preservadas.
- **Duração em rodadas dentro da própria atividade:** efeitos de **condição e marca** ganharam o campo **Rodadas** no editor do efeito. A condição ou marca aplicada some sozinha ao fim da contagem do combate (e avisa no chat), e reaplicar reinicia a contagem. Magias oficiais configuradas: Silêncio (Mudo, 2 rodadas), Imobilizar (Contido, 1), Breu (Parcialmente cego, 1), Selar Magia (Magia selada, 1), Projétil Necrosado (marca de Necrose, 4), Leve proteção (4) e Duplicata (área de 1×1, 4 rodadas, 5 de essência por rodada).
- **Áreas somem na hora certa:** a contagem agora acompanha qualquer combate, mesmo sem cena definida, e em qualquer cena.
- **Alvos da área:** depois de posicionar a área, o sistema pergunta quais das criaturas dentro dela são alvos (todas já vêm marcadas; quem lançou só entra se for marcado) e as marca como alvos.
- **Ficha minimizada ao posicionar:** ao usar uma magia de área ou invocar, a ficha se minimiza para posicionar no mapa e reabre onde estava.
- **Botões só para o mestre:** «Aplicar» (dano e efeitos) e «Só animação» passaram a aparecer só para o mestre.
- **Animações mais parecidas com as de D&D no Foundry (JB2A/Automated Animations):** golpe por tipo de arma (arma curta rápida, arma grande ou machado pesada com tremor, lança com estocada, maça e martelo com pancada que racha o chão); projétil mágico por elemento (rastro e impacto de fogo, gelo, ácido, necrótico, radiante e força); bola de fogo com esfera de fogo, onda de choque, fumaça e chão chamuscado; relâmpago com mais fios e brilho que fica no ar; cura com cruzes de luz.

## 0.9.16
- **Sem texto sobre as áreas e os equipamentos no mapa:** a contagem escrita sobre as áreas em campo e o nome sobre os itens largados no mapa foram retirados (a contagem de rodadas fica nos cartões do chat).
- **Títulos não são descrições:** os títulos das atividades oficiais ficaram só com o nome (Vida temporária, Quentura, Congelamento, Mudo, Contido, Rajada, Inspirar…) e os detalhes (valores, rodadas, quantidades) foram para a descrição da atividade.
- **Interação com os turnos:** a área **enfraquece** aos poucos conforme a duração acaba, **pulsa** quando a rodada vira, **tremeluz na última rodada**, e se dissipa com um anel ao acabar (a parede também racha com o tempo). A cada rodada o mestre recebe um cartão (junto de quem conjurou): a **manutenção de essência** é descontada sozinha (Parede Natural: 6/rodada; Torre de Fogo com Duração: 5/rodada; sem essência a área se desfaz) e, nas áreas com dano por rodada, aparece quem está dentro e o botão **Rolar e aplicar o dano desta rodada** (Área Congelada: 1d6 em todos menos o conjurador, com o Congelamento +1 por dano).
- **Torre de Fogo:** a melhoria «Duração» agora dá duração à **própria atividade** quando adquirida (até 4 rodadas, 5 de essência por rodada e dano a quem passar na área em cada rodada), sem criar atividade nova. Em qualquer atividade, o bloco Área tem «Melhoria que dá duração» (duração, manutenção e dano por rodada que valem só depois de comprar a melhoria) e, no mesmo bloco, a manutenção e o dano por rodada base.

## 0.9.15
- **Áreas em campo com a cara da magia, em loop:** cada magia tem a sua aparência própria, vista de cima e recortada no formato da área: **gelo** (chão congelado com flocos de neve, rachaduras, brilho que varre e névoa fria) para a Área Congelada; **fogo** (chão queimado com rachaduras de lava, chamas tremeluzindo e brasas) para a Torre de Fogo; **parede de pedra e terra** (fiadas de blocos, musgo, poeira) para a Parede Natural; e também ácido borbulhante, poça de sombras com tentáculos, raios de luz sagrada, círculo de runas, nuvem de tempestade e trepadeiras.
- **Interação com os turnos:** a área mostra a contagem de rodadas (ou turnos) que restam, **enfraquece** aos poucos, **pulsa** quando a rodada vira, **tremeluz na última rodada**, e se dissipa com um anel ao acabar (a parede também racha com o tempo). A cada rodada o mestre recebe um cartão (junto de quem conjurou): a **manutenção de essência** é descontada sozinha (Parede Natural: 6/rodada; Torre de Fogo com Duração: 5/rodada; sem essência a área se desfaz) e, nas áreas com dano por rodada, aparece quem está dentro e o botão **Rolar e aplicar o dano desta rodada** (Área Congelada: 1d6 em todos menos o conjurador, com o Congelamento +1 por dano).
- **Torre de Fogo:** nova atividade «Pilar de chamas (Duração: 4 rodadas, −5 essência/rodada)», conforme a melhoria descrita na magia. Os campos «Manutenção por rodada» e «Dano a cada rodada» estão no bloco Área de qualquer atividade.

## 0.9.14
- **Animações vistas de cima:** as animações agora se espalham, giram ou se fecham no plano do mapa (anéis, raios, espirais, flocos de neve, estilhaços radiais); nada sobe, cai ou é achatado em perspectiva (explosões e fogo abrem em círculo, cura vira uma cruz de luz com estrelas em espiral, bênção em raios giratórios, flecha e bola de fogo ganham «altura» só em tamanho).
- **Áreas ficam em campo:** toda atividade com área deixa a área no mapa com o efeito em repetição (chamas, gelo, ácido…): pela duração em rodadas ou turnos e some sozinha; sem duração, dura 1 rodada em combate; fora de combate fica até ser removida à mão (apague a Região na camada de Regiões ou use «Invocar / teletransportar → Remover as áreas em campo»). Torre de Fogo e as demais magias de área não somem mais depois do uso.
- **Invocações no tamanho certo:** a criatura aparece do tamanho da ficha; a animação e o efeito no chão ficam só um pouco maiores que ela (cada efeito centrado exatamente embaixo de cada criatura invocada). Multiplicador do efeito no chão: 0,8 a 1,6× (padrão 1,3×).
- **Tamanho na ficha (como no D&D):** Miúdo (meia casa), Pequeno e Médio (1), Grande (2), Enorme (3) e Descomunal (4); o padrão é Médio. O token nasce do tamanho da ficha ao ser arrastado para o mapa, invocado ou teletransportado, e mudar o tamanho atualiza o token protótipo e os tokens vinculados.
- **Invocar sem atividade:** além do botão do diretório de Atores e da macro `game.zero.api.gmSummon()`, agora há «Invocar no mapa» no menu de contexto (botão direito) de cada ator.

## 0.9.13
- **Sons gravados de verdade:** os sons sintetizados foram removidos e substituídos por **gravações reais livres (CC0)**, montadas em camadas e normalizadas: armas de fogo reais (pistolas, rifles), armas brancas (cortes de lâmina no ar, impacto em carne, metal e choque de lâminas), arco com a flecha voando e cravando, trovão e eletricidade, bola de fogo e explosões, feitiços de gelo com estilhaços de vidro, ácido e lodo, terra tremendo, vento, correntes e trancas, sinos e brilhos de cura, portal e teletransporte. Cada som tem 3 variações (uma toca ao acaso). Cada arma e magia usa o som do seu elemento: arma de fogo faz som de arma de fogo, arma branca faz som de arma branca, magia de relâmpago faz som de raio, de gelo faz som de gelo, e assim por diante. Créditos em `assets/sfx/CREDITS.md`.
- **Seus próprios sons:** coloque `nome.mp3|ogg|wav` (e `nome-2`, `nome-3` para variações) em `Data/zero-sfx/` para trocar qualquer som (lista de nomes em `assets/sfx/README.md`), ou informe o caminho de um arquivo na atividade («Arquivo de som»).
- **Sons de cada magia:** Choque (descarga elétrica), Condução (raio elétrico), Corrosão (ácido), Impacto (força), Orbe de Fogo (bola de fogo), Raio de Gelo (raio de gelo com estilhaço), Resfriamento e Área Congelada (gelo), Projétil Necrosado (energia necrótica), Torre de Fogo (chamas), Breu (viscoso), Imobilizar (correntes), Selar Magia (selo), Silêncio, as marcas dos Desenhos (cura, velocidade, proteção, vento, brilho arcano…), escudos, curas e Armadilha Improvisada. Editável em cada atividade.

## 0.9.12
- **Sons de RPG de ação (Elden Ring, BG3, Genshin…):** camadas por tipo de som: golpe com ar cortado, fio da lâmina e anel metálico; impacto com corpo grave, carne e clangor; arco com rangido, corda e assobio da flecha; cura com harpa em acorde e cintilar; coro sagrado com vogal («ah») e sino; barreira com zumbido e sino mágico; gelo com cintilar em «coro»; trovão com peso extra e eco do estalo. Todos agora em estéreo (graves no centro), com reverberação de salão de pedra (mais seca nas armas, mais longa nas magias) e preparados em segundo plano para não travar no primeiro uso.
- **Ferramenta do mestre (sem atividade):** botão «Invocar / teletransportar» no diretório de Atores, botão «Teletransportar» no HUD de qualquer token e `game.zero.api.gmSummon()` (para macro). Invoca uma criatura (ou a ficha do token selecionado) no local escolhido, teletransporta tokens (somem e reaparecem no destino mantendo as posições) ou os faz desaparecer, com o estilo (portal, terra, chamas, sombras, luz ou gelo), som e, se quiser, efeito deixado no chão.

## 0.9.11
- **Sons como efeitos gravados:** todos os sons foram refeitos por síntese de amostras no timbre de pacotes de efeitos de jogos (estalo seco, corpo grave, brilho agudo): lâmina e impacto, corda de arco com cravar da flecha, tiro com cauda, relâmpago com estalo, chiado elétrico e trovão rolando, gelo com estalos e estilhaços de vidro, fogo e explosão, ácido, correntes, selo, cura e outros. Sem notas que sobem.
- **Troque qualquer som por um arquivo real** (por exemplo, da Pixabay): coloque `nome.mp3|ogg|wav` em `Data/zero-sfx/` (lista de nomes em `assets/sfx/README.md`) ou informe o caminho na atividade («Arquivo de som»).
- **Áreas em campo:** atividades podem ter uma área (quadrado, retângulo ou círculo, em casas) e uma duração em rodadas ou turnos. Ao usar, você escolhe onde ela fica; a animação toca uma vez no local, nunca maior que a área (reduzida e recortada no formato dela), e a área permanece em campo com um efeito contínuo (chamas, gelo, ácido, sombras, luz, natureza, arcano ou tempestade) e uma Região visível a todos como sinalizador. Ela some sozinha ao fim da contagem do combate. Sem animação, o sinalizador aparece do mesmo jeito.
- Magias oficiais com área: Área Congelada (3×3, 4 rodadas), Torre de Fogo (2×2) e Parede Natural (nova atividade, 4 rodadas).

## 0.9.10
- **Sons de fantasia:** todos os sons foram refeitos com harpa dedilhada, sinos, coros, estalos de fogo e gelo, trovão encadeado e reverberação de salão de pedra.
- **Animações no estilo Sequencer/JB2A:** relâmpago ramificado, dardos mágicos (3), bola de fogo com explosão e fumaça, raio de gelo com cristais, respingo de ácido, onda de choque, cura em espiral de luz, bênção, barreira em cúpula de hexágonos, velocidade, vento, brilho arcano, correntes, selo arcano, silêncio, breu, necromancia, armadilha e coluna de fogo. Cada magia, marca, escudo e talento oficial usa a que combina.
- **Corte refeito a partir do vídeo de referência:** crescente que varre o anel com borda de ataque branca, erosão em faixas de vento, faíscas pela tangente e uma linha de impacto fina e longa; em dourado no crítico.

## 0.9.9
- **Sons de cada magia:** Choque (descarga elétrica), Condução (raio elétrico), Corrosão (ácido), Impacto (força), Orbe de Fogo (bola de fogo), Raio de Gelo (raio de gelo com estilhaço), Resfriamento e Área Congelada (gelo), Projétil Necrosado (energia necrótica), Torre de Fogo (chamas), Breu (viscoso), Imobilizar (correntes), Selar Magia (selo), Silêncio, as marcas dos Desenhos (cura, velocidade, proteção, vento, brilho arcano…), escudos, curas e Armadilha Improvisada. Todos sintetizados por código e editáveis em cada atividade.
- **Golpe corrigido:** não é mais um projétil. Como no Sequencer (efeito no atacante, girado para o alvo), o atacante desfere o golpe com uma lâmina em arco voltada ao alvo e o corte atinge o alvo com faíscas. Ao errar, o golpe, a flecha e os projéteis passam ao lado do alvo (como o `missed` do Sequencer).

## 0.9.8
- **Atividade «Invocar»** (como o Automated Evocations, sem precisar de módulo nem de arquivos): ao usar, você escolhe o local no mapa (círculo que acompanha o mouse, clique escolhe, botão direito/Esc cancela) e a criatura aparece com animação e som para todos. Estilos: portal arcano, terra se abrindo (a tela treme), chamas, sombras, luz sagrada e gelo. Vale invocar várias criaturas de uma vez.
- **Manter efeito:** a invocação pode deixar uma imagem no chão do local (cratera, chão queimado, poça de sombras, círculo arcano, selo sagrado, gelo), criada como ladrilho da cena que surge aos poucos. Dá para usar o efeito do estilo, outro efeito ou uma imagem sua (caminho do arquivo), e escolher o tamanho.
- A criatura vem de uma ficha do mundo (as do compêndio são importadas sozinhas); o mestre cria o token e controla a invocação.
- **Dano só para quem pode ver:** a mensagem de dano real (Vida/Stamina) vai só para o mestre e para quem controla o alvo, e a prévia de dano do diálogo de aplicar também. Os demais veem a animação (e «Errou!» quando erra).
- **Animação de flecha** (`Flecha / virote`) para arcos e bestas (Disparo Manual e Mecânico), em arco no ar e cravando no alvo.
- **Golpe em arco refeito:** um rastro curvo que parte do atacante e se estende até o alvo.
- **Sons dos efeitos**, sintetizados por código (sem arquivos): golpe, flecha, tiro, orbe, raio, explosão, onda, cura, murmúrio, portal, terra, fogo, sombras e coro. Cada atividade escolhe o som (ou «sem som») e há atividades só sonoras (Burburinho e Envio). Opção «Sons dos efeitos» para cada jogador.
- **Aplicar:** novo botão **Só animação** (com «Acerto» ou «Erro»): mostra a animação sem aplicar nada nem causar dano; o erro mostra «Errou!» sobre o alvo.
- **Conjurar sem essência:** botão na magia (varinha mágica) que pergunta e conjura sem gastar essência, com a opção de também não gerar sobrecarga.
- **Imagens dos itens oficiais:** equipamentos e talentos recebem um ícone do próprio Foundry que combine (só se existir na instalação e se houver um que faça sentido).

## 0.9.7
- **Magias e talentos com rolagem agora têm atividade:** Cura Hipotética (2d4+2 de vida temporária), Falso Vigor (1d4 temporária), Munição Explosiva (1d4 de fogo), Relâmpago (+1d6 de raio) e Superaquecimento (+1d6 de fogo) ganharam atividade além da marca. Talentos: Acréscimo (2d4 de vida extra), Armadilha Improvisada (salvaguarda de destreza, 1d6, contido), Cicatrização Leve (1d4), Cirurgia Relâmpago (2d6), Curativo Reforçado (1d4 temporária), Dano Furtivo (1d6), Reanimar (1d4), Remendar (2d6), Repouso Cuidado (1d4 + nível de Primeiros Socorros) e Sutura (4d6).
- **Utilidade com rolagem:** atividades de utilidade podem ter uma fórmula que é rolada no chat (Inspiração, Caminho Arcano, Arma de Ocasião). Nova variável de fórmula `@ps` (nível de Primeiros Socorros).
- **Animações dos itens oficiais:** cada magia e equipamento do compêndio com ataque, dano, salvaguarda ou efeito ganhou animação e cor próprias (fogo laranja em bolas/explosões, gelo azul em raios, relâmpagos amarelos, necrose roxa, armas de fogo com traçante, armas brancas com golpe em arco, escudos com onda, marcas com pulso na cor de cada uma). A versão do seed subiu para 0.9.5-1: o mestre ativo que abrir o mundo atualiza os compêndios.

## 0.9.6
- **Item largado no mapa:** o token agora carrega o equipamento de verdade. Ao abrir o token, abre a ficha do equipamento com todas as atividades (armas de fogo, magias etc.), em vez de uma ficha de criatura vazia. Tokens já largados ganham o item na primeira vez que a ficha abre. Ao pegar o item, ele volta para a ficha com as edições feitas no mapa.

## 0.9.5
- **Animações de ataque (só código, sem arquivos):** ataques, danos, salvaguardas, curas e efeitos animam ao serem aplicados, para todos os jogadores: golpe em arco, projétil, tiro traçante, orbe mágico, raio, explosão, onda e pulso. A animação é automática pelo tipo (corpo a corpo, arma de fogo, magia, área, cura) e a cor vem do tipo de dano. Cada atividade pode escolher outra animação, cor própria ou nenhuma, e tem botão «Testar». Cada jogador pode desligar nas opções do sistema.
- **Seletor de atividades redesenhado:** ao clicar no nome de um equipamento (ou num espaço de macro), aparece o item com munição e cargas e um cartão por atividade (tipo, ativação, dano, cargas, estado da luz, estoque de recarga).
- **Armas de fogo:** o botão de reabastecer sumiu do chat dos ataques de armas com recarga. A recarga consome a munição da arma (atividade ou campo Munição) no inventário e carrega a arma. Em arma de pente, a recarga «tudo» cria um pente novo com as munições que estavam na arma (se tinha alguma); recargas parciais só usam munição solta.
- **Busca de perícias** acha dura-maters (ex.: Equitação) sem depender de acento ou maiúsculas, também por especialização, aracnoide e pia-mater; grupos sem resultado somem.
- **Modo de edição** vale só para o mestre que o ligou (só nessa janela).
- **Macros:** arraste um item da ficha para a barra de macros; clicar abre as atividades dele.
- **Atividade «Iluminar»:** liga/desliga luz e visão do token de quem carrega o item (editável no item). Sai do inventário ligada: tudo volta ao que era. Item largado no mapa (arrastar ou botão de local) vira token que emite a luz; botões no HUD do token acendem/apagam e pegam o item.
- **Recursos só no modo de edição:** os campos de Pontos totais, Pontos atuais, Vontade e Exaustão (painel Recursos da ficha) agora só podem ser alterados com o modo de edição ligado. Fora dele ficam travados, inclusive para o mestre.
- **Barras e pontos na ficha:** os botões de dano, cura, vida temporária e stamina (Vida/Stamina) e o botão "Pontos" do mestre (conceder pontos, que altera total e atuais) só aparecem com o modo de edição ligado, e as ações também são barradas se acionadas fora dele.

## 0.9.4
- **Conceder pontos:** o valor atual (disponível) sobe junto com o total. Personagem que já tinha gastado além do total (ex.: 0/0 com pontos gastos) tem o excesso coberto pela concessão.
- **Pontos atuais editáveis:** no modo de edição, o mestre pode alterar os pontos atuais direto (o total sobe sozinho se o valor passar dele).

## 0.9.3
- **Escolha de atividade:** ao clicar no nome da arma/equipamento, os botões mostram o nome da atividade em vez do código (o HTML do botão agora entra depois de o diálogo abrir).

## 0.9.2
- **Visão do token:** personagens novos já vêm com a visão ativada no token protótipo (cópias e importações mantêm a própria configuração; personagens já criados não mudam).

## 0.9.1
- **Grimório de 2026-12-06:** os contêineres e o Dinheiro agora vêm do próprio arquivo (os contêineres embutidos foram removidos para não duplicar); o tamanho segue `slots_ocupados` (o texto "tamanho" de 14 itens do grimório estava desatualizado e é corrigido na importação); `peso_maximo`, `slots_itens` e `valor_medio` viram capacidade, slots e preço; Aljava e Bandoleira só guardam o que dizem, e o tempo de saque aparece. Dinheiro: "Gastar" pergunta quanto.
- **Sobrecarga:** gerada por nível (1–9 = 1, 2, 3, 4, 6, 9, 13, 18, 24); magia fundamental (nível 0) não gera sobrecarga nem exaustão; a exaustão (+1 por limiar: nível 9 = 17 … nível 1 = 40, cumulativo até o nível da magia) é calculada com a sobrecarga TOTAL já somada à da própria magia; barra invertida (enche da direita para a esquerda, cheia em 40+, sem máximo).
- **Dura-maters:** não existe mais "nível geral" separado: o nível da dura-mater é a soma das suas especializações. Acerto Armado ganhou as especializações das armas (Arma Curta … Catalizador). A atividade escolhe a especialização numa lista nas configurações e o uso não pergunta o nome; a ficha só lista as especializações que o personagem tem (no modo de edição, todas) e ao evoluir/aprender aparecem todas as existentes. Armas oficiais já usam a própria especialização.
- **Listas:** itens com valor mostram atual/máximo; armas com munição mostram carregada/capacidade e o estoque do calibre; clicar no nome do item abre TODAS as atividades (recarga, uso…), num seletor em cartões.
- **Pente:** munição e arma marcadas como "Pente": 1 unidade do estoque é o pente inteiro (vale a capacidade da arma; diferenças perguntam antes, o excedente vira munição solta e as munições que estavam na arma voltam para um pente novo).
- **Kits ligados a perícias:** o item pode ser ligado a uma dura-mater; usar o item pergunta se faz também o teste e o teste pergunta se usa o item. Marcas perguntam se usam o Instrumento de Marcação (sim por padrão; "Perguntar se usa o item" nos custos em item).
- **Contêineres estilo D&D / maleta do RE4:** a ficha do contêiner mostra a grade de slots com blocos por item, a lista do conteúdo, tempo de saque e restrições; arraste itens do inventário para guardar, "tirar" para devolver; o nome do contêiner no inventário abre a ficha.
- **Melhorias que liberam atividades:** cada atividade pode ser "liberada por" uma melhoria; enquanto não for adquirida ela não aparece nem pode ser usada, e a melhoria mostra o que libera. Descrição e melhorias agora são seções separadas.
- **Descrições:** o Markdown do grimório (tabelas, listas, negrito, títulos) é convertido para HTML do sistema e o texto de melhorias repetido na descrição é retirado.
- **Talentos com atividades:** talentos "uma vez por descanso curto/longo" ganham uma atividade consumível que reabastece no descanso (novo campo "Reabastece no descanso"), com a ativação (ação, ação rápida, reação) quando o texto diz qual.
- **Mensagens e rolagens:** avisos de evolução, status, perícias, marcas, pontos etc. só para mestres; confirmar acerto/sucesso só aparece e só funciona para mestre (o jogador vê o valor e o dano); rolagens públicas, privadas, cegas ou só para mim (escolha no diálogo; padrão = modo do chat do Foundry).
- **Edição:** só o mestre liga o modo de edição de personagem/criatura (a criação do personagem continua com o dono).
- **Interface:** abas fixas, regras para telas largas, tablets, celulares e toque (alvos maiores).

## 0.9.0
- **Apagar atividade (e parte de dano / efeito):** o botão agora remove a chave de verdade (`ForcedDeletion` do v14, com `-=chave` como alternativa) e limpa as referências em `calls`; clicar nele não abre nem fecha o bloco. Mesmo ajuste em `setSense`, `toggleRaceChoice` e `setRaceChoiceEffect` (o modo "nenhum" agora é gravado, não apagado). O stub dos testes passou a mesclar objetos como o Foundry.
- **Recuperação:** botões separados **Recuperar essência** e **Recuperar sobrecarga**, com valor fixo por clique (essência inicial × T × 10%, sem depender do tempo do mundo), bloqueados em combate e com o motivo quando nada é recuperado. Descanso curto recupera essência inicial × T e o longo × 3 (para cima), das duas coisas, e o cartão mostra o resultado. Removida a contagem por horas (`recovery`, bloqueio por conjuração/combate).
- **Barra de sobrecarga** ao lado de Vida, Stamina e Essência (100% = maior limiar, 40; marcas nos limiares dos níveis 9 a 1; valor real sempre visível), também na criatura.
- **Valores atuais editáveis** no modo de edição (Vida, Stamina, Essência, Sobrecarga), com o valor bruto no campo e limites ao enviar. Vale para dono e para criatura.
- **Máximo dos aspectos:** Veneno, Radiante, Morte, Quentura e Congelamento passam a ter máximo **10** por raça (editável no item raça e presente no catálogo/compêndio); talentos ativos têm modificadores `definir`/`somar`; o "Máx" da ficha virou ajuste manual opcional (`maxOverride`) com botão **Auto** para limpar. Sangue e Sombra continuam em %. O valor acumulado não é regravado quando o máximo diminui. **Migração única** por ficha: máximo antigo 100 → valor proporcional (40/100 → 4/10); máximo antigo diferente de 100 vira ajuste manual.
- **Exige acerto:** dano, cura e efeito podem rolar acerto (dura-mater, atributo, bônus); a aplicação compara com a CA do alvo e só o mestre força quando erra. Se chamada por um ataque, reaproveita o acerto dele.
- **Encadeamento:** atividade chamada não conjura de novo, não cobra o custo-base do item nem gasta outra ação (só o custo próprio); ataque chamado pergunta as vantagens.
- **Condições:** Paralisado (corpo a corpo acertado é crítico), Inconsciente (também fica Caído; corpo a corpo acerta sozinho; todo acerto é crítico), Caído (vantagem para quem ataca de perto; iniciativa por último se ainda não agiu), Cego/Surdo/Mudo (falha automática em testes de visão/audição/voz, opção no diálogo do teste). Atividades ganharam o campo **Corpo a corpo**.
- **Especializações das dura-maters:** o nível geral de uma dura-mater com especialização é **a soma** dos níveis delas e não sobe sozinho (some o campo de nível geral; as especializações ficam editáveis). O acerto (e testes com especialização) soma **só a especialização escolhida** — escolhida junto com a dura-mater do acerto (campo "Especialização do acerto" na atividade, ou no diálogo ao atacar, também em ataques chamados); sem escolha vale a de maior nível, nunca a soma. Ao **aprender, evoluir ou treinar** pergunta qual especialização sobe (sem opção de nível geral) e, em evoluir/treinar, se a dificuldade usa o nível geral ou o da especialização. Fichas antigas: o nível geral gravado vira a especialização **Geral** (o total não muda), convertido uma única vez. Criaturas não mudam. Também corrigido: a confirmação de sucesso de um teste com bônus de raça na perícia era descartada por comparar níveis diferentes.
- **Multi-ataque** (novo tipo de atividade): usa de uma vez até dois ataques do mesmo item (o mesmo ataque repetido N vezes, ou dois ataques diferentes, cada um com a sua quantidade; máx. 10). A ação e o custo da atividade são cobrados uma vez; cada ataque rola o próprio acerto (pergunta vantagens e especialização uma vez por ataque), gasta só o próprio custo/consumível e gera a própria aplicação pendente, então dá para aplicar no mesmo alvo ou em alvos diferentes. Tudo é validado e perguntado antes de cobrar (também em magias: cancelar ou estar sem carga não gasta essência).
- **Consumível** (opção em qualquer atividade, menos multi-ataque e recarga): a atividade tem um valor próprio (atual/máximo) e gasta uma quantidade a cada uso; sem valor suficiente não usa. Opção "Perguntar antes de consumir" (consumir / não consumir / cancelar), cartão com o restante e botão **Reabastecer** no chat (quantidade ou encher). Campo "Recarregado por" limita qual item pode recarregá-la.
- **Recarga** (novo tipo de atividade): devolve 1, mais de 1 ou o máximo ao valor de uma atividade consumível deste item ou de outro item do personagem; gasta a ativação escolhida na própria atividade e pode ter custo próprio.
- **Vida temporária:** nova barra abaixo da Vida (personagem e criatura), editável no modo de edição e com botão para conceder (vale a maior ou soma à atual). Ela absorve o dano antes da Vida; só o que passa vira ferimento. Ferimento manual e a perda máxima por Morte não passam por ela, e Necrose (Morte em estágio 1+) impede de receber. Não é removida automaticamente nos descansos.
- **Peso e capacidade de carga:** itens (armas e equipamentos) têm *Peso total* (kg) editável; a aba de equipamento mostra a Carga (peso × quantidade de tudo que o personagem carrega / capacidade) com barra, peso de cada item e o excesso. Capacidade = Força efetiva × 7 kg + bônus manual (campo no modo de edição). Por enquanto só informa: não aplica penalidades.
- **Compêndios oficiais** ("Zero | Grimório"): 147 talentos, 49 magias e 41 equipamentos do grimório, mais 11 contêineres e 3 pré-definições de armas de fogo, populados automaticamente pelo mestre ativo ao abrir o mundo (uma vez por versão do conteúdo; reexecutável com `game.zero.api.syncOfficialCompendia()`). Os itens já vêm com as funções: armas com ataque (corpo a corpo marcado), armas de fogo com pente consumível, rajada (multi-ataque) e recargas que gastam a munição do inventário; arremesso, arco e besta com disparo/recarga; armaduras com redução fixa de dano, teto de Destreza e durabilidade; escudos com a reação "guarda"; kits e consumíveis com usos; magias de dano, salvaguarda e efeito com as atividades e efeitos encadeados (aspectos e condições); magias de Desenhos como marcas.
- **Peso em kg e slots:** o peso é o do item inteiro e cai conforme o uso (o item some ao zerar, a menos que esteja "em caixa"); tamanhos P/M/G/GG/E valem 1 a 5 slots; contêineres têm capacidade em slots e em kg, validada ao guardar (e ao mudar a quantidade), aceitam outros contêineres, e a ficha mostra a ocupação e permite guardar/tirar. Capacidade de carga = Força efetiva × 7 kg + bônus.
- **Custo em item do inventário** (qualquer atividade) e **recarga com origem** (gasta a munição/estoque do personagem).
- **Marcas no corpo:** efeito "Marca" aplicado ao alvo, painel "Marcas no corpo" na aba de aspectos com usos restantes, duração, observação e origem (usar, editar, remover); também o efeito "Vida temporária" e o efeito "Guarda".
- **Armaduras:** novos campos (teto de Destreza na CA, redução fixa de dano, durabilidade).
- Pendente: Respiração/fôlego (não implementado nesta rodada).
- Os testes não gravam mais em `.preview` (use `npm run preview`).

## 0.8.3
- Removida a faixa permanente de modo/criação; finalizar personagem exige sete rolagens, mas não a atribuição dos resultados.
- Ampliados os campos de edição de nível e sucessos das dura-maters.
- Recuperação horária de essência/sobrecarga passou a ser explícita, usa a T de Recuperação mágica e não executa em cada tick de tempo.
- Efeitos determinísticos de raça agora ajustam dados derivados sem alterar valores-base; a ficha permite marcar escolhas como já aplicadas manualmente.
- Atividades podem chamar outras atividades pelo chat; custos próprios somam ao custo-base do item ou o substituem, incluindo custo-base de stamina.
- Petrificação aplica resistência a dano e bloqueia alterações de Veneno/Sangue; inconsciência anula Evasão; condições do alvo ajustam vantagens/desvantagens do ataque; sentidos ajudam contra invisibilidade.
- Atualizado o cartão de chat para paleta vinho/creme.

## 0.8.0
- **Criação:** não se usa dura-mater, atributo, habilidade nem magia. Tentativas passam a ser **individuais por aracnoide** (comprar na criação; *Gerar tentativas* depois, com confirmação ao substituir). Evoluir dura-mater: sucesso zera as tentativas da aracnoide, falha gasta 1; o botão de evoluir agora aparece na criação. Subir pia-mater pede confirmação.
- **Testes:** só vantagens e desvantagens (acumuláveis); sem CD; botão de confirmar sucesso; clicar no nome da dura abre um menu.
- **Atividades** (ataque, dano, salvaguarda, cura, efeito, utilidade) com formulários; migração de itens antigos; importador gera atividades. **Tipos de dano** como itens e compêndio (13 do D&D).
- **Aplicar ao alvo selecionado depois**, com diálogo (acerto × defesa, salvaguarda, ferida a curar, tratamento). Botões de confirmar acerto (armado, mágico, força mágica).
- **Ferimentos:** tratar (cura + bônus de descanso curto/longo), curar, descansos na aba, efeitos configuráveis pelo mestre (por rodada, minuto, hora ou dia).
- **Movimento**, **condições** e **sentidos**; **ficha de criatura**; Catalizador como item; modo de edição; pias recolhidas e rolagem preservadas; qualidades de raça travadas fora da criação.
- Mensagens do chat sem texto explicativo.

## 0.7.0
- **Criação × edição** claramente separadas (faixa de modo; tabela no README). Só o mestre reabre a criação (botão e `_preUpdate`). Mestre concede pontos (ficha e diretório de atores).
- **Custos:** inserir talento/magia cobra pontos (opção "sem custo" para o mestre; jogadores só com a configuração); armas/equipamentos só custam na criação; remover devolve o pago. Sem compra de sucesso/tentativa fora da criação.
- **Regras de criação:** "1 ponto compra 1 sucesso ou 1 tentativa" implementado (`Comprar tentativa`); aprimorar não cobra ponto extra; falha gasta 1 tentativa; sucesso gasta todas; treino não cobra ponto.
- **Qualidades de raça** escolhíveis (Amaldiçoado, Ayaa, Draconato).
- **Perícias favoritas** no centro da aba Ficha.
- **Aspectos:** numéricos com máximo editável (Sangue/Sombra em %); valor relativo (`+10`); avisos de ativação/desativação/estágio para mestre e donos.
- **Ataque** sem alvo obrigatório, com token do mesmo personagem como alvo, e liberado na criação.
- **Turno:** ficha sincronizada com o combate (rodada, turno, iniciativa, encerrar turno); fichas abertas atualizam sozinhas.
- **Ferimentos** manuais (registrar/remover).
- **CSS:** ícones do cabeçalho da janela, abas maiores em uma linha, botões das perícias em linha.
- **Correções:** passos da criação guiada não apareciam (`return` antecipado no contexto da ficha).

## 0.6.1
- **Abas da ficha:** voltaram a trocar. Os botões usavam `data-action="tab"`, nome que o ApplicationV2 também usa internamente; agora usam listeners diretos. Os botões de operação (`data-action="op"`) ganharam o mesmo reforço, com proteção contra execução dupla.
- **Valor de classe → subclasse:** o multiplicador de vida/stamina passou para as subclasses, cada uma com o valor da sua classe. Migração do compêndio de subclasses de mundos antigos e valor de reserva pela classe.
- Teste de navegador (`tests/browser-tabs.py`, opcional) que executa o `_onRender` real da ficha e clica nas abas.

## 0.6.0
**Importador** — lê o formato real do grimório (`talentos/magias/equipamentos`, `nome`); custo de essência próprio da magia; nível "Fundamental" = 0; armadura (`11+dex`, `18`), dano (`1d4+mod`, variantes, tipo), acuidade (`Str/Dex`), canalizador; upgrades e requisitos preservados; idempotente; nomes iguais em tipos diferentes não são conflito; aviso de nomes repetidos; destino mundo ou compêndios "Zero | Grimório"; `game.zero.api.importItems`.
**Perícias** — marcações V/I/Y/T/c/n e especializações da ficha HTML; Aprender (V), Treinar (I), nível efetivo (base + especializações) em estresse, CA/evasão, essência, eficiência e recuperações; Antecipação passa a especialização de Leitura (com migração); Condicionamento passiva; `objectUpdate` remove chaves obsoletas.
**Mesa** — socket com validação no GM ativo (dano, aspectos, stamina); hooks só no GM ativo e só em atores que precisam; `_preCreate` só em atores novos; dano em uma atualização; iniciativa 1d20 + @initiative; barras de token (vida/stamina/essência); ações resetam por turno; redução de dano físico (tabela T); função única de teste com cartão padronizado (dados, modificador, CD, classificação).
**Arquitetura** — DataModels (sem `template.json`); fichas ApplicationV2; `renderChatMessageHTML`; DialogV2; `DocumentSheetConfig`; módulos `data/ rules/ documents/ sheets/ chat/ combat/ socket/ import/`; escape de HTML em todo texto dinâmico.
**Ficha** — visual Black Cat; responsiva (940 px, redimensionável) com tema claro/escuro; criação guiada; abas Ficha/Perícias/Talentos/Magias/Combate/Aspectos/Ferimentos/Biografia; busca por nome/tag; biblioteca para adicionar do grimório; aprender/esquecer/upgrades com pré-requisitos; divindades (13) e raças (descrição completa); estágios dos aspectos.
**Testes** — `npm test` com mini-Foundry simulado e renderização dos templates.
