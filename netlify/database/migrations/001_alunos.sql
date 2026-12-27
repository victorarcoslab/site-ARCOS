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

