package mk.taverna.service;

import static mk.taverna.model.Row.of;
import static mk.taverna.validation.Api.MAX_MINOR;
import static mk.taverna.validation.Api.check;
import static mk.taverna.validation.Api.ok;
import static mk.taverna.validation.Api.requestKey;
import static mk.taverna.validation.Api.sha256;
import static mk.taverna.validation.Inputs.number;
import static mk.taverna.validation.Inputs.text;

import java.time.*;
import java.util.*;
import mk.taverna.dto.request.CardRequest;
import mk.taverna.dto.response.AttendanceResponse;
import mk.taverna.model.Row;
import mk.taverna.repository.AttendanceRepository;
import mk.taverna.repository.Db;
import mk.taverna.util.Periods;
import org.springframework.stereotype.Service;

@Service
public class AttendanceService {

  private final Db db;
  private final AttendanceRepository repository;

  public AttendanceService(Db db, AttendanceRepository repository) {
    this.db = db;
    this.repository = repository;
  }

  private record Card(String hash, String last) {}

  private Card card(CardRequest input) {
    String code = text(input.cardCode()).toUpperCase(Locale.ROOT);
    check(
        code.matches("[A-Z0-9:-]{3,128}"),
        400,
        "Внеси број на картичка со 3–128 букви или цифри, без празни места.");
    return new Card(sha256(code), code.substring(Math.max(0, code.length() - 4)));
  }

  public Row assign(Row user, CardRequest input) {
    long id = number(input.personId());
    String label = text(input.label());
    Card card = card(input);
    check(
        id >= 1 && id <= MAX_MINOR && label.length() <= 80,
        400,
        "Провери ги вработениот и ознаката на картичката.");
    return db.tx(
        () -> {
          Row person = repository.findActivePerson(id);
          check(person != null, 404, "Избери активен вработен.");
          Row used = repository.findCardByHash(card.hash);
          check(
              used == null || used.number("LiceID") == id,
              409,
              "Картичката веќе е поврзана со друг вработен.");
          if (used != null) return of("ok", true, "cardId", used.get("KartickaID"));
          repository.deactivateForPerson(id);
          String fallback = "Картичка " + Objects.requireNonNullElse(person.get("Sifra"), id);
          long cardId =
              repository.insertCard(
                  id, card.hash, label.isEmpty() ? fallback : label, card.last, user.get("id"));
          return of("ok", true, "cardId", cardId);
        });
  }

  public Row revoke(long id) {
    check(id > 0 && id <= MAX_MINOR, 400, "Невалидна картичка.");
    return db.tx(
        () -> {
          Row card = repository.findCardOwner(id);
          check(card != null, 404, "Картичката не е пронајдена.");
          check(
              repository.findOpenAttendance(card.get("LiceID")) == null,
              409,
              "Вработениот е чекиран. Прво евидентирај излез или додели замена за изгубената"
                  + " картичка.");
          repository.revokeCard(id);
          return ok();
        });
  }

  private Row punch(Row event, boolean ignored) {
    Object id = event.get("LiceID");
    return of(
        "personId",
        id,
        "name",
        repository.personName(id).get("Ime"),
        "action",
        event.get("Vid"),
        "at",
        event.get("Vreme"),
        "sessionId",
        event.get("PrisustvoID"),
        "ignored",
        ignored);
  }

  public Row scan(Row user, CardRequest input) {
    return scanAt(user, input, Clock.systemUTC());
  }

  public Row scanAt(Row user, CardRequest input, Clock clock) {
    Card identity = card(input);
    String key = requestKey(input.requestKey());
    return db.tx(
        () -> {
          Row previous = repository.previousScan(key);
          if (previous != null) {
            check(
                identity.hash.equals(previous.get("KodHash"))
                    && user.number("id") == previous.number("DirektorID"),
                409,
                "Барањето веќе е искористено.");
            return punch(previous, true);
          }
          Row card = repository.cardForScan(identity.hash);
          check(card != null, 404, "Картичката не е пронајдена или е деактивирана.");
          long person = card.number("LiceID");
          Row latest = repository.latestPunch(person);
          Instant now = clock.instant();
          if (latest != null) {
            long elapsed = now.toEpochMilli() - Instant.parse(latest.text("Vreme")).toEpochMilli();
            check(elapsed >= 0, 409, "Провери го времето на компјутерот.");
            if (elapsed < 3000) {
              repository.rememberScan(
                  key, latest.get("CekiranjeID"), user.get("id"), identity.hash);
              return punch(latest, true);
            }
          }
          Row active = repository.openAttendanceId(person);
          check(
              card.flag("Aktiven") || active != null, 403, "Сметката на вработениот е неактивна.");
          String at = Periods.iso(now), action = active == null ? "in" : "out";
          long session;
          if (active == null) session = repository.startAttendance(person, at);
          else {
            session = active.number("PrisustvoID");
            repository.endAttendance(at, session);
          }
          long event =
              repository.recordPunch(
                  session, person, card.get("KartickaID"), action, at, user.get("id"));
          repository.rememberScan(key, event, user.get("id"), identity.hash);
          return punch(
              of("LiceID", person, "Vid", action, "Vreme", at, "PrisustvoID", session), false);
        });
  }

  public AttendanceResponse report(String period, String personId) {
    return reportAt(period, personId, Clock.systemUTC());
  }

  public AttendanceResponse reportAt(String period, String personId, Clock clock) {
    Row range = Periods.sales(period, LocalDate.now(clock.withZone(Periods.ZONE)));
    check(personId.matches("[0-9]*"), 400, "Невалиден вработен.");
    Long id = personId.isEmpty() ? null : Long.valueOf(personId);
    check(id == null || id > 0 && id <= MAX_MINOR, 400, "Невалиден вработен.");
    return db.tx(
        () -> {
          var people = repository.listPeople();
          int present = 0;
          for (Row p : people) {
            if (p.flag("onSite")) present++;
            p.put("active", p.flag("active"));
            p.put("onSite", p.flag("onSite"));
          }
          Instant now = clock.instant();
          String from = range.text("fromUtc"), to = range.text("toUtc");
          Object[] params = {from, Periods.iso(now), from, to, to, id, id};

          long count = repository.countRecords(params);
          var records = repository.listRecords(params);
          for (Row r : records) {
            boolean open = r.get("exitedAt") == null;
            Instant end = open ? now : Instant.parse(r.text("exitedAt"));
            r.put(
                "durationSeconds",
                Math.max(
                    0, Duration.between(Instant.parse(r.text("enteredAt")), end).getSeconds()));
            r.put("onSite", open);
          }
          return new AttendanceResponse(range, id, people, records, count, 500, present);
        });
  }
}
