package mk.taverna.util;

import static mk.taverna.model.Row.of;
import static mk.taverna.validation.Api.check;

import java.time.*;
import java.time.format.*;
import mk.taverna.model.Row;

public final class Periods {
  public static final ZoneId ZONE = ZoneId.of("Europe/Skopje");
  private static final DateTimeFormatter UTC =
      new DateTimeFormatterBuilder().appendInstant(3).toFormatter();
  private static final DateTimeFormatter LOCAL =
      DateTimeFormatter.ofPattern("uuuu-MM-dd'T'HH:mm:ss");

  public static String iso(Instant instant) {
    return UTC.format(instant);
  }

  public static String midnight(LocalDate date) {
    return iso(date.atStartOfDay(ZONE).toInstant());
  }

  public static Row sales(String period) {
    return sales(period, LocalDate.now(ZONE));
  }

  public static Row sales(String period, LocalDate today) {
    check(
        period.equals("today") || period.equals("month") || period.equals("all"),
        400,
        "Избери Денес, Овој месец или Цела историја.");
    LocalDate start = today;
    boolean all = period.equals("all"), month = period.equals("month");
    if (month) start = start.withDayOfMonth(1);
    LocalDate end = month ? start.plusMonths(1) : start.plusDays(1);
    return of(
        "period",
        period,
        "timeZone",
        ZONE.getId(),
        "fromDate",
        all ? null : start.toString(),
        "toDate",
        all ? null : end.minusDays(1).toString(),
        "fromUtc",
        all ? null : midnight(start),
        "toUtc",
        all ? null : midnight(end));
  }

  public static Instant parse(String value) {
    check(
        value.matches("[1-9]\\d{3}-\\d\\d-\\d\\dT\\d\\d:\\d\\d(:\\d\\d)?"),
        400,
        "Внеси валиден почеток и крај на периодот.");
    var local = LocalDateTime.parse(value);
    var offsets = ZONE.getRules().getValidOffsets(local);
    check(
        !offsets.isEmpty(),
        400,
        "Избраното време не постои при летно сметање. Избери друго време.");
    check(
        offsets.size() == 1,
        400,
        "Избраното време се повторува при зимско сметање. Избери друго време.");
    return local.toInstant(offsets.getFirst());
  }

  public static Row shift(String from, String to) {
    Instant now = Instant.now();
    if (to.isEmpty()) to = LOCAL.format(now.atZone(ZONE));
    if (from.isEmpty() && to.length() >= 10) from = to.substring(0, 10) + "T00:00:00";
    Instant start = parse(from), end = parse(to);
    check(start.isBefore(end), 400, "Крајот мора да биде по почетокот.");
    check(!end.isAfter(now), 400, "Не може да се затвори смена со крај во иднината.");
    return of(
        "fromUtc",
        iso(start),
        "toUtc",
        iso(end),
        "fromLocal",
        LOCAL.format(start.atZone(ZONE)),
        "toLocal",
        LOCAL.format(end.atZone(ZONE)),
        "timeZone",
        ZONE.getId());
  }
}
