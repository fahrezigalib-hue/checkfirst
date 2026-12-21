const PRESETS = {
  bank: { sender: "+62 812-3456-7890",
    msg: "PERINGATAN BCA: akun anda akan diblokir hari ini juga! Segera verifikasi di https://bca-aman.xyz/login dan masukkan kode OTP yang kami kirim agar rekening tidak dibekukan." },
  courier: { sender: "+62 813-9876-5432",
    msg: "Paket anda tertahan di gudang. Unduh aplikasi untuk melihat resi pengiriman: resi-paket.apk — segera install dan login agar paket tidak dikembalikan." },
  prize: { sender: "ADMIN HADIAH",
    msg: "SELAMAT ANDA MENANG hadiah iPhone gratis! Anda terpilih sebagai pemenang. Klaim sekarang sebelum tengah malam, cukup transfer biaya admin dan bayar ongkir." },
  legit: { sender: "Fakultas",
    msg: "Pengumuman: kuliah besok pukul sembilan, bawa tugas dan kartu mahasiswa. Jadwal ujian terbit di papan fakultas, cek nomor ruangan anda." },
};
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let current = null;

function render() {
  const r = analyze($("msg").value, $("sender").value);
  current = r;
  const color = r.score >= 65 ? "#ef4444" : r.score >= 38 ? "#f59e0b" : r.score >= 18 ? "#eab308" : "#14b8a6";
  $("score").textContent = $("msg").value.trim() ? r.score : "–";
  $("gaugeFill").style.background = `conic-gradient(${color} ${r.score * 3.6}deg,#1a2947 0deg)`;
  $("verdict").textContent = r.verdict === "EMPTY" ? "Paste a message" : r.verdict;
  $("verdict").style.color = color;
  $("nbLine").textContent = $("msg").value.trim()
    ? `Text model: ${Math.round(r.nb.scamProb * 100)}% scam-like wording · ${r.signals.length} safety signal(s) · ${r.urls.length} link(s)` : "";
  $("signals").innerHTML = r.signals.length ? r.signals.map(s =>
    `<div class="signal"><b>${esc(s.label)} <span class="ev">“${esc(s.evidence)}”</span></b><p>${esc(s.why)}</p></div>`).join("")
    : `<p class="muted">No hard safety signals found.</p>`;
  $("urls").innerHTML = r.urls.length ? r.urls.map(u =>
    `<div class="url">${esc(u.url)}<br>${u.official
      ? `<span class="good">✓ official domain (${esc(u.host)})</span>`
      : u.issues.length ? u.issues.map(i => `<span class="bad">✗ ${esc(i)}</span>`).join("<br>")
      : `<span class="muted">no obvious domain tricks — still verify</span>`}</div>`).join("")
    : `<p class="muted">No links in this message.</p>`;
  $("actions").innerHTML = r.actions.map(a => `<li>${esc(a)}</li>`).join("");
  $("words").innerHTML = r.nb.contributions.length ? r.nb.contributions.map(c =>
    `<span class="chip ${c.logOdds > 0 ? "hot" : "cool"}">${esc(c.word)} ${c.logOdds > 0 ? "+" : ""}${c.logOdds}</span>`).join("")
    : "—";
}
document.querySelectorAll("[data-preset]").forEach(b => b.onclick = () => {
  const p = PRESETS[b.dataset.preset];
  $("sender").value = p.sender; $("msg").value = p.msg; render();
});
$("msg").addEventListener("input", render);
$("sender").addEventListener("input", render);
$("copyReport").onclick = async () => {
  await navigator.clipboard.writeText(buildReport(current, $("sender").value));
  $("copyReport").textContent = "✓ Copied";
  setTimeout(() => $("copyReport").textContent = "📋 Copy redacted report", 1600);
};
$("download").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([buildReport(current, $("sender").value)], { type: "text/plain" }));
  a.download = "checkfirst-report.txt"; a.click(); URL.revokeObjectURL(a.href);
};
// Screenshot / demo deep links: ?preset=bank|courier|prize|legit
const q = new URLSearchParams(location.search).get("preset");
if (q && PRESETS[q]) { $("sender").value = PRESETS[q].sender; $("msg").value = PRESETS[q].msg; }
else { $("sender").value = PRESETS.bank.sender; $("msg").value = PRESETS.bank.msg; }
render();
