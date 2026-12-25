package mk.taverna.service;

import static mk.taverna.model.Row.of;
import static mk.taverna.validation.Api.MAX_MINOR;
import static mk.taverna.validation.Api.check;

import java.util.*;
import mk.taverna.dto.request.OrderRequest;
import mk.taverna.dto.request.PaymentRequest;
import mk.taverna.model.DiningTable;
import mk.taverna.model.Row;
import mk.taverna.repository.Db;
import mk.taverna.repository.ManagementRepository;
import mk.taverna.repository.OrderRepository;
import org.springframework.stereotype.Service;

@Service
public final class OrderService {

  private final Db db;
  private final OrderRepository repository;
  private final ManagementRepository management;
  private final StockService stock;

  public OrderService(
      Db db, OrderRepository repository, ManagementRepository management, StockService stock) {
    this.db = db;
    this.repository = repository;
    this.management = management;
    this.stock = stock;
  }

  public List<Row> tables(long waiterId) {
    var tables = repository.tables(waiterId);
    for (Row t : tables) {
      t.put("isMine", t.get("isMine") != null && t.flag("isMine"));
    }
    return tables;
  }

  public DiningTable table(long id) {
    DiningTable result = repository.findTable(id);
    check(result != null, 404, "Масата не е пронајдена.");
    return result;
  }

  private record Batch(Row details, List<Row> items) {}

  public List<Row> orders(long id, boolean showTime) {
    var batches = new LinkedHashMap<String, Batch>();
    for (Row line : repository.activeItems(id)) {
      Batch batch =
          batches.computeIfAbsent(
              line.text("Prakanje"),
              k -> {
                List<Row> items = new ArrayList<>();
                Row result =
                    of(
                        "id",
                        line.get("NarachkaID"),
                        "billId",
                        line.get("SmetkaID"),
                        "waiterId",
                        line.get("KelnerID"),
                        "waiter",
                        line.get("KelnerIme"),
                        "totalMinor",
                        0,
                        "items",
                        items);
                if (showTime) result.put("createdAt", line.get("DodadenoNa"));
                return new Batch(result, items);
              });
      batch.details.put("totalMinor", batch.details.number("totalMinor") + line.number("Vkupno"));
      var item = basicItem(line);
      item.putAll(
          of(
              "lineNo",
              line.get("RedenBroj"),
              "waiterId",
              line.get("KelnerID"),
              "waiter",
              line.get("KelnerIme"),
              "voided",
              line.flag("Stornirana"),
              "voidReason",
              line.get("StornoPrichina"),
              "voidedBy",
              line.get("StornoMenager"),
              "imageUrl",
              line.flag("HasPhoto")
                  ? "/api/products/"
                      + line.get("ArticleID")
                      + "/image?v="
                      + line.get("SlikaVerzija")
                  : "",
              "addons",
              addons(line)));
      batch.items.add(item);
    }
    return batches.values().stream().map(Batch::details).toList();
  }

  private Row basicItem(Row line) {
    return of(
        "id",
        line.get("NarachkaID"),
        "code",
        line.get("SifraPriNaracka"),
        "name",
        line.get("ImePriNaracka"),
        "unitMinor",
        line.get("CenaPriNaracka"),
        "quantity",
        line.get("BrojNaArtikli"),
        "note",
        line.get("Komentar"));
  }

  private List<Row> addons(Row line) {
    return repository.addons(line.get("NarachkaID"));
  }

  public Row preview(long tableId) {
    check(tableId > 0 && tableId <= MAX_MINOR, 400, "Невалидна маса.");
    return db.tx(
        () -> {
          DiningTable table = table(tableId);
          Row bill = repository.openBill(tableId);
          check(bill != null, 409, "Масата нема активна сметка за преглед.");
          List<Row> items = new ArrayList<>();
          long total = 0;
          for (Row line : repository.previewItems(bill.get("SmetkaID"))) {
            Row item = basicItem(line);
            var extras = addons(line);
            long unit = item.number("unitMinor");
            for (Row extra : extras) {
              extra.remove("id");
              unit =
                  Math.addExact(
                      unit,
                      Math.multiplyExact(extra.number("unitMinor"), extra.number("quantity")));
            }
            long amount = Math.multiplyExact(unit, item.number("quantity"));
            total = Math.addExact(total, amount);
            item.putAll(of("addons", extras, "totalMinor", amount));
            items.add(item);
          }
          check(
              !items.isEmpty() && total <= MAX_MINOR && total == bill.number("Vkupno"),
              409,
              "Сумата на сметката не се совпаѓа со ставките. Освежи го прегледот.");
          long cut = management.discount(bill.number("SmetkaID"), total);
          return of(
              "tableId",
              tableId,
              "tableLabel",
              table.label(),
              "billId",
              bill.get("SmetkaID"),
              "items",
              items,
              "discountMinor",
              cut,
              "totalMinor",
              total - cut,
              "paid",
              false,
              "fiscal",
              false);
        });
  }

  private record Product(long id, long code, String name, long price, long quantity) {}

  private Product product(long id, long quantity, boolean addon) {
    Row article = repository.product(addon, id);
    check(
        article != null && quantity >= 1 && quantity <= 999,
        400,
        "Артикл или количина не се валидни.");
    return new Product(
        id, article.number("Sifra"), article.text("Ime"), article.number("Cena"), quantity);
  }

  public Row create(long waiter, OrderRequest body) {
    long tableId = body.tableId();
    var items = body.items();
    String key = body.idempotencyKey();
    return db.tx(
        () -> {
          Row prior = repository.previousOrder(key);
          if (prior != null) {
            check(
                prior.number("MasaID") == tableId && prior.number("KelnerID") == waiter,
                409,
                "Барањето веќе е искористено.");
            return of("orderId", prior.get("NarachkaID"), "duplicate", true);
          }
          table(tableId);
          Row bill = repository.openBill(tableId);
          long billId = bill == null ? repository.createBill(tableId) : bill.number("SmetkaID");
          long total = bill == null ? 0 : bill.number("Vkupno");
          long first = 0;
          int lineNo = 0;
          for (var line : items) {
            Product article = product(line.productId(), line.quantity(), false);
            var extras = line.addons();
            String note = line.note();
            long id =
                repository.insertItem(
                    billId,
                    tableId,
                    waiter,
                    article.id,
                    article.quantity,
                    note.substring(0, Math.min(note.length(), 160)),
                    article.code,
                    article.name,
                    article.price,
                    key,
                    ++lineNo);
            if (lineNo == 1) first = id;
            long unit = article.price;
            for (var extra : extras) {
              Product add = product(extra.productId(), extra.quantity(), true);
              unit = Math.addExact(unit, Math.multiplyExact(add.price, add.quantity));
              repository.insertAddon(id, add.id, add.quantity, add.code, add.name, add.price);
            }
            total = Math.addExact(total, Math.multiplyExact(unit, article.quantity));
            check(total <= MAX_MINOR, 400, "Износот е преголем.");
          }
          check(repository.billTotal(billId) == total, 409, "Неусогласен износ на сметката.");
          return of("orderId", first, "billId", billId, "duplicate", false);
        });
  }

  public Row pay(long tableId, long userId, PaymentRequest input) {
    String method = input.paymentMethod();
    check(Set.of("cash", "card", "unknown").contains(method), 400, "Избери готово или картичка.");
    return db.tx(
        () -> {
          Row bill = repository.openBill(tableId);
          check(bill != null && bill.number("Vkupno") > 0, 400, "Нема активна сметка за наплата.");
          long billId = bill.number("SmetkaID"), total = bill.number("Vkupno");
          check(
              input.expectedBillId() == null || input.expectedBillId() == billId,
              409,
              "Отворената сметка на масата се промени. Отвори ја наплатата повторно.");
          long discount = management.discount(billId, total);
          check(
              input.expectedMinor() == null || input.expectedMinor() == total - discount,
              409,
              "Сумата на масата се промени. Отвори ја наплатата повторно.");
          check(
              repository.itemsTotal(billId) == total,
              409,
              "Сумата на сметката не се совпаѓа со ставките.");
          stock.consume(billId, userId);
          total -= discount;
          repository.applyDiscount(discount, billId);
          repository.markPaid(total, billId);
          repository.recordPayment(billId, userId, total, method);
          return of("paidMinor", total, "billId", billId);
        });
  }
}
