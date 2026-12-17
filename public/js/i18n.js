'use strict';
/*
 * Idioma da interface: português (padrão) ou inglês.
 * A chave de cada texto é o próprio texto em português; o dicionário EN traz a tradução.
 *  - tr('Texto {n}', { n })  traduz um texto
 *  - html`...`               traduz só as partes fixas de um HTML; o que entra por ${} (dados da pessoa) não muda
 */
(function (root) {
const EN = {
  // menu e geral
  'Painel': 'Dashboard', 'Hoje': 'Today', 'Trabalho': 'Work', 'Agenda': 'Calendar', 'Notas': 'Notes', 'Autocuidado': 'Self-care', 'Fitness': 'Fitness', 'Finanças': 'Finances', 'Metas': 'Goals',
  'Sair': 'Log out', 'Ajustes': 'Settings', 'Seções': 'Sections', 'Início': 'Home', 'Ir para o foco': 'Go to focus', 'Desfazer': 'Undo',
  'Sem conexão com o servidor. Tentando de novo…': 'No connection to the server. Trying again…',
  'Ontem': 'Yesterday', 'Amanhã': 'Tomorrow', 'Ver tudo': 'See all', 'Editar': 'Edit', 'Remover': 'Remove', 'Salvar': 'Save', 'Adicionar': 'Add', 'Cancelar': 'Cancel', 'Fechar': 'Close', 'Confirmar': 'Confirm',
  '{campo}: digite um valor maior que zero': '{campo}: enter a value greater than zero', 'Idioma': 'Language', 'Português': 'Português', 'English': 'English',
  'Instalar o aplicativo': 'Install the app', 'Abra o painel direto da tela inicial.': 'Open the dashboard straight from your home screen.', 'Instalar': 'Install', 'Agora não': 'Not now',
  'Toque em Compartilhar e depois em "Adicionar à Tela de Início".': 'Tap Share, then "Add to Home Screen".',
  // login
  'Entrar': 'Log in', 'Use o e-mail e a senha da sua conta.': 'Use your account email and password.', 'E-mail': 'Email', 'Senha': 'Password', 'Criar conta': 'Create account', 'Esqueci a senha': 'Forgot password',
  'Seus dados ficam guardados na sua conta.': 'Your data is stored in your account.', 'Seu nome': 'Your name', 'Senha (mín. 6 caracteres)': 'Password (min. 6 characters)', 'Repita a senha': 'Repeat password', 'Já tenho conta': 'I already have an account',
  'Recuperar senha': 'Recover password', 'Enviamos um link para você criar uma senha nova.': 'We will send you a link to set a new password.', 'Enviar link': 'Send link', 'Voltar': 'Back',
  'Nova senha': 'New password', 'Escolha a senha nova da sua conta.': 'Choose a new password for your account.', 'Nova senha (mín. 6)': 'New password (min. 6)', 'Salvar senha': 'Save password',
  'As senhas não são iguais': 'Passwords do not match', 'Conta criada! Abra o link que enviamos para {email} e depois entre aqui.': 'Account created! Open the link we sent to {email}, then log in here.',
  'Se o e-mail tiver conta, o link para nova senha chega em instantes.': 'If that email has an account, the password link will arrive shortly.', 'Senha alterada': 'Password changed',
  'Fechar a sessão neste navegador?': 'Log out of this browser?',
  'Configurar o Supabase': 'Set up Supabase', 'Falta ligar o painel ao seu projeto do Supabase.': 'The dashboard is not connected to your Supabase project yet.',
  'No Supabase, abra': 'In Supabase, open', 'e rode o arquivo': 'and run the file', 'Em': 'In', ', copie a': ', copy the', 'e a': 'and the', 'Cole as duas em': 'Paste both into', 'e recarregue esta página.': 'and reload this page.',
  // ajustes
  'Meta de água (copos)': 'Water goal (cups)', 'Tamanho do copo (ml)': 'Cup size (ml)', 'Foco (min)': 'Focus (min)', 'Foco longo (min)': 'Long focus (min)', 'Pausa (min)': 'Break (min)',
  'Senha atual (só para trocar)': 'Current password (only to change it)', 'Backup e dados…': 'Backup and data…', 'Ajustes salvos': 'Settings saved', 'Backup e dados': 'Backup and data',
  'Seus dados ficam no Supabase. Exporte um arquivo de vez em quando para ter uma cópia sua. O arquivo também serve para trazer os dados do painel antigo.': 'Your data is stored in Supabase. Export a file now and then to keep your own copy. The file can also bring in data from the old dashboard.',
  'Exportar (.json)': 'Export (.json)', 'Importar…': 'Import…', 'Recomeçar': 'Start over', 'Carregar exemplos': 'Load examples', 'Apagar tudo': 'Delete everything', 'Backup baixado': 'Backup downloaded', 'Arquivo inválido': 'Invalid file',
  'Importar backup': 'Import backup', 'Isso substitui todos os dados atuais da sua conta. Antes, baixamos uma cópia do que existe hoje.': 'This replaces all current data in your account. We download a copy of what you have first.', 'Importar': 'Import', 'Importando…': 'Importing…', 'Backup importado': 'Backup imported',
  'Todos os dados da sua conta serão substituídos. Antes, baixamos uma cópia do que existe hoje.': 'All data in your account will be replaced. We download a copy of what you have first.', 'Carregar': 'Load', 'Apagar': 'Delete', 'Exemplos carregados': 'Examples loaded', 'Tudo apagado': 'Everything deleted',
  // foco
  'Pausa encerrada. Bora voltar!': 'Break is over. Back to it!', 'Sessão concluída: +{n} min de foco': 'Session complete: +{n} min of focus', 'Foco': 'Focus', 'Pausa': 'Break', 'pronto': 'ready', 'pausa': 'break', 'focando': 'focusing', 'pausado': 'paused',
  'Começar': 'Start', 'Zerar': 'Reset', 'Pausar': 'Pause', 'Continuar': 'Resume', 'Foco na semana': 'Focus this week', 'Pause o timer antes de trocar o modo': 'Pause the timer before switching modes', 'hoje': 'today', 'nos últimos 7 dias': 'in the last 7 days', 'dia mais focado': 'most focused day',
  // hoje
  'Boa noite': 'Good evening', 'Bom dia': 'Good morning', 'Boa tarde': 'Good afternoon', 'Agenda de hoje': "Today's calendar", 'Tarefas em foco': 'Tasks in focus', 'Hábitos de hoje': "Today's habits", 'Treinos de hoje': "Today's workouts", 'Gastos de hoje': "Today's spending", 'Metas em andamento': 'Goals in progress',
  'Nenhum compromisso.': 'No events.', 'Nada atrasado nem para hoje.': 'Nothing overdue or due today.', 'Nenhum hábito criado.': 'No habits yet.', 'Nenhum treino para hoje.': 'No workouts today.', 'Nenhuma meta em aberto.': 'No open goals.', 'Tarefa concluída': 'Task completed',
  // trabalho
  'Editar tarefa': 'Edit task', 'Nova tarefa': 'New task', 'Tarefa': 'Task', 'Prazo': 'Due date', 'Projeto': 'Project', 'Importante': 'Important', 'Tarefa removida': 'Task removed', 'atrasada': 'overdue', 'amanhã': 'tomorrow', 'até {d}': 'due {d}', 'Concluir {x}': 'Complete {x}',
  'Tarefas': 'Tasks', 'Abertas': 'Open', 'Atrasadas': 'Overdue', 'Feitas': 'Done', 'Adicionar tarefa rápida e apertar Enter': 'Add a quick task and press Enter', 'Todos os projetos': 'All projects',
  'Nenhuma tarefa concluída nos últimos 7 dias.': 'No tasks completed in the last 7 days.', 'Nada por aqui. Bom trabalho!': 'Nothing here. Nice work!', 'tarefa aberta': 'open task', 'tarefas abertas': 'open tasks', '{n} para hoje ou atrasadas': '{n} due today or overdue',
  // agenda
  'Editar compromisso': 'Edit event', 'Novo compromisso': 'New event', 'Título': 'Title', 'Data': 'Date', 'Horário': 'Time', 'Duração (min)': 'Duration (min)', 'Local ou link': 'Place or link', 'Compromisso removido': 'Event removed',
  'Esta semana': 'This week', 'Próxima semana': 'Next week', 'Semana anterior': 'Previous week', '{a} a {b}': '{a} to {b}', 'Dia todo': 'All day', 'Adicionar em {d}': 'Add on {d}',
  // notas
  'Buscar nas notas': 'Search notes', 'Nova nota': 'New note', 'Editar nota': 'Edit note', 'Texto': 'Text', 'Fixar no topo': 'Pin to top', 'Nota removida': 'Note removed', 'Escreva um título ou um texto': 'Write a title or some text', 'nota': 'note', 'notas': 'notes', '{n} encontradas': '{n} found', 'Sem título': 'Untitled', 'Nenhuma nota encontrada.': 'No notes found.', 'Nenhuma nota ainda. Crie a primeira.': 'No notes yet. Create your first one.',
  // autocuidado
  'dom': 'Sun', 'seg': 'Mon', 'ter': 'Tue', 'qua': 'Wed', 'qui': 'Thu', 'sex': 'Fri', 'sáb': 'Sat', 'Todos os dias': 'Every day', 'Dias úteis': 'Weekdays', 'Fim de semana': 'Weekend', 'Seg, qua e sex': 'Mon, Wed and Fri', 'Ter e qui': 'Tue and Thu',
  'Ótimo': 'Great', 'Bem': 'Good', 'Ok': 'Okay', 'Cansado': 'Tired', 'Difícil': 'Rough', 'Salvo': 'Saved', 'Digitando…': 'Typing…', 'Dia anterior': 'Previous day', 'Próximo dia': 'Next day', 'do dia': 'of the day',
  'Rotina do dia': 'Daily routine', 'Marque conforme for fazendo': 'Check off as you go', 'Novo passo da rotina': 'New routine step', 'Novo passo': 'New step', 'Hábitos': 'Habits', 'Toque no nome para editar': 'Tap a name to edit', 'Novo hábito': 'New habit', 'Água': 'Water', '− 1 copo': '− 1 cup', '+ 1 copo': '+ 1 cup',
  'Como foi o dia': 'How was the day', 'Notas, ideias, gratidão…': 'Notes, ideas, gratitude…', 'Notas do dia': 'Notes for the day', 'Últimos 30 dias': 'Last 30 days', 'Toque numa barra para abrir o dia': 'Tap a bar to open that day',
  'passos da rotina': 'routine steps', 'hábitos': 'habits', 'copos de água': 'cups of water', 'de foco': 'of focus', 'Editar passo': 'Edit step', 'Passo': 'Step', 'Dias': 'Days', 'Passo removido da rotina': 'Step removed from the routine', 'Marcar {x}': 'Check {x}', 'próximo': 'next', 'Nada na rotina deste dia.': 'Nothing in the routine for this day.',
  'Seq.': 'Streak', 'Recorde: {n} dia(s)': 'Best: {n} day(s)', '{x} em {d}': '{x} on {d}', 'Sequência atual · recorde {n}': 'Current streak · best {n}', 'Crie um hábito para acompanhar a semana.': 'Create a habit to track your week.', 'Editar hábito': 'Edit habit', 'Nome': 'Name', 'Hábito removido (o histórico fica guardado)': 'Habit removed (history is kept)',
  '{a} de {b} copos': '{a} of {b} cups', 'Copo {n}': 'Cup {n}', 'progresso médio': 'average progress', 'dias acima de 80%': 'days above 80%', 'copos de água por dia': 'cups of water per day', 'humor mais comum': 'most common mood', 'rotina': 'routine', 'água': 'water', 'foco': 'focus',
  // fitness
  'Novo treino': 'New workout', 'Editar treino': 'Edit workout', 'Treinos': 'Workouts', '7 dias atrás até 3 semanas à frente': '7 days back to 3 weeks ahead', 'Minutos por semana': 'Minutes per week', 'Treino': 'Workout', 'Tipo': 'Type', 'Academia': 'Gym', 'Cardio': 'Cardio', 'Funcional': 'Functional', 'Yoga': 'Yoga', 'Esporte': 'Sports', 'Feito': 'Done',
  'Repetir toda semana': 'Repeat weekly', 'Não repetir': 'Do not repeat', 'Por 4 semanas': 'For 4 weeks', 'Por 8 semanas': 'For 8 weeks', 'Por 12 semanas': 'For 12 weeks', 'Treino removido': 'Workout removed', 'não feito': 'missed', 'Nenhum treino planejado. Crie um e repita toda semana.': 'No workouts planned. Create one and repeat it weekly.',
  '{a} de {b} treinos feitos nesta semana': '{a} of {b} workouts done this week', 'treinos feitos': 'workouts done', 'de treino': 'of training', 'de constância': 'consistency', 'Sem. de {d}': 'Week of {d}',
  // finanças
  'Alimentação': 'Food', 'Moradia': 'Housing', 'Transporte': 'Transport', 'Saúde': 'Health', 'Lazer': 'Leisure', 'Educação': 'Education', 'Compras': 'Shopping', 'Contas': 'Bills', 'Renda': 'Income', 'Outros': 'Other',
  'Mês anterior': 'Previous month', 'Este mês': 'This month', 'Próximo mês': 'Next month', 'Novo lançamento': 'New transaction', 'Editar lançamento': 'Edit transaction', 'Lançamentos': 'Transactions', 'Gastos por categoria': 'Spending by category', 'Saída (gasto)': 'Expense', 'Entrada': 'Income', 'Valor (R$)': 'Amount (R$)', 'Descrição': 'Description', 'Categoria': 'Category', 'Lançamento removido': 'Transaction removed',
  'entradas': 'income', 'saídas': 'expenses', 'saldo do mês': 'month balance', 'gasto médio por dia': 'average spent per day', 'lançamento': 'transaction', 'lançamentos': 'transactions', 'Nenhum lançamento neste mês.': 'No transactions this month.', 'Sem categoria': 'Uncategorized', '% dos gastos': '% of spending', 'Sem gastos neste mês.': 'No spending this month.',
  // metas
  'Nova meta': 'New goal', 'Editar meta': 'Edit goal', 'Criar meta': 'Create goal', 'Meta': 'Goal', 'Ex.: Ler 12 livros no ano': 'E.g. Read 12 books this year', 'Valor atual': 'Current value', 'Alvo': 'Target', 'Unidade': 'Unit', 'Área': 'Area', 'livros': 'books', 'horas': 'hours', 'vezes': 'times', 'km': 'km', 'kg': 'kg', 'R$': 'R$', '%': '%', 'Pessoal': 'Personal', 'Estudos': 'Studies', 'Meta removida': 'Goal removed',
  'em andamento': 'in progress', 'concluída': 'completed', 'concluídas': 'completed', 'Concluídas': 'Completed', 'prazo passou': 'past due', 'vence hoje': 'due today', 'falta 1 dia': '1 day left', 'faltam {n} dias': '{n} days left', '{a} de {b}': '{a} of {b}', 'Diminuir': 'Decrease', 'Aumentar': 'Increase', 'Nenhuma meta em aberto. Crie uma para acompanhar o progresso.': 'No open goals. Create one to track your progress.', 'Meta concluída!': 'Goal completed!',
  // erros
  'Sem conexão com o Supabase. Verifique a internet.': 'No connection to Supabase. Check your internet.', 'E-mail ou senha incorretos': 'Wrong email or password', 'Confirme seu e-mail pelo link que enviamos antes de entrar.': 'Confirm your email with the link we sent before logging in.',
  'Já existe uma conta com esse e-mail. Use "Entrar".': 'An account with this email already exists. Use "Log in".', 'Novas contas estão desativadas neste projeto.': 'New accounts are disabled in this project.', 'Muitas tentativas. Espere um pouco e tente de novo.': 'Too many attempts. Wait a moment and try again.', 'Senha fraca: use pelo menos 6 caracteres.': 'Weak password: use at least 6 characters.',
  'Sua sessão terminou. Entre de novo.': 'Your session has ended. Log in again.', 'As tabelas não existem no Supabase. Rode o arquivo supabase/schema.sql no SQL Editor do projeto.': 'The tables do not exist in Supabase. Run supabase/schema.sql in the project SQL Editor.', 'Sem permissão para gravar. Confira se o supabase/schema.sql foi rodado inteiro.': 'No permission to save. Check that all of supabase/schema.sql was run.',
  'Entre na sua conta para continuar': 'Log in to continue', 'O Supabase ainda não foi configurado (public/js/config.js).': 'Supabase is not set up yet (public/js/config.js).', 'Senha atual incorreta': 'Current password is wrong', 'Horário inválido (use HH:MM)': 'Invalid time (use HH:MM)', 'Data inválida (use AAAA-MM-DD)': 'Invalid date (use YYYY-MM-DD)', 'Dias da semana inválidos': 'Invalid days of the week', 'Texto inválido': 'Invalid text', 'Texto inválido ou longo demais': 'Invalid or too long text',
  'A senha precisa ter pelo menos 6 caracteres': 'Password must have at least 6 characters', 'E-mail inválido': 'Invalid email', 'Humor inválido': 'Invalid mood', 'Nota inválida': 'Invalid note', 'Responsável não encontrado': 'Assignee not found', 'Lista de ids inválida': 'Invalid id list', 'Este arquivo não é um backup do Painel de rotina': 'This file is not a backup from this dashboard',
  'Meta de água': 'Water goal', 'Tamanho do copo': 'Cup size', 'Foco curto': 'Short focus', 'Foco longo': 'Long focus', 'Duração': 'Duration', 'Valor (centavos)': 'Amount (cents)', 'Nome do hábito': 'Habit name', 'Minutos': 'Minutes', 'Compromisso': 'Event', 'Nota': 'Note', 'Lançamento': 'Transaction', 'Hábito': 'Habit', 'Membro': 'Member',
  // dados de exemplo
  'Acordar e beber água': 'Wake up and drink water', 'Alongamento 10 min': 'Stretch for 10 min', 'Café da manhã': 'Breakfast', 'Bloco de foco: trabalho principal': 'Focus block: main work', 'Almoço sem tela': 'Screen-free lunch', 'Leitura 20 páginas': 'Read 20 pages', 'Desligar telas e dormir': 'Screens off and sleep',
  'Meditar': 'Meditate', 'Exercício': 'Exercise', 'Ler': 'Read', 'Sem açúcar': 'No sugar', 'Pagar conta de luz': 'Pay the electricity bill', 'Responder e-mails pendentes': 'Reply to pending emails', 'Agendar consulta no dentista': 'Book a dentist appointment', 'Revisar orçamento do mês': 'Review the monthly budget', 'Revisar protótipo da nova tela': 'Review the new screen prototype', 'Corrigir bug do login': 'Fix the login bug', 'Site': 'Website',
  'Reunião de alinhamento': 'Sync meeting', 'Google Meet': 'Google Meet', 'Dentista': 'Dentist', 'Clínica Sorriso': 'Smile Clinic', 'Jantar com a família': 'Family dinner', 'Ideias para o fim de semana': 'Weekend ideas', 'Trilha no parque\nTestar receita de pão\nOrganizar o armário': 'Hike in the park\nTry a bread recipe\nTidy the closet', 'Livros para ler': 'Books to read', 'Hábitos Atômicos\nO Poder do Hábito\nEssencialismo': 'Atomic Habits\nThe Power of Habit\nEssentialism',
  'Musculação': 'Weight training', 'Corrida 5 km': '5 km run', 'Salário': 'Salary', 'Aluguel': 'Rent', 'Mercado': 'Groceries', 'Internet': 'Internet', 'Restaurante': 'Restaurant', 'Combustível': 'Fuel', 'Farmácia': 'Pharmacy', 'Cinema': 'Movies', 'Café': 'Coffee', 'Ler 12 livros no ano': 'Read 12 books this year', 'Reserva de emergência': 'Emergency fund', 'Correr 100 km no mês': 'Run 100 km this month',
};
// Mensagens de erro montadas com o nome do campo
const PATTERNS = [
  [/^(.+) é obrigatório$/, (_, f) => `${tr(f)} is required`],
  [/^(.+) muito longo \(máx\. (\d+) caracteres\)$/, (_, f, n) => `${tr(f)} is too long (max. ${n} characters)`],
  [/^(.+) deve ser um número inteiro entre (\S+) e (\S+)$/, (_, f, a, b) => `${tr(f)} must be a whole number between ${a} and ${b}`],
  [/^(.+) não encontrado$/, (_, f) => `${tr(f)} not found`],
  [/^Valor fora do permitido: (.*)$/s, (_, m) => `Value not allowed: ${m}`],
  [/^(?:Tabela|Linha|Valor) inválid[ao] em (.+)$|^Tabela (.+) inválida no backup$/, (_, a, b) => `Invalid data in the backup: ${a || b}`],
  [/^(.+) inválido$/, (_, f) => `${tr(f)} is invalid`],
];
const KEY = 'painel:lang', missing = new Set();
let lang = 'pt';
try { if (root.localStorage.getItem(KEY) === 'en') lang = 'en'; } catch {}

function tr(s, vars) {
  s = String(s ?? '');
  let out = s;
  if (lang === 'en') {
    if (Object.hasOwn(EN, s)) out = EN[s];
    else { const p = PATTERNS.find(([re]) => re.test(s)); if (p) out = s.replace(p[0], p[1]); else if (/\p{L}/u.test(s)) missing.add(s); }
  }
  return vars ? out.replace(/\{(\w+)\}/g, (m, k) => k in vars ? String(vars[k]) : m) : out;
}

// Traduz textos e atributos visíveis das partes fixas. `inTag` acompanha se um ${} caiu dentro de uma tag.
const keepSpace = s => s.replace(/^(\s*)([\s\S]*?)(\s*)$/, (_, a, b, c) => a + (/\p{L}/u.test(b.replace(/&\w+;/g, '')) ? tr(b.replace(/\s+/g, ' ')) : b) + c);
const attrs = s => s.replace(/\b(aria-label|placeholder|title)="([^"]+)"/g, (_, a, v) => `${a}="${tr(v)}"`);
const cache = new WeakMap();
function parts(strings) {
  let out = cache.get(strings);
  if (out) return out;
  let inTag = false;
  out = strings.map(s => {
    let r = '', rest = s;
    while (rest) {
      const i = rest.indexOf(inTag ? '>' : '<'), end = i < 0 ? rest.length : inTag ? i + 1 : i;
      const piece = rest.slice(0, end);
      r += inTag ? attrs(piece) : keepSpace(piece);
      rest = rest.slice(end);
      if (i >= 0) inTag = !inTag;
      if (inTag && i >= 0 && rest[0] === '<') { r += '<'; rest = rest.slice(1); }
    }
    return r;
  });
  cache.set(strings, out);
  return out;
}
function html(strings, ...vals) {
  const p = lang === 'pt' ? strings : parts(strings);
  return p.reduce((a, s, i) => a + s + (i < vals.length ? vals[i] : ''), '');
}

const I18N = {
  EN, missing, tr, html,
  get lang() { return lang; },
  get locale() { return lang === 'en' ? 'en-US' : 'pt-BR'; },
  set(l) { lang = l === 'en' ? 'en' : 'pt'; try { root.localStorage.setItem(KEY, lang); } catch {} },
};
if (typeof module !== 'undefined' && module.exports) module.exports = I18N; else root.I18N = I18N;
})(typeof window !== 'undefined' ? window : globalThis);
