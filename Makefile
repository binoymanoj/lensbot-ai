.DEFAULT_GOAL := help
.PHONY: help env install client-up server-up docker-up docker-up-d docker-down docker-logs docker-clean seed docker-seed build test test-integration typecheck lint audit

-include .env

SHELL := /bin/bash

# Colors (safe for standard ANSI terminals)
BOLD   := \033[1m
DIM    := \033[2m
CYAN   := \033[36m
BLUE   := \033[34m
GREEN  := \033[32m
YELLOW := \033[33m
RESET  := \033[0m

help: ## Show this help screen
	@printf "  $(BOLD)Usage:$(RESET) $(CYAN)make <target>$(RESET)\n"
	@awk '\
		BEGIN { FS = ":.*?## "; section = "" } \
		/^##@/ { \
			section = substr($$0, 5); \
			printf "\n  $(BOLD)$(YELLOW)%s$(RESET)\n", section; \
			next \
		} \
		/^[a-zA-Z0-9_-]+:.*?## / { \
			printf "    $(CYAN)make %-15s$(RESET) %s\n", $$1, $$2 \
		}' Makefile
	@printf "\n"
	@printf "  $(BOLD)Quick Start:$(RESET)\n"
	@printf "    $(DIM)1.$(RESET) $(GREEN)make env$(RESET)          $(DIM)# Configure API keys in root .env$(RESET)\n"
	@printf "    $(DIM)2.$(RESET) $(GREEN)make docker-up$(RESET)    $(DIM)# Run entire stack (client, server, mongo, qdrant)$(RESET)\n"
	@printf "    $(DIM)3.$(RESET) $(GREEN)make docker-seed$(RESET)  $(DIM)# Seed Admin user & Docker KB docs$(RESET)\n"
	@printf "\n"

##@ Setup & Environment
env: ## Create root .env from .env.example if missing
	@if [ ! -f .env ]; then cp .env.example .env && echo "Created .env from .env.example"; else echo ".env already exists"; fi

install: env ## Install pnpm dependencies in both server/ and client/
	cd server && pnpm install
	cd client && pnpm install

##@ Local Development (Hot-Reload)
client-up: env ## Run Next.js 16 frontend locally on :3000 (reads root .env)
	@if [ ! -d client/node_modules ]; then cd client && pnpm install; fi
	cd client && pnpm dev

server-up: env ## Start local Mongo + Qdrant in Docker and run Express API on :8000
	@if echo "$(MONGODB_URI)" | grep -qE "localhost|127\.0\.0\.1"; then docker compose up -d --wait mongo; fi
	@if echo "$(QDRANT_URL)" | grep -qE "localhost|127\.0\.0\.1"; then docker compose up -d --wait qdrant; fi
	@if [ ! -d server/node_modules ]; then cd server && pnpm install; fi
	cd server && pnpm dev

##@ Docker (Full Stack)
docker-up: env ## Single command to build and run everything inside Docker
	docker compose up --build

docker-up-d: env ## Build and run the entire stack inside Docker (detached)
	docker compose up -d --build

docker-down: ## Stop and remove Docker Compose containers
	docker compose down

docker-logs: ## Follow live logs from all Docker Compose services
	docker compose logs -f

docker-clean: ## Stop containers and remove local Mongo/Qdrant volumes
	docker compose down -v --remove-orphans

##@ Database & Knowledge Base
seed: env ## Seed Admin user & KB (against local/configured DBs)
	cd server && pnpm seed

docker-seed: ## Seed Admin user & KB inside running Docker server
	docker compose exec server node dist/scripts/seed.js

##@ Quality, Build & Security
build: ## Build production bundles for both server/ and client/
	cd server && pnpm build
	cd client && NODE_ENV=production pnpm build

typecheck: ## Run TypeScript typechecks across server/ and client/
	cd server && pnpm typecheck
	cd client && pnpm typecheck

test: ## Run server tests and TypeScript typechecks across both apps
	cd server && pnpm typecheck && pnpm test
	cd client && pnpm typecheck

test-integration: ## Tenant isolation tests against local Mongo + Qdrant containers
	docker compose up -d --wait mongo qdrant
	cd server && TEST_MONGODB_URI=mongodb://localhost:27017/lensbot_isolation TEST_QDRANT_URL=http://localhost:6333 pnpm test

lint: ## Run ESLint across server/ and client/
	cd server && pnpm lint
	cd client && pnpm lint

audit: ## Run pnpm security vulnerability audit across server/ and client/
	cd server && pnpm audit
	cd client && pnpm audit
