-- Destination only. Keep the account tables outside PostgREST. No user data in Git.
BEGIN;
CREATE SCHEMA arcos_private;
REVOKE ALL ON SCHEMA arcos_private FROM PUBLIC, anon, authenticated;
SET LOCAL search_path = arcos_private, pg_catalog;
CREATE TABLE arcos_alunos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 usuario text UNIQUE NOT NULL CHECK (usuario ~ '^[a-z0-9][a-z0-9._-]{2,31}$'),
 senha text NOT NULL,
 resgate text NOT NULL,
 dados jsonb NOT NULL DEFAULT '{}'::jsonb,
 versao integer NOT NULL DEFAULT 0,
 criado timestamptz NOT NULL DEFAULT now(),
 atualizado timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE arcos_sessoes (
 chave text PRIMARY KEY,
 aluno uuid NOT NULL REFERENCES arcos_alunos(id) ON DELETE CASCADE,
 expira timestamptz NOT NULL DEFAULT (now() + interval '30 days')
);
CREATE INDEX arcos_sessoes_expira ON arcos_sessoes(expira);
CREATE INDEX arcos_sessoes_aluno ON arcos_sessoes(aluno);
CREATE TABLE arcos_tentativas (
 alvo text PRIMARY KEY,
 vence timestamptz NOT NULL,
 n integer NOT NULL
);


ALTER TABLE arcos_alunos ADD COLUMN email_hash text UNIQUE,
 ADD COLUMN identidade text UNIQUE, ADD COLUMN confirmado_em timestamptz,
 ADD COLUMN anterior boolean NOT NULL DEFAULT true;
ALTER TABLE arcos_alunos ALTER COLUMN anterior SET DEFAULT false;
ALTER TABLE arcos_alunos ADD CONSTRAINT arcos_confirmacao CHECK (
 (anterior AND email_hash IS NULL AND identidade IS NULL AND confirmado_em IS NULL)
 OR (NOT anterior AND email_hash IS NOT NULL AND identidade IS NOT NULL AND confirmado_em IS NOT NULL)
);
CREATE TABLE arcos_pedidos_email (
 tentativa text PRIMARY KEY, email_hash text NOT NULL,
 usado boolean NOT NULL DEFAULT false, identidade text,
 criado timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX arcos_pedidos_endereco ON arcos_pedidos_email(email_hash,criado);
CREATE INDEX arcos_pedidos_expira ON arcos_pedidos_email(criado);
CREATE TABLE arcos_ativacoes (
 chave text PRIMARY KEY, email_hash text UNIQUE NOT NULL, identidade text UNIQUE NOT NULL,
 expira timestamptz NOT NULL DEFAULT now()+interval '30 minutes'
);
CREATE INDEX arcos_ativacoes_expira ON arcos_ativacoes(expira);
CREATE TABLE IF NOT EXISTS arcos_captchas (
 chave text PRIMARY KEY,
 resposta text NOT NULL,
 expira timestamptz NOT NULL DEFAULT (now() + interval '5 minutes')
);
CREATE INDEX IF NOT EXISTS arcos_captchas_expira ON arcos_captchas(expira);


REVOKE ALL ON ALL TABLES IN SCHEMA arcos_private FROM PUBLIC, anon, authenticated;
COMMIT;
