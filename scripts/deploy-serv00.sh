#!/bin/sh
# Обновление Courier Service на Serv00.
# Использование: ./scripts/deploy-serv00.sh ваш-домен.serv00.net
set -e

DOMAIN="${1:?Укажите домен: ./scripts/deploy-serv00.sh ваш-домен.serv00.net}"
APP_DIR="$HOME/domains/$DOMAIN/public_nodejs"

if [ ! -d "$APP_DIR" ]; then
  echo "Каталог не найден: $APP_DIR" >&2
  exit 1
fi

cd "$APP_DIR"

echo "==> Получение изменений из Git"
git pull --ff-only

echo "==> Установка production-зависимостей"
npm ci --omit=dev

echo "==> Применение миграций"
npm run db:migrate:prod

echo "==> Перезапуск приложения"
devil www restart "$DOMAIN"

echo "==> Проверка /health"
sleep 2
curl -fsS "https://$DOMAIN/health" || echo "Проверьте лог: ~/domains/$DOMAIN/logs/error.log"

echo "Готово."
