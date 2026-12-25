package mk.taverna.controller;

import java.util.*;
import mk.taverna.dto.response.BillDetailsResponse;
import mk.taverna.dto.response.BillsResponse;
import mk.taverna.dto.response.OverviewResponse;
import mk.taverna.dto.response.RecentPaymentsResponse;
import mk.taverna.security.Roles;
import mk.taverna.service.BillsService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
@Roles({"manager", "director"})
public class BillsController {
  private final BillsService service;

  public BillsController(BillsService service) {
    this.service = service;
  }

  @GetMapping("/overview")
  public OverviewResponse overview() {
    return service.overview();
  }

  @GetMapping("/overview/recent")
  public RecentPaymentsResponse recent() {
    return service.recent();
  }

  @GetMapping("/bills")
  public BillsResponse history() {
    return service.history();
  }

  @GetMapping("/bills/{id:[1-9][0-9]*}")
  public BillDetailsResponse details(@PathVariable long id) {
    return service.details(id);
  }
}
