import { describe, expect, it } from 'vitest';
import { LocalizationService } from '@folio12/almanac-core';
import enCatalog from '../src/resources/locales/en.json';
import ruCatalog from '../src/resources/locales/ru.json';
import trCatalog from '../src/resources/locales/tr.json';

describe('LocalizationService & EN/RU/TR Key Parity', () => {
  it('maintains 100% key parity across en.json, ru.json, and tr.json', () => {
    const enKeys = Object.keys(enCatalog).sort();
    const ruKeys = Object.keys(ruCatalog).sort();
    const trKeys = Object.keys(trCatalog).sort();

    expect(ruKeys).toEqual(enKeys);
    expect(trKeys).toEqual(enKeys);
    expect(enKeys.length).toBeGreaterThan(50);
  });

  it('interpolates parameters and formats dates/numbers/February extra notes via Intl', () => {
    const i18n = LocalizationService.resetForTests();
    i18n.registerCatalog('en', enCatalog);
    i18n.registerCatalog('ru', ruCatalog);
    i18n.registerCatalog('tr', trCatalog);

    expect(i18n.t('detail.pageHeading', { page: '08' })).toBe('PAGE 08 / 30');

    // February page 29 & 30 in non-leap year 2026 are EXTRA NOTE
    const feb29 = i18n.formatShortWeekday(2026, 1, 29);
    expect(feb29.isExtraNote).toBe(true);
    expect(feb29.label).toBe('EXTRA');

    i18n.setLocale('ru');
    expect(i18n.t('detail.pageHeading', { page: '08' })).toBe('СТРАНИЦА 08 / 30');
    expect(i18n.formatShortWeekday(2026, 1, 30).label).toBe('ДОП.');

    i18n.setLocale('tr');
    expect(i18n.t('detail.pageHeading', { page: '08' })).toBe('SAYFA 08 / 30');
    expect(i18n.formatNumber(1234)).toBeTruthy();
  });
});
