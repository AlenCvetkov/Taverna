# Taverna POS

Локална веб-апликација за ресторан со Java 21, Spring Boot, Spring JDBC и SQLite. Интерфејсот е во HTML, CSS и JavaScript. [Мапа на кодот](docs/PROJECT-STRUCTURE.md) · [Релации во базата](docs/PER-SCHEMA.md)

## Учење во IntelliJ IDEA

Почни со [отворање маса и зачувување нарачка](docs/PROJECT-STRUCTURE.md). Водичот ги поврзува HTTP патеките со контролерите, сервисите, SQL методите и тестовите. За проба користи посебна Run конфигурација со аргументот `--demo`.

## Стартување во IntelliJ IDEA

1. Отвори го коренот на проектот со `pom.xml` и вчитај го како Maven проект.
2. Избери JDK 21 или понов и почекај IntelliJ да ги преземе зависностите.
3. Стартувај [TavernaApplication.java](src/main/java/mk/taverna/TavernaApplication.java) со Run. Работната папка треба да биде коренот на проектот.
4. Отвори [localhost на порта 4175](http://localhost:4175) и најави се со постојната сметка.

## Стартување преку терминал

Во PowerShell од папката на проектот, со JDK 21+ достапен преку `JAVA_HOME` или `PATH`, изврши

```powershell
.\mvnw.cmd spring-boot:run
```

За да изградиш самостоен JAR и да го стартуваш

```powershell
.\mvnw.cmd clean package
java -jar target/taverna.jar
```

На macOS и Linux користи `./mvnw`. Ако го користиш стариот терминал со Node.js 24.15+, `npm start` го стартува истиот Java сервер. Скриптата го проверува JAR-от и го гради по промена на кодот. На Windows ја препознава и Java околината на IntelliJ IDEA.

Стартувај само една копија на истата порта. Ако портата е зафатена, провери дали апликацијата веќе е отворена. Исклучи ја старата верзија со Ctrl+C во нејзиниот терминал пред првото стартување на Spring Boot. По рестарт најави се повторно.

## Поставки и база

Серверот ја отвора `data/taverna.sqlite` од работната папка. DBeaver ја користи истата SQLite датотека. За друга конфигурација копирај `.env.example` во `.env`. Користи вредности без наводници, со коси црти `/` во патеките. Променливите од системот имаат предност.

- `PORT` по правило е 4175. Вредност 0 избира слободна порта.
- `BIND_ADDRESS` стандардно е `127.0.0.1` за работа само на својот уред.
- `SQLITE_PATH` ја задава патеката до SQLite базата.
- За празна база креирај директор преку почетниот екран или постави ги сите четири променливи `SEED_*_PASSWORD` пред првото стартување. Внесените лозинки се чуваат како scrypt хашеви. Постојните корисници не се препишуваат.

## Демо за друг компјутер

Во пакетот за Windows x64 се вклучени Java и апликацијата. Распакувај го со **Extract All** и отвори **Taverna Demo.cmd**. Прелистувачот се отвора автоматски. Корисничките имиња и привремената лозинка се испишуваат во терминалот.

Секое демо работи на слободна порта само на тој компјутер и отвора нова привремена база. Внеси само пример податоци. За повторно создавање на архивата по `package` користи `scripts/package-demo.ps1 -Runtime 'C:/path/to/extracted-jre'` со распакувана дистрибуција на Java 21 за Windows x64 која смее да се споделува. За демо од изворниот проект на Windows можеш да извршиш и `java -jar target/taverna.jar --demo`.

## Prva najava i smetki

Najavata bara samo korisnichko ime i lozinka. Ako bazata nema korisnici, se pojavuva prvichno postavuvanje za direktor — isto so korisnichko ime i lozinka; prikazhnoto ime se postavuva od korisnichkoto ime.

Po zelba, cetirite primer-smetki mozat da se kreiraat vo prazna baza so lokalni environment promenlivi. Vo `.env` postavi gi site cetiri vrednosti:

```env
SEED_KELNER1_PASSWORD=
SEED_KELNER2_PASSWORD=
SEED_MENADZER_PASSWORD=
SEED_DIREKTOR_PASSWORD=
```

Popolni gi praznite vrednosti so lozinkite shto gi dogovoril sopstvenikot na instalacijata. Koga se vneseni site cetiri, pri sledniot start migracijata gi kreira primer-smetkite samo vo prazna baza, pa potoa ne gi menuva. Lozinkite se hash-iraat so `scrypt`; ne se zapisani vo izvorniot kod ili GitHub.

| Uloga | Korisnichko ime | Sifra |
|---|---|---|
| Kelner | `kelner1` | `001` |
| Kelner | `kelner2` | `002` |
| Menadzer | `menadzer` | — |
| Direktor | `direktor` | — |

Smetkite se vo lokalnata databaza. GitHub ja prenesuva aplikacijata, ne SQLite fajlot ili korisnichkite zapisi. Za povekje kompjuteri da rabotat so isti smetki i narachki, site treba da se povrzat na zaednichka server-baza.

## Rabota vo aplikacijata

### Kelner

- Po najava vednash se prikazhuvaat masite.
- Слободните маси се златножолти, а зафатените се означени со темноцрвена боја. Двете состојби имаат и текстуална ознака.
- Klik na slobodna masa otvora nova narachka. Klik na zafatena prikazhuva aktivnite narachki i dava opcija za nova.
- Artikli se prebaruvaat po shifra ili ime. Strelicki gore/dolu i Enter rabotat za izbor; kopcheto **Dodadi** e pogodeno za dopir.
- Sekoj red na narachka e oddelen i ima kolichina, kratka zabeleshka, dodatoci i brishenje.
- Dodatokot e vrzan za konkretna stavka i se presmetuva po edinica na glavniot artikl.
- **Zavrshi narachka** ja zachuvuva smetkata, a **Naplati i oslobodi masa** e oddelno dejstvo.
- Naednash najaveni kelneri gi gledaat osvezhenite sostojbi na masite.
- Gore desno, vo menito so tri tochki, ima **Log Out**.

### Menadzer i direktor

- Menadzerot ima pregled, masi/narachki i cenovnik.
- Direktorot ima pregled na masi, narachki i smetki, cenovnik i upravuvanje so korisnichki smetki/masi. Samo kelner dodava narachani redovi; kelner i menadzer evidentiraat naplata.
- Menadzer/direktor moze da dodava masi i da dodava, menuva ili deaktivira artikli.

## Masi i cenovnik

Pochetniot raspored e O1, O2, K1, K2 i P1. Tipovite O, K i P se dozvoleni so broj 1–99; vo bazata tipot i brojot se koloni, so edinstvenost na kombinacijata.

Primer-artikli se:

- Kujna: sifri 800–899.
- Shank: sifri 501–599.
- Dodatoci: sifri 200–299.

Prikazhnite ceni se vo denari. Bazata gi cuva kako celi parichni stotinki. Istoriskite narachki ja zadrzhuvaat sifrata, imeto i cenata od momentot koga bile vneseni. Deaktiviran artikl ne se nudi vo novi narachki.

## Databaza i DBeaver

Lokalniot SQLite fajl e `data/taverna.sqlite`. Vo DBeaver izberi **New Database Connection → SQLite**, pa za Database/File izberi toj fajl. Ako SQLite drajverot nedostiga, dozvoli DBeaver Driver Manager da go instalira. Refresh hireshijata za da se pojavat tabelite.

Tabelite sega go sledat dogovoreniot PER model. Celosniot pregled e vo [docs/PER-SCHEMA.md](docs/PER-SCHEMA.md).

- Lice, Kelner, Menager, Direktor: edna pozicija po lice, so nasledeni kluchevi.
- Article, Kujna, Shank, Dodatok: eden podtip po artikl i dogovorenite opsezi na shifri.
- Masa, Smetka, Narachka, DodatokNaNarachka i Naplata.
- Eksplicitni relacii: Izbira, Pristap, MenuvaDirektorMasa, Dodal, Pregled, MenuvaMasaNarachka, PovekjeNarachki, Prikazuva, ImaDodatok i SeOdnesuvaNaDodatok.

Narachka sega e **eden narachan artikl**. Smetka gi sobira site redovi na masata do naplata. Dodatocite se povrzani so konkretna Narachka i nivnata kolichina e po edinica na glavniot artikl. Site ceni vo bazata se celi MKD stotinki.

MasaPregled gi presmetuva SlobodnaZafatena i TekovnaCena. SmetkaPregled prikazhuva datum, vreme i traenje. Vo aplikacijata pregledot na smetkite e dostapen samo za menadzer/direktor. Pod sekoj narachan red kelnerite go gledaat imeto na kolegata shto go dodal. Najavata, slikite i latinichno/kirilichno prebaruvanje prodolzhuvaat da rabotat.

Vo DBeaver otvori **taverna.sqlite**, pritisni **F5**, pa Tables. Za dijagram selektiraj gi domenskite tabeli i otvori **View Diagram / ER Diagram**. Views sodrzhi MasaPregled, SmetkaPregled, NarachkaPregled i kataloshkite pregledi. Postoechkata PostgreSQL hospital_db e odvoena od aplikacijata.

## Telefon i lokalna mreza

1. Kompjuterot i telefonot neka bidat na istata Wi-Fi mreza.
2. Startuvaj `npm start` na kompjuterot i ostavi go terminalot da raboti.
3. Vo terminalot najdi ja adresata shto pocnuva so `Telefon:` i otvori ja na telefonot, na primer `http://10.0.0.15:4175`.

Ne koristi `localhost` na telefonot: toa se odnesuva na samiot telefon. Ako LAN-linkot ne raboti, proveri gi dozvolite za Java vo Windows Firewall na privatnata mreza i proveri dali telefonot e na istata mreza. IP-adresata moze da se smeni, pa koristi ja tekovnata adresa od terminalot.

## Верзии на базата

Spring Boot ја проверува табелата `schema_migrations` во [Schema.java](src/main/java/mk/taverna/config/Schema.java). Тековната верзија е 15. Нова база почнува со 006 и ги применува 007–015. На постојните PER бази со верзии 6–15 се додаваат само миграциите што недостигаат. Одделно се проверува почетното внесување на пример корисници.

Миграциите 001–005 се дел од историјата на проектот. За стара база пред PER 006 прво надгради резервна копија со претходниот Node.js сервер. Java одбива да ја отвори старата шема. Пред надградба на постојна инсталација зачувај SQLite резервна копија.

## Git commit hronologija

Slednive tocki ja belezhat rabotata vo redosledot vo koj e commit-irana:

| Commit | Shto e napraveno |
|---|---|
| `d3094d5` — Add Taverna POS MVP | Prv Node.js/SQLite MVP: najava i ulogi, ekran za masi, narachki i naplata, pregled za menadzer/direktor i korisnichki smetki. |
| `0060293` — Add account menu with logout | Dodadeno meni so tri tochki gore desno i **Log Out**. |
| `e361338` — Build transactional restaurant ordering workflow | POS preraboten so SQLite migracii, artikli i dodatoci, cenovni snimki, narachki vo transakcii, naplata, masi O/K/P, SSE osvezhuvanje i mobilna narachka. |
| `a32caef` — Use an available default local port | Podrazbiranata porta e promeneta na 4175 za da se izbegne sudirot na 4173. |
| `d360aa2` — Simplify first-run account setup | Prvichnoto postavuvanje e skrateno na korisnichko ime i lozinka; prikazhnoto ime se postavuva od korisnichkoto ime. |
| `a1a2ccf` — Configure demo staff accounts from local environment | Dodadeni `.env` promenlivi i kod za bezbedno lokalno podesuvanje primer-smetki, bez lozinki vo Git. |
| `d2bd8ae` — Seed demo accounts from local environment once | Primer-smetkite se kreiraat vo prazna baza od `.env`, so hash-irani lozinki. |
| Named restaurant schema (ovaa promena) | Lice, Kujna, Shank, Dodatok, Masa, Narachka, StavkaNaNarachka, DodatokNaStavka; Artikl i Naplata; migracija so zachuvani podatoci, DB validacija na 001–099 i DBeaver pregledi. |

## Proverki i ogranicuvanja

- JavaScript sintaksata e proverena so `node --check`.
- Sveza SQLite baza e startuvana so migraciite; se provereni tabelite, pochetniot raspored i hash-iranjeto na primer-smetkite.
- Narachkite i pregledot se za lokalna rabota/LAN. Za produkcija so oddaleni lokacii treba centralna databaza, HTTPS, bekap i dopolnitelna bezbednosna proverka.

Proverka na imenovanata shema: `node tests/api/verify-schema.mjs`. Koristi posebna privremena baza i port 4199; proveruva svezi migracii, najava, narachka so dodatok i suma, dvojno prakjanje, naplata, restart i nedozvoleni shifri. Lokalnata postoechka baza e proverena so sporedba na site redovi pred/po migracijata i `PRAGMA foreign_key_check` / `integrity_check`.

## Мои маси / Сите маси

Над распоредот има две копчиња со број на маси. „Мои маси“ ги прикажува масите каде најавениот корисник има барем една активна, ненаплатена нарачка. „Сите маси“ ги прикажува сите активни маси, вклучувајќи слободни, за започнување нова нарачка. По наплата масата исчезнува од „Мои маси“. Ако два келнери имаат активни нарачки на иста маса, таа се појавува кај двајцата. Прикажаната сума е вкупната ненаплатена сума на масата. Изборот се памети по корисник во прелистувачот; при прва употреба се прикажуваат сите маси. Статусите и сопственоста се освежуваат преку постоечкото известување во живо.

Промена по commit `7215095`: додаден избор Мои маси / Сите маси, серверско определување на сопственоста од најавената сесија и проверки со два келнери и заедничка маса.

## Артикли: пребарување и слики

По commit `5c63052`: шифрите се помали и сиви; името и цената остануваат истакнати. За пребарување се користи исто правило во прелистувачот и серверот: латиница и кирилица, големи/мали букви, sh/ш, ch/ч, zh/ж и повторени букви. `espreso`, `espresso` и `еспресо` го наоѓаат „Еспресо“. Ова не е превод: различни зборови без заедничка транслитерација не се сметаат за исти.

Секој артикл има локална SVG илустрација, со посебни илустрации за почетните јадења, пијалаци и додатоци, и општа илустрација за нови артикли. Менаџерот/директорот во Ценовник може да избере „Смени слика“ и да прикачи PNG, JPEG, WebP или GIF до 1 MB. „Врати илустрација“ ја отстранува фотографијата. Фотографиите се локални податоци во Artikl.image_data, со image_version за освежување; не се испраќаат на надворешен сервис или GitHub. На друг компјутер се прикажуваат локалните илустрации додека не се внесат свои фотографии. Миграција 005 ги додава полињата еднаш при npm start, со зачувување на постоечките артикли и нарачки.

## PER миграција — по commit `530a302`

Стариот Node.js сервер при премин на 006 правеше SQLite backup со наставка `.before-per-...sqlite` покрај базата пред промената. Се зачувуваат сметките, хашираните лозинки, артиклите/сликите, количините, забелешките, историските цени и наплатите. Старите групи на нарачки се пренесуваат во нарачани редови во Narachka; Prakanje ги групира редовите од едно поднесување и спречува двојно зачувување. Старите наплатени нарачки се групираат во Smetka според масата и моментот на наплата. Ако историските суми не се совпаѓаат или наплатите се двосмислени, миграцијата се поништува.

Проверки: `node tests/api/verify-schema.mjs` и `node tests/api/verify-per.mjs`. Вториот тест проверува споделена маса, повеќе артикли, автор по ставка, датуми недостапни за келнер, M:N директор–маса, историски цени, паралелни нарачки, повторна наплата, релации и restart. Миграцијата дополнително е проверена врз копија од постоечката локална база.

## Детали за наплатена сметка

Во Преглед, секој ред во „Последни наплати“ и секоја платена сметка во „Сметки“ има копче „Види нарачано“. Тоа отвора посебна страница `/bills/ID` за конкретната сметка, со артикли, зачувани единечни цени, количини, додатоци по единица, забелешки, келнер по ставка и вкупно наплатено. Се прикажуваат и масата, отворањето, наплатата и лицето што наплатило. Истата маса може да има повеќе сметки; страницата секогаш го користи ID на избраната сметка.

Деталите се достапни само за најавен менаџер/директор преку `GET /api/bills/:id`. Директниот линк работи по освежување и најавување, а „Назад кон прегледот“ враќа на списокот. Ако за стара сметка нема целосни зачувани ставки, се прикажува јасна порака и оригиналниот наплатен износ.

Миграција 007 додава read-only views `SmetkaStavkiPregled` и `SmetkaDodatociPregled`, кои ги користат историските снимки во Narachka/DodatokNaNarachka. Не се менуваат износите или податоците на старите сметки. Проверка: `node tests/api/verify-bill-details.mjs`. Commit: `Add paid bill details and director-only employee profiles`.

## Податоци за вработени — само за директор

Во Корисници директорот гледа месечна плата во MKD, незадолжителна е-пошта и телефонски број за секое лице. При додавање вработен, платата и телефонот се задолжителни. Е-поштата може да е од кој било провајдер. „Измени податоци“ овозможува пополнување или промена на овие три полиња за постоечко лице.

Миграција 008 додава Lice.Plata (цел број во MKD стотинки), Lice.Email и Lice.TelefonskiBroj (текст, ги задржува + и почетните нули). Постоечките и иницијалните demo/bootstrap сметки остануваат со NULL додека директорот не ги пополни; не се внесуваат измислени податоци и најавата продолжува да работи. Во апликацијата се означени како непополнети.

Само директорот може да ги чита овие податоци преку GET /api/users или менува преку PATCH /api/users/:id. Најавувањето, /api/me, нарачките и сметките не ги содржат новите приватни полиња, ни за сопствениот профил на келнер или менаџер. Лозинките, улогите и нарачките не се менуваат при уредување на платата/контактите.

Платата се претвора од внесен децимален износ со точна целобројна пресметка, најмногу две децимали. Дозволени се точка или запирка. Телефонот прифаќа 7–15 цифри со +, празни места, загради и цртички. Проверки: node tests/api/verify-staff-details.mjs и node --experimental-vm-modules tests/ui/verify-staff-details-ui.mjs. Commit: `Add paid bill details and director-only employee profiles`.

## Продадени артикли и собирање на формата за вработен

Само директорот има „Продадени артикли“ во левото мени, веднаш под „Корисници“. Периоди: Денес (почетно), Овој месец и Цела историја. Датумите се пресметуваат според Europe/Skopje и моментот на наплата, вклучувајќи летно/зимско сметање на времето. Достапни се категорија и пребарување на латиница/кирилица.

Се собираат само зачуваните ставки од платени, неоткажани сметки. Секој производ има вкупна количина, промет и број сметки. Главните артикли и додатоците се посебни редови: количината на додатокот е број на главни артикли × додатоци по единица. Прометот на главниот артикл ја користи неговата историска цена, а додатоците ја додаваат својата вредност одделно, без двојно броење. Се прикажуваат и неактивните производи ако биле продадени. Производите се групираат по ArticleID со тековното име/шифра од ценовникот, а износите остануваат од зачуваните цени. Неплатените/откажаните нарачки не влегуваат. За стари сметки без целосни ставки има известување.

Миграција 009 додава read-only view ProdadeniArtikliPregled. API: GET /api/reports/products?period=today|month|all&kind=all|kitchen|bar|addon&q=... со серверска проверка за директор.

Во Корисници, „Додај вработен“ е затворена секција што се отвора/затвора со клик или тастатура. „Откажи“ го чисти внесот и ја затвора формата. По успешно додавање повторно е затворена; при грешка внесот останува. Известувањата за нарачки не ја ресетираат отворената форма.

Проверките се во tests/api/verify-product-sales.mjs и tests/ui/verify-product-sales-ui.mjs. Овие промени се вклучени во commit „Add manager-only item voids and shift closing“.


## Споредба на цени — само директор

Во левото мени има „Споредба на цени“. Почетно споредува со истиот датум пред пет години (29 февруари се сведува на 28 февруари кога е потребно). Може да се избере друг минат датум и да се пребарува артикл. Табелата прикажува стара/тековна цена во MKD, разлика, процент и извор со датум. X–Y дијаграмот го прикажува избраниот артикл со датум на X и цена на Y. Тоа е споредба на две состојби, не целосна дневна временска серија.

Се користат само зачувани податоци. Ако нема стара цена, пишува „Нема податок“, без измислена нула или процент. Миграција 010 создава IstorijaCeni и ја бележи сегашната цена со вистинскиот момент на миграцијата. Потоа SQL тригерите бележат нов артикл и секоја промена на Cena, вклучувајќи директна SQL промена преку DBeaver. Промена само на име/слика не додава нова цена. Историските снимки во нарачките остануваат зачувани.

За избраниот датум се зема последната дотогаш важечка цена од IstorijaCeni. Ако нема таква евиденција, може да се покаже последна цена од нарачка зачувана **на тој ден**, со извор „Зачувана нарачка“. Таа набљудувана цена не се пренесува на друг датум. Не се внесува вештачки ценовник од пред пет години. API: GET /api/reports/prices?date=YYYY-MM-DD&q=...; и екраните и API се достапни само за директор.

## Присуство со картичка — само директор

„Присуство“ е веднаш под „Продадени артикли“. Сè уште нема физички читач: пробниот внес на код постои само во директорскиот екран. Нема јавно киоск-страниче или чекирање во келнерскиот екран.

1. Најави се како директор и отвори Присуство → Картички за вработени.
2. Избери активен вработен и додели код, на пример CARD0001. Кодот е 3–128 латинични букви/цифри, со дозволени : и -, без празни места. Големи/мали букви се изедначуваат. Ознаката е незадолжителна. Ова е пример код за проба, не лозинка за најавување.
3. Во „Чекирање со картичка“ внеси го кодот и притисни Чекирај. Прво е влез, следно е излез. Нова евиденција за истото лице во рок од 3 секунди се игнорира. Повторување на исто барање по прекин на врска не прави втор настан.
4. Користи Денес / Овој месец / Цела историја и филтер по вработен за име, позиција, влез, излез, траење и состојба. Смените што го пресекуваат избраниот период се вклучени, со целото траење на смената. Се прикажуваат најновите 500 евиденции, со вкупниот број. „Присутни сега“ е за сите вработени.

Една активна картичка припаѓа на едно лице, а едно лице има најмногу една активна картичка и едно отворено присуство. Доделување нова картичка ја деактивира старата; изгубена картичка може да се замени и за време на смена. Самостојна деактивација бара претходен излез. Старите чекирања остануваат поврзани со првобитното лице и картичка. Неактивно лице може да заврши отворена смена, но не и да почне нова.

Миграција 011: Karticka, Prisustvo, Cekiranje, CekiranjeBaranje и view PrisustvoPregled. Кодовите се чуваат како SHA-256 hash, со последните четири знаци за препознавање; API не го враќа целиот код/hash. Серверот го определува времето во UTC, а приказот/периодите користат Europe/Skopje. Влез/излез, настанот и заштитата од повторено барање се зачувуваат во една трансакција. Ова е евиденција на присуство; нема автоматска пресметка на плата.

Director-only API: GET /api/attendance?period=today|month|all&personId=..., POST /api/attendance/cards, DELETE /api/attendance/cards/:id и POST /api/attendance/scan. Читач не е интегриран или тестиран; поврзувањето ќе зависи од избраниот модел.

## Проверки за споредба на цени и присуство

- node tests/api/verify-price-attendance.mjs — посебна привремена база и localhost:4191; права за сите улоги, вистински/недостасувачки историски цени, тригери, картички, наизменичен влез/излез, повторени барања, замена, смена преку полноќ, FK и restart.
- node --experimental-vm-modules tests/ui/verify-price-attendance-ui.mjs — директорско мени, табела/дијаграм без лажна нула, скриени кодови, празна евиденција, зачуван внес при грешка и заштита од задоцнет одговор по промена на екран.

При npm start миграциите 010 и 011 се применуваат еднаш; старите корисници, маси и нарачки се задржуваат. За DBeaver освежи ја истата SQLite конекција со F5: новите ентитети се под Tables, PrisustvoPregled под Views. Локалните податоци и резервни копии остануваат надвор од Git.


## Сторнирање — само менаџер

Келнерот усно му ја објаснува причината на менаџерот. Нема келнерски барања/одобрувања во апликацијата. Менаџерот избира Маси и нарачки → зафатена маса → Сторнирај кај конкретниот ред. Внесува задолжителна причина (3–300 знаци) и потврдува. Директорот и келнерот немаат дозвола да сторнираат, вклучително преку API.

Се сторнира **целиот ред, целата негова количина и сите додатоци**. Нема делумно сторно или враќање пари по наплата. Може да се сторнира само отворена, ненаплатена ставка. Оригиналниот ред, ценовните снимки, додатоците и авторот се задржуваат; Storno ја бележи причината, менаџерот, серверското време и оригиналната вредност. Повторено/истовремено праќање на истото барање не создава второ сторно.

Тековната сума се намалува точно со оригиналната вредност, вклучувајќи додатоци. Сторниран ред се прикажува означен со причина и вредност 0. Ако нема други активни редови, сметката се означува откажана и масата се ослободува без лажна наплата. На заедничка маса, келнер со само сторнирани ставки повеќе не ја гледа во Мои маси. Продадени артикли ги исклучува и сторнираните главни артикли и нивните додатоци; наплатената сметка ги задржува за увид, означени со 0 во наплатената сума.

Во менито „Сторнирања“, директорот и менаџерот гледаат историја по Денес / Овој месец / Цела историја, со пребарување, оригинален келнер, менаџер, причина, време и сторнирана вредност. Келнерите немаат пристап до општата историја.

## Затворање смена — само менаџер

1. Менаџерот отвора Затворање смена и **рачно избира почеток и крај**, во Europe/Skopje. Почетниот предлог е денес од полноќ до моментот на отворање. „Прикажи / освежи“ ги пресметува податоците за прикажаните датуми; крајот останува тој што е избран.
2. Прегледот покажува готово, картичка, незаведен начин и вкупно. По келнер се гледа наплатен промет со додатоци според авторот на ставката, количина на главни артикли и одделно сторнирана вредност/количина. Кај заедничка маса секој го добива својот дел од прометот. Табелата Наплати одделно го покажува лицето што ја евидентирало наплатата, дури и кога тоа е менаџер.
3. Сторнирањата се избираат според моментот на сторнирање. Тие веќе се исклучени од наплатениот промет и не се одземаат вторпат. Ако стара сметка нема целосни ставки, разликата се покажува како „Нераспределено — непотполна стара евиденција“, без измислен автор.
4. Отворени маси е состојбата **сега**, не историски пресек според крајот на периодот. При затворање таа состојба се зачувува со извештајот; масите остануваат отворени и нарачките продолжуваат.
5. „Затвори смена“ бара потврда и зачувува непроменлив извештај со менаџер и време. Отворањето од „Зачувани смени“ го покажува истиот извештај, без повторна пресметка по промена на ценовникот/имињата. Нема затворање празен период или период со крај во иднина. Почетокот е вклучен, крајот е исклучен, па соседни периоди може да се допираат без двојно броење.

Преклопени периоди не смеат да се затворат повторно. Секоја наплата може да припаѓа на најмногу една затворена смена. Зачувувањето на извештајот и врските со наплатите е во една трансакција. Серверот сам ги пресметува податоците; ако тие се смениле по прегледот, бара освежување. Повторено барање по прекин на врска го враќа истото затворање. Смените и нивните наплати се заштитени од измена/бришење; не може подоцна да се внесе наплата или сторно со датум во веќе затворен период.

И прегледот и затворањето смени се достапни **само на менаџерот**, без директорски или келнерски пристап. Ова е оперативен извештај за избран период и не го менува евидентирањето влез/излез на вработени.

При нова наплата интерфејсот задолжително бара Готово или Картичка. Naplata.Nacin ги чува cash/card; старите наплати остануваат unknown („Незаведен начин“). За компатибилност, стар клиент што не испраќа начин исто така се бележи како unknown. Системот не обработува банкарска трансакција: ова е евиденција на избраниот начин на наплата. Ако сумата се промени додека е отворен прозорецот за наплата, се бара повторно отворање за проверка.

Миграција 012 (migrations/012_voids_and_shifts.sql): Storno, Smena, SmenaNaplata, StornoPregled, Naplata.Nacin и ажурирани изведени пресметки. Постојните лозинки, маси, нарачки, додатоци и наплати се зачувуваат. При npm start се применува еднаш. Во DBeaver освежи ја конекцијата со F5.

API: POST /api/order-items/:id/void (менаџер), GET /api/voids (менаџер/директор), GET /api/shifts/preview, GET/POST /api/shifts и GET /api/shifts/:id (само менаџер). Периодот се испраќа како fromLocal/toLocal (YYYY-MM-DDTHH:mm:ss) во Europe/Skopje; серверот го претвора во UTC. Непостоечки/двосмислен час при промена на летно/зимско сметање се одбива со јасна порака.

Проверки: node tests/api/verify-operations.mjs и node --experimental-vm-modules tests/ui/verify-operations-ui.mjs. API тестот користи одделна база и порта 4192: дозволи, истовремени/повторени барања, причина, целосно сторно со додатоци, нето суми, ослободување маса, наплата, поделба по автор, избран период, DST, застарен преглед, непроменлив извештај, преклопување, FK/integrity и restart. UI тестот проверува улоги, дијалози, зачуван внес при грешка, избор на наплата, промена на период, зачувана смена и задоцнети одговори. За визуелната проверка се користи само посебна пробна база; нема внесени пробни сторнирања/затворања во вистинската база.

## Commit — 29.11.2026: Add manager-only item voids and shift closing

Во овој commit се вклучени сторнирање со причина само од менаџер, директорска/менаџерска историја, менаџерско затворање смена со рачен период, избор готово/картичка, непроменливи извештаи и заштита од повторени барања. Вклучени се и претходно подготвените продажни извештаи, споредба на историски цени, присуство со пробен внес на картичка и собирање на формата за додавање вработен. Миграции 009–012, документација и API/UI проверки се дел од испораката. Локалните бази, резервните копии, лозинките и пробните податоци не се дел од commit.

## Прередување на кодот — 06.12.2026

Големиот `app.js` е поделен на модули по функции во `public/js/features/`, со посебни `state.js`, API и навигација. Четирите inline CSS блока од `index.html` се издвоени во `public/styles/`, со истиот редослед и правила. Серверскиот код е поделен на рути, сервиси и конекција/миграции; коренскиот `server.mjs` останува влезна точка. Сликите се во `public/assets/`, а заедничките функции во `shared/`.

Командата `npm start`, `.env` променливите и `data/taverna.sqlite` остануваат исти. Овој запис ја опишува претходната Node.js верзија. Тековната Java верзија се гради со Maven. По прередувањето рестартирај го претходно отворениот сервер и освежи го прелистувачот.

Сите проверки: `npm test`. Само серверски: `npm run test:api`; само интерфејс: `npm run test:ui`. Постојните 12 проверки се преместени во `tests/api/` и `tests/ui/`. Додадени се проверки за HTTP вчитување на модулите/CSS и за келнерскиот тек низ вистинските модули. За објаснување на секоја папка и датотека види [docs/PROJECT-STRUCTURE.md](docs/PROJECT-STRUCTURE.md).

## Готовина — преглед на тековна сметка

На зафатена маса отвори „Наплати и ослободи маса“, па избери **„Готовина — преглед“**. Се прикажуваат сите активни ставки на масата, количините, цените од моментот на нарачување, додатоците, забелешките и вкупната сума. Сторнираните ставки се исклучени. „Освежи“ ги презема најновите ставки, вклучувајќи ги нарачките додадени од друг келнер.

„Печати ливче“ го отвора системскиот прозорец за печатење на прелистувачот. Ливчето е означено **„ПРЕГЛЕД НА СМЕТКА — НЕ Е ФИСКАЛНА СМЕТКА“** и „Нема евидентирана наплата“. Print изгледот го печати само ливчето, со ширина до 72 mm за печатач со соодветно избрана хартија; може да се зачува и како PDF. За физичко печатење треба инсталиран печатач во оперативниот систем. Нема директна интеграција со фискален уред или автоматско ESC/POS печатење.

Отворање, печатење, повторно печатење и откажување на прегледот **не ја менуваат базата**, не ја затвораат масата и не додаваат наплата во прометот/продадените артикли/смените. Нарачките остануваат зачувани во системот како неплатени. „Потврди вистинска наплата“ е посебно дејство: избор Готово или Картичка и „Наплати и ослободи“. Ова не издава фискална сметка.

API: `GET /api/tables/:id/preview`, достапен со најавена сесија. Користи една read-only трансакција за конзистентен преглед; не создава нова табела или миграција. При грешка/веќе затворена сметка печатењето е оневозможено до успешно освежување. Проверки: `node tests/api/verify-bill-preview.mjs` и `node --experimental-vm-modules tests/ui/verify-bill-preview-ui.mjs`.
