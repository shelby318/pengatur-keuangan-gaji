"use strict";

const POS = [
  { id: "biaya-hidup", nama: "Biaya hidup", rekomendasi: 40 },
  { id: "cicilan", nama: "Cicilan", rekomendasi: 20 },
  { id: "tabungan", nama: "Tabungan", rekomendasi: 20 },
  { id: "dana-darurat", nama: "Dana darurat", rekomendasi: 10 },
  { id: "hiburan", nama: "Hiburan", rekomendasi: 5 },
  { id: "sosial", nama: "Sosial", rekomendasi: 5 },
];

const BATAS_CICILAN = 30;

function rupiah(nilai) {
  const bulat = Math.round(Number(nilai) || 0);
  const tanda = bulat < 0 ? "-" : "";
  return tanda + "Rp" + Math.abs(bulat).toLocaleString("id-ID");
}

function formatPersen(nilai) {
  const n = Math.round((Number(nilai) || 0) * 100) / 100;
  return n.toLocaleString("id-ID", { maximumFractionDigits: 2 }) + "%";
}

function hitungAlokasi(pendapatan, persen) {
  const gaji = Number.isFinite(pendapatan) && pendapatan > 0 ? pendapatan : 0;
  const baris = POS.map((pos, i) => {
    const p = Number.isFinite(persen[i]) && persen[i] > 0 ? persen[i] : 0;
    return { id: pos.id, nama: pos.nama, persen: p, nominal: Math.round((gaji * p) / 100) };
  });
  const totalPersen = baris.reduce((jumlah, b) => jumlah + b.persen, 0);
  const totalAlokasi = baris.reduce((jumlah, b) => jumlah + b.nominal, 0);
  const cicilan = baris.find((b) => b.id === "cicilan");
  return {
    pendapatan: gaji,
    baris,
    totalPersen,
    totalAlokasi,
    sisa: Math.round(gaji) - totalAlokasi,
    totalValid: Math.abs(totalPersen - 100) < 0.001,
    cicilanTerlaluBesar: cicilan.persen > BATAS_CICILAN,
    persenCicilan: cicilan.persen,
  };
}

function teksHasil(hasil) {
  const baris = [
    "Pengatur Keuangan Gaji",
    "Pendapatan bulanan: " + rupiah(hasil.pendapatan),
  ];
  for (const b of hasil.baris) {
    baris.push(b.nama + " (" + formatPersen(b.persen) + "): " + rupiah(b.nominal));
  }
  baris.push("Total: " + formatPersen(hasil.totalPersen) + " / " + rupiah(hasil.totalAlokasi));
  if (!hasil.totalValid) {
    baris.push("Peringatan: total persen belum 100%.");
  }
  if (hasil.cicilanTerlaluBesar) {
    baris.push(
      "Peringatan: cicilan " + formatPersen(hasil.persenCicilan) +
      " melebihi batas aman 30% pendapatan."
    );
  }
  return baris.join("\n");
}

function mulai(doc, win) {
  const $ = (id) => doc.getElementById(id);
  let hasilTerakhir = null;

  if (win && win.Telegram && win.Telegram.WebApp) {
    win.Telegram.WebApp.ready();
    win.Telegram.WebApp.expand();
  }

  function angka(id) {
    const nilai = Number.parseFloat($(id).value);
    return Number.isFinite(nilai) && nilai > 0 ? nilai : 0;
  }

  function hitung() {
    const persen = POS.map((pos) => angka("persen-" + pos.id));
    const hasil = hitungAlokasi(angka("pendapatan"), persen);
    hasilTerakhir = hasil;

    for (const b of hasil.baris) {
      $("nominal-" + b.id).textContent = rupiah(b.nominal);
      $("bar-" + b.id).style.width = Math.min(100, b.persen) + "%";
    }
    $("total-persen").textContent = formatPersen(hasil.totalPersen);
    $("total-alokasi").textContent = rupiah(hasil.totalAlokasi);
    $("sisa").textContent = rupiah(hasil.sisa);

    const status = $("status-total");
    if (hasil.totalValid) {
      status.className = "status ok";
      status.textContent = "Total sudah 100%. Seluruh pendapatan teralokasikan.";
    } else {
      const selisih = 100 - hasil.totalPersen;
      status.className = "status salah";
      status.textContent = selisih > 0
        ? "Total belum 100%. Masih kurang " + formatPersen(selisih) + " untuk dialokasikan."
        : "Total melebihi 100%. Kelebihan " + formatPersen(-selisih) + ", kurangi salah satu pos.";
    }

    const peringatan = $("peringatan-cicilan");
    if (hasil.cicilanTerlaluBesar) {
      peringatan.className = "peringatan tampil";
      peringatan.textContent =
        "Peringatan: cicilan " + formatPersen(hasil.persenCicilan) +
        " terlalu besar, melebihi batas aman 30% pendapatan. Pertimbangkan mengurangi cicilan atau menunda utang baru.";
    } else {
      peringatan.className = "peringatan";
      peringatan.textContent = "";
    }

    const teks = encodeURIComponent(teksHasil(hasil));
    $("bagikan-wa").href = "https://wa.me/?text=" + teks;
    $("bagikan-telegram").href = "https://t.me/share/url?url=&text=" + teks;
    $("salin").disabled = !hasil.totalValid;
    $("bagikan-wa").className = "tombol wa" + (hasil.totalValid ? "" : " nonaktif");
    $("bagikan-telegram").className = "tombol telegram" + (hasil.totalValid ? "" : " nonaktif");
    return hasil;
  }

  $("pendapatan").addEventListener("input", hitung);
  for (const pos of POS) {
    $("persen-" + pos.id).addEventListener("input", hitung);
  }

  $("atur-ulang").addEventListener("click", () => {
    for (const pos of POS) {
      $("persen-" + pos.id).value = String(pos.rekomendasi);
    }
    $("pesan").textContent = "Persentase dikembalikan ke rekomendasi awal.";
    hitung();
  });

  $("salin").addEventListener("click", async () => {
    if (!hasilTerakhir) hitung();
    const teks = teksHasil(hasilTerakhir);
    try {
      await win.navigator.clipboard.writeText(teks);
      $("pesan").textContent = "Hasil berhasil disalin.";
    } catch (e) {
      $("pesan").textContent = "Gagal menyalin otomatis. Gunakan tombol bagikan.";
    }
  });

  hitung();
  return { hitung, hasil: () => hasilTerakhir };
}

if (typeof document !== "undefined") {
  mulai(document, typeof window !== "undefined" ? window : null);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { POS, BATAS_CICILAN, rupiah, formatPersen, hitungAlokasi, teksHasil, mulai };
}
