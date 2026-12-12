.PHONY: dev down migrate seed test-api test-web health logs monitoring load-test backup restore-drill

dev:
	docker compose up -d --build

monitoring:
	docker compose -f docker-compose.yml -f docker-compose.monitoring.yml up -d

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

load-test:
	docker run --rm --network busflow_backend -v "$$(pwd)/tests/load:/scripts:ro" grafana/k6 run /scripts/search-p95.js
	docker run --rm --network busflow_backend -v "$$(pwd)/tests/load:/scripts:ro" grafana/k6 run /scripts/booking-contention.js

backup:
	powershell -ExecutionPolicy Bypass -File scripts/backup-postgres.ps1

restore-drill:
	powershell -ExecutionPolicy Bypass -File scripts/restore-postgres.ps1

logs:
	docker compose logs -f
