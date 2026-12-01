.PHONY: test lint serve deploy eval
test:
	uv run pytest -q
lint:
	uv run ruff check . && uv run ruff format --check .
serve:
	uv run modal serve app.py
deploy:
	uv run modal deploy app.py
eval:
	uv run python eval/run_eval.py
