# Focus

Focus: aplikasi pribadi (PWA) untuk melatih fokus dan disiplin harian. Data hanya tersimpan di perangkat (localStorage).

Dibuat dengan HTML, CSS, dan JavaScript biasa. Di-host lewat GitHub Pages.

Catatan: setiap mengubah file, naikkan `VERSI` di `sw.js` supaya HP mengambil versi terbaru.

## Sumber teks Al-Qur'an

- Teks & font Mushaf (Hafs, Uthmani, v18): **King Fahd Glorious Qur'an Printing Complex (KFGQPC)**, Madinah. Dipakai apa adanya tanpa diubah; hanya nomor ayat di akhir teks dipisahkan supaya bisa ditampilkan dengan gaya ﴿١﴾. Diambil dari repo `thetruetruth/quran-data-kfgqpc`.
- Pembagian 'ain (ruku', 556), surah, dan indeks: paket npm `quran-meta` (lisensi MIT). Batas juz mengikuti data KFGQPC.
- `quran-text.json` dan `quran-meta.js` dihasilkan otomatis dari sumber di atas; jangan diedit manual.
- Warna tajwid: anotasi **Quran.ws tajweed annotations** (`quran-ws/quran-tajweed`, CC BY 4.0, corpus 0.5.0). Posisinya dipetakan ulang ke teks KFGQPC di atas (teksnya identik kecuali spasi dan tatweel), lalu dikelompokkan ke 6 warna mengikuti panduan warna NU Online. File: `quran-tajweed.json`. Modified: yes (re-indexed, grouped into colours).
