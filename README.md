# Periscope Crew

![Menu utama](pictures/version%206/01-menu.jpg)

![Panel kapten di lepas pantai Norwegia](pictures/version%207.2/01-captain-panels.jpg)

Game kapal selam 3D untuk 1 sampai 6 pemain. Satu kapal, satu kru: ada yang menyetir, ada yang mendengar sonar, ada yang menembak. Posisi yang kosong dikerjakan kru komputer.

## Misi

Pemain baru bisa mulai dari **Training**: 13 langkah singkat, dari menyetir sampai menembak torpedo. Setelah itu ada tujuh patroli:

1. Tenggelamkan 2 kapal kargo
2. Selamatkan pelaut di 3 rakit: naik ke permukaan dan berhenti di dekatnya
3. Konvoi di tengah badai
4. Cari dan tenggelamkan kapal selam musuh
5. Potret kapal musuh dari 2 sisi tanpa ketahuan
6. Konvoi terakhir, dijaga kapal selam
7. Bawa Typhoon keluar dan luncurkan rudal besarnya: dua orang memutar dua kunci

## Peta

Lautnya mengikuti dunia asli: Greenland, Islandia, Inggris, Norwegia, sampai Rusia, disederhanakan dan diperkecil (1 km jadi 2 m). Pelabuhan ada di Skotlandia.

![Peta besar](pictures/version%207.2/02-large-chart.jpg)

## Panel kapten

Kapten punya panel di atas pandangan biasa: haluan, kedalaman, kecepatan, peta, kondisi laut, sonar, senjata, dan kerusakan. Kalau satu pos dipegang teman, tombol di panel mengirim perintah ke layarnya.

## Sonar

Tiap kapal punya suara sendiri. Cocokkan spektrumnya dengan buku suara. Kartu di layar menunjukkan siluet, ukuran, dan senjata kapal itu. Ada 27 tipe kapal dan kapal selam, dan 3 jenis paus.

![Sonar](pictures/version%207.2/03-sonar.jpg)

## Pilih kapal selam

Di barak dekat dermaga ada empat kapal selam: Seawolf, Kilo, Akula, dan Typhoon.

![Rakit penyelamat](pictures/version%207/03-life-raft.jpg)

## Pelabuhan

Kapal berangkat dari dermaga. Derek menurunkan torpedo satu per satu lewat palka di geladak, dan pekerja dermaga membawa peti masuk.

![Pelabuhan](pictures/version%207/08-home-harbour.jpg)

- **Ikut membantu:** naik tangga ke anjungan, turun ke geladak, lalu jalan lewat titian ke dermaga. Tahan E di tuas derek, atau angkat peti dan bawa ke palka bulat di belakang menara.
- **Berangkat:** naikkan mesin di Helm. Kapal tunda menarik kapal keluar.
- **Pulang:** di Nav chart, menuju tanda jangkar. Naik ke permukaan dan pelan, kapal tunda yang mengurus sisanya. Di dermaga lambung diperbaiki, torpedo, rudal, dan countermeasure diisi lagi.
- Setelah patroli terakhir, game tamat saat kapal kembali ke dermaga.

## Kalau laptopnya berat

Di **Settings**, pilih gambar Light, Normal, atau High, dan batas 30 atau 60 gambar per detik. Light paling ringan.

## Unduh dan main (Windows)

1. Buka halaman [Releases](../../releases/latest) dan unduh **PeriscopeCrew.exe**.
2. Klik dua kali. Tidak perlu memasang apa pun. Game memakai Microsoft Edge atau Google Chrome yang sudah ada di Windows.
3. Kalau muncul "Windows protected your PC", klik **More info** lalu **Run anyway**. File ini belum punya tanda tangan resmi.
4. Main bareng teman: semua harus di Wi-Fi yang sama, atau di jaringan Radmin VPN yang sama. Satu orang membuat kapal dan membagikan kode 4 hurufnya (ada di menu P atau Tab). Kalau Windows bertanya soal jaringan, pilih **Allow**.

Semua pemain harus memakai versi yang sama.

## Tombol

| Tempat | Tombol |
| --- | --- |
| Jalan | W A S D, Shift lari, E pakai atau duduk, Tab bantuan |
| Kru | O perintah, P ganti karakter dan lihat kode kapal, V bicara, Enter chat, B siap tempur (atau tombol merah di ruang kendali) |
| Kapten | Q pakai panel dengan mouse, H lihat dari luar, L peta besar, J sembunyikan haluan dan kedalaman, K sembunyikan semua panel |
| Di semua konsol | Mouse menoleh, X countermeasure, E keluar |
| Helm | A D kemudi, W S hidung turun dan naik, R F mesin, Z senyap |
| Ballast | 1 permukaan, 2 kedalaman periskop, 3 40 m, 4 80 m, F buang air kabin (di permukaan), Space naik darurat |
| Sonar | A D putar garis kuning, W S buku suara, 1 sampai 4 halaman, F catat namanya, Space ping |
| Periskop | W S naikkan dan turunkan, mouse melihat, roda zoom, klik tandai |
| Weapons | A D sasaran, 1 3 tabung kiri, 2 4 tabung kanan, F isi air, W S bidik atau kemudikan torpedo berkabel, Space tembak |
| Missile control | A D sasaran, 1 sampai 4 tabung, F buka tutupnya, Space luncurkan |
| Torpedo atau rudal meluncur | G ikut melihat |

## Jalankan dari kode

Perlu [Node.js](https://nodejs.org) 22 atau lebih baru.

```
npm install
npm start
```

Lalu buka http://localhost:3000. Tes: `npm test`. File exe dibuat dengan `node tools/build-exe.mjs`.

## Dibuat dengan

- [three.js](https://threejs.org) (MIT) dan [ws](https://github.com/websockets/ws) (MIT)
- Huruf Barlow Condensed dan Saira Stencil One (SIL Open Font License)
- Model 3D dibentuk dengan kode di `tools/sculpt`
- Suara kru: suara sintetis Microsoft lewat edge-tts, diolah di `tools/make-voices.py`
- Kode ditulis bersama Claude

Aturan main dan catatan rancangan ada di [GAME_PLAN.md](GAME_PLAN.md).
