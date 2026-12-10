# Painel

Painel pessoal que roda no seu computador com servidor local e banco SQLite. Tem as seções **Hoje, Trabalho, Agenda, Notas, Autocuidado, Fitness, Finanças, Metas e Equipe**. **Não precisa instalar dependências**: só o Node.js 22.5 ou mais novo.

## Instalar em outro computador (Windows)

Abra o **PowerShell** e cole (funciona mesmo sem Git instalado):

```powershell
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { winget install --id Git.Git -e --silent --accept-source-agreements --accept-package-agreements; $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User') }; cd $env:USERPROFILE; if (-not (Test-Path .\Rotina-Pessoal)) { git clone https://github.com/GuiBarela/Rotina-Pessoal.git }; powershell -ExecutionPolicy Bypass -File .\Rotina-Pessoal\instalar.ps1
```

Como o repositório é privado, na primeira vez o Git abre o login do GitHub no navegador.

O `instalar.ps1` instala o Node.js e o Git se faltarem (pelo winget), baixa ou atualiza o painel em `%USERPROFILE%\Rotina-Pessoal`, cria o atalho **Painel de rotina** na Área de Trabalho e abre o painel. Rodar de novo **atualiza** para a versão mais nova, sem mexer nos seus dados.

## Como iniciar

- **Windows:** dois cliques em `iniciar.bat`. O navegador abre em http://localhost:3210.
- **Terminal:** `npm start` (ou `npm run open` para já abrir o navegador). Testes: `npm test`.

No primeiro acesso você cria sua conta (nome + senha). Ela fica só neste computador. **Sair** encerra a sessão no navegador.
O banco novo vem com **dados de exemplo** em todas as seções. Para começar vazio: Ajustes → Backup e dados → Apagar tudo.

## Seções

| Seção | O que faz |
|---|---|
| Hoje | Agenda do dia, tarefas atrasadas/de hoje, hábitos, treinos, gastos do dia e metas, tudo marcável ali mesmo |
| Trabalho | Tarefas com projeto, prazo, prioridade e responsável; filtros (abertas, hoje, atrasadas, feitas); timer de foco tipo Pomodoro |
| Agenda | Semana em colunas, navegação entre semanas, criar/editar compromissos |
| Notas | Notas com busca e fixar no topo |
| Autocuidado | Rotina do dia, hábitos da semana com sequência, água, humor, diário e histórico de 30 dias |
| Fitness | Treinos planejados (com repetição semanal), marcar feitos, minutos por semana |
| Finanças | Entradas e saídas por mês, saldo, gasto médio por dia, gastos por categoria |
| Metas | Progresso com botões +/−, prazo e conclusão automática ao atingir o alvo |
| Equipe | Pessoas, função e contato; delegar tarefas e acompanhar o que está aberto |

O timer de foco continua rodando ao trocar de tela ou recarregar. Enquanto ele roda, aparece um contador no menu.

## Seus dados

- Ficam em `data/painel.db`. Backup automático diário em `data/backups/` (guarda 14). Outra cópia é feita antes de importar ou apagar.
- Ajustes → Backup e dados: exportar/importar `.json` (a conta e a senha não entram no arquivo).
- Itens removidos têm **Desfazer** e não somem do histórico.

## Configurações opcionais

| Variável | Padrão | Uso |
|---|---|---|
| `PORT` | `3210` | Porta |
| `HOST` | `127.0.0.1` | `0.0.0.0` para abrir pelo celular na mesma rede Wi‑Fi. A senha protege o acesso, mas a conexão não é criptografada. |
| `DATA_DIR` | `./data` | Pasta do banco e dos backups |

## Segurança

A senha é guardada com hash (scrypt). A sessão usa um cookie HttpOnly e SameSite=Strict, e após 5 erros de senha o login espera 30 s. Por padrão o servidor só aceita conexões do próprio computador e recusa envios que não sejam JSON.

## Estrutura

```
server.js              servidor, API, login, SQLite, backups
public/index.html      estrutura da página
public/css/style.css   visual
public/js/core.js      menu, login, janelas de formulário, avisos, timer
public/js/views-main.js   Hoje, Trabalho, Agenda, Notas
public/js/views-life.js   Fitness, Finanças, Metas, Equipe
public/js/autocuidado.js  Autocuidado
test/api.test.js       testes da API
```
