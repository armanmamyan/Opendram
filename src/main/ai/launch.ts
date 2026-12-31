import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { accessSync, constants, readdirSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { StringDecoder } from "node:string_decoder";
import { AiError, plainText } from "./errors.ts";

/** Everything needed to start one AI tool. */
export interface LaunchTarget {
  command: string;
  /** Extra arguments the user configured. */
  extraArgs: string[];
  env: NodeJS.ProcessEnv;
}

const isWindows = process.platform === "win32";

/** Turns a leading `~` into the home folder. */
export function expandHome(raw: string, home = os.homedir()): string {
  const p = raw.trim();
  if (p === "~") return home;
  return /^~[\\/]/.test(p) ? path.join(home, p.slice(2)) : p;
}

/** Splits `--a "b c"` like a shell, but never expands or runs anything. */
export function splitArgs(raw: string): string[] {
  const out: string[] = [];
  let current = "";
  let started = false;
  let quote: string | null = null;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]!;
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      started = true;
    } else if (/\s/.test(ch)) {
      if (started) out.push(current);
      current = "";
      started = false;
    } else {
      current += ch;
      started = true;
    }
  }
  if (quote) throw new AiError("BAD_LAUNCH_ARGS");
  if (started) out.push(current);
  return out;
}

/** Places CLIs install themselves that a desktop app's PATH often misses. */
function commonBins(home: string): string[] {
  if (isWindows) {
    const roaming = process.env["APPDATA"];
    const local = process.env["LOCALAPPDATA"];
    return [
      ...(roaming ? [path.join(roaming, "npm")] : []),
      ...(local
        ? [
            path.join(local, "cursor-agent"),
            path.join(local, "Microsoft", "WinGet", "Links"),
          ]
        : []),
      path.join(home, ".local", "bin"),
      path.join(home, ".bun", "bin"),
      path.join(home, ".volta", "bin"),
      path.join(home, "scoop", "shims"),
    ];
  }
  const dirs = [
    ".local/bin",
    ".bun/bin",
    ".npm-global/bin",
    ".volta/bin",
    ".cargo/bin",
    ".opencode/bin",
    ".claude/local",
    ".grok/bin",
    "Library/pnpm",
    ".local/share/pnpm",
  ].map((d) => path.join(home, d));
  // nvm keeps one bin folder per Node version; newest first.
  try {
    const root = path.join(home, ".nvm", "versions", "node");
    const versions = readdirSync(root).sort((a, b) =>
      b.localeCompare(a, "en", { numeric: true }),
    );
    dirs.push(...versions.map((v) => path.join(root, v, "bin")));
  } catch {
    // No nvm here.
  }
  return [...dirs, "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"];
}

let shellPath: Promise<string> | null = null;

/**
 * macOS and Linux start desktop apps with a bare PATH, so the user's login
 * shell is asked once for the real one.
 */
function loginShellPath(): Promise<string> {
  shellPath ??= new Promise((resolve) => {
    const shell = process.env["SHELL"];
    if (isWindows || !shell || !path.isAbsolute(shell)) return resolve("");
    const mark = "__OPENDRAM_PATH__";
    const child = spawn(
      shell,
      ["-ilc", `printf '%s%s%s' '${mark}' "$PATH" '${mark}'`],
      {
        stdio: ["ignore", "pipe", "ignore"],
        detached: true,
        env: baseEnv(),
      },
    );
    let out = "";
    const finish = () => {
      clearTimeout(timer);
      const found = out.split(mark)[1] ?? "";
      resolve(found.includes("/") ? found : "");
    };
    const timer = setTimeout(() => {
      killTree(child.pid);
      finish();
    }, 5000);
    child.stdout.on("data", (d) => (out += String(d)));
    child.on("error", finish);
    child.on("close", finish);
  });
  return shellPath;
}

export async function searchPath(): Promise<string> {
  const parts = [
    ...(await loginShellPath()).split(path.delimiter),
    ...(process.env["PATH"] ?? process.env["Path"] ?? "").split(path.delimiter),
    ...commonBins(os.homedir()),
  ];
  // A relative entry would resolve inside the vault, whose files may come
  // from someone else.
  return [...new Set(parts.filter((p) => path.isAbsolute(p)))].join(
    path.delimiter,
  );
}

/**
 * Variables that would change how a child process loads code, or that make a
 * tool believe it runs inside another one.
 */
const STRIPPED =
  /^(NODE_OPTIONS|NODE_PATH|ELECTRON_.*|CLAUDECODE|CLAUDE_CODE_ENTRYPOINT|CLAUDE_CODE_SESSION_ID|CASP_.*|VITE_.*)$/i;

function baseEnv(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !STRIPPED.test(name)),
  );
}

export async function toolEnv(
  extra: Record<string, string> = {},
): Promise<NodeJS.ProcessEnv> {
  const env = baseEnv();
  // Windows names are case-insensitive; one spelling avoids two PATHs.
  delete env["Path"];
  return { ...env, PATH: await searchPath(), ...extra };
}

/** User-set variables that could load code into the tool are refused. */
export function isAllowedEnvName(name: string): boolean {
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(name)) return false;
  return !/^(PATH|PATHEXT|COMSPEC|SHELL|IFS|ENV|BASH_ENV|BASH_FUNC.*|NODE_OPTIONS|NODE_PATH|ELECTRON_.*|LD_.*|DYLD_.*|PYTHONPATH|PYTHONSTARTUP|PERL5OPT|PERL5LIB|RUBYOPT|JAVA_TOOL_OPTIONS|GIT_SSH.*|GIT_EXEC_PATH)$/i.test(
    name,
  );
}

function isProgram(file: string): boolean {
  try {
    if (!statSync(file).isFile()) return false;
    if (!isWindows) accessSync(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** Finds a program, or null when it is not installed. */
export function findBinary(
  raw: string,
  searchIn: string | undefined,
): string | null {
  const name = expandHome(raw);
  const suffixes = isWindows ? [".exe", ".cmd", ".bat", ""] : [""];
  if (/[\\/]/.test(name)) {
    if (!path.isAbsolute(name)) return null;
    for (const s of suffixes) if (isProgram(name + s)) return name + s;
    return null;
  }
  for (const dir of (searchIn ?? "").split(path.delimiter)) {
    if (!dir) continue;
    for (const s of suffixes) {
      const file = path.join(dir, name + s);
      // npm also writes an extensionless shell script that Windows can't run.
      if (isWindows && !s && !path.extname(name)) continue;
      if (isProgram(file)) return file;
    }
  }
  return null;
}

/**
 * Windows can only start a `.cmd` shim through cmd.exe, which reads the whole
 * line as text. Arguments it could reinterpret are refused, not escaped.
 */
export function windowsShimLine(command: string, args: string[]): string {
  const parts = [command, ...args];
  if (parts.some((p) => /["%!\r\n\0]/.test(p)))
    throw new AiError("BAD_LAUNCH_ARGS");
  return `"${parts.map((p) => `"${p}"`).join(" ")}"`;
}

export function killTree(pid: number | undefined, force = false): void {
  if (!pid) return;
  if (isWindows) {
    spawn("taskkill", ["/pid", String(pid), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    }).on("error", () => {});
    return;
  }
  try {
    // Tools are started as group leaders, so their own children stop too.
    process.kill(-pid, force ? "SIGKILL" : "SIGTERM");
  } catch {
    // Already gone.
  }
}

/** One line can hold a whole file; beyond this the tool is misbehaving. */
const MAX_LINE = 64 * 1024 * 1024;

/** A running AI tool that talks in lines over stdin/stdout. */
export class ToolProcess {
  private readonly child: ChildProcessWithoutNullStreams;
  private stderrTail = "";
  private exited = false;
  /** Resolves once with the exit code (null when killed or not started). */
  readonly done: Promise<number | null>;

  constructor(
    target: LaunchTarget,
    args: string[],
    cwd: string,
    onLine: (line: string) => void,
    onStderr?: (text: string) => void,
  ) {
    const shim = isWindows && /\.(cmd|bat)$/i.test(target.command);
    const options = {
      cwd,
      env: target.env,
      windowsHide: true,
      detached: !isWindows,
    };
    this.child = shim
      ? spawn(
          process.env["ComSpec"] ?? "cmd.exe",
          ["/d", "/s", "/c", windowsShimLine(target.command, args)],
          { ...options, windowsVerbatimArguments: true },
        )
      : spawn(target.command, args, options);
    this.done = new Promise((resolve) => {
      this.child.on("error", (err) => {
        this.stderrTail += `\n${err.message}`;
        this.exited = true;
        resolve(null);
      });
      this.child.on("close", (code) => {
        this.exited = true;
        resolve(code);
      });
    });
    // A tool that quits mid-write must not crash the app.
    this.child.stdin.on("error", () => {});
    const decoder = new StringDecoder("utf8");
    let buffer = "";
    this.child.stdout.on("data", (chunk: Buffer) => {
      buffer += decoder.write(chunk);
      let at = buffer.indexOf("\n");
      while (at >= 0) {
        const line = buffer.slice(0, at).replace(/\r$/, "");
        buffer = buffer.slice(at + 1);
        if (line.trim()) onLine(line);
        at = buffer.indexOf("\n");
      }
      if (buffer.length > MAX_LINE) this.kill();
    });
    this.child.stdout.on("end", () => {
      if (buffer.trim()) onLine(buffer);
      buffer = "";
    });
    this.child.stderr.on("data", (chunk: Buffer) => {
      const text = String(chunk);
      this.stderrTail = (this.stderrTail + text).slice(-8000);
      onStderr?.(text);
    });
  }

  get running(): boolean {
    return !this.exited;
  }

  get errorOutput(): string {
    return plainText(this.stderrTail);
  }

  write(text: string): void {
    if (!this.exited) this.child.stdin.write(text);
  }

  endInput(): void {
    this.child.stdin.end();
  }

  /** Asks politely, then insists. */
  kill(): void {
    if (this.exited) return;
    killTree(this.child.pid);
    const timer = setTimeout(() => {
      if (!this.exited) killTree(this.child.pid, true);
    }, 2000);
    void this.done.then(() => clearTimeout(timer));
  }
}

export interface RunResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

/** Runs a short command to the end. */
export async function runTool(
  target: LaunchTarget,
  args: string[],
  cwd: string,
  timeoutMs = 20_000,
): Promise<RunResult> {
  let stdout = "";
  const tool = new ToolProcess(target, args, cwd, (line) => {
    if (stdout.length < 1_000_000) stdout += `${line}\n`;
  });
  tool.endInput();
  const timer = setTimeout(() => tool.kill(), timeoutMs);
  const code = await tool.done;
  clearTimeout(timer);
  return { code, stdout, stderr: tool.errorOutput };
}
