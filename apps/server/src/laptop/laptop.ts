import { type ChildProcess, execFile, spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const image = "tinycorp-laptop";

// Sizes are first guesses. The Claude login is readable on the laptop, so each approved site is a way to lose it. npm
// packages can always be downloaded.
export const roles = {
  developer: { cpus: 2, memory: "3g", approvedSites: ["api.anthropic.com"] },
};

export interface Laptop {
  /** Runs a program on the laptop. The Claude login goes along, but nothing else from this server's environment. */
  spawn(command: string, args: string[]): ChildProcess;
  /**
   * Copies a branch to `~/work/<name>` and returns that folder. It copies what `from` last fetched from its origin, never
   * the boss's own unpublished work. What is on the laptop already stays as it is, because it can be unfinished.
   */
  putRepository(repository: { name: string; from: string; branch: string }): Promise<string>;
  /**
   * Approves exactly these sites, such as "nodejs.org", on top of the ones that come with the role. Leaving out one from
   * before takes it back and ends its open connections. A new laptop starts without any.
   */
  approveExtraSites(sites: string[]): Promise<void>;
}

const run = promisify(execFile);
const docker = async (...args: string[]) => (await run("docker", args)).stdout.trim();

const namesFor = (employee: string) => ({
  laptop: `tinycorp-${employee}-laptop`,
  firewall: `tinycorp-${employee}-firewall`,
  network: `tinycorp-${employee}-network`,
  home: `tinycorp-${employee}-home`,
});

/** Made once with `claude setup-token`, and shared by everyone who runs on Claude. */
export async function readClaudeLogin() {
  return (await readFile(join(homedir(), ".config/tinycorp/logins/claude-token"), "utf8")).trim();
}

export async function buildLaptopImage() {
  await docker("build", "--quiet", "--tag", image, import.meta.dirname);
}

/** Gives the employee a fresh laptop with the files from their last one. Whatever still ran on that one is stopped. */
export async function handOutLaptop({ employee, role, claudeLogin }: {
  employee: string;
  role: keyof typeof roles;
  claudeLogin: string;
}): Promise<Laptop> {
  const { cpus, memory, approvedSites } = roles[role];
  const { laptop, firewall, network, home } = namesFor(employee);
  await removeContainers(employee);

  // "isolated" matters: a normal internal network still lets a laptop reach every port open on this server.
  await docker("network", "create", "--internal",
    "--opt", "com.docker.network.bridge.gateway_mode_ipv4=isolated", network);

  // The firewall starts on the laptop's network, where it listens, and only then gets its way out.
  await docker("run", "--detach", "--init", "--name", firewall, "--network", network, "--network-alias", "firewall",
    "--memory", "128m", "--memory-swap", "128m", "--pids-limit", "64",
    "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--log-opt", "max-size=1m",
    image, "node", "/firewall/firewall.ts");
  await docker("network", "connect", "bridge", firewall);

  // Swap counts towards the limit, or a greedy program would slow the whole server down before it is stopped.
  await docker("run", "--detach", "--init", "--name", laptop, "--hostname", `${employee}-laptop`, "--network", network,
    "--cpus", String(cpus), "--memory", memory, "--memory-swap", memory, "--pids-limit", "512",
    "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
    "--volume", `${home}:/home/node`, image, "sleep", "infinity");
  await docker("exec", laptop, "curl", "--silent", "--retry", "10", "--retry-connrefused", "--retry-delay", "1",
    "http://firewall:3128");
  const approve = async (sites: string[]) => {
    await docker("exec", firewall, "curl", "--silent", "--fail", "--retry", "5", "--retry-connrefused",
      "--data", sites.join(","), "http://127.0.0.1:8000");
  };
  await approve(approvedSites);

  return {
    spawn: (command, args) =>
      spawn("docker", ["exec", "--interactive", "--env", "CLAUDE_CODE_OAUTH_TOKEN", laptop, command, ...args], {
        // For the docker command itself. Only the variable named above reaches the laptop.
        env: { ...process.env, CLAUDE_CODE_OAUTH_TOKEN: claudeLogin },
      }),

    async putRepository({ name, from, branch }) {
      const folder = `/home/node/work/${name}`;
      const published = `refs/remotes/origin/${branch}`;
      const git = (...args: string[]) => docker("exec", laptop, "git", "-C", folder, ...args);
      const alreadyThere = await git("rev-parse", "--verify", "HEAD").then(() => true, () => false);
      if (alreadyThere) return folder;

      // Git can't copy between its two history formats, and TinyCorp uses the one that isn't the default.
      const format = (await run("git", ["-C", from, "rev-parse", "--show-object-format"])).stdout.trim();
      await docker("exec", laptop, "git", "init", "--quiet", "--object-format", format, "--initial-branch", branch, folder);
      // Git's own protocol over `docker exec`, so the laptop needs no access to the folder it comes from.
      await run("git", ["-C", from, "-c", "protocol.ext.allow=always", "push", "--quiet",
        `ext::docker exec --interactive ${laptop} %S ${folder}`, `${published}:${published}`]);
      await git("reset", "--quiet", "--hard", published);
      return folder;
    },

    approveExtraSites: (sites) => approve([...approvedSites, ...sites]),
  };
}

/** For when someone leaves. Their files are deleted too. */
export async function takeBackLaptop(employee: string) {
  await removeContainers(employee);
  await docker("volume", "rm", "--force", namesFor(employee).home);
}

async function removeContainers(employee: string) {
  const { laptop, firewall, network } = namesFor(employee);
  await docker("rm", "--force", laptop, firewall);
  await docker("network", "rm", "--force", network);
}
