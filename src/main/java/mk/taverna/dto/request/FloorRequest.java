package mk.taverna.dto.request;

import static mk.taverna.validation.Api.check;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;

public record FloorRequest(
    String version,
    String room,
    List<Room> rooms,
    List<Placement> tables,
    List<Mark> marks,
    List<JsonNode> deletedRooms) {
  @com.fasterxml.jackson.annotation.JsonIgnoreProperties(ignoreUnknown = true)
  public record Room(String id, String name) {}

  @com.fasterxml.jackson.annotation.JsonIgnoreProperties(ignoreUnknown = true)
  public record Placement(
      String id,
      String room,
      String type,
      String number,
      String x,
      String y,
      String seats,
      String size) {}

  @com.fasterxml.jackson.annotation.JsonIgnoreProperties(ignoreUnknown = true)
  public record Mark(
      String room, String kind, String name, String x, String y, String x2, String y2) {}

  public void validateSections() {
    check(valid(rooms) && valid(tables) && valid(marks), 400, "Нецелосен распоред.");
  }

  private static boolean valid(List<?> list) {
    return list != null && list.stream().noneMatch(java.util.Objects::isNull);
  }
}
