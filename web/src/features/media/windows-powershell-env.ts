// Node launched by pwsh can pass its incompatible module path to Windows PowerShell 5.1.
// Omit it only for the child so powershell.exe builds its own default module path.
export function windowsPowerShellEnv(overrides: Record<string, string>): NodeJS.ProcessEnv {
  const env = { ...process.env, ...overrides };
  for (const key of Object.keys(env)) {
    if (key.toLowerCase() === "psmodulepath") delete env[key];
  }
  return env;
}
