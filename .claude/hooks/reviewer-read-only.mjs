// Claude Code runs this before each shell command of the reviewer subagent (see
// .claude/agents/reviewer.md). The reviewer only reads, so this lets through only commands that read:
// git's commands for looking at history and changes, and the usual tools for listing and searching.
//
// It only sees the command's text, so it refuses whatever it can't be sure of: a redirection into a
// file, a command inside another, a variable set in front of a command, and any program or option
// not listed here. The reviewer still has Read, Grep and Glob for anything this refuses.
//
// It checks each word as written, so it also refuses what the shell would rewrite before running:
// a `$` outside single quotes, such as $X, ${X} or $'...', and an unquoted `{` or `}`, since
// --outpu{t,t}=x becomes --output=x. A wildcard such as `*` is allowed: it only becomes the names
// of files that are already there.

import { readFileSync } from "node:fs";

// The pieces of a command line, tried in this order at each position. Anything else, such as
// `<`, `>` into a file, `(`, a backtick, `$` or `{`, matches none of them and the command is refused.
const PIECES = [
  // Output thrown away, or sent to the other stream, writes no file.
  ["harmless", /(?:[0-9]*>&[0-9]|(?:[0-9]*|&)>\s*\/dev\/null)(?![^\s|&;])/y],
  ["space", /[ \t]+/y],
  ["separator", /\r?\n|&&|\|\||[|;&]/y],
  ["word", /'[^']*'/y],
  ["word", /"(?:[^"\\`$]|\\[\s\S])*"/y],
  ["word", /\\[\s\S]/y],
  ["word", /[^\s'"\\|&;<>()`${}]+/y],
];

const GIT_READS = new Set([
  "diff",
  "log",
  "show",
  "status",
  "grep",
  "blame",
  "shortlog",
  "ls-files",
  "ls-tree",
  "cat-file",
  "rev-parse",
  "rev-list",
  "merge-base",
  "describe",
  "range-diff",
  "branch",
]);

// git branch only lists with these. With one of the list-mode options, the other words are
// patterns to match; without one, a word would be the name of a new branch.
const BRANCH_LISTS = new Set(["--show-current", "-a", "--all", "-r", "--remotes", "-v", "-vv"]);
const BRANCH_LIST_MODE = new Set([
  "-l",
  "--list",
  "--contains",
  "--no-contains",
  "--merged",
  "--no-merged",
  "--points-at",
]);

// find's actions that run a program, delete or write a file.
const FIND_WRITES = new Set([
  "-exec",
  "-execdir",
  "-ok",
  "-okdir",
  "-delete",
  "-fprint",
  "-fprint0",
  "-fprintf",
  "-fls",
]);

const anything = () => true;

// git and the GNU tools take any unambiguous start of a long option, such as --out for --output.
function isLongOption(arg, longName) {
  const name = arg.split("=")[0];
  return name.length > 2 && longName.startsWith(name);
}

// A group of short options, such as -nO, as opposed to a long one or a plain word.
const hasShortOption = (arg, letter) => /^-[^-]/.test(arg) && arg.includes(letter);

function branchOnlyLists(args) {
  const options = args.filter((arg) => arg.startsWith("-")).map((arg) => arg.split("=")[0]);
  const listing = options.every((name) => BRANCH_LISTS.has(name) || BRANCH_LIST_MODE.has(name));
  const hasNames = args.some((arg) => !arg.startsWith("-"));
  return listing && (!hasNames || options.some((name) => BRANCH_LIST_MODE.has(name)));
}

// git's own options before the subcommand: only these, since -c and the rest can set a program
// for git to run.
function afterGitOptions(args) {
  let at = 0;
  while (["--no-pager", "-P", "-C"].includes(args[at])) at += args[at] === "-C" ? 2 : 1;
  return args.slice(at);
}

function gitOnlyReads(args) {
  const [subcommand, ...rest] = afterGitOptions(args);
  if (!GIT_READS.has(subcommand)) return false;
  if (rest.some((arg) => isLongOption(arg, "--output"))) return false;
  if (subcommand === "branch") return branchOnlyLists(rest);
  // git grep -O opens the files it finds in a program of the caller's choosing.
  if (subcommand === "grep") {
    return !rest.some(
      (arg) => isLongOption(arg, "--open-files-in-pager") || hasShortOption(arg, "O"),
    );
  }
  return true;
}

// The programs the reviewer may run, each with a check that its arguments only read.
const READERS = {
  git: gitOnlyReads,
  cat: anything,
  head: anything,
  tail: anything,
  wc: anything,
  ls: anything,
  pwd: anything,
  cd: anything,
  echo: anything,
  cut: anything,
  tr: anything,
  diff: anything,
  grep: anything,
  // rg --pre runs a program on each file.
  rg: (args) => !args.some((arg) => isLongOption(arg, "--pre")),
  find: (args) => !args.some((arg) => FIND_WRITES.has(arg)),
  sort: (args) =>
    !args.some(
      (arg) =>
        isLongOption(arg, "--output") ||
        isLongOption(arg, "--compress-program") ||
        hasShortOption(arg, "o"),
    ),
  // uniq writes to its second file, so it may only read from a pipe.
  uniq: (args) => args.every((arg) => arg.startsWith("-") || /^\d+$/.test(arg)),
};

const REASON =
  "The reviewer only reads, so it may run only these, joined by |, && or ;, with no redirection " +
  "into a file, and with no $ or { outside single quotes: " +
  `git ${[...GIT_READS].join(", ")} (branch only to list), and ` +
  `${Object.keys(READERS)
    .filter((program) => program !== "git")
    .join(", ")}. Use Read, Grep or Glob instead.`;

function nextPiece(line, at) {
  for (const [kind, pattern] of PIECES) {
    pattern.lastIndex = at;
    const match = pattern.exec(line);
    if (match) return { kind, text: match[0] };
  }
  return null;
}

function unquote(text) {
  if (text.startsWith("'")) return text.slice(1, -1);
  // Outside single quotes the shell drops a backslash before a newline, joining the two lines into
  // one word, so --out\ and put=x on the next line make --output=x.
  const unescaped = text.replace(/\\\n/g, "").replace(/\\([\s\S])/g, "$1");
  return text.startsWith('"') ? unescaped.slice(1, -1) : unescaped;
}

// The simple commands in a command line, each as its list of words, or null if the line has
// anything this can't read for certain.
function simpleCommands(line) {
  const commands = [[]];
  let word = null;
  for (let at = 0; at < line.length;) {
    const piece = nextPiece(line, at);
    if (!piece) return null;
    at += piece.text.length;
    if (piece.kind === "word") {
      word = (word ?? "") + unquote(piece.text);
      continue;
    }
    if (word !== null) commands.at(-1).push(word);
    word = null;
    if (piece.kind === "separator") commands.push([]);
  }
  if (word !== null) commands.at(-1).push(word);
  return commands.filter((words) => words.length > 0);
}

function onlyReads(line) {
  const commands = simpleCommands(line);
  return (
    commands !== null &&
    commands.every(
      ([program, ...args]) => Object.hasOwn(READERS, program) && READERS[program](args),
    )
  );
}

function refuses({ tool_name, tool_input = {} }) {
  // The reviewer reads through Bash; its tool list leaves PowerShell out.
  if (tool_name === "PowerShell") return true;
  return tool_name === "Bash" && !onlyReads(tool_input.command ?? "");
}

try {
  if (refuses(JSON.parse(readFileSync(0, "utf8")))) {
    const output = {
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: REASON,
      },
    };
    process.stdout.write(JSON.stringify(output));
  }
} catch (error) {
  // Exit code 2 blocks the tool call: if this hook can't tell, the command doesn't run.
  process.stderr.write(
    `The reviewer's guard couldn't read the tool call, so it blocked it: ${error}\n`,
  );
  process.exit(2);
}
