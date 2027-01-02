<div align="center">

<b>Русский</b> · <a href="README.en.md">English</a>

<img src="assets/cover.svg" width="100%" alt="Horizon">

Быстрая минималистичная тема для Lampa на Smart TV.<br>Работает и на телевизорах с небольшим объёмом памяти.

<a href="https://github.com/DanielFadeeev/lampa/tree/v1.6.7"><img alt="v1.6.7" src="https://img.shields.io/badge/v1.6.7-354762?style=flat-square"></a>
<img alt="ES5 · 0 deps" src="https://img.shields.io/badge/ES5_·_0_deps-263448?style=flat-square">
<img alt="webOS · Tizen · Android TV" src="https://img.shields.io/badge/webOS_·_Tizen_·_Android_TV-263448?style=flat-square">
<a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/MIT_License-354762?style=flat-square"></a>

</div>

## Установка

```text
https://danielfadeeev.github.io/lampa/apple.js
```

1. Скопируйте ссылку кнопкой справа вверху блока.
2. В Lampa откройте **Настройки → Расширения → Добавить плагин** и вставьте ссылку.
3. Сохраните и перезапустите Lampa.

## Особенности

- Строгий ES5 без внешних зависимостей. Нет `backdrop-filter`, теней на карточках и `scale()` при фокусе.
- Лёгкий режим включается автоматически на LG webOS, Samsung Tizen и ТВ с ≤2 ГБ ОЗУ. `resetBitmap` освобождает ненужные буферы.
- Постеры и Hero проявляются плавно. По **Back** карточка сразу уступает место каталогу.
- Десять пунктов настроек без перезапуска. Меню на русском, английском и украинском.

## Что уже встроено

Horizon оформляет карточку фильма, добавляет баннер Hero, OLED-палитру, часы в шапке и верхнюю навигацию. В настройках можно скрыть Shots. Чтобы стили не конфликтовали, отключите дублирующие плагины интерфейса, например Cardify.

Расширенные рейтинги показывают среднее выбранных оценок по шкале до 10. Для оценок из карточки ключи не нужны. Личные ключи сохраняются в Lampa и передаются напрямую соответствующему сервису с идентификатором фильма. Чтобы удалить ключ, подтвердите пустое поле. При активном avgrating.js Horizon уступает ему место.

- [Бесплатный ключ OMDB](https://www.omdbapi.com/apikey.aspx) для Rotten Tomatoes и Metacritic. Введите только ключ.
- [Бесплатный ключ MDBList](https://mdblist.com/preferences) также открывает Letterboxd и Trakt. Введите только ключ.

## Галерея

<div align="center">
  <img src="assets/screenshots/home-hero.png" width="100%" alt="Horizon Hero">
  <br><sub>Главная с верхним баннером · Google TV Streamer</sub>
</div>

<table>
  <tr>
    <td width="50%" align="center"><img src="assets/screenshots/home-oled.png" alt="OLED без баннера"><br><sub>OLED без баннера</sub></td>
    <td width="50%" align="center"><img src="assets/screenshots/full-card.png" alt="Карточка фильма"><br><sub>Карточка фильма</sub></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="assets/screenshots/settings.png" alt="Настройки темы"><br><sub>Настройки темы</sub></td>
    <td width="50%" align="center"><img src="assets/screenshots/top-nav.png" alt="Верхняя навигация"><br><sub>Верхняя навигация</sub></td>
  </tr>
</table>

## Настройки → Горизонт

| Параметр | Варианты |
| --- | --- |
| Включить тему | Включена по умолчанию. При отключении возвращается штатный интерфейс, раздел настроек остаётся. |
| Верхний баннер (Hero) | Включён по умолчанию. Если кадр загружается долго или отсутствует, появляется доступный постер. |
| Режим производительности | Авто (по умолчанию) · Стандарт · Лёгкий |
| Палитра | Графит (по умолчанию) или Чёрный OLED |
| Размер постеров | Компактный, Стандарт (по умолчанию) или Крупный |
| Часы в шапке | Включены по умолчанию |
| Верхняя навигация | Выключена по умолчанию. На широких экранах дублирует доступные разделы «Главная», «Фильмы» и «Сериалы». |
| Расширенные рейтинги | По умолчанию выключены |
| Источники и ключи рейтингов | Выбор оценок и ввод ключей OMDb и MDBList |
| Скрыть Shots | По умолчанию выключено. При активном No Shots управление остаётся у него. |

### Производительность

- **Авто** выбирает профиль по платформе, версии браузера и доступным сведениям об устройстве.
- **Стандарт** загружает w1280 с резервным w780, хранит до шести кадров и подгружает два вперёд и один назад.
- **Лёгкий** использует w780 без кэша кадров и предзагрузки соседнего изображения.

---

[Changelog](CHANGELOG.md) · [MIT](LICENSE) · [Lampa Club](store/listing.md)
