package mk.taverna.controller;

import java.io.IOException;
import mk.taverna.model.Row;
import mk.taverna.service.Updates;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
public class EventsController {
  private final Updates updates;

  public EventsController(Updates updates) {
    this.updates = updates;
  }

  @GetMapping(value = "/api/events", produces = "text/event-stream")
  public SseEmitter events(@RequestAttribute Row user) throws IOException {
    return updates.events(user);
  }
}
