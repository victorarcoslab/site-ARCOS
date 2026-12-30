#!/bin/sh
# Testa ranking.sql num Postgres descartável, criado e apagado aqui. Não toca no Supabase.
# As contas "teste-N" só existem nesse banco. Uso: sh ranking/teste.sh   (precisa de initdb, pg_ctl, psql e node)
set -eu
cd "$(dirname "$0")/.."
bin=${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | tail -1)}
dir=$(mktemp -d)
como() { if [ "$(id -u)" = 0 ]; then chown -R nobody "$dir"; su -s /bin/sh nobody -c "$1"; else sh -c "$1"; fi; }
trap 'como "$bin/pg_ctl -D $dir/d -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
como "$bin/initdb -D $dir/d -U postgres -A trust --locale=C.UTF-8 >/dev/null && $bin/pg_ctl -D $dir/d -o \"-k $dir -c listen_addresses=''\" -l $dir/log -w start >/dev/null"
sql() { psql -X -q -v ON_ERROR_STOP=1 -h "$dir" -U postgres "$@"; }
sql <<'S'
CREATE ROLE anon; CREATE ROLE authenticated;
CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO anon, authenticated;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email_confirmed_at timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('teste.aluno', true), '')::uuid $$;
CREATE TABLE public.perfis (aluno uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, usuario text, apelido text);
S
sql -f ranking/ranking.sql
node ranking/carga.cjs > "$dir/carga.sql"
sql -f "$dir/carga.sql"
sql -f ranking/teste.sql
