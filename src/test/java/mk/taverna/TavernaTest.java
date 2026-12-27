package mk.taverna;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.file.Path;
import java.time.*;
import java.util.*;
import mk.taverna.config.DatabaseConfig;
import mk.taverna.config.Schema;
import mk.taverna.dto.request.CardRequest;
import mk.taverna.dto.request.FloorRequest;
import mk.taverna.dto.request.ManagementRequest;
import mk.taverna.dto.request.OrderRequest;
import mk.taverna.dto.request.PaymentRequest;
import mk.taverna.dto.request.PayrollRequest;
import mk.taverna.dto.request.StaffRequest;
import mk.taverna.dto.request.StockRequest;
import mk.taverna.dto.request.VenueRequest;
import mk.taverna.exception.Problem;
import mk.taverna.model.Row;
import mk.taverna.repository.AttendanceRepository;
import mk.taverna.repository.BillsRepository;
import mk.taverna.repository.CatalogRepository;
import mk.taverna.repository.Db;
import mk.taverna.repository.FloorRepository;
import mk.taverna.repository.InsightsRepository;
import mk.taverna.repository.ManagementRepository;
import mk.taverna.repository.OrderRepository;
import mk.taverna.repository.ReportsRepository;
import mk.taverna.repository.ShiftReportRepository;
import mk.taverna.repository.StaffRepository;
import mk.taverna.repository.StockRepository;
import mk.taverna.repository.VenueRepository;
import mk.taverna.service.AttendanceService;
import mk.taverna.service.BillsService;
import mk.taverna.service.CatalogService;
import mk.taverna.service.FloorService;
import mk.taverna.service.InsightsService;
import mk.taverna.service.ManagementService;
import mk.taverna.service.OrderService;
import mk.taverna.service.ReportsService;
import mk.taverna.service.ShiftReport;
import mk.taverna.service.StaffService;
import mk.taverna.service.StockService;
import mk.taverna.service.Updates;
import mk.taverna.service.VenueService;
import mk.taverna.util.Periods;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.env.*;

class TavernaTest {
  private final ObjectMapper json = new ObjectMapper();
  private final Row director = Row.of("id", 4);
  private Db db;

  @BeforeEach
  void create(@TempDir Path dir) throws Exception {
    StandardEnvironment env = new StandardEnvironment();
    Map<String, Object> settings = new HashMap<>();
    settings.put("SQLITE_PATH", dir.resolve("test.sqlite").toString());
    settings.put("taverna.demo", false);
    for (String role : List.of("KELNER1", "KELNER2", "MENADZER", "DIREKTOR"))
      settings.put("SEED_" + role + "_PASSWORD", UUID.randomUUID().toString());
    env.getPropertySources().addFirst(new MapPropertySource("test", settings));
    db = new Db(new DatabaseConfig().dataSource(env));
    new Schema(db, env).initialize();
  }

  @Test
  void inactiveProductsStayVisibleToStaffButCannotBeOrdered() {
    var repository = new CatalogRepository(db);
    var catalog = new CatalogService(repository, new Updates());
    var orders = new OrderRepository(db);
    for (String kind : List.of("kitchen", "addon")) {
      Row product = catalog.list(kind, "", false).products().get(0);
      long id = product.number("id");
      String code = product.get("code").toString();
      repository.setActive(0, id);
      assertTrue(catalog.list(kind, code, false).products().isEmpty());
      Row inactive = catalog.list(kind, code, true).products().get(0);
      assertEquals(false, inactive.get("active"));
      assertEquals(false, inactive.get("available"));
      assertNull(orders.product(kind.equals("addon"), id));
      repository.setActive(1, id);
      assertEquals(id, catalog.list(kind, code, false).products().get(0).number("id"));
    }
  }

  @Test
  void timeBoundaries() {
    Row spring = Periods.sales("today", LocalDate.of(2026, 3, 29));
    assertEquals("2026-03-28T23:00:00.000Z", spring.get("fromUtc"));
    assertEquals("2026-03-29T22:00:00.000Z", spring.get("toUtc"));
    Row autumn = Periods.sales("today", LocalDate.of(2026, 10, 25));
    assertEquals("2026-10-24T22:00:00.000Z", autumn.get("fromUtc"));
    assertEquals("2026-10-25T23:00:00.000Z", autumn.get("toUtc"));
    assertEquals(
        "2026-12-31T23:00:00.000Z",
        Periods.sales("month", LocalDate.of(2026, 12, 15)).get("toUtc"));
    assertEquals(
        "2026-11-29",
        Instant.parse("2026-11-28T23:30:00Z").atZone(Periods.ZONE).toLocalDate().toString());
    assertThrows(Problem.class, () -> Periods.shift("2026-03-29T02:30", "2026-03-29T04:00"));
    assertThrows(Problem.class, () -> Periods.shift("2026-10-25T02:30", "2026-10-25T04:00"));
  }

  @Test
  void employeeProfile() {
    var staff = new StaffService(new StaffRepository(db));
    var input = json.createObjectNode().put("phone", "+389 70 000 000");
    staff.update(1, json.convertValue(input.put("salary", "0"), StaffRequest.class));
    assertEquals(0, db.scalar("SELECT Plata FROM Lice WHERE LiceID=1"));
    staff.update(
        1,
        json.convertValue(
            input.put("salary", "35000,50").put("contactEmail", "staff@outlook.example"),
            StaffRequest.class));
    assertEquals(3500050, db.scalar("SELECT Plata FROM Lice WHERE LiceID=1"));
    staff.update(
        1,
        json.convertValue(input.put("salary", "1.01").put("contactEmail", ""), StaffRequest.class));
    assertNull(db.row("SELECT Email FROM Lice WHERE LiceID=1").get("Email"));
    for (String invalid : List.of("", "-1", "1.001", "NaN", "1e3", "9007199254740992"))
      assertThrows(
          Problem.class,
          () ->
              staff.update(1, json.convertValue(input.put("salary", invalid), StaffRequest.class)));
  }

  @Test
  void snapshotsAndAtomicRollback() throws Exception {
    var service =
        new OrderService(
            db,
            new OrderRepository(db),
            new ManagementRepository(db),
            new StockService(db, new StockRepository(db)));
    var order =
        json.readTree(
            """
            {"tableId":1,"idempotencyKey":"line-test","items":[
                {"productId":2,"quantity":2,"addons":[{"productId":9,"quantity":2}]},
                {"productId":5,"quantity":0}]}
            """);
    assertThrows(Problem.class, () -> service.create(1, OrderRequest.from(order)));
    assertEquals(0, db.scalar("SELECT COUNT(*) FROM Smetka"));
    ((ObjectNode) order.at("/items/1")).put("quantity", 1);
    service.create(1, OrderRequest.from(order));
    assertEquals(true, service.create(1, OrderRequest.from(order)).get("duplicate"));
    db.run("UPDATE Article SET Cena=100 WHERE Sifra=801");
    assertEquals(103000, service.preview(1).number("totalMinor"));
    service.pay(1, 1, json.convertValue(json.createObjectNode(), PaymentRequest.class));
    db.run("UPDATE Smetka SET NaplatenoNa='2026-11-28 23:00:00'");
    ReportsService reports = new ReportsService(db, new ReportsRepository(db));
    LocalDate day = LocalDate.of(2026, 11, 29);
    for (String period : List.of("today", "month", "all")) {
      Row summary = reports.salesOn(period, "all", "", day).summary();
      assertEquals(103000, summary.number("totalMinor"));
      assertEquals(4, summary.number("addonQuantity"));
      assertEquals(3, summary.number("mainQuantity"));
    }
    var yesterday = reports.salesOn("today", "all", "", day.minusDays(1));
    assertEquals(0, yesterday.summary().number("totalMinor"));
    assertTrue(db.rows("PRAGMA foreign_key_check").isEmpty());
  }

  @Test
  void serviceAndWarehouse() {
    var team =
        new ManagementService(
            db,
            new ManagementRepository(db),
            new OrderService(
                db,
                new OrderRepository(db),
                new ManagementRepository(db),
                new StockService(db, new StockRepository(db))),
            new Updates());
    var manager = Row.of("id", 3);
    var venue =
        new VenueService(
            db,
            new VenueRepository(db),
            new FloorService(db, new FloorRepository(db), new Updates()),
            new Updates());
    venue.save(
        "place",
        json.convertValue(
            json.createObjectNode()
                .put("tableId", 1)
                .put("room", 2)
                .put("shape", "wide")
                .put("x", 25)
                .put("y", 85)
                .put("size", 100)
                .put("seats", 5),
            VenueRequest.class));
    team.change(
        "zone",
        manager,
        json.convertValue(
            json.createObjectNode().put("room", 2).put("tableId", 0).put("person", 2),
            ManagementRequest.class));
    var service =
        new OrderService(
            db,
            new OrderRepository(db),
            new ManagementRepository(db),
            new StockService(db, new StockRepository(db)));
    assertTrue(
        service.tables(2).stream()
            .anyMatch(t -> t.number("room") == 2 && Boolean.TRUE.equals(t.get("isMine"))));
    team.team("2026-12");
    var stock = new StockService(db, new StockRepository(db));
    long item = db.scalar("SELECT ArticleID FROM Article WHERE Sifra=501");
    stock.change(
        "supplier",
        manager,
        json.convertValue(json.createObjectNode().put("name", "А"), StockRequest.class));
    stock.change(
        "stock",
        manager,
        json.convertValue(
            json.createObjectNode().put("name", "Кафе").put("unit", "g").put("minimum", 15),
            StockRequest.class));
    stock.change(
        "recipe",
        manager,
        json.convertValue(
            json.createObjectNode().put("stock", 1).put("product", item).put("qty", 8),
            StockRequest.class));
    var buy =
        json.createObjectNode()
            .put("stock", 1)
            .put("supplier", 1)
            .put("expiry", "2099-02-02")
            .put("cost", "120.50")
            .put("qty", 10);
    stock.change("buy", manager, json.convertValue(buy, StockRequest.class));
    var order = json.createObjectNode().put("tableId", 1).put("idempotencyKey", "test-order-key");
    var line = order.putArray("items").addObject().put("productId", 1).put("quantity", 2);
    team.change(
        "food",
        manager,
        json.convertValue(
            json.createObjectNode().put("product", 1).put("blocked", 1), ManagementRequest.class));
    assertThrows(Problem.class, () -> service.create(1, OrderRequest.from(order)));
    line.put("productId", item);
    long bill = service.create(1, OrderRequest.from(order)).number("billId");
    var discount =
        json.createObjectNode()
            .put("bill", bill)
            .put("kind", "fixed")
            .put("amount", "5.50")
            .put("gross", 18000)
            .put("reason", "Тест");
    team.change("discount", manager, json.convertValue(discount, ManagementRequest.class));
    assertEquals(17450, service.preview(1).number("totalMinor"));
    team.change(
        "discount",
        manager,
        json.convertValue(
            discount.put("kind", "percent").put("amount", "10"), ManagementRequest.class));
    assertEquals(16200, service.preview(1).number("totalMinor"));
    var pay = json.createObjectNode().put("expectedMinor", 16200);
    assertThrows(
        Problem.class, () -> service.pay(1, 1, json.convertValue(pay, PaymentRequest.class)));
    assertEquals(10, db.scalar("SELECT remaining FROM Partija"));
    assertEquals(0, db.scalar("SELECT COUNT(*) FROM Naplata"));
    stock.change(
        "buy",
        manager,
        json.convertValue(buy.put("expiry", "2098-01-01").put("qty", 12), StockRequest.class));
    assertEquals(
        16200, service.pay(1, 1, json.convertValue(pay, PaymentRequest.class)).number("paidMinor"));
    assertEquals(6, db.scalar("SELECT remaining FROM Partija WHERE id=1"));
    assertEquals(0, db.scalar("SELECT remaining FROM Partija WHERE id=2"));
    stock.change(
        "waste",
        manager,
        json.convertValue(
            json.createObjectNode().put("batch", 1).put("qty", 2).put("reason", "Влага"),
            StockRequest.class));
    assertEquals(4, db.scalar("SELECT remaining FROM Partija WHERE id=1"));
    stock.data();
    assertEquals(
        true,
        new BillsService(new BillsRepository(db)).details(bill).bill().get("historyComplete"));
    new BillsService(new BillsRepository(db)).history();
    new BillsService(new BillsRepository(db)).overview();
    var shift =
        new ShiftReport(new ShiftReportRepository(db), json)
            .generate(Row.of("fromUtc", "2000-01-01", "toUtc", "2099-01-01"))
            .report();
    var waiters = (List<?>) shift.get("byWaiter");
    assertEquals(1, waiters.size());
    assertEquals(16200, ((Row) waiters.getFirst()).number("totalMinor"));
    var today = LocalDate.now(Periods.ZONE).toString();
    var result =
        new InsightsService(db, new InsightsRepository(db)).compare(today, today, today, today);
    assertEquals(16200, result.current().number("revenue"));
  }

  @Test
  void plannedAndWorked() {
    db.run("UPDATE Lice SET Plata=80000 WHERE LiceID=1");
    var team =
        new ManagementService(
            db,
            new ManagementRepository(db),
            new OrderService(
                db,
                new OrderRepository(db),
                new ManagementRepository(db),
                new StockService(db, new StockRepository(db))),
            new Updates());
    var shift =
        json.createObjectNode()
            .put("person", 1)
            .put("start", "2026-12-01T09:00")
            .put("finish", "2026-12-01T17:00");
    team.change("plan", Row.of("id", 3), json.convertValue(shift, ManagementRequest.class));
    assertThrows(
        Problem.class,
        () ->
            team.change(
                "plan", Row.of("id", 3), json.convertValue(shift, ManagementRequest.class)));
    db.run(
        "INSERT INTO Prisustvo(LiceID,VlezNa,IzlezNa)"
            + " VALUES(1,'2026-12-01T08:00:00Z','2026-12-01T17:00:00Z')");
    var insights = new InsightsService(db, new InsightsRepository(db));
    insights.configure(
        json.convertValue(
            json.createObjectNode()
                .put("month", "2026-12")
                .put("person", 1)
                .put("rate", 50)
                .put("bonus", 10),
            PayrollRequest.class));
    for (Object obj : (List<?>) insights.wages("2026-12").people()) {
      Row r = (Row) obj;
      if (r.number("id") == 1) assertEquals(96000, r.number("total"));
    }
  }

  private Clock at(String value) {
    return Clock.fixed(Instant.parse(value), ZoneOffset.UTC);
  }

  @Test
  void attendanceCrossingMidnight() {
    var attendance = new AttendanceService(db, new AttendanceRepository(db));
    var card = json.createObjectNode().put("personId", 2).put("cardCode", "CARD000002");
    attendance.assign(director, json.convertValue(card, CardRequest.class));
    card.put("requestKey", UUID.randomUUID().toString());
    Row first =
        attendance.scanAt(
            director, json.convertValue(card, CardRequest.class), at("2026-11-28T22:50:00Z"));
    assertEquals("in", first.get("action"));
    card.put("requestKey", UUID.randomUUID().toString());
    for (int seconds : List.of(1, 10)) {
      var time = at("2026-11-28T22:50:00Z");
      Row replay =
          attendance.scanAt(
              director,
              json.convertValue(card, CardRequest.class),
              Clock.offset(time, Duration.ofSeconds(seconds)));
      assertEquals(true, replay.get("ignored"));
      assertEquals("in", replay.get("action"));
    }
    card.put("cardCode", "REPLACE0002");
    long id =
        attendance.assign(director, json.convertValue(card, CardRequest.class)).number("cardId");
    card.put("requestKey", UUID.randomUUID().toString());
    for (String when : List.of("2026-11-28T22:50:02Z", "2026-11-28T22:50:12Z"))
      assertEquals(
          true,
          attendance
              .scanAt(director, json.convertValue(card, CardRequest.class), at(when))
              .get("ignored"));
    assertThrows(Problem.class, () -> attendance.revoke(id));
    card.put("requestKey", UUID.randomUUID().toString());
    Row last =
        attendance.scanAt(
            director, json.convertValue(card, CardRequest.class), at("2026-11-28T23:10:00Z"));
    assertEquals("out", last.get("action"));
    assertEquals(first.get("sessionId"), last.get("sessionId"));
    var report = attendance.reportAt("today", "2", at("2026-11-29T12:00:00Z"));
    JsonNode rows = json.valueToTree(report.records());
    assertEquals(1, rows.size());
    assertEquals(1200, rows.at("/0/durationSeconds").asInt());
    assertFalse(rows.at("/0/onSite").asBoolean());
    assertEquals(true, attendance.revoke(id).get("ok"));
    card.put("requestKey", UUID.randomUUID().toString());
    assertThrows(
        Problem.class, () -> attendance.scan(director, json.convertValue(card, CardRequest.class)));
    attendance.assign(director, json.convertValue(card.put("personId", 1), CardRequest.class));
    assertEquals(
        2,
        db.scalar(
            "SELECT COUNT(*) FROM Cekiranje WHERE LiceID=2 AND PrisustvoID=?",
            first.get("sessionId")));
  }

  @Test
  void floorRevisionAndAtomicSave() throws Exception {
    var editor = new FloorService(db, new FloorRepository(db), new Updates());
    var input = json.createObjectNode();
    long version = db.scalar("SELECT version FROM FloorRevision");
    input.put("version", version).put("room", -1);
    var rooms = input.putArray("rooms");
    for (Row r : db.rows("SELECT id,name FROM Prostor")) rooms.add(json.valueToTree(r));
    rooms.addObject().put("id", -1).put("name", "Надвор");
    input
        .putArray("tables")
        .addObject()
        .put("id", -2)
        .put("room", -1)
        .put("type", "O")
        .put("number", 77)
        .put("x", 100)
        .put("y", 200)
        .put("shape", "round")
        .put("seats", 3)
        .put("size", 90);
    var zone =
        input
            .putArray("marks")
            .addObject()
            .put("room", -1)
            .put("kind", "zone")
            .put("name", "Градина")
            .put("x", 20)
            .put("y", 30)
            .put("x2", 9999)
            .put("y2", 400);
    assertThrows(
        Problem.class, () -> editor.save(json.convertValue(input, FloorRequest.class), director));
    assertEquals(3, db.scalar("SELECT count(*) FROM Prostor"));
    assertEquals(5, db.scalar("SELECT count(*) FROM Masa"));
    assertEquals(version, db.scalar("SELECT version FROM FloorRevision"));
    zone.put("x2", 500);
    long room = editor.save(json.convertValue(input, FloorRequest.class), director).room();
    assertEquals(room, db.scalar("SELECT room FROM FloorMark WHERE name='Градина'"));
    assertEquals(
        room,
        db.scalar(
            "SELECT room FROM PozicijaMasa p JOIN Masa m ON p.tableId=m.MasaID WHERE m.Tip='O' AND"
                + " m.Broj=77"));
    assertEquals(
        409,
        assertThrows(
                Problem.class,
                () -> editor.save(json.convertValue(input, FloorRequest.class), director))
            .status);
    assertTrue(db.rows("PRAGMA foreign_key_check").isEmpty());
  }

  @Test
  void deleteRoomPreservesTablesAndRejectsMissingTransfer() {
    var editor = new FloorService(db, new FloorRepository(db), new Updates());
    db.run("INSERT INTO Prostor(name) VALUES('Градина')");
    db.run("INSERT INTO FloorMark(room,kind,x,y,x2,y2,name) VALUES(4,'label',20,30,20,30,'Влез')");
    long table = db.scalar("SELECT MasaID FROM Masa WHERE Tip='O' LIMIT 1");
    db.run("INSERT INTO PozicijaMasa VALUES(?,4,80,80,'round',100,4)", table);
    db.run("INSERT INTO Smetka(MasaID) VALUES(?)", table);
    var body =
        json.createObjectNode()
            .put("room", 1)
            .put("version", db.scalar("SELECT version FROM FloorRevision"));
    var rooms = body.putArray("rooms");
    for (Row r : db.rows("SELECT id,name FROM Prostor WHERE id<=3")) rooms.add(json.valueToTree(r));
    var tables = body.putArray("tables");
    body.putArray("marks");
    assertThrows(
        Problem.class, () -> editor.save(json.convertValue(body, FloorRequest.class), director));
    body.putArray("deletedRooms").add(1);
    assertThrows(
        Problem.class, () -> editor.save(json.convertValue(body, FloorRequest.class), director));
    body.putArray("deletedRooms").add(4);
    assertThrows(
        Problem.class, () -> editor.save(json.convertValue(body, FloorRequest.class), director));
    assertEquals(1, db.scalar("SELECT count(*) FROM FloorMark WHERE room=4"));
    tables
        .addObject()
        .put("id", table)
        .put("room", 1)
        .put("shape", "wide")
        .put("x", 70)
        .put("y", 120)
        .put("size", 100)
        .put("seats", 4);
    editor.save(json.convertValue(body, FloorRequest.class), director);
    assertEquals(0, db.scalar("SELECT count(*) FROM Prostor WHERE id=4"));
    assertEquals(0, db.scalar("SELECT count(*) FROM FloorMark WHERE room=4"));
    assertEquals(1, db.scalar("SELECT count(*) FROM Smetka WHERE MasaID=?", table));
    assertEquals(
        1,
        db.scalar(
            "SELECT count(*) FROM PozicijaMasa WHERE tableId=? AND room=1 AND shape='round'",
            table));
    for (Row t :
        new OrderService(
                db,
                new OrderRepository(db),
                new ManagementRepository(db),
                new StockService(db, new StockRepository(db)))
            .tables(1))
      assertEquals(
          Map.of("O", "round", "K", "square", "P", "wide").get(t.text("type")), t.text("shape"));
    assertTrue(db.rows("PRAGMA foreign_key_check").isEmpty());
  }

  @Test
  void replaceSeedRoomsAndKeepUnplacedTablesVisible() {
    var editor = new FloorService(db, new FloorRepository(db), new Updates());
    var orders =
        new OrderService(
            db,
            new OrderRepository(db),
            new ManagementRepository(db),
            new StockService(db, new StockRepository(db)));
    var body =
        json.createObjectNode()
            .put("room", -1)
            .put("version", db.scalar("SELECT version FROM FloorRevision"));
    body.putArray("tables");
    body.putArray("marks");
    body.putArray("deletedRooms").add(1).add(2).add(3);
    var rooms = body.putArray("rooms");
    assertThrows(
        Problem.class, () -> editor.save(json.convertValue(body, FloorRequest.class), director));
    assertEquals(3, db.scalar("SELECT count(*) FROM Prostor"));
    rooms.addObject().put("id", -1).put("name", "Внатре");
    long room = editor.save(json.convertValue(body, FloorRequest.class), director).room();
    assertTrue(room > 3);
    assertEquals(1, db.scalar("SELECT count(*) FROM Prostor"));
    assertEquals(5, orders.tables(1).size());
    assertTrue(orders.tables(1).stream().allMatch(t -> t.number("room") == room));
    var team =
        new ManagementService(
            db,
            new ManagementRepository(db),
            new OrderService(
                db,
                new OrderRepository(db),
                new ManagementRepository(db),
                new StockService(db, new StockRepository(db))),
            new Updates());
    team.change(
        "zone",
        Row.of("id", 3),
        json.convertValue(
            json.createObjectNode().put("person", 1).put("room", room).put("tableId", 0),
            ManagementRequest.class));
    assertEquals(5, db.scalar("SELECT COUNT(*) FROM Reon"));
    assertTrue(db.rows("PRAGMA foreign_key_check").isEmpty());
  }
}
