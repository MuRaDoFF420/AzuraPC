# AzuraPC

[AzuraPC](https://azurapc.site) Azərbaycan dilində PC konfiquratorudur. İstifadəçi doqquz kateqoriyadan hissələr seçir, uyğunluq nəticələrinə baxır və hesabına daxil olduqda yığımını saxlayır.

Bu akademik buraxılışda qiymətlər nümayiş üçündür. Kommersiya sorğularının qəbulu, ödəniş və stok rezervi bağlıdır.

## Qovluqlar

- `web/src` — Next.js App Router, React, TypeScript, Better Auth və uyğunluq qaydaları.
- `web/public` — loqo, mövzu seçimi və kompüter təsvirləri.
- `web/drizzle` — PostgreSQL 16 üçün sxem və SQL dəyişikliklərinin tarixçəsi.
- `web/tests` — ayrıca işlədilə bilən testlər və ana səhifə sınaqları.
- `web/container`, `web/Dockerfile` — tətbiqin konteynerdə yığılması və işə salınması.
- `deploy` — ARM64 sınaq konfiqurasiyası, nginx və görünüş yoxlamaları.

## Kodu yoxlamaq

Windows-da Node.js 26 və npm ilə:

```sh
cd web
npm ci
npm run lint
npm run typecheck
npx vitest run
```

`review-media.test.ts` Windows fayl icazələrini yoxlayır. Linux-da `npx vitest run --exclude tests/review-media.test.ts` istifadə edin. `npm run test:security` ayrıca yerli sınaq mühitinə və bu repozitoriyaya daxil edilməyən skriptlərə bağlıdır.

Konteyner imicini repozitoriyanın kökündən yığmaq üçün:

```sh
docker build -t azurapc:local web
```

## Mühit və məlumatlar

Bu repozitoriya mənbə kodunu saxlayır. `.env` faylları, açarlar, verilənlər bazası, istifadəçi qeydləri, ehtiyat nüsxələr və şəxsi iş materialları daxil edilməyib. SQL tarixçəsində ayrıca təsdiq tələb edən dəyişikliklər var. Bütün faylları ardıcıl olaraq işlətməyin.

Tətbiqi işə salmaq üçün ayrıca PostgreSQL bazası, uyğun sxem və təhlükəsiz mühit konfiqurasiyası tələb olunur. `deploy/compose.yaml` ARM64 sınağı üçündür. Raspberry Pi üçün aşağıdakı konfiqurasiyadan istifadə olunur.

## Raspberry Pi

- Canlı qurulumda `deploy/compose.pi.yaml` faylı `compose.yaml` adı ilə və `deploy/site-nginx.conf` eyni qovluqda yerləşir. İmiclər serverdə əvvəlcədən olmalıdır. Tətbiq imici `azurapc:pi-02437ff7` (ARM64) kimi işarələnib.
- Nginx `/admin` və `/api/admin` sorğularını tətbiqə ötürür. Tətbiq admin rolunu yoxlayır. `/admin/users` müştəri girişini dayandırmağa, bərpa etməyə və sessiyaları bağlamağa imkan verir. Bu əməliyyatlar üçün son 15 dəqiqədə giriş tələb olunur. Hesab silmə bağlıdır.
- İşlək baza, PostgreSQL rolları, `public.runtime_approval` qeydi, `private/site.env`, `keys/` və tunel ayrıca qurulur. İstifadəçi idarəetməsi üçün məhdud `azurapc_lifecycle_executor` rolu və ayrıca `keys/executor_password` lazımdır.
- GitHub-dan tətbiqin kodunu və bu konfiqurasiya fayllarını əldə etmək mümkündür. Hesabları, yığımları və məxfi açarları repozitoriyadan bərpa etmək olmur.
