package mk.taverna.controller;

import java.util.*;
import mk.taverna.dto.request.StaffRequest;
import mk.taverna.dto.response.StaffResponse;
import mk.taverna.model.Row;
import mk.taverna.security.Roles;
import mk.taverna.service.StaffService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/users")
@Roles("director")
public class StaffController {
  private final StaffService service;

  public StaffController(StaffService service) {
    this.service = service;
  }

  @GetMapping
  public StaffResponse list() {
    return service.list();
  }

  @PatchMapping("/{id}")
  public Row update(@PathVariable long id, @RequestBody StaffRequest input) {
    return service.update(id, input);
  }

  @PostMapping
  public ResponseEntity<Row> add(@RequestBody StaffRequest input) {
    return Responses.created(service.add(input));
  }
}
