package mk.taverna.controller;

import mk.taverna.dto.request.ManagementRequest;
import mk.taverna.dto.response.TeamResponse;
import mk.taverna.model.Row;
import mk.taverna.security.Roles;
import mk.taverna.service.ManagementService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/team")
@Roles("manager")
public class ManagementController {
  private final ManagementService service;

  public ManagementController(ManagementService service) {
    this.service = service;
  }

  @GetMapping
  public TeamResponse team(@RequestParam String month) {
    return service.team(month);
  }

  @PostMapping("/{action}")
  public Row change(
      @PathVariable String action, @RequestAttribute Row user, @RequestBody ManagementRequest b) {
    return service.change(action, user, b);
  }
}
