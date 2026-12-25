package mk.taverna.service;

import static mk.taverna.model.Row.of;
import static mk.taverna.validation.Api.check;
import static mk.taverna.validation.Api.ok;
import static mk.taverna.validation.Inputs.date;
import static mk.taverna.validation.Inputs.money;
import static mk.taverna.validation.Inputs.month;
import static mk.taverna.validation.Inputs.number;
import static mk.taverna.validation.Inputs.text;

import java.math.*;
import java.time.*;
import java.util.*;
import mk.taverna.dto.request.PayrollRequest;
import mk.taverna.dto.response.ComparisonResponse;
import mk.taverna.dto.response.PayrollResponse;
import mk.taverna.model.Row;
import mk.taverna.repository.Db;
import mk.taverna.repository.InsightsRepository;
import mk.taverna.util.Periods;
import org.springframework.stereotype.Service;

@Service
public class InsightsService {

  private final Db db;
  private final InsightsRepository repository;

  public InsightsService(Db db, InsightsRepository repository) {
    this.db = db;
    this.repository = repository;
  }

  public ComparisonResponse compare(String from, String to, String previous, String until) {
    return db.tx(
        () ->
            new ComparisonResponse(
                period(date(from), date(to)), period(date(previous), date(until))));
  }

  private Row period(LocalDate a, LocalDate b) {
    check(!b.isBefore(a) && !b.isAfter(a.plusYears(5)), 400, "Избери период до пет години.");
    String start = Periods.midnight(a), end = Periods.midnight(b.plusDays(1));
    Row stats = repository.totals(start, end);
    int[][] heat = new int[7][24];
    for (Row r : repository.timestamps(start, end)) {
      var t = Instant.ofEpochSecond(r.number("stamp")).atZone(Periods.ZONE);
      heat[t.getDayOfWeek().getValue() - 1][t.getHour()]++;
    }
    stats.put("heat", heat);
    return stats;
  }

  private long seconds(String source, long person, String from, String to) {

    return repository.seconds(source, to, from, person);
  }

  public PayrollResponse wages(String month) {
    var m = month(month);
    String from = Periods.midnight(m.atDay(1)), to = Periods.midnight(m.plusMonths(1).atDay(1));
    return db.tx(
        () -> {
          var people = repository.payroll(month);
          for (Row r : people) {
            long id = r.number("id"),
                planned = seconds("plan", id, from, to),
                actual = seconds("actual", id, from, to);
            long extra = Math.max(0, actual - planned);
            r.putAll(of("planned", planned, "actual", actual, "extra", extra));
            if (planned > 0 && r.get("salary") != null) {
              long weighted =
                  Math.min(planned, actual) * 10000 + extra * (10000 + r.number("rate"));
              long due =
                  BigDecimal.valueOf(r.number("salary"))
                      .multiply(BigDecimal.valueOf(weighted))
                      .divide(BigDecimal.valueOf(planned * 10000), 0, RoundingMode.HALF_UP)
                      .longValueExact();
              r.put("total", Math.addExact(due, r.number("bonus")));
            }
          }
          return new PayrollResponse(people);
        });
  }

  public Row configure(PayrollRequest b) {
    long rate = money(b.rate());
    check(rate <= 100000, 400, "Процентот мора да биде од 0 до 1000.");
    check(
        repository.configurePay(
                month(text(b.month())).toString(), rate, money(b.bonus()), number(b.person()))
            == 1,
        400,
        "Прво внеси плата во Корисници.");
    return ok();
  }
}
