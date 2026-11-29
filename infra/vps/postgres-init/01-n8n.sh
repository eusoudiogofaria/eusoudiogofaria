#!/bin/bash
# Cria o banco do n8n com usuário próprio. O Chatwoot usa o usuário postgres
# (precisa criar as extensões pgvector, pgcrypto e pg_stat_statements).
set -e
psql -v ON_ERROR_STOP=1 --username postgres <<SQL
CREATE USER n8n WITH PASSWORD '${N8N_DB_PASSWORD}';
CREATE DATABASE n8n OWNER n8n;
CREATE DATABASE chatwoot;
SQL
