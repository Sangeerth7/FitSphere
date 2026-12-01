# FitSphere Production Deployment Guide

## 1. Backend Environment (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and set production values:

```env
SECRET_KEY=<generate-50-char-random-string>
DEBUG=False
USE_HTTPS=True
ALLOWED_HOSTS=yourgymdomain.com,api.yourgymdomain.com
CORS_ALLOWED_ORIGINS=https://yourgymdomain.com
CSRF_TRUSTED_ORIGINS=https://yourgymdomain.com,https://api.yourgymdomain.com
DB_NAME=fitsphere_db
DB_USER=postgres
DB_PASSWORD=<strong-db-password>
DB_HOST=127.0.0.1
DB_PORT=5432
RAZORPAY_KEY_ID=rzp_live_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
```

> **Local HTTP LAN / Docker testing note:** Keep `USE_HTTPS=False` if testing over plain `http://` (e.g., on-site gym Wi-Fi without TLS), and set `USE_HTTPS=True` once HTTPS is terminated via Nginx, Cloudflare, Render, or Railway.

---

## 2. Option A — Cloud VPS / Linux Docker Compose

Run the full PostgreSQL + Django (`gunicorn` + `whitenoise`) + daily expiry scheduler + React/Nginx stack behind your TLS reverse proxy (Caddy, Nginx + Certbot, or Cloudflare Tunnel):

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

Create your initial superuser / admin if needed:

```bash
docker compose -f docker-compose.prod.yml exec backend python manage.py createsuperuser
```

Health check endpoint: `GET /api/health/` returns `{"status": "ok", "database": "ok"}`.

---

## 3. Option B — Windows On-Premise Gym PC (Waitress + Task Scheduler)

1. Activate `backend/venv` and run migrations + static collection:
   ```powershell
   Set-Location c:\PROJECT\backend
   .\venv\Scripts\python.exe manage.py migrate
   .\venv\Scripts\python.exe manage.py collectstatic --noinput
   .\venv\Scripts\python.exe run_prod.py
   ```
2. Build `frontend` (`npm run build`) and serve `frontend/dist` with Caddy/Nginx/IIS pointing `/api/` to `http://127.0.0.1:8000`.
3. Schedule a daily Windows Task Scheduler job executing:
   ```powershell
   c:\PROJECT\backend\venv\Scripts\python.exe c:\PROJECT\backend\manage.py expire_memberships
   ```

---

## 4. Razorpay Webhook Setup

In the Razorpay Dashboard → **Webhooks**:
- **Webhook URL:** `https://api.yourgymdomain.com/api/accounts/payments/webhook/`
- **Secret:** Same value as `RAZORPAY_WEBHOOK_SECRET` in `backend/.env`
- **Events:** `payment.captured`, `order.paid`

---

## 5. Signed Android Release Build (`fitsphere_flutter`)

1. Generate a private upload keystore (keep `.jks` and `key.properties` out of Git — both are gitignored):
   ```powershell
   keytool -genkey -v -keystore c:\PROJECT\fitsphere_flutter\android\app\fitsphere-release.jks `
     -keyalg RSA -keysize 2048 -validity 10000 -alias fitsphere
   ```
2. Copy `fitsphere_flutter/android/key.properties.example` to `fitsphere_flutter/android/key.properties` and enter your keystore passwords.
3. Build a signed release APK or Play Store App Bundle pointing to your live HTTPS API URL:
   ```powershell
   Set-Location c:\PROJECT\fitsphere_flutter
   flutter build apk --release --dart-define=API_URL=https://api.yourgymdomain.com/api/accounts/
   flutter build appbundle --release --dart-define=API_URL=https://api.yourgymdomain.com/api/accounts/
   ```
   Outputs:
   - `fitsphere_flutter/build/app/outputs/flutter-apk/app-release.apk`
   - `fitsphere_flutter/build/app/outputs/bundle/release/app-release.aab`
