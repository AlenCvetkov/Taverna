package mk.taverna.controller;

import java.math.*;
import java.time.*;
import java.util.*;
import mk.taverna.dto.request.PayrollRequest;
import mk.taverna.dto.response.ComparisonResponse;
import mk.taverna.dto.response.PayrollResponse;
import mk.taverna.model.Row;
import mk.taverna.security.Roles;
import mk.taverna.service.InsightsService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/insights")
@Roles("director")
public class InsightsController {
  private final InsightsService service;

  public InsightsController(InsightsService service) {
    this.service = service;
  }

  @GetMapping
  public ComparisonResponse compare(
      @RequestParam String from,
      @RequestParam String to,
      @RequestParam String previous,
      @RequestParam String until) {
    return service.compare(from, to, previous, until);
  }

  @GetMapping("/payroll")
  public PayrollResponse wages(@RequestParam String month) {
    return service.wages(month);
  }

  @PostMapping("/payroll")
  public Row configure(@RequestBody PayrollRequest b) {
    return service.configure(b);
  }
}
