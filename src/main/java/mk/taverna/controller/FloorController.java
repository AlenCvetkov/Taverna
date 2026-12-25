package mk.taverna.controller;

import java.util.*;
import mk.taverna.dto.request.FloorRequest;
import mk.taverna.dto.response.FloorSavedResponse;
import mk.taverna.model.Row;
import mk.taverna.security.Roles;
import mk.taverna.service.FloorService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/floor")
@Roles("director")
public class FloorController {
  private final FloorService service;

  public FloorController(FloorService service) {
    this.service = service;
  }

  @PostMapping
  public FloorSavedResponse save(@RequestBody FloorRequest body, @RequestAttribute Row user) {
    return service.save(body, user);
  }
}
