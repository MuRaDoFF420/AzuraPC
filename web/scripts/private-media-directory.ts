import { mkdir, chmod } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { windowsPowerShellEnv } from "../src/features/media/windows-powershell-env";

// Provision only a newly generated dedicated directory; never alter existing ACLs.
export async function createPrivateMediaDirectory(root: string) {
  await mkdir(root, { mode: 0o700 });
  if (process.platform === "win32") {
    execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
      "$ErrorActionPreference='Stop'; $sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User; $acl=New-Object System.Security.AccessControl.DirectorySecurity; $acl.SetOwner($sid); $acl.SetAccessRuleProtection($true,$false); $rule=New-Object System.Security.AccessControl.FileSystemAccessRule($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow'); $acl.AddAccessRule($rule); Set-Acl -LiteralPath $env:AZURA_MEDIA_NEW -AclObject $acl"],
    { env: windowsPowerShellEnv({ AZURA_MEDIA_NEW: root }), stdio: "pipe" });
  } else await chmod(root, 0o700);
}
