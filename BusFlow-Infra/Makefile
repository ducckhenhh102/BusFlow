.PHONY: dev down migrate seed test-api test-web health logs

dev:
	docker compose up -d --build

down:
	docker compose down

migrate:
	docker compose exec api npx prisma migrate deploy

seed:
	docker compose exec api npm run seed

test-api:
	docker compose exec api npm run test:e2e

health:
	@echo "api:    " && curl -fsS http://localhost:4000/health && echo
	@echo "user:   " && curl -fsS -o /dev/null -w "%{http_code}\n" http://localhost:8080
	@echo "admin:  " && curl -fsS -o /dev/null -w "%{http_code}\n" http://localhost:8081
	@echo "landing:" && curl -fsS -o /dev/null -w "%{http_code}\n" http://localhost:3000

logs:
	docker compose logs -f
