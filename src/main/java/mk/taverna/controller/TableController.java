package mk.taverna.controller;

import mk.taverna.dto.request.OrderRequest;
import mk.taverna.dto.request.PaymentRequest;
import mk.taverna.dto.request.TableRequest;
import mk.taverna.dto.response.OrderResponse;
import mk.taverna.dto.response.PaymentResponse;
import mk.taverna.dto.response.PreviewResponse;
import mk.taverna.dto.response.TableResponse;
import mk.taverna.dto.response.TablesResponse;
import mk.taverna.model.Row;
import mk.taverna.security.Roles;
import mk.taverna.service.TableService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class TableController {
  private final TableService service;

  public TableController(TableService service) {
    this.service = service;
  }

  @GetMapping("/tables")
  public TablesResponse tables(@RequestAttribute Row user) {
    return service.tables(user);
  }

  @GetMapping("/tables/{id}")
  public TableResponse table(@PathVariable long id, @RequestAttribute Row user) {
    return service.table(id, user);
  }

  @PostMapping("/tables/{id}/select")
  public Row select(@PathVariable long id, @RequestAttribute Row user) {
    return service.select(id, user);
  }

  @GetMapping("/tables/{id}/preview")
  public PreviewResponse preview(@PathVariable long id) {
    return service.preview(id);
  }

  @PostMapping("/orders")
  @Roles("waiter")
  public ResponseEntity<OrderResponse> create(
      @RequestAttribute Row user, @RequestBody OrderRequest input) {
    var result = service.create(user, input);
    return ResponseEntity.status(result.duplicate() ? 200 : 201).body(result);
  }

  @PostMapping("/tables/{id}/pay")
  @Roles({"waiter", "manager"})
  public PaymentResponse pay(
      @PathVariable long id,
      @RequestAttribute Row user,
      @RequestBody(required = false) PaymentRequest input) {
    return service.pay(id, user, input);
  }

  @PostMapping("/tables")
  @Roles("director")
  public ResponseEntity<TablesResponse> add(
      @RequestAttribute Row user, @RequestBody TableRequest input) {
    return ResponseEntity.status(201).body(service.add(user, input));
  }

  @PatchMapping("/tables/{id}")
  @Roles("director")
  public TablesResponse edit(
      @PathVariable long id, @RequestAttribute Row user, @RequestBody TableRequest input) {
    return service.edit(id, user, input);
  }
}
