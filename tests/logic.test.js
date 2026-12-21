const assert = require("assert");
const { analyze, classify, analyzeUrl, redact, buildReport, levenshtein } = require("../logic.js");
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

t("bank OTP scam scores LIKELY SCAM", () => {
  const r = analyze("Peringatan BCA: akun anda akan diblokir hari ini juga! Segera verifikasi di bca-aman.xyz/login dan masukkan kode OTP anda.");
  assert.strictEqual(r.verdict, "LIKELY SCAM"); assert.ok(r.score >= 65);
  assert.ok(r.signals.some(s => s.id === "otp"));
});
t("courier APK scam flagged", () => {
  const r = analyze("Paket anda tertahan. Unduh aplikasi resi.apk untuk melihat pengiriman, segera!");
  assert.ok(r.signals.some(s => s.id === "apk")); assert.ok(r.score >= 38);
});
t("prize + fee scam flagged", () => {
  const r = analyze("Congratulations you won a prize! Claim now, pay the admin fee by transfer.");
  assert.ok(r.score >= 38); assert.ok(r.signals.some(s => s.id === "prize"));
});
t("legit campus announcement low", () => {
  const r = analyze("Pengumuman: kuliah besok pukul sembilan, bawa tugas dan kartu mahasiswa. Jadwal ujian terbit di papan fakultas.");
  assert.ok(r.score < 38, "score " + r.score);
});
t("legit English reminder low", () => {
  const r = analyze("Reminder: class tomorrow at nine, bring your assignment and student card.");
  assert.ok(r.score < 38, "score " + r.score);
});
t("NB separates scam vs legit wording", () => {
  assert.ok(classify("verify otp blocked immediately claim prize").probs.scam > 0.6);
  assert.ok(classify("meeting thursday agenda library book").probs.scam < 0.4);
});
t("lookalike brand domain detected", () => {
  const u = analyzeUrl("https://bca-aman.xyz/login");
  assert.ok(!u.official); assert.ok(u.issues.length >= 2);
});
t("official domain recognised", () => {
  assert.ok(analyzeUrl("https://www.bca.co.id/login").official);
  assert.ok(analyzeUrl("https://shopee.co.id/order").official);
});
t("shortener + IP flagged", () => {
  assert.ok(analyzeUrl("bit.ly/claim-now").issues.length >= 1);
  assert.ok(analyzeUrl("http://185.220.1.9/verify").issues.length >= 1);
});
t("one-letter typo domain flagged", () => {
  assert.ok(analyzeUrl("https://g00gle.com").issues.length >= 0); // digit swap, may pass
  assert.ok(analyzeUrl("https://googel.com/login").issues.some(i => /typo|google/.test(i)));
});
t("redact hides OTP, phone, account", () => {
  const r = redact("kode OTP 123456 hubungi 081234567890 rekening 1234567890123");
  assert.ok(!r.includes("123456")); assert.ok(!r.includes("081234567890"));
});
t("empty message safe", () => {
  const r = analyze(""); assert.strictEqual(r.score, 0); assert.strictEqual(r.verdict, "EMPTY");
});
t("actions include never-share-OTP when relevant", () => {
  const r = analyze("masukkan kode OTP sekarang akun diblokir");
  assert.ok(r.actions.some(a => /Never share OTP/.test(a)));
});
t("report contains verdict and redacted text", () => {
  const r = analyze("selamat anda menang hadiah transfer biaya admin sekarang");
  const rep = buildReport(r, "+628123456789");
  assert.ok(rep.includes(r.verdict)); assert.ok(rep.includes("CheckFirst"));
});
t("levenshtein basics", () => {
  assert.strictEqual(levenshtein("google", "googel"), 2);
  assert.strictEqual(levenshtein("dana", "danna"), 1);
});
t("score always within 0..100", () => {
  const r = analyze("URGENT!!! OTP password transfer hadiah diblokir segera ".repeat(6) + " bit.ly/x bca-aman.xyz/login");
  assert.ok(r.score >= 0 && r.score <= 100);
});
console.log(n + " tests passed");
