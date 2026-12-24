export function disposablePort() {
  const port = process.env.AZURAPC_TEST_DB_PORT ?? "55433";
  if (!["55433","55434","55436","55437","55438","55439"].includes(port)) throw new Error("Invalid disposable PostgreSQL port");
  return port;
}

export function assertDisposableOwner(connectionString: string) {
  const url = new URL(connectionString);
  if (url.protocol !== "postgresql:" || url.host !== `127.0.0.1:${disposablePort()}` ||
      url.pathname !== "/azurapc_phase2a_test" || url.username !== "test_owner" ||
      !/^[a-f0-9]{64}$/.test(url.password) || url.search || url.hash) {
    throw new Error("Disposable test database only; persistent approval pending");
  }
  return url;
}

export function assertLocalDatabase(value: string | undefined) {
  if (!value) throw new Error("Ayrı texniki xidmət bağlantısı tələb olunur.");
  const url = new URL(value);
  const allowed = (url.port === "55432" && url.pathname === "/azurapc_dev") ||
    (url.port === disposablePort() && url.pathname === "/azurapc_phase2a_test");
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.hostname !== "127.0.0.1" ||
      !allowed || url.search || url.hash || !url.username || !url.password) {
    throw new Error("Yalnız təsdiqlənmiş yerli AzuraPC verilənlər bazası istifadə edilə bilər.");
  }
  return url;
}
