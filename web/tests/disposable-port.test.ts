import { afterEach, expect, test, vi } from "vitest";
import { assertDisposableOwner, disposablePort } from "../scripts/local-database";

afterEach(() => vi.unstubAllEnvs());

test.each(["55433", "55434", "55436", "55437", "55438", "55439"])("only the selected disposable owner is allowed on %s", port => {
  vi.stubEnv("AZURAPC_TEST_DB_PORT", port);
  const url = `postgresql://test_owner:${"a".repeat(64)}@127.0.0.1:${port}/azurapc_phase2a_test`;
  expect(assertDisposableOwner(url).port).toBe(port);
  for (const other of [url.replace(port, port === "55433" ? "55434" : "55433"), url.replace(port, "55432"),
    url.replace("test_owner", "azurapc_runtime"), url.replace("127.0.0.1", "localhost"),
    url.replace("azurapc_phase2a_test", "azurapc_dev"), url + "?host=other", url + "#fragment"]) {
    expect(() => assertDisposableOwner(other)).toThrow();
  }
});

test("persistent and unapproved fixture ports fail closed", () => {
  for (const port of ["55432", "55435", "", "55434:5432"]) {
    vi.stubEnv("AZURAPC_TEST_DB_PORT", port);
    expect(disposablePort).toThrow();
  }
});
