/* All source content is untrusted text. No HTML interpolation, local storage, or actor inputs. */
const el = id => document.getElementById(id);
const statuses = { pending_review: ["🕒", "Gözləyir"], rejected: ["❌", "Rədd edildi"], verified: ["✅", "Təsdiqlənib"], revoked: ["", "Geri götürülüb"] };
const categories = { cpu: "Prosessor", gpu: "Videokart", motherboard: "Ana plata", ram: "Operativ yaddaş", storage: "Yaddaş qurğusu", psu: "Enerji bloku", case: "Korpus", cooling: "Soyutma", accessory: "Aksesuarlar" };
const states = { manufacturer_confirmed: "İstehsalçı sübutu qeydə alınıb", missing: "Sübut çatışmır", conflicting: "Ziddiyyət var", needs_review: "Yoxlanmalıdır" };
let selected, prepared, offset = 0, request = 0, busy = false;
const node = (tag, text, className) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (className) n.className = className; return n; };
function badge(status) {
  const value = statuses[status] ?? ["", "Naməlum status"];
  const n = node("span", undefined, "badge"), icon = node("span", value[0], "status-icon");
  icon.setAttribute("aria-hidden", "true"); n.append(icon, node("span", value[1])); return n;
}
function link(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return node("span", url || "Qeyd edilməyib");
    const a = node("a", url); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; return a;
  } catch { return node("span", url || "Qeyd edilməyib"); }
}
function row(dl, name, value) {
  const description = node("dd");
  if (value instanceof Node) description.append(value);
  else description.textContent = value || "Qeyd edilməyib";
  dl.append(node("dt", name), description);
}
function date(value) { const d = new Date(value); return Number.isNaN(d.getTime()) ? value : d.toLocaleString("az-AZ", { timeZone: "UTC" }) + " UTC"; }
function updateSession(state, canDecide = false) {
  const loginUrl = `http://127.0.0.1:3000/login?returnTo=${encodeURIComponent(window.location.origin + "/")}`;
  el("login").href = loginUrl;
  const statusEl = el("sessionStatus");
  const loginEl = el("login");
  const noticeEl = el("sessionNotice");

  statusEl.hidden = false;
  if (state === "fresh" || (state === true && canDecide)) {
    statusEl.textContent = "Sahib hesabı aktivdir";
    loginEl.hidden = true;
    if (noticeEl) noticeEl.hidden = true;
  } else if (state === "stale" || state === false || (state === true && !canDecide)) {
    statusEl.textContent = "Giriş vaxtı bitib (15 dəqiqə)";
    loginEl.hidden = false;
    loginEl.textContent = "Girişi yenilə (təkrar daxil ol)";
    if (noticeEl) {
      noticeEl.hidden = false;
      noticeEl.textContent = "Qərar vermək üçün son 15 dəqiqədə daxil olmalısınız. Zəhmət olmasa girişi yeniləyin.";
    }
  } else if (state === "unauthorized") {
    statusEl.textContent = "Səlahiyyət yoxdur (yalnız təyin edilmiş sahib)";
    loginEl.hidden = false;
    loginEl.textContent = "Sahib hesabı ilə daxil ol";
    if (noticeEl) {
      noticeEl.hidden = false;
      noticeEl.textContent = "Bu bölmə yalnız sistem sahibi üçündür.";
    }
  } else if (state === "unauthenticated" || state === null) {
    statusEl.textContent = "Daxil olunmayıb";
    loginEl.hidden = false;
    loginEl.textContent = "Hesaba daxil ol";
    if (noticeEl) noticeEl.hidden = true;
  }
}
async function api(path, data) {
  const response = await fetch(path, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  let result;
  try { result = await response.json(); } catch { result = { error: `Server cavab vermədi (${response.status})` }; }
  if (!response.ok) {
    const error = new Error(result.error || `Xəta baş verdi (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return result;
}
async function show(id) {
  const version = ++request;
  selected = null; el("detail").hidden = true; el("empty").hidden = false;
  try {
    const data = await api("/detail", { candidateId: id });
    if (version !== request) return;
    if (data.fresh !== undefined) {
      if (data.fresh && data.canDecide) updateSession("fresh", true);
      else updateSession("stale", false);
    }
    selected = data; prepared = null;
    const { candidate: item, evidence: e } = data;
    el("review").reset(); el("reviewError").textContent = "";
    el("detail").hidden = false; el("empty").hidden = true;
    el("title").textContent = `${item.manufacturer} ${item.model}`;
    el("identity").textContent = `${categories[item.category] ?? item.category} · Hissə nömrəsi: ${item.part_number ?? "Qeyd edilməyib"}`;
    el("detailStatus").replaceChildren(badge(item.status));
    const source = el("sourceFacts"); source.replaceChildren();
    row(source, "Mənbə adı", e.sourceName); row(source, "İstehsalçı mənbəsi", link(e.sourceUrl));
    row(source, "Mənbə reviziyası", e.revision); row(source, "Qeydə alınmış lisenziya", e.licenseIdentity);
    row(source, "Lisenziya sübutu", e.rightsEvidenceUrl ? link(e.rightsEvidenceUrl) : "");
    row(source, "Qeydə alınmış istifadə əsası", e.rightsBasis);
    row(source, "Aidetmə qeydi", e.attribution);
    el("rightsWarning").textContent = e.rightsWarning;
    el("sourceNotes").textContent = e.notes;
    el("references").replaceChildren(...e.references.map(url => link(url)));
    const dates = el("dates"); dates.replaceChildren();
    row(dates, "Orijinal müşahidə tarixi", e.observedOn);
    row(dates, "Cari server vaxtı", date(e.serverTime));
    row(dates, "Keçən müddət", e.elapsedDays === null ? "" : `${e.elapsedDays} gün`);
    el("facts").replaceChildren(...e.facts.map(fact => {
      const n = node("div", undefined, "fact");
      n.append(node("strong", fact.label), node("span", fact.displayValue),
        node("p", `${states[fact.state] ?? "Naməlum sübut vəziyyəti"} · ${fact.locator || "İstinad yoxdur"}`, "small"));
      return n;
    }));
    el("summary").textContent = e.summary;
    el("rawEvidence").textContent = JSON.stringify(item.specifications, null, 2) + "\n\n" + item.provenance;
    const warnings = [...e.blockers, ...e.exceptions];
    el("blockers").hidden = !warnings.length;
    el("blockers").replaceChildren(...warnings.map(warning => node("p", warning)));
    el("resolution").hidden = !!e.recordedRights || e.blockers.length > 0;
    el("review").hidden = item.status !== "pending_review";
    el("approve").disabled = e.blockers.length > 0;
    el("history").replaceChildren(...item.history.map(event => {
      let audit; try { audit = JSON.parse(event.reason); } catch { audit = null; }
      const n = node("article", undefined, "history-event");
      n.append(badge(event.decision), node("p", `${event.reviewer} · ${date(audit?.reviewedAt ?? event.created_at)}`),
        node("p", audit?.note || audit?.reason || event.reason, "preserve"));
      const details = node("details"); details.append(node("summary", "Tam audit qeydi"), node("pre", JSON.stringify(audit ?? event, null, 2)));
      n.append(details); return n;
    }));
    if (!item.history.length) el("history").append(node("p", "Hələ qərar verilməyib."));
    for (const button of el("queue").children) button.setAttribute("aria-pressed", String(button.dataset.id === id));
    el("title").focus({ preventScroll: true });
    if (innerWidth < 900) el("detail").scrollIntoView({ block: "start" });
  } catch (error) { if (version === request) el("status").textContent = error.message; }
}
async function load(nextOffset = offset) {
  try {
    const data = await api("/page", { offset: nextOffset });
    if (data.fresh && data.canDecide) {
      updateSession("fresh", true);
    } else if (data.fresh !== undefined) {
      updateSession("stale", false);
    }
    offset = data.offset; el("queue").replaceChildren();
    for (const item of data.candidates) {
      const button = node("button", undefined, "candidate"); button.type = "button"; button.dataset.id = item.id;
      button.setAttribute("aria-pressed", String(selected?.candidate.id === item.id));
      button.append(node("span", categories[item.category] ?? item.category, "small"), node("strong", `${item.manufacturer} ${item.model}`), badge(item.status));
      button.onclick = () => show(item.id); el("queue").append(button);
    }
    if (!data.candidates.length) el("queue").append(node("p", "Bu səhifədə namizəd yoxdur."));
    el("counts").replaceChildren(...["pending_review", "rejected", "verified"].map(status => {
      const n = node("div"); n.append(badge(status), node("strong", String(data.counts[status]))); return n;
    }));
    el("pagination").textContent = data.total ? `${offset + 1}–${offset + data.candidates.length} / ${data.total}` : "0";
    el("previous").disabled = offset === 0; el("next").disabled = offset + data.pageSize >= data.total;
  } catch (error) {
    if (error.status === 401) updateSession("unauthenticated");
    else if (error.status === 403) updateSession("unauthorized");
    throw error;
  }
}
async function refresh(nextOffset = offset) {
  el("refresh").disabled = true;
  try { await load(nextOffset); el("status").textContent = "Növbə yeniləndi."; }
  catch (error) { el("status").textContent = error.message; }
  finally { el("refresh").disabled = false; }
}
el("refresh").onclick = () => refresh();
el("previous").onclick = () => refresh(Math.max(0, offset - 50));
el("next").onclick = () => refresh(offset + 50);
el("review").onsubmit = event => event.preventDefault();
async function prepare(decision) {
  if (!selected || busy) return;
  busy = true; const current = selected;
  el("reviewError").textContent = "";
  try {
    const input = { candidateId: current.candidate.id, inspection: current.inspection, decision, note: el("note").value };
    if (decision === "verified" && !current.evidence.recordedRights) {
      input.rightsResolution = { basis: el("basis").value, evidenceUrl: el("licenseUrl").value, attribution: el("attribution").value };
      if (!el("review").reportValidity()) return;
    }
    const result = await api("/prepare", input);
    if (selected !== current) return;
    prepared = result;
    el("dialogTitle").textContent = decision === "verified" ? "Modeli təsdiqləyirsiniz?" : "Modeli rədd edirsiniz?";
    el("dialogIdentity").textContent = result.identity;
    el("dialogPart").textContent = `Hissə nömrəsi: ${result.partNumber ?? "Qeyd edilməyib"}`;
    el("consequence").textContent = decision === "verified"
      ? "Status: Təsdiqlənib. Model kanonik kataloqa əlavə olunacaq. Qərar və təsdiq etdiyiniz sübutlar dəyişməz tarixçəyə yazılacaq."
      : "Status: Rədd edildi. Model kanonik kataloqa əlavə edilməyəcək. Səbəb dəyişməz tarixçəyə yazılacaq.";
    el("dialogNote").textContent = result.note ? `Qeyd: ${result.note}` : "";
    el("acknowledgmentText").textContent = result.acknowledgment;
    el("acknowledgment").checked = false; el("commit").disabled = true; el("dialogError").textContent = "";
    el("confirmation").showModal();
  } catch (error) {
    el("reviewError").textContent = error.message;
    if (error.message.includes("15 dəqiqədə giriş") || error.message.includes("yenidən daxil olub")) {
      updateSession(false);
    }
  }
  finally { busy = false; }
}
el("approve").onclick = () => prepare("verified");
el("reject").onclick = () => prepare("rejected");
el("acknowledgment").onchange = () => { el("commit").disabled = !el("acknowledgment").checked || !prepared; };
el("cancel").onclick = () => el("confirmation").close();
el("confirmation").onclose = () => { prepared = null; };
el("confirmation").oncancel = event => { if (busy) event.preventDefault(); };
el("confirmForm").onsubmit = async event => {
  event.preventDefault();
  if (!prepared || !el("acknowledgment").checked || busy) return;
  const ticket = prepared.ticket; prepared = null; busy = true;
  el("commit").disabled = true; el("cancel").disabled = true;
  try {
    await api("/decide", { ticket, acknowledged: true });
    el("confirmation").close(); selected = null; request++;
    el("detail").hidden = true; el("empty").hidden = false;
    let message = "Qərar tarixçəyə yazıldı. Növbəti namizədi seçin.";
    try { await load(0); } catch { message += " Növbə yenilənmədi; «Növbəni yenilə» düyməsinə basın."; }
    el("status").textContent = message; el("refresh").focus();
  } catch (error) { el("dialogError").textContent = `${error.message} Geri qayıdıb qərarı yenidən hazırlayın.`; }
  finally { busy = false; el("cancel").disabled = false; }
};
refresh(0);
