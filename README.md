<div align="center">

# MEMORİA

**Anılarını bir yılın sayfalarında sakla.**

Etkileşimli bir kitaplık, aylık defterler ve kişisel arşiv deneyimi.

![TypeScript](https://img.shields.io/badge/Frontend-TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Build-Vite-646CFF?logo=vite&logoColor=white)
![Python](https://img.shields.io/badge/Backend-Python-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/API-FastAPI-009688?logo=fastapi&logoColor=white)
![Docker](https://img.shields.io/badge/Deploy-Docker-2496ED?logo=docker&logoColor=white)

[Özellikler](#özellikler) · [Görseller](#görseller) · [Kurulum](#kurulum) · [Mimari](#mimari) · [Testler](#testler)

</div>

---

MEMORİA, yılın her ayını ayrı bir kitap olarak sunan dijital bir almanaktır. Notları, kontrol listelerini ve hatırlatıcıları görsel bir kitaplıkta düzenler; tarayıcı tabanlı arayüzü Python ile geliştirilen bir API ve taşınabilir arşiv biçimleriyle birleştirir.

## Görseller

### Açık tema

![MEMORİA açık temada aylık kitaplık görünümü](emredicin/docs/ss_shelf_light.png)

### Koyu tema

![MEMORİA koyu temada aylık kitaplık görünümü](emredicin/docs/ss_shelf_dark.png)

## Özellikler

- **Yıllık kitaplık:** 12 ayı temsil eden etkileşimli kitaplar ve çeyrek yıl filtreleri.
- **Aylık sayfalar:** Her ay için 30 sayfalık defter; metin notları ve kontrol listeleri.
- **Yer imleri ve hatırlatıcılar:** Önemli sayfaları işaretleme ve hatırlatıcılarla takip etme.
- **Arama:** Metin, etiket ve yer imi özellikleri üzerinden arşivde gezinme.
- **Çok dilli arayüz:** Türkçe, İngilizce ve Rusça.
- **Veri saklama ve taşıma:** Tarayıcıda IndexedDB, API üzerinden saklama ve JSON / `.almn` içe ve dışa aktarma.
- **Açık ve koyu tema:** Farklı çalışma ortamlarına uyum sağlayan arayüz.

## Teknolojiler

| Katman | Teknolojiler |
| --- | --- |
| Arayüz | TypeScript, Vite, CSS, IndexedDB |
| Sunucu | Python, FastAPI, Pydantic, Uvicorn |
| Veri biçimleri | JSON, CRC32 doğrulamalı `.almn` ikili biçimi |
| Test | Vitest, pytest |
| Dağıtım | Docker Compose, Nginx |

## Kurulum

Uygulama kodu bu deponun `emredicin` klasöründedir. Aşağıdaki komutlar depo kökünden başlar.

### Gereksinimler

- Node.js `20.19+` veya `22.12+` ve npm
- Python `3.11+` ve pip
- İsteğe bağlı: Docker ve Docker Compose

### Windows ile yerel çalıştırma

```powershell
git clone https://github.com/Mordaal/Kursovoy_MEMORIA.git
cd Kursovoy_MEMORIA\emredicin

# Node bağımlılıkları ve platforma özgü paketler
npm.cmd install --include=optional

# Python sanal ortamı ve API bağımlılıkları
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt

# Arayüzü ve API'yi birlikte başlat
npm.cmd start
```

| Servis | Adres |
| --- | --- |
| Web arayüzü | [localhost:3000](http://localhost:3000) |
| Etkileşimli API belgeleri | [localhost:8000/docs](http://localhost:8000/docs) |

Uygulamayı durdurmak için terminalde `Ctrl+C` tuşlarına basın. Rolldown için yerel bağımlılık hatası alırsanız `npm.cmd install --include=optional` komutunu yeniden çalıştırın ve npm kayıt sunucusuna erişiminizi kontrol edin.

### macOS / Linux ile yerel çalıştırma

```bash
git clone https://github.com/Mordaal/Kursovoy_MEMORIA.git
cd Kursovoy_MEMORIA/emredicin
npm install --include=optional
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
npm start
```

### Docker Compose

Docker kuruluysa `emredicin` klasöründe:

```bash
docker compose up --build
```

Arayüz [localhost:8080](http://localhost:8080), API belgeleri [localhost:8000/docs](http://localhost:8000/docs) adresindedir. Compose, veri ve günlükler için kalıcı Docker birimleri kullanır. Servisleri durdurmak için `docker compose down` çalıştırın.

## Mimari

Tarayıcıdaki TypeScript uygulaması aylık kitaplığı ve yerel depolamayı yönetir. Vite geliştirme sunucusu veya Docker içindeki Nginx, `/api` isteklerini FastAPI sunucusuna yönlendirir. Sunucu verileri doğrular ve arşivleri saklar.

![İstemci, ters vekil sunucu, API ve kalıcı depolamayı gösteren mimari diyagramı](emredicin/docs/diag_02_architecture.png)

<details>
<summary><strong>Diğer teknik diyagramları göster</strong></summary>

### Sınıf yapısı

![Almanak alan modeli ve sınıf ilişkileri](emredicin/docs/diag_01_uml_classes.png)

### Kitaplık algoritması

![Kitaplık animasyon algoritması](emredicin/docs/diag_03_shelf_algorithm.png)

### İkili arşiv biçimi

![ALMN ikili protokolü](emredicin/docs/diag_04_binary_protocol.png)

### Hatırlatıcı akışı

![Hatırlatıcı olay sırası](emredicin/docs/diag_05_sequence.png)

</details>

### Depo yapısı

```text
.
├── README.md
├── emredicin/
│   ├── src/                    # Tarayıcı arayüzü ve uygulama durumu
│   ├── packages/almanac-core/  # TypeScript alan modeli ve araçları
│   ├── backend/                # FastAPI ve Python çekirdek kütüphanesi
│   ├── tests/                  # TypeScript testleri
│   ├── docs/                   # Ekran görüntüleri ve diyagramlar
│   ├── docker/                 # Sunucu ve arayüz Docker yapılandırması
│   ├── scripts/                # Başlatma ve paketleme araçları
│   └── docker-compose.yml
└── ...                         # Raporlar ve destekleyici dosyalar
```

## API

Sunucu çalışırken tüm uç noktalar ve istek şemaları [Swagger arayüzünde](http://localhost:8000/docs) incelenebilir.

| Yöntem | Yol | Açıklama |
| --- | --- | --- |
| `GET` | `/api/health` | Servis durumu |
| `GET`, `PUT` | `/api/almanac` | Almanak verilerini oku veya kaydet |
| `GET`, `POST` | `/api/export/binary` | `.almn` arşivi dışa aktar |
| `POST` | `/api/import/binary` | `.almn` arşivi içe aktar |
| `GET`, `POST` | `/api/export/json` | JSON arşivi dışa aktar |
| `POST` | `/api/import/json` | JSON arşivi içe aktar |
| `POST` | `/api/search` | Arşivde arama yap |
| `GET`, `POST` | `/api/logs` | Uygulama günlüklerini görüntüle veya ekle |

## Testler

Komutları `emredicin` klasöründe çalıştırın:

```powershell
# TypeScript tip kontrolü, testler ve üretim derlemesi
npm.cmd run lint
npm.cmd test
npm.cmd run build

# Python testleri
$env:PYTHONPATH = "backend"
.\.venv\Scripts\python.exe -m pytest backend/tests -v
```

macOS / Linux üzerinde Python testleri için `PYTHONPATH=backend .venv/bin/python -m pytest backend/tests -v` kullanılabilir.

## Ayrıntılı belgeler

- [Uygulama içi teknik README](emredicin/README.md)
- [Mermaid diyagramları](emredicin/docs/diagrams/)
- [Python bağımlılıkları](emredicin/backend/requirements.txt)
- [Docker Compose yapılandırması](emredicin/docker-compose.yml)

---

<div align="center"><sub>MEMORİA · Annual Almanac & Archival Shelf</sub></div>
