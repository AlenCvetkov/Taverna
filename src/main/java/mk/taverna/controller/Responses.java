package mk.taverna.controller;

import mk.taverna.model.Row;
import org.springframework.http.ResponseEntity;

final class Responses {
  static ResponseEntity<Row> created(Row data) {
    return ResponseEntity.status(Boolean.TRUE.equals(data.get("duplicate")) ? 200 : 201).body(data);
  }
}
