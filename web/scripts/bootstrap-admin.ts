import { assignAdministrator } from "./admin-assignment";

assignAdministrator({
  connectionString: process.env.MIGRATION_DATABASE_URL,
  email: process.env.AZURAPC_ADMIN_EMAIL,
  confirmation: process.env.AZURAPC_ADMIN_CONFIRM,
  reason: process.env.AZURAPC_ADMIN_REASON,
}).then(() => console.log("Administrator təyin edildi. Yenidən daxil olmaq tələb olunur."))
  .catch(() => {
    // Never emit database errors/connection strings or account details.
    console.error("Təyinat edilmədi. Yerli bağlantını, sahib təsdiqini və hesabı yoxlayın.");
    process.exitCode = 1;
  });
