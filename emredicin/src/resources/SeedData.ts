import { AlmanacSnapshot, PageSnapshot } from '@folio12/almanac-core';

/**
 * Creates rich deterministic seed data across 4 months (current month + 3 surrounding months across Q1-Q4)
 * with diverse colored bookmarks (#1F3FB0, #C83E2B, #2B5B44, #C58B2A, #6B3A6B),
 * multilingual #tags, @HH:MM reminder times, !high/!med priorities, checklists, and URLs.
 */
export function createSeedSnapshot(year: number, currentMonthIndex: number): AlmanacSnapshot {
  const now = Date.now();
  const m0 = ((currentMonthIndex % 12) + 12) % 12;

  // Pick 3 distinct additional months spanning the remaining quarters
  const quarterStarts = [0, 3, 6, 9];
  const activeQuarter = Math.floor(m0 / 3);
  const otherMonths = quarterStarts
    .filter((_, q) => q !== activeQuarter)
    .map((start, i) => (start + (i % 3)) % 12);

  const m1 = otherMonths[0];
  const m2 = otherMonths[1];
  const m3 = otherMonths[2];

  const pages: PageSnapshot[] = [
    // Active current month — 3 bookmarked pages so protruding tabs shine immediately on the active book!
    {
      monthIndex: m0,
      pageNumber: 5,
      title: 'Archival Binding & Paper Proofing',
      body: `Inspect duotone ink density and 3D spine alignment before print run @09:00 !high #coursework #edition\n[x] Calibrate cobalt #1F3FB0 screen plate\n[ ] Confirm 30-page signature trim margins\n[ ] Archive binary .almn checksum\nReference: https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API`,
      priority: 'high',
      updatedAt: now - 1000 * 60 * 42,
      bookmark: {
        colorHex: '#C83E2B',
        label: 'Proof Check',
        reminderHour: 9,
        reminderMinute: 0,
        armed: true,
      },
    },
    {
      monthIndex: m0,
      pageNumber: 14,
      title: 'Mid-Month Studio Critique & Research',
      body: `Review typography specimen sheets and Cyrillic/Turkish diacritics @14:30 !med #proje #typography\n[x] Verify Newsreader + Cormorant Garamond fallback\n[ ] Prepare 3-language localization audit\nNotes: https://fonts.google.com`,
      priority: 'med',
      updatedAt: now - 1000 * 60 * 180,
      bookmark: {
        colorHex: '#1F3FB0',
        label: 'Critique',
        reminderHour: 14,
        reminderMinute: 30,
        armed: true,
      },
    },
    {
      monthIndex: m0,
      pageNumber: 24,
      title: 'Binary Protocol & CRC32 Verification',
      body: `Cross-check Big-Endian .almn header and IEEE 802.3 CRC32 trailer @18:45 !med #coursework #binary\n[x] Magic bytes 41 4C 4D 4E verified\n[x] UTF-8 Latin, Cyrillic & Turkish round-trip\n[ ] Export archival backup snapshot`,
      priority: 'med',
      updatedAt: now - 1000 * 60 * 60 * 6,
      bookmark: {
        colorHex: '#2B5B44',
        label: 'CRC32 Audit',
        reminderHour: 18,
        reminderMinute: 45,
        armed: false,
      },
    },

    // Surrounding Month 1 — 2 bookmarked pages
    {
      monthIndex: m1,
      pageNumber: 8,
      title: 'Quarterly Reading Syllabus',
      body: `Compile primary monographs and schedule seminar discussion @10:15 !med #экзамен #archive\n[x] Catalog Swiss grid print references\n[ ] Summarize chapter notes for pages 08–15`,
      priority: 'med',
      updatedAt: now - 1000 * 60 * 60 * 28,
      bookmark: {
        colorHex: '#C58B2A',
        label: 'Syllabus',
        reminderHour: 10,
        reminderMinute: 15,
        armed: true,
      },
    },
    {
      monthIndex: m1,
      pageNumber: 19,
      title: 'Exhibition Field Notes',
      body: `Document lighting angles and paper textures observed in gallery wing B !low #proje #fieldnotes\n[x] Sketch compass star proportion study\n[ ] Scan ink-blot mask tests`,
      priority: 'low',
      updatedAt: now - 1000 * 60 * 60 * 52,
      bookmark: {
        colorHex: '#6B3A6B',
        label: 'Gallery',
        reminderHour: null,
        reminderMinute: null,
        armed: false,
      },
    },

    // Surrounding Month 2 — 2 bookmarked pages
    {
      monthIndex: m2,
      pageNumber: 3,
      title: 'Term Milestone & Oral Defense',
      body: `Final defense presentation covering OOP architecture and RegExp indexing @11:00 !high #экзамен #coursework\n[ ] Rehearse 5-minute live walkthrough\n[x] Verify Vitest unit suite passes 100%`,
      priority: 'high',
      updatedAt: now - 1000 * 60 * 60 * 96,
      bookmark: {
        colorHex: '#C83E2B',
        label: 'Defense',
        reminderHour: 11,
        reminderMinute: 0,
        armed: true,
      },
    },
    {
      monthIndex: m2,
      pageNumber: 21,
      title: 'Botanical Ink Pigment Trials',
      body: `Compare cobalt, vermilion, forest, and ochre swatches on uncoated cotton stock #proje #pigment\n[x] Record exact HEX codes\n[ ] Test spine ribbon legibility`,
      priority: 'none',
      updatedAt: now - 1000 * 60 * 60 * 120,
      bookmark: {
        colorHex: '#2B5B44',
        label: 'Pigments',
        reminderHour: null,
        reminderMinute: null,
        armed: false,
      },
    },

    // Surrounding Month 3 — 1 bookmarked page + 1 written note
    {
      monthIndex: m3,
      pageNumber: 12,
      title: 'Annual Retrospective & Archive Seal',
      body: `Close out the 12-volume ledger and prepare annual JSON + .almn export @17:00 !med #archive #coursework\n[ ] Audit all 360 pages for open tasks\n[ ] Sign final colophon`,
      priority: 'med',
      updatedAt: now - 1000 * 60 * 60 * 160,
      bookmark: {
        colorHex: '#1F3FB0',
        label: 'Annual Seal',
        reminderHour: 17,
        reminderMinute: 0,
        armed: true,
      },
    },
  ];

  return {
    version: 1,
    year,
    exportedAt: now,
    pages,
  };
}
