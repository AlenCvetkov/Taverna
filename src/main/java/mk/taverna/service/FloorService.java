package mk.taverna.service;

import static mk.taverna.validation.Api.check;
import static mk.taverna.validation.Inputs.number;
import static mk.taverna.validation.Inputs.range;
import static mk.taverna.validation.Inputs.required;
import static mk.taverna.validation.Inputs.text;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;
import mk.taverna.dto.request.FloorRequest;
import mk.taverna.dto.response.FloorPlan;
import mk.taverna.dto.response.FloorSavedResponse;
import mk.taverna.model.Row;
import mk.taverna.repository.Db;
import mk.taverna.repository.FloorRepository;
import org.springframework.stereotype.Service;

@Service
public class FloorService {

  private final Db db;
  private final FloorRepository repository;
  private final Updates updates;

  public FloorService(Db db, FloorRepository repository, Updates updates) {
    this.db = db;
    this.repository = repository;
    this.updates = updates;
  }

  public FloorPlan plan() {
    return new FloorPlan(repository.revision(), repository.rooms(), repository.marks());
  }

  public String shape(long tableId) {
    Row row = repository.shape(tableId);
    check(row != null, 400, "Непозната маса.");
    return row.text("shape");
  }

  public FloorSavedResponse save(FloorRequest body, Row user) {
    var saved =
        db.tx(
            () -> {
              check(
                  number(body.version()) == repository.revision(),
                  409,
                  "Распоредот е променет на друг уред. Откажи и отвори го уредувачот повторно.");
              body.validateSections();
              check(!body.rooms().isEmpty(), 400, "Внеси просторија за преостанатите маси.");
              // Only explicitly listed rooms may be removed.
              Set<Long> removed = new HashSet<>();
              var deleted = body.deletedRooms() == null ? List.<JsonNode>of() : body.deletedRooms();
              for (var node : deleted) {
                long id = node.asLong();
                check(
                    node.isIntegralNumber() && node.canConvertToLong() && id > 0 && removed.add(id),
                    400,
                    "Избери постоечка просторија.");
                // Free the name for reuse in this draft. All changes roll back if a table is left
                // behind.
                check(
                    repository.renameRoom(UUID.randomUUID().toString(), id) == 1,
                    409,
                    "Непозната просторија.");
              }
              Map<Long, Long> rooms = new HashMap<>();
              for (var room : body.rooms()) {
                long key = number(room.id());
                String name = required(room.name(), 40);
                check(
                    !removed.contains(key) && !rooms.containsKey(key),
                    400,
                    "Повторена просторија.");
                long id = key;
                if (key < 0) id = repository.insertRoom(name);
                else {
                  check(repository.findRoom(id) != null, 400, "Непозната просторија.");
                  repository.updateName(name, id);
                }
                rooms.put(key, id);
              }
              check(
                  rooms.size() + removed.size() == repository.roomCount(),
                  400,
                  "Недостига просторија.");
              Set<Long> seen = new HashSet<>();
              for (var t : body.tables()) {
                long id = number(t.id());
                check(seen.add(id), 400, "Повторена маса.");
                if (id < 0) {
                  String type = text(t.type());
                  long number = range(t.number(), 1, 99);
                  check(type.matches("[OKP]"), 400, "Избери O, K или P.");
                  check(
                      repository.findTableByLabel(type, number) == null,
                      409,
                      "Ознаката на масата веќе постои.");
                  id = repository.insertTable(type, number);
                } else check(repository.activeTable(id) != null, 400, "Непозната маса.");
                String shape = shape(id);
                repository.placeTable(
                    id,
                    roomId(rooms, t.room()),
                    range(t.x(), 0, 900),
                    range(t.y(), 0, 4900),
                    shape,
                    range(t.size(), 80, 140),
                    range(t.seats(), 1, 16));
                repository.recordEdit(user.get("id"), id);
              }
              repository.clearMarks();
              for (long id : removed) {
                check(
                    repository.roomHasTables(id) == null,
                    409,
                    "Прво премести ги сите маси од просторијата.");
                repository.deleteRoom(id);
              }
              for (var m : body.marks()) {
                String kind = text(m.kind());
                check(Set.of("line", "label", "zone").contains(kind), 400, "Непозната ознака.");
                repository.insertMark(
                    roomId(rooms, m.room()),
                    kind,
                    range(m.x(), 0, 1060),
                    range(m.y(), 0, 5060),
                    range(m.x2(), 0, 1060),
                    range(m.y2(), 0, 5060),
                    kind.equals("line") ? "" : required(m.name(), 40));
              }
              return new FloorSavedResponse(roomId(rooms, body.room()));
            });
    updates.changed();
    return saved;
  }

  private long roomId(Map<Long, Long> rooms, String room) {
    Long id = rooms.get(number(room));
    check(id != null, 400, "Избери постоечка просторија.");
    return id;
  }
}
