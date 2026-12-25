package mk.taverna.service;

import static mk.taverna.model.Row.of;
import static mk.taverna.validation.Api.MAX_MINOR;
import static mk.taverna.validation.Api.check;

import java.time.LocalDate;
import java.util.Set;
import mk.taverna.dto.response.PricesResponse;
import mk.taverna.dto.response.SalesResponse;
import mk.taverna.model.Row;
import mk.taverna.repository.Db;
import mk.taverna.repository.ReportsRepository;
import mk.taverna.util.Periods;
import mk.taverna.util.Products;
import org.springframework.stereotype.Service;

@Service
public class ReportsService {

  private final Db db;
  private final ReportsRepository repository;

  public ReportsService(Db db, ReportsRepository repository) {
    this.db = db;
    this.repository = repository;
  }

  public SalesResponse sales(String period, String kind, String q) {
    return salesOn(period, kind, q, LocalDate.now(Periods.ZONE));
  }

  public SalesResponse salesOn(String period, String kind, String q, LocalDate today) {
    Row range = Periods.sales(period, today);
    check(Set.of("all", "bar", "kitchen", "addon").contains(kind), 400, "Невалидна категорија.");
    check(q.strip().length() <= 100, 400, "Пребарувањето може да има најмногу 100 знаци.");
    String query = Products.key(q);
    String from = range.text("fromUtc"), to = range.text("toUtc");
    var products = repository.sales(from, to, kind);
    products.removeIf(r -> !Products.matches(r, query));
    long main = 0, addons = 0, total = 0;
    for (Row row : products) {
      Products.decorate(row);
      if ("addon".equals(row.get("category")))
        addons = Math.addExact(addons, row.number("quantity"));
      else main = Math.addExact(main, row.number("quantity"));
      total = Math.addExact(total, row.number("totalMinor"));
      check(
          main <= MAX_MINOR && addons <= MAX_MINOR && total <= MAX_MINOR,
          400,
          "Износите во избраниот период се преголеми.");
    }
    var summary =
        of(
            "mainQuantity",
            main,
            "addonQuantity",
            addons,
            "totalMinor",
            total,
            "productCount",
            products.size());
    long incomplete = repository.incompleteBills(from, to);
    return new SalesResponse(range, kind, q.strip(), products, summary, incomplete);
  }

  public PricesResponse prices(String date, String q) {
    LocalDate today = LocalDate.now(Periods.ZONE);
    LocalDate reference = date.isEmpty() ? today.minusYears(5) : LocalDate.parse(date);
    check(
        reference.getYear() >= 1000 && !reference.isAfter(today),
        400,
        "Избери валиден минат или денешен датум.");
    check(q.strip().length() <= 100, 400, "Пребарувањето може да има најмногу 100 знаци.");
    String query = Products.key(q);
    return db.tx(
        () -> {
          String from = Periods.midnight(reference), to = Periods.midnight(reference.plusDays(1));
          var products = repository.products();
          products.removeIf(r -> !Products.matches(r, query));
          int known = 0;
          for (Row product : products) {
            Products.decorate(product);
            Object id = product.get("id");
            Row old = repository.historicalPrice(id, to);
            if (old == null) old = repository.orderPrice(id, from, to);
            Long difference =
                old == null ? null : product.number("currentMinor") - old.number("price");
            if (old != null) known++;
            product.putAll(
                of(
                    "referenceMinor",
                    old == null ? null : old.get("price"),
                    "referenceSource",
                    old == null ? null : old.get("source"),
                    "referenceRecordedAt",
                    old == null ? null : old.get("recordedAt"),
                    "differenceMinor",
                    difference,
                    "percentChange",
                    old == null || old.number("price") == 0
                        ? null
                        : (double) difference / old.number("price") * 100));
          }
          return new PricesResponse(
              today.toString(),
              reference.toString(),
              Periods.ZONE.getId(),
              products,
              known,
              products.size() - known);
        });
  }
}
