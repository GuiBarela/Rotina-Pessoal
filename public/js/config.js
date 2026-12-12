// Ligação com o seu projeto do Supabase.
// Pegue os dois valores em: Supabase > Project Settings > API (ou "Data API" / "API Keys").
// A anon key (ou publishable key) pode ficar aqui: quem protege os dados são as regras (RLS) do supabase/schema.sql.
// NUNCA coloque aqui a service_role key nem a senha do banco.
window.PAINEL_CONFIG = {
  supabaseUrl: 'https://SEU-PROJETO.supabase.co',
  supabaseAnonKey: 'COLE_AQUI_A_ANON_KEY',
};
