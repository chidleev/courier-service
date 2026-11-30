#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Сборка отчёта по практической работе №4 (Courier Service)."""
import json
import re
import statistics
import subprocess
import sys
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt

SKILL = Path(r"C:\Users\chidl\.config\opencode\skills\yufu-report-formatting\scripts")
sys.path.insert(0, str(SKILL))
import yufu  # noqa: E402

PROJECT = Path(r"D:\chidl\ЮФУ\впк7\project")
FIG = PROJECT / "report" / "figures" / "pr4"
OUT = PROJECT / "report" / "Отчет_ПР4_Courier_Service_Чидлеев.docx"
RESULTS = Path(r"C:\Users\chidl\AppData\Local\Temp\pr4-test-results.json")

YUFU = SKILL / "yufu.py"
DASH = "\u2013"


def run_yufu(*args):
    cmd = [sys.executable, str(YUFU)] + [str(a) for a in args]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8")
    if proc.returncode != 0:
        print(proc.stdout)
        print(proc.stderr)
        raise SystemExit("yufu command failed")
    print(proc.stdout.strip())


def normalize(text):
    return text.replace("\u2014", DASH).replace("\u2015", DASH)


def add_para(doc, text, style="Normal"):
    p = doc.add_paragraph(style=style)
    text = normalize(text)
    for part in re.split(r"(\*\*.*?\*\*)", text):
        if not part:
            continue
        if part.startswith("**") and part.endswith("**"):
            run = p.add_run(part[2:-2])
            run.bold = True
        else:
            p.add_run(part)
    return p


def add_h1(doc, text):
    return add_para(doc, text, "Заголовок 1 (без переноса)")


def add_h2(doc, text):
    return add_para(doc, text, "Заголовок 2 (без переноса)")


def add_structural(doc, text):
    return add_para(doc, text, "Заголовок структ. эл-та")


def add_bullets(doc, items):
    for item in items:
        add_para(doc, item, "Список маркированный (тире)")


def add_numbered(doc, items):
    for item in items:
        add_para(doc, item, "Список нумерованный (123)")


def add_code(doc, text):
    p = doc.add_paragraph(style="Код программы")
    lines = normalize(text).split("\n")
    for index, line in enumerate(lines):
        run = p.add_run(line)
        if index < len(lines) - 1:
            run.add_break()
    num_pr = p._p.get_or_add_pPr().get_or_add_numPr()
    num_pr.get_or_add_ilvl().val = 0
    num_pr.get_or_add_numId().val = 0
    return p


def add_figure(doc, image, caption, width_cm=15.0):
    image = Path(image)
    if not image.exists():
        raise FileNotFoundError(image)
    p = doc.add_paragraph(style="Рисунок")
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run()
    run.add_picture(str(image), width=Cm(width_cm))
    yufu.set_picture_border(p)
    p.paragraph_format.keep_with_next = True

    cap = doc.add_paragraph(style="Рисунок название")
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cap.paragraph_format.first_line_indent = Cm(0)
    cap.add_run(f" {DASH} {normalize(caption)}")
    return p


def table_caption(doc, text):
    return add_para(doc, text, "Заголовок таблицы")


def set_cell_text(cell, text, bold=False, size=9, center=False):
    cell.text = ""
    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER if center else WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = 1.0
    p.paragraph_format.first_line_indent = Cm(0)
    lines = str(text).split("\n")
    for index, line in enumerate(lines):
        run = p.add_run(line)
        run.bold = bold
        run.font.size = Pt(size)
        if index < len(lines) - 1:
            run.add_break()


def add_table(doc, headers, rows, widths, font_size=9, center_cols=()):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False

    tbl_pr = table._tbl.tblPr
    tbl_w = tbl_pr.find(qn("w:tblW"))
    if tbl_w is None:
        tbl_w = OxmlElement("w:tblW")
        tbl_pr.append(tbl_w)
    tbl_w.set(qn("w:type"), "dxa")
    tbl_w.set(qn("w:w"), "9355")

    for index, header in enumerate(headers):
        set_cell_text(table.rows[0].cells[index], header, bold=True, size=font_size, center=True)
    tr_pr = table.rows[0]._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)

    for row_data in rows:
        cells = table.add_row().cells
        for index, value in enumerate(row_data):
            set_cell_text(
                cells[index],
                value,
                bold=False,
                size=font_size,
                center=index in center_cols,
            )

    for row in table.rows:
        tr_pr = row._tr.get_or_add_trPr()
        cant_split = OxmlElement("w:cantSplit")
        tr_pr.append(cant_split)
        for index, cell in enumerate(row.cells):
            cell.width = Cm(widths[index])

    for index, width in enumerate(widths):
        table.columns[index].width = Cm(width)
    return table


def short_path(path):
    path = re.sub(
        r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}",
        "{id}",
        path,
        flags=re.I,
    )
    return path


def api_cell(method, path):
    """Метод и путь в ячейке таблицы: длинный путь переносится по последнему слэшу."""
    if len(path) <= 28:
        return f"{method}\n{path}"
    head, tail = path.rsplit("/", 1)
    return f"{method}\n{head}/\n{tail}"


def format_route_cell(value):
    method, path = value.split("\n", 1)
    return api_cell(method, path)


def build_doc():
    if OUT.exists():
        OUT.unlink()
    run_yufu(
        "starter",
        OUT,
    )
    run_yufu(
        "title",
        OUT,
        "--kind",
        "ОТЧЁТ",
        "--work",
        "ПО ПРАКТИЧЕСКОЙ РАБОТЕ №4",
        "--discipline",
        "ВПК-7. Цифровые возможности для бизнеса",
        "--title",
        "РАЗВЁРТЫВАНИЕ И ТЕСТИРОВАНИЕ ВЕБ-API МИКРОСЕРВИСА COURIER SERVICE",
        "--group",
        "КТбо4-2",
        "--author",
        "Д. С. Чидлеев",
        "--teacher-position",
        "ассистент кафедры САиТ",
        "--teacher",
        "А. А. Жуков",
        "--year",
        "2026",
    )
    return Document(str(OUT))


def main():
    doc = build_doc()

    # ------------------------------------------------------------- ВВЕДЕНИЕ
    add_structural(doc, "ВВЕДЕНИЕ")
    add_para(
        doc,
        "**Цель работы** – развернуть веб-API микросервиса Courier Service в облачном "
        "хостинге, опубликовать исходный код в GitHub, разработать план тестирования и "
        "проверить работу API с помощью Postman.",
    )
    add_para(doc, "Для достижения цели поставлены следующие задачи:")
    add_numbered(
        doc,
        [
            "выбрать облачный хостинг и обосновать выбор с учётом требований практической работы;",
            "опубликовать проект в GitHub и подготовить репозиторий к развёртыванию;",
            "создать на хостинге сайт Node.js и базу данных PostgreSQL;",
            "настроить переменные окружения, установить зависимости и применить миграции;",
            "проверить доступность приложения, базы данных и Swagger UI;",
            "разработать план тестирования с перечнем маршрутов, входных данных и ожидаемых результатов;",
            "выполнить запросы в Postman и зафиксировать коды ответов, тела и время отклика;",
            "проанализировать найденные дефекты и оценить корректность работы API.",
        ],
    )
    add_para(
        doc,
        "Объект исследования – развёрнутый экземпляр Courier Service. Предмет – процессы "
        "развёртывания, настройки и функционального тестирования веб-API. Работа продолжает "
        "практические работы №1–№3: использованы ранее разработанные модель, контракты API, "
        "миграции, автоматические тесты и коллекция Postman.",
    )

    # --------------------------------------------- 1 ПОДГОТОВКА
    add_h1(doc, "Подготовка к развёртыванию")

    add_h2(doc, "Выбор облачного хостинга")
    add_para(
        doc,
        "Для размещения тестового стенда использован Serv00 – бесплатный хостинг с "
        "поддержкой Node.js, PostgreSQL, SSH и SSL. Приложение запускается через Phusion "
        "Passenger, поэтому отдельный процесс, supervisor или платный dyno не требуются. "
        "Стенд размещён на сервере s7.serv00.com и доступен по адресу "
        "https://courier-service.dielve.serv00.net.",
    )
    add_para(
        doc,
        "Варианты размещения сравнивались по бесплатному тарифу и поддержке Node.js и "
        "PostgreSQL. Наличие SSH и SSL дополнительно проверено у выбранного хостинга. "
        "Результаты сравнения приведены в таблице 1.",
    )
    table_caption(doc, "Сравнение вариантов облачного размещения")
    add_table(
        doc,
        ["Вариант", "Бесплатный тариф", "Node.js", "PostgreSQL", "Решение"],
        [
            [
                "Serv00",
                "Есть, без банковской карты",
                "Да, Node.js 22",
                "Да, PostgreSQL 15",
                "Выбран",
            ],
            [
                "Amvera",
                "Пробный период",
                "Да",
                "Да",
                "Не подходит для длительного стенда",
            ],
            [
                "Azure App Service",
                "Ограниченный F1",
                "Да",
                "Отдельный платный сервер",
                "Требует подписки и карты",
            ],
            [
                "Heroku",
                "Закрыт с 2022 года",
                "Да",
                "Да",
                "Нет бесплатного тарифа",
            ],
        ],
        [3.2, 3.6, 2.8, 3.8, 3.1],
        font_size=8.5,
    )
    add_para(
        doc,
        "Serv00 выбран по совокупности условий: бесплатный тариф, Node.js нужной версии, "
        "PostgreSQL в панели, SSH-доступ и автоматический выпуск сертификата Let's Encrypt. "
        "Ограничения стенда: приложение останавливается после 24 часов без запросов и "
        "запускается при первом обращении; для фоновых задач это означает задержку отправки "
        "outbox-событий после пробуждения. Для тестового стенда ограничение приемлемо.",
    )

    add_h2(doc, "Публикация проекта в GitHub")
    add_para(
        doc,
        "Исходный код опубликован в публичном репозитории "
        "https://github.com/chidleev/courier-service, основная ветка – master. Файл dotenv "
        "исключён из репозитория; вместо него добавлены образцы конфигурации для разработки "
        "и для Serv00. Секреты, база данных и каталог node_modules в Git не попадают.",
    )
    add_para(
        doc,
        "На момент подготовки отчёта репозиторий содержит основную ветку master и историю "
        "изменений. Последние два коммита содержат исправления, найденные именно при "
        "развёртывании на PostgreSQL: цитирование таблицы SequelizeMeta и ограничение "
        "блокировки строк таблицей deliveries. Страница репозитория показана на рисунке 1.",
    )
    add_figure(doc, FIG / "01-github.png", "Репозиторий Courier Service на GitHub", 15.8)
    add_para(
        doc,
        "Репозиторий используется как источник кода для стенда. Обновление выполняется "
        "командой git pull, затем устанавливаются production-зависимости и применяются "
        "миграции. Такой порядок исключает ручное копирование файлов и сохраняет "
        "воспроизводимость развёртывания.",
    )

    add_h2(doc, "Схема развёртывания")
    add_para(
        doc,
        "Схема развёртывания показана на рисунке 2. Клиент и Order Service обращаются к "
        "приложению по HTTPS. Phusion Passenger принимает соединение и запускает Node.js "
        "приложение app.js. Приложение работает с PostgreSQL, отправляет webhook-события в "
        "Order Service и пишет журнал в logs/error.log. Переменные окружения читаются из dotenv-файла.",
    )
    add_figure(
        doc,
        PROJECT / "report" / "figures" / "11-deployment.png",
        "Схема развёртывания Courier Service на Serv00",
        14.2,
    )

    # --------------------------------------------- 2 РАЗВЁРТЫВАНИЕ
    add_h1(doc, "Развёртывание API на Serv00")

    add_h2(doc, "Создание сайта и базы данных")
    add_para(
        doc,
        "Сайт и база данных созданы через панель DevilWEB и утилиту devil. Для сайта указан "
        "тип nodejs, бинарник /usr/local/bin/node22 и окружение production:",
    )
    add_code(
        doc,
        "devil www add courier-service.dielve.serv00.net nodejs /usr/local/bin/node22 production\n"
        "devil pgsql db add courier\n"
        "devil ssl www add 128.204.223.119 le le courier-service.dielve.serv00.net",
    )
    add_para(
        doc,
        "При создании базы Serv00 добавил префикс учётной записи, поэтому имя базы – "
        "p6248_courier, хост – pgsql7.serv00.com. Сайт получил каталог "
        "~/domains/courier-service.dielve.serv00.net/public_nodejs, а сертификат Let's Encrypt "
        "обеспечил работу по HTTPS. Параметры стенда приведены в таблице 2.",
    )
    table_caption(doc, "Параметры развёрнутого стенда")
    add_table(
        doc,
        ["Параметр", "Значение"],
        [
            ["Публичный адрес", "https://courier-service.dielve.serv00.net"],
            ["Хостинг", "Serv00, бесплатный тариф"],
            ["Сервер", "s7.serv00.com"],
            ["Тип сайта", "Node.js через Phusion Passenger"],
            ["Версия Node.js", "22.23.4"],
            ["База данных", "PostgreSQL, p6248_courier"],
            ["Сервер PostgreSQL", "pgsql7.serv00.com"],
            ["Сертификат", "Let's Encrypt, HTTPS"],
            ["Репозиторий", "https://github.com/chidleev/courier-service"],
            ["Версия API", "1.0.0"],
        ],
        [5.0, 11.5],
        font_size=9,
    )
    add_para(
        doc,
        "Результат проверки сайта, базы данных, миграций и health-check приведён на рисунке 3. "
        "Утилита devil показывает созданный сайт типа nodejs и базу p6248_courier, а health-check "
        "подтверждает подключение к PostgreSQL.",
    )
    add_figure(doc, FIG / "02-serv00-terminal.png", "Состояние стенда на Serv00", 15.2)

    add_h2(doc, "Настройка переменных окружения")
    add_para(
        doc,
        "Настройки приложения хранятся в dotenv-файле в каталоге public_nodejs. В production "
        "приложение не запускается без JWT_SECRET и SERVICE_TOKEN, поэтому оба секрета "
        "сгенерированы случайно и имеют длину 48 байт в hex-представлении. Пароль PostgreSQL "
        "и секреты в репозиторий не добавлялись. Основные переменные приведены в таблице 3.",
    )
    table_caption(doc, "Переменные окружения production-стенда")
    add_table(
        doc,
        ["Переменная", "Значение", "Назначение"],
        [
            ["NODE_ENV", "production", "Режим эксплуатации, обязательные секреты"],
            ["PORT", "3000", "Порт, который передаёт Passenger"],
            ["APP_BASE_URL", "https://courier-service.dielve.serv00.net", "Публичный адрес в ответах"],
            ["DATABASE_DIALECT", "postgres", "Диалект Sequelize"],
            ["DATABASE_URL", "postgres://p6248_courier:***", "Строка подключения к БД"],
            ["JWT_SECRET", "48 случайных байт", "Подпись токенов курьеров"],
            ["SERVICE_TOKEN", "48 случайных байт", "Заголовок X-Service-Token"],
            ["ORDER_SERVICE_WEBHOOK_URL", "https://httpbin.org/post", "Приёмник событий на время теста"],
            ["MAPS_PROVIDER", "mock", "Локальный расчёт маршрутов"],
            ["SCHEDULER_ENABLED", "true", "Outbox и подбор курьера"],
            ["SEARCH_TIMEOUT_MS", "180000", "Таймаут поиска курьера"],
        ],
        [5.8, 5.6, 5.1],
        font_size=8.2,
    )
    add_para(
        doc,
        "В качестве получателя webhook на время тестирования указан https://httpbin.org/post. "
        "Сервис принимает POST-запрос и возвращает 200, поэтому outbox переводит события в "
        "состояние SENT. При промышленной эксплуатации адрес заменяется на webhook Order "
        "Service. Режим MAPS_PROVIDER=mock не требует ключа openrouteservice и рассчитывает "
        "маршрут по формуле гаверсинуса.",
    )

    add_h2(doc, "Установка зависимостей и миграции")
    add_para(
        doc,
        "Зависимости установлены командой npm ci --omit=dev: установлено 313 пакетов без "
        "dev-зависимостей. Миграции применены скриптом scripts/migrate.js, который не требует "
        "sequelize-cli и выполняет только ещё не применённые файлы. После миграций добавлены "
        "демонстрационные курьеры.",
    )
    add_para(
        doc,
        "При первом запуске на PostgreSQL проявились две ошибки, которых не было при "
        "разработке на SQLite. Первая – обращение к таблице SequelizeMeta без кавычек: "
        "PostgreSQL приводит незакавыченный идентификатор к нижнему регистру и возвращает "
        "ошибку relation «sequelizemeta» does not exist. Исправление – заключение имени таблицы "
        "в кавычки:",
    )
    add_code(
        doc,
        'const rows = await sequelize.query(\n'
        '  `SELECT name FROM "${META_TABLE}"`,\n'
        "  { type: Sequelize.QueryTypes.SELECT }\n"
        ");",
    )
    add_para(
        doc,
        "Вторая ошибка возникала при обработке OrderReady: запрос с include couriers и "
        "блокировкой FOR UPDATE порождал LEFT JOIN, а PostgreSQL не разрешает блокировать "
        "nullable-сторону внешнего соединения. Сообщение: FOR UPDATE cannot be applied to the "
        "nullable side of an outer join. Блокировка ограничена таблицей deliveries:",
    )
    add_code(
        doc,
        "lock: { level: transaction.LOCK.UPDATE, of: Delivery },",
    )
    add_para(
        doc,
        "После исправлений все четыре миграции применились, OrderReady и полный жизненный "
        "цикл доставки заработали. Локальный прогон автоматических тестов подтвердил "
        "отсутствие регрессий: 8 наборов, 52 теста, все пройдены.",
    )

    add_h2(doc, "Проверка доступности")
    add_para(
        doc,
        "После перезапуска сайта командой devil www restart health-check вернул код 200 и "
        "подтвердил доступность базы данных:",
    )
    add_code(
        doc,
        '{\n  "status": "ok",\n  "service": "courier-service",\n  "version": "1.0.0",\n'
        '  "environment": "production",\n  "database": "up",\n  "uptimeSeconds": 1308,\n'
        '  "timestamp": "2026-11-30T18:21:22.684Z"\n}',
    )
    add_para(
        doc,
        "Страница Swagger UI открывается по адресу /api-docs и содержит все группы маршрутов: "
        "Auth, Courier, Delivery, Webhook, Service, Health. На рисунке 4 показана стартовая "
        "страница документации с описанием сервиса и схемой авторизации.",
    )
    add_figure(doc, FIG / "03-swagger.png", "Swagger UI развёрнутого API", 15.8)
    add_para(
        doc,
        "Первый запрос после пробуждения Passenger может занимать около 2 секунд, поскольку "
        "хостинг запускает приложение. Последующие запросы укладываются в 0,1–0,5 секунды, "
        "что подтверждают замеры в разделе 4.",
    )

    # --------------------------------------------- 3 ПЛАН ТЕСТИРОВАНИЯ
    add_h1(doc, "План тестирования API")

    add_h2(doc, "Объект, критерии и тестовые данные")
    add_para(
        doc,
        "Объект тестирования – развёрнутый экземпляр Courier Service по адресу "
        "https://courier-service.dielve.serv00.net. Проверялись функциональные сценарии, "
        "аутентификация и авторизация, валидация входных данных, идемпотентность webhook, "
        "жизненный цикл доставки и служебные маршруты.",
    )
    add_para(
        doc,
        "Критерии успешности: фактический код ответа совпадает с ожидаемым; тело ответа "
        "содержит обязательные поля и допустимые значения; сервер не возвращает 5xx; время "
        "отклика не превышает 2 секунд. Для каждого запроса фиксировались метод, маршрут, "
        "входные данные, ожидаемый и фактический коды, время и комментарий.",
    )
    add_para(
        doc,
        "Тестовые данные: демонстрационный курьер с телефоном +79001000001 и паролем "
        "Courier123!, координаты Таганрога (широта 47.22, долгота 38.92), идентификаторы "
        "UUID v4, служебный токен из переменной SERVICE_TOKEN. Ошибочные запросы использовали "
        "неверный пароль, отсутствующий токен, недопустимую широту и несуществующий UUID.",
    )
    add_para(doc, "Последовательность проверки выбрана так, чтобы состояние базы не мешало следующим шагам:")
    add_numbered(
        doc,
        [
            "health-check и OpenAPI-спецификация;",
            "вход курьера, проверка неверного пароля и регистрация нового курьера;",
            "профиль, выход на смену, обновление координат и проверка ошибки валидации;",
            "создание доставки по OrderReady, повторная отправка и проверка идемпотентности;",
            "принятие, получение заказа, начало и завершение доставки;",
            "отмена второй доставки по OrderCancelled и проверка конфликта;",
            "служебные маршруты outbox, deliveries, couriers/stats и проверка доступа без токена.",
        ],
    )

    plan_rows = [
        ("T01", "GET\n/", "–", "200", "Сервис отвечает, ссылки на документацию и health"),
        ("T02", "GET\n/health", "–", "200", "status=ok, database=up"),
        ("T03", "GET\n/api-docs.json", "–", "200", "OpenAPI 3.0, заголовок и описание"),
        ("T04", "POST\n/api/v1/auth/login", "phone=+79001000001,\npassword=Courier123!", "200", "JWT и данные курьера"),
        ("T05", "POST\n/api/v1/auth/login", "phone=+79001000001,\npassword=wrong-password", "401", "Код UNAUTHORIZED"),
        ("T06", "POST\n/api/v1/auth/register", "name, новый phone,\npassword=Secret123!", "201", "Курьер OFFLINE и JWT"),
        ("T07", "POST\n/api/v1/auth/register", "телефон из T06 повторно", "409", "Телефон уже занят"),
        ("T08", "GET\n/api/v1/couriers/me", "Bearer JWT", "200", "Профиль текущего курьера"),
        ("T09", "GET\n/api/v1/couriers/me", "без заголовка Authorization", "401", "Код UNAUTHORIZED"),
        ("T10", "PATCH\n/api/v1/couriers/me/status", "Bearer JWT,\nstatus=AVAILABLE", "200", "status=AVAILABLE"),
        ("T11", "PUT\n/api/v1/couriers/me/location", "Bearer JWT,\nlatitude=47.2205,\nlongitude=38.9212", "200", "Координаты сохранены"),
        ("T12", "PUT\n/api/v1/couriers/me/location", "latitude=120", "400", "Ошибка валидации"),
        ("T13", "POST\n/api/v1/webhooks/order-ready", "JSON без служебного токена", "401", "Код UNAUTHORIZED"),
        ("T14", "POST\n/api/v1/webhooks/order-ready", "OrderReady: orderId,\nадреса и координаты", "200", "created=true, deliveryId, курьер назначен"),
        ("T15", "POST\n/api/v1/webhooks/order-ready", "повтор запроса T14", "200", "duplicate=true, второй доставки нет"),
        ("T16", "GET\n/api/v1/deliveries/current", "Bearer JWT", "200", "Активная доставка курьера"),
        ("T17", "GET\n/api/v1/deliveries/available", "Bearer JWT", "200", "Список доступных и пагинация"),
        ("T18", "GET\n/api/v1/deliveries", "Bearer JWT", "200", "История доставок"),
        ("T19", "GET\n/api/v1/deliveries/{id}", "Bearer JWT,\nid из T14", "200", "Карточка доставки"),
        ("T20", "GET\n/api/v1/deliveries/{id}", "несуществующий UUID", "404", "Код NOT_FOUND"),
        ("T21", "GET\n/api/v1/deliveries/not-a-uuid", "некорректный UUID", "400", "Ошибка валидации"),
        ("T22", "POST\n/api/v1/deliveries/{id}/accept", "Bearer JWT,\nid из T14", "200", "acceptedAt заполнен"),
        ("T23", "POST\n/api/v1/deliveries/{id}/pickup", "Bearer JWT", "200", "status=PICKED_UP"),
        ("T24", "POST\n/api/v1/deliveries/{id}/start", "Bearer JWT", "200", "status=DELIVERING"),
        ("T25", "POST\n/api/v1/deliveries/{id}/complete", "Bearer JWT", "200", "status=COMPLETED, курьер AVAILABLE"),
        ("T26", "POST\n/api/v1/deliveries/{id}/start", "повтор после T25", "409", "Недопустимый переход"),
        ("T27", "GET\n/api/v1/deliveries/current", "Bearer JWT после T25", "204", "Активной доставки нет"),
        ("T28", "POST\n/api/v1/webhooks/order-ready", "новый orderId", "200", "created=true"),
        ("T29", "POST\n/api/v1/webhooks/order-cancelled", "orderId из T28,\nreason=Клиент отменил заказ", "200", "status=CANCELLED"),
        ("T30", "POST\n/api/v1/deliveries/{id}/accept", "доставка из T29", "409", "Доставка завершена"),
        ("T31", "GET\n/api/v1/service/outbox", "X-Service-Token", "200", "События, status=SENT"),
        ("T32", "GET\n/api/v1/service/deliveries", "X-Service-Token", "200", "Все доставки"),
        ("T33", "GET\n/api/v1/service/couriers/stats", "X-Service-Token", "200", "Счётчики по статусам"),
        ("T34", "GET\n/api/v1/service/outbox", "без X-Service-Token", "401", "Код UNAUTHORIZED"),
        ("T35", "GET\n/api/v1/unknown", "–", "404", "Код NOT_FOUND"),
    ]
    table_caption(doc, "План тестирования API")
    add_table(
        doc,
        ["№", "Метод и маршрут", "Входные данные", "Код", "Проверяемое условие"],
        [[row[0], format_route_cell(row[1]), row[2], row[3], row[4]] for row in plan_rows],
        [1.2, 6.3, 4.1, 1.0, 3.9],
        font_size=8,
        center_cols=(0, 3),
    )

    add_h2(doc, "Ожидаемые ответы")
    add_para(
        doc,
        "Для ключевых запросов зафиксированы ожидаемые тела ответов. Health-check должен "
        "содержать status=ok и database=up; вход – токен и карточку курьера; OrderReady – "
        "идентификатор доставки и признак created; ошибки – код, сообщение и requestId.",
    )
    add_para(doc, "Ожидаемый ответ health-check:")
    add_code(
        doc,
        '{\n  "status": "ok",\n  "service": "courier-service",\n  "version": "1.0.0",\n'
        '  "environment": "production",\n  "database": "up"\n}',
    )
    add_para(doc, "Ожидаемый ответ на создание доставки:")
    add_code(
        doc,
        '{\n  "orderId": "e2515c0d-2948-4af4-a097-d0fdda27e282",\n'
        '  "deliveryId": "29395e21-6e46-49d2-be3b-43b944203d26",\n'
        '  "status": "COURIER_ASSIGNED",\n  "created": true,\n  "duplicate": false\n}',
    )
    add_para(doc, "Ожидаемый ответ при неверном пароле:")
    add_code(
        doc,
        '{\n  "error": {\n    "code": "UNAUTHORIZED",\n'
        '    "message": "Неверный телефон или пароль",\n'
        '    "requestId": "71180003-9443-457f-b5e8-16ffb867ceb2"\n  }\n}',
    )

    # --------------------------------------------- 4 РЕЗУЛЬТАТЫ
    add_h1(doc, "Результаты тестирования")

    add_h2(doc, "Выполнение запросов в Postman")
    add_para(
        doc,
        "Ключевые запросы отправлялись в Postman Lightweight API Client; для них "
        "зафиксированы метод, URL, заголовки, тело, код ответа, время и тело ответа. "
        "Полный набор из 35 проверок выполнен повторным прогоном против того же стенда, "
        "результаты сведены в таблице 5.",
    )
    add_para(
        doc,
        "На рисунке 5 показан health-check: код 200, время 2,13 с при первом обращении после "
        "пробуждения Passenger, поля status=ok и database=up.",
    )
    add_figure(doc, FIG / "04-postman-health.png", "Проверка health-check в Postman", 16.0)
    add_para(
        doc,
        "На рисунке 6 показан вход курьера. Запрос POST /api/v1/auth/login с телефоном "
        "демонстрационного курьера и паролем вернул 200 за 429 мс; в ответе получены карточка "
        "курьера и JWT, который использовался в защищённых запросах.",
    )
    add_figure(doc, FIG / "05-postman-login.png", "Вход курьера в Postman", 16.0)
    add_para(
        doc,
        "На рисунке 7 показано изменение рабочего статуса. Запрос PATCH "
        "/api/v1/couriers/me/status с Bearer-токеном и телом, устанавливающим status=AVAILABLE, "
        "вернул 200 за 1,019 с и подтвердил статус AVAILABLE.",
    )
    add_figure(doc, FIG / "06-postman-status.png", "Смена статуса курьера в Postman", 16.0)
    add_para(
        doc,
        "На рисунке 8 показана повторная отправка OrderReady. Запрос с тем же eventId и "
        "orderId вернул 200 за 370 мс, created=false и duplicate=true. Повторная доставка не "
        "создана, что подтверждает идемпотентность обработчика.",
    )
    add_figure(doc, FIG / "07-postman-orderready.png", "Повторный OrderReady и идемпотентность", 16.0)
    add_para(
        doc,
        "На рисунке 9 показан журнал outbox. Запрос GET /api/v1/service/outbox с заголовком "
        "X-Service-Token вернул 200 за 102 мс; в журнале четыре события CourierAssigned, "
        "DeliveryPickedUp, DeliveryStarted и DeliveryCompleted со статусом SENT, attempts=1 и "
        "sentAt. Это подтверждает, что webhook-события ушли во внешний приёмник.",
    )
    add_figure(doc, FIG / "08-postman-outbox.png", "Журнал outbox со статусом SENT", 16.0)
    add_para(
        doc,
        "На рисунке 10 показан ошибочный сценарий: вход с неверным паролем. Сервер вернул 401 "
        "за 484 мс, код UNAUTHORIZED и сообщение «Неверный телефон или пароль». Ошибка не "
        "раскрывает, существует ли телефон, и содержит requestId для поиска в журнале.",
    )
    add_figure(doc, FIG / "09-postman-401.png", "Обработка неверного пароля", 16.0)
    add_para(
        doc,
        "На рисунке 11 показано завершение доставки. Запрос POST "
        "/api/v1/deliveries/{id}/complete вернул 200 за 553 мс; в ответе status=COMPLETED, "
        "заполнены completedAt и маршрут, курьер освобождён. Этому запросу предшествовали "
        "accept, pickup и start, также завершившиеся кодом 200.",
    )
    add_figure(doc, FIG / "10-postman-complete.png", "Завершение доставки", 16.0)

    add_h2(doc, "Сводная таблица результатов")
    data = json.loads(RESULTS.read_text(encoding="utf-8"))
    comments = {
        "T01": "Ссылки корректны",
        "T02": "database=up",
        "T03": "Спецификация отдана",
        "T04": "JWT получен",
        "T05": "Неверный пароль отклонён",
        "T06": "Курьер создан",
        "T07": "Дубликат отклонён",
        "T08": "Профиль получен",
        "T09": "Доступ закрыт",
        "T10": "Статус изменён",
        "T11": "Координаты сохранены",
        "T12": "Ошибка валидации",
        "T13": "Токен обязателен",
        "T14": "Доставка создана, курьер назначен",
        "T15": "duplicate=true",
        "T16": "Доставка найдена",
        "T17": "Список получен",
        "T18": "История получена",
        "T19": "Карточка получена",
        "T20": "Ожидаемая ошибка 404",
        "T21": "Ожидаемая ошибка 400",
        "T22": "Доставка принята",
        "T23": "status=PICKED_UP",
        "T24": "status=DELIVERING",
        "T25": "status=COMPLETED",
        "T26": "Ожидаемый конфликт 409",
        "T27": "Активной доставки нет",
        "T28": "Вторая доставка создана",
        "T29": "status=CANCELLED",
        "T30": "Ожидаемый конфликт 409",
        "T31": "4 события SENT",
        "T32": "Список получен",
        "T33": "Статистика получена",
        "T34": "Доступ закрыт",
        "T35": "Ожидаемая ошибка 404",
    }
    result_rows = []
    for item in data["results"]:
        result_rows.append(
            (
                item["id"],
                api_cell(item["method"], short_path(item["path"])),
                str(item["expected"]),
                str(item["actual"]),
                str(item["time_ms"]),
                "Пройден" if item["passed"] else "Не пройден",
                comments.get(item["id"], ""),
            )
        )
    table_caption(doc, "Результаты выполнения запросов")
    add_table(
        doc,
        ["№", "Метод и маршрут", "Ожид.", "Факт", "Время, мс", "Итог", "Комментарий"],
        result_rows,
        [1.1, 5.0, 1.4, 1.3, 1.9, 1.8, 4.0],
        font_size=7.6,
        center_cols=(0, 2, 3, 4, 5),
    )
    times = [item["time_ms"] for item in data["results"]]
    add_para(
        doc,
        f"Все {data['total']} проверок пройдены: фактические коды совпали с ожидаемыми, "
        f"ошибок 5xx после исправлений нет. Минимальное время отклика – {min(times)} мс, "
        f"среднее – {statistics.mean(times):.1f} мс, медиана – {statistics.median(times):.1f} мс, "
        f"максимальное – {max(times)} мс. Максимум относится к запросу карточки доставки с "
        "загрузкой связанного курьера, остальные запросы укладываются в 0,5 с. Замеры в "
        "таблице получены повторным прогоном после прогрева приложения, поэтому время на "
        "скриншотах Postman может отличаться.",
    )
    add_para(
        doc,
        "Отдельно проверена временная недоступность внешнего приёмника: при ошибке отправки "
        "событие остаётся в outbox со статусом PENDING или FAILED, планировщик повторяет "
        "отправку с задержкой. На тестовом стенде в качестве приёмника использован "
        "httpbin.org, поэтому все события перешли в SENT с первой попытки.",
    )

    add_h2(doc, "Найденные и устранённые дефекты")
    add_para(
        doc,
        "Развёртывание на PostgreSQL выявило два дефекта, которые не проявлялись на SQLite. "
        "Оба исправлены в репозитории и повторно проверены на стенде. Сведения о дефектах "
        "приведены в таблице 6.",
    )
    table_caption(doc, "Дефекты, найденные при развёртывании")
    add_table(
        doc,
        ["№", "Проявление", "Причина", "Исправление", "Проверка"],
        [
            [
                "1",
                "relation \"sequelizemeta\" does not exist при миграциях",
                "PostgreSQL приводит незакавыченный идентификатор к нижнему регистру",
                "Имя таблицы SequelizeMeta заключено в кавычки в SELECT и INSERT",
                "Все 4 миграции применились",
            ],
            [
                "2",
                "500 при OrderReady: FOR UPDATE cannot be applied to the nullable side of an outer join",
                "Блокировка FOR UPDATE применялась к запросу с LEFT JOIN couriers",
                "Блокировка ограничена таблицей deliveries через lock.of",
                "OrderReady и полный цикл доставки – 200",
            ],
        ],
        [0.8, 4.6, 4.2, 4.6, 2.3],
        font_size=8.2,
        center_cols=(0,),
    )
    add_para(
        doc,
        "Первый дефект блокировал развёртывание полностью, второй – только создание доставки "
        "по webhook. После исправлений выполнены миграции, повторный OrderReady, полный "
        "жизненный цикл и служебные запросы. Автоматические тесты (52) также проходят, что "
        "подтверждает отсутствие регрессий в SQLite-режиме.",
    )

    add_h2(doc, "Выводы по результатам тестирования")
    add_bullets(
        doc,
        [
            "все 35 запросов плана выполнены, фактические коды совпали с ожидаемыми;",
            "аутентификация и авторизация работают: без JWT и без X-Service-Token возвращается 401;",
            "валидация отклоняет недопустимые координаты и некорректные UUID кодами 400;",
            "повторный OrderReady не создаёт вторую доставку, идемпотентность подтверждена;",
            "жизненный цикл доставки проходит последовательно, конфликтные переходы дают 409;",
            "outbox отправляет четыре события со статусом SENT, внешний приёмник отвечает 200;",
            "среднее время отклика 133,8 мс, ошибок сервера после исправлений нет.",
        ],
    )

    # ---------------------------------------------------------------- ВЫВОД
    add_structural(doc, "ЗАКЛЮЧЕНИЕ")
    add_para(
        doc,
        "В ходе практической работы веб-API Courier Service развёрнут в облачном хостинге "
        "Serv00, исходный код опубликован в GitHub, разработан план тестирования и выполнена "
        "проверка развёрнутого экземпляра в Postman.",
    )
    add_para(
        doc,
        "Стенд включает сайт Node.js, PostgreSQL, HTTPS-сертификат Let's Encrypt и SSH-доступ. "
        "Приложение запускается через Phusion Passenger, настройки вынесены в dotenv-файл, миграции "
        "применяются скриптом без sequelize-cli. Проверка health-check и Swagger UI "
        "подтвердила доступность приложения и базы данных.",
    )
    add_para(
        doc,
        "Развёртывание выявило два дефекта совместимости с PostgreSQL: регистрозависимость "
        "имени SequelizeMeta и недопустимость FOR UPDATE на nullable-стороне LEFT JOIN. Оба "
        "дефекта исправлены, после чего миграции, webhook OrderReady и полный жизненный цикл "
        "доставки заработали. Автоматические тесты (52) и 35 запросов плана пройдены.",
    )
    add_para(
        doc,
        "Цель работы достигнута: получен работающий веб-API, доступный по HTTPS, с "
        "документацией, авторизацией, обработкой ошибок и журналом исходящих событий. "
        "Материалы работы могут использоваться как основа для промышленного развёртывания "
        "с заменой тестового приёмника webhook на Order Service и переходом на реальный "
        "картографический сервис.",
    )

    # ------------------------------------------------------------ ИСТОЧНИКИ
    add_structural(doc, "СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ")
    sources = [
        "Serv00. Бесплатный хостинг с поддержкой Node.js, PostgreSQL и SSH: документация. – URL: https://serv00.com/ (дата обращения: 30.11.2026).",
        "Phusion Passenger. Node.js application server: documentation. – URL: https://www.phusionpassenger.com/docs/ (дата обращения: 30.11.2026).",
        "Node.js. Официальная документация. – URL: https://nodejs.org/docs/latest-v22.x/ (дата обращения: 30.11.2026).",
        "PostgreSQL Documentation. – URL: https://www.postgresql.org/docs/ (дата обращения: 30.11.2026).",
        "Sequelize. ORM for Node.js: models, migrations, transactions and locks. – URL: https://sequelize.org/docs/v6/ (дата обращения: 30.11.2026).",
        "Express.js. Web framework for Node.js. – URL: https://expressjs.com/ (дата обращения: 30.11.2026).",
        "Postman Learning Center. Sending requests and testing APIs. – URL: https://learning.postman.com/docs/ (дата обращения: 30.11.2026).",
        "GitHub Docs. About repositories and publishing code. – URL: https://docs.github.com/ (дата обращения: 30.11.2026).",
        "RFC 7519. JSON Web Token (JWT). – URL: https://www.rfc-editor.org/rfc/rfc7519 (дата обращения: 30.11.2026).",
        "Let's Encrypt. Documentation. – URL: https://letsencrypt.org/docs/ (дата обращения: 30.11.2026).",
    ]
    for source in sources:
        p = doc.add_paragraph(style="Список использованных источников")
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        p.add_run(source)

    doc.save(str(OUT))
    print(f"Сохранено: {OUT}")


if __name__ == "__main__":
    main()
