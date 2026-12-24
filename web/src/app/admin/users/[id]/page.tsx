import Link from 'next/link';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { Storefront } from '@/components/layout/storefront';
import { manageAccount } from '@/features/auth/account-lifecycle';
import { context, detail, providers } from '../data';
import { AccessForm, ActionButton } from './action-button';

export const dynamic = 'force-dynamic';
const actions = z.enum(['suspend', 'restore', 'revoke']);
const reasonField = z.enum(['security_review','customer_request','review_complete']);

export default async function UserDetail({params}:{params:Promise<{id:string}>}) {
  const { id } = await params;
  const user = await detail(id);
  const path = `/admin/users/${encodeURIComponent(id)}`;
  async function manage(_previous:string, form: FormData) {
    'use server';
    const denied='Əməliyyat yerinə yetirilmədi. Hesabın vəziyyətini və giriş icazəsini yoxlayın.';
    const { actor } = await context();
    if ((await headers()).get('origin') !== new URL(process.env.BETTER_AUTH_URL!).origin || actor.user.id === id) {
      return denied;
    }
    const single = (key: string) => form.getAll(key).length === 1 ? form.get(key) : null;
    const action = actions.safeParse(single('action'));
    const reason = reasonField.safeParse(single('reason'));
    if (!action.success || !reason.success) return 'Səbəbi yoxlayın.';
    const result = await manageAccount(actor.session.id, id, { action: action.data, reason: reason.data });
    if(result!=='ok')return denied;
    revalidatePath(path);
    return {restore:'Hesaba giriş bərpa edildi.',suspend:'Hesaba giriş dayandırıldı.',revoke:'Aktiv sessiyalar bağlandı.'}[action.data];
  }
  return <Storefront>
    <header className="page-heading">
      <Link className="text-link" href="/admin/users">İstifadəçilər</Link>
      <h1>{user.name}</h1>
      <p>{user.email}</p>
    </header>
    <div className="account-management">
      <dl className="workspace-detail-panel user-facts">
        <div><dt>Rol</dt><dd>{user.role === 'customer' ? 'Müştəri' : 'Administrator'}</dd></div>
        <div><dt>Vəziyyət</dt><dd className={user.suspended?'access-paused':'access-active'}>{user.suspended ? 'Dayandırılmış' : 'Aktiv'}</dd></div>
        <div><dt>Giriş üsulu</dt><dd>{providers(user)}</dd></div>
        <div><dt>Qeydiyyat</dt><dd>{new Date(user.created_at).toLocaleDateString('az-AZ', { timeZone: 'Asia/Baku' })}</dd></div>
      </dl>
      {user.role !== 'customer' ? <p className="workspace-review-flag">Bu qorunan hesab dəyişdirilə bilməz.</p> :
        <div className="workspace-grid">
          <AccessForm manage={manage}>
            <h2>Girişə nəzarət</h2>
            <p className="lifecycle-note">{user.suspended
              ? 'Bərpadan sonra müştəri yenidən daxil olmalıdır. Köhnə sessiyalar bərpa edilmir.'
              : 'Hesabı dayandırmaq bütün sessiyaları bağlayır və yeni girişi bloklayır. Yalnız sessiyaları bağladıqda yenidən giriş mümkündür.'}</p>
            <label>Səbəb<select required name="reason" defaultValue="">
              <option value="" disabled>Səbəbi seçin</option>
              <option value="security_review">Təhlükəsizlik yoxlaması</option>
              <option value="customer_request">Müştəri müraciəti</option>
              <option value="review_complete">Yoxlama başa çatıb</option>
            </select></label>
            <div className="workspace-detail-actions">
              <ActionButton action={user.suspended ? 'restore' : 'suspend'}>
                {user.suspended ? 'Hesabı bərpa et' : 'Hesabı dayandır'}
              </ActionButton>
              <ActionButton action="revoke">Sessiyaları bağla</ActionButton>
            </div>
          </AccessForm>
        </div>}
    </div>
  </Storefront>;
}
