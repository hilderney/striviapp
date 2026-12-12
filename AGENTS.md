# Agentes no striviapp

## Tarefas e decisões (z-cockpit)

Antes de editar qualquer arquivo deste projeto, consulte as tarefas e decisões no z-cockpit. Se a tarefa não existir, proponha uma. Não implemente sem tarefa aprovada.

- **Ajuste pequeno não exige tarefa:** é o que não mexe em segurança, dados, funcionamento de serviços nem acessos. Exemplos: CSS, texto, arquivos de plano, testes e documentação auxiliar.
- **Consultar (leitura):** `curl -s "http://127.0.0.1:9090/api/tasks?scope=projeto&project=striviapp"`, na máquina do servidor.
- **Propor (escrita):** `POST /api/tasks` com `"status": "proposta"` e o token do seu agente em `/etc/z-cockpit/agent-tokens/` (cabeçalho `Authorization: Bearer`). O token nunca vai para repositório, prompt ou log.
- Desenho completo e permissões: `.docs/cerebro.md` no z-cockpit.
