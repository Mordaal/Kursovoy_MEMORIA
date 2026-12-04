"""Unit tests for EN/RU/TR localization parity, interpolation, and calendar formatting."""

from __future__ import annotations

from almanac_core_py import LocalizationService


class TestLocalizationService:
    """Verifies Singleton behavior, 100% key parity across en/ru/tr, and Feb 29/30 dates."""

    def test_singleton_and_locale_normalization(self) -> None:
        svc_a = LocalizationService.reset_for_tests()
        svc_b = LocalizationService.get_instance()
        assert svc_a is svc_b

        assert LocalizationService.normalize_locale("ru-RU,ru;q=0.9,en;q=0.8") == "ru"
        assert LocalizationService.normalize_locale("tr_TR") == "tr"
        assert LocalizationService.normalize_locale("de-DE") == "en"

    def test_en_ru_tr_catalog_key_parity(self) -> None:
        en_keys = LocalizationService.get_catalog_keys("en")
        ru_keys = LocalizationService.get_catalog_keys("ru")
        tr_keys = LocalizationService.get_catalog_keys("tr")
        assert en_keys == ru_keys == tr_keys
        assert len(en_keys) >= 20

    def test_parameter_interpolation_and_february_extra_notes(self) -> None:
        svc = LocalizationService.reset_for_tests()
        assert "2026" in svc.t("api.almanac.saved", locale="en", count=4, year=2026)
        assert "Сохранено 4" in svc.t("api.almanac.saved", locale="ru", count=4, year=2026)
        assert "4 sayfa kaydedildi" in svc.t("api.almanac.saved", locale="tr", count=4, year=2026)

        assert svc.format_page_date(2026, 1, 28, locale="en") == "28 February 2026"
        assert "Extra Note 29" in svc.format_page_date(2026, 1, 29, locale="en")
        assert "Доп. заметка 30" in svc.format_page_date(2026, 1, 30, locale="ru")
        assert "Ekstra Not 30" in svc.format_page_date(2026, 1, 30, locale="tr")
