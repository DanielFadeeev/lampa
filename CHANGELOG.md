## 1.7.3

- В Hero крупнее текст, для сериалов видны сезон и серия из локальной истории. На крупных постерах выровнены подписи, год и полоса прогресса.
- Исправлены переходы с приглушённым фоном и предпросмотр при открытии из «Ещё».
- Убраны лишние разделители меню, обновляются подсказки открытых настроек. Фильтры рейтингов больше не отключают оценки Horizon.
- Сокращены повторные подключения наблюдателей за меню и экранами.

## 1.7.2

- В меню источников рейтингов и бокового меню фокус остаётся на выбранной строке без лишней галочки.
- Можно скрывать разделы сторонних плагинов. Лишние разделители исчезают вместе с пунктами меню.
- Настройки показывают, когда управление передано No Shots или стороннему плагину рейтингов. Отдельные оценки сторонних сервисов остаются видимыми.

## 1.7.1

- «Скрыть Shots» убирает и пункт без идентификатора в боковом меню. Пульт пропускает скрытые кнопки.
- На постерах осталась только тонкая полоса прогресса без обрезанных подписей.
- Адреса получения ключей OMDb и MDBList видны даже после настройки. Над клавиатурой показан пример формата.

## 1.7.0

Hero показывает прогресс просмотра и оставшееся время, а карточка фильма — время окончания. На постере видна одна серия. В списке раздач выделены битрейт и размер. Можно скрыть лишние разделы меню и приглушить фон для ночного просмотра.

## 1.6.7

- При выключенном Hero скрытая верхняя навигация больше не перехватывает фокус пульта на ширине до 800 пикселей. При расширении окна фокус снова доступен.

## 1.6.6

- Рейтинги выдерживают паузу после сетевых ошибок и прекращают запросы при неверном ключе. Добавлены подсказки и белорусский перевод.
- Уточнены фильтрация Shots, фокус верхней навигации, оформление OLED и плашек рейтингов. В лёгком режиме отключены переходы изображений Hero.

## 1.6.5

- На ТВ и ПК данные раздачи остаются в одной строке. Длинный список трекеров сокращается многоточием, а на мобильных экранах переносится целиком.

## 1.6.4

- «Скрыть Shots» теперь убирает «Shots — Смотреть нарезки» и из меню «Источник».
- В меню рейтингов появились подсказки на русском, английском и украинском. Видно, где получить ключ и каким источникам он нужен.
- При вставке ссылки Horizon извлекает только параметр `apikey`. Значения ключей в списке скрыты.

## 1.6.3

- Кинопоиск (KP) отображается в одной строке с TMDB и IMDb в том же компактном формате. Нативная плашка KP скрывается при активных расширенных рейтингах.
- Оценка KP входит в средний балл по умолчанию. Её можно отключить в меню «Источники и ключи рейтингов».
- Выровнены высота и шрифт дополнительных оценок сторонних плагинов.

## 1.6.2

- Добавлены расширенные рейтинги и средний балл по выбранным источникам. По умолчанию выключены.
- Без ключей используются оценки карточки. С личными ключами доступны прямые запросы к OMDb и MDBList. Результаты хранятся в памяти до пяти минут для 50 карточек.
- При активном avgrating.js Horizon уступает ему место в карточке.

## 1.6.1

- В «Настройки → Горизонт» добавлен переключатель «Скрыть Shots». По умолчанию выключен. При активном No Shots управление остаётся у него.
- В режиме «Стандарт» Hero хранит до шести кадров и заранее загружает два по ходу движения и один с обратной стороны. В лёгком режиме предзагрузки нет.
- Проверено отображение рейтингов avgrating.js на Google TV Streamer.

## 1.6.0

- Минификация `apple.js` под ES5 и чистый OLED-фон без просвечивания на экранах категорий.
- Повторная проверка скрытых постеров при возврате в каталог, языковые шаблоны настроек и поддержка клика в верхнем меню.
- Отдельное меню на русском, английском и украинском. Быстрое отключение темы, OLED, размер постеров, часы и верхнее меню.
- Предзагрузка одного соседнего кадра в стандартном профиле. Очистка буферов и отмена коррекции прокрутки при смене фокуса.
- Безопасные отступы экрана и галерея с Google TV Streamer.

## 1.5.8 · Горизонт

- В шапке снова отображается штатный логотип Lampa.
- В лёгком режиме тема сбрасывает изображения перед освобождением буферов.
- Код разделён на модули. Адрес плагина и ключи настроек сохранены.

## 1.5.7 · Горизонт

- В лёгком режиме декодирование фона запускается при наличии адреса, предыдущий кадр освобождается без задержки после смены. Навигация отменяет отложенное выравнивание ряда.

## 1.5.6 · Горизонт

- Защита инициализации плеера и настроек, очистка подписок и загрузок, резервное снятие блокировки фона и совместимость слоёв со старыми WebView. Новая иконка каталога.

## 1.5.5 · Горизонт

- Каркас деталей появляется сразу при открытии, включая режим без Hero. После декодирования плавно меняется только фон.

## 1.5.4 · Горизонт

- При появлении кнопок сохраняется кадр баннера до загрузки фона фильма.

## 1.5.3 · Горизонт

- Лента и карточка больше не просвечивают друг сквозь друга при переходе. Фон предварительного экрана выровнен по основному кадру.

## 1.5.2 · Горизонт

- Режимы Авто, Стандарт и Лёгкий. В стандартном профиле кэш хранит четыре кадра Hero. Лёгкий профиль загружает w780 и освобождает неактивный буфер.
- Сглажены стыки фона на главной и в карточке, стабилизировано положение постеров.
- В стандартном профиле до четырёх изображений серий и актёров загружаются заранее.
- При открытии фильма из ленты сразу показываются доступные сведения и изображение. При медленной сети индикатор появляется через секунду.

## 1.5.1 · Горизонт

- При открытии фильма главная остаётся под индикатором загрузки. При возврате сохраняется геометрия уходящего экрана.

- Горизонтальные кадры Hero вписываются целиком по исходным пропорциям. Смягчено затемнение у нижнего края.

## 1.5.0 · Горизонт

- На главной кадр смещён вправо, текст выровнен по центру высоты баннера.
- Панорамная композиция с фрагментом обложки при отсутствии кадра на главной и в карточке фильма.
- Метки качества внутри постера слева сверху, тип контента справа.

## 1.4.4 · Горизонт

- Один слой затемнения на экране фильма. Если фон недоступен, остаётся отдельный постер.
- Hero повторяет загрузку недоступного кадра в меньшем размере. Добавлены проверки узких окон и изменения размера.

## 1.4.3 · Горизонт

- Контрастный размер раздачи, компактные дорожки и нейтральные метки качества внутри постера.
- Без баннера выровнены подписи и отключены обработчики фокуса Hero. Для баннера улучшены смена кадров и резкость на 720p.

## 1.4.2 · Горизонт

- Только выбранная кнопка становится белой. Скруглённые рамки и отступы работают без поддержки flex gap.
- В «Настройки → Интерфейс» добавлен переключатель «Верхний баннер (Hero)». Отключение освобождает место для ленты и останавливает загрузки баннера.
- Баннер учитывает высоту шапки и безопасные поля экрана. Вместо обрезанного постера без горизонтального кадра остаётся градиент.
- Установка и обновление по прежнему адресу https://danielfadeeev.github.io/lampa/apple.js.

## 1.4.1 · Горизонт

- Улучшена читаемость текста и навигация мышью.
- Исправлены двойные разделители в путях к фоновым изображениям TMDB.

## 1.4.0 · Горизонт (preview)

- Rebind replaced shelves, drop removed cards and clear stale artwork during an empty reload.
- Restore clipped focus through the native Lampa scroll instance on cached slide entry.
- Fit long metadata on TV, support decimal commas and hide invalid scores.
- Style Lampa 3.5.8 store tiles while preserving native actions and status.
- Regression checks for reloading, focus recovery and Chrome viewport geometry.

# Apple TV+ UI — 1.1.0, 2026-11-07

Production build: `apple.js`. Original live build: `apple.original.js` (1.0.0).

## Performance findings in 1.0.0

These are source-level amplification risks, not a claim that this plugin alone caused all device slowness. No on-device frame-time profile was available to this subtask.

| Area | Before | After |
|---|---|---|
| Backdrop compositing | Header, menu, settings and modal surfaces used 30px `backdrop-filter` blur | Opaque/tinted gradient surfaces; backdrop filters explicitly disabled |
| Card focus | Animated `box-shadow` on every focused card; 5.5% scale | No card shadows or shadow transitions; 3.5% transform, opacity-only focus ring |
| Observation | One `document.body` observer watched subtree insertions **and all descendant class changes** | Direct activity mount insertions, class-only observation of activity roots, and child insertion observation inside the current home activity |
| Focus signals | Native events, delegated jQuery events and the class observer could re-arm the same focus timer | Native/jQuery compatibility retained, duplicate card events collapse; class changes are not used to poll card focus |
| Hero images | New focused card could request a `w1280` backdrop after 90ms | Text after 65ms; artwork only after another 240ms of deliberate dwell; `w780` hero artwork |
| Hero replacement | Existing artwork was hidden while its replacement downloaded | Two image slots retain the previous loaded artwork and fade in a successful replacement |
| DOM updates | Repeated hero selector lookups and unconditional text writes | Cached hero references; unchanged text is not rewritten |
| Cleanup | No public cleanup for observers, subscriptions, timers and injected layout classes | `window.__apple_tv_plus_ui.destroy()` restores layout/style, disconnects observers, releases timers/events and clears the Lampa dispatcher callback |

No synchronous network requests, `scroll` handlers or `resize` handlers were present in the original plugin. Those were not invented as findings. The new plugin also adds none. Hero artwork still uses the user's existing Lampa image/proxy API; no global API function or image setting is overridden.

## Visual and TV navigation work

- Restrained dark palette, solid/tinted navigation surfaces and a softer static hero vignette.
- Consistent card corners, a stable high-contrast focus ring and brief transform/opacity transitions.
- Full detail screen styling uses real current Lampa selectors: `full-start-new__title`, `__head`, `__rate-line`, `__details`, `__buttons` and the existing native background.
- Clearer two-line title hierarchy; secondary tagline and metadata; compact rating/source/age/status badges.
- Detail action buttons wrap with consistent spacing; poster/image corners and borders are consistent.
- Existing native quality badges are styled if present. No 4K/HDR/Dolby Vision badges are fabricated from a film title or poster: actual playback capabilities remain the responsibility of the source/stream.
- Existing navigation selectors, click handlers, controller collections and native lazy loading are retained. The hero is `aria-hidden`, non-focusable and presentation-only.
- Reduced-motion preference and Lampa's `no--animation` class suppress animation; `will-change` is limited to the currently focused/hovered controls and is released when the state class leaves.

## Verification completed

Commands:

```powershell
node --check .\apple.js
node .\test-sanity.cjs
```

Behavioral checks use jsdom 26.1.0 in `test-runtime/`:

1. A normal mount creates one hero and requests one settled image using `w780`.
2. 100 unrelated card-class mutations cause zero extra activity refreshes.
3. A rapid 15-card focus burst, including duplicate native focus signals, produces one artwork request for the final focused card.
4. Returning to the previous card while another focus is pending leaves the latest card selected.
5. Duplicate script injection creates no duplicate CSS, hero or Lampa subscriptions.
6. Main → full navigation removes the custom home layout and applies scoped detail styling.
7. Destroy removes CSS/layout classes and releases the dispatcher; old notifications cannot recreate the UI.
8. Re-enable creates one CSS block while reusing one Lampa dispatcher.
9. Static contract checks reject shadow animation, blur activation, script-owned API requests and Storage writes.

These checks do not establish 60fps or network throughput. Final device QA must inspect the 1920×1080 interface, a long title, focus navigation, detail action buttons and main → full → back navigation.

## Deployment and rollback

- Replace the hosted file `apple.js` with this build at the already-installed plugin URL.
- Restart Lampa after deployment so the legacy 1.0.0 JavaScript and its anonymous handlers leave the WebView. Clearing only the Lampa cache is safe; do not clear application data/localStorage.
- This build deliberately refuses an unsafe same-window replacement of 1.0.0 because the old build has no teardown interface. It logs a restart request instead of running two competing versions.
- Subsequent 1.1.0 injections are idempotent. Future versions with the same lifecycle can replace an older version by calling its `destroy()`.
- Rollback: restore `apple.original.js` as the hosted `apple.js` and restart Lampa, or disable the plugin and restart.

## Primary DOM references

Fetched read-only from the Lampa author's repository, `main`, during this audit:

- https://raw.githubusercontent.com/yumata/lampa-source/main/src/components/full/start.js
- https://raw.githubusercontent.com/yumata/lampa-source/main/src/templates/full/start_new.js
- https://raw.githubusercontent.com/yumata/lampa-source/main/src/components/full.js

Copies are under `reference/`. This subtask did not access ADB, change device settings or push to Git.

## 1.2.0 — 2026-11-07

Cinematic Apple TV-inspired visual pass with native typography, full-card action hierarchy, restrained focus and compact TV layouts. Source CSS and runtime are separated; the production file remains a single dependency-free script.

Runtime now stops broad initialization observation once cards arrive, handles late metadata without redundant image requests, rejects stale image callbacks, recovers from failed artwork on user navigation, pauses in the background, and releases all owned resources on teardown. Browser checks passed at 1920×1080, 1280×720 and 960×540; idle fixtures made zero additional refreshes/image requests. These are code and fixture checks, not a measured 60fps claim for the television.

## 1.2.1 — TV cinema layout and safe area

Full details now use the native backdrop as an edge-to-edge cinema screen with large left-aligned title and white play pill. Catalogue posters remain native. Main hero and poster sizes account for the TV header and reserve room for titles/year at 1080p,720p and540p. Removed native permanent will-change layers from all catalogue cards; only focused controls opt in. Navigation/controller/data remain unchanged.

## 1.2.2 — Continuous cinema backdrop

The static vignette now follows the full native backdrop instead of ending at the shorter detail panel, removing the horizontal seam below the actions. No layout measuring, extra network calls or animated masks were introduced.

## 1.2.6 — Stop the No Shots timer recursion

The installed No Shots wrapper scheduled a cleanup every time PlayerPanel.render was called, while that cleanup called render again. Its periodic callback kept adding recursive timer chains. A signature-checked compatibility repair restores the verified native getter contract and refreshes its panel on explicit reinitialization. Other wrappers are left untouched. No global timer interception, polling or application-data changes are used.

## 1.2.5 — Progressive artwork and stable ratings

The hero immediately reuses the selected card's decoded poster in one bounded 640x360 canvas while its matching backdrop loads. This makes no additional image request and retains the matching poster if the backdrop fails. Obsolete requests cannot reveal another title's artwork. Native IMDb/KP placeholders retain invisible slots until real ratings arrive; badge dimensions and action positions remain stable. Removed duplicate native background/rating opacity animations.

## 1.2.4 — Stable motion and activity lifecycle

Removed overlapping native/theme focus scales and entry keyframes. Detail action labels keep their width when focus moves. Cached home geometry survives detail navigation, and native start/archive events synchronize before paint. Focus updates coalesce per animation frame, obsolete artwork is hidden under a new title, and removed card handlers are released. Added motion and lifecycle regression checks.

## 1.2.3 — Cinematic home and compact navigation

Recomposed the home screen around a larger, bottom-aligned cinematic hero and a compact poster rail. Reduced the native header, icons and title so navigation occupies less of the television. Kept the native posters, controllers and detail actions.

Added direct native/jQuery/`$` focus compatibility and a coalesced, one-shot DPAD fallback for custom controllers. A recreated hero always repopulates its text. All owned card handlers are released when leaving the home screen or destroying the plugin; no polling or catalogue-wide class observer was added.

## 1.3.0 — Compatibility, lazy rows and richer hero

- CSS: every 4/8-digit hex colour replaced by `rgba()` for older TV WebViews; the `mask-image` backdrop vignette is replaced by a static gradient layer between backdrop and content (no mask compositing, no seams). Dead `.head__time-*` rules removed.
- Hero artwork: `w1280` above 1280px width, `w780` below; a card without `backdrop_path` no longer re-requests its poster. The progressive poster copy now uses `object-fit: cover` cropping for portrait, square and 16:9 sources, and its canvas is hidden (`visibility: hidden`) once the backdrop is shown, including cache hits.
- Lazy rows: cards appended to existing rows while scrolling right are bound at once through row-scoped `childList` observers plus the native `line` event; no catalogue-wide `subtree` observer.
- Lifecycle: `atvp-full` is cleared whenever the active screen is not that `full` root; resume after `visibilitychange`/detail page re-synchronises the stage, focus and artwork.
- Hero UI: eyebrow shows the current shelf title; meta line has a gold-star rating pill, year, Movie/Series and up to two genres (from already loaded card data); gradient vignette and text shadow for legibility.
- Design system: unified focus states for torrent/online lists, persons, episodes, reviews, tags and keyboard; rounded corners aligned.
- Tests: `tests/contracts.cjs` (static contracts) and `tests/runtime.cjs` (jsdom behaviour) added next to `tests/noshots-compat.cjs`. No headless-browser visual run was performed for this release.
