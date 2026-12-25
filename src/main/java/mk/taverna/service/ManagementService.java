package mk.taverna.service;

import static mk.taverna.validation.Api.check;
import static mk.taverna.validation.Api.ok;
import static mk.taverna.validation.Inputs.date;
import static mk.taverna.validation.Inputs.money;
import static mk.taverna.validation.Inputs.month;
import static mk.taverna.validation.Inputs.number;
import static mk.taverna.validation.Inputs.required;
import static mk.taverna.validation.Inputs.text;

import mk.taverna.dto.request.ManagementRequest;
import mk.taverna.dto.response.TeamResponse;
import mk.taverna.exception.Problem;
import mk.taverna.model.Row;
import mk.taverna.repository.Db;
import mk.taverna.repository.ManagementRepository;
import mk.taverna.util.Periods;
import org.springframework.stereotype.Service;

@Service
public class ManagementService {

  private final Db db;
  private final ManagementRepository repository;
  private final OrderService orders;
  private final Updates updates;

  public ManagementService(
      Db db, ManagementRepository repository, OrderService orders, Updates updates) {
    this.db = db;
    this.repository = repository;
    this.orders = orders;
    this.updates = updates;
  }

  public TeamResponse team(String month) {
    var m = month(month);
    String start = Periods.midnight(m.atDay(1)), end = Periods.midnight(m.plusMonths(1).atDay(1));
    return new TeamResponse(
        repository.staff(),
        orders.tables(-1),
        repository.products(),
        repository.schedule(end, start),
        repository.notes(month));
  }

  public Row change(String action, Row user, ManagementRequest b) {
    db.tx(
        () -> {
          switch (action) {
            case "zone" -> {
              long person = number(b.person());
              check(person == 0 || repository.activeWaiter(person) != null, 400, "Избери келнер.");
              long id = number(b.tableId());
              var list = repository.tablesForAssignment(id, number(b.room()));
              check(!list.isEmpty(), 400, "Нема маси за доделување.");
              for (Row t : list) {
                repository.clearAssignment(t.get("id"));
                if (person > 0) repository.assign(t.get("id"), person);
              }
            }
            case "discount" -> {
              long id = number(b.bill());
              Row s = repository.openBill(id);
              check(
                  s != null && s.number("Vkupno") == number(b.gross()),
                  409,
                  "Сметката е променета. Освежете го приказот.");
              String kind = text(b.kind());
              repository.clearDiscount(id);
              if (!kind.equals("remove")) {
                long amount = money(b.amount());
                check(
                    amount > 0
                        && (kind.equals("percent") && amount < 10000
                            || kind.equals("fixed") && amount < s.number("Vkupno")),
                    400,
                    "Попустот мора да биде помал од целата сума.");
                repository.applyDiscount(
                    id, user.get("id"), kind, amount, required(b.reason(), 200));
                check(discount(id, s.number("Vkupno")) > 0, 400, "Попустот е надвор од опсег.");
              }
            }
            case "food" -> {
              long id = number(b.product());
              check(repository.kitchenProduct(id) != null, 400, "Избери јадење.");
              if (number(b.blocked()) == 1) repository.markUnavailable(id);
              else repository.markAvailable(id);
            }
            case "plan" -> {
              long person = number(b.person());
              java.time.Instant a = Periods.parse(text(b.start())),
                  z = Periods.parse(text(b.finish()));
              check(
                  a.isBefore(z) && !z.isAfter(a.plusSeconds(86400)),
                  400,
                  "Смената мора да трае до 24 часа со крај по почетокот.");
              String start = Periods.iso(a), finish = Periods.iso(z);
              check(repository.activePerson(person) != null, 400, "Избери вработен.");
              check(
                  repository.overlappingShift(person, finish, start) == null,
                  409,
                  "Смената се преклопува со постојна смена.");
              repository.addShift(person, start, finish);
            }
            case "cancel" -> repository.deleteShift(number(b.id()));
            case "note" ->
                repository.addNote(
                    date(text(b.day())).toString(), user.get("id"), required(b.note(), 800));
            default -> throw new Problem(400, "Непознато дејство.");
          }
          return null;
        });
    updates.changed();
    return ok();
  }

  public long discount(long bill, long gross) {
    return repository.discount(bill, gross);
  }
}
