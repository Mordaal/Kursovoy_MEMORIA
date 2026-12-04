import { describe, expect, it, vi } from 'vitest';
import {
  CommandManager,
  EventBus,
  InvalidBoundsError,
  InvalidColorError,
  MonthBookModel,
  PageItemFactory,
  PageModel,
  ReminderBookmark,
  SetBookmarkCommand,
  TextNoteItem,
  ToggleChecklistCommand,
  UpdatePageNoteCommand,
} from '@folio12/almanac-core';

describe('OOP Encapsulation, Inheritance, Polymorphism & Design Patterns', () => {
  it('enforces strict #colorHex HEX validation on ReminderBookmark', () => {
    const bm = new ReminderBookmark({
      id: 'bm-1',
      colorHex: '#1f3fb0',
      label: 'Exam',
      reminderHour: 9,
      reminderMinute: 30,
      armed: true,
    });
    expect(bm.colorHex).toBe('#1F3FB0');
    expect(bm.toRgbTuple()).toEqual([0x1f, 0x3f, 0xb0]);
    expect(bm.getFormattedTime()).toBe('09:30');

    expect(() => {
      bm.colorHex = 'not-a-hex';
    }).toThrow(InvalidColorError);

    expect(
      () =>
        new ReminderBookmark({
          id: 'bm-bad',
          colorHex: '#123',
        })
    ).toThrow(InvalidColorError);
  });

  it('enforces page bounds (1..30) and month bounds (0..11)', () => {
    expect(() => new PageModel(-1, 1)).toThrow(InvalidBoundsError);
    expect(() => new PageModel(12, 1)).toThrow(InvalidBoundsError);
    expect(() => new PageModel(0, 0)).toThrow(InvalidBoundsError);
    expect(() => new PageModel(0, 31)).toThrow(InvalidBoundsError);

    const book = new MonthBookModel(0);
    expect(book.pages.length).toBe(30);
    expect(() => book.getPage(31)).toThrow(InvalidBoundsError);
  });

  it('creates polymorphic items via PageItemFactory', () => {
    const note = PageItemFactory.create({
      kind: 'note',
      id: 'n1',
      title: 'Archive',
      body: 'Study #coursework',
    });
    const bm = PageItemFactory.create({
      kind: 'bookmark',
      id: 'b1',
      colorHex: '#C83E2B',
      label: 'Urgent',
    });
    const chk = PageItemFactory.create({
      kind: 'checklist',
      id: 'c1',
      text: 'Verify CRC32',
      checked: false,
      lineIndex: 0,
    });

    expect(note).toBeInstanceOf(TextNoteItem);
    expect(bm).toBeInstanceOf(ReminderBookmark);
    expect(note.matchesQuery(/coursework/i)).toBe(true);
    expect(bm.matchesQuery(/urgent/i)).toBe(true);
    expect(chk.getSummary('en')).toBe('[ ] Verify CRC32');
  });

  it('executes, undoes, and redoes reversible commands via CommandManager (max 50)', () => {
    const page = new PageModel(2, 10);
    const mgr = new CommandManager(50);

    mgr.execute(new UpdatePageNoteCommand(page, 'Draft', '[ ] Finish draft\n[ ] Proofread'));
    expect(page.note.title).toBe('Draft');

    mgr.execute(new ToggleChecklistCommand(page, 0));
    expect(page.note.body).toContain('[x] Finish draft');

    mgr.execute(
      new SetBookmarkCommand(page, {
        colorHex: '#C83E2B',
        label: 'Deadline',
        reminderHour: 14,
        reminderMinute: 0,
        armed: true,
      })
    );
    expect(page.bookmark?.colorHex).toBe('#C83E2B');

    expect(mgr.undo()).toBe(true);
    expect(page.bookmark).toBeNull();

    expect(mgr.undo()).toBe(true);
    expect(page.note.body).toContain('[ ] Finish draft');

    expect(mgr.redo()).toBe(true);
    expect(page.note.body).toContain('[x] Finish draft');

    // Verify max depth capping at 50
    for (let i = 0; i < 65; i++) {
      mgr.execute(new UpdatePageNoteCommand(page, `Title ${i}`, `Body ${i}`));
    }
    expect(mgr.undoDepth).toBe(50);
  });

  it('delivers typed Observer notifications via EventBus', () => {
    const bus = new EventBus();
    const listener = vi.fn();
    const unsub = bus.on('bookmark:changed', listener);

    bus.emit('bookmark:changed', { monthIndex: 4, pageNumber: 12 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ monthIndex: 4, pageNumber: 12 });

    unsub();
    bus.emit('bookmark:changed', { monthIndex: 4, pageNumber: 13 });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
