"""3.9: the Claude Code hooks in .claude/hooks keep .env out of reach and run the checks."""

import json
import os
import subprocess
from pathlib import Path

import pytest

from backend.settings import REPO_ROOT

HOOKS = REPO_ROOT / ".claude" / "hooks"


def run_hook(name: str, payload: object, **env: str) -> subprocess.CompletedProcess[str]:
    stdin = payload if isinstance(payload, str) else json.dumps(payload)
    return subprocess.run(
        ["node", str(HOOKS / name)],
        check=False,  # The tests look at the exit code themselves.
        input=stdin,
        capture_output=True,
        text=True,
        env={**os.environ, **env},
        timeout=60,
    )


def env_guard_denies(tool_name: str, tool_input: dict[str, str]) -> bool:
    result = run_hook("protect-env.mjs", {"tool_name": tool_name, "tool_input": tool_input})
    assert result.returncode == 0, result.stderr
    if not result.stdout:
        return False
    decision = json.loads(result.stdout)["hookSpecificOutput"]
    assert decision["hookEventName"] == "PreToolUse"
    assert decision["permissionDecision"] == "deny"
    assert "Ask the owner" in decision["permissionDecisionReason"]
    return True


@pytest.mark.parametrize(
    ("tool_name", "tool_input"),
    [
        ("Write", {"file_path": ".env"}),
        ("Edit", {"file_path": r"C:\Users\someone\accountable\.env"}),
        ("Edit", {"file_path": "/home/someone/accountable/.env"}),
        ("MultiEdit", {"file_path": "frontend/.env"}),
        ("NotebookEdit", {"notebook_path": ".env"}),
        ("Write", {"file_path": ".ENV"}),
        ("Write", {"file_path": ".env."}),
        ("Write", {"file_path": ".env:secret"}),
        ("Bash", {"command": "echo KEY=1 >> .env"}),
        ("Bash", {"command": "cp .env.example .env"}),
        ("Bash", {"command": "sed -i 's/a/b/' ./.env"}),
        ("Bash", {"command": 'printf x > "C:/Users/someone/accountable/.env"'}),
        ("Bash", {"command": "cat .env"}),
        ("PowerShell", {"command": "Set-Content -Path .env -Value x"}),
        ("PowerShell", {"command": "Add-Content '.env' 'KEY=1'"}),
    ],
)
def test_the_env_guard_refuses_any_change_to_env(tool_name, tool_input):
    assert env_guard_denies(tool_name, tool_input)


@pytest.mark.parametrize(
    ("tool_name", "tool_input"),
    [
        ("Write", {"file_path": ".env.example"}),
        ("Write", {"file_path": "my.env"}),
        ("Edit", {"file_path": "docs/dotenv.md"}),
        ("Edit", {"file_path": "backend/settings.py"}),
        ("Bash", {"command": "cat .env.example"}),
        ("Bash", {"command": "npm run check:gitleaks"}),
        ("Bash", {"command": 'node -e "console.log(process.env.HOME)"'}),
        ("PowerShell", {"command": "$env:PATH"}),
    ],
)
def test_the_env_guard_lets_other_files_and_commands_through(tool_name, tool_input):
    assert not env_guard_denies(tool_name, tool_input)


def test_the_env_guard_refuses_a_link_to_env(tmp_path: Path):
    (tmp_path / ".env").write_text("KEY=1\n", encoding="utf-8")
    link = tmp_path / "settings.txt"
    try:
        link.symlink_to(tmp_path / ".env")
    except OSError:
        pytest.skip("this computer doesn't let a user make symbolic links")
    assert env_guard_denies("Write", {"file_path": str(link)})


def test_the_env_guard_blocks_what_it_cannot_read():
    result = run_hook("protect-env.mjs", "not json")
    assert result.returncode == 2
    assert "blocked" in result.stderr


def fake_project(tmp_path: Path, exit_code: int) -> Path:
    """A project whose check:quick prints what concurrently prints, with eslint failing or not."""
    lines = [
        "[prettier] All matched files use Prettier code style!",
        "[prettier] npm run check:prettier exited with code 0",
        "[eslint] frontend/src/a.ts",
        "[eslint]   3:7  error  'x' is assigned a value but never used",
        f"[eslint] npm run check:eslint exited with code {exit_code}",
    ]
    script = f"console.log({json.dumps(chr(10).join(lines))}); process.exit({exit_code});"
    (tmp_path / "check.js").write_text(script, encoding="utf-8")
    package = {"name": "fake", "private": True, "scripts": {"check:quick": "node check.js"}}
    (tmp_path / "package.json").write_text(json.dumps(package), encoding="utf-8")
    return tmp_path


def test_the_stop_hook_sends_back_only_the_failing_steps(tmp_path: Path):
    project = fake_project(tmp_path, exit_code=1)
    result = run_hook(
        "check-on-stop.mjs", {"stop_hook_active": False}, CLAUDE_PROJECT_DIR=str(project)
    )
    assert result.returncode == 0, result.stderr
    output = json.loads(result.stdout)
    assert output["decision"] == "block"
    assert output["reason"].startswith("npm run check:quick failed in eslint.")
    assert "'x' is assigned a value but never used" in output["reason"]
    assert "Prettier code style" not in output["reason"]


def test_the_stop_hook_lets_claude_stop_when_the_checks_pass(tmp_path: Path):
    project = fake_project(tmp_path, exit_code=0)
    result = run_hook(
        "check-on-stop.mjs", {"stop_hook_active": False}, CLAUDE_PROJECT_DIR=str(project)
    )
    assert (result.returncode, result.stdout) == (0, "")


def test_the_stop_hook_blocks_only_once(tmp_path: Path):
    # Claude is stopping again after a block: it may stop, and the checks don't run again.
    project = fake_project(tmp_path, exit_code=1)
    result = run_hook(
        "check-on-stop.mjs", {"stop_hook_active": True}, CLAUDE_PROJECT_DIR=str(project)
    )
    assert (result.returncode, result.stdout) == (0, "")
