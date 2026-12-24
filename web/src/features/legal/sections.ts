import type { DocumentKey } from "./documents";

export const sections: Record<DocumentKey, [string, string][]> = {
  terms: [
    ["AzuraPC nə üçündür?", "Kataloqa baxa, komponentləri müqayisə edə və hesab yaratmadan PC yığa bilərsiniz. Yığımı hesabınızda saxlamaq üçün daxil olun. Təklif sorğularının göndərilməsi hazırda bağlıdır. Saytda sifariş rəsmiləşdirilmir, ödəniş qəbul edilmir və məhsul sizin üçün ayrılmır."],
    ["Qiymət və stok", "Nümayiş dəyəridir — real stok və satış qiyməti deyil. Bu qeydlə göstərilən qiymət, qalıq və onlardan hesablanan cəm alış təklifi sayılmır. Nümayiş vizualı məhsulun fotoşəkli deyil."],
    ["Uyğunluğun sərhədləri", "Yoxlama kataloqdakı təsdiqlənmiş göstəriciləri qaydalar üzrə müqayisə edir. Naməlum nəticə uyğunluq demək deyil. Almazdan əvvəl ölçüləri, enerji tələblərini, proqram təminatı versiyasını və digər şərtləri istehsalçı sənədləri ilə tutuşdurun. Nəticə yığımın işləyəcəyinə zəmanət vermir."],
    ["Hesab və məsuliyyətiniz", "Qeydiyyat müştəri hesabı yaradır. Öz e-poçt ünvanınızdan istifadə edin, məlumatlarınızı düzgün göstərin və şifrənizi paylaşmayın. Google girişi aktivdirsə, sizə məxsus hesabı seçin. Başqasının hesabına və ya şəxsi yığımlarına icazəsiz daxil olmağa çalışmayın."],
    ["Girişin dayandırılması", "Təklif olunan qaydaya görə, inzibatçı səbəbi qeyd etməklə müştərinin girişini dayandıra bilər. Bu zaman sessiyalar bağlanar, məlumatlar saxlanar. Hesabın bərpası üçün yenidən giriş tələb olunar. Bu idarəetmə və hesabın silinməsi hazırda aktiv deyil."],
    ["Əqli mülkiyyət və məsuliyyət", "Məhsul adları və nişanları müvafiq hüquq sahiblərinə məxsusdur. Materialı yenidən istifadə edərkən tətbiq olunan hüquqlara və icazələrə riayət edin. Kataloqdakı məlumat natamam ola bilər. Bu layihə qanunla məhdudlaşdırıla bilməyən məsuliyyəti və istifadəçi hüquqlarını istisna etmir."],
  ],
  privacy: [
    ["Hesab və giriş", "Hesab yaratmaq və sizi tanımaq üçün ad, e-poçt ünvanı, istifadəçi identifikatoru, rol, təsdiq vəziyyəti və hesab tarixləri saxlanır. Şifrə ilə girişdə şifrənin özü əvəzinə onun həş dəyəri saxlanır. Sessiya qeydlərinə sessiya açarı, bitmə vaxtı, IP ünvanı və brauzer məlumatı daxil ola bilər."],
    ["Google ilə giriş", "Bu üsul aktiv olduqda sizi Google-un giriş səhifəsinə yönləndiririk. Google-dan hesab identifikatoru, e-poçt, ad və profil şəkli kimi məlumatlar alına bilər. Əlaqəni idarə etmək üçün yerli hesab qeydi və provayderin verdiyi giriş məlumatları saxlanıla bilər. Google şifrənizi AzuraPC-yə daxil etmirsiniz. Google-un öz xidmətinə onun məxfilik qaydaları tətbiq olunur."],
    ["Yığımlar və sorğular", "Müvəqqəti seçimlər brauzerinizdə qalır. Yığımı saxladıqda onun adı, seçdiyiniz komponentlər və sayları hesabınızla əlaqələndirilir. Yeni təklif sorğusu göndərmək bağlıdır. Əvvəlki sorğu varsa, əlaqə məlumatları, qeyd, həmin vaxtkı yığım və qiymətlər, status və cavab tarixçəsi saxlanıla bilər."],
    ["Kim nəyi görə bilər?", "Yığımlarınıza və sorğularınıza giriş hesabınıza bağlıdır. Səlahiyyətli inzibatçılar işlərinə uyğun olaraq sorğulara baxa və daxili qeydlər apara bilərlər. Təhlükəsizliyin və dəyişiklik tarixçəsinin yoxlanması üçün əməliyyat, vaxt və icraçı barədə qeydlər saxlanır."],
    ["Saxlanma və müraciətlər", "Hesabdan çıxmaq məlumatları silmir. Saxlanma müddətləri, məlumatlara baxış, düzəliş və silinmə müraciətlərinin ünvanı və icra qaydası hələ təsdiqlənməyib. Məsul tərəf, məlumatların işlənməsi üçün hüquqi əsaslar və ötürülmə şərtləri dərcdən əvvəl dəqiqləşdirilməlidir."],
  ],
  cookies: [
    ["Kuki nədir?", "Kuki brauzerin saxladığı və uyğun sorğularla sayta qaytardığı kiçik məlumatdır. AzuraPC girişdən sonra sessiyanızı tanımaq və giriş əməliyyatlarını qorumaq üçün zəruri kukilərdən istifadə edir. Analitika və reklam kukiləri istifadə edilmir."],
    ["Google girişi", "Google ilə giriş aktiv olduqda brauzer Google-a yönləndirilə bilər. Geri dönüşün başladığınız girişə aid olduğunu yoxlamaq üçün müvəqqəti vəziyyət məlumatı istifadə oluna bilər. Google-un öz səhifələrində kukiləri Google idarə edir."],
    ["Yığım kuki deyil", "PC yığarkən seçimləriniz cari vərəqin sessiya yaddaşında (sessionStorage, azurapc.pending-lines) saxlanır. Bu, girişdən sonra yığıma qayıtmağa imkan verir. Vərəqi bağlamaq və ya sayt yaddaşını təmizləmək saxlanmamış seçimi itirə bilər. Hesabda saxlanmış yığımlar bundan ayrıca saxlanır."],
    ["Brauzerdə idarəetmə", "Brauzerinizdə sayt məlumatlarına baxa, kukiləri silə və ya bloklaya bilərsiniz. Bu halda giriş və sessiyanın davam etməsi işləməyə bilər. Ortaq cihazda əvvəlcə hesabdan çıxın. Kukini silmək hesabı və serverdəki qeydləri silmir."],
  ],
  "account-deletion": [
    ["Hazırkı vəziyyət", "Hesabın silinməsi hazırda aktiv deyil. Bu səhifə silinmə müraciəti göndərmir. Müraciət kanalı, etiraz qaydası və icra müddəti təsdiqlənməyib. Aşağıdakı qaydalar təklifdir."],
    ["Şəxsiyyətin yoxlanması", "Müştəri öz hesabına daxil olmalı və SİL yazmalıdır. Şifrə ilə giriş varsa, Google əlaqəsi olsa belə, cari şifrə tələb edilər. Yalnız Google ilə girişdə eyni hesabın yenidən təsdiqi və ayrıca son təsdiq tələb olunar. Təkcə Google-dan qayıtmaq hesabı silməz."],
    ["Hansı məlumatlar silinər?", "Bütün yoxlamalar uğurlu olarsa, profil, yerli giriş məlumatları, hesaba aid olduğu dəqiq bilinən təsdiq qeydləri, sessiyalar və saxlanmış yığımlar birlikdə silinər. Digər cihazlarda giriş qüvvədən düşər. Cari brauzerdə sessiya kukiləri və müvəqqəti yığım təmizlənər. Google hesabınız silinməz."],
    ["Nə vaxt silinmə dayanar?", "Saxlanmalı sorğu, baxış qeydi, inzibati fəaliyyət tarixçəsi, hüquqi saxlama öhdəliyi və ya məlumatın kimə aid olması ilə bağlı qeyri-müəyyənlik varsa, hesab silinməz. Sorğuların tərkibi, əlaqə məlumatları, cavablar, daxili qeydlər və məhsul tarixçəsi avtomatik silinməz."],
    ["Girişin bağlanması və tarixçə", "Sessiyaların bağlanması və ya girişin müvəqqəti dayandırılması hesabın silinməsi deyil. Təklif olunan qaydaya görə, əməliyyatın vaxtı, səbəbi, icraçı və hesab identifikatorları məhdud girişli jurnalda saxlanar. Bu qeydlər şəxsi müəyyən etməyə imkan verə bilər."],
    ["Ehtiyat nüsxələr", "Əsas sistemdən silinən məlumat ehtiyat nüsxədə qala bilər. Bərpa zamanı silinmiş məlumatların yenidən əlçatan olmasının qarşısı alınmalıdır. Bu yoxlama təmin edilmədən silinməyə icazə verilməz. Nüsxələrin saxlanma müddəti və tam silinmə tarixi təsdiqlənməyib."],
  ],
};

export const status = "Layihə sənədi · hüquqi baxış gözlənilir";
export const introduction = "Bu mətn qüvvəyə minməyib. Dərcdən əvvəl layihə sahibinin təsdiqi və hüquqi baxış tələb olunur.";
