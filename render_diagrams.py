#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Generate publication-quality academic diagram PNGs matching the 5 .mmd specifications in docs/diagrams/
Using Matplotlib at 300 DPI for inclusion in BNTU Course Project Word Report.
"""

import os
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.patches as patches

OUT_DIR = "/Users/furkanmacbook/Desktop/Emre/emredicin/docs"
os.makedirs(OUT_DIR, exist_ok=True)

# -----------------------------------------------------------------------------
# DIAGRAM 1: UML CLASS DIAGRAM (01-uml-class-diagram.mmd)
# -----------------------------------------------------------------------------
def render_uml_class_diagram():
    fig, ax = plt.subplots(figsize=(16, 12), dpi=220)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    plt.title("UML Диаграмма классов доменной модели и архитектурных компонентов «MEMORİA»", 
              fontsize=16, fontweight='bold', pad=20, fontfamily='sans-serif', color='#0F172A')

    def draw_class(x, y, w, h, title, stereotype="", attrs=None, methods=None, bg='#F8FAFC', border='#3B82F6'):
        rect = patches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.5", 
                                      linewidth=1.5, edgecolor=border, facecolor=bg)
        ax.add_patch(rect)
        header_text = f"«{stereotype}»\n{title}" if stereotype else title
        header_h = 4.6 if stereotype else 3.2
        ax.text(x + w/2, y + h - 0.8, header_text, ha='center', va='top', 
                fontsize=9.2, fontweight='bold', fontfamily='monospace', color='#0F172A')
        ax.plot([x, x + w], [y + h - header_h, y + h - header_h], color=border, lw=1)
        
        curr_y = y + h - header_h - 0.8
        if attrs:
            for a in attrs:
                ax.text(x + 1.0, curr_y, a, ha='left', va='top', fontsize=8, fontfamily='monospace', color='#334155')
                curr_y -= 1.6
        if methods:
            ax.plot([x, x + w], [curr_y + 0.4, curr_y + 0.4], color=border, lw=0.8, linestyle='--')
            curr_y -= 1.0
            for m in methods:
                ax.text(x + 1.0, curr_y, m, ha='left', va='top', fontsize=8, fontfamily='monospace', color='#1E293B')
                curr_y -= 1.6

    # 1. Base Abstract Classes
    draw_class(38, 86, 24, 11, "AbstractEntity", "abstract",
               ["- id: str", "- created_at: float", "- updated_at: float"],
               ["+ validate()*", "+ clone()*: AbstractEntity"],
               bg='#EFF6FF', border='#2563EB')

    draw_class(4, 70, 26, 12, "AbstractPageItem", "abstract",
               ["# kind: str"],
               ["+ get_summary(locale)*: str", "+ matches_query(p)*: bool"],
               bg='#EFF6FF', border='#2563EB')

    # 2. Page Items
    draw_class(4, 52, 26, 14, "TextNoteItem", "",
               ["- title: str", "- body: str"],
               ["+ kind(): 'note'", "+ update(title, body)", "+ matches_query(p): bool"],
               bg='#F0FDF4', border='#16A34A')

    draw_class(4, 32, 26, 17, "ReminderBookmark", "",
               ["- color_hex: str", "- label: str", "- reminder_hour: int?", "- armed: bool"],
               ["+ color_hex(): str", "+ to_rgb_tuple(): (r,g,b)", "+ validate(): None"],
               bg='#FEF2F2', border='#DC2626')

    draw_class(4, 15, 26, 14, "ChecklistItem", "",
               ["- text: str", "- checked: bool", "- line_index: int"],
               ["+ toggle(): None", "+ validate(): None"],
               bg='#FAF5FF', border='#9333EA')

    # 3. Models
    draw_class(38, 64, 25, 18, "PageModel", "",
               ["- month_index: int", "- page_number: int", "- note: TextNoteItem", "- bookmark: Bookmark?"],
               ["+ update_note(t, b)", "+ set_bookmark(bm)", "+ to_snapshot(): PageSnap"],
               bg='#FFFBEB', border='#D97706')

    draw_class(70, 66, 26, 16, "MonthBookModel", "",
               ["+ meta: MonthMetadata", "- pages: list[PageModel]"],
               ["+ get_page(n): PageModel", "+ get_non_empty(): list"],
               bg='#FFFBEB', border='#D97706')

    # 4. Patterns: Factory & Serializers
    draw_class(38, 44, 25, 12, "PageItemFactory", "factory",
               [], ["+ create(kind, **kw): Item", "+ create_bookmark(...): BM"],
               bg='#F3F4F6', border='#4B5563')

    draw_class(70, 44, 26, 14, "BinarySerializer", "serializer",
               ["+ MAGIC = b'ALMN'", "+ HEADER_SIZE = 11"],
               ["+ serialize(almanac): bytes", "+ deserialize(b): Almanac", "+ compute_crc32(p): int"],
               bg='#F5F3FF', border='#7C3AED')

    # 5. Command & Observer
    draw_class(38, 26, 25, 13, "CommandManager", "command",
               ["- undo_stack: list[Cmd]", "- redo_stack: list[Cmd]"],
               ["+ execute(cmd: ICommand)", "+ undo(): bool", "+ redo(): bool"],
               bg='#ECFDF5', border='#059669')

    draw_class(70, 26, 26, 13, "EventBus", "observer",
               ["- listeners: dict[str, list]"],
               ["+ subscribe(evt, cb): fn", "+ unsubscribe(evt, cb)", "+ publish(evt, payload): int"],
               bg='#EFF6FF', border='#3B82F6')

    # 6. Singletons
    draw_class(38, 8, 25, 14, "LocalizationService", "singleton",
               ["- instance: LocService", "- locale: 'en'|'ru'|'tr'"],
               ["+ get_instance()$", "+ t(key, **p): str", "+ format_date(...): str"],
               bg='#FFF1F2', border='#E11D48')

    draw_class(70, 8, 26, 14, "RotatingFileLogger", "singleton",
               ["- instance: Logger", "- ring: deque[LogEntry]"],
               ["+ get_instance(path)$", "+ log(lvl, scope, msg)", "+ get_entries(): list"],
               bg='#F8FAFC', border='#64748B')

    # Connective arrows
    def draw_arrow(x1, y1, x2, y2, label=""):
        ax.annotate('', xy=(x2, y2), xytext=(x1, y1),
                    arrowprops=dict(arrowstyle="-|>", color="#475569", lw=1.5, mutation_scale=12))
        if label:
            mx, my = (x1 + x2)/2, (y1 + y2)/2
            ax.text(mx + 0.8, my, label, fontsize=8, color="#475569", fontfamily='sans-serif')

    draw_arrow(50, 86, 50, 82, "inherits")
    draw_arrow(38, 73, 30, 73, "inherits")
    draw_arrow(17, 70, 17, 66)
    draw_arrow(17, 52, 17, 49)
    draw_arrow(70, 74, 63, 74, "1 *-- 30")
    draw_arrow(38, 70, 30, 59, "owns note")
    draw_arrow(38, 67, 30, 42, "0..1 bookmark")
    draw_arrow(48, 56, 48, 64, "creates")
    draw_arrow(50, 39, 50, 64, "modifies")

    out_path = os.path.join(OUT_DIR, "diag_01_uml_classes.png")
    plt.tight_layout()
    plt.savefig(out_path, dpi=220, bbox_inches='tight')
    plt.close()
    print("Generated:", out_path)

# -----------------------------------------------------------------------------
# DIAGRAM 2: SYSTEM ARCHITECTURE (02-system-architecture.mmd)
# -----------------------------------------------------------------------------
def render_architecture_diagram():
    fig, ax = plt.subplots(figsize=(15, 9), dpi=220)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    plt.title("Архитектурная схема программного комплекса «MEMORİA» (Client-Server / Docker)", 
              fontsize=16, fontweight='bold', pad=20, fontfamily='sans-serif', color='#0F172A')

    def draw_box(x, y, w, h, title, subtitle, items, bg, border):
        rect = patches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.8", 
                                      linewidth=1.8, edgecolor=border, facecolor=bg)
        ax.add_patch(rect)
        ax.text(x + w/2, y + h - 3.0, title, ha='center', va='top', fontsize=12, fontweight='bold', color='#0F172A')
        ax.text(x + w/2, y + h - 6.5, subtitle, ha='center', va='top', fontsize=9, fontstyle='italic', color='#475569')
        ax.plot([x + 2, x + w - 2], [y + h - 8.5, y + h - 8.5], color=border, lw=1)
        cy = y + h - 11.5
        for it in items:
            ax.text(x + 3.0, cy, f"• {it}", ha='left', va='top', fontsize=9, fontfamily='monospace', color='#1E293B')
            cy -= 3.2

    # Client Box
    draw_box(4, 25, 27, 65, 
             "Browser Client (SPA)", 
             "Port 8080 / 3000 (Vite / TypeScript)",
             ["ShelfEngine (3D single-rAF)", 
              "BookDetailView (Spread UI)", 
              "TopBarView & QuarterTabs", 
              "VaultDrawerView (Search)", 
              "@folio12/almanac-core", 
              "IndexedDB Local Storage", 
              "ApiSyncAdapter (Heartbeat)"],
             '#EFF6FF', '#2563EB')

    # Proxy Box
    draw_box(37, 38, 25, 52,
             "Nginx Reverse Proxy", 
             "Docker alpine container",
             ["Static Web SPA (/usr/share)", 
              "Gzip / Brotli Compression", 
              "Proxy /api/* -> Backend:8000", 
              "CORS & Security Headers", 
              "SSL Termination Ready"],
             '#F0FDF4', '#16A34A')

    # Backend Box
    draw_box(68, 25, 28, 65,
             "FastAPI Server Core", 
             "Python 3.14 (Uvicorn / Port 8000)",
             ["app.routes (REST Endpoints)", 
              "/api/health & /api/almanac", 
              "/api/export|import/binary", 
              "almanac_core_py Package", 
              "BinarySerializer (CRC32)", 
              "Pydantic v2 Models", 
              "RotatingFileLogger"],
             '#FAF5FF', '#9333EA')

    # Volumes Box
    rect_vol = patches.FancyBboxPatch((25, 4), 50, 14, boxstyle="round,pad=0.6", 
                                      linewidth=1.5, edgecolor='#D97706', facecolor='#FFFBEB')
    ax.add_patch(rect_vol)
    ax.text(50, 15.5, "Persistent Docker Storage Volumes", ha='center', va='top', fontsize=11, fontweight='bold', color='#92400E')
    ax.text(50, 10.5, "folio12_data (data/almanac.almn, .json)   |   folio12_logs (logs/folio12.log.1..3)", 
            ha='center', va='top', fontsize=9.5, fontfamily='monospace', color='#78350F')

    # Arrows
    def arrow(x1, y1, x2, y2, text=""):
        ax.annotate('', xy=(x2, y2), xytext=(x1, y1),
                    arrowprops=dict(arrowstyle="<|-|>", color="#0F172A", lw=2, mutation_scale=15))
        if text:
            ax.text((x1+x2)/2, (y1+y2)/2 + 2.0, text, ha='center', fontsize=9, fontweight='bold', color='#1E293B')

    arrow(31, 65, 37, 65, "HTTP Assets")
    arrow(62, 65, 68, 65, "REST / JSON & .almn")
    arrow(82, 25, 65, 18, "IO Write")

    out_path = os.path.join(OUT_DIR, "diag_02_architecture.png")
    plt.tight_layout()
    plt.savefig(out_path, dpi=220, bbox_inches='tight')
    plt.close()
    print("Generated:", out_path)

# -----------------------------------------------------------------------------
# DIAGRAM 3: 3D SHELF ALGORITHM FLOWCHART (03-shelf-3d-algorithm.mmd)
# -----------------------------------------------------------------------------
def render_algorithm_flowchart():
    fig, ax = plt.subplots(figsize=(14, 10), dpi=220)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    plt.title("Схема алгоритма визуализации 3D-полки и кинематического демпфирования (ГОСТ 19.701-90)", 
              fontsize=15, fontweight='bold', pad=20, fontfamily='sans-serif', color='#0F172A')

    def draw_node(x, y, w, h, text, shape="rect", bg="#F8FAFC", border="#2563EB"):
        if shape == "round":
            p = patches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=1.0", lw=1.5, edgecolor=border, facecolor=bg)
        elif shape == "rhombus":
            p = patches.Polygon([[x+w/2, y], [x+w, y+h/2], [x+w/2, y+h], [x, y+h/2]], 
                                closed=True, lw=1.5, edgecolor=border, facecolor=bg)
        else:
            p = patches.Rectangle((x, y), w, h, lw=1.5, edgecolor=border, facecolor=bg)
        ax.add_patch(p)
        ax.text(x + w/2, y + h/2, text, ha='center', va='center', fontsize=9, fontfamily='monospace', color='#0F172A')

    draw_node(35, 90, 30, 6, "Начало: rAF Animation Tick", "round", bg="#EFF6FF", border="#2563EB")
    draw_node(30, 78, 40, 7, "Сбор событий ввода:\nDrag, Wheel, Arrows, Q1..Q4", "rect", bg="#F0FDF4", border="#16A34A")
    draw_node(28, 66, 44, 7, "Расчет dt и пружинного демпфирования:\nalpha = 1 - exp(-k * dt)\ncurrentIndex += delta * alpha", "rect", bg="#F8FAFC", border="#475569")
    draw_node(30, 54, 40, 7, "Расчет углового наклона:\ntilt = clamp(vel * factor, -max, max)", "rect", bg="#F8FAFC", border="#475569")
    draw_node(26, 40, 48, 9, "Цикл по 12 книгам (i = 0..11):\n1. 3D Pose: translateX, rotateY, scale\n2. Z-Index = round(100 - |d| * 10)\n3. Позиционирование верхних закладок", "rect", bg="#FEF3C7", border="#D97706")
    draw_node(32, 26, 36, 9, "Клик по активной книге?", "rhombus", bg="#FEE2E2", border="#DC2626")
    draw_node(2, 12, 42, 8, "FLIP-анимация WAAPI (780ms):\nПлавный 3D-переход в открытый вид", "rect", bg="#F3E8FF", border="#7E22CE")
    draw_node(56, 12, 42, 8, "Сохранение позы и возврат\nк ожиданию следующего rAF кадра", "rect", bg="#F1F5F9", border="#64748B")

    # Connectors
    def line(x1, y1, x2, y2, lbl=""):
        ax.annotate('', xy=(x2, y2), xytext=(x1, y1),
                    arrowprops=dict(arrowstyle="-|>", color="#334155", lw=1.5, mutation_scale=12))
        if lbl:
            ax.text((x1+x2)/2 + 1.5, (y1+y2)/2, lbl, fontsize=9, fontweight='bold', color="#1E293B")

    line(50, 90, 50, 85)
    line(50, 78, 50, 73)
    line(50, 66, 50, 61)
    line(50, 54, 50, 49)
    line(50, 40, 50, 35)
    line(32, 30.5, 23, 20, "Да")
    line(68, 30.5, 77, 20, "Нет")
    line(77, 12, 77, 6, "")
    ax.plot([77, 95, 95, 50, 50], [6, 6, 98, 98, 96], color="#334155", lw=1.2, linestyle="--")

    out_path = os.path.join(OUT_DIR, "diag_03_shelf_algorithm.png")
    plt.tight_layout()
    plt.savefig(out_path, dpi=220, bbox_inches='tight')
    plt.close()
    print("Generated:", out_path)

# -----------------------------------------------------------------------------
# DIAGRAM 4: BINARY .ALMN PROTOCOL LAYOUT (04-binary-almn-protocol.mmd)
# -----------------------------------------------------------------------------
def render_binary_protocol_diagram():
    fig, ax = plt.subplots(figsize=(15, 8.5), dpi=220)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    plt.title("Спецификация бинарного протокола .almn с контрольной суммой IEEE 802.3 CRC32", 
              fontsize=15, fontweight='bold', pad=20, fontfamily='sans-serif', color='#0F172A')

    # Header section
    p_hdr = patches.FancyBboxPatch((4, 62), 92, 28, boxstyle="round,pad=0.5", lw=1.5, edgecolor='#2563EB', facecolor='#EFF6FF')
    ax.add_patch(p_hdr)
    ax.text(6, 86, "1. Fixed 11-Byte Header (Big-Endian format: >4sBHI)", fontsize=11, fontweight='bold', color='#1E40AF')
    
    hdr_fields = [
        ("Magic (4B)", "0x41 4C 4D 4E\n'ALMN'"),
        ("Version (1B)", "uint8\n0x01"),
        ("Year (2B)", "uint16\n2026"),
        ("Record Count (4B)", "uint32\n0..360 non-empty")
    ]
    hx = 6
    for title, val in hdr_fields:
        r = patches.Rectangle((hx, 65), 21.0, 17, lw=1.2, edgecolor='#3B82F6', facecolor='#DBEAFE')
        ax.add_patch(r)
        ax.text(hx + 10.5, 78, title, ha='center', va='center', fontsize=9.5, fontweight='bold', color='#1E3A8A')
        ax.text(hx + 10.5, 70, val, ha='center', va='center', fontsize=8.5, fontfamily='monospace', color='#1E293B')
        hx += 22.5

    # Record section
    p_rec = patches.FancyBboxPatch((4, 28), 92, 28, boxstyle="round,pad=0.5", lw=1.5, edgecolor='#16A34A', facecolor='#F0FDF4')
    ax.add_patch(p_rec)
    ax.text(6, 52, "2. Page Record Payload (Repeated record_count times; 16B Fixed Head >BBBBBBBBd + UTF-8)", fontsize=11, fontweight='bold', color='#166534')

    rec_fields = [
        ("Coords & Flags (3B)", "monthIndex: 0..11\npageNumber: 1..30\nflags: bm, armed, prio"),
        ("Bookmark RGB+Time (5B)", "R, G, B (0..255)\nHour: 0..23 | 255\nMinute: 0..59 | 255"),
        ("UpdatedAt (8B)", "Float64 IEEE 754\nepoch ms timestamp"),
        ("Title & Body", "uint16 len + UTF-8\nuint32 len + UTF-8"),
        ("Bookmark Label", "uint16 len +\nUTF-8 label buffer")
    ]
    rx = 6
    for title, val in rec_fields:
        r = patches.Rectangle((rx, 31), 16.8, 17, lw=1.2, edgecolor='#22C55E', facecolor='#DCFCE7')
        ax.add_patch(r)
        ax.text(rx + 8.4, 44, title, ha='center', va='center', fontsize=8.8, fontweight='bold', color='#14532D')
        ax.text(rx + 8.4, 36, val, ha='center', va='center', fontsize=7.8, fontfamily='monospace', color='#1E293B')
        rx += 18.2

    # Verification Box
    p_ver = patches.FancyBboxPatch((4, 4), 92, 18, boxstyle="round,pad=0.5", lw=1.5, edgecolor='#D97706', facecolor='#FFFBEB')
    ax.add_patch(p_ver)
    ax.text(50, 17.5, "3. Trailing 4-Byte IEEE 802.3 CRC32 Integrity Check (>I)", ha='center', fontsize=11, fontweight='bold', color='#92400E')
    ax.text(50, 10.0, 
            "computed_crc32 = zlib.crc32(data[:-4]) & 0xFFFFFFFF  ==  stored_crc32\n"
            "Match -> Hydrate AlmanacSnapshot   |   1-Bit Mismatch -> Raise BinarySerializationError (HTTP 400 + Log)",
            ha='center', va='center', fontsize=9.2, fontfamily='monospace', color='#78350F')

    out_path = os.path.join(OUT_DIR, "diag_04_binary_protocol.png")
    plt.tight_layout()
    plt.savefig(out_path, dpi=220, bbox_inches='tight')
    plt.close()
    print("Generated:", out_path)

# -----------------------------------------------------------------------------
# DIAGRAM 5: SEQUENCE DIAGRAM (05-reminder-observer-seq.mmd)
# -----------------------------------------------------------------------------
def render_sequence_diagram():
    fig, ax = plt.subplots(figsize=(15, 10), dpi=220)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    plt.title("Диаграмма последовательности установки умного напоминания и синхронизации с API", 
              fontsize=15, fontweight='bold', pad=20, fontfamily='sans-serif', color='#0F172A')

    actors = [
        ("Пользователь", 8),
        ("BookDetailView", 24),
        ("CommandManager", 40),
        ("PageModel", 55),
        ("EventBus", 70),
        ("FastAPI Backend", 88)
    ]

    for name, x in actors:
        r = patches.FancyBboxPatch((x-6, 88), 12, 6, boxstyle="round,pad=0.4", lw=1.2, edgecolor='#3B82F6', facecolor='#EFF6FF')
        ax.add_patch(r)
        ax.text(x, 91, name, ha='center', va='center', fontsize=9, fontweight='bold', color='#1E40AF')
        ax.plot([x, x], [10, 88], color='#CBD5E1', lw=1.2, linestyle='--')

    messages = [
        (8, 24, 82, "1: Установка закладки (#C83E2B @ 09:30, Armed)"),
        (24, 40, 74, "2: execute(SetBookmarkCommand)"),
        (40, 55, 66, "3: set_bookmark(color, time)"),
        (55, 55, 58, "4: Валидация HEX-цвета и времени"),
        (40, 70, 50, "5: publish('bookmark:changed', payload)"),
        (70, 24, 42, "6: Fan-out: Re-render UI & Ribbon"),
        (24, 88, 34, "7: PUT /api/almanac (Snapshot Sync)"),
        (88, 88, 26, "8: Проверка схемы и запись .almn + CRC32"),
        (88, 24, 18, "9: 200 OK (CRC32, audit logged)")
    ]

    for x1, x2, y, text in messages:
        if x1 == x2:
            # Self loop
            p = patches.FancyArrowPatch((x1, y+2), (x1, y-2), connectionstyle="arc3,rad=-1.2",
                                        arrowstyle="-|>", color="#9333EA", lw=1.5, mutation_scale=10)
            ax.add_patch(p)
            ax.text(x1 + 1.5, y, text, fontsize=8, color="#6B21A8", fontfamily='sans-serif')
        else:
            ax.annotate('', xy=(x2, y), xytext=(x1, y),
                        arrowprops=dict(arrowstyle="-|>", color="#2563EB", lw=1.5, mutation_scale=10))
            ax.text((x1+x2)/2, y + 1.4, text, ha='center', fontsize=8.5, color="#0F172A", fontfamily='sans-serif')

    out_path = os.path.join(OUT_DIR, "diag_05_sequence.png")
    plt.tight_layout()
    plt.savefig(out_path, dpi=220, bbox_inches='tight')
    plt.close()
    print("Generated:", out_path)

if __name__ == "__main__":
    render_uml_class_diagram()
    render_architecture_diagram()
    render_algorithm_flowchart()
    render_binary_protocol_diagram()
    render_sequence_diagram()
    print("All 5 diagram PNGs rendered successfully!")
