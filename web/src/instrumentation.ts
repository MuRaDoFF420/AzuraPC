export async function register() {
  if (process.env.NEXT_RUNTIME==="nodejs" && process.env.AZURAPC_MVP_SEALED==="1") {
    const { verifyActivation } = await import("./lib/verify-activation");
    await verifyActivation(process.env);
  }
}
