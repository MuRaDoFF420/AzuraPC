import 'server-only';
import { notFound } from 'next/navigation';
import { sql } from 'drizzle-orm';
import { lifecycleEnabled } from '@/features/auth/customer-danger-policy';

export function enabled() {
  return lifecycleEnabled(process.env);
}
export async function context() {
  if (!enabled()) notFound();
  const { requireAdmin } = await import('@/lib/authorization');
  const actor = await requireAdmin();
  const { db } = await import('@/db/connection');
  return { actor, db };
}
export type Account = {
  id: string; name: string; email: string; role: string; suspended: boolean; created_at: Date; providers: string[];
};
const fields = sql`u.id, u.name, u.email, u.role, u.suspended, u.created_at,
  array(select a.provider_id from public.account a where a.user_id=u.id order by a.provider_id) as providers`;

export function providers(user: Account) {
  return user.providers.map(p => p === 'credential' ? 'E-poçt və şifrə' : p === 'google' ? 'Google' : 'Digər')
    .join(' · ') || 'Giriş üsulu yoxdur';
}
export async function list(q: string, status: string, page: number) {
  const { db } = await context();
  return (await db.execute<Account>(sql`select ${fields} from public."user" u
    where (strpos(lower(u.name),lower(${q}))>0 or strpos(lower(u.email),lower(${q}))>0)
    and (${status}='all' or u.suspended=(${status}='suspended'))
    order by u.created_at desc,u.id limit 26 offset ${(page-1)*25}`)).rows;
}
export async function detail(id: string) {
  const { db } = await context();
  const user = (await db.execute<Account>(sql`select ${fields} from public."user" u where u.id=${id}`)).rows[0];
  if (!user) notFound();
  return user;
}
