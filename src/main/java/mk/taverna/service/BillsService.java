package mk.taverna.service;

import static mk.taverna.model.Row.of;
import static mk.taverna.validation.Api.MAX_MINOR;
import static mk.taverna.validation.Api.check;

import java.util.*;
import mk.taverna.dto.response.BillDetailsResponse;
import mk.taverna.dto.response.BillsResponse;
import mk.taverna.dto.response.OverviewResponse;
import mk.taverna.dto.response.RecentPaymentsResponse;
import mk.taverna.model.Row;
import mk.taverna.repository.BillsRepository;
import org.springframework.stereotype.Service;

@Service
public class BillsService {

  private final BillsRepository repository;

  public BillsService(BillsRepository repository) {
    this.repository = repository;
  }

  public OverviewResponse overview() {
    return new OverviewResponse(
        repository.dailyPayments(),
        of("count", repository.openItemCount(), "total", repository.openTotal()),
        repository.activeStaffCount());
  }

  public RecentPaymentsResponse recent() {
    return new RecentPaymentsResponse(repository.recentPayments());
  }

  public BillsResponse history() {
    return new BillsResponse(repository.history());
  }

  public BillDetailsResponse details(long id) {
    check(id <= MAX_MINOR, 400, "Невалиден број на сметка.");
    Row bill = repository.billDetails(id);
    check(bill != null, 404, "Сметката не е пронајдена.");
    check(
        bill.flag("paid") && !bill.flag("cancelled"),
        409,
        "Деталниот преглед е достапен за наплатени сметки.");
    var items = repository.items(id);
    var extras = repository.addons(id);
    Map<Long, List<Row>> grouped = new HashMap<>();
    for (Row extra : extras)
      grouped.computeIfAbsent(extra.number("itemId"), k -> new ArrayList<>()).add(extra);
    long total = 0;
    for (Row item : items) {
      item.put("addons", grouped.getOrDefault(item.number("id"), List.of()));
      total += item.number("totalMinor");
    }
    Row discount = repository.discount(id);
    long cut = discount == null ? 0 : discount.number("applied");
    if (cut > 0) bill.putAll(of("discountMinor", cut, "reason", discount.get("reason")));
    bill.putAll(
        of(
            "paid",
            true,
            "cancelled",
            false,
            "items",
            items,
            "itemsTotalMinor",
            total,
            "historyComplete",
            !items.isEmpty() && total - cut == bill.number("totalMinor")));
    return new BillDetailsResponse(bill);
  }
}
