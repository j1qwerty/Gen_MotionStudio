"""Shared pytest configuration: phase markers and per-phase test selection.

Every test file is tagged with the studio-prompt.md phase it verifies:

- phase1  — core app: elements/prompts/library/versioning/engine (test_api,
            test_program, test_renderer, and the module-level suites here)
- phase2  — built-in starter assets (test_phase2_assets)
- phase3  — LLM API providers/models/stage defaults (test_ai)
- phase4  — generation CLI + standalone preview (test_cli)
- phase5  — external coding-agent CLI tools (test_tools)

Run one phase with `pytest -m phaseN` (see TESTS.md). Unknown markers are
treated as errors so a typo cannot silently deselect everything.
"""
import pytest


def pytest_configure(config):
    for n in (1, 2, 3, 4, 5):
        config.addinivalue_line(
            "markers", f"phase{n}: tests for studio-prompt phase {n}")


def pytest_collection_modifyitems(config, items):
    """Auto-tag files that do not declare a phase marker themselves.

    File → phase mapping (single source of truth for `pytest -m phaseN`):
    """
    file_phase = {
        "test_api.py": "phase1",
        "test_program.py": "phase1",
        "test_renderer.py": "phase1",
        "test_phase2_assets.py": "phase2",
        "test_ai.py": "phase3",
        "test_cli.py": "phase4",
        "test_tools.py": "phase5",
    }
    for item in items:
        name = item.nodeid.split("/")[-1].split("::")[0]
        phase = file_phase.get(name)
        if phase:
            marker = getattr(pytest.mark, phase)
            item.add_marker(marker)
