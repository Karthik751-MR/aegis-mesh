PY = .venv/bin/python
.PHONY: setup dev backend frontend test lint typecheck build check e2e
setup:
	pyenv local 3.12.14
	test -x $(PY) || pyenv exec python -m venv .venv
	$(PY) -c "import sys; assert sys.prefix != sys.base_prefix and sys.version_info[:3] == (3,12,14)"
	$(PY) -m pip install --upgrade pip
	$(PY) -m pip install -r requirements.lock
	$(PY) -m pip check
	cd frontend && pnpm install --frozen-lockfile
dev:
	$(PY) scripts/dev.py
backend:
	$(PY) -m uvicorn aegis.api.app:create_app --factory --app-dir backend/src --host 127.0.0.1 --port 8000 --no-access-log
frontend:
	cd frontend && pnpm dev
test:
	$(PY) -m pytest -q
	cd frontend && pnpm test
e2e:
	cd frontend && pnpm e2e
lint:
	.venv/bin/ruff check backend tests scripts
	.venv/bin/ruff format --check backend tests scripts
	cd frontend && pnpm lint
typecheck:
	.venv/bin/mypy backend tests scripts
	cd frontend && pnpm typecheck
build:
	cd frontend && pnpm build
check: test lint typecheck build e2e
	$(PY) -m pip check

.PHONY: doctor test-gpu test-camera test-hardware
doctor test-gpu test-hardware:
	$(PY) scripts/hardware.py $@

test-camera:
	$(PY) scripts/hardware.py test-camera
