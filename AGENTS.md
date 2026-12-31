# Agentes no striviapp

## Tarefas e decisões (z-cockpit)

Antes de editar qualquer arquivo deste projeto, consulte as tarefas e decisões no z-cockpit. O pedido do Hil já é a aprovação: use a tarefa que existir ou crie uma (`"status": "aberta"`), execute e marque `feita`, por dentro ou por fora do cockpit.

- **Uma tarefa por pedido.** Termine o que sobrar na mesma tarefa. Não abra tarefa nova para sobras nem para o Hil. O que só ele pode fazer (pagar, gravar, decidir, testar em aparelho) vai numa lista curta no fim do relatório.
- **Ideia que o Hil não pediu:** cite no relatório. Só vira tarefa se ele quiser.
- **Outro agente deve executar:** `POST /api/tasks/{id}/dispatch` com `{"agent": "...", "tier": "..."}`. A execução entra direto na fila.
- **Ajuste pequeno não exige tarefa:** é o que não mexe em segurança, dados, funcionamento de serviços nem acessos. Exemplos: CSS, texto, arquivos de plano, testes e documentação auxiliar.
- **Consultar (leitura):** `curl -s "http://127.0.0.1:9090/api/tasks?scope=projeto&project=striviapp"`, na máquina do servidor.
- **Escrever:** `POST /api/tasks` e `PATCH /api/tasks/{id}` com o token do seu agente em `/etc/z-cockpit/agent-tokens/` (cabeçalho `Authorization: Bearer`). O token nunca vai para repositório, prompt ou log.
- Desenho completo e permissões: `.docs/cerebro.md` no z-cockpit.

## Sincronia com a main

Mantenha tudo atualizado e nivelado com a `main` da origin. Vale para qualquer agente.

- **Ao começar:** `git fetch` e confira se a `main` local está igual à `origin/main`. Se estiver atrás, atualize antes de editar.
- **Ao terminar:** o trabalho concluído é commitado e vai para a `main` na origin (push), sem esperar pedido. Não deixe commit só local nem branch pronta sem mesclar.
- **Árvore com alterações de outra pessoa:** não as inclua no seu commit nem as descarte. Trabalhe numa `git worktree` e integre pela `main`.
- **Exceções:** branch de trabalho em andamento e projeto que o Hil mandou não mesclar. Nesses casos, diga no relatório o que ficou fora da `main`.


Leia [README.md](README.md) e, quando disponível no checkout, o índice de especificações `.docs/README.md` antes de alterar o produto. Preserve a separação web/desktop, os IDs e a paridade de testes existentes. Esta atualização define somente o fluxo de execução.

## Execução no Windows e no servidor (decisão do Hil em 28/10/2026)

- Esta decisão substitui orientações anteriores que recomendem PowerShell, inclusive exemplos em documentos relacionados.
- Não executar comandos, scripts, diagnósticos ou alterações pelo PowerShell. Seu único uso permitido neste fluxo é abrir uma sessão SSH interativa, sem comando remoto anexado.
- Depois de conectar, executar os comandos do servidor dentro do shell Linux dessa sessão, em passos curtos, legíveis e verificáveis, respeitando as aprovações do projeto.
- Não executar operações do servidor a partir do Windows por `ssh host "comando"`, encadeamentos, pipelines, scripts intermediários ou payloads codificados (por exemplo, Base64 seguido de `exec`). Usar outro interpretador local não contorna esta regra.
- Para leitura e edição de arquivos locais, usar ferramentas diretas de arquivos, sem PowerShell. Uma necessidade específica de execução local no Windows deve ser apresentada separadamente ao Hil antes de executar.
- Falha de ferramenta ou do ambiente não autoriza trocar este fluxo por execução remota disparada do Windows. Informar a limitação e preservar as proteções existentes.
