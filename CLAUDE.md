# Meus Gastos

O NOME À VISTA DO APP É "MINHAS FINANÇAS" (30/11/2026, a pedido): a barra lateral, o login, o topo do celular, a aba do
navegador (`useTituloAba`), o `<title>` e o manifesto; no atalho da tela inicial, "Finanças". O repositório, a pasta, o
endereço (/meus-gastos/) e os comentários seguem "Meus Gastos".

Sistema web pessoal de finanças (gastos, entradas, faturas de cartão e patrimônio) que substitui a planilha
`OneDrive\CONTAS\Gastos\Gastos total.xlsx`. Usuário único. **Tudo é preenchido no computador; o celular só
visualiza** (atalho na tela inicial). Código, comentários e UI **em português**.

- **Plano, modelo de dados e fases:** `PLANO.md` (fonte da verdade do escopo; atualizar o status ao concluir uma fase).
- **Visual e peças vêm do Gestor Coppi** (`Downloads\Projeto Gestor Integrado Coppi Industrial\Gestor-integrado-coppi\frontend`).
  Antes de criar componente, veja se o Gestor já tem (tabelas TanStack, filtros, gráficos, KPIs) e copie adaptando.
  As regras de UI de lá valem aqui: `docs/claude/frontend-ui.md` e `tema-escuro.md` daquele repositório.

## Stack

React 18 + Vite 5 + Tailwind 3 (JS, sem TypeScript) · `react-router-dom` 6 (`BrowserRouter` com `basename`) ·
`@supabase/supabase-js` (Auth + Postgres com RLS) · testes com `node:test` · deploy no GitHub Pages.
**Só online**: não há cópia local dos dados.

## Como rodar

```
npm install
npm run dev        # http://localhost:5182 (preview do Claude: .claude/launch.json "meus-gastos")
npm test           # node --test test/*.test.js
npm run build      # vite build + dist/404.html (o Pages devolve o app em qualquer rota)
npm run tema       # depois de escrever bg-[#hex] novo: vira token bg-hx-xxxxxx com versão escura (reinicie o Vite)
```

Supabase: projeto `abofajutoxukbvrfisem`. URL e chave **publishable** em `.env.local` (dev, fora do git) e em
`.github/workflows/deploy.yml` (produção). Push na `main` publica em https://coppiindustrial.github.io/meus-gastos/.

## Banco (Supabase)

- **Migrations em `supabase/migrations/NNN_nome.sql`, append-only**: nunca edite uma já aplicada. Aplicar = colar no
  SQL Editor do Supabase (o usuário faz; avise quando houver migration nova).
- Toda tabela: `id uuid`, `user_id default auth.uid()`, política RLS `(select auth.uid()) = user_id`, `grant` para
  `authenticated`, `revoke` de `anon`, gatilho de `atualizado_em`. Tabela nova entra no laço do fim da migration.
- **VIEW nova sempre com `with (security_invoker = on)`**, senão ela ignora o RLS.
- **Regra de ouro (do Gestor): a lógica de negócio mora nas VIEWs SQL** (totais por competência, parcelas); o front lê.
- Acesso a dados: `src/api/supabase.js` (`supabase`, `exigir`, `mensagemErro`) + um arquivo por tabela em `src/api/`.
- **O PostgREST devolve no máximo 1000 linhas por consulta**: para ler tudo, pagine (`buscarTudo` em `api/importacao.js`).
- `importado_de` (migration 002) marca o que veio de fora (`'planilha'` = histórico da fase 2). "Desfazer importação"
  apaga só o que tem a marca.

## Filtros, grade de lançamentos e categorias (mockups escolhidos em 27/10/2026)

- **Filtros = a faixa do Gestor** (`components/filtros/`): `FaixaProvider` + `Trilho` + `DivisorFaixa`, segmentos
  `SegUnico` (com `padrao`), `SegMulti` (agrupado, com busca), `SegMes` (o mês dentro do trilho, ‹ ›) e `BuscaFaixa`
  (31px, a altura do trilho). Filtro quieto = só texto; ativo = chip com ✕ que limpa só ele. Tela nova com filtro usa isso.
- **Lançamentos = planilha no jeito da grade do DRE do Gestor** (`components/planilha/GradeLancamentos.jsx`; contas
  puras e testadas em `lib/planilha.js`): célula ativa + faixa (Shift, arrastar, nº da linha, cabeçalho), digitar edita,
  Enter grava e desce, Ctrl+C/V de e para o Excel (colar abaixo do fim cria linhas), Ctrl+D e a alça preenchem,
  Ctrl+Z/Y desfazem (antes/depois de cada ação; excluir e desfazer devolve o MESMO id), botão direito = `MenuContexto`.
  Linha nova é RASCUNHO só na tela até ter data e valor; aí vira avulso (ou entrada, com "+" no valor) no mês da tela.
  Grava campo a campo (`atualizarCampos`), otimista, numa fila. Cartão/parcela/mês: "Abrir no formulário" (Shift+F2).
  ARRASTAR ROLA (02/11/2026): selecionando ou puxando a alça com o botão apertado, o cursor perto da borda VISÍVEL da
  caixa (ou fora dela) rola a grade — mais rápido quanto mais longe, e parado na borda segue rolando — e a faixa segue
  a célula sob o cursor (`elementFromPoint` preso à área útil; a caixa pode passar do fim da janela).
  No celular continua a lista (só leitura + formulário). SÓ A LEITURA MAIS NOVA GRAVA (19/11/2026, `leitura` no
  `carregar`): a tela abria no mês lembrado e o `?mes=` trocava logo depois — a resposta atrasada do lembrado mostrava os
  lançamentos dele com a pílula no mês pedido.
  A TELA ABRE SEMPRE NO MÊS DE HOJE (23/11/2026, a pedido; o `lancamentos_mes` do navegador saiu): quem leva a um mês
  (o "Ver os lançamentos" dos Fixos, Cartões, Importar e Visão geral, a busca rápida) manda `?mes=` no endereço, lido já
  no `useState` do mês.
  AMPLIAR A TABELA (03/11/2026, opção A do mockup): o ⤢ no grupo do cabeçalho esconde os cartões do resumo e a grade
  ganha a altura até o fim da janela (`ateOFim`, medida de onde a caixa começa; refeita no resize); ⤡ volta.
  Lembrado em `lancamentos_ampliada`.
  PROCURAR EM TODOS OS MESES (04/11/2026, opções C + B + D do mockup): (C) a pílula do mês é o `SegPeriodo`
  (`filtros/Segmentos.jsx`): os meses e, depois de uma linha, últimos 3 / 12 meses (que TERMINAM no mês da tela),
  os anos com dado e "Todo o histórico" (`lib/periodo.js`, testada; não é lembrado — a tela abre no mês). Num
  período a grade lê `listarPeriodo` (paginado), agrupa por mês na ordem padrão (`ordenarLinhas` com `porMes`; a
  faixa presa com o mês, quantos, quanto e "Abrir o mês" — `grupos` de `gruposPorMes`, que não é linha da planilha:
  os `r` são os de `linhas`), os cartões de cima somam o período (`total` do `CartoesResumo`) e a linha nova entra
  em `mesDaLinhaNova`. Com uma coluna ordenada, a ordem vale para o período inteiro, sem grupos. (B) Com algo na
  busca, "Mais N em outros meses" (`outrosMeses` em `lib/buscaLancamentos.js`, a MESMA régua da busca da faixa,
  `casaTermo`, com os outros filtros): o chip leva ao mês com a linha acesa (`irPara` da grade). (D) A BUSCA RÁPIDA
  (Ctrl+K ou a lupa da barra, `components/busca/PaletaBusca.jsx` + `lib/useAtalhosGlobais.js`, COPIADOS do Gestor):
  lançamentos do histórico inteiro (descrição, loja, categoria, cartão, VALOR — "644,37"; régua `casaPalavras`),
  categorias e telas; abrir leva a `/lancamentos?mes=&id=` (a linha acesa; os filtros limpam), "Ver os N" a
  `?periodo=tudo&busca=`, a categoria a `?periodo=tudo&cat=` — a tela lê e tira do endereço. As duas buscas leem o
  ÍNDICE de `lib/useIndiceBusca.js` (todos os lançamentos, lidos uma vez por sessão e relidos depois de gravar,
  pelo `EVENTO_DADOS`). Os "Abertos recentemente" guardam no navegador só id e mês (nunca descrição nem valor).
  NA LINHA NOVA A CATEGORIA DECIDE O TIPO (30/10/2026): a lista mostra as de gasto e as de entrada, e escolher uma
  de renda faz dela uma entrada (o "+" do valor manda mais). ENTRADA: escolher a categoria preenche a descrição VAZIA
  com o nome dela (`descricaoDaEntrada`, também no formulário; o que foi escrito não muda). CONTA NO VALOR, como no
  Excel: "=846,43+192,39", "100+50", "+=1000+500" (entrada) — `calcularValor` em `lib/dinheiro.js` (sem `eval`,
  arredonda no fim; vale também no formulário). Grava-se o resultado, não a fórmula.
  ORDENAR (29/10/2026): o título da coluna SELECIONA (planilha); a SETA ao lado ORDENA (aparece no hover, fica à vista
  na ordenada; 3ª vez volta ao padrão, data mais nova em cima) — `ordenarLinhas`/`proximaOrdem` em `lib/planilha.js`,
  a escolha lembrada no navegador. A ordem vale ao carregar e ao clicar, e não se refaz sozinha (editar não pula a
  linha). ESC TIRA A SELEÇÃO, como no DRE (nada aceso, sem a soma); seta/Tab/Enter ou clique a trazem de volta.
  CTRL+CLIQUE SOMA FAIXAS (03/11/2026, como no Excel; também no nº da linha e no cabeçalho): as de antes ficam em
  `outras`; a barra soma todas sem repetir célula, Delete limpa todas, excluir / revisado / categoria valem para as
  linhas de todas, Ctrl+D preenche cada uma, Ctrl+C só com as mesmas colunas (`naSelecao`, `linhasDasFaixas`,
  `textoDasFaixas` em `lib/planilha.js`, testadas); sem alça. Seleção sem o Ctrl volta a ser uma só.
- **Categorias = planilha agrupada** (opção A): grupos recolhíveis, e por categoria o uso tirado da `resumo_mensal`
  (`lib/usoCategorias.js`: 12 meses, total no mês, média pelos meses com dado, último uso). O PERÍODO (06/11/2026, a
  pedido): o `SegPeriodoFiltro` da Visão geral, que ABRE NO ANO TODO (antes era o mês de hoje); com a lista das
  competências, `usoPorCategoria` dá o total, os lançamentos e a média do período ("Total · 2026").
  GERIR (29/10/2026, opção A do mockup "Categorias · gerir mais fácil"): o cabeçalho é o grupo do DRE (✎ Gerir
  categorias · ▾ Novo grupo / Exportar CSV) + "+ Nova categoria". O ✎ abre `components/ModalCadastroCategorias.jsx`,
  o cadastro no jeito do dos fixos: grupos como cabeçalho, categorias embaixo, cada célula um campo (nome, grupo,
  cor/tipo do grupo, ativa); a alça ⠿ arrasta (abaixo de outro cabeçalho = muda de grupo), ▲▼ ordenam os grupos
  (as colunas `ordem` já existiam). "Salvar alterações (N)" grava só a diferença (contas puras e testadas em
  `lib/cadastroCategorias.js`). MARCAR categorias → Mover para, Desativar e JUNTAR EM UMA (`juntarCategoria`:
  lançamentos, fixos e regras passam para a que fica, e ela sai — ao salvar, com confirmação). Categoria com
  lançamentos não se exclui (junta ou desativa); excluir leva as REGRAS dela (FK em cascata) e a confirmação diz.
  O pop-up ocupa a tela (até 1280px, a lista com 90vh menos o resto). A `ordem` do banco NÃO é 0, 1, 2… (muitas
  categorias com 0, ordenadas pelo nome): ela só conta como alteração na lista que a pessoa mexeu (`ordens` compara
  a sequência com a de quando abriu, `pos`) — antes, só abrir dava dezenas de "alterações". Os GRUPOS RECOLHEM
  (a seta no cabeçalho e "Recolher tudo / Expandir tudo", lembrados no navegador; buscando, tudo aberto; mover ou
  criar categoria num recolhido o abre), ANIMADOS com o `useLinhasAnimadas` (o da tela Categorias: as linhas do
  recolhido ficam montadas e escondidas — o arrasto vê todas). SALVAR NÃO FECHA: a tela recarrega e o rascunho
  recomeça do banco novo. O ARRASTO TERMINA MESMO SEM `dragend` (`useListaArrastavel`, 30/10/2026): a linha que
  muda de lugar às vezes perde o evento, e o `dragId` preso deixava a linha esmaecida; o fim vem também da janela.
  NO JEITO DO CADASTRO DOS INVESTIMENTOS (23/11/2026, o mockup "Cadastros com movimento", a pedido: "o mais próximo
  possível"): o GRUPO é a FAIXA (`bg-hx-f3f4f6`, a barra da cor na borda, o quadradinho da cor que abre as cores, o nome
  em 14px), a SETA de 20px e a ALÇA ⠿ no hover (as de `components/PecasCadastro.jsx`, as mesmas do `ModalCadastroCarteira`),
  "Adicionar categoria em X" no fim do grupo (o "+ categoria" no hover da faixa saiu, a pedido); os ▲▼ SAÍRAM: a alça da faixa ARRASTA O GRUPO com
  as categorias (`arrastoAgrupado` em `lib/arrastoAgrupado.js`, a conta dos investimentos, testada). CAMPOS QUIETOS
  (tabela `.quieto`), a caixa de marcar só no hover (ou com alguma marcada), as colunas em grupos (a categoria · uso ·
  como conta). O CABEÇALHO DO POP-UP É UM TRILHO SÓ (a opção A do mockup "· cabeçalho", a pedido: soltos "não se
  conversavam"): a busca sem caixa própria | Só as ativas | ⇕ | NOVO GRUPO (também na linha do fim — senão só rolando até
  lá), o `Trilho` + `DivisorFaixa` da faixa de filtros. AS CORES DOS GRUPOS SÃO 24 (`CORES_GRUPO`, as 12 de antes primeiro;
  a cor de outro grupo leva um pontinho e o nome no hover). Com busca ou "Só as ativas" a alça não arrasta. AS LINHAS SÃO MEMOIZADAS
  (`LinhaGrupo`/`LinhaCategoria`, as ações por uma ref: recolher redesenhava as ~70 linhas e travava) e o grupo vai num
  `Fragment` COM A CHAVE — numa lista sem chave o React casava pela posição, e o grupo arrastado era remontado (a alça
  sumia no meio do gesto). O ARRASTO DO GRUPO NÃO VAI E VOLTA (`arrastoAgrupado`, 23/11/2026; vale também nos
  investimentos): os itens do próprio grupo não contam, a fronteira entre blocos põe depois do de cima, e subindo o grupo
  só passa o de cima quando chega à faixa dele — o `dragover` contínuo do cursor parado fazia o grupo pular sem parar.

## Importar (a tela, 28/10/2026)

- UM ITEM SÓ NO MENU, "Importar" (com o número do que falta — `useContadores`; desde 02/11/2026 é FILHO de
  Cadastros, e o grupo Análises/Patrimônio é o último da barra — `lib/navegacao.js`):
  `pages/Importar.jsx`. NADA DE IMPORTAR ABRE OUTRA TELA (29/10/2026): os três importadores são POP-UPS abertos dali —
  `ImportarFatura`, `ImportarExtrato` (era a tela /extrato; com a prévia, cresce para o painel dos ampliados, 1100px/90vh,
  rodapé preso) e `ImportarArquivos`. A TELA FATURAS SAIU: cada fatura está na aba Por mês (a célula que entrou tem
  o ↗ "Ver os lançamentos do mês") e sai pelo "Excluir" da linha dela no Histórico; as da PLANILHA (sem linha própria)
  saem pela lista "As faturas dela" do pop-up da planilha. `/faturas` e `/extrato` levam ao Importar, e "Revisar
  pendências" foi para Movimentação. O ↓ de importar é O MESMO botão cheio em toda célula (à vista no "Falta", no hover
  nas outras).
- ABA "POR MÊS": linha = mês do ano (filtro de ano), coluna = FONTE (cada cartão e o extrato); a célula diz QUANDO
  entrou ou o que falta (`mesesDoAno` em `lib/importacoes.js`, testada). Fonte DEVE o mês quando ele já pode ser
  importado: a fatura DESDE O 1º DIA DO MÊS DELA (04/11/2026, a pedido — virou o mês, as faturas que vencem nele já
  contam no menu, "Falta · vence dd/mm" com `aVencer`; antes era só a partir do vencimento); o extrato quando o mês acabou (o mês corrente é "em andamento" ou
  "até dd/mm", sem contar como pendência). Antes da primeira importação da fonte, "—" — que não cobra, mas tem o ↓ no
  hover (`antes`: excluir o extrato de um mês o deixa antes do primeiro que sobrou, e ele precisa poder voltar).
  O ANO da tela é o de hoje (troca sozinho em 1º de janeiro; a lista tem os anos com dado). EM JANEIRO o que falta
  inclui DEZEMBRO do ano anterior — no número do menu e no ▾ (`faltaAgora`, testada; o mês leva o ano no nome). A célula que falta abre o
  importador da fatura já com cartão e vencimento (`inicial`) ou o do extrato.
- ABA "HISTÓRICO" = tabela `importacoes` (migration 007, que também preenche o passado): toda importação chama
  `registrarImportacao` (fatura, extrato, planilha; sem a tabela, ignora em silêncio). "Excluir" a fatura (apaga a
  fatura) e "Excluir" QUALQUER extrato (30/10/2026; antes só o último), para importar o mês de novo: `desfazer` = ids
  criados + os fixos corrigidos como eram (de `gravarExtrato`); o extrato ANTIGO, sem `desfazer` (o que a 007
  preencheu), apaga o que `idsDoExtratoAntigo` acha — marca `extrato` + o minuto em que foi gravado.
- "IMPORTAR ARQUIVOS" (`components/ImportarArquivos.jsx`): vários CSVs de uma vez, reconhecidos pelo cabeçalho e pelo
  nome; as faturas entram dali (a repetida é pulada, ou substituída se pedir) e o extrato abre a prévia de sempre
  (o pop-up `ImportarExtrato` com o `arquivo`). Importou/desfez → `avisarMudanca()` refaz o número do menu.
- O DESENHO (29/10/2026, opção A do mockup "Importar · tabela, legenda e botão"): a GRADE DO DRE — cada célula em
  UMA linha (ponto de cor + data + número curto), o resto no cartão do hover; linha acende, célula ganha contorno;
  o importar é um ÍCONE ↓ no canto da célula (cheio onde falta, só no hover nas outras); Situação "2 de 3" com
  barrinha. LEGENDA EM CIMA, como a do DRE (marcas clicáveis destacam o tipo, "Legenda" explica). "Só o que falta" é
  o interruptor do DRE dentro do trilho (`components/Toggle.jsx`, cores `.alterna` no index.css). Cabeçalho = o
  grupo de ícones do DRE: ↓ importar arquivos · ▾ o que falta por mês (`MenuContexto` com `{ grupo }`).
- O HISTÓRICO DA PLANILHA NÃO TEM TELA (29/10/2026, opção A do mockup): a linha dela na aba Histórico abre o
  `components/ModalPlanilha.jsx` — o que é, os números, por origem e mês a mês (`lerDaPlanilha` +
  `resumirPlanilha`, testada), "Conferir com o arquivo…" (o `planilha.json`, fatura a fatura) e "Desfazer".
- ÁREA DE ARRASTAR (`components/AreaArrastar.jsx`, a da Importação do Gestor) nos três importadores — nunca um
  botão "Escolher arquivo".

- O "VER" EM TODA IMPORTAÇÃO (06/11/2026, o mockup "Indicadores e importações", opção A): a fatura e o extrato do
  Histórico abrem `components/ModalImportacao.jsx` (o da planilha segue o `ModalPlanilha`): os números (a fatura: compras,
  total, sem categoria, a maior categoria; o extrato: o que entrou, o que ainda está no app, os fixos corrigidos, o sem
  categoria), a lista do que entrou (`lancamentosDaImportacao` em `api/importacoes.js`: os da fatura pelo `fatura_id`; os
  do extrato pelo `desfazer`) e no pé: excluir, revisar pendências e abrir o mês nos Lançamentos. O "Excluir" fica ao lado.
  O PÉ (05/12/2026, a opção A do mockup "Menu, Indicadores, números de hoje e o rodapé do extrato"): "Excluir o extrato / a
  fatura" é o `.btn-excluir` (o secundário com o texto vermelho e a lixeira; no hover, o fundo e a borda vermelhos — o mesmo
  no "Excluir o resgate" da Renda fixa) e "Abrir <mês> nos Lançamentos" é o `btn-primary btn-anel` (a seta ↗; no hover, o
  anel do ↓ do Importar e a seta anda 2px). No Histórico, "Ver" e "Excluir" têm a MESMA caixa (`BTN_LINHA`, 70 × 28px).

## Revisar pendências (30/10/2026, opção A do mockup "Revisar pendências · a tabela")

- `pages/Pendencias.jsx`: os importados sem categoria, UMA LINHA POR ESTABELECIMENTO, com a categoria escolhida NA
  LINHA (`SeletorCategoria`) e a coluna Regra já com o nome ("pega N"; vazia = só estas compras). Escolher NÃO grava:
  "Classificar N" grava tudo (`planoClassificar` em `lib/pendencias.js`, testada: a regra pega também os
  estabelecimentos não escolhidos, nunca os escolhidos com outra categoria) e "Desfazer" volta a última vez
  (`desclassificar` + apaga as regras criadas). Marcar várias → "Categoria para as N". "Não classificar agora", a
  primeira opção da lista, tira a escolha (o valor '-' só existe na lista). Filtros: busca, cartão
  (ou Extrato), ordem (lembrada). Cabeçalho: ☰ Regras de classificação · ▾ Exportar CSV + "Classificar N".
  A REGRA VAZIA (04/11/2026, opção A do mockup "Pendências · regra vazia"): o ESTORNO (só valores negativos) começa SEM
  regra (`palavraDePartida`, testada — uma regra "Ajuste a crédito" mandaria todo ajuste futuro para a mesma
  categoria), com a marca "estorno" e o "+ criar regra" no campo tracejado; com palavra, o ✕ do campo a tira. O
  rodapé diz QUAIS regras nascem ("1 regra nova (UBER *TRIP)" ou "sem regra nova") antes de gravar.

## Cartões e Regras de classificação (30/10/2026, opção A dos mockups "· overhaul")

- CARTÕES (`pages/Cartoes.jsx`): UM BLOCO POR CARTÃO — última fatura (↗ os lançamentos do mês), próxima (vence em
  N dias; já entrou ou a importar, com o ↓ que abre o `ImportarFatura` com cartão e vencimento), parcelas que vêm (view
  `parcelas_futuras`), média por fatura (12 meses) e as 12 faturas em colunas (a última na cor `--serie-gastos`;
  hover = a coluna cheia, as outras a 40% e o `BalaoGrafico` com total, compras e a diferença para a média; clicar
  abre os lançamentos do mês). O bloco ganha borda e sombra no hover.
  O GRÁFICO DO BLOCO (03/11/2026, opção D do mockup "Cartões · gráfico das faturas"): 12 colunas com o número curto
  em cada uma (`numeroK`: "13,4k") e o mês embaixo; depois de uma linha tracejada, até 6 meses de PARCELAS JÁ
  COMPRADAS que vêm, hachuradas (`.barra-parcelas`; balão "Parcelas de …", sem clique) — `grafico` de
  `resumoDosCartoes` (testada). Coluna estreita (< 27px, medida): só os marcos (última, maior, 1ª parcela) e a inicial
  do mês.
  O HISTÓRICO DO CARTÃO (03/11/2026, mockup "Cartões · o ampliado do cartão"): o ⤢ do bloco (só no computador) abre
  `components/AmpliadoCartao.jsx`, o painel dos ampliados (1280px/90vh, tela cheia, CSV da aba), com a troca de cartão,
  o período (12 / 24 meses / todo o histórico / ANO — a pílula "Ano ▾" abre o `MenuContexto` dos anos com fatura e,
  escolhido, mostra o ano ("2026 ▾"):
  janeiro a dezembro, ou até a fatura mais nova e as parcelas do ano; `periodo` 'ano:AAAA' em `linhaDoTempo`) e quatro abas — LINHA DO TEMPO (todas as faturas do período, o número em
  cada coluna, a média tracejada, o ano embaixo, depois as parcelas hachuradas), ANO × ANO (dois anos lado a lado; a
  variação no mesmo período), POR CATEGORIA (lê os lançamentos do cartão: `listarDoCartao`; categorias e as lojas que
  mais pesaram) e TABELA (fatura a fatura, contra a média, e as parcelas que vêm). Contas em `lib/historicoCartao.js`
  (testada). Clicar num mês abre os Lançamentos dele.
  AJUSTES (03/11/2026, a pedido): LEGENDAS CLICÁVEIS e CARTÕES DE RESUMO com hover que acende o tipo no gráfico (o da
  linha do tempo: faturas, última, parcelas, média, maior; clique fixa) — `useDestaque` + `LegendaClicavel`
  (exportados; a legenda do bloco usa os mesmos). "Onde o cartão vai" tem a MÉDIA POR FATURA (o total ÷ as faturas do
  período) e o clique filtra as lojas. "Onde mais comprou" mostra todas, com busca e ordem, categoria, COMPRAS, ticket
  médio e a última; clicar abre as compras. COMPRA ≠ LINHA DA FATURA (`comprasDaLoja`, testada): as parcelas da mesma
  compra contam uma vez (pela COMPETÊNCIA menos as parcelas pagas — o Nubank anda a data por parcela, a XP repete a da
  compra; o valor com a folga do ARREDONDAMENTO, até 1 centavo por parcela: a 1ª da Brooksfield veio R$ 644,40 e as
  outras R$ 644,37, e a compra virava duas) e o IOF da compra internacional (linha do mesmo dia com 2,5–7% de outra) entra no valor dela. O "N
  lançamentos" das faturas continua contando linhas.
  Contas em `lib/cartoes.js` (testada). Cabeçalho do DRE: ✎ `ModalCadastroCartoes` (tabela de formulário, "Salvar
  alterações (N)"; cartão com lançamentos não se exclui; acrescenta pela última linha, "Adicionar cartão", a do
  cadastro dos fixos — 03/11/2026; o + do círculo tracejado é o `IconMais`, nunca o caractere "+", que não centra)
  · ▾ Exportar CSV / Importar; "+ Novo cartão" = o formulário de um (clicar no nome
  do bloco também o abre).
  A ORDEM DOS CARTÕES (23/11/2026, o mockup "Cadastros com movimento"; MIGRATION 035, `cartoes.ordem`): a alça ⠿ no hover
  do cadastro arrasta; "Salvar" grava a `ordem` (`ordensDosCartoes`: sem mexer, só o novo ganha a seguinte; mexeu,
  renumera 1, 2, 3…). Vale em toda lista de cartão: `listarCartoes` ordena (`ordenarCartoes`, no JS — sem a coluna, a
  ordem de antes), a tela Cartões (os ativos primeiro, entre eles a ordem) e as colunas do Importar (`mesesDoAno`; sem
  ordem, pelo nome). Sem a 035 a alça não aparece (`temOrdemCartoes`).
- REGRAS (`pages/Regras.jsx`): a TABELA DE FORMULÁRIO dos cadastros — a ordem é a alça ⠿ (a primeira que pega
  decide), palavra e categoria (ou "Ignorar") são campos, marcar várias muda a categoria ou exclui, "Salvar
  alterações (N)" grava a diferença. A prioridade só conta como alteração se a ORDEM mudou (aí renumera 1, 2, 3…; a
  nova no fim vai depois da maior) — `prioridades` em `lib/regras.js` (testada). PEGOU e AVISO ("escondida por #N",
  "sem uso") saem dos lançamentos com `estabelecimento`, pela ordem GRAVADA (`usoDasRegras`). ⌕ abre o TESTE de um
  nome (pela ordem da tela); filtros categoria / tipo / uso e "Agrupar" por categoria (sem arrastar). ORDENAR PELO
  CABEÇALHO: clicar no título ordena a vista (palavra, categoria, pegou — este do maior; 3ª vez volta; "#" = a ordem
  das regras), lembrado em `regras_ordem`; ordenada, a alça não arrasta. ▾ "Aplicar nas
  pendências agora" (as de ignorar ficam de fora) e Exportar CSV.
  A DE IGNORAR TIRA O QUE JÁ ENTROU (03/11/2026): a regra só decide as próximas importações, então a gravada como
  "Ignorar" que ainda pega lançamentos (a primeira que pega, pela ordem gravada — `ignoradosNoApp`, testada) ganha o
  aviso "N ainda no app · tirar", e salvar uma regra que virou (ou nasceu) "Ignorar" já pergunta. Os dois abrem o
  `components/ModalTirarIgnorados.jsx`: a lista (data, nome, de onde, valor), todos marcados MENOS o fixo do mês
  (`ehFixo`: o extrato o criou como o fixo; tirado, o mês volta a pedi-lo "a lançar"). "Tirar" = `tirarDoApp`
  (`api/regras.js`): apaga e REFAZ O TOTAL das faturas (`recalcularTotais` em `api/faturas.js` — o `total_centavos`
  guardado ficava com a compra; o "Ignorar sempre" das Pendências também passa por ele). Sem desfazer.
  A CATEGORIA NOVA VALE NO QUE JÁ ENTROU (19/11/2026, a pedido: o posto Delta Joacaba passou de Manutenção do carro para
  Gasolina e as compras de fev/26 ficaram na antiga), no mesmo jeito: `categoriaParaAplicar` (lib/regras.js, testada) —
  os lançamentos em que a regra é a primeira que pega (a ordem gravada) e que estão com OUTRA categoria; fora o de
  ignorar, o sem categoria (é das Pendências), o à mão e o de outro tipo que a categoria da regra (`tipoDe`: o crédito
  do extrato que virou entrada). SALVAR uma regra que trocou de categoria pergunta, com `antigas` (só os que ainda estão
  com a categoria de antes: o reclassificado à mão para uma terceira fica); a gravada que pega lançamentos com outra
  categoria ganha o aviso "N com outra categoria · aplicar" (aí vêm todos os de outra, e a pessoa desmarca). Os dois
  abrem `components/ModalAplicarCategoria.jsx` (data, nome, de onde, a de agora → a da regra, valor; todos marcados
  menos o fixo do mês) e "Aplicar em N" = `classificarLancamentos` (tira de Revisar também). Se o mesmo salvar também
  pede para tirar ignorados, esse pop-up vem depois (`tirarDepois`). `listarNomesClassificaveis` traz `categoria_id` e
  `tipo`.

## Extrato da conta corrente

- `lib/lerExtrato.js`: CSV do extrato do Nubank (`Data,Valor,Identificador,Descrição`); a `contraparte` (quem recebeu
  ou enviou) sai da descrição sem CPF/banco. `lib/planoExtrato.js` dá o destino de cada linha (fora, já importada,
  fixo novo, corrige o fixo, avulso) — a prévia mostra exatamente o plano, e `api/extrato.js` grava.
- Decisões do usuário: entradas do extrato ficam de fora (lançadas à mão) — a não ser com "Trazer as entradas" na
  prévia (30/10/2026, lembrado em `extrato_entradas`): o crédito vira entrada (categoria da regra só se for de
  entrada), e o já lançado à mão (mesmo valor, até 3 dias — `entradasManuais`) fica de fora; SÓ ALGUMAS (04/12/2026, a
  pedido: era tudo ou nada): a lista "Entradas do extrato" no alto da prévia marca uma a uma (`soEntradasEscolhidas`,
  testada; o interruptor marca todas ou nenhuma e fica pela metade com algumas; a marca de uma não é lembrada); pagamento de fatura e investimentos
  (RDB, dinheiro guardado) sempre de fora; transferência entre contas próprias por REGRA DE IGNORAR
  (`regras.ignorar`, migration 005 — também vale nas faturas); pagamento cuja categoria é a de uma recorrência
  vigente vira o fixo do mês com o valor real (se o fixo já foi lançado à mão, o valor é corrigido).
- O "SEM REGRA" DA PRÉVIA (02/11/2026): ESCOLHER NA LISTA JÁ VALE nesta importação (a categoria, ou "Ignorar sempre" =
  fica de fora) — antes, sem o clique em "Criar regra", a escolha se perdia e a linha caía em Revisar pendências.
  "Criar regra" a torna permanente; sem ela, vale só desta vez (o Pix de um amigo, uma compra única: o próximo Pix
  volta a perguntar). A primeira opção, "Nenhuma (não criar regra)", tira a escolha. "Ignorar sempre" também serve ao
  pagamento que já se lança à mão (a empregada no gasto fixo). Nas PENDÊNCIAS, "Ignorar sempre (tirar do app)" cria a
  regra de ignorar e APAGA os lançamentos que já entraram (com confirmação; o Desfazer não os devolve).
- **Classificar só pela contraparte**, nunca pela descrição inteira: a regra "4" → Outros da planilha pegava todo
  Pix pelos dígitos do CPF. `id_externo` (identificador do banco, índice único) impede importar duas vezes.

## Investimentos e Patrimônio (a carteira do zero, 07/11/2026)

- O RECOMEÇO (07/11/2026, a pedido: "não deu certo, ficou complexo demais, não consigo confiar"): TODA a lógica de antes
  saiu — as fotos de valor e o "Atualizar valores", os depósitos de antes do app, o "aplicado até hoje", as referências,
  "Foi um aporte?" / "Somar aos valores", o valor estimado que se ajustava à foto seguinte, o IR em cascata ajustado, o prazo
  por aplicação que reaplicava sozinho, o extrato virando aporte. O mockup aprovado: "Carteira por aportes", a TABELA A
  (agrupada), e as recomendadas nas outras escolhas (o vencido sai sozinho, o resgate sai do aporte escolhido, começar
  digitando do banco). As tabelas antigas (`contas`, `saldos`, `investimentos`, `valores_investimento`,
  `movimentos_investimento`, `depositos_investimento`) SAEM DO BANCO pela migration 021 (08/11/2026, com o OK do usuário;
  sem `cascade`); a cópia do que havia nelas está em `dados/backup-carteira-antiga-2026-11-08.json`, fora do git.
- O MODELO (migration 020): `inv_cadastro` = o que o investimento É (nome, a instituição em TEXTO, tipo cdb/rdb/lci/lca/outro,
  o ÍNDICE e a taxa — `indexador` (migration 025, 08/11/2026, a pedido: LCI e LCA prefixadas e IPCA+) 'cdi' (a taxa é o %
  do CDI; o padrão) | 'pre' (prefixado: (1 + taxa)^(1/252) por dia útil, exato) | 'ipca' (IPCA + taxa: isso vezes o IPCA do
  mês repartido pelos dias úteis dele, (1 + IPCA)^(1/du) — o mês fecha no índice; o mês sem IPCA publicado vai com o
  último, `proj`, e pode diferir do banco, que usa a projeção dele e às vezes o IPCA com defasagem; no Tesouro IPCA+, a
  CURVA, não o preço de venda). O IPCA mora no calendário (`calendario(cdi, ate, ipca)`: `[d, cdi, proj, ipcaDia,
  ipcaProj]`, cada dia COPIADO — anotar o dia na série de entrada vazava o IPCA para outros calendários); `fator(cal, de,
  ate, taxa, indexador)`; `rotuloTaxa(taxa, indexador)`. resgate `diaria` | `vencimento`, `prazo_meses` + `vence_dia_antes` + `vence_dia_util` que só SUGEREM o
  vencimento do aporte, ativo, ordem; o `vence_dia_util` — migration 023, 08/11/2026 — passa o sábado e o domingo para a
  segunda, como a XP; desligado, o padrão, vence no dia, como o Nubank: antes era sempre a segunda, e o Nubank saía um ou
  dois dias depois do banco) · `inv_aportes` = o dinheiro que entrou: origem `novo` (a data e o valor aplicado) ou `antigo` =
  "já estava aplicado" (`data` = o dia em que você olhou o banco, `valor_centavos` = o total nesse dia,
  `rendeu_antes_centavos`, `aplicado_em` = a data do DEPÓSITO, opcional: o IR e a conta do que já rendeu); o `vencimento` é o DIGITADO · `inv_resgates` = o que saiu
  de UM aporte (a data e o valor, ou `tudo`).
  OS TIPOS DA PESSOA (24/11/2026, o mockup "Tipos de investimento": a opção A, o cadastro dos tipos, com a escolha da C;
  MIGRATION 036): `inv_tipos` (nome, `paga_ir`, `paga_iof`) para o que os prontos não cobrem (CRA, CRI, Tesouro…); o
  investimento desse tipo tem `tipo = 'outro'` e o `tipo_id`, e a `listarCarteira` junta o `tipo_proprio`. TODA conta e
  tela pergunta por `pagaIR(inv)` / `pagaIOF(inv)` / `nomeDoTipoDe(inv)` / `chaveDoTipo(inv)` (lib/carteira.js, testadas) —
  nunca mais pelo código do tipo. No cadastro dos investimentos o campo Tipo tem os prontos e, depois, "Seus tipos"
  (valor `p:<id>`, que grava `outro` + `tipo_id`; `grupoNoBotao={false}` do `SelectSimples` tira o "· grupo" do botão), e o
  "NOVO TIPO" NO TRILHO DO CABEÇALHO do cadastro (24/11/2026, a pedido: no lugar do "Nova instituição", que segue na linha
  do fim, e da ação no pé da lista do Tipo, que saiu) abre o `ModalTiposInvestimento` (sem linha em branco, a pedido: a nova é do "Adicionar tipo"; UMA LINHA SÓ de 40px — a
  opção B do mockup "Tipos de investimento · alinhamento": a frase da regra no balão do nome, e o nome e o ponto do IR/IOF
  no mesmo x em toda linha, o seletor com o recuo da caixa descontado, `SEL`): os prontos só de ler (o cadeado) e os seus com o
  IR e o IOF numa LISTA (dois cliques, a pedido: o seletor de dois lados mudava num clique sem querer), "Salvar alterações
  (N)", e mudar os impostos de um tipo em uso pergunta antes; o tipo em uso não sai. Sem a 036, nada aparece.
- A ÚNICA CONTA (`lib/carteira.js`, testada em `test/carteira.test.js` com o CDI real de abr–nov/2026 em
  `test/fixtures/cdi-2026.json`): o valor de hoje = a partida × (1 + CDI do dia × taxa) em cada dia útil de [partida, hoje).
  As regras do banco, CONFERIDAS NO CENTAVO em 07 e 08/11/2026 com os números reais do Nubank e da XP — essa conferência
  fica em `dados/conferencia-carteira.test.js`, FORA DO GIT (repositório público; `node --test dados/conferencia-carteira.test.js`),
  e o `test/` repete as regras com valores inventados: o valor de um dia tem o CDI dos dias úteis ANTES dele; o aporte de SÁBADO, DOMINGO
  ou FERIADO começa no dia útil seguinte (sai sozinho do calendário, que só tem os dias úteis; `fimDeSemana` só escreve
  isso na prévia e no balão). Até 08/11/2026 o de sábado ganhava o CDI de sexta, por um aporte de setembro que só fechava
  assim; mas o depósito de sábado 07/11 no Nubank estava com o rendimento ZERO no domingo à noite, e o app dava um dia de
  CDI — o de setembro fecha também com o depósito na sexta. Depois do último CDI publicado, os dias de semana vão
  com a taxa dele (`calendario`, o `proj`). O TOTAL de um investimento soma os valores EXATOS e arredonda no fim
  (`somarPosicoes`), como o banco — arredondando cada aporte, o RDB Planejado dava 1 centavo a mais. O resgate parcial tira
  do valor e o aplicado diminui na mesma proporção; "tudo", ou o vencimento, ENCERRA o aporte (o valor do dia volta para a
  conta: `encerrado`). O IR pela idade do aporte (22,5 · 20 · 17,5 · 15%, o IOF nos 30 primeiros dias; LCI e LCA isentas),
  CORTANDO A FRAÇÃO DE CENTAVO como o banco (`impostos`, conta inteira em milésimos; 08/11/2026: o Nubank cobra o IR
  cortado, e arredondando o app ficava 7 centavos acima num investimento de 12 depósitos);
  o "já estava aplicado" sem `aplicado_em` vai pelo maior, 22,5% (`semData`: o líquido nunca fica a mais).
  O IOF À VISTA (09/11/2026, o mockup "O IOF na carteira"): regressivo pela idade (96% no 1º dia … 3% no 29º, zero no 30º
  — `fimDoIOF`), sai do rendimento ANTES do IR. A LCI E A LCA NÃO PAGAM IOF (24/11/2026, a pedido, conferido no Decreto
  6.306/2007, art. 32, § 2º, em vigor: a LCA tem alíquota zero — inciso V; a LCI não está na lista, mas o prazo mínimo do CMN
  é de meses, então ela nunca sai nos 30 primeiros dias) — `semIOF(tipo)` e o `livreDeIOF` da posição, na posição, no
  vencimento, no resgate e na prévia do aporte (antes o app cobrava delas o IOF dos 30 dias). `somarPosicoes` devolve o `ir` e o `iof`
  SEPARADOS (antes o `ir` era os dois). A carteira tem a COLUNA IOF (a pílula âmbar com o % do dia, o valor, "zera em
  dd/mm · N dias"; o balão com a curva dos 30 dias; LARGURA_MINIMA 1400); o RESGATAR mostra o rendimento que sai junto,
  o IOF, o IR e quanto chega na conta (`impostoDoResgate`, testada) — O VALOR DIGITADO É O QUE CHEGA NA CONTA (16/11/2026, a
  pedido: "no Nubank, se eu resgato 280 reais, volta pra conta 280 reais"; antes era o bruto), COMO A AJUDA DO NUBANK
  ("Saldo da Caixinha após resgate": bruto de R$ 1.000, resgate de R$ 500 com R$ 20 de impostos → ficam R$ 480): o IOF e
  o IR sobre o rendimento DO PEDIDO saem do que fica, então sai do aporte o pedido + os impostos, e é isso que se grava
  (`brutoParaChegar`; `impostoDoResgate` refaz o pedido a partir do gravado; "tudo" paga sobre o rendimento inteiro;
  passou do líquido de "tudo", avisa) — e, com IOF, quando zera e quanto se economiza (sai menos do aporte; no "tudo", chega mais); a prévia do aporte diz o IOF do dia; o Patrimônio conta o fim do IOF como uma
  queda (`proximasQuedas`, `tipo` 'iof').
  O RDB PLANEJADO DO NUBANK conta o rendimento desde o DIA ÚTIL ANTES da "Data da aplicação" (os dois depósitos conferidos
  em 08/11/2026, um de quinta e um de sábado); o RDB Resgate Diário e os CDBs, desde o próprio dia. Por isso o
  aporte tem "RENDE DESDE O DIA ÚTIL ANTERIOR" (`rende_dia_antes`, migration 024, a pedido): no dinheiro novo, a partida é o
  dia útil antes da data (`diaUtilAntes`, pelo calendário: o sábado vai à sexta, a terça depois do feriado à sexta); no já
  estava aplicado, a conta do quanto já rendeu começa nele (`rendeuDoDeposito` com `diaAntes`). O IR segue pela data do
  aporte; o reaplicado não usa. Sem saques, a "Valorização" do banco digitada no "Quanto já rendeu" também vale. O mês a mês
  (`mesAMes`): o fim de cada mês pela mesma conta; rendeu = o total − o do mês anterior − o que entrou + o que saiu.
- O VENCIMENTO: VOLTA PARA A CONTA OU REAPLICA (08/11/2026, a pedido; migration 022): o cadastro tem "No vencimento"
  (`inv_cadastro.no_vencimento` 'conta' | 'reaplica'; "reaplica" pede o prazo de "Vence em", que é o do aporte novo). No
  investimento que reaplica, NO DIA DO VENCIMENTO O APP GRAVA UM APORTE NOVO (`reaplicacoesDevidas`, chamada pelo
  `useCarteira` em qualquer tela que leia a carteira, assim que o CDI chega): a data é o vencimento, o valor é o LÍQUIDO do
  dia (`noVencimento`: o valor menos o IR e o IOF pela idade — o banco desconta ao reaplicar, então o IR do novo RECOMEÇA em
  22,5% e o "Rendeu" desse dinheiro volta a zero), o vencimento pelo prazo do cadastro, `reaplicado_de` (índice único: duas
  telas abertas não gravam duas vezes) e `conferir` (a marca âmbar na linha; abre o ✎; salvar a tira). O reaplicado começa
  no PRÓPRIO vencimento, sem a regra do sábado (o CDI de sexta já está no valor do de antes; testado: na isenta o dinheiro
  segue rendendo igual). O de antes vai para os encerrados com "reaplicado" e sem o botão Reaplicar. EXCLUIR o reaplicado
  marca o de antes `nao_reaplicar` (senão o app o refaria); passar o cadastro a reaplicar marca o que já venceu ANTES DE
  HOJE (`vencidosAntesDeReaplicar`: vale para os próximos; o passado pelo Reaplicar da linha). O "Reaplicar" manual também
  vem com o líquido e grava o `reaplicado_de`. Sem a 022, a coluna fica apagada e nada muda.
- OS DADOS: `api/carteira.js` + `components/patrimonio/useCarteira.js` (o cadastro, os aportes, os resgates, o CDI de cada
  dia de `api/taxas.js` — desde o aporte mais antigo e no MÍNIMO dois anos, porque a prévia do "Lançar aporte" faz a conta
  com ele e, sem aporte nenhum, ficava sem CDI — e o de cada mês de `api/cdi.js`). Sem o Banco Central, o valor fica na partida e a faixa
  `AvisoSemTaxas` avisa e tenta de novo a cada minuto. Sem a 020, as telas pedem para aplicá-la.
- /investimentos (`pages/Investimentos.jsx`): o grupo do DRE (✎ o cadastro · ▾ o CSV da carteira e os encerrados) + o
  destaque "Lançar aporte"; SEM CARTÕES DE RESUMO (08/11/2026, a pedido: os números moram no Patrimônio, onde se analisa;
  o Total da tabela fecha a conta) e a `TabelaCarteira`: a
  INSTITUIÇÃO é a faixa com a barra da cor (`CORES_INSTITUICAO`; as colunas com LARGURA FIXA no computador — `largura`
  em `COLUNAS`, `table-fixed`, mínimo 1280px: pelo conteúdo, abrir um investimento alargava o IR e as outras andavam), o INVESTIMENTO recuado (tipo · taxa · N aportes; o
  "resgate diário" em azul ou o próximo vencimento) e os APORTES no TRILHO (a data e a idade, ou "já estava aplicado ·
  banco em dd/mm"; o vencimento com a pílula âmbar até 45 dias; aplicado; o VALE HOJE com o BALÃO da conta inteira; rendeu;
  o IR com a alíquota e quando ela cai, também no balão; o líquido), "+ aporte em X" no fim de cada um. Recolhe animado
  (`useLinhasAnimadas`, lembrado em `carteira_fechadas`); os Centavos no trilho (`carteira_centavos`). As ações da linha no
  quadrado de 30px: APORTAR no investimento; RESGATAR · EDITAR · EXCLUIR no aporte; REAPLICAR no vencido. Os pop-ups:
  `ModalAporte` (Dinheiro novo | Já estava aplicado; o vencimento sugerido pelo cadastro até a pessoa mexer, e o fim de
  semana vai para a segunda só com o `vence_dia_util`; a prévia com o aplicado, desde quando rende e o IR; editando, os resgates do aporte com o ✕;
  no "já estava aplicado", na ordem da tela do depósito no banco — o Valor Bruto, o dia em que olhou, a data do Depósito —
  e o QUANTO JÁ RENDEU O APP CALCULA (08/11/2026, a pedido): o total − o total ÷ o fator do CDI desde o depósito
  (`rendeuDoDeposito`, testada também com um saque no meio; o depósito de mais de dois anos busca o CDI dele). NÃO É o
  "Rendimento bruto" do Nubank: ele soma o que saiu junto nos saques parciais — a conta fechou no centavo o IR que falta
  pagar de um depósito com saques. O campo segue a conta até a pessoa digitar; aí, "pela conta: R$ X · usar"),
  `ModalResgate` (a data e o valor, ou "Tudo"; mostra o que fica rendendo),
  O RESGATE PELO INVESTIMENTO (16/11/2026, a pedido; a opção A do mockup "Resgatar pelo investimento"): o "Resgatar" na LINHA
  DO INVESTIMENTO (só no resgate diário, com aporte) abre `ModalResgateInvestimento`: o valor digitado é o que CHEGA NA CONTA
  (16/11/2026; antes, o bruto): cada aporte alcançado entra com o líquido dele inteiro e o último com o bruto que completa
  (`brutoParaChegar`); o plano devolve `total` (o bruto, gravado), `liquido` e `chegaMax` (o "tudo" do campo). Repartido por `planoDoResgate` (lib/carteira.js, testada) DO MAIS NOVO para o
  mais antigo pela data do depósito (`dataDoDeposito`; 16/11/2026 — antes era do mais antigo, por guias e reclamações):
  depois de três resgates, o saldo do RDB Resgate Diário no Nubank só fechava com o imposto tirado do depósito mais novo
  (do mais antigo, o app ficava R$ 16 abaixo). A regra da XP não foi conferida — ou "Eu escolho": marcar os aportes que podem pagar, e o valor se reparte entre os marcados na mesma
  ordem. Cada alcançado sai "tudo", o último paga o resto; a tabela com o IOF e o IR de cada parte (`impostoDoResgate`) e o
  aviso do aporte com IOF. Grava um resgate em cada aporte numa requisição só (`criarResgates`, `resgatesDoPlano`), ligados
  pelo `lote` (migration 032; sem ela, grava sem): no `ModalAporte` a linha diz "parte de um resgate em N aportes" e o ✕
  exclui o pedido inteiro (`excluirLote`).
  AS MOVIMENTAÇÕES (16/11/2026, a opção A do mockup "Histórico da renda fixa", com as recomendadas): a pílula "Carteira |
  Movimentações" no cartão (`rf_aba`; a `TabelaCarteira` recebe as abas no `inicio`; cada aba desenha a SUA pílula, então ela
  vai com `lembrar` — 23/11/2026, a pedido: a nova nasce na aba de antes e DESLIZA, como a dos Gastos fixos; o mesmo na Renda
  variável, `rv_aba`) e `ListaMovimentos`: tudo o que entrou e
  saiu, do mais novo para o mais antigo e separado por mês — o aporte, o "já estava aplicado" (na data do DEPÓSITO, com o
  aplicado), o resgate (o pedido do mesmo `lote` numa linha só; a seta abre as partes), o vencimento que VOLTOU para a conta e
  o REAPLICADO (não entra nem sai, mas o IR sai) —, com o que entrou, o que saiu, o IR + IOF, o que chegou na conta e o que
  FICOU no investimento no fim do dia (`valorDoInvestimentoEm`). Filtros: investimento, movimento, ano; os 4 totais em cima
  (`totaisDosMovimentos`). Contas em `movimentosDaCarteira` (lib/carteira.js, testada). EDITAR UM RESGATE JÁ FEITO: o de um
  aporte abre o `ModalResgate` com `editando` (o item SEM ele; "Como estava…", `atualizarResgate`, "Excluir o resgate"); o
  pedido repartido abre o `ModalResgateInvestimento` com `editando` ({ lote, data, partes }; os itens SEM o lote; "Do mais
  antigo" se a conta dá as mesmas partes, senão "Eu escolho" com os dele marcados) e salvar REFAZ o pedido: grava o novo e só
  então apaga o lote de antes (falhando no meio, aparece duas vezes, nada se perde). O aporte abre o "Editar aporte". E `ModalCadastroCarteira` (a tabela de formulário
  dos fixos, agrupada pela instituição — o nome do grupo é um campo; o investimento com aportes não se exclui, desativa).
  O CADASTRO COM HIERARQUIA E MOVIMENTO (09/11/2026, a opção A do mockup "Cadastro dos investimentos"): a instituição é a
  FAIXA da carteira (a cor dela, a seta que recolhe animado — `cadastro_inv_fechadas` —, o cabeçalho do pop-up num trilho
  só como o do cadastro das categorias: ⇕ | Nova instituição, segmentos de 25px — 23/11/2026; o "+ investimento" no hover), o investimento recuado; a ALÇA ⠿ arrasta a instituição (com os dela) ou o investimento
  (solto sob outra faixa, muda de instituição) — `arrastoDoCadastro`; os CAMPOS QUIETOS (`.quieto` no index.css: só o
  texto até o hover da linha ou o foco), as colunas em GRUPOS e as PÍLULAS "−1 dia" / "fds → seg." no Vence em. A ORDEM
  SEM MIGRATION: a instituição é texto, então vale a do primeiro investimento dela (`instituicoesEmOrdem`, a menor
  `ordem`; no empate, o nome); mexeu, ao salvar renumera 1, 2, 3… (`ordensDoCadastro`), e a carteira e o painel seguem.
  No celular, só ler.
- /patrimonio (`pages/Patrimonio.jsx`), só de ler, É A VISÃO GERAL (09/11/2026, o mockup "Patrimônio · o grid de widgets", a
  pedido: "igual à Visão geral", os lugares e a disposição de lá): o `GridPersonalizavel` (escopo `patrimonio_v1`, o
  cabeçalho com 👁 · ↻ · Personalizar, áreas `pt_numeros`/`pt_graficos`/`pt_listas`, as miniaturas são as da Visão geral —
  `DO_PATRIMONIO` no `MiniaturaWidget`), a FAIXA DE FILTROS embaixo (Período · Instituição · Tipo · Investimento, o Comparar
  à direita: CDI, IPCA ou nada) e os blocos: o "Agora" (`AgoraPatrimonio`: vencimentos para avaliar e reaplicados para
  conferir em âmbar; o próximo vencimento e a próxima queda do IR em cinza), os 4 `CartaoKpi` (patrimônio, rendeu no último
  mês fechado com o % do CDI, rendeu em 12 meses, livre hoje — as PARCELAS NÃO: não são da carteira, moram na Visão geral,
  09/11/2026, a pedido), Evolução EM CASCATA (`CascataPatrimonio`, 09/11/2026, a opção B do mockup "Evolução do patrimônio em cascata" com a C na chave Mês | Ano, `patrimonio_evolucao_modo`: cada degrau começa onde o anterior terminou — o aporte em azul, o rendimento em verde, a saída em laranja —, só os meses com movimento e os parados num degrau "N meses rendendo", ou aportes / rendeu / saiu por ano; a última coluna é o patrimônio de hoje, aportado + rendimento; `cascataDoPatrimonio` em lib/patrimonio.js), Onde está o dinheiro (a `RoscaOrigem` da Visão geral, que aceita `cor`/`rotulo`/`dica`; clicar na instituição ou no
  tipo filtra), Quanto rendeu em cada mês (`ColunasRendeu`: em reais, com o tracejado do que o índice daria no mesmo
  dinheiro — o `base` do `mesAMes` × o índice do mês | `ColunasPct`; a prop é `indice`, NUNCA `ref`, que o React engole;
  EM REAIS, A LINHA VIOLETA DO GANHO ACIMA DO ÍNDICE — 24/11/2026, o mockup "Ganho acima do índice": em cada mês fechado,
  o rendeu − o que o índice daria (`ganhoAcimaDoIndice` em lib/patrimonio.js, testada; o mês em andamento fica fora), e a
  chave No mês | Acumulado (`patrimonio_rendeu_linha`) NO CABEÇALHO, ao lado da Em reais | % do mês e do mesmo tamanho
  (05/12/2026, a pedido: uma em cima e outra embaixo "estava esquisito"; sem o texto "A linha"); no mês, o eixo da esquerda ganha a
  parte negativa (`escalaComPiso`; até meio passo abaixo do zero, só o espaço do ponto, sem marca negativa — 30/11/2026, a
  pedido: um mês R$ 100 abaixo abria o eixo até −R$ 1 mil); no acumulado, o eixo dele à direita com o zero no mesmo lugar; o balão diz os dois),
  o IR e quando ele cai, VENCIMENTOS (a linha do tempo por mês — já venceu, volta, reaplica, a marca de hoje — e, no
  ampliado, Próximos | Histórico: o valor do dia, o IR, o líquido e para onde foi; o que venceu há até 30 dias fica PARA
  AVALIAR até o "Visto", `inv_aportes.vencimento_visto`, migration 026), o dinheiro que entrou e saiu (barras divergentes; SÓ OS MESES COM MOVIMENTO — 09/11/2026, a opção A do mockup: entre dois distantes a quebra "//" e "N meses sem nada", `mesesComMovimento` em lib/patrimonio.js; a vaga MEDIDA encurta os rótulos no bloco estreito; a saída de até meio passo do eixo ganha só o espaço dela embaixo do zero, sem marca negativa — 18/11/2026: R$ 700 abriam o eixo até −R$ 50 mil),
  e quando o dinheiro fica livre (o % é do último degrau). O "Cada investimento" SAIU (05/12/2026, a pedido: "não preciso
  dele"; a disposição salva com ele o perde sozinha). Contas em `lib/patrimonio.js` (testada em `test/patrimonio.test.js`), desenho em
  `components/patrimonio/BlocosPatrimonio.jsx` e `GraficoPatrimonio.jsx`. O FILTRO refaz a carteira e o mês a mês só com os
  investimentos que passam. No celular, os blocos em ordem fixa (`BLOCOS_MOVEL`), sem o grid.
  O PASSADO PELA CONTA (`mesAMes`): o "já estava aplicado" com a data do depósito entra no mês do depósito, com o aplicado,
  e até o dia em que você olhou o banco vale o número dele descontado o índice de cada dia — é o que AINDA está lá (o
  depósito que teve saques aparece no passado só com o que sobrou) e, por construção, rende exatamente a taxa nesses meses.
  O `useCarteira` busca o CDI desde o depósito mais antigo. Os Indicadores leem o mesmo mês a mês ("Sua carteira × CDI × IPCA").
- A HIERARQUIA DAS FONTES NA CARTEIRA (24/11/2026, a opção A do mockup "Carteira · hierarquia das fontes", a pedido: a
  instituição e o investimento tinham quase o mesmo peso): TRÊS DEGRAUS — a faixa 15 · 700 e os números 13,5 · 700 brancos
  (`NUM_FAIXA`); o investimento 13 · 500 e os valores em reais TODOS 500 — aplicado, vale hoje, IR e líquido no mesmo cinza,
  o rendeu verde e o IOF âmbar (a pedido: o aplicado e o IR mais claros não tinham lógica); o aporte 12,5 · 400 mais
  cinza; o Total 14 · 700. Vale também na `TabelaRendaVariavel` (a classe, o ativo, a operação; no ativo, a quantidade, o
  preço médio, a cotação, o valor, o resultado e os proventos todos em 500 — o "—" de quem não tem posição, apagado). A COLUNA VENCE SEM PÍLULAS:
  a data em cima e o QUANDO embaixo ("o próximo · em 8 dias" só quando há mais de um vencimento; âmbar com o ponto até 45
  dias; "em N meses" depois; "· reaplica" no aporte que reaplica — a coluna tem 149px úteis), e "resgate diário" é texto
  quieto com o ícone (`ResgateDiario`).
- O IR E OS VENCIMENTOS NO PATRIMÔNIO (05/12/2026, os mockups "Patrimônio · IR, vencimentos e cada investimento" e,
  depois, "Patrimônio · IR, vencimentos e o cabeçalho dos blocos", a pedido: as listas só no ampliado).
  OS ÍCONES DO CANTO SOLTOS, COMO NO GESTOR (a pedido, depois de experimentar a opção A, "um trilho só", com os ícones dentro
  da pílula: "prefiro esses botões soltos"): a pílula do seletor e, ao lado, os ícones cinza, sem caixa, o fundo só no hover
  — `CaixaIcones` (`BlocosPatrimonio.jsx`; com `abas`/`valor`/`onChange` desenha o seletor antes) e `BotaoIcone`: ↗ abrir na
  Renda fixa · ⤢ ampliar. Também nos Indicadores (o `seletor` do `Bloco`, altura 26). SEM EXPORTAR no bloco (a pedido); o
  CSV fica no ampliado.
  O IR (a opção B, "quanto cai se esperar"): o IR de hoje grande (e o IOF), UMA BARRA com onde está o dinheiro pela
  alíquota (a legenda acende junto), as COLUNAS do imposto se resgatasse hoje / em 30 dias / 3 / 6 meses / 1 ano sobre o que
  JÁ rendeu (`irSeEsperar` em lib/patrimonio.js, testada: a alíquota e o IOF pela idade no marco; a cor é a alíquota com
  mais dinheiro no marco, `principal`; o balão diz quantas quedas até lá) e "Esperando 1 ano, R$ X a menos". O ⤢ é o
  `AmpliadoIR`: AS QUEDAS (todas, `proximasQuedas(…, Infinity)`, com o fim do IOF; o que cai, o imposto a menos, faltam) e
  A RÉGUA DAS ALÍQUOTAS (`useRegua`: cada aporte de hoje a 12 meses, a cor é a alíquota se resgatasse naquele dia, o
  reaplicado hachurado recomeçando em 22,5% — `.regua-reaplicado` —, a marca âmbar do fim do IOF; `reguaDasAliquotas`).
  OS VENCIMENTOS (a opção B): à esquerda TRÊS NÚMEROS (em 30 dias, em 90 dias — pelo valor do dia, quantos e quantos
  reaplicam — e o próximo), à direita a LINHA DO TEMPO; a tabela e o histórico só no `AmpliadoVencimentos` (as abas, a busca,
  o ano e o MÊS): clicar num mês o abre já nele (a pílula "só <mês> ✕"), e o "N para avaliar" abre o Histórico. Na tabela do
  ampliado, o ↗ da linha (`AcaoNaLinha`) abre o aporte na Renda fixa: `/investimentos?inv=&aporte=` — a tela lê, vai à aba
  Carteira e tira do endereço; a `TabelaCarteira` recebe o `realce`, abre a instituição e o investimento, rola até a linha e
  a acende por 3 s. O bloco passou de 15 para 9 linhas da grade.
- O EXTRATO do Nubank: RDB e "dinheiro guardado" voltam a ficar só como "Fora: investimento" (não viram aporte).

## Notificações (07/12/2026, o mockup "Renda fixa · notificações, conferir e a contagem": A + B, com o 1 e o 2 do C)

- O SINO, NO JEITO DO GESTOR (a pedido, com o print de lá): na barra lateral entre a lupa e o recolher (também na barra
  recolhida e no topo estreito; no celular, ao lado da lupa), o número âmbar = os avisos NOVOS do "A fazer". Abre a gaveta à
  direita (`components/notificacoes/GavetaNotificacoes.jsx`, o `SidePanel` portado): o título com o X, as abas A FAZER ·
  PARA SABER · ARQUIVADAS, o ··· (marcar todas como lidas) e o ⚙ (o que avisar), os filtros por ÁREA com quantos (Renda
  fixa, Renda variável, Gastos fixos, Importar, Pendências) e cada aviso com a BOLINHA (cheia = nova; clicar alterna), o
  ícone redondo da área, o título, a linha cinza, a citação e as AÇÕES (o reaplicado: "Está certo" / "Corrigir o valor…" —
  `/investimentos?inv=&aporte=&editar=1` abre o Editar aporte —; o vencimento: "Visto" / "Ver na Renda fixa"; os de
  contagem: "Lançar…", "Importar…", "Revisar…"; "Arquivar"). Clicar no aviso o marca lido e leva à tela (a linha acesa).
  No celular, a folha de baixo, só a bolinha e o clique.
  O DESENHO É O DO GESTOR MEDIDO NO PIXEL (07/12/2026, o mockup "Notificações · igual à do Gestor", a pedido: "deixe
  exatamente igual"; conferido sobrepondo as capturas): o título 15px numa faixa de 56px, as abas 12px em 36px com o
  número de novos numa bolinha de 17px e o sublinhado da aba inteira, os filtros numa faixa própria de 32px mais escura,
  linhas fortes entre as faixas e finas entre os avisos, o novo um tom acima do lido, a bolinha de 7px NA COR DA ÁREA
  (`PONTO`; a lida é um anel), o ícone de 22px, só o assunto em semibold, na linha de baixo o `destaque` do aviso (o
  número que importa, em azul-esverdeado: o valor, a data) e o quando numa coluna de 80px; as AÇÕES só no hover (ou com o
  foco dentro). As cores são as variáveis `--n-*` da `.notif` (index.css): o escuro é o do Gestor; o claro, os degraus
  invertidos. AS PREFERÊNCIAS SÃO UMA TELA PRÓPRIA (o ícone das três réguas, `IconPreferencias`; a engrenagem saiu): trocam
  a gaveta inteira ("‹ Preferências", sem abas nem filtros), entrando da direita (`.notif-vem-dir`); a seta ou o Esc
  voltam à lista, que entra pela esquerda.
- OS AVISOS NÃO SÃO GUARDADOS: saem do que o app já sabe (`lib/notificacoes.js`, testada em `test/notificacoes.test.js`) —
  A FAZER: o reaplicado marcado `conferir`, o vencimento que voltou para a conta nos 30 dias sem o `vencimento_visto`, o
  vencido de um investimento que reaplica e ainda não tem o aporte novo ("o app reaplica ao abrir a Renda fixa": a
  reaplicação só roda onde o `useCarteira` lê), e os três números do menu (fixos, importar, revisar); PARA SABER: vence em
  7 dias, o IR que cai de faixa e o IOF que zera (em 7 dias, por investimento e dia), o provento dos últimos 7 dias. Sem o
  CDI: o que precisa da conta do dia fica no balão da tela. `components/notificacoes/useNotificacoes.js` lê a carteira
  crua, os proventos e o lido, e relê depois de qualquer gravação (`EVENTO_DADOS`).
- O LIDO E O ARQUIVADO (MIGRATION 038, `notificacoes_lidas`: a CHAVE do aviso — "conferir:<id>", "vence:<id>", "fixos"… —,
  o `nivel` e `arquivada`; nunca texto nem valor). Nos de contagem o `nivel` é quantos havia ao ler: subiu, volta a ser
  novo; desceu, o guardado desce junto (`niveisParaBaixar`). As ARQUIVADAS: as que a pessoa arquivou e as resolvidas nos 30
  dias (o reaplicado conferido, o vencimento visto). Sem a 038, o lido fica no navegador (`notif_lidas`, só chaves) e a
  gaveta avisa. Os tipos desligados no ⚙ ficam em `notif_desligados`.
- O AVISO DO WINDOWS (o `Notification` do navegador, ligado no ⚙ — `notif_windows`; a permissão é pedida ao ligar): com uma
  aba do app aberta, cada aviso novo do "A fazer" sobe UMA vez por navegador (`notif_avisados`, só chaves; na primeira vez,
  o que já existia não sobe), SEM VALORES no texto (`textoDoAvisoDoSistema`); clicar leva à tela. Com o app fechado, nada
  (pediria uma função agendada no Supabase e um serviço de e-mail ou push — a opção 3 do mockup, não feita).
- O "CONFERIR" E O "AVALIAR" VIRARAM BOTÃO (a opção B): a marca âmbar do reaplicado (nas Movimentações e na Carteira) e a do
  vencimento que voltou para a conta (nas Movimentações) abrem `components/patrimonio/BalaoConferir.jsx`: a conta que o app
  fez (o valor do dia − o IR e o IOF pela idade = o reaplicado, e o vencimento pelo prazo do cadastro), "Está certo" (tira o
  `conferir` e marca o de antes visto), o campo "O banco reaplicou" (diferente: "Salvar R$ X" corrige o `valor_centavos`) e
  "Editar o aporte…"; no avaliar, quanto voltou, "Visto" e "Reaplicar…". Nas Movimentações, "Só o que falta conferir · N"
  filtra os dois. O NÚMERO na pílula "Movimentações" e ao lado de "Renda fixa" no menu é `pendentesDaRendaFixa` (o
  rótulo em JSX passa `medida` ao `AbasPilula`, para ela medir de novo). O sino resolvendo um aviso da carteira solta
  `meusgastos:carteira`, e o `useCarteira` relê.

## Renda variável (13/11/2026, o mockup "Renda variável", tabela A)

- O QUE É: a Micron direto nos EUA (em dólar), os FIIs e as ações da B3. No menu (até 05/12/2026; hoje o grupo Investimentos), Análises: Patrimônio · Indicadores ·
  RENDA FIXA (o "Investimentos" de antes, renomeado a pedido; a tela e o /investimentos são os mesmos) · RENDA VARIÁVEL
  (/renda-variavel, `pages/RendaVariavel.jsx`). O IR da renda variável (DARF do mês, apuração anual do exterior) fica para a
  fase seguinte; as operações já guardam o que ele vai pedir (data, preço, taxas, o dólar do dia).
- O BANCO (migration 027): `rv_ativos` (ticker, nome, tipo acao_br | fii | bdr | etf_br | acao_eua | etf_eua — o tipo decide o
  mercado B3 | EUA e a moeda BRL | USD —, corretora, ativo, ordem) · `rv_operacoes` (compra e venda: quantidade, o TOTAL em
  centavos da moeda do ativo, as taxas e, no exterior, o dólar do dia; provento: o bruto, o retido na fonte e o tipo
  rendimento | dividendo | jcp; desdobramento e grupamento: o fator) · `rv_cotacoes` (a última de cada ativo) e
  `rv_fechamentos` (o preço de cada dia), que SÓ A FUNÇÃO GRAVA (o app só lê; o RLS dá select ao dono).
- A COTAÇÃO (decisão do usuário: brapi + Finnhub, com chave): a função `supabase/functions/cotacoes/index.ts` (Deno; publicar
  em Edge Functions com o "Verify JWT" DESLIGADO — ela confere sozinha) lê a B3 na brapi.dev e os EUA na Finnhub, com as
  chaves nos SEGREDOS do Supabase (BRAPI_TOKEN, FINNHUB_TOKEN; nunca no repositório, que é público). Quem chama: o
  AGENDAMENTO (migration 028; a 029 dá à `service_role` a permissão nas tabelas — sem ela, "permission denied for table rv_ativos"; pg_cron a cada 15 min das 13h às 21h45 UTC em dia útil, com o cabeçalho `x-segredo` =
  COTACOES_SEGREDO, guardado no Vault como `cotacoes_segredo`) ou o APP com o login (`api/rendaVariavel.js`:
  `atualizarCotacoes`, e `consultarTicker`, que confere o ticker no cadastro e traz o nome). A tela pede uma leitura ao
  abrir se a mais nova tiver mais de 20 minutos, e relê a tabela a cada 5 (`components/rendaVariavel/useRendaVariavel.js`).
  O fechamento é a última leitura do dia do pregão (o dia no fuso da bolsa). O dólar de hoje é o comercial ao vivo dos
  Indicadores (`cotacaoAgora`); o de cada dia, a PTAX (`dolarDiario` em `api/indicadores.js`).
- AS CONTAS (`lib/rendaVariavel.js`, testada em `test/rendaVariavel.test.js`): `posicaoDoAtivo` — o PREÇO MÉDIO é o da
  corretora (o pago com as taxas ÷ a quantidade); a VENDA sai pelo custo médio (o preço médio não muda; o lucro = o que
  entrou em reais − o custo médio em reais das cotas); NO EXTERIOR o custo em reais vai pelo DÓLAR DE CADA COMPRA (a conta
  do IR) e o valor pelo de hoje, então o resultado tem a parte da ação (`resMoedaPct`) e a do câmbio (`cambio`); o
  DESDOBRAMENTO multiplica a quantidade (o grupamento é o fator < 1) e divide o último preço; o PROVENTO não muda a
  posição (é dinheiro que foi para a conta; o de data futura é o anunciado, `aReceber`). Sem cotação, o preço da última
  operação (a tela avisa "sem cotação"). `carteiraRV` (as faixas Exterior · FIIs · Ações da B3, os totais exatos
  arredondados no fim, os vendidos inteiros à parte), `proventosPorMes`, `mesAMesRV` (o valor no fim do mês pelo último
  fechamento até ele e pela PTAX do dia; a VALORIZAÇÃO = o total − o anterior − o que entrou + o que saiu),
  `previaDaOperacao` e, para o Patrimônio, `noFormatoDoPatrimonio` e `somarMeses`.
- A TELA: o cabeçalho de Investimentos (✎ `ModalCadastroAtivos`, a tabela de formulário dos cadastros, "Salvar alterações
  (N)"; O TICKER SE PROCURA PELO NOME — `CampoTicker`, 13/11/2026, a pedido: "nvidia" → NVDA, pela ação "buscar" da função, a
  busca do Yahoo só com as bolsas dos EUA e a B3, ação ou ETF; escolher preenche o ticker, o tipo, um palpite, e o nome;
  AGRUPADO PELA CLASSE — 24/11/2026, a opção A do mockup "Cadastro dos ativos · organizar", a pedido: com muitos ativos a
  lista só ficava difícil de administrar —, no jeito do cadastro dos investimentos: a faixa Exterior · FIIs · Ações da B3
  (a cor da carteira, recolhe animado, `cadastro_rv_fechadas`), o tipo curto na linha ("Ação", "ETF"; mudar para outra
  classe leva a linha para a faixa dela), campos quietos, a coluna EM USO (as operações), "Adicionar em X" no fim de cada
  classe, a ALÇA ⠿ que reordena DENTRO da classe e grava a `ordem` (`ordensDosAtivos`, testada: o `pos` é o da tela já
  agrupada, senão só abrir contava como mexer), e o cabeçalho num trilho só: a busca | Só os ativos | ⇕ (o "Novo ativo" do trilho saiu, 25/11/2026, a pedido: entrava sempre no Exterior; o novo é o "Adicionar em X" da classe); o ↻ ATUALIZAR AS COTAÇÕES À VISTA, antes do ✎ (25/11/2026, a pedido; gira enquanto lê, o tooltip diz o erro da função); ▾ o gráfico de uma ação e o CSV; "+ Lançar operação") e o cartão com a pílula Carteira | Operações
  (`rv_aba`). A CARTEIRA (`TabelaRendaVariavel.jsx`) é a `TabelaCarteira` um nível acima: a faixa da classe com a barra da
  cor e a marca do mercado (aberto com a hora, fechado, ou âmbar "sem cotação nova há N h" no pregão), o ativo recuado e as
  OPERAÇÕES no trilho (a compra com o lote de hoje, a venda com o lucro realizado, o desdobramento; os proventos ficam na coluna deles, na aba Operações e no Patrimônio); recolhe
  animado (`rv_fechadas`); no trilho "Exterior em US$" (`rv_usd`) e Centavos (`rv_centavos`); o balão na Cotação (o dia do
  ativo) e no Resultado do exterior (a ação × o dólar). As OPERAÇÕES (`ListaOperacoes.jsx`), NO JEITO DAS MOVIMENTAÇÕES DA
  RENDA FIXA (23/11/2026, a opção A do mockup "Operações por mês"): os filtros ativo, tipo e PERÍODO (todo o histórico ou um
  ano), os quatro números do filtrado (comprado, vendido, proventos líquidos, lucro nas vendas), a lista SEPARADA POR MÊS (a
  faixa com o que saiu e entrou) e as colunas "Saiu da conta" / "Entrou na conta" em reais (no exterior, pelo dólar da
  operação; o lucro da venda no balão; o provento a receber aparece e não soma) — `operacoesComDinheiro` e
  `totaisDasOperacoes` (lib/rendaVariavel.js, testadas). O POP-UP `ModalOperacao.jsx`: Compra · Venda · Provento · Desdobramento (o grupamento no mesmo), o
  dólar do dia sugerido pela PTAX (a do dia útil antes no fim de semana), "usar 30%" no retido dos EUA e a prévia (o preço
  médio na moeda e o custo médio em reais; o lucro da venda; vender mais do que tem não deixa).
- NO PATRIMÔNIO (a pedido: "tudo somado", e os proventos lá em vez de uma aba): a CLASSE na faixa de filtros (Tudo · Renda
  fixa · Renda variável; só com operação lançada). Em "Tudo", o mês a mês é `somarMeses` (o da renda fixa + o
  `noFormatoDoPatrimonio` da variável): o total, o que entrou e saiu e o rendeu COM A VALORIZAÇÃO — o DEGRAU VIOLETA da
  Evolução (`valorizacao` no mês, `valorizou` na coluna; `COR_VALORIZOU` = `--serie-sobrou`; no "Ano" um degrau à parte). Os
  PROVENTOS não mudam o total, mas contam no "Rendeu" dos números e no "Quanto rendeu em cada mês" (`comProv`), e têm o
  bloco `pt_proventos` (`components/rendaVariavel/BlocoProventos.jsx`: recebido em 12 meses, média, a receber, o rendimento
  dos FIIs; as colunas empilhadas por ativo, o anunciado hachurado, ou a tabela ativo × mês; `patrimonio_proventos`). O
  escopo do grid virou `patrimonio_v2` (a disposição salva ganha o bloco embaixo, ligado). A rosca tem a aba "Classe"
  (clicar filtra a classe). O livre soma a renda variável (vende no pregão). Os filtros de instituição, tipo e investimento
  são da renda fixa: com um deles, a variável sai. O IR e os vencimentos seguem só a renda fixa.
- O GRÁFICO DO ATIVO (13/11/2026, o mockup "O gráfico do ativo", AS DUAS ABAS a pedido): `components/rendaVariavel/PainelAtivo.jsx`,
  o painel dos ampliados (1280px/90vh, tela cheia), aberto por TRÊS PORTAS da carteira (`onGrafico` da tabela): o TICKER
  (sublinha no hover), a CURVINHA DO MÊS ao lado da cotação (os fechamentos de 31 dias) e o ícone do gráfico nas ações da
  linha. As abas: MEU GRÁFICO (`GraficoAtivo.jsx`, SVG na largura medida: 1D · 1M · 3M · 6M · No ano · 1A · 5A · Tudo, linha
  ou VELAS — semanais acima de 300 dias, mensais acima de 400 semanas —, as OPERAÇÕES em cima da curva ▲ ▼ ●, o PREÇO MÉDIO
  EM DEGRAUS na base de cotas de hoje, "Em R$" pela PTAX de cada dia; ao lado, a posição, o dia e as 52 semanas; lembrados
  `rv_grafico_periodo`, `rv_grafico_tipo`, `rv_grafico_aba`) e AVANÇADO (`WidgetTradingView.jsx`, o widget do TradingView,
  grátis com a marca deles à vista; a B3 como "BMFBOVESPA:TICKER"; o tema segue o `data-tema`). Contas em `lib/graficoAtivo.js`
  (testada em `test/graficoAtivo.test.js`).
  O HISTÓRICO (decisão do usuário: o recomendado): as fontes que o app usa quase não têm — a Finnhub grátis não dá velas e a
  brapi grátis dá 3 meses, só da B3 —, então a função `cotacoes` ganhou a ação "historico": o YAHOO FINANCE (não oficial,
  sem chave; a B3 com ".SA") grava 10 anos em `rv_fechamentos` com a abertura, a máxima, a mínima e o volume (migration
  030; sem ela, só o preço e as velas viram o fechamento). O painel pede na primeira vez (menos de 150 dias guardados) ou
  quando faltam os últimos dias (`historicoQueFalta`), uma vez por ativo por sessão; recusou, segue com o que há e o rodapé
  avisa. A TELA TAMBÉM PEDE (23/11/2026, a pedido: o recém-cadastrado ficava sem a CURVINHA do mês, que pede 2 fechamentos
  nos últimos 31 dias, até alguém abrir o gráfico dele): o `useRendaVariavel` pede o histórico de quem tem menos de 2, um de
  cada vez, uma vez por ativo na sessão (`HISTORICO_PEDIDO`), e relê quando algum chega. O "intradia" (o 1D, de 5 em 5 min) vem na hora, sem gravar. O agendamento também grava a abertura, a máxima e a
  mínima do dia. A CARGA DA TELA lê os fechamentos só desde a primeira operação (no mínimo 45 dias): o histórico inteiro
  fica para o painel (`fechamentosDoAtivo`). O Yahoo ajusta o passado aos desdobramentos; o preço médio do gráfico também.
- DESEMPENHO, VOLUME, DIVIDENDOS E RESULTADOS (13/11/2026, o mockup de mesmo nome, a OPÇÃO B; o resto, as recomendadas): a
  FAIXA DE DESEMPENHO É O PERÍODO do Meu gráfico (`PERIODOS`: 1 dia · 1 semana · 1 mês · 3 · 6 meses · 1 ano · 5 anos ·
  Desde o início — cada célula diz quanto andou, `desempenho`, e clicada troca o gráfico; as pílulas saíram). Conferida com o
  Investing em 13/11/2026: a mesma faixa, a diferença só da hora da cotação. O "Desde o início" desenha um ponto por mês desde
  a estreia (a ação "mensal", sem gravar) e o número sai do evento 'estreia'. Embaixo do preço, a FAIXA DOS EVENTOS (D o
  dividendo na data-ex — cheio quando você tinha cotas no pregão anterior, `cotasAntesDe` —, E o resultado com a linha
  tracejada, S o desdobramento; o próximo resultado tracejado na calha da direita) e as BARRAS DO VOLUME; os interruptores
  "Dividendos e resultados" (`rv_grafico_eventos`) e "Volume" (`rv_grafico_volume`). O ● do provento saiu da curva (o D cheio
  diz). Ao lado: o próximo resultado, os últimos 4 (`ultimosResultados`), os dividendos (`resumoDosDividendos`) e o AVISO do
  desdobramento da empresa que você não lançou (`desdobramentosSemOperacao`, "Lançar o desdobramento" abre o pop-up).
  OS EVENTOS (migration 031, `rv_eventos`: dividendo · desdobramento · resultado · estreia; o app só lê): o Yahoo dá os
  dividendos e desdobramentos na mesma leitura do histórico (`events=div|split`); OS RESULTADOS vêm da Finnhub, e o plano
  grátis (testado com a MU em 13/11/2026) só dá os PRÓXIMOS no calendário e os 4 últimos trimestres nas "surpresas", sem a data
  da divulgação — então o E do gráfico vai SE ACUMULANDO (o calendário fica guardado e o divulgado chega pelo mesmo ano e
  trimestre fiscal) e os trimestres de antes entram com a data do fim do trimestre e `hora` 'periodo' (só na tabela, nunca no
  gráfico). A B3 não tem resultados (sem fonte grátis). O "historico" grava os eventos junto; o painel relê uma vez por dia
  (a ação "eventos"). Sem a 031, o painel segue sem as marcas e o rodapé avisa.
- O GRÁFICO DE QUALQUER AÇÃO (13/11/2026, a opção B do mockup "Ver o gráfico de qualquer ação"): O TÍTULO DO PAINEL É O SELETOR
  ("MU · Micron ▾" abre o `SeletorAtivo`: na sua carteira, as VISTAS HÁ POUCO — as 5 últimas de fora do cadastro, `rv_vistas`,
  só ticker, mercado, nome e tipo — e, escrevendo, a busca pelo nome); trocar não fecha o painel. O ▾ da Renda variável tem
  "Ver o gráfico de uma ação…", que abre o painel já com o seletor. A AÇÃO FORA DO CADASTRO vem inteira da função na hora, SEM
  GRAVAR (a ação "avulso": 10 anos de fechamentos, os eventos e a cotação; o "intradia" e o "mensal" aceitam ticker + mercado);
  o lado troca "Sua posição" por "Cadastrar" / "Cadastrar e lançar uma compra" (o cadastro abre com a linha preenchida — `inicial`
  do `ModalCadastroAtivos` — e a compra abre quando ela entra na carteira). O `PainelAtivo` é o Modal com o título-seletor e
  o miolo `ConteudoAtivo` (remontado a cada ação; o período, a forma e as marcas são lembrados). O `Modal` aceita `rotulo`
  (o nome para o leitor de tela quando o título não é texto). Sem atalho de teclado (o Ctrl+K da busca rápida já existe).

## Mercado — o acompanhamento das ações (25/11/2026, o mockup aprovado "Acompanhamento das ações")

- `pages/Acompanhamento.jsx` (/mercado, no menu "AÇÕES" — 05/12/2026: o grupo virou "Mercado", com os Indicadores em cima —;
  antes, o item "Mercado" em Análises logo abaixo dos Indicadores, 25/11/2026; o /acompanhamento de antes leva a ele; os arquivos, o escopo e as chaves do navegador seguem "acompanhamento";
  também no celular, só de ler): o painel do
  MERCADO das suas ações no grid da Visão geral (`GridPersonalizavel`, escopo `acompanhamento_v1`). A LISTA = os ativos do
  cadastro (entram sozinhos) + os que você só ACOMPANHA — `rv_acompanhamento` (MIGRATION 037), por ticker e mercado: a ação
  de fora (nome e tipo da busca do Yahoo) ou o ativo da carteira ESCONDIDO (`aparece = false`; sem linha, aparece). O ✎ abre
  `components/acompanhamento/ModalAcompanhar.jsx` (Da carteira: o interruptor "Aparece", que só esconde da tela | Só
  acompanhando: procura pelo `CampoTicker`, a alça ordena, a lixeira tira; "Salvar alterações (N)" = `planoDoAcompanhamento`).
  EM TRÊS NÍVEIS (25/11/2026, a opção B do mockup "O que acompanhar · hierarquia", a pedido: "a mesma coisa das outras
  listas"): a faixa (Da carteira · Só acompanhando) › a CLASSE (Exterior · FIIs · Ações da B3, só as que têm algum) › os
  ativos, recolhendo animado (`acomp_fechadas`); o "Aparece" também na faixa e na classe (liga ou desliga todos; `misto` com
  alguns). ACOMPANHAR É A LINHA "+ Acompanhar uma ação" no fim de "Só acompanhando" (o campo do cabeçalho saiu): abre o
  `CampoTicker` na própria linha (Esc cancela) e a escolhida vai para a classe dela. O cabeçalho é o trilho dos cadastros
  (filtrar | Só os que aparecem | ⇕). A alça ordena só dentro da classe (`arrastoAgrupado`), e A ORDEM SÓ MUDA SE ARRASTAR
  (`reordenar` do `planoDoAcompanhamento`, testada: a lista agrupada pode sair noutra ordem que a gravada; o novo vai depois
  da maior).
  Sem a 037, a tela mostra a carteira inteira e o pop-up explica.
- OS PREÇOS AO VIVO: a função `cotacoes` ganhou a ação "ao_vivo" (o Yahoo, VÁRIOS de uma vez, SEM GRAVAR; as chaves "EUA:NVDA",
  "B3:PETR4", "IDX:IBOV|SPX|NDX|USDBRL|IFIX"; `range` 1d de 5 em 5 min, 5d, 1mo, 6mo, ytd, 1y; `desde` = só os pontos novos;
  `perfil` = o valor de mercado, Finnhub nos EUA e brapi na B3). `useAcompanhamento` lê ao abrir e A CADA MINUTO só com a aba
  à vista e algum pregão aberto (`pregaoAberto`: B3 10h–18h, NY 9h30–16h, + 15 min; uma chamada para todos: ~480 por dia de
  pregão com a tela aberta, ~2% das 500 mil do plano grátis); as séries do período valem 10 min; o valor de mercado, uma vez
  por sessão (em memória). A FUNÇÃO DE ANTES responde { atualizados } (cai no "atualizar as cotações"): a tela para de
  chamar e pede para publicá-la de novo.
- OS BLOCOS (`BlocosAcompanhamento.jsx`): os ÍNDICES — O `CartaoKpi compacto` DOS INDICADORES E DO PATRIMÔNIO (25/11/2026, a
  pedido: o ícone, a pílula, a curva do dia na base com a área, o hover que sobe e o balão com a hora; o `CartaoKpi` ganhou
  `base` — o fechamento anterior tracejado, a escala dos pontos e não do zero —, `tituloBalao` e `rodape`, a barra dos que
  sobem e caem no "os seus, na média") (a curva do dia e "os seus, na média" com quantos sobem e caem; antes
  da abertura de Nova York o S&P e o Nasdaq são do pregão de ontem, e o cartão diz "em 24/11" no lugar de "hoje" —
  `quandoDoPregao`), o MAPA DE
  CALOR (o treemap "squarified" de `lib/acompanhamento.js`, por classe — a área mínima de 12% —; a cor = o % do período, a
  mesma nos dois temas, NA ESCALA DO PERÍODO — `ESCALAS`: dia ±3%, semana ±6%, mês ±12%, ano e 12 meses ±30%, a legenda em
  terços; o tamanho = a RAIZ do valor de mercado | a sua posição | igual, `acomp_tamanho`; o balão com o preço e
  a curva; a LEGENDA clicável acende uma faixa; o ponto vazado = só acompanhando), as ALTAS E BAIXAS, O DIA DE CADA UM (as
  curvas pequenas, `acomp_dia_ordem`), o DESEMPENHO COMPARADO (em % do início: a média dos seus, o Ibovespa, o S&P 500 e até 6
  escolhidos — `acomp_comparar`, só os tickers —; a legenda acende e fixa; o balão do dia), os PRÓXIMOS EVENTOS (os
  `rv_eventos` da carteira; o resultado repetido pelo calendário que mudou de data sai — `eventosSemRepetir`; o ⤢ abre
  o AMPLIADO DOS RESULTADOS — 25/11/2026, a opção A do mockup "Resultados divulgados · ampliado", a pedido: "quero ter como
  avaliar": `components/acompanhamento/AmpliadoResultados.jsx`, o painel dos ampliados com as abas Divulgados | Próximos,
  12 / 24 meses / Tudo, a busca e o CSV. Por divulgação: o LPA esperado × o real e a SURPRESA (a barra para os dois lados e
  a pílula, verde bateu / laranja abaixo), a receita, COMO A AÇÃO REAGIU no pregão seguinte (antes da abertura, o fechamento
  do dia contra a véspera; depois do fechamento ou sem a hora, o do dia seguinte contra o do dia — `reacaoAoResultado`) e o
  "desde então" com a curvinha; o balão lê o caso ("bateu e a ação caiu: o mercado já esperava mais"). A faixa dos quatro
  números em cima (quantas bateram, a surpresa, a reação média, o próximo) saiu, a pedido. Clicar numa linha abre o
  gráfico POR CIMA e o ampliado fica aberto (26/11/2026, a pedido: fechar o gráfico volta à tabela). O trimestre de antes do app (`hora` 'periodo', a data do fim do trimestre) entra sem a reação. Contas em
  `resultadosDivulgados`/`resultadosQueVem` (lib/acompanhamento.js, testadas); os dados por
  `listarResultados` e `fechamentosDesde` (api/acompanhamento.js)) e a TABELA DE
  COTAÇÕES (desligada). Do TRADINGVIEW (`WidgetsTradingView.jsx`, grátis, com a marca; NO ESCURO a caixa de todos vai com
  `color-scheme: normal` — o `dark` herdado do <html> fazia o navegador pintar de branco o fundo das notícias, do calendário e da fita): o MAPA DO MERCADO (Ibovespa, S&P 500,
  Nasdaq 100; `acomp_mercado`) e, desligados, a fita, as notícias e o calendário econômico. O catálogo do grid aceita
  `desligado: true` (existe no Personalizar, começa fora). Clicar num ativo abre o `PainelAtivo`. A faixa: Lista · Mercado ·
  Período (dia, semana = 5 pregões, mês, no ano, 12 meses). Contas testadas em `test/acompanhamento.test.js`.
  O ✎ "O QUE ACOMPANHAR" MORA NA PÍLULA do 👁 ↻ Personalizar (25/11/2026, a pedido), à esquerda e separado por uma linha:
  `acoesNoTrilho` do `GridPersonalizavel` (o `antes` do `TrilhoAcoes`; só no cabeçalho, não no flutuante).

## Indicadores (06/11/2026, o mockup aprovado "Indicadores e importações", opção A)

- O MENU PELO ASSUNTO (05/12/2026, a opção A do mockup "Menu, Indicadores, números de hoje e o rodapé do extrato", a pedido:
  "Análises" misturava o seu patrimônio, as carteiras e o mercado): o grupo INVESTIMENTOS (Patrimônio · Renda fixa · Renda
  variável) e o grupo MERCADO (Indicadores · Ações — o /mercado de antes, renomeado), os dois no fim da barra
  (`lib/navegacao.js`; no celular, `SECOES_MOVEL`). A Visão geral fica onde está.
- `pages/Indicadores.jsx` (/indicadores, no grupo Mercado): o MERCADO, à parte do seu
  dinheiro. O grid da Visão geral (`GridPersonalizavel`, escopo `indicadores_v1`): os cinco números (Selic meta, CDI, IPCA
  de 12 meses, dólar e euro PTAX, com a variação no dia e em 12 meses), "Selic, IPCA e o juro real" (a Selic em degraus, o
  IPCA de 12 meses e a área entre os dois), "O que o mercado espera" (a Focus: IPCA, Selic e dólar do ano e dos dois
  seguintes), "Dólar e euro" (30 dias | 12 meses, lembrado em `indicadores_moeda`), "IPCA de cada mês" e "Sua carteira ×
  CDI × IPCA" (cada mês fechado do Patrimônio: o rendimento, o % do CDI e o juro real). No celular, os blocos em pilha.
- Os dados: `api/indicadores.js` — o SGS do Banco Central (432, 4389, 433, 13522, 1, 21619) e a Focus no Olinda, públicos e
  abertos ao navegador (CORS); cada parte que falha volta null e o bloco avisa. O BANCO CENTRAL FALHA ÀS VEZES NUMA SÉRIE
  SÓ (10/11/2026: o CDI e o IPCA de 12 meses "—" com as outras lidas): TODA SÉRIE DO SGS (aqui, o CDI de cada dia em
  `api/taxas.js` e o do mês em `api/cdi.js`) passa por `lerSgs` (`api/sgs.js`): quatro tentativas, CADA UMA COM OUTRA DATA
  FINAL (hoje, amanhã, …) — 24/11/2026: a API guardava para um endereço o "304" vazio e o repetia (até com `no-store`), e o
  mesmo pedido com outra data final dava 200; sem o CDI diário, a carteira ficava no valor de partida (o Nu Limite Garantido
  "rendia" zero mês a mês). Se ainda faltar uma parte, a tela relê a cada minuto, mantendo o que já tinha vindo. O DÓLAR E O EURO DE AGORA (10/11/2026, a pedido): a PTAX sai uma vez por dia (perto das 13h), então os cartões mostram o câmbio COMERCIAL AO VIVO da AwesomeAPI (`cotacaoAgora`, pública, sem chave; relida a cada minuto com a aba à vista, ao voltar a ela e no ↻, no mínimo 20 s entre leituras), com a hora e o % do dia; a PTAX segue no histórico e o ao vivo entra como o ponto de hoje (`comAgora`, `lerCotacaoAgora`); falhou, o cartão volta à PTAX. A Selic meta vem com datas futuras (vale até a
  próxima reunião): corta-se em hoje. As contas em `lib/indicadores.js` (testada). Os gráficos em
  `components/indicadores/GraficosIndicadores.jsx` (`GraficoLinhas`, `ColunasMes`: SVG na largura MEDIDA, o balão do app).
- NO JEITO DO APP (05/12/2026, o mesmo mockup, a pedido: os gráficos "destoavam do resto do app"): a LEGENDA É CONTROLE em
  todo bloco (`LegendaSeries` + `useDestaqueSeries`: o hover acende, o clique fixa; os gráficos recebem `opSerie`), A LINHA
  SOB O CURSOR no `GraficoLinhas` (a Selic e o IPCA, o dólar e o euro; 05/12/2026, a pedido: a mais perto dele na vertical,
  até 18px, engrossa e as outras, a área e a faixa da meta vão a 40%; longe de todas, nada esmaece), o hover
  das colunas deixa as outras a 40%, e no canto de cada bloco SÓ O ⤢ (solto, ao lado do seletor; o pop-up com o mesmo bloco; SEM CSV nos gráficos, a
  pedido; `CaixaIcones`/`BotaoIcone` exportados de `BlocosPatrimonio.jsx`). A SELIC com o período 2 · 5 · 10 anos
  (`indicadores_selic_periodo`; o SGS diário aceita até 10 anos) e a FAIXA DA META DE INFLAÇÃO em degraus por ano
  (`metaDeInflacao`/`faixaDaMeta`: 4,5 ± 2 até 2016 … 3 ± 1,5 desde 2024); as MOEDAS com 30 dias · 12 meses · 5 anos e "Em
  R$ | Variação %" (`indicadores_moeda_modo`: o % desde o início do período); o IPCA com o NÚMERO EM CADA COLUNA (com 20px
  ou mais), a tracejada da MÉDIA DO ANO e o acumulado do ano e de 12 meses no subtítulo (`ipcaDoAno`); a FOCUS dos últimos ~90
  dias (o filtro `Data ge` no Olinda) com a seta do que mudou contra a pesquisa de 4 SEMANAS ANTES (verde = melhor para quem
  investe: a Selic subindo, o IPCA e o dólar caindo) e o balão com hoje, 4 e 12 semanas antes (`focusComHistorico`); a CARTEIRA
  em gráfico (`ColunasCarteira`: a carteira violeta e o CDI cinza lado a lado, o IPCA do mês em linha, o % do CDI embaixo
  de cada mês) | tabela (`indicadores_carteira_vista`), e o subtítulo com os 12 meses (`carteiraNoPeriodo`).
- OS NÚMEROS DE HOJE ESCOLHIDOS PELA PESSOA (05/12/2026), NUMA GRADE LIVRE EDITADA NA PRÓPRIA TELA (05/12/2026, a opção B do
  mockup "Indicadores · os números de hoje, outras ideias", a pedido: "mais liberdade para alterar o layout"; o pop-up
  `ModalNumerosHoje` SAIU): o bloco é uma grade de até 6 VAGAS (`vagasNaLargura`, pela largura medida; no celular 2); cada
  número ocupa 1 a 3 vagas e 1 ou 2 linhas e tem o SEU desenho — CURVA (o `CartaoKpi compacto` com `esticar`: ocupa a vaga e
  a curva cresce com a altura), COMPACTO (o número e a variação) ou NÚMERO (só ele, grande). A posição é `posicionar` (lib,
  testada): o jeito do CSS grid SEM `dense` — cada um no 1º lugar depois do anterior, o buraco que ficou para trás não se
  preenche, então a ordem da tela é a da lista. AS PORTAS: o "✎ Personalizar os números" no HOVER do bloco (no canto de cima,
  fora dos cartões), o "+ Acrescentar" no hover quando há um buraco na última linha (abre já com a gaveta), o ✎ na pílula do
  👁 ↻ Personalizar (`acoesNoTrilho`) e o "✎ Personalizar os números" embaixo do cartão do bloco no PERSONALIZAR
  (`configurar` no catálogo + `onConfigurar` do `GridPersonalizavel`/`PersonalizarModal`; o modal também ganhou os nomes
  das áreas `ind_*` e `ac_*`). EDITANDO (`NumerosHoje` com `edicao`, um rascunho na página até "Concluir", que guarda, ou
  "Cancelar"; "Voltar ao padrão" = os cinco de antes com a Selic em 2 vagas): a barra "Editando os números de hoje", a grade
  tracejada, o CARTÃO ARRASTA (HTML5: solto na metade esquerda ou direita de outro, entra antes ou depois — a barrinha mostra
  onde; `moverNumero`, testada), o CANTO ESTICA (a largura e a altura em vagas pelo tamanho medido no começo do gesto), o
  CLIQUE abre o AJUSTE (um balão portado embaixo do cartão: Tirar, desenho, curva 30 dias · 12 meses — o que sai por mês só
  tem 12 —, variação, largura, altura e "← Antes / Depois →", o caminho do teclado) e o "+ Acrescentar" abre a GAVETA à direita
  (`LARGURA_GAVETA` 340px, fixa): a busca em todos, UMA ABA POR GRUPO (a lista nunca fica cortada), cada linha com o VALOR e
  a CURVINHA de hoje (editando, a página lê o catálogo inteiro); clicar acrescenta no fim, arrastar põe antes ou depois de um
  cartão. Com a gaveta aberta o miolo do bloco ganha o `paddingRight` dela (as vagas são as mesmas, mais estreitas). O
  CATÁLOGO: Juros (Selic, CDI, poupança, TR), Inflação (IPCA 12 meses e do mês, IGP-M e INPC de 12 meses), Moedas (dólar,
  euro, libra, franco suíço, dólar canadense, iene, peso argentino), Cripto (bitcoin, ethereum), Bolsa (Ibovespa, IFIX, S&P
  500, Nasdaq); a VARIAÇÃO da taxa e da inflação em PONTOS PERCENTUAIS em 12 meses (a pílula "▲ 0,25 p.p.", o `sufixo` da
  `Variacao`). Guardado em `indicadores_numeros` ({ ids, opcoes: { id: { curva, variacao, desenho, w, h } } }, nenhum
  valor); a escolha do jeito de antes (`layout` para todos) é lida com 'compactos' e 'fita' — e a curva "nenhuma" — virando o
  desenho compacto. As contas em `lib/numerosHoje.js` (testada: `lerEscolha`, `opcaoDe`, `posicionar`, `moverNumero`,
  `vagasNaLargura`, `fontesDe` = o que ler, `acumulado12`, `recortar`, `montarNumero`). Os dados, só os
  escolhidos: o SGS 195 (a poupança, um ponto por mês), 7811 (TR), 189 e 188 (IGP-M e INPC do mês → 12 meses) em
  `seriesExtras`; as moedas ao vivo de uma vez (`cotacoesAgora`, `lerCotacoes`) e o histórico de ~360 dias da AwesomeAPI
  (`historicoMoeda`, uma vez por sessão; a variação em 12 meses usa o 1º ponto se começar até 20 dias depois); a bolsa pela
  função `cotacoes` (a ação "ao_vivo" de 12 meses, `indicesDaBolsa`; pede o login; relida a cada 5 minutos).
- A TAXA DO TESOURO IPCA+ de hoje ficou DE FORA (opção A): o CSV do Tesouro Transparente só abre para o site deles e o JSON
  antigo do Tesouro Direto saiu do ar (410). Trazer pediria um servidor (uma função no Supabase).

## Gastos fixos (fase 5)

- `recorrencias` geram, a cada mês vigente (ativa, entre `inicio` e `fim`), uma SUGESTÃO; o lançamento só existe
  quando a pessoa clica em "Lançar" (origem `fixo`, `recorrencia_id`). Valor sugerido = o do último lançamento da
  recorrência antes do mês; sem histórico, o `valor_padrao_centavos`. Lógica pura em `lib/fixos.js` (testada).
- Índice único `(recorrencia_id, competencia)` (migration 004): o banco recusa o fixo lançado duas vezes no mês.
- Excluir a recorrência mantém os lançamentos (FK `set null`); editar um lançamento de fixo mantém o `recorrencia_id`.
- A TELA é a matriz fixo × mês do ano (opção B, `components/planilha/MatrizFixos.jsx`, células de `matrizDoAno`):
  lançado · a lançar (sugerido em cinza, fundo âmbar) · futuro · fora da vigência (hachurado). Digitar + Enter lança
  (ou corrige o lançado), Ctrl+Enter lança os pendentes da seleção, Delete exclui, Ctrl+V cola do Excel, Ctrl+Z/Y.
  O cadastro continua no modal (clique no nome, Shift+F2 ou botão direito). Legenda no jeito da do DRE: as marcas
  acima da grade são clicáveis (destacam aquele tipo de célula) e o botão "Legenda" explica tudo.
  AGRUPADA PELA CATEGORIA (23/11/2026, a opção A do mockup "Gastos fixos agrupados", a pedido: "mais similar à de baixo"):
  `agruparMatriz` (lib/fixos.js, testada) põe as linhas em blocos pelo GRUPO da categoria de cada fixo, na ordem das
  Categorias (`ordemDosGrupos`; o sem categoria no fim), e a página agrupa ANTES das pendências e da grade (os `r` de
  todas são os da ordem nova). A grade desenha uma FAIXA antes de cada grupo (a barra da cor, o lançado do grupo em cada
  mês, a média = a soma das médias; o balão lista os fixos do mês) que NÃO É LINHA DA PLANILHA: as setas e o arrastar a
  pulam, clicar nela seleciona os fixos do grupo. O nome do fixo em duas linhas ("dia 1 · Condomínio"), 38px, como na
  tabela das categorias fixas.
- O QUE FALTA LANÇAR (28/10/2026, opções A + B): conta os pendentes de TODOS os meses até hoje (`pendentesPorMes`).
  (A) "Lançar N ▾" no cabeçalho = o `MenuFixos` (de `AvisoAgora.jsx`, o mesmo do aviso da Visão geral) por mês,
  com "Lançar" e "Não teve" em cada fixo, "Lançar os N" e "Ver na grade". (B) A linha "A lançar" da grade, com um
  ponto âmbar no título do mês; clicar seleciona o mês e a barra de baixo vira a de ação ("Lançar os N · R$" e
  "Não teve", botões da MESMA caixa). As ações moram na grade (`MatrizFixos` com `ref`: `lancar`, `pular`,
  `selecionar`), com o mesmo desfazer. LANÇAR VÁRIOS PEDE CONFIRMAÇÃO com a lista (barra, Ctrl+Enter, menu, "Lançar
  os N"); o "Lançar" de um fixo no menu não pede (a linha já mostra o valor).
- "NÃO TEVE" = tabela `fixos_pulados` (migration 006, recorrência + mês, única): a célula fica hachurada e sai das
  pendências (`matrizDoAno`/`situacaoDoMes` recebem `pulados`). Delete no mês desfaz; lançar um valor nele apaga a
  marca; Ctrl+Z vale. Antes da migration, `listarPulados` devolve null e o "Não teve" só explica o que falta.
- O CABEÇALHO É O DO DRE do Gestor (28/10/2026, opção A do mockup dos botões): os ícones numa caixa só, com o
  nome no tooltip — ✎ o CADASTRO e ▾ "Mais ações" (exportar o ano em CSV; criar um fixo é no cadastro) — e o gesto do dia a
  dia como botão de destaque, "Lançar N ▾" (âmbar). O cadastro NÃO é uma vista da planilha: é um POP-UP
  (`components/ModalCadastroFixos.jsx`), uma tabela de FORMULÁRIO (cada célula é um campo; categoria pelo
  `SeletorCategoria`, vigência pelo `CampoMes`) com todos os fixos. Muda-se em vários, acrescenta,
  marca para excluir, e "Salvar alterações (N)" grava só a diferença de cada um (`atualizarRecorrencia`); fechar
  com mudança pede para descartar. Ao lado do padrão, "≠ último lançado" (clicar o usa). Mudar o padrão não mexe
  no que já foi lançado. A ORDEM (29/10/2026): a alça ⠿ arrasta a linha (`lib/useListaArrastavel.js`, copiado do
  Gestor; o fantasma de um `<tr>` vai dentro de uma tabela) e grava em `recorrencias.ordem` (migration 008) junto
  com as outras alterações; a grade e os menus de lançar seguem essa ordem. Sem a coluna, a alça fica apagada.
- A CATEGORIA QUE É GASTO FIXO (16/11/2026, o mockup "Fixos por categoria", as recomendadas; migration 033,
  `categorias.gasto_fixo`): para o que se paga todo mês ou todo ano mas não se lança à mão — vem na fatura (o Streaming,
  o seguro parcelado) ou no boleto (o IPTU, o IPVA em 3 cotas, o licenciamento). MARCAR: a chave "Gasto fixo" no cadastro das
  Categorias (a do grupo marca todas; pela metade com só algumas — o `misto` do `Toggle`) e o "Escolher categorias" da
  tabela nova (`ModalEscolherFixas`); ao lado, o "como vem" pelo histórico (`comoVemDoResumo`). NOS GASTOS FIXOS, embaixo
  da grade, a tabela "CATEGORIAS FIXAS" (`components/planilha/TabelaCategoriasFixas.jsx`, as larguras da `MatrizFixos`):
  agrupada como nas Categorias, NÃO SE LANÇA — cada célula é o que caiu na categoria (o ponto da origem), a parcela que já
  está numa fatura (hachurada) e, de hoje em diante, o PREVISTO que falta (tracejado; o mês em andamento: o real e "+falta"
  embaixo); o balão diz as compras, clicar abre o mês nos Lançamentos com a categoria. Segue o ano, a busca e a categoria
  da faixa, e o VALOR | VARIAÇÃO % da tela (`modo`, 18/11/2026: só a grade de cima trocava; na variação, o % sobre o que
  caiu no mês anterior, sem o previsto). A MÉDIA DO CUSTO FIXO (18/11/2026, a opção B do mockup "Média do custo fixo"):
  a última coluna da tabela é a MÉDIA (o "No ano" foi para o balão) — a 'mensal' pelos meses FECHADOS do ano com gasto,
  a anual ou de alguns meses pelo ano inteiro (com o previsto) ÷ 12, o quanto separar por mês (`mediaDaCategoria`, a
  regra curta embaixo do número: "10 meses", "ano ÷ 12", "previsto"); o grupo e o Total somam as médias. O "Total lançado"
  da grade de cima ganha a soma das médias dos fixos. Embaixo das duas, a faixa "CUSTO FIXO TOTAL"
  (`components/planilha/CustoFixoTotal.jsx`, `custoFixoDoAno`, testada): fixos à mão + categorias + o total, mês a mês (o
  conhecido e, de hoje em diante, "+o que falta": o sugerido dos fixos não lançados, sem o "não teve", e o previsto das
  categorias) e a média = a soma das duas médias; segue os filtros e o Valor | Variação %. POR GRUPO (23/11/2026, a opção
  B do mockup "Custo fixo por grupo", a pedido: "aparecer o somatório das categorias"): uma linha por GRUPO da categoria
  (os fixos à mão + as categorias fixas dele — `grupos` de `custoFixoDoAno`, que recebe `categorias` para a ordem; testada:
  os grupos fecham com o total), com a barra da cor e quanto ele pesa na média ("43%"); a seta abre "Fixos à mão" e
  "Categorias fixas" (só as que ele tem), ⇕ abre ou recolhe todos (lembrado em `custo_fixo_abertos`, só os ids), ANIMADO
  com o `useLinhasAnimadas` (30/11/2026, a pedido; o Total com `data-segue` desliza junto); o
  "Custo fixo total" embaixo. A CATEGORIA PARCELADA (19/11/2026,
  a opção B do mockup "Parcelamento da categoria fixa"; migration 034: `fixo_parcelas`, `fixo_inicio`, `fixo_renova`): o
  seguro em 8 parcelas, pelo histórico, parecia "todo mês" e o previsto seguia para sempre. CLICAR NO NOME da categoria na
  tabela (também o botão direito e o Shift+F2 no nome) abre o POP-UP DELA, `components/planilha/ModalCategoriaFixa.jsx`
  (19/11/2026, a opção B do mockup "Categoria fixa · pop-up", a pedido: o balão laranja preso ao nome destoava — agora é o
  `Modal` com os campos, a caixa de marcar e os botões do "Editar gasto fixo", sem laranja; o NOME é o dos fixos de cima:
  o ponto do grupo, o sublinhado cinza e o lápis no hover): os ÚLTIMOS 12 MESES (`ultimos12Meses`, testada: a parcela que
  caiu acende na cor do grupo, a que vem tracejada, a parcela sem gasto e o gasto fora delas à parte — segue o rascunho),
  Pelo histórico | Parcelado em N vezes a partir de um mês, "renova todo ano" (só até 12) e, no pé, "Tirar dos gastos
  fixos" (`marcarGastoFixo`, com confirmação); a sugestão é a última sequência de meses seguidos com gasto
  (`sugestaoDeParcelamento`). LER A POSIÇÃO DO CLIQUE FORA DO UPDATER do `setState`: o `currentTarget` vira null depois do
  evento e, na versão publicada, o updater rodava depois (a tela quebrava ao clicar no nome — 19/11/2026).
  Parcelada (`perfil.tipo` 'parcelado', `parcelaDoMes`, `cicloAtual`): o previsto só nos meses das parcelas, a PARCELA é a
  média das últimas N que caíram, a célula diz "3/8", a média é a parcela ("parcela de 8×"), e o "como vem" "8× · mar a
  out · renova". Vale também na Visão geral (`categoriasFixasDoMes`) e no "como vem" dos cadastros. Sem a 034, o nome não
  abre nada. NOS LANÇAMENTOS NADA MUDA: o previsto nunca é lançamento. O PREVISTO (`lib/categoriasFixas.js`, testada):
  pelos 12 meses fechados (desde o 1º com gasto), a que vem em todo mês (com 6 ou mais, pode faltar um) é 'mensal' = a
  média dos últimos 6; o resto é 'sazonal' = o mesmo mês do ano anterior já fechado (até 2 anos). De hoje em diante a
  célula é o MAIOR entre o previsto e o real + as parcelas. OS FIXOS À MÃO (origem 'fixo') ficam fora dessas contas (estão
  na grade de cima). Na VISÃO GERAL: o "Já comprometido" ganha a faixa "Categorias fixas" (`COR_CATS_FIXAS`, o laranja
  dos fixos a 45%) SEM a parte delas que já está nas parcelas, e o "Custo fixo" soma as categorias COM as parcelas delas
  (o histórico também) — `categoriasFixasDoMes` sobre a `resumo_mensal` (`linhasDoResumo`); a `parcelas_futuras` agora
  é lida com o `categoria_id`. Sem a 033, a chave fica apagada e a tabela pede a migration. No celular, ainda não.
- O resumo no topo dos Lançamentos (`components/graficos/CartoesResumo.jsx`, opção C com as setas): cartões com a
  curva dos últimos 6 meses (da `resumo_mensal`; o mês da tela vem da grade); clicar filtra o tipo.

## Visão geral (a tela inicial, 27/10/2026)

- Substituiu o "Resumo do mês": é o Dashboard da planilha (segmentações ANO e MÊS) no estilo do Gestor.
  Filtros: o PERÍODO, tipo, origem, categoria e "Comparar: ano anterior". O PERÍODO (06/11/2026, opção B do mockup
  "O filtro de período"; o mesmo das Categorias) é o `SegPeriodoFiltro` (`components/filtros/`), no lugar do Ano + Meses
  de antes: os TIPOS numa coluna à esquerda (mês · trimestre · semestre · acumulado · ano · 12 meses, com o que cada um
  faz), o ano (Ctrl+clique soma mais um) e a grade do tipo; meses sem lançamento apagados; rodapé com o período em
  palavras e "O ano todo" (o padrão). No "Mês", clique = um, Shift = intervalo, Ctrl = vários; os 12 meses terminam no
  mês escolhido e atravessam o ano. Contas em `lib/periodoFiltro.js` (`per` = { modo, anos, meses, tri, sem, ate } →
  `compsDoPeriodo`, `textoDoPeriodo`; testadas). A folha do celular ainda escolhe ano + meses (`periodoDeAnosMeses`). Contas puras em `lib/visaoGeral.js` (testadas), sobre a `resumo_mensal`; média divide
  pelos meses COM dado.
- O AVISO "AGORA" (28/10/2026, opção A) é a linha do widget Alertas do Dashboard do Gestor
  (`components/dashboard/AvisoAgora.jsx`), no TOPO: pílulas no tom do que pedem — âmbar = fixos a lançar (do ano
  até hoje, com o menu de lá: por mês, "Lançar" em cada um), vermelho = a revisar, cinza = parcelas do mês que vem.
  Sempre do mês atual, sem os filtros. Escopo `visao_v3` (hoje `visao_v4`): a disposição salva em `visao_v2` é lida uma vez
  com o aviso subindo ao topo (`aoTopo` no `ESCOPO_ANTIGO`).
- Gráficos em `components/graficos/GraficosVisao.jsx` + `LegendaSeries.jsx` (legenda-controle do Gestor):
  colunas entradas × gastos com saldo e o ano anterior tracejado, rosca por origem (clique filtra), barras por
  grupo que abrem nas categorias, e a tabela grupo × mês (recolhe com `useLinhasAnimadas`). Clicar num mês abre
  os Lançamentos dele.
- O GRUPO × MÊS (02/11/2026, opção A do mockup) mora em `components/graficos/TabelaGrupoMes.jsx`: o HOVER É A CRUZ
  (a célula com contorno, a linha e a coluna dela acesas — `.gm-acesa`, um véu por tema como CAMADA sobre o fundo da
  intensidade, que por isso vai em `backgroundColor`) e o `BalaoGrafico` em toda célula, também nos totais (coluna
  Total = o grupo no período; linha Total = os maiores grupos do mês). Cabeçalho preso. Ícones do DRE no canto: ⇕
  expandir/recolher tudo, ⬇ CSV, ⤢ o AMPLIADO (o painel de 1280px/90vh, tela cheia, busca e "Valores | % do mês").
  `gruposPorMes` também dá `qtdMeses` (os lançamentos de cada mês, para o balão). ABRIR/RECOLHER SEM TRANCO
  (04/11/2026): a linha do Total tem `data-segue` (o `useLinhasAnimadas` a desliza junto com as de baixo; antes pulava
  inteira no 1º quadro ao abrir e no último ao recolher) e a coluna do nome tem LARGURA FIXA (236px: cabe o grupo e a
  categoria — pelo conteúdo, abrir um grupo alargava a coluna e todas as outras andavam 24px).
- O OLHO DE OCULTAR VALORES (04/11/2026, COPIADO do Gestor, o das telas do celular de lá): no trilho do cabeçalho
  (e no flutuante), antes do ↻ — `onOcultar`/`oculto` do `GridPersonalizavel`, `IconOlho` em `icons.jsx`. Fechado,
  todo valor em reais, percentual e número com casas vira "•••" NO QUE A TELA DESENHA (`useMascararValores` em
  `lib/ocultarValores.js`: um `MutationObserver` no body pega também balões e ampliados); contagens, anos e meses
  ficam. Lembrado em `visao_ocultar`. Para MOSTRAR, os blocos remontam (`versao` no `key` do `renderWidget`). O
  olho PISCA ao alternar (`.icone-pisca` no index.css, `animarIcone`) — o `className` do botão não pode mudar com o
  estado (a cor vai por `aria-pressed:`), senão o React leva a classe da animação embora.
- O "SOBROU" do Saldo do mês tem cor própria, violeta (`--serie-sobrou`, 02/11/2026): era o verde das entradas.
- TRÊS BLOCOS NOVOS (03/11/2026, opções A, C e D do mockup "Visão geral · novos gráficos"; escopo do grid `visao_v5`:
  quem tinha a disposição salva os ganha no lugar e ligados — `abaixoDe`/`aoLadoDe`/`emSeguida` no `ESCOPO_ANTIGO`):
  · GASTOS POR ORIGEM, MÊS A MÊS (`vg_origem_mes`, `OrigemPorMes`): colunas empilhadas cartão / fixos / avulsos (as cores
    da rosca, 2px entre as partes), o total em cima, logo abaixo do Saldo e com a mesma calha (cada mês embaixo do
    seu). FIXAR uma origem na legenda desenha só as fixadas NA ESCALA DELAS (os fixos somem perto do cartão).
  · JÁ COMPROMETIDO (`vg_comprometido`, `JaComprometido`, em BARRAS DEITADAS a pedido; contas em `jaComprometido`,
    testada): do mês atual até a última parcela (6 a 12 meses), fixos (o lançado; senão a MÉDIA MÓVEL dos últimos 6
    lançamentos do fixo até hoje — `mediaMovelDosFixos`, `JANELA_FIXOS`, 05/11/2026, a pedido: antes era o último lançado,
    e a luz de um mês valia o ano inteiro; sem lançamento, o padrão; "não teve" fora; o sugerido de LANÇAR não muda) +
    parcelas que vêm (hachuradas); a tracejada é a média dos gastos dos 12 meses fechados (sem os filtros, como o Agora).
  · FORA DO NORMAL (`vg_fora`, `ForaDoNormal`; `foraDoNormal`, testada): o último mês fechado do período contra a média
    de cada categoria nos 12 meses antes (a regra do `mediaDaCategoria`), em duas colunas, acima e abaixo; só a
    diferença de R$ 100 e 20% ou mais.
- A TELA É UM GRID PERSONALIZÁVEL copiado do Dashboard Comercial do Gestor (`components/dashboard/GridPersonalizavel.jsx`,
  react-grid-layout 2.2.3 exato): arrastar, redimensionar, minimizar, ligar/desligar blocos, separadores, disposição
  compacta. Diferenças da cópia: grava no NAVEGADOR (um `api` falso sobre `lsGet`/`lsSet` com as rotas de lá como
  chave), cabeçalho = `CabecalhoPagina`, "Atualizar" = `onAtualizar`, e o pedido de altura a mais (`onFalta`) só vai
  uma vez por valor — no 2.2.3 a altura nova nem sempre chega ao desenho e o pedido repetido virava laço. Por isso
  os blocos ROLAM POR DENTRO (`.card` com `overflow-hidden` e o miolo `min-h-0 flex-1 overflow-auto`). Bloco de
  altura medida: `.card` por fora e `CardAutoAltura` no miolo, na altura natural (nunca medir o card esticado).
- A LINHA DA GRADE é metade da do Gestor (22px + 16 de vão = 38; item de h linhas = `38h − 16`), para mover e
  redimensionar em passos menores. Escopo `visao_v2`: a disposição salva no escopo antigo (`visao`) é lida uma vez
  com `y`/`h` dobrados (`ESCOPO_ANTIGO` no topo do grid).
- MÉDIAS POR MÊS (toda tela): só os meses em que o valor aparece (mês sem entrada cadastrada não é "entrada zero")
  e sem o mês em andamento quando há outros — `mediaPorMes`/`mesesDaMedia` em `lib/visaoGeral.js` (testadas).
  GASTO FIXO (02/11/2026): a categoria que é sobretudo fixo (metade ou mais do valor de origem `fixo`) só divide A
  PARTIR DO 1º MÊS em que aparece no período (`mediaDaCategoria`; o condomínio de quem se mudou em junho não divide
  desde janeiro); o EVENTUAL segue dividido por todos os meses do período (a festa de um mês pesa no ano). A média do
  GRUPO = a soma das médias das categorias (fecha com o Total). Vale no Gastos por grupo, na tabela grupo × mês e na
  tela Categorias (`usoCategorias`); onde a média começou depois, um RELÓGIO depois do número (`MarcaDesde`,
  04/11/2026, opção A do mockup — o "desde mmm/aa" escrito empurrava só aquelas linhas e desalinhava a coluna): toda
  linha, o cabeçalho e o Total reservam o mesmo espaço de 16px; o "desde" fica no hover e no balão, e a legenda diz
  "◷ média desde o 1º mês (gasto fixo)".
- Gastos por origem = rosca com UMA COR POR ORIGEM (`--origem-cartao/-fixo/-manual` no index.css — azul, laranja e,
  desde 02/11/2026, CINZA nos avulsos: o violeta se confundia com o "Sobrou" do Saldo do mês ao lado — validadas nos
  dois temas) e o centro que conta a fatia sob o cursor. CADA FATIA É UM ARCO PREENCHIDO (`arcoDaRosca`, 05/12/2026, a
  pedido: a borda "não parecia nítida"), não um círculo com `stroke-dasharray` — o traço tracejado o Chrome serrilha em
  escala fracionária; o `d` vai também no style para o arco engrossar animado no hover. Ela MEDE a caixa e escolhe o arranjo que cabe (rosca ao
  lado ou em cima; legenda completa ou de uma linha — `arranjoRosca`): o bloco não rola. DENTRO DE "CARTÃO (FATURAS)"
  (03/11/2026, a pedido) a fatia de cada cartão: o arco em tons da cor do cartão e uma linha por cartão na legenda
  ("65%" = do cartão; o centro dá o % do total) — `partes` do item, de `porCartao` (`resumoPeriodo`), que sai do
  `cartao_id` da `resumo_mensal` (migration 010; sem ela a leitura cai para a antiga e a rosca não divide). Gastos por grupo = barras na cor do grupo + curva dos meses
  + variação contra o ano anterior (só aparece com dado no mesmo período do ano anterior). As duas são a opção A dos
  mockups; a pílula de variação mora em `components/graficos/Variacao.jsx`. O AMPLIADO do Gastos por grupo
  (29/10/2026, opção A) é o painel do Entradas × gastos (1280px/90vh, tela cheia, CSV): `AmpliadoGrupos.jsx`, nome
  até 320px (em "Categorias", o grupo em cinza depois, encolhendo primeiro), linha de 30px, cabeçalho das colunas
  (com média/mês), busca e o Total preso embaixo. No bloco, o valor tem largura FIXA (com `auto`, cada linha media
  o seu número e as barras terminavam em pontos diferentes).
- Indicadores = `CartaoKpi compacto` (o mesmo cartão do resumo dos Lançamentos): Entradas, Gastos, Saldo, Mês mais caro e
  O QUE A RENDA JÁ TEM COMPROMETIDO (09/11/2026, a opção A do mockup "Comprometido na Visão geral"; o "Lançamentos" saiu, a
  pedido; `components/graficos/CartoesComprometido.jsx`; sem os filtros; também no celular, 2 × 3):
  · CUSTO FIXO — o próximo mês pela régua do "Já comprometido" (a média móvel de cada fixo; `fixosDoMes`), "N fixos · N% da
    renda", o mês de hoje no balão do cartão e a curva do que os fixos custaram nos 12 meses fechados (`custoFixo`); clicar
    abre os Gastos fixos.
  · PARCELAS QUE VÊM — as parcelas de cartão que ainda vão cair nas faturas (`parcelas_futuras`, a conta das hachuradas em
    Cartões), "N% de um mês de renda" e até quando; a curva desce mês a mês, o balão por cartão (`parcelasComprometidas`);
    clicar abre os Cartões. Ficou SÓ AQUI (no Patrimônio, a pedido, não: não é da carteira).
  A RENDA MÉDIA dos dois = as entradas dos 12 meses fechados ÷ os meses com entrada (`rendaMedia`). Tudo em lib/visaoGeral.js,
  testado. As MINIATURAS do "Personalizar" (`MiniaturaWidget`) seguem o tema (`varCor`; um `#fff` fixo
  deixava as sem desenho brancas no escuro) e todo bloco tem a sua. "Entradas × gastos" tem 3 formas
  (colunas, linhas, acumulado), escolhidas no próprio bloco. O cartão do Saldo também mostra a média por mês
  (todo mês com lançamento entra, mesmo negativo).
- O SALDO TEM BLOCO PRÓPRIO, "Saldo do mês" (`vg_saldo`, 29/10/2026, opção A do mockup): a forma "Saldo"
  saiu das colunas, mas a LINHA BRANCA DO SALDO FICA nelas e em "Linhas" (voltou a pedido: ajuda a ler; ponto
  vermelho no mês que faltou). `SaldoDoMes` em `GraficosVisao.jsx`: barras divergentes (sobrou para cima, faltou para
  baixo) com o número e a linha do ACUMULADO no período (os quatro números de cima saíram: o cartão do Saldo já os diz).
  O RÓTULO DO FIM DA LINHA ("R$ X no período", 05/12/2026): com o último ponto na metade direita ele vai À ESQUERDA do ponto
  (por cima se a linha chega subindo, por baixo se descendo) — à direita, no último mês, passava da borda e era cortado. Fica
  logo abaixo das colunas, da mesma largura e com a mesma calha (cada mês embaixo do seu). Escopo do grid
  `visao_v4`: quem tinha a disposição salva ganha o bloco abaixo do "Entradas × gastos" (`abaixoDe`) e ligado
  (`ligarDepoisDe`, o `configurar` do `ESCOPO_ANTIGO` — sem ele, a lista salva o deixaria desligado).
- "ENTRADAS × GASTOS" = O "ORÇADO × CONFIRMADO ANUAL" DO GESTOR (28/10/2026, opção A; só as cores são daqui): card
  `p-5`, título 13px + período em cinza, eixo à ESQUERDA (`GradeEsq`, calha `CALHA_ESQ` 56px), legenda EMBAIXO com a
  linha que a separa (`LegendaSeries` com `borda`), hover = guia tracejada + meses a 40% + ponto no saldo. Colunas
  SOBREPOSTAS: entradas larga, gastos estreita na frente (recuo 23%), CADA BARRA COM O SEU NÚMERO sem a unidade
  (o da barra mais alta sobe quando tocaria o outro — `posRotulo`).
- O RENDIMENTO NAS ENTRADAS (23/11/2026, o mockup "O rendimento nas entradas", as recomendadas): o que a RENDA FIXA rendeu
  no mês (o `rendeu` do `mesAMes`, pelo `useCarteira` — o mesmo do Patrimônio) + os PROVENTOS recebidos (`listarProventos`
  em api/rendaVariavel.js: só os ativos e as operações de provento; o anunciado, de data futura, fora; a valorização da
  renda variável NÃO entra) — `rendimentoPorMes` em lib/visaoGeral.js, testada. Nas COLUNAS, empilhado em cima das
  entradas no verde claro (`--serie-rendimento`, um tom por tema) e o número de cima é entradas + rendimento; nas LINHAS e
  no ACUMULADO, a tracejada "Com o rendimento" (`--serie-rendimento-linha`; no acumulado, a faixa entre ela e as entradas)
  e o "+ rendimento" no fim da linha. O balão separa (renda fixa e proventos quando há os dois) e diz que o SALDO É
  ENTRADAS − GASTOS: o rendimento fica no investimento e não muda o saldo, o "Saldo do mês" nem o cartão Entradas. O
  ampliado ganha a coluna Rendimento (tabela e CSV). Só aparece sem filtro de origem ou categoria e sem "só gastos"; sem
  investimento, nada muda.
- AS LINHAS E O ACUMULADO COM NÚMERO (05/11/2026, opção D do mockup "Entradas × gastos em linhas": a A com o final da
  B; `LinhasEntradasGastos`): cada mês com o seu número (a régua das colunas, sem a unidade; a série de cima acima do
  ponto, a de baixo abaixo; até `rotulosAte` meses), cada linha TERMINA com o nome e o valor do último mês fechado
  numa calha à direita (`CALHA_DIR` 104px, a `direita` do `GradeEsq` e da `ReguaMeses`; rótulos empilhados com
  `FOLGA_FIM`), e no acumulado a CHAVE entre as curvas: "sobrou R$ X · N%". O MÊS EM ANDAMENTO (o de hoje) vai
  tracejado com o ponto vazio. Abaixo de 520px medidos, sem os números nem a calha. "UM ANO ANTES" SÓ COM DADO: sem o
  ano anterior no app, `anterior` é null (a série e a legenda somem, também nas colunas). Com a calha, os meses das
  Linhas não ficam mais exatamente sobre os do Saldo do mês (as colunas continuam alinhadas).
- A AMPLIAÇÃO substituiu a tela "Evolução mensal" (removida): `components/graficos/AmpliadoEntradasGastos.jsx`, o
  painel do Gestor (1280px/90vh, tela cheia 96vw/94vh), a tabela com todas as colunas (cartão, fixos, avulsos,
  acumulado, um ano antes, variação) + Total, CSV, e "Período da tela | Todo o histórico" (`compsDoHistorico`).

## Resumo, evolução e gráficos (fase 4)

- Views (migration 003): `resumo_mensal` (totais por mês × tipo × origem × categoria) e `parcelas_futuras` (as
  parcelas que faltam das compras da fatura MAIS RECENTE de cada cartão, uma por mês). As somas do front em
  `lib/resumo.js` (funções puras, testadas) partem delas.
- Gráficos em `components/graficos/Graficos.jsx`, no chrome do Gestor (divs posicionadas por %, calha do eixo Y à
  direita, `BalaoGrafico` no hover). Cores das séries em `index.css` (`--serie-gastos`, `--serie-entradas`), uma por
  tema, validadas com o validador do skill dataviz. **Padding em % num item flex é relativo ao CONTÊINER**, não ao
  item: largura de barra vai num miolo interno com `min-w-0` na coluna.
- `ErrorBoundary` por tela (no Layout, chave = endereço): erro numa tela não derruba o app.

## Faturas de cartão (fase 3)

- O IMPORTADOR CONFIGURÁVEL (fase 7 do `PLANO.md`; 7.1 pronta em 03/11/2026): o formato de um CSV é um MODELO
  (dado, não código) — `lib/modeloCsv.js` (testada): `lerComModelo(texto, config)` devolve o mesmo { linhas,
  ignoradas } dos leitores de antes; `config` = separador, linha do cabeçalho, linhas do fim a ignorar, o índice de
  cada coluna (data, estabelecimento, valor, parcela, portador), o formato da data, o sinal do GASTO (o outro sinal
  fica de fora), a parcela ('nenhuma' | 'coluna' | 'texto': "- Parcela 9/12", "(Parcela 3 de 10)") e o vencimento.
  `reconhecerModelo` pela ASSINATURA do cabeçalho (minúsculo, sem acento, espaço nem aspas). Nubank e XP são
  `MODELOS_PRONTOS` (no código); os do usuário, a tabela `modelos_importacao` (migration 011, que também abre o
  formato 'modelo' + `modelo_id` do cartão; `api/modelos.js`, `listarModelos` devolve null sem a tabela). Para o
  assistente (7.2): `detectarFormato` e `sugerirColunas` (pelo nome do cabeçalho e pelo conteúdo) e `decodificar`
  (UTF-8, ou Windows-1252 quando o UTF-8 não lê limpo).
  O ASSISTENTE (7.2, 03/11/2026, o mockup aprovado): `components/AssistenteModelo.jsx`, três passos — O ARQUIVO (um
  CSV de exemplo; separador, codificação, linha do cabeçalho e rodapé achados e trocáveis; o arquivo como é), AS
  COLUNAS (o seletor em cima de cada uma — `comPapel`/`papelDaColuna`; data, sinal do gasto, parcela; o rodapé diz o
  que falta — `problemaDoModelo`; linhas do outro sinal em vermelho) e CONFERIR E SALVAR (como entra, com a categoria
  das regras; o vencimento — `vencimentoDoArquivo` em `lib/lerFatura.js`; "reconhecer pelo cabeçalho"; o nome).
  Abre pelo "Ensinar um formato novo" no formulário e no cadastro do cartão — a AÇÃO no pé da lista do "Como a
  fatura entra", depois de uma linha (`acao` do `SelectSimples`, como o "+ Criar categoria"; `ENSINAR_FORMATO`), não
  uma opção; o modelo salvo já fica escolhido. Sem a migration 011, salvar explica que ela falta.
  OS IMPORTADORES (7.3, 03/11/2026): `ImportarFatura` e `ImportarArquivos` leem o texto dos BYTES (`decodificar`) e a
  fatura por `lerFaturaComModelos` (`lib/lerFatura.js`, testada): o primeiro modelo que reconhece o cabeçalho (os do
  usuário antes dos prontos), o cartão (pronto: nome do arquivo / célula / único do formato; do usuário: célula /
  único ligado ao modelo) e o vencimento (o do modelo; o da célula vale sobre o palpite do dia). Nenhum reconhece →
  `naoReconhecido` e o botão "Ensinar este formato" (o assistente com `arquivoInicial`; salvo, o arquivo é relido
  COM o modelo novo — `modeloId`). O MODELO SEM CABEÇALHO ("reconhecer sozinho" desligado) entra pelo do cartão da
  célula que abriu o importador ou pelo "Ler com o modelo…" do erro (`modeloId`; só no importador de uma fatura).
  O CAMINHO INTEIRO de um banco novo (bytes Windows-1252 → assistente → o modelo como a tabela devolve → a fatura do
  mês seguinte) é o `test/importadorModelo.test.js`. O CARTÃO SE LIGA AO MODELO na primeira fatura que entra por
  um modelo do usuário num cartão de LANÇAMENTO MANUAL (`modeloParaLigar` em `lib/cartoes.js`, testada;
  `ligarCartaoAoModelo` com o filtro do formato no banco): a prévia avisa e o toast confirma. Sem isso, o modelo
  ensinado pelo importador ficava solto e o "Importar arquivos" não achava o cartão. Pronto (Nubank, XP) ou já
  ligado a outro modelo não muda. Cartão novo, sem fatura, não tem coluna na tela Importar: a primeira entra pelo
  bloco dele em Cartões ou pelo "Importar arquivos".
  A TELA `pages/Modelos.jsx` (/cadastros/modelos, em Cadastros): os prontos (só leitura) e os do usuário — clicar no
  nome renomeia, "Ensinar de novo" (o assistente com `modelo`: com o mesmo cabeçalho, as colunas dele) e "Excluir"
  (`excluirModelo` devolve os cartões dele ao lançamento manual antes).
- `lib/lerFatura.js`: reconhece o formato pelo CABEÇALHO — Nubank original (`date,title,amount`, parcela no fim do
  título: "Loja - Parcela 9/12") e o da XP (`Data;Estabelecimento;Portador;Valor;Parcela`, também o das faturas do
  Nubank que o usuário converteu). OS CRÉDITOS ENTRAM (03/11/2026, migration 012 — antes todo negativo ficava de fora,
  "como na planilha", e o total da fatura ficava com as compras BRUTAS: a XP de outubro dava R$ 15.036,36 em vez dos
  R$ 14.073,56 do banco): só o PAGAMENTO fica de fora; o ESTORNO e o CRÉDITO entram como gasto de cartão com valor
  NEGATIVO (`separarCreditos`), classificados pelas regras como as compras, e abatem da fatura, dos gastos e da
  categoria — não são entrada. A linha do SALDO DO MÊS ANTERIOR ("Valor pendente do mês anterior", a fatura paga com
  atraso repetida na seguinte) também fica de fora (`semSaldoAnterior`); multa, juros e IOF do atraso entram. Fatura
  que já existe sem os créditos: "Acrescentar só os créditos que faltam" (`creditosQueFaltam` + `acrescentarCreditos`,
  sem substituir nada; no "Importar arquivos" é o padrão quando faltam). Os créditos gravam num passo à parte das
  compras: sem a 012, a fatura entra e o aviso diz que eles faltam. Na grade, a marca "estorno" e o valor segue
  negativo ao editar (`interpretar` com `credito`); no "Onde mais comprou" abate do total da loja sem ser compra. Desde 03/11/2026
  lê pelos `MODELOS_PRONTOS` de `lib/modeloCsv.js` (a mesma leitura dos modelos do usuário); a API dele não mudou.
- Cartão e vencimento pelo nome do arquivo (`Nubank_AAAA-MM-DD…`, `FaturaAAAA-MM-DD…`); sem pista, o vencimento é o
  próximo dia de vencimento do cartão depois da última compra. Competência = mês do vencimento.
- `lib/classificar.js` reproduz o `PROCURAR` do Excel da planilha: primeira regra por prioridade, substring sem
  diferenciar maiúscula, com CURINGAS (`*`, `?`, `~*`) — 42 regras da planilha dependem deles.
- Fatura é única por cartão + vencimento; a repetida só entra substituindo (a FK apaga os lançamentos da anterior).
- O TOTAL DA FATURA (`faturas.total_centavos`, o que a tela Cartões mostra) = a soma dos lançamentos dela, mantida
  pelo GATILHO da migration 009 (03/11/2026) a cada lançamento que entra, sai, muda de valor ou de fatura — antes era
  gravado só na importação, e excluir uma compra pela grade deixava o total antigo.
- Os CSVs reais ficam em `dados/Faturas cartão/` (fora do git). Teste dos leitores: dados FICTÍCIOS em `test/`.

## Histórico da planilha (fase 2, já importado)

`scripts/migrar-planilha.mjs "…\Gastos total.xlsx"` → `dados/planilha.json` (pasta no `.gitignore`: dados financeiros
NUNCA no git). A tela que gravava (Cadastros → Importar histórico) saiu em 29/10/2026: foi usada uma vez; o que
ficou é o pop-up do histórico (conferir e desfazer). A gravação está no histórico do git (`importarPlanilha`). Parcelas que o Excel virou data
("06/dez", "46363,0") são lidas por `lib/parcela.js` (dia = parcela, mês = total) — reaproveitar nos importadores da fase 3.

## Convenções

- **Dinheiro em centavos inteiros (`bigint`) e positivos**; a direção vem de `tipo` (`saida`/`entrada`). A ÚNICA exceção é o
  ESTORNO do cartão (gasto de origem `cartao` com valor negativo, migration 012). Use
  `lib/dinheiro.js` (`parseValor`, `formatBRL`, `brlCurto` — todos em CENTAVOS). Nunca some reais em float.
- **Datas**: coluna DATE pelos 10 primeiros caracteres (`formatDate`, `diaDeData`); timestamp por `formatDateTime`.
  Nunca `new Date('AAAA-MM-DD')`. **Competência** é `'AAAA-MM'` no front e `date` dia 1 no banco
  (`competenciaParaBanco`). Gasto de cartão conta no mês do **vencimento da fatura**.
- **Tela nova**: entra em `lib/navegacao.js` (barra lateral e menu do celular) e em `App.jsx`; a página abre com
  `CabecalhoPagina` como PRIMEIRO filho (ele nega o `p-6` do Layout e nomeia a aba do navegador).
- **Celular** (04/11/2026, opção A do mockup "Meus Gastos no celular": SÓ PARA VER; COPIADO do celular do Gestor):
  `lib/celular.js` decide (`ehCelular` = até 767px E toque grosso; "Ver versão completa" vale até fechar o app, em
  `sessionStorage`) e o `Layout` troca a barra lateral pelo casco `components/movel/LayoutMovel.jsx` — sem rotas
  próprias: a tela lê `useNoCelular()` e desenha a versão dela. O casco: topo fixo de 56px (☰, o nome da tela, a lupa da
  busca rápida, o avatar) com a SEGUNDA LINHA por portal (`useSlotTopo`: o ‹ mês › dos Lançamentos e dos Fixos), a
  GAVETA (`movel/PainelMovel.jsx`: 280px, desliza, fecha arrastando, tocando fora ou com o voltar do aparelho —
  `useVoltarFecha`) com as telas de ler (Visão geral, Lançamentos, Gastos fixos, Cartões, Patrimônio), e a folha do
  usuário (tema, versão completa, sair). `html.app-movel`: sem zoom (`travarZoom`, nunca `minimum-scale=1`), sem
  clarão do toque, `overflow-x: clip`, e o escuro mais escuro (#0a0a0a / #161616). No celular: o `CabecalhoPagina` some
  (as ações dele são de editar), todo `Modal` vira TELA CHEIA (entra da direita, voltar de vidro, sem as `acoes`), os
  FILTROS são a folha `movel/FiltrosMovel.jsx` (por campos: pílulas, meses, único, lista; rascunho que só vale no "Ver
  resultados"), o toque aperta e volta com mola (`.toque`, `.toque-icone`). Por tela: a Visão geral sem o grid (os
  blocos em `BLOCOS_MOVEL`, ordem e altura fixas; sem o grupo × mês; 4 números 2 × 2 com a média curta), os
  Lançamentos em lista por dia (por mês num período) com a FICHA só de leitura numa folha, os Fixos como o mês em lista
  e o ano em colunas, e nos Cartões e no Patrimônio somem importar, editar e excluir. O "Agora" só informa. Tela nova:
  se ela for de ler, entra em `SECOES_MOVEL` e desenha a sua versão; se for de editar, fica fora da gaveta. Os meses dos
  gráficos na tela estreita: UM A CADA TRÊS, contados do último, sem `truncate` (`pulaNoCelular`).
- **Seletores**: escolher categoria é sempre o `SeletorCategoria` (busca, grupos em ordem alfabética, "+ Criar
  categoria" que abre o `ModalCategoria` e já escolhe a nova). Listas curtas: `SelectSimples` (= `SelectBusca`
  sem busca). Os dois portam a lista ao body — nunca `absolute` dentro de cartão/modal, que recorta.
  Em TABELA, `compacto` (32px no BOTÃO, como o `CampoData`); o `className` vai na caixa de fora — um `!h-8` ali
  deixava o botão com 38px, vazando para baixo da linha (03/11/2026).
- **Barra lateral em z-[32]** (no computador): acima dos cabeçalhos presos das tabelas (z-30 — no empate a tela
  cobria o menu da barra recolhida) e abaixo do ampliado (z-[35]) e dos modais.
- **Datas**: nunca `<input type="date">`/`"month"` (destoam). Data = `CampoData`; mês (vigência, competência) =
  `CampoMes` — os dois em `components/CampoData.jsx`, o calendário COPIADO do Gestor (`CalendarioData` +
  `calendario/CabecalhoCalendario.jsx`, sem os feriados) e o `CalendarioMes` no mesmo desenho. O calendário vai
  PORTADO ao body (lá era `absolute`). `min`/`max` hachuram o que não vale; `compacto` = altura de tabela.
  O CampoData SE DIGITA (06/11/2026, a pedido): "11042027" (as barras entram sozinhas — `mascaraData`, lib/format.js),
  "11/4/27" ou "11/04" (o ano de agora; a régua é a `lerData` da grade); clicar ou a seta abre o calendário; vale ao
  completar, no Enter ou ao sair; o inválido volta ao de antes; apagar limpa.
- **Barra de rolagem não empurra a tela** (29/10/2026): `scrollbar-gutter: stable` no `<html>` (index.css; o
  `travarRolagem` não compensa mais o padding) e na caixa que rola por dentro e muda de altura (a "Grupo × mês").
  Caixa nova que abre/recolhe linhas e rola por dentro: `[scrollbar-gutter:stable]`.
- **Botões do cabeçalho = o grupo do DRE** (Fixos, Importar, Lançamentos): ícones numa caixa só, nome no tooltip,
  e o gesto do dia a dia como botão de destaque ao lado. Nos Lançamentos (30/10/2026): a caixa só com o ▾ "Mais
  ações" (Exportar o mês em CSV) e "+ Novo lançamento" sempre à vista. O MENU DO ▾ ABRE RENTE À CAIXA (25/11/2026): `direita` (a borda direita do pai do ▾) e `y` = o fundo + 4 no `MenuContexto`, que mede a largura — nunca `x: r.right - 250`, que cada tela chutava.
- **Números do menu** (30/10/2026): o que ainda pede a pessoa depois de importar — Importar (a importar), Gastos
  fixos (a lançar, do ano até hoje) e Revisar pendências (a revisar). `contador` + `dica` no item de
  `lib/navegacao.js`, contas em `lib/useContadores.js`; pílula âmbar ao lado do nome, ponto âmbar no grupo fechado e
  no ícone da barra recolhida. Refazem sozinhos: o `fetch` do supabase (`api/supabase.js`) solta `EVENTO_DADOS` em
  toda gravação no PostgREST, e o hook reconta 800 ms depois da rajada — tela nova que grava não precisa avisar.
- `localStorage` só por `lsGet`/`lsSet` (`lib/storage.js`) e só para preferência de tela — nunca dado financeiro.
- Confirmação é `useConfirmacao()` com `await` (nunca `window.confirm`); avisos por `useToast()`.
- Nunca logar valores financeiros nem dados pessoais.
- Repositório é **público**: nada de segredo no código (só a chave publishable).
- Edição de código com `$`, crase ou barra invertida: por script em ARQUIVO (no scratchpad), nunca `node -e`/`sed` inline.
- Git: oferecer commit, mas nunca commitar ou dar push sem o usuário pedir.
- **Ícone pequeno numa caixa = PX INTEIROS** (06/11/2026): o rem do app é 14px, então `h-3`/`h-4`/`h-5` dão 10,5 / 14 /
  17,5 px, e um ícone de traço fino centrado num desses fica meio pixel fora do lugar (borrado, "esquisito"). O "+" no
  círculo tracejado é o `CirculoMais` (icons.jsx: 16 e 8 px, ou 18 e 10 no `grande`; SOBE 1PX — o texto se desenha
  abaixo do centro da caixa dele, e centrado o círculo ficava baixo: medido nas capturas, 09/11/2026; `subir={false}` na
  ação do pé das listas e nos botões do cabeçalho dos pop-ups, "Novo tipo" e "Novo grupo", medido em 25/11/2026); a seta de abrir dos investimentos, o
  `QUADRADO_SETA` (20 e 12 px). Caixa e ícone em `h-[Npx]` com a diferença PAR.
- **Ícone** (barras e tendência, 27/10/2026): `public/icon.svg` é a fonte, no MESMO desenho do Coppi Gains (fundo em
  degradê #343434 → #101010, símbolo branco recortado por máscara, a mesma sombra). Os PNGs, o maskable e o
  `favicon.ico` (48px) saem dele nos tamanhos do preset minimal-2023 do `@vite-pwa/assets-generator`, sem padding
  (o SVG já tem a margem da área segura). Mudou o SVG → gere todos de novo.
