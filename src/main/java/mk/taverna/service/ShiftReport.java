package mk.taverna.service;

import static mk.taverna.model.Row.of;
import static mk.taverna.validation.Api.MAX_MINOR;
import static mk.taverna.validation.Api.check;
import static mk.taverna.validation.Api.sha256;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.*;
import mk.taverna.model.Row;
import mk.taverna.repository.ShiftReportRepository;
import mk.taverna.util.Periods;
import org.springframework.stereotype.Service;

@Service
public final class ShiftReport {

  private final ShiftReportRepository repository;
  private final ObjectMapper json;

  public ShiftReport(ShiftReportRepository repository, ObjectMapper json) {
    this.repository = repository;
    this.json = json;
  }

  public String encode(Row report) {
    try {
      return json.writeValueAsString(report);
    } catch (JsonProcessingException e) {
      throw new IllegalStateException(e);
    }
  }

  private Row person(Map<Long, Row> people, Long id, String name, Object code) {
    return people.computeIfAbsent(
        id,
        ignored ->
            of(
                "waiterId",
                id,
                "name",
                name,
                "code",
                code,
                "cashMinor",
                0,
                "cardMinor",
                0,
                "unknownMinor",
                0,
                "totalMinor",
                0,
                "quantity",
                0,
                "voidMinor",
                0,
                "voidQuantity",
                0));
  }

  private void add(Row row, String column, long amount) {
    long result = Math.addExact(row.number(column), amount);
    check(result >= -MAX_MINOR && result <= MAX_MINOR, 400, "Износот е преголем.");
    row.put(column, result);
  }

  private void payment(Row row, String method, long amount) {
    add(row, method + "Minor", amount);
    add(row, "totalMinor", amount);
  }

  public record Preview(Row report, List<Row> payments, boolean overlaps, boolean empty) {}

  public Preview generate(Row range) {
    String from = range.text("fromUtc"), to = range.text("toUtc");
    var payments = repository.payments(from, to);
    var totals =
        of(
            "cashMinor",
            0,
            "cardMinor",
            0,
            "unknownMinor",
            0,
            "totalMinor",
            0,
            "paymentCount",
            payments.size(),
            "voidMinor",
            0,
            "voidCount",
            0);
    Map<Long, Row> people = new LinkedHashMap<>();
    for (Row p : payments) {
      String method = p.text("method");
      long missing = p.number("amountMinor");
      payment(totals, method, missing);
      long discount = repository.discount(p.get("billId"));
      long grossLeft = missing + discount;
      for (Row line : repository.items(p.get("billId"))) {
        if (line.flag("Stornirana")) continue;
        Row waiter =
            person(people, line.number("KelnerID"), line.text("KelnerIme"), line.get("Sifra"));
        long gross = line.number("Vkupno");
        long net = gross;
        if (discount > 0 && grossLeft > 0) {
          net =
              java.math.BigDecimal.valueOf(gross)
                  .multiply(java.math.BigDecimal.valueOf(missing))
                  .divide(
                      java.math.BigDecimal.valueOf(grossLeft), 0, java.math.RoundingMode.HALF_UP)
                  .longValueExact();
          grossLeft -= gross;
        }
        payment(waiter, method, net);
        add(waiter, "quantity", line.number("BrojNaArtikli"));
        missing -= net;
      }
      if (missing != 0)
        payment(
            person(people, null, "Нераспределено — непотполна стара евиденција", null),
            method,
            missing);
    }
    var voids = repository.voids(from, to);
    totals.put("voidCount", voids.size());
    for (Row v : voids) {
      add(totals, "voidMinor", v.number("amountMinor"));
      long id = v.number("waiterId");
      Object code = repository.staffCode(id).get("Sifra");
      Row waiter = person(people, id, v.text("waiter"), code);
      add(waiter, "voidMinor", v.number("amountMinor"));
      add(waiter, "voidQuantity", v.number("quantity"));
    }
    var tables = repository.openTables();
    for (Row table : tables)
      table.put(
          "waiters", repository.waiters(table.get("id")).stream().map(r -> r.get("name")).toList());
    var overlaps = repository.overlappingShifts(to, from);
    var byWaiter =
        people.values().stream().sorted(Comparator.comparing(r -> r.text("name"))).toList();
    Row report =
        of(
            "range",
            range,
            "totals",
            totals,
            "payments",
            payments,
            "voids",
            voids,
            "openTables",
            tables,
            "byWaiter",
            byWaiter,
            "overlaps",
            overlaps);
    // The token covers only the snapshot. Its creation time changes on each preview.
    report.put("previewToken", sha256(encode(report)));
    report.put("generatedAt", Periods.iso(Instant.now()));
    return new Preview(
        report, payments, !overlaps.isEmpty(), payments.isEmpty() && voids.isEmpty());
  }
}
