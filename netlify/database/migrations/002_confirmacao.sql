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

