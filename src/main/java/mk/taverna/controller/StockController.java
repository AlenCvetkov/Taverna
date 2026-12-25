package mk.taverna.controller;

import mk.taverna.dto.request.StockRequest;
import mk.taverna.dto.response.StockResponse;
import mk.taverna.model.Row;
import mk.taverna.security.Roles;
import mk.taverna.service.StockService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/stock")
@Roles({"manager", "director"})
public class StockController {
  private final StockService service;

  public StockController(StockService service) {
    this.service = service;
  }

  @GetMapping
  public StockResponse data() {
    return service.data();
  }

  @PostMapping("/{action}")
  public Row change(
      @PathVariable String action, @RequestAttribute Row user, @RequestBody StockRequest b) {
    return service.change(action, user, b);
  }
}
