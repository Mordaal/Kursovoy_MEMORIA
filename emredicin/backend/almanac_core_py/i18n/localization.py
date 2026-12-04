"""Singleton localization service supporting English (``en``), Russian (``ru``), and Turkish (``tr``)."""

from __future__ import annotations

from datetime import date
from typing import Final, Literal

SupportedLocale = Literal["en", "ru", "tr"]

_CATALOGS: Final[dict[SupportedLocale, dict[str, str]]] = {
    "en": {
        "api.health.ok": "MEMORİA Python FastAPI backend is operational.",
        "api.almanac.saved": "Saved {count} pages for edition {year}.",
        "api.import.binary.ok": "Verified CRC32 and imported {count} pages from .almn archive.",
        "api.import.json.ok": "Validated and imported {count} pages from JSON archive.",
        "api.error.invalid_binary": "Invalid or corrupted .almn binary archive: {detail}",
        "api.error.invalid_json": "Invalid Almanac JSON v1 payload: {detail}",
        "api.error.invalid_year": "Year {year} is outside allowed bounds [1970, 2199].",
        "api.error.payload_too_large": "Uploaded archive exceeds the 10 MB limit.",
        "api.error.search_syntax": "Invalid regular expression syntax: {detail}",
        "api.logs.missing": "Log file not yet created.",
        "export.summary": "MEMORİA Edition {year} — {pages} pages, {bookmarks} bookmarks",
        "month.0": "January",
        "month.1": "February",
        "month.2": "March",
        "month.3": "April",
        "month.4": "May",
        "month.5": "June",
        "month.6": "July",
        "month.7": "August",
        "month.8": "September",
        "month.9": "October",
        "month.10": "November",
        "month.11": "December",
        "page.extra_note": "Extra Note",
    },
    "ru": {
        "api.health.ok": "Бэкенд MEMORİA на Python FastAPI работает штатно.",
        "api.almanac.saved": "Сохранено {count} стр. для издания {year} года.",
        "api.import.binary.ok": "Контрольная сумма CRC32 подтверждена; импортировано {count} стр. из архива .almn.",
        "api.import.json.ok": "Схема проверена; импортировано {count} стр. из JSON-архива.",
        "api.error.invalid_binary": "Некорректный или повреждённый бинарный архив .almn: {detail}",
        "api.error.invalid_json": "Некорректный JSON-архив v1: {detail}",
        "api.error.invalid_year": "Год {year} выходит за допустимый диапазон [1970, 2199].",
        "api.error.payload_too_large": "Размер загруженного архива превышает лимит 10 МБ.",
        "api.error.search_syntax": "Ошибка синтаксиса регулярного выражения: {detail}",
        "api.logs.missing": "Файл журнала ещё не создан.",
        "export.summary": "ФОЛИО 12 Издание {year} — {pages} стр., {bookmarks} закладок",
        "month.0": "Январь",
        "month.1": "Февраль",
        "month.2": "Март",
        "month.3": "Апрель",
        "month.4": "Май",
        "month.5": "Июнь",
        "month.6": "Июль",
        "month.7": "Август",
        "month.8": "Сентябрь",
        "month.9": "Октябрь",
        "month.10": "Ноябрь",
        "month.11": "Декабрь",
        "page.extra_note": "Доп. заметка",
    },
    "tr": {
        "api.health.ok": "MEMORİA Python FastAPI sunucusu çalışıyor.",
        "api.almanac.saved": "{year} baskısı için {count} sayfa kaydedildi.",
        "api.import.binary.ok": "CRC32 doğrulandı; .almn arşivinden {count} sayfa içe aktarıldı.",
        "api.import.json.ok": "Şema doğrulandı; JSON arşivinden {count} sayfa içe aktarıldı.",
        "api.error.invalid_binary": "Geçersiz veya bozuk .almn ikili arşivi: {detail}",
        "api.error.invalid_json": "Geçersiz Almanak JSON v1 verisi: {detail}",
        "api.error.invalid_year": "{year} yılı izin verilen [1970, 2199] aralığının dışında.",
        "api.error.payload_too_large": "Yüklenen arşiv 10 MB sınırını aşıyor.",
        "api.error.search_syntax": "Geçersiz düzenli ifade sözdizimi: {detail}",
        "api.logs.missing": "Günlük dosyası henüz oluşturulmadı.",
        "export.summary": "FOLYO 12 Baskı {year} — {pages} sayfa, {bookmarks} ayraç",
        "month.0": "Ocak",
        "month.1": "Şubat",
        "month.2": "Mart",
        "month.3": "Nisan",
        "month.4": "Mayıs",
        "month.5": "Haziran",
        "month.6": "Temmuz",
        "month.7": "Ağustos",
        "month.8": "Eylül",
        "month.9": "Ekim",
        "month.10": "Kasım",
        "month.11": "Aralık",
        "page.extra_note": "Ekstra Not",
    },
}


class LocalizationService:
    """Singleton i18n service providing ``en``, ``ru``, and ``tr`` translations and formatted exports."""

    __instance: LocalizationService | None = None

    def __init__(self) -> None:
        self.__locale: SupportedLocale = "en"

    @classmethod
    def get_instance(cls) -> LocalizationService:
        """Returns the process-wide ``LocalizationService`` singleton."""
        if cls.__instance is None:
            cls.__instance = cls()
        return cls.__instance

    @classmethod
    def reset_for_tests(cls) -> LocalizationService:
        """Resets the singleton instance for isolated unit testing."""
        cls.__instance = cls()
        return cls.__instance

    @property
    def locale(self) -> SupportedLocale:
        return self.__locale

    def set_locale(self, locale: str) -> SupportedLocale:
        """Sets the active default locale (falls back to ``en`` if unsupported)."""
        normalized = self.normalize_locale(locale)
        self.__locale = normalized
        return normalized

    @staticmethod
    def normalize_locale(raw: str | None) -> SupportedLocale:
        """Normalizes a locale header or query parameter to ``en``, ``ru``, or ``tr``."""
        if not raw:
            return "en"
        short = raw.strip().lower().split(",")[0].split("-")[0].split("_")[0]
        if short == "ru":
            return "ru"
        if short == "tr":
            return "tr"
        return "en"

    @staticmethod
    def get_catalog_keys(locale: SupportedLocale) -> set[str]:
        """Returns the full key set for a locale catalog (used for parity tests)."""
        return set(_CATALOGS[locale].keys())

    def t(self, key: str, locale: str | None = None, **params: object) -> str:
        """Translates ``key`` for ``locale`` (or the active default) with parameter formatting."""
        loc = self.normalize_locale(locale) if locale else self.__locale
        template = _CATALOGS[loc].get(key) or _CATALOGS["en"].get(key) or key
        if params:
            return template.format(**params)
        return template

    def format_page_date(
        self,
        year: int,
        month_index: int,
        page_number: int,
        locale: str | None = None,
    ) -> str:
        """Formats a page date with February 29/30 extra-note handling across EN/RU/TR."""
        loc = self.normalize_locale(locale) if locale else self.__locale
        month_name = self.t(f"month.{month_index}", locale=loc)
        try:
            d = date(year, month_index + 1, page_number)
            return f"{d.day:02d} {month_name} {d.year}"
        except ValueError:
            return f"{month_name} {year} · {self.t('page.extra_note', locale=loc)} {page_number:02d}"
