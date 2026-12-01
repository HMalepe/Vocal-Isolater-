.PHONY: test lint serve deploy eval setup smoke
test:
	uv run pytest -q
lint:
	uv run ruff check . && uv run ruff format --check .
serve:
	uv run modal serve modal_app.py
setup:
	uv run modal run modal_app.py::setup
deploy:
	uv run modal deploy modal_app.py
smoke:
	uv run python scripts/smoke_job.py $(FILE)
eval:
	uv run python eval/run_eval.py
