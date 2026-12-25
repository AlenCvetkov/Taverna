package mk.taverna.service;

import static mk.taverna.validation.Api.check;
import static mk.taverna.validation.Api.ok;
import static mk.taverna.validation.Inputs.date;
import static mk.taverna.validation.Inputs.money;
import static mk.taverna.validation.Inputs.number;
import static mk.taverna.validation.Inputs.range;
import static mk.taverna.validation.Inputs.required;
import static mk.taverna.validation.Inputs.text;

import java.time.LocalDate;
import mk.taverna.dto.request.StockRequest;
import mk.taverna.dto.response.StockResponse;
import mk.taverna.exception.Problem;
import mk.taverna.model.Row;
import mk.taverna.repository.Db;
import mk.taverna.repository.StockRepository;
import mk.taverna.util.Periods;
import org.springframework.stereotype.Service;

@Service
public class StockService {

  private final Db db;
  private final StockRepository repository;

  public StockService(Db db, StockRepository repository) {
    this.db = db;
    this.repository = repository;
  }

  public StockResponse data() {
    String today = LocalDate.now(Periods.ZONE).toString();
    return db.tx(
        () ->
            new StockResponse(
                today,
                repository.drinks(),
                repository.quantities(today),
                repository.suppliers(),
                repository.batches(),
                repository.recipes(),
                repository.movements()));
  }

  public Row change(String action, Row user, StockRequest b) {
    return db.tx(
        () -> {
          switch (action) {
            case "supplier" -> repository.insertSupplier(required(b.name(), 90), text(b.contact()));
            case "stock" -> {
              String unit = text(b.unit());
              check(java.util.Set.of("ml", "g", "pcs").contains(unit), 400, "Избери единица.");
              repository.insertStock(
                  required(b.name(), 80), unit, range(b.minimum(), 0, 100000000));
            }
            case "minimum" ->
                repository.changeMinimum(range(b.minimum(), 0, 100000000), number(b.stock()));
            case "buy" -> {
              long qty = range(b.qty(), 1, 100000000);
              var expiry = date(text(b.expiry()));
              check(!expiry.isBefore(LocalDate.now(Periods.ZONE)), 400, "Рокот е истечен.");
              long batch =
                  repository.receiveBatch(
                      number(b.stock()),
                      number(b.supplier()),
                      expiry.toString(),
                      money(b.cost()),
                      qty);
              repository.recordReceipt(batch, qty, user.get("id"));
            }
            case "recipe" -> {
              long product = number(b.product());
              check(repository.findDrink(product) != null, 400, "Избери безалкохолен пијалак.");
              repository.saveRecipe(product, number(b.stock()), range(b.qty(), 1, 1000000));
            }
            case "remove" -> repository.deleteRecipe(number(b.product()), number(b.stock()));
            case "waste" ->
                take(
                    number(b.batch()),
                    range(b.qty(), 1, 100000000),
                    user.number("id"),
                    null,
                    "Отпад · " + required(b.reason(), 200));
            default -> throw new Problem(400, "Непознато дејство.");
          }
          return ok();
        });
  }

  private void take(long batch, long qty, long actor, Long bill, String reason) {
    check(repository.reduceBatch(qty, batch) == 1, 409, "Недоволна количина во серијата.");
    repository.recordConsumption(batch, -qty, actor, bill, reason);
  }

  // Runs inside the payment transaction. Use the earliest unexpired lots first.
  public void consume(long bill, long actor) {
    String today = LocalDate.now(Periods.ZONE).toString();
    for (Row r : repository.requiredStock(bill)) {
      long left = r.number("needed");
      for (Row lot : repository.availableBatches(r.get("stock"), today)) {
        long used = Math.min(left, lot.number("remaining"));
        take(lot.number("id"), used, actor, bill, "Продажба");
        left -= used;
        if (left == 0) break;
      }
      check(
          left == 0,
          409,
          "Недоволна залиха за " + r.text("name") + ". Проверете ги набавките и роковите.");
    }
  }
}
