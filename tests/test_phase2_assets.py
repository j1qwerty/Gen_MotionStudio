"""Phase 2 — built-in starter asset tests (studio-prompt.md section 10).

Verifies the shipped starter library meets REQ ASSET-1/ASSET-2 and the
user's asset-count instructions (40 styles; 10+10+10+10 characters;
20 effects; 20 animations; procedural sounds + external-generation
prompts; ≥20 palettes), that EVERY asset ships both its generation
prompt and final code (REQ PROMPT-4), and that prompts are portable
(role/task/contract, no app-specific markup).
"""
import re
import unittest
from collections import Counter

from api import builtin
from api import characters_builtin as cb
from api import elements


class Phase2AssetTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.assets = builtin.all_assets()
        cls.by_kind = {}
        for a in cls.assets:
            cls.by_kind.setdefault(a["kind"], []).append(a)

    def test_required_asset_counts(self):
        """The user-specified starter counts are all present."""
        self.assertEqual(len(self.by_kind.get("style", [])), 40)
        self.assertEqual(len(cb.MALE), 10)
        self.assertEqual(len(cb.FEMALE), 10)
        self.assertEqual(len(cb.FICTIONAL), 10)
        self.assertEqual(len(cb.CREATURES), 10)
        self.assertEqual(len(self.by_kind.get("character", [])), 40)
        self.assertEqual(len(self.by_kind.get("effect", [])), 20)
        self.assertEqual(len(self.by_kind.get("animation", [])), 20)
        self.assertGreaterEqual(len(self.by_kind.get("palette", [])), 20)
        # sounds: procedural score code + a detailed external-generation prompt each
        sounds = self.by_kind.get("sound", [])
        self.assertGreaterEqual(len(sounds), 15)
        self.assertTrue(all(s.get("code") for s in sounds))
        self.assertTrue(all(s.get("data", {}).get("external_prompt") for s in sounds))

    def test_every_asset_has_prompt_and_code(self):
        """REQ PROMPT-4: every built-in asset stores its detailed generation
        prompt AND its final code (visible in the library)."""
        for a in self.assets:
            self.assertTrue(a.get("prompt", "").strip(),
                            f"{a['id']} ({a['kind']}) has no prompt")
            self.assertTrue(a.get("code", "").strip(),
                            f"{a['id']} ({a['kind']}) has no code")
            self.assertIn("MotionStudio", a["prompt"])
            # portable prompt: role + task, fenced code contract (REQ PROMPT-1)
            self.assertIn("motion graphics programmer", a["prompt"].lower())
            self.assertNotIn("<script", a["prompt"])

    def test_asset_ids_unique_and_stable(self):
        ids = [a["id"] for a in self.assets]
        self.assertEqual(len(ids), len(set(ids)), "duplicate asset ids")
        # ids are deterministic so library references survive reseeds
        self.assertTrue(all(re.fullmatch(r"b[a-z]{4}\d{3}", i) for i in ids))

    def test_characters_reference_pattern(self):
        """Characters follow the reference motion-language pattern: primitives
        drawn from a palette dict, live idle details (blink), enter/exit."""
        code = cb.character_program(cb.MALE[0])
        if isinstance(code, tuple):  # (program, description) in some builds
            code = code[0]
        for needle in ("def draw(canvas", "P[", "is_blinking"):
            self.assertIn(needle, code, f"character program missing {needle!r}")

    def test_all_asset_code_compiles(self):
        """Every built-in asset's code is valid Python (sandbox-compatible)."""
        for a in self.assets:
            try:
                compile(a["code"], a["id"], "exec")
            except SyntaxError as e:
                self.fail(f"{a['id']} code does not compile: {e}")

    def test_kind_coverage_matches_library(self):
        """Assets cover every element kind the library knows (elements.KINDS)."""
        missing = set(elements.KINDS) - set(self.by_kind)
        self.assertEqual(missing, set(),
                         f"no built-in assets for kinds: {missing}")


if __name__ == "__main__":
    unittest.main()
