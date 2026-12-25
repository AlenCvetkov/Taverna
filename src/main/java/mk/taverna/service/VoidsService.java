package mk.taverna.service;

import static mk.taverna.model.Row.of;
import static mk.taverna.validation.Api.MAX_MINOR;
import static mk.taverna.validation.Api.check;
import static mk.taverna.validation.Api.requestKey;

import java.util.*;
import mk.taverna.dto.request.VoidRequest;
import mk.taverna.dto.response.VoidHistoryResponse;
import mk.taverna.model.Row;
import mk.taverna.repository.Db;
import mk.taverna.repository.VoidsRepository;
import mk.taverna.util.Periods;
import org.springframework.stereotype.Service;

@Service
public class VoidsService {

  private final Db db;
  private final VoidsRepository repository;
  private final Updates updates;

  public VoidsService(Db db, VoidsRepository repository, Updates updates) {
    this.db = db;
    this.repository = repository;
    this.updates = updates;
  }

  public Row cancel(long id, Row user, VoidRequest input) {
    String reason = input.reason() == null ? "" : input.reason().asText("").strip(),
        key = requestKey(input.requestKey());
    check(
        id >= 1
            && id <= MAX_MINOR
            && input.reason() != null
            && input.reason().isTextual()
            && reason.length() >= 3
            && reason.length() <= 300,
        400,
        "Внеси причина од 3–300 знаци за сторнирањето.");
    Row result =
        db.tx(
            () -> {
              Row old = repository.previousRequest(key);
              if (old != null) {
                check(
                    old.number("NarachkaID") == id
                        && old.number("MenagerID") == user.number("id")
                        && reason.equals(old.get("Prichina")),
                    409,
                    "Барањето веќе е искористено.");
                return of("voidId", old.get("StornoID"), "duplicate", true);
              }
              Row item = repository.findItem(id);
              check(item != null, 404, "Ставката не е пронајдена.");
              check(!item.flag("Stornirana"), 409, "Ставката веќе е сторнирана.");
              check(
                  !item.flag("Plateno") && !item.flag("Otkazana"),
                  409,
                  "Може да се сторнира само ставка од отворена, ненаплатена сметка.");
              long voidId =
                  repository.insertVoid(id, user.get("id"), reason, item.get("Vkupno"), key);
              return of(
                  "voidId",
                  voidId,
                  "duplicate",
                  false,
                  "tableId",
                  item.get("MasaID"),
                  "billId",
                  item.get("SmetkaID"),
                  "voidedMinor",
                  item.get("Vkupno"));
            });
    if (Boolean.FALSE.equals(result.get("duplicate"))) updates.changed();
    return result;
  }

  public VoidHistoryResponse history(String period, String q) {
    Row range = Periods.sales(period);
    String query = q.strip().toLowerCase(Locale.ROOT);
    check(query.length() <= 100, 400, "Пребарувањето е предолго.");
    String from = range.text("fromUtc"), to = range.text("toUtc");
    var records = repository.history(from, to);
    var keys = List.of("name", "waiter", "manager", "reason", "tableLabel", "code");
    records.removeIf(
        r ->
            keys.stream()
                .noneMatch(k -> r.get(k).toString().toLowerCase(Locale.ROOT).contains(query)));
    long total =
        records.stream().mapToLong(row -> row.number("amountMinor")).reduce(0, Math::addExact);
    check(total <= MAX_MINOR, 400, "Износот е преголем.");
    return new VoidHistoryResponse(range, records, total);
  }
}
