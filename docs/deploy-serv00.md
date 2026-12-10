# Развёртывание Courier Service на Serv00

Инструкция проверена на схеме Serv00: **Node.js через Phusion Passenger**,
**PostgreSQL** в панели хостинга, обновление кода из GitHub по SSH.

> Важно: на Serv00 Node.js-приложение запускается не как отдельный процесс на порту,
> а через Phusion Passenger. Каталог приложения – `~/domains/DOMAIN/public_nodejs`,
> точка входа – `app.js`, а Passenger сам подставляет сокет в `process.env.PORT`.
> Поэтому в коде используется `app.listen(process.env.PORT)`.

## 1. Подготовка аккаунта

1. Зарегистрируйтесь на <https://serv00.com> и войдите в панель **DevilWEB**.
2. Узнайте номер сервера: `s0.serv00.com`, `s1.serv00.com` и т. д. Он нужен для хоста PostgreSQL.
3. Создайте сайт: **WWW websites → Add website**.
   - Domain: `ваш-логин.serv00.net` или собственный домен;
   - Website type: **nodejs**;
   - Technology: **Node.js**.
4. После создания появится каталог `~/domains/DOMAIN/public_nodejs`.

## 2. Настройка Node.js по SSH

```bash
ssh логин@ssh.serv00.com

mkdir -p ~/.npm-global
npm config set prefix '~/.npm-global'
echo 'export PATH=~/.npm-global/bin:~/bin:$PATH' >> ~/.bash_profile
source ~/.bash_profile

# Явно выбрать версию Node.js (на Serv00 доступны node16 … node26)
mkdir -p ~/bin
ln -fs /usr/local/bin/node22 ~/bin/node
ln -fs /usr/local/bin/npm22 ~/bin/npm
source ~/.bash_profile

node --version   # v22.x
```

## 3. Размещение кода

```bash
cd ~/domains/DOMAIN/public_nodejs

# Удалить демонстрационный index.html, который создаёт панель
rm -f public/index.html

# Клонировать репозиторий в текущий каталог
git clone https://github.com/ПОЛЬЗОВАТЕЛЬ/courier-service.git .
```

Если каталог `public_nodejs` уже содержит файлы, клонируйте во временный каталог и скопируйте:

```bash
git clone https://github.com/ПОЛЬЗОВАТЕЛЬ/courier-service.git ~/courier-service-src
cp -R ~/courier-service-src/. ~/domains/DOMAIN/public_nodejs/
rm -rf ~/courier-service-src
```

## 4. База данных PostgreSQL

Через панель: **PostgreSQL → + Add database**. Имя базы и логин совпадают.
Пароль задаётся при создании.

Или через SSH:

```bash
devil pgsql db add courier_db     # будет предложено задать пароль
devil pgsql list                  # проверить список баз и пользователей
```

Строка подключения:

```text
postgres://ИМЯ_БАЗЫ:ПАРОЛЬ@pgsqlX.serv00.com:5432/ИМЯ_БАЗЫ
```

`X` – номер сервера: `s0` → `pgsql0.serv00.com`, `s1` → `pgsql1.serv00.com`.

## 5. Переменные окружения

```bash
cd ~/domains/DOMAIN/public_nodejs
cp .env.serv00.example .env
nano .env
```

Обязательно заполнить:

```ini
NODE_ENV=production
APP_BASE_URL=https://ваш-домен.serv00.net
DATABASE_DIALECT=postgres
DATABASE_URL=postgres://courier_db:ПАРОЛЬ@pgsql3.serv00.com:5432/courier_db
JWT_SECRET=<48 случайных байт в hex>
SERVICE_TOKEN=<48 случайных байт в hex>
ORDER_SERVICE_WEBHOOK_URL=https://order-service.mumladze-a13.serv00.net/api/webhooks/courier
MAPS_PROVIDER=mock
```

Секреты можно сгенерировать локально:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

> В production приложение не стартует, если `JWT_SECRET` или `SERVICE_TOKEN` не заданы.

## 6. Установка зависимостей и миграции

```bash
cd ~/domains/DOMAIN/public_nodejs
npm ci --omit=dev
npm run db:migrate:prod
```

`db:migrate:prod` использует `scripts/migrate.js`: он не требует `sequelize-cli`
и применяет только ещё не выполненные миграции (учёт в таблице `SequelizeMeta`).

Демонстрационные курьеры (по желанию, только для тестового стенда):

```bash
npm run db:seed
```

Сид требует `sequelize-cli` из dev-зависимостей. Если он не установлен:

```bash
npm ci                    # с dev-зависимостями
npm run db:seed
rm -rf node_modules
npm ci --omit=dev
```

## 7. Запуск и перезапуск

```bash
devil www restart DOMAIN
```

Проверка:

```bash
curl https://ваш-домен.serv00.net/health
curl -I https://ваш-домен.serv00.net/api-docs
```

Логи ошибок: `~/domains/DOMAIN/logs/error.log`.

Количество процессов Passenger (SQLite использовать нельзя при нескольких процессах):

```bash
devil www options DOMAIN processes 2
```

## 8. Обновление версии

```bash
cd ~/domains/DOMAIN/public_nodejs
git pull --ff-only
npm ci --omit=dev
npm run db:migrate:prod
devil www restart DOMAIN
```

Или одним скриптом:

```bash
chmod +x scripts/deploy-serv00.sh
./scripts/deploy-serv00.sh ваш-домен.serv00.net
```

## 9. Особенности Serv00

- Приложение автоматически останавливается после 24 часов без запросов и запускается
  при первом обращении. Для фонового планировщика это означает, что outbox-события
  могут отправиться с задержкой после «пробуждения» сервиса.
- Файловая система сохраняется между перезапусками, но SQLite подходит только
  для одного процесса Passenger. Для production используется PostgreSQL.
- Переменные окружения из `.bashrc` Passenger не видит: приложение читает `.env`
  из каталога проекта (через `dotenv`), поэтому настройки должны быть в `.env`.
- При изменении конфигурации сайта Passenger перезапускает приложение автоматически.

## 10. Контрольный список

- [ ] Сайт типа `nodejs` создан, `public_nodejs` существует.
- [ ] `node --version` ≥ 20.
- [ ] Репозиторий склонирован, `public/index.html` удалён.
- [ ] PostgreSQL создан, `DATABASE_URL` проверен.
- [ ] `.env` заполнен, секреты заданы.
- [ ] `npm ci --omit=dev` выполнен без ошибок.
- [ ] `npm run db:migrate:prod` применил все миграции.
- [ ] `devil www restart` выполнен.
- [ ] `/health` возвращает `status: ok`, `database: up`.
- [ ] `/api-docs` открывается и отдаёт спецификацию.
