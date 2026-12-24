import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test, vi } from "vitest";

const { createTransport, sendMail } = vi.hoisted(() => ({
  createTransport: vi.fn(),
  sendMail: vi.fn().mockResolvedValue({ messageId: "prepared-only" }),
}));

vi.mock("nodemailer", () => ({ default: { createTransport } }));

import { delivery, sendRecovery } from "../src/features/auth/recovery-mail";

const sender = "azurapcofficial@gmail.com";
const appPassword = "test".repeat(4);
const origin = "https://azurapc.site";

function configure(overrides: Record<string, string | undefined> = {}) {
  vi.stubEnv("AZURAPC_ENV", "production");
  vi.stubEnv("BETTER_AUTH_URL", origin);
  vi.stubEnv("RECOVERY_DELIVERY", "gmail");
  vi.stubEnv("GMAIL_SMTP_USER", sender);
  vi.stubEnv("GMAIL_APP_PASSWORD", appPassword);
  vi.stubEnv("AZURAPC_MVP_SEALED", "");
  for (const [key, value] of Object.entries(overrides)) vi.stubEnv(key, value);
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("şifrə bərpası məktubunun təhlükəsiz hazırlanması", () => {
  test("yalnız sabit Gmail göndərəni ilə 587 STARTTLS və TLS 1.2+ istifadə edir", () => {
    configure();

    expect(delivery()).toEqual({
      baseURL: origin,
      from: sender,
      options: {
        host: "smtp.gmail.com",
        port: 587,
        secure: false,
        requireTLS: true,
        auth: { user: sender, pass: appPassword },
        tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
      },
    });
  });

  test.each([
    ["çatışmayan tətbiq parolu", { GMAIL_APP_PASSWORD: undefined }],
    ["qısa tətbiq parolu", { GMAIL_APP_PASSWORD: "a1b2c3" }],
    ["qeyri-sabit göndərən", { GMAIL_SMTP_USER: "other@gmail.com" }],
    ["Gmail olmayan çatdırılma", { RECOVERY_DELIVERY: "loopback" }],
    ["möhürlənmiş MVP", { AZURAPC_MVP_SEALED: "1" }],
  ])("%s olduqda çatdırılmanı aktivləşdirmir", (_reason, overrides) => {
    configure(overrides);
    expect(delivery()).toBeNull();
  });

  test("premium Azərbaycan dili məktubunu yalnız yaddaşdakı transportda hazırlayır", async () => {
    configure();
    createTransport.mockReturnValue({ sendMail });
    const token = "A".repeat(43);

    await sendRecovery("customer@example.com", token, "<b>Aysel & 'Q'</b>");

    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: "smtp.gmail.com", port: 587, secure: false, requireTLS: true,
      connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000,
      disableFileAccess: true, disableUrlAccess: true, logger: false, debug: false,
    }));
    expect(sendMail).toHaveBeenCalledTimes(1);
    const message = sendMail.mock.calls[0]?.[0];
    const resetUrl = `${origin}/reset-password#${token}`;

    expect(message).toMatchObject({
      from: { name: "AzuraPC", address: sender },
      to: { name: "", address: "customer@example.com" },
      subject: "AzuraPC — Şifrəni yenilə",
    });
    expect(message.text).toContain("AzuraPC hesabınız üçün şifrə yeniləmə sorğusu aldıq.");
    expect(message.text).toContain("Bu keçid 15 dəqiqə ərzində yalnız bir dəfə istifadə edilə bilər.");
    expect(message.text).toContain(resetUrl);
    expect(message.text).toContain(`${origin}/terms`);
    expect(message.text).toContain(`${origin}/privacy`);
    expect(message.html).toContain('lang="az"');
    expect(message.html).toContain('src="cid:brand@azurapc.site"');
    expect(message.attachments).toHaveLength(1);
    expect(message.attachments[0]).toMatchObject({contentType:"image/png",cid:"brand@azurapc.site",contentDisposition:"inline"});
    const png = message.attachments[0].content;
    expect([png.readUInt32BE(16),png.readUInt32BE(20)]).toEqual([120,120]);
    expect(png.equals(await readFile("public/brand/oauth-120.png"))).toBe(true);
    expect(message.html).toContain("Şəxsi hesab təhlükəsizliyi");
    expect(message.html).toContain("&#39;");
    expect(message.html).toContain("&lt;b&gt;Aysel &amp; &#39;Q&#39;&lt;/b&gt;");
    expect(message.html).toContain(`href="${resetUrl}"`);
    expect(message.html).toContain("Bu keçid 15 dəqiqə ərzində yalnız bir dəfə istifadə edilə bilər.");
  });

  test("mənbə tətbiq parolunu kodlaşdırmır və nəqliyyat jurnalını söndürür", async () => {
    const sourcePath = fileURLToPath(new URL("../src/features/auth/recovery-mail.ts", import.meta.url));
    const source = await readFile(sourcePath, "utf8");

    expect(source).toContain("process.env.GMAIL_APP_PASSWORD");
    expect(source).not.toMatch(/GMAIL_APP_PASSWORD\s*[:=]\s*["']/);
    expect(source).not.toMatch(/pass\s*:\s*["']/);
    expect(source).toContain("logger:false,debug:false");
  });
});
