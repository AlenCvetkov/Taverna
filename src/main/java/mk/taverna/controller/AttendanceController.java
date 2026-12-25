package mk.taverna.controller;

import java.time.*;
import java.util.*;
import mk.taverna.dto.request.CardRequest;
import mk.taverna.dto.response.AttendanceResponse;
import mk.taverna.model.Row;
import mk.taverna.security.Roles;
import mk.taverna.service.AttendanceService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/attendance")
@Roles("director")
public class AttendanceController {
  private final AttendanceService service;

  public AttendanceController(AttendanceService service) {
    this.service = service;
  }

  @PostMapping("/cards")
  public Row assign(@RequestAttribute Row user, @RequestBody CardRequest input) {
    return service.assign(user, input);
  }

  @DeleteMapping("/cards/{id}")
  public Row revoke(@PathVariable long id) {
    return service.revoke(id);
  }

  @PostMapping("/scan")
  public Row scan(@RequestAttribute Row user, @RequestBody CardRequest input) {
    return service.scan(user, input);
  }

  @GetMapping
  public AttendanceResponse report(
      @RequestParam(defaultValue = "today") String period,
      @RequestParam(defaultValue = "") String personId) {
    return service.report(period, personId);
  }
}
