package mk.taverna.controller;

import java.util.*;
import mk.taverna.dto.request.VoidRequest;
import mk.taverna.dto.response.VoidHistoryResponse;
import mk.taverna.model.Row;
import mk.taverna.security.Roles;
import mk.taverna.service.VoidsService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class VoidsController {
  private final VoidsService service;

  public VoidsController(VoidsService service) {
    this.service = service;
  }

  @PostMapping("/order-items/{id}/void")
  @Roles("manager")
  public ResponseEntity<Row> cancel(
      @PathVariable long id, @RequestAttribute Row user, @RequestBody VoidRequest input) {
    return Responses.created(service.cancel(id, user, input));
  }

  @GetMapping("/voids")
  @Roles({"manager", "director"})
  public VoidHistoryResponse history(
      @RequestParam(defaultValue = "today") String period,
      @RequestParam(defaultValue = "") String q) {
    return service.history(period, q);
  }
}
