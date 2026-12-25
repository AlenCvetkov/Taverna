# Како да го читаш кодот на Taverna во IntelliJ

Отвори го [pom.xml](../pom.xml) како Maven проект и избери JDK 21. Во Project отвори `src/main/java/mk/taverna`. Со **Ctrl+N** барај класа, со **Ctrl+Click** следи повик, а со **Ctrl+Alt+←** врати се назад.

## Прва вежба — отвори маса

Почни со читање на една маса. За оваа вежба доволни се пет места во кодот.

1. Во [tables.js](../public/js/features/tables.js) најди `loadTableOrders()`. Прелистувачот бара `GET /api/tables/{id}`. Ознаката K1 што ја гледа келнерот и бројот `id` во адресата се различни податоци.
2. Во [TableController](../src/main/java/mk/taverna/controller/TableController.java) постави breakpoint на `return service.table(id, user)`. Методот го добива `id` од адресата и корисникот од серверската сесија.
3. Во [TableService](../src/main/java/mk/taverna/service/TableService.java) следи го методот `table`. Провери како улогата влијае врз `showTime`.
4. Во [OrderService](../src/main/java/mk/taverna/service/OrderService.java) отвори ги `table` и `orders`. Првиот проверува дали масата постои. Вториот ги групира ставките според `Prakanje`.
5. Во [OrderRepository](../src/main/java/mk/taverna/repository/OrderRepository.java) прочитај ги `findTable` и `activeItems`. Следи го параметарот `id` до SQL условот со `?`. Во IntelliJ притисни **F7** за влез во метод, **F8** за следна линија и **F9** за продолжување.

За да ја видиш целата патека во Debug без промени во локалната база, избери [TavernaApplication](../src/main/java/mk/taverna/TavernaApplication.java), во **Run → Edit Configurations → Program arguments** стави `--demo` во посебна конфигурација. Во конзолата се печатат привремената адреса и лозинка. Најави се како `kelner1` и избери маса. Паралелно со читањето се праќа и `POST /api/tables/{id}/select` за евидентирање на изборот.

## Втора вежба — зачувај нарачка

Во пробната верзија додади две еспреса. На едното внеси забелешка и зачувај ја нарачката.

- [orders.js](../public/js/features/orders.js) ја чува незачуваната листа во `state.draft`. Во `saveOrder` провери кои податоци ги испраќа.
- [OrderRequest](../src/main/java/mk/taverna/dto/request/OrderRequest.java) ги опишува нарачката, ставките и додатоците. [OrderMapper](../src/main/java/mk/taverna/mapper/OrderMapper.java) ги чита од JSON.
- `TableController.create` е достапен за келнер. `TableService.create` го зема ID на келнерот од сесијата.
- `OrderService.create` ги проверува повторените барања, чита цени од базата и ја пресметува сумата. Во `db.tx` сите записи се зачувуваат заедно или се поништуваат при грешка.
- `OrderRepository.insertItem` ги чува името, шифрата и цената во моментот на нарачката. `insertAddon` го поврзува додатокот со ставката.
- [Updates](../src/main/java/mk/taverna/service/Updates.java) ги известува останатите уреди. Во [navigation.js](../public/js/core/navigation.js), `connect` го слуша настанот, а `refresh` повторно ги вчитува податоците.

## Мапа на пакетите

| Пакет | Што ќе најдеш таму |
| --- | --- |
| `config` | DatabaseConfig ја отвора SQLite базата, Schema ги применува миграциите, WebConfig ја вклучува проверката на сесии |
| `controller` | HTTP патеки, дозволени улоги, параметри и статуси |
| `service` | Деловни правила, пресметки и граници на трансакции |
| `repository` | SQL за секоја област и заедничката класа Db за Spring JDBC |
| `model` | DiningTable и Employee. Row останува за динамични SQL резултати, дел од одговорите и податоците од сесијата |
| `dto/request` | Податоци што се примаат од клиентот |
| `dto/response` | Структури за враќање податоци до интерфејсот |
| `mapper` | Претворање на резултатите и влезните податоци во Java објекти |
| `security` | Sessions, Roles и Passwords |
| `validation` | Проверки за задолжителни полиња, опсези, пари и датуми |
| `exception` | Problem и GlobalExceptionHandler го одредуваат HTTP статусот и пораката при грешка |
| `util` | Периоди и временски зони, пребарување артикли и обработка на слики |

## Како да најдеш функционалност

Кај повеќето функции барај го истото име со трите завршетоци. На пример, за вработените следи `StaffController → StaffService → StaffRepository`.

| Област | Имиња за пребарување со Ctrl+N |
| --- | --- |
| Најава и сесии | AuthController, AuthService, AuthRepository, Sessions |
| Маси, сметки и нарачки | TableController, TableService, TableRepository, OrderService, OrderRepository, BillsController |
| Простории, распоред и изглед | FloorController, VenueController |
| Артикли и магацин | CatalogController, StockController |
| Сторнирање, планирање и затворање смени | VoidsController, ManagementController, ShiftsController, ShiftReport |
| Вработени, присуство и извештаи | StaffController, AttendanceController, ReportsController, InsightsController |
| Статички датотеки и освежување во живо | PublicFiles, EventsController, Updates |

`src/main/resources/application.properties` ги дефинира поставките. `demo-catalog.sql` ги додава пример артиклите и масите во нова база. Шемата и тригерите се во `migrations/`. Java тестовите се во [TavernaTest](../src/test/java/mk/taverna/TavernaTest.java) и [ArchitectureTest](../src/test/java/mk/taverna/ArchitectureTest.java).


## Проверки

- `.\mvnw.cmd test` ги извршува Java тестовите во `src/test/java/mk/taverna` на привремени бази.
- `npm test` ги проверува API и интерфејсот со Node.js 24.15+. `npm run test:api` проверува само сервер, а `npm run test:ui` само интерфејс. Тестовите за API го стартуваат Java процесот директно и користат посебни бази. Некои користат фиксни порти 4191–4199, па пуштај само една копија на пакетот со тестови.
- `server.mjs` и `scripts/java-runtime.mjs` ја задржуваат командата `npm start`. Java серверот може да работи и без Node.js.
- `scripts/package-demo.ps1` создава ZIP со JAR, пренослива Java и датотеките од `scripts/windows/`. Папката со локални податоци и `.env` остануваат надвор од пакетот.

## Каде се менува интерфејсот

Датотеките во `public/js/features/` имаат следниве задачи:

| Датотека | Што содржи |
| --- | --- |
| `auth.js` | Најава, прво поставување директор, окото за лозинка и влегување во апликацијата. |
| `login-scene.js` | Фотографија од `public/assets/taverna.png`, пареа над јадењето и влечење со глувче или допир. Боите и анимацијата се во `public/styles/layout.css`. |
| `../core/motion.js` | Движење на менито, премини, маси, слики на артикли и тековна сума. При вклучено намалено движење ефектите се прескокнуваат. |
| `tables.js` | Мапа на маси, Мои/Сите маси, избор на маса и зачувани ставки со автор. |
| `orders.js` | Пребарување, тастатура, количини, посебни редови, додатоци, забелешки и зачувување нарачка. |
| `bills.js` | Посебната страница со детали за наплатена сметка. |
| `bill-preview.js` | „Готовина — преглед“, тековни ставки, освежување и информативно ливче за печатење без наплата. |
| `operations.js` | Наплата, менаџерско сторнирање, историја и затворање смена. |
| `reports.js` | Продадени артикли, филтри и споредба на зачувани историски цени. |
| `attendance.js` | Картички, пробно чекирање и директорски преглед на присуство. |
| `dashboard.js` | Менаџерски/директорски почетен преглед и наплатени сметки. |
| `catalog.js` | Ценовник, додавање/деактивирање артикли, цени и слики. |
| `staff.js` | Директорско управување со вработени, плата, контакт и собирање на формата. |

`core/api.js` е за HTTP барања; `core/navigation.js` е за мени, избор на екран и освежување; `core/ui.js` е за HTML escaping, цени, датуми, наслови и известувања. `shared/product-utils.mjs` е за латинично/кирилично пребарување и основни слики.

`application.js` ги регистрира екраните кај навигацијата. Така навигацијата не мора да ги увезува екраните што и самите ја користат. `state.js` го заменува стариот список глобални променливи: сите модули го увезуваат истиот објект `state`. Трајните податоци и проверката на дозволите остануваат на серверот.

Во index.html се вчитуваат четири CSS датотеки. Во features.css дополнително се увезуваат floor.css за распоредот и workspace.css за работните екрани. Основните датотеки се `account-menu.css` за корисничкото мени, `orders.css` за нарачки/маси, `layout.css` за основниот изглед и адаптација на различни екрани, `features.css` за дополнителните екрани. Редоследот на `<link>` ознаките во `index.html` е важен за постојниот изглед.
