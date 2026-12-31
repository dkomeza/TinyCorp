// The IT department: gives each employee a Docker container of their own, sized and approved for their role.
import { execFile, execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";

const image = "tinycorp-laptop";

// Sizes are first guesses. Employees reach only the approved sites, so keep each list as short as the job allows.
export const roles = {
  pm: { cpus: 1, memory: "1g", approvedSites: [] },
  developer: { cpus: 2, memory: "3g", approvedSites: ["registry.npmjs.org", "github.com"] },
};

// The owner signs in once per vendor. These logins stay here, readable only by them, and are copied to each new laptop.
const logins = join(homedir(), ".config/tinycorp/logins");
export const antigravityHome = join(logins, "antigravity");

const vendors = {
  claude: {
    program: "claude",
    approvedSites: ["api.anthropic.com"],
    // Made with `claude setup-token`. Lasts a year.
    loginVariables: () => ({ CLAUDE_CODE_OAUTH_TOKEN: readFileSync(join(logins, "claude-token"), "utf8") }),
  },
  antigravity: {
    program: "agy",
    approvedSites: ["daily-cloudcode-pa.googleapis.com", "cloudcode-pa.googleapis.com", "oauth2.googleapis.com", "www.googleapis.com"],
    loginVariables: () => ({}),
    // Made with `HOME=~/.config/tinycorp/logins/antigravity agy login`. Without a desktop session, as on a laptop,
    // Antigravity looks for the same login under a name without "-unified".
    loginFile: {
      from: join(antigravityHome, ".gemini/antigravity-cli/antigravity-oauth-token-unified"),
      to: "/home/node/.gemini/antigravity-cli/antigravity-oauth-token",
    },
  },
};

const docker = (...args) => execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

export function buildLaptopImage() {
  docker("build", "--quiet", "--tag", image, join(import.meta.dirname, "laptop"));
}

/** `officeDoor` is the folder from `openDoor`. Without it the employee has no office tools. */
export function handOutLaptop({ employee, role, vendor, officeDoor }) {
  const { cpus, memory } = roles[role];
  const { program, loginVariables, loginFile } = vendors[vendor];
  const approvedSites = [...vendors[vendor].approvedSites, ...roles[role].approvedSites];
  const laptop = `tinycorp-${employee}-laptop`;
  const firewall = `tinycorp-${employee}-firewall`;
  const network = `tinycorp-${employee}-network`;

  // "isolated" matters: a normal internal network still lets a laptop reach every port open on this server.
  docker("network", "create", "--internal", "--opt", "com.docker.network.bridge.gateway_mode_ipv4=isolated", network);
  // The firewall starts on the laptop's network, where it listens, and only then gets its way out.
  docker("run", "--detach", "--rm", "--init", "--name", firewall, "--network", network, "--network-alias", "firewall",
    "--memory", "128m", "--cap-drop", "ALL", ...(officeDoor ? ["--volume", `${officeDoor}:/office`] : []),
    "--env", `APPROVED_SITES=${approvedSites}`, image, "node", "/firewall.mjs");
  docker("network", "connect", "bridge", firewall);
  docker("run", "--detach", "--rm", "--init", "--name", laptop, "--hostname", `${employee}-laptop`, "--network", network,
    "--cpus", String(cpus), "--memory", memory, "--memory-swap", memory, "--pids-limit", "512",
    "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
    // Claude would otherwise also send its office requests through the proxy, as if the office were a website.
    "--env", "HTTPS_PROXY=http://firewall:3128", "--env", "NO_PROXY=firewall",
    "--volume", `${realpathSync(join(homedir(), ".local/bin", program))}:/usr/local/bin/${program}:ro`,
    image, "sleep", "infinity");
  if (loginFile) {
    const save = `umask 077 && mkdir -p ${dirname(loginFile.to)} && cat > ${loginFile.to}`;
    execFileSync("docker", ["exec", "--interactive", laptop, "bash", "-c", save], { input: readFileSync(loginFile.from) });
  }

  return {
    workFolder: "/home/node/work",
    officeUrl: officeDoor && "http://firewall:3128/office",
    firewallLog: () => docker("logs", firewall),
    /** Runs a program on the laptop. Only the named variables cross over, never this machine's environment. */
    spawn(command, args, extraVariables = {}) {
      const env = { ...loginVariables(), ...extraVariables };
      const variables = Object.keys(env).flatMap((name) => ["--env", name]);
      return spawn("docker", ["exec", "--interactive", ...variables, laptop, command, ...args], {
        env: { PATH: process.env.PATH, ...env },
        stdio: ["pipe", "pipe", "pipe"],
      });
    },
    /** Copies the committed state of a project over and puts the employee on a branch of their own. */
    putProject(repository) {
      // `git bundle` would avoid the temporary copy, but made broken files on this server.
      const copy = mkdtempSync(join(tmpdir(), "project-"));
      execFileSync("git", ["clone", "--quiet", "--bare", repository, copy]);
      const files = execFileSync("tar", ["--create", "--directory", copy, "."], { maxBuffer: 1e9 });
      const unpack = `mkdir /tmp/project.git && tar --extract --directory /tmp/project.git && git clone --quiet /tmp/project.git . && git checkout --quiet -b ${employee}`;
      execFileSync("docker", ["exec", "--interactive", laptop, "bash", "-c", unpack], { input: files });
    },
    /** For the office itself to look at the work, not for the employee. */
    inspect(script) {
      return new Promise((resolve) => {
        execFile("docker", ["exec", laptop, "bash", "-c", script], (error, stdout) => resolve({ passed: !error, output: stdout.trim() }));
      });
    },
    takeBack() {
      docker("stop", "--time", "1", laptop, firewall);
      docker("network", "rm", network);
    },
  };
}
