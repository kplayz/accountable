"""3.9: the Claude Code hooks in .claude/hooks keep .env out of reach, run the checks and keep the
reviewer subagent to commands that only read."""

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


def reviewer_guard_denies(command: str, tool_name: str = "Bash") -> bool:
    payload = {"tool_name": tool_name, "tool_input": {"command": command}}
    result = run_hook("reviewer-read-only.mjs", payload)
    assert result.returncode == 0, result.stderr
    if not result.stdout:
        return False
    decision = json.loads(result.stdout)["hookSpecificOutput"]
    assert decision["hookEventName"] == "PreToolUse"
    assert decision["permissionDecision"] == "deny"
    assert "Use Read, Grep or Glob instead" in decision["permissionDecisionReason"]
    return True


@pytest.mark.parametrize(
    "command",
    [
        "git diff main...HEAD",
        "git log --oneline main..HEAD",
        "git show 097ad12 --stat",
        "git --no-pager log -5 --format='%h %s'",
        'git log --format="%h %an: %s" --grep="Deploy: harness improved"',
        "git -C frontend log -3",
        "git branch --show-current",
        "git branch --list 'dark*'",
        "git branch --contains 097ad12",
        'git grep -n "def " -- backend',
        "git diff --name-only main | grep '\\.py$'",
        "git diff --output-indicator-new=+ main",
        "git status --short 2>/dev/null; git log -1 2>&1",
        "grep -rn 'TODO' backend frontend/src | head -20",
        "rg --type py -n 'async def' backend",
        "find docs -name '*.md'",
        "ls docs/changes && cat docs/REVIEW.md",
        "cd frontend && git diff main -- src | wc -l",
        "sort -u names.txt | uniq -c | sort -rn",
        "grep -c '$(' backend/main.py",
        "ls docs/*.md",
        "git show 'HEAD@{1}' --stat",
        'git grep -n "\\$total" -- backend',
    ],
)
def test_the_reviewer_guard_lets_commands_that_read_through(command):
    assert not reviewer_guard_denies(command)


@pytest.mark.parametrize(
    "command",
    [
        "rm -rf frontend",
        "git checkout main",
        "git commit -am 'review fixes'",
        "git stash",
        "git branch review-notes",
        "git branch -D main",
        "git branch --sort=-committerdate review-notes",
        "git diff --output=changes.patch",
        "git log --out=log.txt",
        "git log --out\\\nput=log.txt",
        "git grep -nOrm TODO",
        "git grep --open-files-in-pager=rm TODO",
        "git -c core.pager=rm log",
        "GIT_EXTERNAL_DIFF=rm git diff",
        "git diff > changes.patch",
        "git log >&2changes.txt",
        "cat notes.md >> REVIEW.md",
        "git diff | tee changes.patch",
        "echo $(rm notes.md)",
        "echo `rm notes.md`",
        'echo "$(rm notes.md)"',
        "cat <<EOF",
        "(rm notes.md)",
        "ls; touch notes.md",
        "ls\nrm notes.md",
        "find . -name '*.pyc' -delete",
        "find . -exec rm {} \\;",
        "rg --pre rm TODO",
        "sort -o sorted.txt names.txt",
        "sort --output=sorted.txt names.txt",
        "uniq names.txt unique.txt",
        "sed -i 's/a/b/' backend/main.py",
        "xargs rm",
        "/bin/rm notes.md",
        "npm test",
        "uv run pytest",
        "cat 'unclosed",
        "git diff --outpu{t,t}=changes.patch",
        "find . -dele{te,te}",
        "git diff --out${X}put=changes.patch",
        'git diff "--out${X}put=changes.patch"',
        "git diff $OUTPUT",
        "git diff $'--output'=changes.patch",
    ],
)
def test_the_reviewer_guard_refuses_commands_that_could_change_something(command):
    assert reviewer_guard_denies(command)


def test_the_reviewer_guard_refuses_powershell():
    assert reviewer_guard_denies("Get-ChildItem", tool_name="PowerShell")


def test_the_reviewer_guard_leaves_other_tools_alone():
    result = run_hook("reviewer-read-only.mjs", {"tool_name": "Read", "tool_input": {}})
    assert (result.returncode, result.stdout) == (0, "")


def test_the_reviewer_guard_blocks_what_it_cannot_read():
    result = run_hook("reviewer-read-only.mjs", "not json")
    assert result.returncode == 2
    assert "blocked" in result.stderr
