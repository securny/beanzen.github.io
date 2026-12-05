---
layout: page
title: "Интеграция Beanzen для разработчиков"
description: "Подключите рецепты магазина к Beanzen. Скачайте пример и JSON Schema, проверьте опубликованный URL, HTML или JSON."
intro: "Возьмите данные о кофе и рецептах из вашего магазина и опубликуйте профиль на странице, которую уже открывает QR на пачке."
lang: ru
key: roaster-developers
permalink: /ru/roasters/developers/
sections:
  - {id: start, title: "Быстрый старт"}
  - {id: fields, title: "Какие поля передать"}
  - {id: check, title: "Проверить интеграцию"}
---

## Быстрый старт
{: #start}

1. <a href="{{ '/assets/roasters/developer/quickstart.ru.md' | relative_url }}" download>Скачайте инструкцию для IDE</a> и откройте её в проекте магазина. В ней есть <a href="{{ '/assets/roasters/developer/brew-profile-0.5.schema.json' | relative_url }}" download>полная JSON Schema</a> и <a href="{{ '/assets/roasters/developer/coffee-with-recipes.json' | relative_url }}" download>рабочий пример кофе с двумя рецептами</a>.
2. Соберите JSON из карточки товара и связанных рецептов в вашем движке. Назначьте каждому кофе и рецепту постоянный UUIDv7. При редактировании сохраняйте прежние ID и адрес профиля.
3. Добавьте тег в исходный HTML страницы, которую уже открывает QR. Отдавайте JSON по публичному HTTPS-адресу с `Content-Type: application/json`.

~~~html
<link rel="https://beanzen.ru/rel/brew-profile"
      href="/beanzen/profiles/ethiopia.json"
      type="application/json">
~~~

Можно также объявить адрес в HTTP-заголовке `Link` или встроить JSON в `<script type="application/json">`. Все три способа показаны в [инструкции для обжарщиков]({{ '/ru/roasters/' | relative_url }}).

## Какие поля передать
{: #fields}

| Поле | Что указать |
| --- | --- |
| `schemaVersion` | Всегда `"0.5"`. |
| `coffee` | Один кофе с `id` и `beans`. Добавьте `name` и `roaster`, чтобы покупатель узнал кофе. Если происхождение неизвестно, укажите `beans: []`. |
| `recipes` и `coffee[0].recipeIds` | Полные рецепты и их точные ID. Если рецептов для этого товара нет, опустите оба поля. |
| `coffee[0].bags` | Необязательно. Добавьте одну пачку, если QR относится именно к ней и её данные известны. |
| `brewer`, `grinder`, `water` | Необязательные поля внутри рецепта. Укажите сведения об оборудовании и воде, если они влияют на результат. |
| `brews`, `gear` | Опустите оба. `brews` используется для обмена записями журнала. Отдельного поля `gear` в формате нет. |

Для **каталога только с рецептами** достаточно `schemaVersion` и `recipes`. Поле `coffee` опустите. Подходящее зерно можно описать в `recommendedFor` внутри рецепта. Полная схема нужна редактору и валидатору как справочник. В JSON магазина остаются поля вашего сценария. <a href="{{ '/assets/roasters/developer/recipes-only.json' | relative_url }}" download>Скачать пример каталога</a>.

У каждого рецепта нужны `id` и `steps`. Для заваривания по рецепту добавьте `name`, `method`, `dose`, `finalWeight` и `brewTime`. В шагах с `target.weight` поле `time` — время начала в секундах, `target.weight` — общее показание весов в граммах к концу шага. Для двух вливаний на 50 и 100 г цели будут 50 и 150 г. Укажите `duration`, если в рецепте задано время вливания.

## Проверить интеграцию
{: #check}

Введите URL с QR или прямой адрес JSON. Если браузер не смог прочитать ответ, вставьте исходный HTML страницы или сам JSON. Для запроса с другого домена сервер должен разрешать CORS. Чтобы браузер прочитал HTTP-заголовок `Link`, серверу нужно открыть и этот заголовок. Можно дать доступ только этому сайту через `Access-Control-Allow-Origin: https://beanzen.ru` и `Access-Control-Expose-Headers: Link`.

{% include roaster-profile-check.html %}

После публикации отсканируйте реальный QR в Beanzen. Сверьте кофе, откройте рецепт и нажмите **Brew**. Для каталога проверьте, что выбранный рецепт появился в библиотеке. [Попробовать на тестовом QR]({{ '/ru/roasters/examples/inline-profile/' | relative_url }}).
