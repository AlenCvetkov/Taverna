# Договорен PER модел

Миграција: `migrations/006_per_schema.sql`, применета атомски преку `src/main/java/mk/taverna/Schema.java`. PK означува примарен клуч, FK надворешен клуч. За прецизност, сите парични полиња се цели броеви во MKD стотинки: `9000` = `90 ден.`

## Ентитети

| Табела | Клучеви | Други полиња |
|---|---|---|
| Lice | LiceID PK | Ime, KorisnickoIme UNIQUE, Pozicija, Sol, LozinkaHash, Aktiven, KreiranNa, Sifra UNIQUE, Plata, Email, TelefonskiBroj |
| Kelner | KelnerID PK/FK → Lice.LiceID | Pozicija='waiter' |
| Menager | MenagerID PK/FK → Lice.LiceID | Pozicija='manager' |
| Direktor | DirektorID PK/FK → Lice.LiceID | Pozicija='director' |
| Article | ArticleID PK | Sifra UNIQUE, Ime, Cena, Kategorija, Aktiven, Slika, SlikaVerzija |
| Kujna | ArticleID PK/FK → Article | Sifra 800–899, Kategorija='kitchen' |
| Shank | ArticleID PK/FK → Article | Sifra 501–599, Kategorija='bar' |
| Dodatok | ArticleID PK/FK → Article | Sifra 200–299, Kategorija='addon' |
| Masa | MasaID PK | Tip O/K/P, Broj 1–99, Aktivna; UNIQUE(Tip,Broj) |
| Smetka | SmetkaID PK, MasaID FK → Masa | Plateno, Otkazana, DatumVreme, NaplatenoNa, Vkupno |
| Narachka | NarachkaID PK; SmetkaID/MasaID FK → Smetka; KelnerID FK → Kelner; ArticleID FK → Article | BrojNaArtikli, Komentar, SifraPriNaracka, ImePriNaracka, CenaPriNaracka, DodadenoNa, Prakanje, RedenBroj |
| DodatokNaNarachka | DodatokNaNarachkaID PK; NarachkaID FK → Narachka; ArticleID FK → Dodatok | BrojPoEdinica, SifraPriNaracka, ImePriNaracka, CenaPriNaracka |
| Naplata | NaplataID PK; SmetkaID UNIQUE/FK → Smetka; PrimilLiceID FK → Lice | Iznos, DatumVreme |

`DodatokNaNarachkaID` е внатрешен идентификатор: овозможува две посебно додадени ставки со ист додаток, без автоматско спојување. `Prakanje` е техничкиот клуч на едно притискање „Заврши нарачка“, а не посебен ентитет. Комбинацијата Prakanje/RedenBroj е единствена.

Келнерската Sifra се чува како текст `001`–`099`, независно од KelnerID. Подтиповите се создаваат автоматски. Составните FK и CHECK ограничувања спречуваат едно лице да има две позиции или еден артикл две категории. Article ги чува заедничките име, цена и активност. Подоцнежна промена на ценовникот не ги менува снимките во нарачаните редови.

## Именувани релации

| Релација | Клучеви и кардиналност |
|---|---|
| Izbira | PK(KelnerID,MasaID), двата FK; Kelner N:M Masa |
| Pristap | PK(MenagerID,DirektorID,SmetkaID), сите FK; тернарна M:N:P |
| MenuvaDirektorMasa | PK(DirektorID,MasaID), двата FK; Direktor M:N Masa |
| Dodal | NarachkaID PK/FK, KelnerID FK; Kelner 1:N Narachka |
| Pregled | SmetkaID PK/FK, MasaID FK; Masa 1:N Smetka |
| MenuvaMasaNarachka | NarachkaID PK/FK, MasaID FK; Masa 1:N Narachka |
| PovekjeNarachki | NarachkaID PK/FK, SmetkaID FK; Smetka 1:N Narachka |
| Prikazuva | NarachkaID PK/FK, ArticleID FK; Article 1:N Narachka |
| ImaDodatok | DodatokNaNarachkaID PK/FK, NarachkaID FK; Narachka 1:N DodatokNaNarachka |
| SeOdnesuvaNaDodatok | DodatokNaNarachkaID PK/FK, ArticleID FK → Dodatok; Dodatok 1:N DodatokNaNarachka |

И 1:N релациите се експлицитни табели, по барањето за дијаграмот. Се создаваат автоматски со тригери. Составните FK ја проверуваат нивната согласност со ентитетите: нарачката не може да покажува на различна маса од сопствената сметка, ниту Dodal да наведува друг автор.

`Izbira` го евидентира изборот на маса и не ја зафаќа масата. „Мои маси“ се изведува од сопствените редови во отворените сметки, па масата може да се појави кај повеќе келнери. `MenuvaDirektorMasa` се пополнува при создавање/измена на маса од директор; историски измени за кои нема евиденција не се измислуваат.

`Pristap` ги поврзува постоечките менаџери, директори и сметки според тернарниот модел. Тоа не бара истовремено најавување на двајцата: апликацијата дозволува секој активен менаџер/директор самостојно да ги прегледува сметките. Ако сè уште нема менаџер, директорот има преглед преку својата улога. Нови административни сметки автоматски ги добиваат соодветните поврзувања.

## Изведени атрибути и однесување

- `MasaPregled.SlobodnaZafatena`: постои отворена сметка → Zafatena; инаку Slobodna.
- `MasaPregled.TekovnaCena`: збир од неплатените редови и нивните додатоци.
- `NarachkaPregled.Vkupno`: BrojNaArtikli × (CenaPriNaracka + збир на додатоци × BrojPoEdinica).
- `SmetkaPregled.TraenjeSekundi`: од отворањето до наплатата, или до тековниот момент додека е отворена.

Една маса има повеќе сметки низ времето и најмногу една отворена сметка во моментот. Ставките, додатоците, релациите и сумата се зачувуваат во една трансакција. Наплатата ја затвора сметката и ја ослободува масата; редовите се задржуваат. Затворените редови и ценовните снимки се заштитени од измена. Секој нарачан ред има автор преземен од најавената сесија. Само келнер додава редови; менаџерот има преглед/ценовник/наплата, директорот преглед/ценовник/корисници/маси.

## DBeaver

Поврзи го локалниот `data/taverna.sqlite`. По миграцијата избери ја конекцијата и F5. Под Tables се сите ентитети и именувани релации; под Views се изведените атрибути. Селектирај ги доменските табели и отвори ER Diagram за FK врските. `Arhiva_*` ги содржат записите од првото издание и не се дел од тековниот модел. При директни SQL измени користи `PRAGMA foreign_keys=ON` во таа конекција.

Пред надградба зачувај резервна копија. Java работи со постојни PER бази од верзија 6 до 12 и со нови бази. Базите, резервните копии, лозинките и локалните фотографии не се пуштаат на GitHub. Достапни проверки: `node tests/api/verify-schema.mjs` и `node tests/api/verify-per.mjs`.

Миграција 008: Plata е месечна плата во MKD стотинки, Email е незадолжителна, TelefonskiBroj е текст. Трите полиња се достапни само на директорот во апликацијата/API. NULL се задржува за старите/иницијалните сметки до пополнување, додека додавање ново лице преку апликацијата задолжително бара плата и телефон.

Миграција 009: ProdadeniArtikliPregled е изведен преглед на продадени главни артикли и додатоци, со количини и историски износи. Нема нови ентитети или дуплирана продажна евиденција. Само директорот добива агрегирани податоци преку /api/reports/products.


## Историја на цени и присуство (010–011)

| Табела | Клучеви | Податоци / релации |
|---|---|---|
| IstorijaCeni | CenaID PK; ArticleID FK → Article; VnesolLiceID nullable FK → Lice | Cena во MKD стотинки, VaziOd, Izvor, ZapisanoNa. Article 1:N IstorijaCeni; автоматски тековен почетен запис и нов запис при промена на цена. Историски датуми не се измислуваат. |
| Karticka | KartickaID PK; LiceID FK → Lice; DodelilDirektorID FK → Direktor | KodHash, Oznaka, PosledniZnaci, Aktivna, DodelenaNa, DeaktiviranaNa. Lice 1:N картички низ времето, најмногу една активна; активен код единствен. |
| Prisustvo | PrisustvoID PK; LiceID FK → Lice | VlezNa, IzlezNa nullable; Lice 1:N Prisustvo, најмногу едно отворено. Излезот е по/истовремено со влезот. |
| Cekiranje | CekiranjeID PK; (PrisustvoID,LiceID) FK → Prisustvo; (KartickaID,LiceID) FK → Karticka; EvidentiralDirektorID FK → Direktor | Vid in/out, Vreme. По еден влез и излез за сесија. Составните FK спречуваат мешање на вработениот со туѓа картичка/присуство. |
| CekiranjeBaranje | BaranjeID PK; CekiranjeID FK → Cekiranje; DirektorID FK → Direktor | KodHash на поднесениот код; техничка заштита од повторување. Истото барање враќа ист настан; повеќе игнорирани дупликати може да водат до ист настан. |

PrisustvoPregled изведува име/позиција/шифра, присутност и траење од Prisustvo + Lice. Периодите во API вклучуваат смени што преминуваат преку полноќ. Новите табели не ги менуваат договорените ентитети/релации за масите, нарачките и сметките. Само директорот има пристап преку апликацијата и API; засега кодот се внесува рачно во неговиот екран.


## Сторнирање и затворање смена (012)

| Табела | Клучеви | Други полиња / релации |
|---|---|---|
| Storno | StornoID PK; NarachkaID UNIQUE/FK → Narachka; MenagerID FK → Menager | Prichina, DatumVreme UTC, Iznos во MKD стотинки, BaranjeID UNIQUE. Narachka 1:0..1 Storno; Menager 1:N Storno. Целиот ред и неговите додатоци се задржуваат. |
| Smena | SmenaID PK; MenagerID FK → Menager | Od/Do UTC (рачно избран интервал), ZatvorenaNa, BaranjeID UNIQUE, Izveshtaj JSON со пресметан и зачуван извештај. Menager 1:N Smena. Периодите не се преклопуваат. |
| SmenaNaplata | (SmenaID, NaplataID) PK; SmenaID FK → Smena; NaplataID UNIQUE/FK → Naplata | Smena 1:N Naplata преку експлицитната врска; една наплата припаѓа на најмногу една смена. Припадноста мора да одговара на периодот и зачуваниот извештај. |
| Naplata (нов атрибут) | постојните PK/FK се задржани | Nacin: cash/card/unknown; историските наплати се unknown, без претпоставен начин. |

NarachkaPregled го задржува редот и изведува Stornirana; Vkupno е 0 за сторниран ред. SQL тригерот ја пресметува Smetka.Vkupno по сторно и ја откажува сметката ако сите редови се сторнирани, со што MasaPregled ја ослободува масата. ProdadeniArtikliPregled ги исклучува сторнираните главни редови и нивните додатоци. StornoPregled ги поврзува причината/времето со оригиналниот келнер, менаџер, маса и артикл.

Storno/Smena/SmenaNaplata се заштитени од UPDATE/DELETE. Наплатите во затворена смена не се менуваат, а ретроактивна наплата/сторно во затворен период е забранета. Оригиналните ценовни снимки и релациите од PER моделот не се бришат. Нема нова релација за келнерско барање: само менаџерот директно сторнира со причина. Директорот има read-only историја на сторнирања; менаџерот единствен има пристап до смените во UI/API.
