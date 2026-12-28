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
	$(PY) -m uvicorn aegis.api.app:create_app --factory --app-dir backend/src --host 127.0.0.1 --port 8000 --no-access-log --no-proxy-headers
frontend:
	cd frontend && pnpm dev
test:
	$(PY) -m pytest -q
	cd frontend && pnpm test
e2e:
	cd frontend && pnpm e2e
lint:
	.venv/bin/ruff check backend tests scripts db_tests
	.venv/bin/ruff format --check backend tests scripts db_tests
	cd frontend && pnpm lint
typecheck:
	.venv/bin/mypy backend tests scripts db_tests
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

DB_COMMANDS = create-admin sessions-cleanup db-up db-down db-status db-migrate db-current db-history db-check
.PHONY: $(DB_COMMANDS) test-db
$(DB_COMMANDS):
	PYTHONPATH=backend/src $(PY) -m scripts.db $@
test-db:
	$(PY) -m pytest -q db_tests

.PHONY: test-auth
test-auth:
	$(PY) -m pytest -q db_tests/test_auth.py
	PYTHONPATH=backend/src $(PY) -m scripts.auth_browser

.PHONY: test-governance test-policies test-consent
test-governance:
	$(PY) -m pytest -q tests/test_policy.py db_tests/test_governance.py
test-policies:
	$(PY) -m pytest -q tests/test_policy.py
test-consent:
	$(PY) -m pytest -q db_tests/test_governance.py -k consent

AI_COMMANDS = ai-doctor ai-status ai-start ai-stop ai-models ai-smoke ai-benchmark
.PHONY: $(AI_COMMANDS) test-ai
$(AI_COMMANDS):
	PYTHONPATH=backend/src $(PY) -m scripts.ai $@
test-ai:
	$(PY) -m pytest -q tests/test_ai.py db_tests/test_ai_api.py
	cd frontend && pnpm exec vitest run src/Models.test.tsx

.PHONY: test-ai-live
test-ai-live:
	AEGIS_TEST_LIVE_AI=1 PYTHONPATH=backend/src $(PY) -m scripts.auth_browser

BENCHMARK_COMMANDS = benchmark-validate benchmark-smoke benchmark-baseline benchmark-report
.PHONY: $(BENCHMARK_COMMANDS) test-benchmark
$(BENCHMARK_COMMANDS):
	PYTHONPATH=backend/src $(PY) -m scripts.evaluate $(patsubst benchmark-%,%,$@)
test-benchmark:
	$(PY) -m pytest -q tests/test_evaluation.py tests/test_optimization.py db_tests/test_experiments.py
	cd frontend && pnpm exec vitest run src/Benchmark.test.tsx

OPTIMIZATION_COMMANDS = benchmark-audit benchmark-experiment-smoke benchmark-experiments benchmark-compare benchmark-model-smoke benchmark-model
.PHONY: $(OPTIMIZATION_COMMANDS)
$(OPTIMIZATION_COMMANDS):
	PYTHONPATH=backend/src $(PY) -m scripts.optimize $(patsubst benchmark-%,%,$@)

.PHONY: test-recovery test-verification recovery-demo benchmark-hybrid benchmark-hybrid-report
test-verification:
	$(PY) -m pytest -q tests/test_recovery.py
test-recovery: test-verification
	$(PY) -m pytest -q db_tests/test_recovery_api.py
recovery-demo benchmark-hybrid benchmark-hybrid-report:
	PYTHONPATH=backend/src $(PY) -m scripts.hybrid $@

.PHONY: test-playground test-playground-e2e test-playground-live
test-playground:
	$(PY) -m pytest -q tests/test_playground.py db_tests/test_playground_api.py
	cd frontend && pnpm exec vitest run src/recovery
test-playground-e2e:
	AEGIS_TEST_PLAYGROUND=1 PYTHONPATH=backend/src $(PY) -m scripts.auth_browser
test-playground-live:
	AEGIS_TEST_PLAYGROUND=1 AEGIS_TEST_LIVE_AI=1 PYTHONPATH=backend/src $(PY) -m scripts.auth_browser

.PHONY: test-accessibility test-visual
test-accessibility test-visual:
	AEGIS_UI_GATE=$@ PYTHONPATH=backend/src $(PY) -m scripts.auth_browser

.PHONY: test-camera-unit test-camera-e2e test-vision benchmark-vision-synthetic
test-camera-unit:
	cd frontend && pnpm exec vitest run src/rewind
test-camera-e2e benchmark-vision-synthetic:
	AEGIS_UI_GATE=$@ PYTHONPATH=backend/src $(PY) -m scripts.auth_browser
test-vision: test-camera-unit
	$(PY) -m pytest -q db_tests/test_preview.py
	$(MAKE) test-camera-e2e

.PHONY: test-marker test-spatial test-tracking test-rewind test-rewind-e2e benchmark-markers benchmark-vision-stress generate-markers
test-marker test-spatial test-tracking: test-camera-unit
	cd frontend && pnpm exec node tools/print-check.mjs
test-rewind: test-marker
	$(PY) -m pytest -q db_tests/test_preview.py
	$(MAKE) test-rewind-e2e
test-rewind-e2e:
	AEGIS_UI_GATE=$@ PYTHONPATH=backend/src $(PY) -m scripts.auth_browser
benchmark-markers:
	cd frontend && pnpm exec node tools/benchmark.mjs
benchmark-vision-stress:
	cd frontend && pnpm exec node tools/stress.mjs
generate-markers:
	cd frontend && pnpm exec node tools/generate.mjs

.PHONY: test-observation-quality test-vision-robustness benchmark-vision-robustness benchmark-vision-development benchmark-vision-reliability
test-observation-quality: test-camera-unit
test-vision-robustness: test-observation-quality
	AEGIS_UI_GATE=test-vision-robustness PYTHONPATH=backend/src $(PY) -m scripts.auth_browser
benchmark-vision-development:
	cd frontend && pnpm exec node tools/robustness.mjs diagnose && pnpm exec node tools/robustness.mjs adaptive && pnpm exec node tools/robustness.mjs development && pnpm exec node tools/robustness.mjs trial
benchmark-vision-robustness:
	cd frontend && pnpm exec node tools/robustness.mjs evaluation
benchmark-vision-reliability:
	cd frontend && pnpm exec node tools/stress.mjs --reliability
.PHONY: benchmark-markers-contrast
benchmark-markers-contrast:
	cd frontend && pnpm exec node tools/benchmark.mjs --contrast

.PHONY: test-multimodal test-vision-language test-object-registration audit-vision-benchmark
test-multimodal:
	$(PY) -m pytest -q tests/test_multimodal.py db_tests/test_ai_api.py
test-vision-language:
	$(PY) -m pytest -q tests/test_vision_language.py
test-object-registration:
	cd frontend && pnpm exec vitest run src/rewind/Registration.test.tsx
	AEGIS_UI_GATE=test-object-registration PYTHONPATH=backend/src $(PY) -m scripts.auth_browser
audit-vision-benchmark:
	PYTHONPATH=backend/src $(PY) -m scripts.audit_vision

VLM_COMMANDS = benchmark-vlm-smoke benchmark-vlm-grounding benchmark-vlm-development benchmark-vlm-report
.PHONY: $(VLM_COMMANDS) test-vision-inference-live test-vision-inference
$(VLM_COMMANDS):
	PYTHONPATH=backend/src $(PY) -m scripts.vlm $(patsubst benchmark-vlm-%,%,$@)
test-vision-inference-live:
	PYTHONPATH=backend/src $(PY) -m scripts.vlm live
test-vision-inference:
	$(PY) -m pytest -q tests/test_vlm.py
	AEGIS_UI_GATE=test-vision-inference PYTHONPATH=backend/src $(PY) -m scripts.auth_browser

.PHONY: benchmark-vlm-comparison audit-vlm-comparison test-vision-browser-live test-vision-decisions test-vlm-comparison report-vlm-comparison
audit-vlm-comparison:
	PYTHONPATH=backend/src $(PY) -m scripts.compare_vlm audit
benchmark-vlm-comparison:
	PYTHONPATH=backend/src $(PY) -m scripts.compare_vlm run
report-vlm-comparison:
	PYTHONPATH=backend/src $(PY) -m scripts.comparison_report
test-vision-browser-live:
	AEGIS_UI_GATE=test-vision-browser-live AEGIS_TEST_LIVE_AI=1 PYTHONPATH=backend/src $(PY) -m scripts.auth_browser
test-vision-decisions test-vlm-comparison:
	$(PY) -m pytest -q tests/test_visual_decisions.py tests/test_vlm.py
.PHONY: test-vision-browser-offline
test-vision-browser-offline:
	AEGIS_UI_GATE=test-vision-browser-offline AEGIS_TEST_LIVE_AI=1 PYTHONPATH=backend/src $(PY) -m scripts.auth_browser

.PHONY: benchmark-object-identification report-object-identification
benchmark-object-identification:
	PYTHONPATH=backend/src $(PY) -m scripts.object_benchmark run
report-object-identification:
	PYTHONPATH=backend/src $(PY) -m scripts.object_benchmark report

.PHONY: test-semantic-registration test-object-registration-live test-object-registration-offline test-identity-conflicts
test-semantic-registration: test-identity-conflicts
	.venv/bin/pytest -q tests/test_identity.py
	AEGIS_UI_GATE=$@ PYTHONPATH=backend/src $(PY) -m scripts.auth_browser
test-identity-conflicts:
	cd frontend && pnpm exec vitest run src/rewind/identity.test.tsx
test-object-registration-live test-object-registration-offline:
	AEGIS_UI_GATE=$@ AEGIS_TEST_LIVE_AI=1 PYTHONPATH=backend/src $(PY) -m scripts.auth_browser
