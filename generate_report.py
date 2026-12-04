#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Generator for BNTU Course Project Explanatory Note (Пояснительная записка)
Author: Emre Tekbaş (Текбаш Эмре), Group 10701324
Course: Объектно-ориентированное программирование
Topic: Веб-приложение для ведения заметок и умных напоминаний «MEMORİA»
"""

import os
from docx import Document
from docx.shared import Inches, Pt, RGBColor, Mm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

DOCS_DIR = "/Users/furkanmacbook/Desktop/Emre/emredicin/docs"
OUTPUT_DOCX = "/Users/furkanmacbook/Desktop/Emre/Kursavoy_Tekbas_Emre_10701324.docx"


def set_cell_margins(cell, top=100, bottom=100, left=150, right=150):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement('w:tcMar')
    for m, val in [('top', top), ('bottom', bottom), ('left', left), ('right', right)]:
        node = OxmlElement(f'w:{m}')
        node.set(qn('w:w'), str(val))
        node.set(qn('w:type'), 'dxa')
        tcMar.append(node)
    tcPr.append(tcMar)


def set_cell_background(cell, fill_hex):
    shading_elm = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    cell._tc.get_or_add_tcPr().append(shading_elm)


def set_cell_borders(cell, top=None, bottom=None, left=None, right=None):
    tcPr = cell._tc.get_or_add_tcPr()
    tcBorders = OxmlElement('w:tcBorders')
    borders = {'top': top, 'bottom': bottom, 'left': left, 'right': right}
    for b_name, b_val in borders.items():
        node = OxmlElement(f'w:{b_name}')
        if b_val:
            node.set(qn('w:val'), b_val.get('val', 'single'))
            node.set(qn('w:sz'), str(b_val.get('sz', 4)))
            node.set(qn('w:space'), '0')
            node.set(qn('w:color'), b_val.get('color', 'auto'))
        else:
            node.set(qn('w:val'), 'none')
        tcBorders.append(node)
    tcPr.append(tcBorders)


def enable_auto_update_fields(doc):
    """Sets <w:updateFields w:val='true'/> so Word refreshes TOC & page numbers on open."""
    settings = doc.settings.element
    update_fields = OxmlElement('w:updateFields')
    update_fields.set(qn('w:val'), 'true')
    settings.append(update_fields)


def add_page_number_to_footer(section):
    """Adds centered Times New Roman 11pt PAGE field to footer (suppressed on title page)."""
    section.different_first_page_header_footer = True
    footer = section.footer
    p = footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.first_line_indent = Mm(0)
    run_pre = p.add_run()
    run_pre.font.name = 'Times New Roman'
    run_pre.font.size = Pt(11)
    fld = OxmlElement('w:fldSimple')
    fld.set(qn('w:instr'), 'PAGE')
    p._p.append(fld)


def configure_heading_styles(doc):
    """Configures Heading 1/2/3 styles to match GOST 7.32 Times New Roman formatting."""
    specs = [
        ('Heading 1', 15, True, WD_ALIGN_PARAGRAPH.CENTER, 16, 10),
        ('Heading 2', 14, True, WD_ALIGN_PARAGRAPH.LEFT, 12, 6),
        ('Heading 3', 13, True, WD_ALIGN_PARAGRAPH.LEFT, 10, 4),
    ]
    for style_name, pt_size, bold, align, sb, sa in specs:
        style = doc.styles[style_name]
        style.font.name = 'Times New Roman'
        style.font.size = Pt(pt_size)
        style.font.bold = bold
        style.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)
        style.paragraph_format.alignment = align
        style.paragraph_format.first_line_indent = Mm(0)
        style.paragraph_format.line_spacing = 1.15
        style.paragraph_format.space_before = Pt(sb)
        style.paragraph_format.space_after = Pt(sa)
        style.paragraph_format.keep_with_next = True


def add_header_paragraph(doc, text, level=1, use_heading_style=True):
    if use_heading_style and level in (1, 2, 3):
        p = doc.add_paragraph(style=f'Heading {level}')
    else:
        p = doc.add_paragraph()
        p.paragraph_format.keep_with_next = True
        p.paragraph_format.first_line_indent = Mm(0)
        p.paragraph_format.line_spacing = 1.15
        if level == 1:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_before = Pt(16)
            p.paragraph_format.space_after = Pt(10)
        elif level == 2:
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.space_before = Pt(12)
            p.paragraph_format.space_after = Pt(6)
        else:
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.space_before = Pt(10)
            p.paragraph_format.space_after = Pt(4)

    run = p.add_run(text)
    run.font.name = 'Times New Roman'
    run.font.bold = True
    run.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)
    run.font.size = Pt(15 if level == 1 else (14 if level == 2 else 13))
    return p


def add_body_paragraph(doc, text=""):
    p = doc.add_paragraph()
    p.paragraph_format.first_line_indent = Mm(12.5)  # ГОСТ: 1.25 cm
    p.paragraph_format.line_spacing = 1.5            # ГОСТ: 1.5 line spacing
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(4)
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    if text:
        run = p.add_run(text)
        run.font.name = 'Times New Roman'
        run.font.size = Pt(14)
        run.font.color.rgb = RGBColor(0x1F, 0x29, 0x37)
    return p


def add_figure(doc, img_path, caption, width_inches=6.0):
    if os.path.exists(img_path):
        p_img = doc.add_paragraph()
        p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_img.paragraph_format.first_line_indent = Mm(0)
        p_img.paragraph_format.space_before = Pt(8)
        p_img.paragraph_format.space_after = Pt(3)
        p_img.paragraph_format.keep_with_next = True
        r_img = p_img.add_run()
        r_img.add_picture(img_path, width=Inches(width_inches))

        p_cap = doc.add_paragraph()
        p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_cap.paragraph_format.first_line_indent = Mm(0)
        p_cap.paragraph_format.space_before = Pt(3)
        p_cap.paragraph_format.space_after = Pt(10)
        r_cap = p_cap.add_run(caption)
        r_cap.font.name = 'Times New Roman'
        r_cap.font.size = Pt(12)
        r_cap.font.italic = True


def add_code_block(doc, code_text):
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = tbl.cell(0, 0)
    cell.width = Inches(6.5)
    set_cell_background(cell, "F8FAFC")
    set_cell_margins(cell, top=120, bottom=120, left=160, right=160)
    set_cell_borders(
        cell,
        top={'val': 'single', 'sz': 4, 'color': 'CBD5E1'},
        bottom={'val': 'single', 'sz': 4, 'color': 'CBD5E1'},
        left={'val': 'single', 'sz': 12, 'color': '1F3FB0'},
        right={'val': 'single', 'sz': 4, 'color': 'CBD5E1'},
    )
    p = cell.paragraphs[0]
    p.paragraph_format.first_line_indent = Mm(0)
    p.paragraph_format.line_spacing = 1.12
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    run = p.add_run(code_text.strip())
    run.font.name = 'Consolas'
    run.font.size = Pt(9)
    run.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)
    sp = doc.add_paragraph()
    sp.paragraph_format.space_before = Pt(0)
    sp.paragraph_format.space_after = Pt(6)


def add_word_toc_field(doc):
    """Inserts a native Word TOC field (TOC \\o '1-3' \\h \\z \\u)."""
    p = doc.add_paragraph()
    p.paragraph_format.first_line_indent = Mm(0)
    run = p.add_run()
    fldChar1 = OxmlElement('w:fldChar')
    fldChar1.set(qn('w:fldCharType'), 'begin')
    instrText = OxmlElement('w:instrText')
    instrText.set(qn('xml:space'), 'preserve')
    instrText.text = 'TOC \\o "1-3" \\h \\z \\u'
    fldChar2 = OxmlElement('w:fldChar')
    fldChar2.set(qn('w:fldCharType'), 'separate')
    fldChar3 = OxmlElement('w:fldChar')
    fldChar3.set(qn('w:fldCharType'), 'end')
    run._r.append(fldChar1)
    run._r.append(instrText)
    run._r.append(fldChar2)
    run._r.append(fldChar3)


def build_report():
    doc = Document()
    enable_auto_update_fields(doc)
    configure_heading_styles(doc)

    # Page setup conforming to BNTU / GOST 7.32:
    for section in doc.sections:
        section.top_margin = Mm(20)
        section.bottom_margin = Mm(20)
        section.left_margin = Mm(30)
        section.right_margin = Mm(10)
        section.page_width = Mm(210)
        section.page_height = Mm(297)
        add_page_number_to_footer(section)

    # =========================================================================
    # 1. ТИТУЛЬНЫЙ ЛИСТ
    # =========================================================================
    p_uni = doc.add_paragraph()
    p_uni.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_uni.paragraph_format.space_before = Pt(0)
    p_uni.paragraph_format.space_after = Pt(2)
    p_uni.paragraph_format.line_spacing = 1.15
    r = p_uni.add_run(
        "МИНИСТЕРСТВО ОБРАЗОВАНИЯ РЕСПУБЛИКИ БЕЛАРУСЬ\n"
        "БЕЛОРУССКИЙ НАЦИОНАЛЬНЫЙ ТЕХНИЧЕСКИЙ УНИВЕРСИТЕТ\n"
        "Факультет информационных технологий и робототехники\n"
        "Кафедра программного обеспечения информационных систем и технологий"
    )
    r.font.name = 'Times New Roman'
    r.font.size = Pt(11)
    r.font.bold = True

    p_div = doc.add_paragraph()
    p_div.paragraph_format.space_before = Pt(60)

    p_doc = doc.add_paragraph()
    p_doc.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_doc.paragraph_format.line_spacing = 1.2
    r_doc = p_doc.add_run("ПОЯСНИТЕЛЬНАЯ ЗАПИСКА\nК КУРСОВОМУ ПРОЕКТУ\n")
    r_doc.font.name = 'Times New Roman'
    r_doc.font.size = Pt(17)
    r_doc.font.bold = True

    r_sub = p_doc.add_run("по дисциплине «Объектно-ориентированное программирование»\n")
    r_sub.font.name = 'Times New Roman'
    r_sub.font.size = Pt(13)
    r_sub.font.italic = True

    r_theme = p_doc.add_run("\nТема: «Веб-приложение для ведения заметок и умных напоминаний «MEMORİA»»")
    r_theme.font.name = 'Times New Roman'
    r_theme.font.size = Pt(15)
    r_theme.font.bold = True

    p_meta_sp = doc.add_paragraph()
    p_meta_sp.paragraph_format.space_before = Pt(110)

    p_info = doc.add_paragraph()
    p_info.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p_info.paragraph_format.line_spacing = 1.2
    r_info = p_info.add_run(
        "Исполнитель:\n"
        "Студент гр. 10701324\n"
        "Текбаш Эмре\n\n"
        "Руководитель курсового проекта:\n"
        "Ошуковская О. Э.\n\n"
        "Консультант по проекту:\n"
        "Ошуковская О. Э.\n"
    )
    r_info.font.name = 'Times New Roman'
    r_info.font.size = Pt(12)

    p_bot_sp = doc.add_paragraph()
    p_bot_sp.paragraph_format.space_before = Pt(70)

    p_city = doc.add_paragraph()
    p_city.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r_city = p_city.add_run("Минск 2026")
    r_city.font.name = 'Times New Roman'
    r_city.font.size = Pt(12)

    doc.add_page_break()

    # =========================================================================
    # 2. ЛИСТ ЗАДАНИЯ
    # =========================================================================
    add_header_paragraph(doc, "БЕЛОРУССКИЙ НАЦИОНАЛЬНЫЙ ТЕХНИЧЕСКИЙ УНИВЕРСИТЕТ", level=2, use_heading_style=False).alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_fac = doc.add_paragraph()
    p_fac.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p_fac.add_run("Факультет информационных технологий и робототехники\nКафедра ПОИСТ")
    r.font.name = 'Times New Roman'
    r.font.size = Pt(12)
    r.font.bold = True

    p_app = doc.add_paragraph()
    p_app.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    r = p_app.add_run("Утверждаю\nСтарший преподаватель\nВоюш Н.В. _________\n«08» сентября 2026 г.\n")
    r.font.name = 'Times New Roman'
    r.font.size = Pt(11)

    add_header_paragraph(doc, "ЗАДАНИЕ НА КУРСОВОЙ ПРОЕКТ", level=1, use_heading_style=False)

    p_task_info = doc.add_paragraph()
    p_task_info.paragraph_format.line_spacing = 1.2
    p_task_info.paragraph_format.first_line_indent = Mm(0)
    r = p_task_info.add_run(
        "Обучающегося: Текбаш Эмре, группа 10701324\n"
        "1. Тема проекта: Веб-приложение для ведения заметок и умных напоминаний «MEMORİA»\n"
        "2. Сроки сдачи законченного проекта: 8 декабря 2026 г.\n"
        "3. Исходные данные к проекту:\n"
        "   3.1 Система контроля версий Git, а также удаленный репозиторий GitHub\n"
        "   3.2 Язык программирования высокого уровня: Python 3.12+ (бэкенд), TypeScript 5 (фронтенд)\n"
        "   3.3 Интегрированные системы разработки программного обеспечения: Visual Studio Code, PyCharm\n"
        "   3.4 Система управления пакетами (менеджер пакетов) для создания пакета установки программ: Pip, Setuptools/Build, NPM\n"
        "4. Содержание пояснительной записки (перечень вопросов, которые подлежат разработке):\n"
        "   — Лист задания\n"
        "   — Содержание\n"
        "   — Введение\n"
        "   — Обзор и описание предметной области, требования к программному обеспечению\n"
        "   — Проектирование программного обеспечения (диаграммы классов, архитектура приложения, паттерны проектирования)\n"
        "   — Реализация программного обеспечения:\n"
        "     • Система контроля версий, удаленный репозиторий хранения версий разрабатываемой программы. Стратегия разработки\n"
        "     • Применение принципов ООП (абстракция, инкапсуляция, наследование, полиморфизм). Паттерны проектирования\n"
        "     • Средства ведения документации\n"
        "     • Ресурсы приложения\n"
        "     • Пользовательские библиотеки\n"
        "     • Журналирование\n"
        "     • Двоичная сериализация. Сериализация JSON\n"
        "     • Локализация приложения и интернационализация данных\n"
        "     • Обработка текста и регулярные выражения\n"
        "     • Развертывание приложения, создание установочного пакета. Технология Docker\n"
        "   — Unit-тестирование программного обеспечения\n"
        "   — Заключение\n"
        "   — Список использованной литературы\n"
        "   — Приложение А. Графическая часть\n"
        "   — Приложение Б. Код программы\n"
        "5. Перечень графического материала: 3–5 листов формата А4 (Интерфейс пользователя, Схемы алгоритмов)\n"
        "6. Консультант по проекту: Ошуковская О.Э.\n"
        "7. Дата выдачи задания: 08.09.2026\n"
        "8. Календарный график работы курсового проекта:\n"
        "   8.1 Анализ источников. Постановка задачи — 15%\n"
        "   8.2 Проектирование и реализация программного обеспечения — 50%\n"
        "   8.3 Тестирование программного обеспечения — 10%\n"
        "   8.4 Оформление графической части, записки, подготовка доклада и электронной презентации — 25%\n\n"
        "Руководитель курсового проекта: _______________ Ошуковская О.Э.\n"
        "Подпись обучающегося:         _______________ Текбаш Э.\n"
        "Дата: 08.09.26"
    )
    r.font.name = 'Times New Roman'
    r.font.size = Pt(10.5)

    doc.add_page_break()

    # =========================================================================
    # 3. СОДЕРЖАНИЕ
    # =========================================================================
    add_header_paragraph(doc, "СОДЕРЖАНИЕ", level=1, use_heading_style=False)
    add_word_toc_field(doc)

    toc_entries = [
        ("ВВЕДЕНИЕ", 0),
        ("1 ОБЗОР И ОПИСАНИЕ ПРЕДМЕТНОЙ ОБЛАСТИ, ТРЕБОВАНИЯ К ПО", 0),
        ("1.1 Анализ предметной области и существующих аналогов", 1),
        ("1.2 Обоснование выбора стека технологий", 1),
        ("1.3 Функциональные требования к программному обеспечению", 1),
        ("1.4 Нефункциональные требования", 1),
        ("2 ПРОЕКТИРОВАНИЕ ПРОГРАММНОГО ОБЕСПЕЧЕНИЯ", 0),
        ("2.1 Архитектура программной системы", 1),
        ("2.2 Структура классов предметной области", 1),
        ("2.3 Применение паттернов проектирования GoF", 1),
        ("2.3.1 Паттерн «Одиночка» (Singleton)", 2),
        ("2.3.2 Паттерн «Фабричный метод» (Factory Method)", 2),
        ("2.3.3 Паттерн «Команда» (Command)", 2),
        ("2.3.4 Паттерн «Наблюдатель» (Observer)", 2),
        ("2.3.5 Паттерн «Стратегия» (Strategy) и «Шаблонный метод» (Template Method)", 2),
        ("2.4 Проектирование структур данных и протокола сериализации", 1),
        ("3 РЕАЛИЗАЦИЯ ПРОГРАММНОГО ОБЕСПЕЧЕНИЯ", 0),
        ("3.1 Система контроля версий Git, удаленный репозиторий и стратегия разработки", 1),
        ("3.2 Применение фундаментальных принципов ООП", 1),
        ("3.2.1 Абстракция", 2),
        ("3.2.2 Инкапсуляция", 2),
        ("3.2.3 Наследование", 2),
        ("3.2.4 Полиморфизм", 2),
        ("3.3 Средства ведения документации и спецификации API", 1),
        ("3.4 Ресурсы приложения и динамический графический генератор", 1),
        ("3.5 Разработка пользовательских разделяемых библиотек", 1),
        ("3.6 Подсистема кольцевого журналирования с ротацией файлов", 1),
        ("3.7 Двоичная сериализация (.almn) с контролем CRC32 и экспорт JSON", 1),
        ("3.8 Локализация приложения и интернационализация данных", 1),
        ("3.9 Обработка текста и регулярные выражения", 1),
        ("3.10 Развертывание приложения, установочный пакет и технология Docker", 1),
        ("4 UNIT-ТЕСТИРОВАНИЕ ПРОГРАММНОГО ОБЕСПЕЧЕНИЯ", 0),
        ("4.1 Методика и стратегия верификации программного обеспечения", 1),
        ("4.2 Тестирование серверной части на Python (Pytest)", 1),
        ("4.3 Тестирование клиентской части и алгоритмов (Vitest)", 1),
        ("4.4 Сводные результаты тестирования", 1),
        ("ЗАКЛЮЧЕНИЕ", 0),
        ("СПИСОК ИСПОЛЬЗОВАННОЙ ЛИТЕРАТУРЫ", 0),
        ("ПРИЛОЖЕНИЕ А. Графическая часть (Листы А.1–А.6)", 0),
        ("ПРИЛОЖЕНИЕ Б. Код программы (ключевые модули)", 0),
    ]
    for title, indent_lvl in toc_entries:
        p = doc.add_paragraph()
        p.paragraph_format.first_line_indent = Mm(indent_lvl * 6)
        p.paragraph_format.line_spacing = 1.15
        p.paragraph_format.space_before = Pt(2 if indent_lvl == 0 else 0)
        p.paragraph_format.space_after = Pt(2)
        r = p.add_run(f"– {title}")
        r.font.name = 'Times New Roman'
        r.font.size = Pt(12 if indent_lvl == 0 else 11)
        r.font.bold = (indent_lvl == 0)

    doc.add_page_break()

    # =========================================================================
    # ВВЕДЕНИЕ
    # =========================================================================
    add_header_paragraph(doc, "ВВЕДЕНИЕ", level=1)
    add_body_paragraph(
        doc,
        "В современную информационную эпоху экспоненциальный рост объемов повседневных задач, академических "
        "обязательств и профессиональных проектов формирует острую потребность в высокоэффективных цифровых "
        "инструментах персонального планирования и ведения структурированных заметок. Существующие на рынке "
        "решения общего назначения нередко страдают чрезмерной перегруженностью сторонними интеграциями, "
        "требованием постоянного сетевого подключения и отсутствием эстетической целостности. Особое значение "
        "приобретают концепции персональных цифровых альманахов, сочетающих строгую хронологическую организацию, "
        "тактильную метафору физического взаимодействия и высокую надежность автономного долговременного хранения данных."
    )
    add_body_paragraph(
        doc,
        "Настоящий курсовой проект посвящен проектированию и реализации полнофункционального кроссплатформенного "
        "веб-приложения для ведения заметок и умных напоминаний «MEMORİA». В основу программного продукта положена "
        "архитектурная концепция двенадцати конечных томов (январь — декабрь), каждый из которых содержит ровно 30 "
        "страниц записей, оснащенных многоцветными шелковыми закладками с настраиваемыми звуковыми и экранными оповещениями, "
        "а также лексическим парсером для мгновенного извлечения задач, временных меток, тегов и приоритетов."
    )
    add_body_paragraph(
        doc,
        "Целью работы является создание масштабируемого, надежного и удобного в эксплуатации программного комплекса, "
        "удовлетворяющего всем критериям современного объектно-ориентированного программирования, с глубокой проработкой "
        "паттернов проектирования GoF, реализацией кастомных разделяемых библиотек, подсистемы структурированного двоичного "
        "хранения данных с контролем целостности по алгоритму IEEE 802.3 CRC32, кольцевого журналирования, мультиязычной "
        "интернационализации и комплексного unit-тестирования."
    )
    add_body_paragraph(
        doc,
        "Для достижения поставленной цели в рамках курсового проекта были решены следующие задачи:\n"
        "1. Проведен детальный анализ предметной области систем персонального учета задач и сформирован перечень функциональных и нефункциональных требований.\n"
        "2. Выполнен выбор технологического стека: Python (FastAPI, Pydantic) на сервере и TypeScript 5.8 + Vite 8 на клиенте.\n"
        "3. Спроектирована архитектура программной системы на основе принципов Clean Architecture и строгой иерархии ООП с пятью паттернами GoF (Singleton, Factory Method, Command, Observer, Strategy).\n"
        "4. Разработаны независимые переносимые библиотеки: npm-пакет @folio12/almanac-core и Python-пакет almanac_core_py.\n"
        "5. Реализована подсистема двоичной сериализации в формат .almn с расчетом контрольной суммы IEEE 802.3 CRC32 и альтернативным экспортом в JSON.\n"
        "6. Создан механизм локализации (en, ru, tr) со 100% паритетом ключей и лексический анализатор на базе регулярных выражений.\n"
        "7. Проведено модульное тестирование: 27 тестов Pytest и 24 теста Vitest (суммарно 51 тест со 100% успешным прохождением)."
    )

    doc.add_page_break()

    # =========================================================================
    # 1. ОБЗОР И ОПИСАНИЕ ПРЕДМЕТНОЙ ОБЛАСТИ
    # =========================================================================
    add_header_paragraph(doc, "1 ОБЗОР И ОПИСАНИЕ ПРЕДМЕТНОЙ ОБЛАСТИ, ТРЕБОВАНИЯ К ПРОГРАММНОМУ ОБЕСПЕЧЕНИЮ", level=1)

    add_header_paragraph(doc, "1.1 Анализ предметной области и существующих аналогов", level=2)
    add_body_paragraph(
        doc,
        "В сегменте программного обеспечения для персональной продуктивности традиционно выделяются три доминирующие категории решений: "
        "иерархические базы знаний (Notion, Obsidian), блокноты быстрых записей (Apple Notes) и хронологические дневники (Day One). "
        "Сравнительный анализ их функциональных и архитектурных особенностей приведен в таблице 1.1."
    )

    p_tbl_lbl = doc.add_paragraph()
    p_tbl_lbl.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p_tbl_lbl.paragraph_format.first_line_indent = Mm(0)
    p_tbl_lbl.paragraph_format.keep_with_next = True
    r = p_tbl_lbl.add_run("Таблица 1.1 — Сравнительный анализ систем персонального учета заметок и задач")
    r.font.name = 'Times New Roman'
    r.font.size = Pt(12)
    r.font.italic = True

    tbl_comp = doc.add_table(rows=5, cols=5)
    tbl_comp.alignment = WD_TABLE_ALIGNMENT.CENTER
    headers = ["Программный продукт", "Хронологическая структура", "Автономность (Offline-first)", "Сериализация / Контроль", "Скорость и простота"]
    for i, h in enumerate(headers):
        cell = tbl_comp.cell(0, i)
        set_cell_background(cell, "E2E8F0")
        set_cell_margins(cell, 90, 90, 90, 90)
        set_cell_borders(
            cell,
            top={'val': 'single', 'sz': 6, 'color': '94A3B8'},
            bottom={'val': 'single', 'sz': 6, 'color': '94A3B8'},
            left={'val': 'single', 'sz': 4, 'color': 'CBD5E1'},
            right={'val': 'single', 'sz': 4, 'color': 'CBD5E1'},
        )
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.first_line_indent = Mm(0)
        r = p.add_run(h)
        r.font.name = 'Times New Roman'
        r.font.size = Pt(10)
        r.font.bold = True

    rows_data = [
        ("Notion", "Иерархические базы данных", "Слабая (зависимость от облака)", "Проприетарный JSON без CRC", "Низкая (тяжеловесный клиент)"),
        ("Obsidian", "Граф Markdown-файлов", "Высокая (локальные файлы)", "Текстовые файлы без валидации", "Средняя (требует плагинов)"),
        ("Apple Notes", "Папки и линейный список", "Средняя (iCloud привязка)", "Внутренняя база CoreData", "Высокая (только экосистема Apple)"),
        ("Разрабатываемый «MEMORİA»", "12 томов по 30 страниц", "Абсолютная (IndexedDB + Python API)", "Двоичный .almn (CRC32) + JSON", "Максимальная (3D-полка, 60–120 FPS)"),
    ]

    for row_idx, data in enumerate(rows_data, start=1):
        for col_idx, text in enumerate(data):
            cell = tbl_comp.cell(row_idx, col_idx)
            set_cell_margins(cell, 70, 70, 70, 70)
            set_cell_borders(
                cell,
                top={'val': 'single', 'sz': 4, 'color': 'CBD5E1'},
                bottom={'val': 'single', 'sz': 4, 'color': 'CBD5E1'},
                left={'val': 'single', 'sz': 4, 'color': 'CBD5E1'},
                right={'val': 'single', 'sz': 4, 'color': 'CBD5E1'},
            )
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT if col_idx > 0 else WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.first_line_indent = Mm(0)
            p.paragraph_format.line_spacing = 1.15
            r = p.add_run(text)
            r.font.name = 'Times New Roman'
            r.font.size = Pt(9.5)
            if col_idx == 0 and "MEMORİA" in text:
                r.font.bold = True
                set_cell_background(cell, "F1F5F9")

    add_body_paragraph(
        doc,
        "Ключевым преимуществом разрабатываемого продукта «MEMORİA» является отсутствие бесконечных хаотичных списков: "
        "пользователь работает с понятным годовым архивом из 12 книг, где каждый месяц визуализирован аутентичным "
        "корешком с отображением активного года, а каждая страница снабжена надежным контролем целостности."
    )

    add_header_paragraph(doc, "1.2 Обоснование выбора стека технологий", level=2)
    add_body_paragraph(
        doc,
        "В соответствии с заданием, программный комплекс разделен на серверную и клиентскую части:\n"
        "— Python 3.12+ (FastAPI, Uvicorn, Pydantic): обеспечивает асинхронную обработку REST-запросов, автоматическую "
        "генерацию документации OpenAPI, побайтовую упаковку структур через модуль struct и расчет CRC32 через zlib;\n"
        "— TypeScript 5.8 и Vite 8: строгая статическая типизация клиентских модулей, отсутствие лишних UI-фреймворков "
        "(чистые CSS 3D Transforms, WAAPI FLIP-переходы и Single-rAF анимационный цикл);\n"
        "— Тестовый инструментарий: Pytest (бэкенд) и Vitest (фронтенд)."
    )

    add_header_paragraph(doc, "1.3 Функциональные требования к программному обеспечению", level=2)
    add_body_paragraph(
        doc,
        "Программный комплекс «MEMORİA» обеспечивает выполнение следующего набора функций:\n"
        "— интерактивная 3D книжная полка на 12 томов с дискретным кинематическим демпфированием;\n"
        "— уникальное суконное оформление и минималистичные символы для всех 12 месяцев года;\n"
        "— отображение активного года (например, 2026) на нижнем шильдике корешка каждой закрытой книги;\n"
        "— ведение 30 страниц записей внутри каждого тома (360 страниц на год);\n"
        "— шелковые закладки 6 кураторских цветов либо кастомного HEX-значения (#RRGGBB) с точным временем напоминания;\n"
        "— синтаксический анализ заметок: #теги, @время, !приоритеты (!high/!med/!low), чек-листы [ ]/[x] и URL-ссылки;\n"
        "— сериализация годового альманаха в бинарный файл .almn с IEEE 802.3 CRC32;\n"
        "— экспорт и импорт в формат JSON v1 с валидацией схемы;\n"
        "— поиск по хранилищу (RegExp, по тегам и по цвету закладки) с безопасным экранированием;\n"
        "— мультиязычность (английский, русский, турецкий) и поддержка светлой/темной тем."
    )

    add_header_paragraph(doc, "1.4 Нефункциональные требования", level=2)
    add_body_paragraph(
        doc,
        "К нефункциональным характеристикам системы относятся: время локального отклика API менее 15 мс; стабильная частота кадров "
        "при взаимодействии с 3D-полкой; автоматическое обнаружение битовой порчи бинарных файлов; атомарная запись файлов на диск; "
        "поддержка запуска на Windows (командой npm.cmd start), macOS и Linux, а также контейнеризация Docker."
    )

    doc.add_page_break()

    # =========================================================================
    # 2. ПРОЕКТИРОВАНИЕ ПРОГРАММНОГО ОБЕСПЕЧЕНИЯ
    # =========================================================================
    add_header_paragraph(doc, "2 ПРОЕКТИРОВАНИЕ ПРОГРАММНОГО ОБЕСПЕЧЕНИЯ", level=1)

    add_header_paragraph(doc, "2.1 Архитектура программной системы", level=2)
    add_body_paragraph(
        doc,
        "Архитектура «MEMORİA» спроектирована по принципам Clean Architecture с разделением на доменное ядро (переносимые "
        "библиотеки @folio12/almanac-core и almanac_core_py), слой состояния и хранения (IndexedDbStorage, AlmanacRepository), "
        "а также слой представления и транспортного API. Архитектурная схема взаимодействия компонентов представлена на рисунке 2.1."
    )

    add_figure(
        doc,
        os.path.join(DOCS_DIR, "diag_02_architecture.png"),
        "Рисунок 2.1 — Архитектурная схема программного комплекса «MEMORİA» (Client-Server / Docker)",
    )

    add_body_paragraph(
        doc,
        "Клиентская часть функционирует в браузере как Offline-first Single Page Application с сохранением в IndexedDB. "
        "Серверная часть на базе FastAPI развернута локально или в контейнере Docker и взаимодействует с клиентом по протоколу "
        "HTTP/REST (через прокси /api в Vite или Nginx), передавая данные в форматах JSON и .almn."
    )

    add_header_paragraph(doc, "2.2 Структура классов предметной области", level=2)
    add_body_paragraph(
        doc,
        "Для моделирования предметной области разработана строгая иерархия классов, зеркально воспроизведенная на TypeScript и Python. "
        "Полная UML-диаграмма классов представлена на рисунке 2.2."
    )

    add_figure(
        doc,
        os.path.join(DOCS_DIR, "diag_01_uml_classes.png"),
        "Рисунок 2.2 — UML-диаграмма классов доменной модели и архитектурных компонентов «MEMORİA»",
    )

    add_body_paragraph(
        doc,
        "Все доменные сущности наследуются от абстрактного базового класса AbstractEntity, а элементы страницы (TextNoteItem, "
        "ReminderBookmark, ChecklistItem) — от AbstractPageItem. Класс MonthBookModel объединяет 30 экземпляров PageModel."
    )

    add_header_paragraph(doc, "2.3 Применение паттернов проектирования GoF", level=2)
    add_body_paragraph(
        doc,
        "Для обеспечения модульности, расширяемости и слабой связанности компонентов в архитектуре программного комплекса "
        "«MEMORİA» реализованы пять классических паттернов проектирования GoF, зеркально воспроизведенных в клиентской "
        "(TypeScript) и серверной (Python) кодовых базах."
    )
    add_header_paragraph(doc, "2.3.1 Паттерн «Одиночка» (Singleton)", level=3)
    add_body_paragraph(
        doc,
        "Паттерн Singleton реализован в классах LocalizationService и RotatingFileLogger (LoggerService на клиенте) с потокобезопасной "
        "инициализацией через threading.Lock. Это гарантирует единое состояние каталогов переводов (en, ru, tr) и единый дескриптор "
        "ротируемого файла журнала logs/folio12.log во всех обработчиках FastAPI."
    )
    add_header_paragraph(doc, "2.3.2 Паттерн «Фабричный метод» (Factory Method)", level=3)
    add_body_paragraph(
        doc,
        "Класс PageItemFactory инкапсулирует создание полиморфных объектов TextNoteItem, ReminderBookmark и ChecklistItem, "
        "автоматически генерируя идентификаторы и применяя предварительную валидацию входных параметров до помещения сущности в PageModel."
    )
    add_header_paragraph(doc, "2.3.3 Паттерн «Команда» (Command)", level=3)
    add_body_paragraph(
        doc,
        "Менеджер CommandManager управляет стеками Undo/Redo глубиной до 50 операций. Мутации данных инкапсулированы в классах "
        "SetNoteCommand, SetBookmarkCommand и ToggleChecklistCommand, реализующих интерфейс ICommand с методами execute() и undo()."
    )
    add_header_paragraph(doc, "2.3.4 Паттерн «Наблюдатель» (Observer)", level=3)
    add_body_paragraph(
        doc,
        "Шина событий EventBus реализует модель Publish/Subscribe: при изменении заметки, срабатывании таймера напоминания "
        "или переключении языка уведомляются только подписанные представления (TopBarView, BookDetailView, VaultDrawerView)."
    )
    add_header_paragraph(doc, "2.3.5 Паттерн «Стратегия» (Strategy) и «Шаблонный метод» (Template Method)", level=3)
    add_body_paragraph(
        doc,
        "Поисковые алгоритмы (RegexSearchStrategy, TagSearchStrategy, BookmarkColorSearchStrategy) реализуют единый интерфейс "
        "ISearchStrategy и выбираются динамически через фабрику create_search_strategy(). Абстрактный класс AbstractSerializer "
        "задает шаблонный метод serialize/deserialize для BinarySerializer и JsonSerializer."
    )

    add_body_paragraph(
        doc,
        "Диаграмма последовательности взаимодействия компонентов при установке умного напоминания и синхронизации с сервером "
        "показана на рисунке 2.3."
    )

    add_figure(
        doc,
        os.path.join(DOCS_DIR, "diag_05_sequence.png"),
        "Рисунок 2.3 — Диаграмма последовательности установки напоминания и фиксации команды в EventBus",
    )

    add_header_paragraph(doc, "2.4 Проектирование структур данных и протокола сериализации", level=2)
    add_body_paragraph(
        doc,
        "Для компактного хранения и надежной передачи годового архива спроектирован бинарный протокол .almn (Big-Endian): "
        "11-байтовый заголовок (>4sBHI: сигнатура ALMN, версия 1, год, количество непустых страниц), последовательность записей "
        "(16-байтовый фиксированный префикс >BBBBBBBBd + UTF-8 строки с префиксами длины) и 4-байтовый трейлер контрольной суммы "
        "IEEE 802.3 CRC32 (>I). Спецификация протокола представлена на рисунке 2.4."
    )

    add_figure(
        doc,
        os.path.join(DOCS_DIR, "diag_04_binary_protocol.png"),
        "Рисунок 2.4 — Спецификация структуры бинарного пакета .almn и верификации CRC32",
    )

    doc.add_page_break()

    # =========================================================================
    # 3. РЕАЛИЗАЦИЯ ПРОГРАММНОГО ОБЕСПЕЧЕНИЯ
    # =========================================================================
    add_header_paragraph(doc, "3 РЕАЛИЗАЦИЯ ПРОГРАММНОГО ОБЕСПЕЧЕНИЯ", level=1)

    add_header_paragraph(doc, "3.1 Система контроля версий Git, удаленный репозиторий и стратегия разработки", level=2)
    add_body_paragraph(
        doc,
        "Разработка проекта велась в распределенной системе контроля версий Git с подключенным удаленным репозиторием на GitHub "
        "(https://github.com/Mordaal/Kursovoy_MEMORIA.git). Применялась стратегия ветвления с выделением основной ветки релизов "
        "main, интеграционной ветки develop и тематических feature-веток (feature/3d-shelf-physics, feature/almn-binary-codec, "
        "feature/fastapi-backend-docker). Сообщения коммитов оформлялись в формате Conventional Commits, а служебные артефакты "
        "(node_modules, .venv, logs, dist) исключены через файл .gitignore."
    )

    add_header_paragraph(doc, "3.2 Применение фундаментальных принципов ООП", level=2)
    add_body_paragraph(
        doc,
        "Объектно-ориентированная архитектура ядра системы (packages/almanac-core и backend/almanac_core_py) построена на строгом "
        "соблюдении всех четырех парадигм ООП, что исключает появление невалидных состояний на уровне доменной модели."
    )
    add_header_paragraph(doc, "3.2.1 Абстракция", level=3)
    add_body_paragraph(
        doc,
        "Абстракция реализована через базовые классы AbstractEntity (идентификатор и временные метки), AbstractPageItem (единый "
        "контракт get_summary, matches_query, validate), AbstractSerializer (контракт сериализации) и интерфейсы ICommand, ISearchStrategy. "
        "Попытка прямого инстанцирования абстрактного класса блокируется на уровне ABC (Python) и abstract (TypeScript)."
    )
    add_header_paragraph(doc, "3.2.2 Инкапсуляция", level=3)
    add_body_paragraph(
        doc,
        "Внутренние поля доменных классов скрыты с помощью приватных атрибутов (__color_hex, __reminder_hour, __reminder_minute "
        "в Python; private поля в TypeScript). Любая запись проходит через валидирующие сеттеры: цвет проверяется регулярным выражением "
        "^#[0-9A-Fa-f]{6}$, час — в диапазоне 0..23, минута — 0..59, номер месяца — 0..11, номер страницы — 1..30 (листинг 3.1)."
    )
    add_header_paragraph(doc, "3.2.3 Наследование", level=3)
    add_body_paragraph(
        doc,
        "Конкретные элементы страницы TextNoteItem, ReminderBookmark и ChecklistItem наследуются от AbstractPageItem, который в свою "
        "очередь расширяет AbstractEntity. Конкретные сериализаторы BinarySerializer и JsonSerializer наследуют общую логику валидации "
        "снимка альманаха от AbstractSerializer."
    )
    add_header_paragraph(doc, "3.2.4 Полиморфизм", level=3)
    add_body_paragraph(
        doc,
        "Полиморфизм проявляется при работе с коллекцией PageModel.items: разнородные объекты заметок, закладок и чек-листов "
        "обрабатываются единообразно через методы get_summary(locale) и matches_query(pattern). Аналогично CommandManager "
        "выполняет и отменяет любые команды через общий интерфейс ICommand."
    )

    p_l31 = add_body_paragraph(doc, "Листинг 3.1 — Инкапсуляция и валидация цвета/времени в классе ReminderBookmark (Python)")
    p_l31.paragraph_format.first_line_indent = Mm(0)
    p_l31.paragraph_format.keep_with_next = True
    add_code_block(
        doc,
        r"""class ReminderBookmark(AbstractPageItem):
    def __init__(self, entity_id: str, color_hex: str, label: str = "",
                 reminder_hour: int | None = None, reminder_minute: int | None = None,
                 armed: bool = False) -> None:
        super().__init__(entity_id)
        self.__color_hex: str = "#1F3FB0"
        self.__label: str = (label or "").strip()
        self.__reminder_hour: int | None = reminder_hour
        self.__reminder_minute: int | None = reminder_minute
        self.__armed: bool = bool(armed)
        self.color_hex = color_hex
        self.validate()

    @property
    def color_hex(self) -> str:
        return self.__color_hex

    @color_hex.setter
    def color_hex(self, value: str) -> None:
        normalized = value.strip().upper() if isinstance(value, str) else ""
        if not HEX_COLOR_PATTERN.match(normalized):
            raise InvalidColorError(str(value))
        self.__color_hex = normalized
        self._touch()""",
    )

    add_header_paragraph(doc, "3.3 Средства ведения документации и спецификации API", level=2)
    add_body_paragraph(
        doc,
        "Документирование проекта реализовано на трех уровнях: автоматическая спецификация REST API в формате OpenAPI 3.1 "
        "с интерактивным интерфейсом Swagger UI (http://localhost:8000/docs), генерация HTML-справочника клиентской библиотеки "
        "через TypeDoc (typedoc.json) и встроенная документация Python-модулей в формате PEP 257 (совместимая с pdoc)."
    )

    add_header_paragraph(doc, "3.4 Ресурсы приложения и динамический графический генератор", level=2)
    add_body_paragraph(
        doc,
        "Ресурсы клиентского приложения сосредоточены в каталоге src/resources/ и включают процедурный генератор обложек и "
        "корешков BookArtGenerator.ts, текстуру архивной бумаги PaperGrain.ts, начальные демонстрационные данные SeedData.ts "
        "и словари локализации locales/en.json, ru.json, tr.json. Схема алгоритма кинематического позиционирования 12 томов "
        "на 3D-полке по ГОСТ 19.701-90 представлена на рисунке 3.1."
    )

    add_figure(
        doc,
        os.path.join(DOCS_DIR, "diag_03_shelf_algorithm.png"),
        "Рисунок 3.1 — Схема алгоритма кинематического позиционирования 12 томов на 3D-полке (ГОСТ 19.701-90)",
    )

    add_body_paragraph(
        doc,
        "Внешний вид визуализированной книжной полки в светлой теме оформления показан на рисунке 3.2, "
        "а в ночной темной теме — на рисунке 3.3."
    )

    add_figure(
        doc,
        os.path.join(DOCS_DIR, "ss_shelf_light.png"),
        "Рисунок 3.2 — Интерактивная 3D-полка книг: 12 уникальных томов с годом на корешке (Светлая тема)",
    )

    add_figure(
        doc,
        os.path.join(DOCS_DIR, "ss_shelf_dark.png"),
        "Рисунок 3.3 — Визуализация книжной полки в ночной архивной теме оформления (Темная тема)",
    )

    add_header_paragraph(doc, "3.5 Разработка пользовательских разделяемых библиотек", level=2)
    add_body_paragraph(
        doc,
        "Бизнес-логика полностью отделена от UI и веб-фреймворка в виде двух переносимых пакетов:\n"
        "— @folio12/almanac-core (packages/almanac-core/): TypeScript-библиотека, собираемая в .tgz через npm pack (содержит доменную модель, 3D-математику ShelfMath, паттерны GoF, сериализаторы, TextProcessor, LoggerService, LocalizationService);\n"
        "— almanac_core_py (backend/almanac_core_py/ и backend/pyproject.toml): Python-пакет, собираемый в установочный wheel (.whl) через python -m build backend/."
    )

    add_header_paragraph(doc, "3.6 Подсистема кольцевого журналирования с ротацией файлов", level=2)
    add_body_paragraph(
        doc,
        "На сервере реализован потокобезопасный синглтон RotatingFileLogger (backend/almanac_core_py/logging/logger.py), "
        "использующий стандартный RotatingFileHandler с записью в logs/folio12.log (максимальный размер файла 512 КБ, "
        "backup_count=3) и кольцевой буфер в памяти collections.deque(maxlen=500). На клиенте аналогичную роль выполняет "
        "LoggerService с отправкой критических событий на POST /api/logs; просмотр и выгрузка журнала доступны через "
        "GET /api/logs и GET /api/logs/download."
    )

    add_header_paragraph(doc, "3.7 Двоичная сериализация (.almn) с контролем CRC32 и экспорт JSON", level=2)
    add_body_paragraph(
        doc,
        "Оба сериализатора (BinarySerializer и JsonSerializer) наследуются от AbstractSerializer, реализуя паттерн Template Method. "
        "BinarySerializer упаковывает непустые страницы годового архива в Big-Endian байтовый поток с 11-байтовым заголовком "
        "и 4-байтовой контрольной суммой IEEE 802.3 CRC32 (листинг 3.2). При малейшем повреждении байтов генерируется "
        "исключение BinarySerializationError (HTTP 400)."
    )

    p_l32 = add_body_paragraph(doc, "Листинг 3.2 — Кодирование заголовка, записей и CRC32 в BinarySerializer (Python)")
    p_l32.paragraph_format.first_line_indent = Mm(0)
    p_l32.paragraph_format.keep_with_next = True
    add_code_block(
        doc,
        r"""HEADER_STRUCT = struct.Struct(">4sBHI")        # 11 байт: ALMN, v1, year, count
RECORD_HEAD_STRUCT = struct.Struct(">BBBBBBBBd")  # 16 байт фиксированного префикса

def _encode(self, snapshot: AlmanacSnapshot) -> bytes:
    non_empty = [p for p in snapshot.pages if p.title.strip() or p.body.strip() or p.bookmark is not None]
    buf = bytearray()
    buf.extend(HEADER_STRUCT.pack(MAGIC_BYTES, PROTOCOL_VERSION, snapshot.year, len(non_empty)))
    for page in non_empty:
        title_b, body_b = page.title.encode("utf-8"), page.body.encode("utf-8")
        lbl_b = (page.bookmark.label if page.bookmark else "").encode("utf-8")
        flags = (0x01 if page.bookmark else 0) | (0x02 if (page.bookmark and page.bookmark.armed) else 0)
        r, g, b = ReminderBookmark("tmp", page.bookmark.color_hex).to_rgb_tuple() if page.bookmark else (0, 0, 0)
        hr = page.bookmark.reminder_hour if (page.bookmark and page.bookmark.reminder_hour is not None) else 255
        mn = page.bookmark.reminder_minute if (page.bookmark and page.bookmark.reminder_minute is not None) else 255
        buf.extend(RECORD_HEAD_STRUCT.pack(page.month_index, page.page_number, flags, r, g, b, hr, mn, float(page.updated_at)))
        buf.extend(UINT16_STRUCT.pack(len(title_b)) + title_b + UINT32_STRUCT.pack(len(body_b)) + body_b + UINT16_STRUCT.pack(len(lbl_b)) + lbl_b)
    checksum = self.compute_crc32(buf)
    buf.extend(UINT32_STRUCT.pack(checksum))
    return bytes(buf)""",
    )

    add_header_paragraph(doc, "3.8 Локализация приложения и интернационализация данных", level=2)
    add_body_paragraph(
        doc,
        "Подсистема локализации (LocalizationService) поддерживает три языка: английский (en), русский (ru) и турецкий (tr) "
        "со 100% паритетом ключей, подстановкой именованных параметров ({year}, {pages}, {bookmarks}) и специальным "
        "форматированием дат для 29–30 февраля («Доп. заметка 1» / «Extra Note 1» / «Ek Not 1»)."
    )

    add_header_paragraph(doc, "3.9 Обработка текста и регулярные выражения", level=2)
    add_body_paragraph(
        doc,
        "Модуль TextProcessor (зеркально реализованный в TypeScript и Python) применяет Unicode-регулярные выражения для "
        "извлечения #тегов (с поддержкой латиницы, кириллицы и турецкого алфавита и исключением HEX-цветов), времени @HH:MM, "
        "приоритетов !high/!med/!low, интерактивных чек-листов [ ]/[x] и безопасных HTTP(S)-ссылок. Поиск реализован через "
        "стратегии RegexSearchStrategy (с защитой от некорректного синтаксиса RegExp), TagSearchStrategy и BookmarkColorSearchStrategy."
    )

    add_header_paragraph(doc, "3.10 Развертывание приложения, установочный пакет и технология Docker", level=2)
    add_body_paragraph(
        doc,
        "Для производственного развертывания подготовлены многоэтапные Docker-образы (docker/Dockerfile.backend на Python 3.12-slim "
        "и docker/Dockerfile.frontend на Nginx Alpine) и оркестрация docker-compose.yml. Для создания переносимого установочного "
        "пакета разработан скрипт scripts/build_release.py, формирующий архив с .whl, .tgz, собранным фронтендом и SHA-256 "
        "манифестом. Для локального запуска на Windows одной командой реализован кроссплатформенный лаунчер scripts/start.js "
        "(запуск командой npm.cmd start)."
    )

    doc.add_page_break()

    # =========================================================================
    # 4. UNIT-ТЕСТИРОВАНИЕ ПРОГРАММНОГО ОБЕСПЕЧЕНИЯ
    # =========================================================================
    add_header_paragraph(doc, "4 UNIT-ТЕСТИРОВАНИЕ ПРОГРАММНОГО ОБЕСПЕЧЕНИЯ", level=1)

    add_header_paragraph(doc, "4.1 Методика и стратегия верификации программного обеспечения", level=2)
    add_body_paragraph(
        doc,
        "Верификация программного комплекса «MEMORİA» построена по принципу сквозного модульного и интеграционного тестирования "
        "обеих ветвей системы: серверной (Pytest) и клиентской (Vitest). Проверялись граничные условия инкапсуляции, "
        "побайтовая совместимость формата .almn между TypeScript и Python, устойчивость к битовой порче данных, паритет "
        "словарей локализации и корректность работы HTTP-эндпоинтов FastAPI."
    )

    add_header_paragraph(doc, "4.2 Тестирование серверной части на Python (Pytest)", level=2)
    add_body_paragraph(
        doc,
        "Серверный набор включает 7 тестовых модулей в каталоге backend/tests/ (всего 27 тестов):\n"
        "— test_api_endpoints.py (4 теста): проверка /api/health, PUT/GET альманаха, бинарный и JSON обмен, поиск и логи;\n"
        "— test_binary_serializer.py (5 тестов): эталонный вектор IEEE 802.3 CRC32, round-trip EN/RU/TR, обнаружение порчи 1 бита;\n"
        "— test_json_serializer.py (2 теста): camelCase-контракт JSON v1 и отклонение некорректных схем;\n"
        "— test_localization.py (3 теста): синглтон, паритет ключей en/ru/tr, интерполяция и 29/30 февраля;\n"
        "— test_logger.py (2 теста): запись на диск, фильтрация уровней, ротация и ограничение кольцевого буфера (500 записей);\n"
        "— test_oop_patterns.py (7 тестов): запрет инстанцирования ABC, валидация HEX/времени, Factory, Observer, Command Undo/Redo;\n"
        "— test_regex_processor.py (4 теста): извлечение метаданных, переключение чек-листов, стратегии поиска."
    )

    add_header_paragraph(doc, "4.3 Тестирование клиентской части и алгоритмов (Vitest)", level=2)
    add_body_paragraph(
        doc,
        "Клиентский набор включает 7 тестовых файлов в каталоге tests/ (всего 24 теста): binarySerialization.test.ts (4), "
        "jsonSerialization.test.ts (2), localization.test.ts (2), logger.test.ts (1), oopAndPatterns.test.ts (5), "
        "regexProcessor.test.ts (3) и shelfMath.test.ts (7 тестов математики wrap-around 3D-полки). "
        "Дополнительно выполняется строгая проверка типов TypeScript командой npm run lint (tsc --noEmit)."
    )

    add_header_paragraph(doc, "4.4 Сводные результаты тестирования", level=2)
    add_body_paragraph(
        doc,
        "Сводные результаты прогона автоматизированных тестов приведены в таблице 4.1. Все 51 тест выполнены успешно (0 ошибок)."
    )

    p_t4 = doc.add_paragraph()
    p_t4.paragraph_format.first_line_indent = Mm(0)
    p_t4.paragraph_format.keep_with_next = True
    r_t4 = p_t4.add_run("Таблица 4.1 — Сводные результаты модульного тестирования программного комплекса «MEMORİA»")
    r_t4.font.name = 'Times New Roman'
    r_t4.font.size = Pt(12)
    r_t4.font.italic = True

    tbl_tests = doc.add_table(rows=4, cols=4)
    tbl_tests.alignment = WD_TABLE_ALIGNMENT.CENTER
    t_headers = ["Подсистема", "Инструмент", "Количество тестов", "Результат"]
    for i, h in enumerate(t_headers):
        cell = tbl_tests.cell(0, i)
        set_cell_background(cell, "E2E8F0")
        set_cell_margins(cell, 80, 80, 80, 80)
        set_cell_borders(
            cell,
            top={'val': 'single', 'sz': 6, 'color': '94A3B8'},
            bottom={'val': 'single', 'sz': 6, 'color': '94A3B8'},
            left={'val': 'single', 'sz': 4, 'color': 'CBD5E1'},
            right={'val': 'single', 'sz': 4, 'color': 'CBD5E1'},
        )
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.first_line_indent = Mm(0)
        r = p.add_run(h)
        r.font.name = 'Times New Roman'
        r.font.size = Pt(10)
        r.font.bold = True

    t_rows = [
        ("Серверная часть и almanac_core_py", "Pytest (7 файлов)", "27", "27 passed (100%)"),
        ("Клиентская часть и @folio12/almanac-core", "Vitest (7 файлов) + tsc", "24", "24 passed (100%)"),
        ("ИТОГО по проекту", "Pytest + Vitest", "51", "51 passed, 0 failed"),
    ]
    for r_idx, row_vals in enumerate(t_rows, start=1):
        for c_idx, val in enumerate(row_vals):
            cell = tbl_tests.cell(r_idx, c_idx)
            set_cell_margins(cell, 70, 70, 70, 70)
            set_cell_borders(
                cell,
                top={'val': 'single', 'sz': 4, 'color': 'CBD5E1'},
                bottom={'val': 'single', 'sz': 4, 'color': 'CBD5E1'},
                left={'val': 'single', 'sz': 4, 'color': 'CBD5E1'},
                right={'val': 'single', 'sz': 4, 'color': 'CBD5E1'},
            )
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if c_idx >= 2 else WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.first_line_indent = Mm(0)
            r = p.add_run(val)
            r.font.name = 'Times New Roman'
            r.font.size = Pt(10)
            if r_idx == 3:
                r.font.bold = True
                set_cell_background(cell, "F1F5F9")

    doc.add_page_break()

    # =========================================================================
    # ЗАКЛЮЧЕНИЕ
    # =========================================================================
    add_header_paragraph(doc, "ЗАКЛЮЧЕНИЕ", level=1)
    add_body_paragraph(
        doc,
        "В результате выполнения курсового проекта разработано, протестировано и задокументировано кроссплатформенное "
        "веб-приложение для ведения заметок и умных напоминаний «MEMORİA». Программный комплекс полностью соответствует "
        "выданному техническому заданию: реализованы строгая иерархия ООП и пять паттернов GoF, созданы независимые "
        "библиотеки @folio12/almanac-core и almanac_core_py, разработан бинарный формат .almn с контролем целостности "
        "IEEE 802.3 CRC32, подсистема кольцевого журналирования, локализация на 3 языка (en, ru, tr), лексический парсер "
        "на базе регулярных выражений, контейнеризация Docker и кроссплатформенный запуск командой npm.cmd start. "
        "Надежность системы подтверждена 51 автоматизированным unit-тестом (27 Pytest + 24 Vitest) со 100% успешным прохождением."
    )

    doc.add_page_break()

    # =========================================================================
    # СПИСОК ИСПОЛЬЗОВАННОЙ ЛИТЕРАТУРЫ
    # =========================================================================
    add_header_paragraph(doc, "СПИСОК ИСПОЛЬЗОВАННОЙ ЛИТЕРАТУРЫ", level=1)
    bib_items = [
        "1. Гамма, Э. Приемы объектно-ориентированного проектирования. Паттерны проектирования / Э. Гамма, Р. Хелм, Р. Джонсон, Дж. Влиссидес. – СПб. : Питер, 2021. – 368 с.",
        "2. Лутц, М. Изучаем Python. Том 1 : пер. с англ. / М. Лутц. – 5-е изд. – СПб. : Диалектика, 2020. – 832 с.",
        "3. Мартин, Р. Чистая архитектура. Искусство разработки программного обеспечения / Р. Мартин. – СПб. : Питер, 2021. – 352 с.",
        "4. Фаулер, М. Рефакторинг кода на JavaScript: улучшение проекта существующего кода / М. Фаулер. – 2-е изд. – М. : Диалектика, 2020. – 464 с.",
        "5. Черников, А. В. Архитектура программных систем: учебное пособие / А. В. Черников. – Минск : БНТУ, 2022. – 184 с.",
        "6. Воюш, Н. В. Объектно-ориентированное программирование : учебно-методическое пособие / Н. В. Воюш, О. Э. Ошуковская. – Минск : БНТУ, 2023. – 142 с.",
        "7. ГОСТ 7.32-2017. Система стандартов по информации, библиотечному и издательскому делу. Отчет о научно-исследовательской работе. Структура и правила оформления. – Введ. 01.07.2018. – М. : Стандартинформ, 2017. – 32 с.",
        "8. ГОСТ 19.701-90. Единая система программной документации. Схемы алгоритмов, программ, данных и систем. Условные обозначения и правила выполнения. – М. : Изд-во стандартов, 1991. – 26 с.",
        "9. FastAPI: Modern, Fast (High-Performance) Web Framework for Python [Electronic resource]. – Mode of access: https://fastapi.tiangolo.com/. – Date of access: 01.11.2026.",
        "10. Pydantic: Data Validation Using Python Type Hints [Electronic resource]. – Mode of access: https://docs.pydantic.dev/. – Date of access: 01.11.2026.",
        "11. TypeScript Documentation: Typed JavaScript at Any Scale [Electronic resource]. – Mode of access: https://www.typescriptlang.org/docs/. – Date of access: 01.11.2026.",
        "12. Vite: Next Generation Frontend Tooling [Electronic resource]. – Mode of access: https://vite.dev/. – Date of access: 01.11.2026.",
        "13. IEEE 802.3 Standard for Ethernet: Cyclic Redundancy Check (CRC-32) Specification [Electronic resource]. – Mode of access: https://standards.ieee.org/. – Date of access: 05.11.2026.",
        "14. Pytest: Full-Featured Python Testing Framework [Electronic resource]. – Mode of access: https://docs.pytest.org/. – Date of access: 10.11.2026.",
        "15. Vitest: Next Generation Testing Framework [Electronic resource]. – Mode of access: https://vitest.dev/. – Date of access: 10.11.2026.",
        "16. W3C CSS Transforms Module Level 3: 3D Rendering Model [Electronic resource]. – Mode of access: https://www.w3.org/TR/css-transforms-3/. – Date of access: 12.11.2026.",
    ]
    for item in bib_items:
        p = add_body_paragraph(doc, item)
        p.paragraph_format.first_line_indent = Mm(0)
        p.paragraph_format.space_after = Pt(4)

    doc.add_page_break()

    # =========================================================================
    # ПРИЛОЖЕНИЕ А. ГРАФИЧЕСКАЯ ЧАСТЬ (ЛИСТЫ А.1 – А.6)
    # =========================================================================
    add_header_paragraph(doc, "ПРИЛОЖЕНИЕ А", level=1)
    add_header_paragraph(doc, "(обязательное)\nГрафическая часть проекта (листы формата А4)", level=2, use_heading_style=False).alignment = WD_ALIGN_PARAGRAPH.CENTER

    sheets = [
        ("Лист А.1 — Архитектурная структура и диаграмма компонентов системы", "diag_02_architecture.png",
         "Рисунок А.1 — Архитектурная схема программного комплекса «MEMORİA» (Nginx, FastAPI, Vite, Docker Volumes)"),
        ("Лист А.2 — Полная UML диаграмма классов доменной модели", "diag_01_uml_classes.png",
         "Рисунок А.2 — UML-диаграмма классов предметной области, фабрик, сериализаторов и одиночек"),
        ("Лист А.3 — Схема алгоритма кинематического демпфирования 3D-полки", "diag_03_shelf_algorithm.png",
         "Рисунок А.3 — Схема алгоритма Single-rAF анимационного цикла и перехода WAAPI (ГОСТ 19.701-90)"),
        ("Лист А.4 — Спецификация бинарного протокола .almn и верификация CRC32", "diag_04_binary_protocol.png",
         "Рисунок А.4 — Структура 11-байтового заголовка (>4sBHI), 16-байтовых записей страниц и 4-байтовой CRC32"),
        ("Лист А.5 — Диаграмма последовательности фиксации напоминания в шине событий", "diag_05_sequence.png",
         "Рисунок А.5 — Диаграмма последовательности взаимодействия компонентов при мутации данных"),
    ]
    for title, fname, cap in sheets:
        add_header_paragraph(doc, title, level=3, use_heading_style=False)
        add_figure(doc, os.path.join(DOCS_DIR, fname), cap, width_inches=6.3)
        doc.add_page_break()

    add_header_paragraph(doc, "Лист А.6 — Графический интерфейс пользователя (светлая и темная темы)", level=3, use_heading_style=False)
    add_figure(doc, os.path.join(DOCS_DIR, "ss_shelf_light.png"),
               "Рисунок А.6.1 — Главный экран 3D-полки «MEMORİA» (12 томов архивного сукна, светлая тема)", width_inches=5.8)
    add_figure(doc, os.path.join(DOCS_DIR, "ss_shelf_dark.png"),
               "Рисунок А.6.2 — Ночная архивная тема оформления 3D-полки «MEMORİA» (темная тема)", width_inches=5.8)

    doc.add_page_break()

    # =========================================================================
    # ПРИЛОЖЕНИЕ Б. КОД ПРОГРАММЫ
    # =========================================================================
    add_header_paragraph(doc, "ПРИЛОЖЕНИЕ Б", level=1)
    add_header_paragraph(doc, "(обязательное)\nКод программы (ключевые модули)", level=2, use_heading_style=False).alignment = WD_ALIGN_PARAGRAPH.CENTER

    p_b1 = add_body_paragraph(doc, "Б.1 Модуль двоичного сериализатора (backend/almanac_core_py/serialization/binary_serializer.py)")
    p_b1.paragraph_format.first_line_indent = Mm(0)
    p_b1.paragraph_format.keep_with_next = True
    add_code_block(
        doc,
        r"""MAGIC_BYTES: Final[bytes] = b"ALMN"
PROTOCOL_VERSION: Final[int] = 1
HEADER_STRUCT: Final[struct.Struct] = struct.Struct(">4sBHI")       # 11 bytes
RECORD_HEAD_STRUCT: Final[struct.Struct] = struct.Struct(">BBBBBBBBd")  # 16 bytes
UINT16_STRUCT: Final[struct.Struct] = struct.Struct(">H")
UINT32_STRUCT: Final[struct.Struct] = struct.Struct(">I")

class BinarySerializer(AbstractSerializer[bytes]):
    @staticmethod
    def compute_crc32(payload: bytes | bytearray | memoryview) -> int:
        return zlib.crc32(payload) & 0xFFFFFFFF

    def _encode(self, snapshot: AlmanacSnapshot) -> bytes:
        non_empty = [
            p for p in snapshot.pages
            if p.title.strip() or p.body.strip() or p.bookmark is not None
        ]
        buf = bytearray()
        buf.extend(HEADER_STRUCT.pack(MAGIC_BYTES, PROTOCOL_VERSION, snapshot.year, len(non_empty)))
        for page in non_empty:
            title_bytes = page.title.encode("utf-8")
            body_bytes = page.body.encode("utf-8")
            bm_label_bytes = (page.bookmark.label if page.bookmark else "").encode("utf-8")
            has_bookmark = page.bookmark is not None
            armed = bool(page.bookmark.armed) if page.bookmark else False
            prio_code = PRIORITY_TO_CODE.get(page.priority, 0)
            flags = (0x01 if has_bookmark else 0x00) | (0x02 if armed else 0x00) | ((prio_code & 0x03) << 2)
            r, g, b = (0, 0, 0)
            hour, minute = (255, 255)
            if page.bookmark is not None:
                bm = ReminderBookmark(entity_id="tmp", color_hex=page.bookmark.color_hex)
                r, g, b = bm.to_rgb_tuple()
                hour = page.bookmark.reminder_hour if page.bookmark.reminder_hour is not None else 255
                minute = page.bookmark.reminder_minute if page.bookmark.reminder_minute is not None else 255
            buf.extend(RECORD_HEAD_STRUCT.pack(
                page.month_index, page.page_number, flags, r, g, b, hour, minute, float(page.updated_at)
            ))
            buf.extend(UINT16_STRUCT.pack(len(title_bytes)))
            buf.extend(title_bytes)
            buf.extend(UINT32_STRUCT.pack(len(body_bytes)))
            buf.extend(body_bytes)
            buf.extend(UINT16_STRUCT.pack(len(bm_label_bytes)))
            buf.extend(bm_label_bytes)
        checksum = self.compute_crc32(buf)
        buf.extend(UINT32_STRUCT.pack(checksum))
        return bytes(buf)""",
    )

    p_b2 = add_body_paragraph(doc, "Б.2 Модуль лексической обработки текста (backend/almanac_core_py/regex/processor.py)")
    p_b2.paragraph_format.first_line_indent = Mm(0)
    p_b2.paragraph_format.keep_with_next = True
    add_code_block(
        doc,
        r"""_TAG_PATTERN = re.compile(r"(?<![#\w])#([a-zA-Z0-9_\u00C0-\u024F\u0400-\u04FF-]+)", re.UNICODE)
_TIME_PATTERN = re.compile(r"@([01]\d|2[0-3]):([0-5]\d)\b")
_PRIORITY_PATTERN = re.compile(r"!(high|med|low)\b", re.IGNORECASE)
_CHECKLIST_PATTERN = re.compile(r"^(\s*)\[([ xX])\]\s*(.*)$")
_URL_PATTERN = re.compile(r"https?://[^\s<>()\"']+", re.IGNORECASE)

class TextProcessor:
    @staticmethod
    def parse(text: str | None) -> ParsedNoteMetadata:
        source = text or ""
        tags = list(dict.fromkeys(m.group(1).lower() for m in _TAG_PATTERN.finditer(source)))
        times = [
            ParsedTimeMatch(raw=f"@{m.group(1)}:{m.group(2)}", hour=int(m.group(1)), minute=int(m.group(2)))
            for m in _TIME_PATTERN.finditer(source)
        ]
        priorities = [m.group(1).lower() for m in _PRIORITY_PATTERN.finditer(source)]
        urls = [m.group(0).rstrip(".,;:!?") for m in _URL_PATTERN.finditer(source)]
        checklists = [
            ParsedChecklistMatch(line_index=idx, checked=m.group(2).lower() == "x", text=m.group(3).strip())
            for idx, line in enumerate(source.split("\n"))
            if (m := _CHECKLIST_PATTERN.match(line))
        ]
        return ParsedNoteMetadata(
            tags=tags, times=times, priorities=priorities,
            highest_priority=max(priorities, key=_PRIORITY_RANK.__getitem__, default="none"),
            checklists=checklists, urls=urls,
            word_count=len(source.split()), char_count=len(source),
        )""",
    )

    p_b3 = add_body_paragraph(doc, "Б.3 Подсистема кольцевого журналирования (backend/almanac_core_py/logging/logger.py)")
    p_b3.paragraph_format.first_line_indent = Mm(0)
    p_b3.paragraph_format.keep_with_next = True
    add_code_block(
        doc,
        r"""class RotatingFileLogger:
    _instance: RotatingFileLogger | None = None
    _lock: Final[threading.Lock] = threading.Lock()

    def __init__(self, log_path: str | Path = "logs/folio12.log", max_bytes: int = 512_000, backup_count: int = 3) -> None:
        self._log_path = Path(log_path)
        self._log_path.parent.mkdir(parents=True, exist_ok=True)
        self._buffer: deque[LogEntry] = deque(maxlen=500)
        self._handler = RotatingFileHandler(self._log_path, maxBytes=max_bytes, backupCount=backup_count, encoding="utf-8")

    @classmethod
    def get_instance(cls, log_path: str | Path = "logs/folio12.log") -> RotatingFileLogger:
        with cls._lock:
            if cls._instance is None:
                cls._instance = cls(log_path=log_path)
            return cls._instance""",
    )

    doc.save(OUTPUT_DOCX)
    print(f"Successfully generated: {OUTPUT_DOCX}")


if __name__ == "__main__":
    build_report()
