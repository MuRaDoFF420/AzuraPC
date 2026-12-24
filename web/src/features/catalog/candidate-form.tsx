"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { manufacturerSources } from "./discovery";
import { hardwareCategories, specificationFields, type HardwareCategory } from "./specifications";
import { categoryNames } from "./verified-model-picker";
import { Button } from "@/components/ui/button";

export function CandidateForm({ disabled }: { disabled: boolean }) {
  const [category, setCategory] = useState<HardwareCategory>("cpu");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setMessage("");
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const payload = { manufacturer: data.get("manufacturer"), category, model: data.get("model"), partNumber: data.get("partNumber") || null,
        family: data.get("family") || null, sourceUrl: data.get("sourceUrl"), sourceType: data.get("sourceType"), observedOn: data.get("observedOn"),
        notes: data.get("notes"), specifications: JSON.parse(String(data.get("specifications"))), evidence: JSON.parse(String(data.get("evidence"))), identityChecked: data.get("identityChecked") === "on" };
      const response = await fetch("/api/admin/candidates", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      setMessage(response.ok ? `Namizəd saxlanıldı: ${result.id}. İnsan yoxlaması gözlənilir.` : result.error);
      if (response.ok) { form.reset(); setCategory("cpu"); router.refresh(); }
    } catch (error) { setMessage(error instanceof SyntaxError ? "Texniki məlumat və sübutlar etibarlı JSON olmalıdır." : "Bağlantı kəsildi. Təkrar göndərməzdən əvvəl siyahını yoxlayın."); }
    finally { setPending(false); }
  }
  return <section className="candidate-manual-intake"><div className="candidate-intake-heading"><h2>Rəsmi mənbədən namizəd əlavə et</h2><span>Əl ilə qəbul</span></div>
    <p>Mənbəni özünüz açın, dəqiq model və variantı yoxlayın. Ünvanın qəbul edilməsi məlumatın təsdiqi və ya istifadə lisenziyası deyil.</p>
    <form onSubmit={submit} className="catalog-admin-controls">
      <fieldset disabled={disabled || pending} style={{ display: "grid", gap: 16, width: "100%", minWidth: 0, border: 0 }}>
        <label>İstehsalçı<input name="manufacturer" list="manufacturer-suggestions" required maxLength={200} defaultValue="Intel" /><datalist id="manufacturer-suggestions">{Object.keys(manufacturerSources).map(name => <option key={name} value={name} />)}</datalist></label>
        <p>Yeni istehsalçı üçün rəsmi mənbə və istifadə hüquqları insan tərəfindən yoxlanmalıdır. Mənbə avtomatik açılmır.</p>
        <label>Kateqoriya<select name="category" value={category} onChange={event => setCategory(event.target.value as HardwareCategory)}>{hardwareCategories.map(key => <option key={key} value={key}>{categoryNames[key]}</option>)}</select></label>
        <label>Dəqiq model və variant<input name="model" required maxLength={200} /></label>
        <label>Part nömrəsi / SKU<input name="partNumber" maxLength={200} /></label>
        <label>Ailə / seriya<input name="family" maxLength={200} /></label>
        <label>Rəsmi məhsul mənbəyi<input name="sourceUrl" type="url" required maxLength={2000} /></label>
        <label>Mənbə növü<select name="sourceType"><option value="product_page">Məhsul səhifəsi</option><option value="specification_document">Texniki sənəd</option></select></label>
        <label>Müşahidə tarixi<input name="observedOn" type="date" required /></label>
        <label>Mənbə və variant qeydləri<textarea name="notes" required minLength={10} maxLength={1200} rows={3} /></label>
        <p>Qəbul edilən texniki açarlar: {Object.keys(specificationFields[category]).join(", ")}. Vahidlər açarlarda göstərilir. Məlumat yoxdursa, boş obyekt və ya null istifadə edin.</p>
        <label>Texniki məlumat (JSON)<textarea name="specifications" defaultValue="{}" required maxLength={12000} rows={5} spellCheck={false} /></label>
        <label>Sahə üzrə sübut (JSON)<textarea name="evidence" defaultValue="{}" required maxLength={8000} rows={5} spellCheck={false} /></label>
        <p>Hər texniki açar üçün state və locator yazın. state: manufacturer_confirmed (mənbədə təsdiqlənir), missing (yoxdur), conflicting (ziddiyyətlidir), needs_review (yoxlanmalıdır). locator mənbədə bölmə/səhifəni göstərir. Yalnız manufacturer_confirmed dəyəri null-dan fərqli ola bilər.</p>
        <label className="candidate-confirmation"><input type="checkbox" name="identityChecked" required /><span>Mənbədə dəqiq model, SKU və variantı yoxladım; GPU çipini konkret kartla qarışdırmadım.</span></label>
        <Button className="candidate-submit" type="submit">{pending ? "Saxlanır..." : "Yoxlamaya göndər"}</Button>
      </fieldset>
      <p role="status" aria-live="polite">{message}</p>
    </form>
  </section>;
}
