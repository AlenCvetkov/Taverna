package mk.taverna.service;

import static mk.taverna.validation.Api.check;
import static mk.taverna.validation.Api.ok;
import static mk.taverna.validation.Inputs.number;
import static mk.taverna.validation.Inputs.text;

import mk.taverna.dto.request.OrderRequest;
import mk.taverna.dto.request.PaymentRequest;
import mk.taverna.dto.request.TableRequest;
import mk.taverna.dto.response.OrderResponse;
import mk.taverna.dto.response.PaymentResponse;
import mk.taverna.dto.response.PreviewResponse;
import mk.taverna.dto.response.TableResponse;
import mk.taverna.dto.response.TablesResponse;
import mk.taverna.mapper.TableMapper;
import mk.taverna.model.DiningTable;
import mk.taverna.model.Row;
import mk.taverna.repository.Db;
import mk.taverna.repository.TableRepository;
import org.springframework.stereotype.Service;

@Service
public class TableService {

  private final Db db;
  private final TableRepository repository;
  private final FloorService floor;
  private final OrderService orders;
  private final Updates updates;

  public TableService(
      Db db, TableRepository repository, FloorService floor, OrderService orders, Updates updates) {
    this.db = db;
    this.repository = repository;
    this.floor = floor;
    this.orders = orders;
    this.updates = updates;
  }

  public TablesResponse tables(Row user) {
    return db.tx(
        () ->
            new TablesResponse(floor.plan(), orders.tables(user.number("id")), repository.brand()));
  }

  public TableResponse table(long id, Row user) {
    return db.tx(
        () -> {
          DiningTable table = orders.table(id);
          boolean showTime = !"waiter".equals(user.get("role"));
          return TableMapper.details(table, orders.orders(id, showTime));
        });
  }

  public Row select(long id, Row user) {
    orders.table(id);
    if ("waiter".equals(user.get("role"))) repository.selectTable(user.get("id"), id);
    return ok();
  }

  public PreviewResponse preview(long id) {
    return new PreviewResponse(orders.preview(id));
  }

  public OrderResponse create(Row user, OrderRequest input) {
    Row result = orders.create(user.number("id"), input);
    if (!Boolean.TRUE.equals(result.get("duplicate"))) {
      updates.orderAdded(input.tableId(), user.number("id"));
    }
    var current = tables(user);
    return new OrderResponse(
        result.number("orderId"),
        result.get("billId") == null ? null : result.number("billId"),
        Boolean.TRUE.equals(result.get("duplicate")),
        current.plan(),
        current.tables(),
        current.brand());
  }

  public PaymentResponse pay(long id, Row user, PaymentRequest input) {
    Row result = orders.pay(id, user.number("id"), input == null ? PaymentRequest.EMPTY : input);
    updates.changed();
    var current = tables(user);
    return new PaymentResponse(
        result.number("paidMinor"),
        result.number("billId"),
        current.plan(),
        current.tables(),
        current.brand());
  }

  public TablesResponse add(Row user, TableRequest input) {
    return save(null, user, input);
  }

  public TablesResponse edit(long id, Row user, TableRequest input) {
    return save(id, user, input);
  }

  private TablesResponse save(Long id, Row user, TableRequest input) {
    String type = text(input.type());
    long number = number(input.number());
    check(
        type.matches("[OKP]") && number >= 1 && number <= 99,
        400,
        "Типот мора да биде O, K или P, а бројот од 1 до 99.");
    db.tx(
        () -> {
          long tableId;
          if (id == null) tableId = repository.insertTable(type, number);
          else {
            tableId = id;
            check(repository.updateTable(type, number, id) == 1, 404, "Масата не е пронајдена.");
          }
          if ("director".equals(user.get("role"))) repository.recordEdit(user.get("id"), tableId);
          return null;
        });
    updates.changed();
    return tables(user);
  }
}
