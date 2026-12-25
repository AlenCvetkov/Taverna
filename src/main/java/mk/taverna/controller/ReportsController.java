package mk.taverna.controller;

import mk.taverna.dto.response.PricesResponse;
import mk.taverna.dto.response.SalesResponse;
import mk.taverna.security.Roles;
import mk.taverna.service.ReportsService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/reports")
@Roles("director")
public class ReportsController {
  private final ReportsService service;

  public ReportsController(ReportsService service) {
    this.service = service;
  }

  @GetMapping("/products")
  public SalesResponse sales(
      @RequestParam(defaultValue = "today") String period,
      @RequestParam(defaultValue = "all") String kind,
      @RequestParam(defaultValue = "") String q) {
    return service.sales(period, kind, q);
  }

  @GetMapping("/prices")
  public PricesResponse prices(
      @RequestParam(defaultValue = "") String date, @RequestParam(defaultValue = "") String q) {
    return service.prices(date, q);
  }
}
