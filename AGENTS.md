# Agentes no striviapp

## Tarefas e decisões (z-cockpit)

Antes de editar qualquer arquivo deste projeto, consulte as tarefas e decisões no z-cockpit. Se a tarefa não existir, proponha uma. Não implemente sem tarefa aprovada.

- **Ajuste pequeno não exige tarefa:** é o que não mexe em segurança, dados, funcionamento de serviços nem acessos. Exemplos: CSS, texto, arquivos de plano, testes e documentação auxiliar.
- **Consultar (leitura):** `curl -s "http://127.0.0.1:9090/api/tasks?scope=projeto&project=striviapp"`, na máquina do servidor.
- **Propor (escrita):** `POST /api/tasks` com `"status": "proposta"` e o token do seu agente em `/etc/z-cockpit/agent-tokens/` (cabeçalho `Authorization: Bearer`). O token nunca vai para repositório, prompt ou log.
- Desenho completo e permissões: `.docs/cerebro.md` no z-cockpit.

## Sincronia com a main

Mantenha tudo atualizado e nivelado com a `main` da origin. Vale para qualquer agente.

- **Ao começar:** `git fetch` e confira se a `main` local está igual à `origin/main`. Se estiver atrás, atualize antes de editar.
- **Ao terminar:** o trabalho concluído é commitado e vai para a `main` na origin (push), sem esperar pedido. Não deixe commit só local nem branch pronta sem mesclar.
- **Árvore com alterações de outra pessoa:** não as inclua no seu commit nem as descarte. Trabalhe numa `git worktree` e integre pela `main`.
- **Exceções:** branch de trabalho em andamento e projeto que o Hil mandou não mesclar. Nesses casos, diga no relatório o que ficou fora da `main`.
