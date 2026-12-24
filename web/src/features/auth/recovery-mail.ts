import nodemailer from "nodemailer";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { authenticationConfiguration } from "./configuration";
import { featureEnabled, gmailSender, rehearsalOrigin } from "../../lib/activation";

export function delivery() {
  const sealed = process.env.AZURAPC_MVP_SEALED==="1";
  if (sealed && !featureEnabled("recovery")) return null;
  const {baseURL,secureCookies}=authenticationConfiguration(process.env);
  if (process.env.AZURAPC_ENV==="test" && process.env.RECOVERY_DELIVERY==="loopback" &&
      baseURL===(sealed ? rehearsalOrigin : "http://127.0.0.1:4716") && /^postgresql:\/\/azurapc_runtime:[a-f0-9]{64}@127\.0\.0\.1:5543[3467]\/azurapc_phase2a_test$/.test(process.env.DATABASE_URL ?? "") &&
      new URL(process.env.DATABASE_URL!).port === (process.env.AZURAPC_TEST_DB_PORT ?? "55433")) {
    return {baseURL,from:"azurapc@example.invalid",options:{host:"127.0.0.1",port:4717,secure:false,ignoreTLS:true}};
  }
  if ((!sealed && (process.env.NODE_ENV !== "test" || !secureCookies)) || process.env.RECOVERY_DELIVERY!=="gmail") return null;
  const user=process.env.GMAIL_SMTP_USER?.trim().toLowerCase();
  const pass=process.env.GMAIL_APP_PASSWORD?.replaceAll(" ","");
  if(user!==gmailSender || !z.email().safeParse(user).success || !pass || !/^[a-zA-Z0-9]{16}$/.test(pass)) return null;
  // Gmail submission requires STARTTLS on 587. `requireTLS` rejects a server
  // that cannot upgrade rather than silently delivering in plaintext.
  return {baseURL,from:user,options:{host:"smtp.gmail.com",port:587,secure:false,requireTLS:true,auth:{user,pass},
    tls:{minVersion:"TLSv1.2" as const,rejectUnauthorized:true}}};
}

function escapeHtml(value:string) { return value.replace(/[&<>'"]/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;","\"":"&quot;"}[char]!)); }

export async function sendRecovery(to:string,token:string,name?:string) {
  const config=delivery();
  if(!config) throw Error("E-poçt xidməti aktiv deyil.");
  const url=`${config.baseURL}/reset-password#${token}`;
  const transport=nodemailer.createTransport({...config.options,connectionTimeout:8000,greetingTimeout:8000,socketTimeout:10000,
    disableFileAccess:true,disableUrlAccess:true,logger:false,debug:false});
  const heading="Şifrəni yenilə";
  const logo = await readFile(join(process.cwd(),"public","brand","oauth-120.png"));
  const greeting=name?.trim() ? `Salam, ${name.trim()}` : "Salam";
  const explanation="AzuraPC hesabınız üçün şifrə yeniləmə sorğusu aldıq.";
  const expiry="Bu keçid 15 dəqiqə ərzində yalnız bir dəfə istifadə edilə bilər.";
  const note="Sorğunu siz göndərməmisinizsə, məktubu nəzərə almayın. Google hesabınızın şifrəsi dəyişmir.";
  await transport.sendMail({
    attachments:[{filename:"azurapc.png",content:logo,contentType:"image/png",cid:"brand@azurapc.site",contentDisposition:"inline"}],
    from:{name:"AzuraPC",address:config.from},to:{name:"",address:to},subject:"AzuraPC — Şifrəni yenilə",
    text:`${greeting},\n\n${explanation}\n\n${expiry}\n\nŞifrəni yenilə:\n${url}\n\n${note}\n\nƏlaqə: azurapcofficial@gmail.com\nŞərtlər: ${config.baseURL}/terms\nMəxfilik: ${config.baseURL}/privacy`,
    html:`<!doctype html><html lang="az"><head><meta name="viewport" content="width=device-width, initial-scale=1.0"></head><body style="margin:0;padding:0;background:#edf1f5;color:#101c2d;font-family:Arial,Helvetica,sans-serif">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#edf1f5"><tr><td style="padding:28px 14px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-top:5px solid #235ace">
      <tr><td style="padding:24px 28px;background:#101c2d;color:#edf5ff"><img src="cid:brand@azurapc.site" width="40" height="40" alt="" style="vertical-align:middle;margin-right:10px"><span style="vertical-align:middle;font-size:23px;font-weight:700;letter-spacing:-.4px">AzuraPC</span><br><span style="display:inline-block;margin-top:10px;color:#a9cff5;font-size:12px;letter-spacing:1.5px;text-transform:uppercase">Şəxsi hesab təhlükəsizliyi</span></td></tr>
      <tr><td style="padding:30px 28px 20px"><h1 style="margin:0 0 18px;font-size:28px;line-height:1.2;color:#101c2d">${heading}</h1><p style="margin:0 0 14px;font-size:16px;line-height:1.6">${escapeHtml(greeting)},</p><p style="margin:0 0 22px;font-size:16px;line-height:1.6">${explanation}</p><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td style="border-radius:4px;background:#235ace"><a href="${url}" style="display:inline-block;padding:14px 22px;color:#ffffff;font-size:16px;font-weight:700;line-height:1;text-decoration:none">Şifrəni yenilə</a></td></tr></table><p style="margin:24px 0 0;padding:13px 15px;background:#edf1f5;color:#34465d;font-size:14px;line-height:1.55">${expiry}</p><p style="margin:18px 0 0;font-size:14px;line-height:1.6;color:#34465d">${note}</p></td></tr>
      <tr><td style="padding:20px 28px 26px;border-top:1px solid #d3dce7;color:#52677f;font-size:12px;line-height:1.65">Suallar üçün <a href="mailto:azurapcofficial@gmail.com" style="color:#235ace">azurapcofficial@gmail.com</a> ünvanına yazın.<br><a href="${config.baseURL}/terms" style="color:#235ace">İstifadə şərtləri</a> &nbsp;·&nbsp; <a href="${config.baseURL}/privacy" style="color:#235ace">Məxfilik siyasəti</a></td></tr>
      </table></td></tr></table></body></html>`,
  });
}
