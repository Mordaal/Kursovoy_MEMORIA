import { describe, expect, it } from 'vitest';
import { LoggerService } from '@folio12/almanac-core';

describe('LoggerService (Singleton Ring-Buffer)', () => {
  it('enforces ring-buffer capacity, level filtering, and .log export formatting', () => {
    const logger = LoggerService.resetForTests(5);

    logger.debug('Test', 'msg 1');
    logger.info('Test', 'msg 2');
    logger.warn('Test', 'msg 3');
    logger.error('Test', 'msg 4');
    logger.info('Test', 'msg 5');
    logger.info('Test', 'msg 6');

    const all = logger.getEntries('ALL');
    expect(all).toHaveLength(5);
    expect(all[0].message).toBe('msg 2'); // msg 1 evicted

    expect(logger.getEntries('ERROR')).toHaveLength(1);
    expect(logger.getEntries('WARN')).toHaveLength(1);

    const exported = logger.exportText();
    expect(exported).toContain('[ERROR]');
    expect(exported).toContain('msg 6');

    logger.clear();
    expect(logger.getEntries()).toHaveLength(0);
  });
});
