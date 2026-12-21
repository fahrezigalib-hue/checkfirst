"use strict";
/* CheckFirst logic — pure, offline. Two layers:
   1) A tiny multinomial Naive Bayes text classifier (English + Indonesian)
      trained at load on the embedded labelled corpus below.
   2) Deterministic safety signals (OTP requests, lookalike domains, APK
      attachments, urgency, money asks) that a word model cannot see.
   No network, no API key, no message ever leaves the device. */

const TRAINING = [
  // scam
  ["scam","your account will be blocked verify now enter your otp code immediately"],
  ["scam","congratulations you won a prize claim your reward pay the admin fee"],
  ["scam","akun anda akan diblokir segera verifikasi masukkan kode otp sekarang"],
  ["scam","selamat anda menang hadiah klaim sekarang transfer biaya admin"],
  ["scam","paket anda tertahan unduh aplikasi apk untuk melihat resi pengiriman"],
  ["scam","your package is held download the apk file to track delivery"],
  ["scam","urgent action required confirm your password or account suspended today"],
  ["scam","segera konfirmasi kata sandi anda atau rekening dibekukan hari ini"],
  ["scam","investasi untung besar dalam sehari deposit sekarang jangan sampai terlambat"],
  ["scam","double your money investment guaranteed profit deposit now limited slots"],
  ["scam","pinjaman online cair cepat tanpa jaminan klik tautan isi data ktp"],
  ["scam","kerja paruh waktu gaji besar tugas like transfer deposit untuk membuka tugas"],
  ["scam","part time job easy money like videos deposit to unlock higher tasks"],
  ["scam","bank security alert unusual login verify identity share the code we sent"],
  ["scam","peringatan keamanan bank login mencurigakan bagikan kode yang kami kirim"],
  ["scam","you are selected winner iphone free claim before midnight pay shipping"],
  ["scam","anda terpilih pemenang iphone gratis klaim sebelum tengah malam bayar ongkir"],
  ["scam","verify your wallet seed phrase to avoid suspension enter recovery words"],
  ["scam","masukkan frasa pemulihan dompet anda agar tidak dibekukan"],
  ["scam","tax refund pending confirm bank account details to receive payment"],
  // legitimate
  ["legit","reminder class tomorrow at nine bring your assignment and student card"],
  ["legit","pengumuman kuliah besok pukul sembilan bawa tugas dan kartu mahasiswa"],
  ["legit","your order has shipped track it in the app estimated delivery friday"],
  ["legit","pesanan anda sudah dikirim lacak di aplikasi estimasi tiba jumat"],
  ["legit","meeting moved to thursday afternoon please review the attached agenda"],
  ["legit","rapat dipindah kamis sore silakan baca agenda terlampir"],
  ["legit","receipt for your payment thank you see you again at our store"],
  ["legit","struk pembayaran anda terima kasih sampai jumpa lagi di toko kami"],
  ["legit","library book due next week renew online or return to front desk"],
  ["legit","buku perpustakaan jatuh tempo minggu depan perpanjang online atau kembalikan"],
  ["legit","happy birthday hope you have a wonderful day with family and friends"],
  ["legit","selamat ulang tahun semoga sehat selalu bersama keluarga dan teman"],
  ["legit","the workshop registration closes friday seats are limited for students"],
  ["legit","pendaftaran workshop ditutup jumat kursi terbatas untuk mahasiswa"],
  ["legit","your appointment is confirmed please arrive fifteen minutes early"],
  ["legit","janji temu anda terkonfirmasi silakan datang lima belas menit lebih awal"],
  ["legit","exam schedule published check the faculty board for your room number"],
  ["legit","jadwal ujian terbit cek papan fakultas untuk nomor ruangan anda"],
  ["legit","team lunch at noon tomorrow let me know if you can join us"],
  ["legit","makan siang tim besok siang kabari saya jika bisa ikut"],
];

function tokenize(text) {
  return (String(text || "").toLowerCase().match(/[a-z0-9]+/g) || [])
    .filter(w => w.length > 2);
}

function trainNB(docs) {
  const classes = {}, vocab = new Set();
  for (const [label, text] of docs) {
    classes[label] = classes[label] || { docs: 0, counts: {}, total: 0 };
    classes[label].docs++;
    for (const w of tokenize(text)) {
      vocab.add(w);
      classes[label].counts[w] = (classes[label].counts[w] || 0) + 1;
      classes[label].total++;
    }
  }
  return { classes, vocabSize: vocab.size, docCount: docs.length };
}

const MODEL = trainNB(TRAINING);

function classify(text, model) {
  model = model || MODEL;
  const tokens = tokenize(text);
  const scores = {}, contributions = [];
  for (const label of Object.keys(model.classes)) {
    const c = model.classes[label];
    scores[label] = Math.log(c.docs / model.docCount);
    for (const w of tokens) {
      scores[label] += Math.log(((c.counts[w] || 0) + 1) / (c.total + model.vocabSize));
    }
  }
  const labels = Object.keys(scores);
  const max = Math.max(...labels.map(l => scores[l]));
  const exps = {}; let sum = 0;
  for (const l of labels) { exps[l] = Math.exp(scores[l] - max); sum += exps[l]; }
  const probs = {}; for (const l of labels) probs[l] = exps[l] / sum;
  // per-token log-odds toward scam, for explanation
  const s = model.classes.scam, g = model.classes.legit;
  const seen = {};
  for (const w of tokens) {
    if (seen[w]) continue; seen[w] = 1;
    const lo = Math.log(((s.counts[w] || 0) + 1) / (s.total + model.vocabSize))
             - Math.log(((g.counts[w] || 0) + 1) / (g.total + model.vocabSize));
    if (Math.abs(lo) > 0.35) contributions.push({ word: w, logOdds: +lo.toFixed(2) });
  }
  contributions.sort((a, b) => b.logOdds - a.logOdds);
  return { probs, tokens, contributions: contributions.slice(0, 8) };
}

const BRANDS = {
  bca: "bca.co.id", bri: "bri.co.id", mandiri: "bankmandiri.co.id",
  dana: "dana.id", ovo: "ovo.id", gopay: "gopay.co.id",
  shopee: "shopee.co.id", tokopedia: "tokopedia.com",
  telkomsel: "telkomsel.com", google: "google.com",
  whatsapp: "whatsapp.com", instagram: "instagram.com",
  paypal: "paypal.com", apple: "apple.com", microsoft: "microsoft.com",
  jne: "jne.co.id", jnt: "jet.co.id", pos: "posindonesia.co.id",
};
const SHORTENERS = ["bit.ly","tinyurl.com","t.co","s.id","cutt.ly","rebrand.ly","shorturl.at","rb.gy","is.gd","ow.ly"];
const RISKY_TLD = [".xyz",".top",".click",".live",".online",".site",".icu",".buzz",".work",".fun"];

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
    d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
  return d[m][n];
}

function extractUrls(text) {
  const raw = String(text || "").match(/(https?:\/\/[^\s<>"')]+|www\.[^\s<>"')]+|\b[a-z0-9-]+\.[a-z]{2,}(?:\.[a-z]{2})?(?:\/[^\s<>"')]*)?)/gi) || [];
  return [...new Set(raw.map(u => u.replace(/[.,;!?]+$/, "")))];
}

function analyzeUrl(url) {
  const issues = [];
  let host = url.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "");
  const path = host.includes("/") ? host.slice(host.indexOf("/")) : "";
  host = host.split("/")[0].split("@").pop().split(":")[0];
  const labels = host.split(".");
  const registrable = labels.slice(-2).join(".");
  const official = Object.values(BRANDS).some(d => host === d || host.endsWith("." + d));
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) issues.push("raw IP address instead of a domain");
  if (host.includes("xn--")) issues.push("punycode domain (can disguise lookalike letters)");
  if (SHORTENERS.includes(registrable) || SHORTENERS.includes(host)) issues.push("link shortener hides the real destination");
  if (url.includes("@")) issues.push("'@' in the URL can hide the real host");
  if (labels.length >= 4) issues.push("many subdomains, a common impersonation trick");
  if (RISKY_TLD.some(t => host.endsWith(t))) issues.push("cheap throwaway domain ending");
  if (!official) {
    for (const [brand, domain] of Object.entries(BRANDS)) {
      const core = labels[labels.length - 2] || "";
      if (host.includes(brand) && registrable !== domain && !domain.endsWith(registrable))
        issues.push(`uses the name "${brand}" but is not ${domain}`);
      else if (core.length >= 4 && levenshtein(core, brand) <= (brand.length >= 6 ? 2 : 1))
        issues.push(`domain looks like a typo of "${brand}"`);
    }
  }
  if (/login|verify|otp|secure|update|confirm|claim/.test(path) && !official)
    issues.push("login/verify wording in the path of an unofficial site");
  return { url, host, official, issues: [...new Set(issues)] };
}

const SIGNALS = [
  { id: "otp", weight: 30, label: "Asks for an OTP / verification code",
    re: /\b(otp|kode verifikasi|verification code|kode rahasia|one[- ]time (code|password)|pin anda|your pin)\b/i,
    why: "No bank or platform ever needs your OTP. Sharing it hands over the account." },
  { id: "password", weight: 26, label: "Asks for a password / seed phrase",
    re: /\b(password|kata sandi|seed phrase|frasa pemulihan|recovery (phrase|words)|cvv)\b/i,
    why: "Legitimate services never ask you to send credentials in a message." },
  { id: "apk", weight: 28, label: "Pushes an APK / app install from a message",
    re: /\.apk\b|unduh aplikasi|download (the|this) app|install aplikasi/i,
    why: "Fake courier/bank APKs are a top phone-takeover route in Indonesia. Real apps come from the official store." },
  { id: "urgency", weight: 14, label: "Urgency / threat pressure",
    re: /\b(urgent|immediately|segera|sekarang juga|hari ini juga|akan diblokir|will be (blocked|suspended|closed)|dibekukan|terakhir|deadline|dalam 1x24|24 jam)\b/i,
    why: "Panic is the tool: it stops you checking through an official channel." },
  { id: "money", weight: 18, label: "Asks you to transfer / deposit / pay a fee",
    re: /\b(transfer|deposit|biaya admin|admin fee|bayar(kan)? (biaya|ongkir|pajak)|pay (the|a) (fee|shipping|tax)|top ?up dulu)\b/i,
    why: "Real prizes and refunds never require paying first." },
  { id: "prize", weight: 16, label: "Too-good prize / guaranteed profit",
    re: /\b(congratulations|selamat anda (menang|terpilih)|you (won|are selected)|hadiah|pemenang|guaranteed profit|untung (besar|pasti)|double your money)\b/i,
    why: "Unsolicited winnings are bait; the 'fee to claim' is the actual product." },
  { id: "secrecy", weight: 12, label: "Tells you to keep it secret / move off-platform",
    re: /\b(jangan (beritahu|bilang)|keep (this|it) secret|rahasia(kan)? (ini|dulu)|chat (saya|kami) di whatsapp|hubungi (nomor|admin) (ini|berikut))\b/i,
    why: "Isolating you from people who would spot the scam is deliberate." },
  { id: "identity", weight: 16, label: "Asks for ID / bank details",
    re: /\b(no\.? ?ktp|nomor ktp|nik anda|foto ktp|nomor rekening|bank account (number|details)|data diri lengkap)\b/i,
    why: "Identity documents enable loans and accounts opened in your name." },
];

function redact(text) {
  return String(text || "")
    .replace(/\b\d{16}\b/g, "[16-digit number hidden]")
    .replace(/\b(?:\+?62|0)8\d{7,12}\b/g, "[phone hidden]")
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, "[email hidden]")
    .replace(/\b(otp|kode|code|pin)(\D{0,12})\d{4,8}\b/gi, "$1$2[hidden]")
    .replace(/\b\d{10,15}\b/g, "[account number hidden]");
}

function analyze(text, sender) {
  const msg = String(text || "");
  const nb = classify(msg);
  const urls = extractUrls(msg).map(analyzeUrl);
  const signals = [];
  for (const s of SIGNALS) {
    const m = msg.match(s.re);
    if (m) signals.push({ id: s.id, label: s.label, weight: s.weight, why: s.why, evidence: m[0] });
  }
  let urlScore = 0;
  for (const u of urls) {
    if (u.official) urlScore -= 6;
    urlScore += Math.min(30, u.issues.length * 11);
  }
  const caps = (msg.match(/[A-Z]/g) || []).length;
  const letters = (msg.match(/[A-Za-z]/g) || []).length;
  const shouty = letters > 40 && caps / letters > 0.45;
  if (shouty) signals.push({ id: "shouty", label: "Mostly ALL CAPS shouting", weight: 5,
    why: "Official notices rarely shout; scam blasts often do.", evidence: "caps ratio " + Math.round(caps / letters * 100) + "%" });
  const excl = (msg.match(/!/g) || []).length;
  if (excl >= 3) signals.push({ id: "excl", label: "Excessive exclamation marks", weight: 4,
    why: "Manufactured excitement/pressure.", evidence: excl + " × '!'" });

  const signalScore = signals.reduce((a, s) => a + s.weight, 0);
  const nbScore = Math.round(nb.probs.scam * 45);
  let score = Math.max(0, Math.min(100, nbScore + signalScore + urlScore));
  if (!msg.trim()) score = 0;
  const verdict = !msg.trim() ? "EMPTY"
    : score >= 65 ? "LIKELY SCAM" : score >= 38 ? "SUSPICIOUS" : score >= 18 ? "BE CAREFUL" : "NO STRONG SIGNALS";

  const actions = [];
  if (score >= 38) actions.push("Do not tap links, install files, or reply with codes from this message.");
  if (signals.some(s => s.id === "otp" || s.id === "password"))
    actions.push("Never share OTP/PIN/password — not even with someone claiming to be the bank.");
  if (signals.some(s => s.id === "apk"))
    actions.push("Delete the APK. Only install apps from the official store, searched by yourself.");
  if (urls.some(u => !u.official && u.issues.length))
    actions.push("Type the official address yourself or open the official app — never via this link.");
  if (score >= 18) actions.push("Verify through an official channel you find yourself (app, card number, official site).");
  if (score >= 65) actions.push("Warn family/friends who may have received the same message, then report & block the sender.");
  if (score < 18 && msg.trim()) actions.push("No strong signals found — still verify money/credential requests via official channels. This tool cannot guarantee safety.");
  if (sender && /^\+?\d[\d\s-]{7,}$/.test(sender.trim()) && score >= 38)
    actions.push("Sender is a plain phone number, not a registered business name — another reason to distrust it.");

  return { score, verdict, nb: { scamProb: +nb.probs.scam.toFixed(3), contributions: nb.contributions },
           signals, urls, actions, redacted: redact(msg) };
}

function buildReport(result, sender) {
  const lines = [
    "CheckFirst scam-message report",
    "Verdict: " + result.verdict + " (" + result.score + "/100)",
    "Sender: " + (sender || "(not given)"),
    "Text model scam probability: " + Math.round(result.nb.scamProb * 100) + "%",
    "",
    "Signals:",
    ...(result.signals.length ? result.signals.map(s => `- ${s.label} [evidence: "${s.evidence}"]`) : ["- none"]),
    "",
    "Links:",
    ...(result.urls.length ? result.urls.map(u => `- ${u.url} -> ${u.host}${u.official ? " (official domain)" : ""}${u.issues.length ? ": " + u.issues.join("; ") : ""}`) : ["- none"]),
    "",
    "Message (redacted):",
    result.redacted,
    "",
    "Generated offline by CheckFirst. Heuristic aid only — verify via official channels.",
  ];
  return lines.join("\n");
}

if (typeof module !== "undefined") module.exports = { analyze, classify, analyzeUrl, extractUrls, redact, buildReport, levenshtein, tokenize };
