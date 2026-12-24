import Link from 'next/link';
import { Storefront } from '@/components/layout/storefront';
import { Button } from '@/components/ui/button';
import { list, providers } from './data';

export const dynamic = 'force-dynamic';
export default async function Users({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const p = await searchParams;
  const q = typeof p.q === 'string' ? p.q.trim().slice(0,120) : '';
  const status = p.status === 'active' || p.status === 'suspended' ? p.status : 'all';
  const page = typeof p.page === 'string' && /^[1-9]\d{0,5}$/.test(p.page) ? Number(p.page) : 1;
  const rows = await list(q,status,page);
  const href = (n:number) => `/admin/users?${new URLSearchParams({q,status,page:String(n)})}`;
  return <Storefront>
    <header className="page-heading">
      <Link className="text-link" href="/admin">İdarəetmə paneli</Link>
      <h1>İstifadəçilər</h1>
    </header>
    <form className="lifecycle-form user-search" role="search">
      <label>Ad və ya e-poçt<input name="q" type="search" maxLength={120} defaultValue={q} /></label>
      <label>Vəziyyət
        <select name="status" defaultValue={status}>
          <option value="all">Hamısı</option>
          <option value="active">Aktiv</option>
          <option value="suspended">Dayandırılmış</option>
        </select>
      </label>
      <Button type="submit">Axtar</Button>
      <Link className="text-link" href="/admin/users">Sıfırla</Link>
    </form>
    {!rows.length ? <p role="status">İstifadəçi tapılmadı.</p> :
      <ul className="user-directory" aria-label="İstifadəçi siyahısı">
        {rows.slice(0,25).map(u => <li key={u.id}>
          <Link href={`/admin/users/${encodeURIComponent(u.id)}`} prefetch={false}>
            <span className="directory-identity"><strong>{u.name}</strong><span>{u.email}</span></span>
            <span><small>Giriş üsulu</small>{providers(u)}</span>
            <span><small>Rol</small>{u.role === 'customer' ? 'Müştəri' : 'Administrator'}</span>
            <span className="account-method-pill">{u.suspended ? 'Dayandırılmış' : 'Aktiv'}</span>
            <span className="text-link">Ətraflı</span>
          </Link>
        </li>)}
      </ul>}
    <nav className="workspace-pagination workspace-detail-actions" aria-label="İstifadəçi səhifələri">
      {page > 1 && <Button asChild size="sm" variant="outline"><Link href={href(page-1)}>Əvvəlki</Link></Button>}
      <span aria-current="page">Səhifə {page}</span>
      {rows.length > 25 && <Button asChild size="sm" variant="outline"><Link href={href(page+1)}>Növbəti</Link></Button>}
    </nav>
  </Storefront>;
}
