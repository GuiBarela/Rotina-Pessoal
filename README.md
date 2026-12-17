# Painel

Painel pessoal em estilo liquid glass com as seções **Hoje, Trabalho, Agenda, Notas, Autocuidado, Fitness, Finanças e Metas**.
Os dados e o login ficam no **Supabase**: é só abrir o site, de qualquer computador ou celular.

## Configurar o Supabase (uma vez)

1. Crie um projeto em https://supabase.com.
2. No projeto, abra **SQL Editor → New query**, cole o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
   Isso cria as tabelas e as regras de segurança (cada usuário só vê os próprios dados).
3. Em **Project Settings → API**, copie a **Project URL** e a **anon key** (ou *publishable key*) e cole em [`public/js/config.js`](public/js/config.js).
   Essa chave pode ficar no código, porque quem protege os dados são as regras do banco. **Nunca** use a `service_role` key no site.
4. Em **Authentication → Sign In / Providers → Email**, escolha:
   - deixar **Confirm email** ligado (o Supabase manda um link de confirmação ao criar a conta), ou desligar, para entrar na hora;
   - depois de criar a sua conta, desligar **Allow new users to sign up**, para ninguém mais criar conta no seu projeto.
5. Em **Authentication → URL Configuration**, coloque em **Site URL** o endereço onde o painel vai ficar (por exemplo, o do Vercel). Os links de confirmação e de "Esqueci a senha" voltam para esse endereço.

## Publicar o site

O site é só a pasta `public/` (HTML, CSS e JS), sem build.

- **Vercel:** *Add New → Project*, importe este repositório e faça o deploy. O `vercel.json` já aponta para `public/`.
- **Netlify:** *Add new site → Import an existing project*. O `netlify.toml` já aponta para `public/`.

Cada `git push` na branch principal publica a versão nova.

## Aplicativo no celular

O site também é um aplicativo instalável (PWA):

- **Android (Chrome):** entre no painel e toque em **Instalar** (ou menu ⋮ → Instalar app).
- **iPhone (Safari):** Compartilhar → **Adicionar à Tela de Início**.

Ao criar um arquivo novo em `public/js` ou `public/css`, inclua também na lista `FILES` de `public/sw.js`.

## Rodar no próprio computador (opcional)

```powershell
npm start
```

Abre em http://localhost:3210 usando o mesmo Supabase. Precisa só do Node.js 18+. Também dá para usar o `iniciar.bat`, ou o `instalar.ps1` num computador novo.

## Trazer os dados do painel antigo (SQLite)

```powershell
npm run exportar-antigo
```

Isso gera `data/backup-para-supabase-AAAA-MM-DD.json`. No painel novo, entre na sua conta e vá em **Ajustes → Backup e dados → Importar**.

## Backup

Em **Ajustes → Backup e dados → Exportar** você baixa tudo num `.json`. Antes de importar ou apagar, o painel baixa sozinho uma cópia do que existe.

No plano gratuito, o Supabase pausa o projeto depois de cerca de uma semana sem uso. Para voltar, é só abrir o projeto no site do Supabase e clicar em *Restore*; os dados não se perdem.

## Estrutura

```
supabase/schema.sql       tabelas + regras de segurança (RLS)
public/index.html         página
public/css/style.css      visual liquid glass
public/js/config.js       URL e anon key do seu Supabase
public/js/i18n.js         textos em inglês e troca de idioma (texto novo na tela? traduza aqui; o teste avisa se faltar)
public/js/logic.js        regras do painel (datas, validação, sequências, estatísticas)
public/js/db.js           conversa com o Supabase
public/js/core.js         menu, login, formulários, avisos, timer
public/js/views-*.js, autocuidado.js   telas
server.js                 servidor local opcional (só entrega a pasta public)
scripts/exportar-sqlite.js   converte o banco do painel antigo
test/                     testes (npm test), incluindo um Supabase falso em memória
```

Para testar sem Supabase: `$env:PAINEL_FAKE='1'; npm start` usa um banco falso, em memória.
