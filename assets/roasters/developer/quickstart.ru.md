# Как подключить рецепты магазина к Beanzen

Возьмите адрес, который уже открывает QR на пачке. Формируйте профиль из карточки товара и связанных рецептов в шаблоне магазина или отдельном JSON-ответе.

- Схема: https://beanzen.ru/assets/roasters/developer/brew-profile-0.5.schema.json
- Для конвертации профилей кофемашин укажите версию 0.7 в schemaVersion и используйте https://beanzen.ru/assets/roasters/developer/brew-profile-0.7.ru.schema.json
- Для шагов подготовки используйте [схему 0.6](https://beanzen.ru/assets/roasters/developer/brew-profile-0.6.schema.json). Пример — https://beanzen.ru/assets/roasters/developer/recipe-with-preparation.json
- Рабочий пример: https://beanzen.ru/assets/roasters/developer/coffee-with-recipes.json
- Проверка в браузере: https://beanzen.ru/ru/roasters/developers/#check
- Задание для ИИ-агента — https://beanzen.ru/ru/roasters/developers/#agent

Отдавайте полный профиль по HTTPS как JSON в UTF-8. Подключите схему к файлу в редакторе. Для примера с двумя рецептами укажите `schemaVersion: "0.5"`, один кофе с `beans` и связанные рецепты. Храните постоянные UUIDv7 в базе магазина. Набор `coffee[0].recipeIds` должен точно совпадать с ID рецептов в документе. Если для товара рецептов нет, опустите `recipes` и `recipeIds`. Для каталога только с рецептами опустите `coffee`.

Поля `brews` и `gear` для QR-профиля опустите. Кофеварку, кофемолку и воду можно указать внутри рецепта как `brewer`, `grinder` и `water`. Единицы — граммы, секунды и °C. `target.weight` — накопленный вес на весах к концу шага.

Разместите тег в `<head>` исходного HTML карточки товара и замените путь своим:

~~~html
<link rel="https://beanzen.ru/rel/brew-profile"
      href="/beanzen/profiles/ethiopia.json"
      type="application/json">
~~~

Отдавайте JSON одним публичным ответом с `Content-Type: application/json`, размером до 2 МиБ. Включите все нужные параметры в URL профиля. Приложение использует его как указан. Порядок поиска: HTTP-заголовок `Link`, тег `<link>`, затем один встроенный блок JSON. Для встроенного блока нужен полный HTML-ответ размером до 256 КиБ.

Проверьте точный адрес с QR в браузере. Если CORS блокирует запрос, вставьте исходный HTML или JSON. После публикации отсканируйте QR в Beanzen и сверьте кофе, список рецептов и открытие выбранного **Brew**.
