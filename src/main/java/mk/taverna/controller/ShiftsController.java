package mk.taverna.controller;

import com.fasterxml.jackson.databind.*;
import mk.taverna.dto.request.CloseShiftRequest;
import mk.taverna.dto.response.ShiftPreviewResponse;
import mk.taverna.dto.response.ShiftsResponse;
import mk.taverna.model.Row;
import mk.taverna.security.Roles;
import mk.taverna.service.ShiftsService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/shifts")
@Roles("manager")
public class ShiftsController {
  private final ShiftsService service;

  public ShiftsController(ShiftsService service) {
    this.service = service;
  }

  @GetMapping
  public ShiftsResponse list() {
    return service.list();
  }

  @GetMapping("/{id}")
  public Row saved(@PathVariable long id) {
    return service.saved(id);
  }

  @GetMapping("/preview")
  public ShiftPreviewResponse preview(
      @RequestParam(defaultValue = "") String fromLocal,
      @RequestParam(defaultValue = "") String toLocal) {
    return service.preview(fromLocal, toLocal);
  }

  @PostMapping
  public ResponseEntity<Row> close(
      @RequestAttribute Row user, @RequestBody CloseShiftRequest input) {
    return Responses.created(service.close(user, input));
  }
}
