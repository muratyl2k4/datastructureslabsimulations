# CSE201 VPL Sandbox — Sunucuya Deploy Rehberi

Bu proje **çok kullanıcılı (multi-user)** olarak çalışmaya hazırdır:
- Her arkadaşının kodu, otomatik kaydı ve gönderim geçmişi **kendi tarayıcısında (`localStorage`)** saklanır — kimse kimsenin kodunu bozamaz veya göremez.
- Sunucu tarafında her `Run` ve `Evaluate` isteği izole geçici klasörde, kuyruk (concurrency queue), bellek limiti (`-Xmx160m`), zaman aşımı ve IP hız limiti ile çalışır.
- `Dockerfile` içinde Node.js + OpenJDK 21 (`javac` + `java`) hazırdır ve konteyner **yetkisiz (`vpl`) kullanıcı** ile çalışır.

---

## Seçenek 1: Render.com (Ücretsiz & En Kolay — Önerilen)

1. Bu klasörü (`DATALABS`) bir **GitHub** reposuna yükle:
   ```bash
   git init
   git add .
   git commit -m "CSE201 Lab 11 VPL Sandbox"
   git branch -M main
   git remote add origin https://github.com/<KULLANICI_ADIN>/<REPO_ADIN>.git
   git push -u origin main
   ```
2. [https://render.com](https://render.com) → **New +** → **Blueprint** (veya **Web Service**) seç.
3. GitHub reponu bağla. `render.yaml` ve `Dockerfile` otomatik algılanır.
4. **Free** planı seçip **Deploy**'a bas (ilk Docker build ~1–2 dakika sürer).
5. Çıkan `https://cse201-vpl-sandbox.onrender.com` linkini arkadaşlarına at!

> **Not:** Render Free plan 15 dakika istek gelmezse uyur; ilk açılışta ~20–30 sn içinde uyanır. Herkesin kodu tarayıcıda saklandığı için uyku/yeniden başlatmada kod kaybı yaşanmaz.

---

## Seçenek 2: Railway / Fly.io / Google Cloud Run

- **Railway:** GitHub reposunu bağla → `Dockerfile` otomatik algılanır → **Generate Domain** ile linki al.
- **Google Cloud Run:**
  ```bash
  gcloud run deploy cse201-vpl --source . --region europe-west1 --allow-unauthenticated --memory 1Gi --port 3000
  ```
- **Kendi Linux VPS Sunucun (Docker ile):**
  ```bash
  docker build -t cse201-vpl .
  docker run -d --name cse201-vpl --restart unless-stopped -p 80:3000 --memory 1g --cpus 1 cse201-vpl
  ```
