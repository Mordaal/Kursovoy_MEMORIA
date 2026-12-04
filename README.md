<div align="center">

# MEMORİA

**Сохраняйте воспоминания на страницах своего года.**

Интерактивная книжная полка, ежемесячные дневники и личный архив.

![TypeScript](https://img.shields.io/badge/Frontend-TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Build-Vite-646CFF?logo=vite&logoColor=white)
![Python](https://img.shields.io/badge/Backend-Python-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/API-FastAPI-009688?logo=fastapi&logoColor=white)
![Docker](https://img.shields.io/badge/Deploy-Docker-2496ED?logo=docker&logoColor=white)

[Возможности](#возможности) · [Скриншоты](#скриншоты) · [Установка](#установка) · [Архитектура](#архитектура) · [Тестирование](#тестирование)

</div>

---

MEMORİA — цифровой альманах, в котором каждый месяц года представлен отдельной книгой. Приложение объединяет заметки, списки задач и напоминания в интерактивной библиотеке, а браузерный интерфейс дополняют API на Python и переносимые форматы архивов.

## Скриншоты

### Светлая тема

![Книжная полка MEMORİA в светлой теме](emredicin/docs/ss_shelf_light.png)

### Тёмная тема

![Книжная полка MEMORİA в тёмной теме](emredicin/docs/ss_shelf_dark.png)

## Возможности

- **Годовая библиотека:** интерактивные книги для 12 месяцев и фильтры по кварталам.
- **Страницы месяца:** блокнот на 30 страниц для каждого месяца, текстовые заметки и списки задач.
- **Закладки и напоминания:** отмечайте важные страницы и следите за событиями.
- **Поиск:** находите записи по тексту, тегам и свойствам закладок.
- **Многоязычный интерфейс:** русский, английский и турецкий языки.
- **Хранение и перенос данных:** IndexedDB в браузере, сохранение через API, импорт и экспорт JSON и `.almn`.
- **Светлая и тёмная темы:** удобный интерфейс для разных условий работы.

## Технологии

| Уровень | Технологии |
| --- | --- |
| Интерфейс | TypeScript, Vite, CSS, IndexedDB |
| Сервер | Python, FastAPI, Pydantic, Uvicorn |
| Форматы данных | JSON и двоичный формат `.almn` с проверкой CRC32 |
| Тестирование | Vitest, pytest |
| Развёртывание | Docker Compose, Nginx |

## Установка

Код приложения находится в каталоге `emredicin`. Команды ниже начинаются с клонирования репозитория.

### Требования

- Node.js `20.19+` или `22.12+` и npm
- Python `3.11+` и pip
- Необязательно: Docker и Docker Compose

### Локальный запуск в Windows

```powershell
git clone https://github.com/Mordaal/Kursovoy_MEMORIA.git
cd Kursovoy_MEMORIA\emredicin

# Установка зависимостей Node.js и платформенных пакетов
npm.cmd install --include=optional

# Виртуальное окружение Python и зависимости API
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt

# Запуск интерфейса и API
npm.cmd start
```

| Сервис | Адрес |
| --- | --- |
| Веб-интерфейс | [localhost:3000](http://localhost:3000) |
| Интерактивная документация API | [localhost:8000/docs](http://localhost:8000/docs) |

Чтобы остановить приложение, нажмите `Ctrl+C` в терминале. Если возникает ошибка отсутствующего нативного модуля Rolldown, повторно выполните `npm.cmd install --include=optional` и проверьте доступ к реестру npm.

### Локальный запуск в macOS / Linux

```bash
git clone https://github.com/Mordaal/Kursovoy_MEMORIA.git
cd Kursovoy_MEMORIA/emredicin
npm install --include=optional
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
npm start
```

### Docker Compose

Если Docker установлен, выполните в каталоге `emredicin`:

```bash
docker compose up --build
```

Интерфейс доступен по адресу [localhost:8080](http://localhost:8080), документация API — [localhost:8000/docs](http://localhost:8000/docs). Compose использует постоянные тома Docker для данных и журналов. Для остановки сервисов выполните `docker compose down`.

## Архитектура

Приложение TypeScript в браузере управляет библиотекой и локальным хранилищем. Сервер разработки Vite или Nginx в Docker направляет запросы `/api` на сервер FastAPI. Сервер проверяет данные и сохраняет архивы.

![Диаграмма архитектуры клиента, обратного прокси, API и постоянного хранилища](emredicin/docs/diag_02_architecture.png)

<details>
<summary><strong>Показать другие технические диаграммы</strong></summary>

### Структура классов

![Модель альманаха и связи классов](emredicin/docs/diag_01_uml_classes.png)

### Алгоритм книжной полки

![Алгоритм анимации книжной полки](emredicin/docs/diag_03_shelf_algorithm.png)

### Двоичный формат архива

![Двоичный протокол ALMN](emredicin/docs/diag_04_binary_protocol.png)

### Поток напоминаний

![Последовательность событий напоминания](emredicin/docs/diag_05_sequence.png)

</details>

### Структура репозитория

```text
.
├── README.md
├── emredicin/
│   ├── src/                    # Интерфейс браузера и состояние приложения
│   ├── packages/almanac-core/  # Модель предметной области и инструменты TypeScript
│   ├── backend/                # FastAPI и основная библиотека Python
│   ├── tests/                  # Тесты TypeScript
│   ├── docs/                   # Скриншоты и диаграммы
│   ├── docker/                 # Конфигурация Docker для сервера и интерфейса
│   ├── scripts/                # Скрипты запуска и сборки
│   └── docker-compose.yml
└── ...                         # Отчёты и вспомогательные файлы
```

## API

Когда сервер запущен, все конечные точки и схемы запросов доступны в [интерфейсе Swagger](http://localhost:8000/docs).

| Метод | Путь | Описание |
| --- | --- | --- |
| `GET` | `/api/health` | Состояние сервиса |
| `GET`, `PUT` | `/api/almanac` | Чтение и сохранение данных альманаха |
| `GET`, `POST` | `/api/export/binary` | Экспорт архива `.almn` |
| `POST` | `/api/import/binary` | Импорт архива `.almn` |
| `GET`, `POST` | `/api/export/json` | Экспорт архива JSON |
| `POST` | `/api/import/json` | Импорт архива JSON |
| `POST` | `/api/search` | Поиск по архиву |
| `GET`, `POST` | `/api/logs` | Просмотр и добавление записей журнала |

## Тестирование

Выполняйте команды в каталоге `emredicin`:

```powershell
# Проверка типов TypeScript, тесты и production-сборка
npm.cmd run lint
npm.cmd test
npm.cmd run build

# Тесты Python
$env:PYTHONPATH = "backend"
.\.venv\Scripts\python.exe -m pytest backend/tests -v
```

В macOS / Linux для запуска тестов Python используйте `PYTHONPATH=backend .venv/bin/python -m pytest backend/tests -v`.

## Дополнительная документация

- [Технический README приложения](emredicin/README.md)
- [Диаграммы Mermaid](emredicin/docs/diagrams/)
- [Зависимости Python](emredicin/backend/requirements.txt)
- [Конфигурация Docker Compose](emredicin/docker-compose.yml)

---

<div align="center"><sub>MEMORİA · Annual Almanac & Archival Shelf</sub></div>
