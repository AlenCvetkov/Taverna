package mk.taverna.controller;

import mk.taverna.dto.request.VenueRequest;
import mk.taverna.dto.response.VenueResponse;
import mk.taverna.model.Row;
import mk.taverna.security.Roles;
import mk.taverna.service.VenueService;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/venue")
public class VenueController {
  private final VenueService service;

  public VenueController(VenueService service) {
    this.service = service;
  }

  @GetMapping
  public VenueResponse venue() {
    return service.venue();
  }

  @GetMapping("/logo")
  public ResponseEntity<byte[]> logo() {
    return service.logo();
  }

  @PostMapping("/{action}")
  @Roles("director")
  public Row save(@PathVariable String action, @RequestBody VenueRequest b) {
    return service.save(action, b);
  }
}
