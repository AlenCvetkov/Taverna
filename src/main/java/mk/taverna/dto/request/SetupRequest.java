package mk.taverna.dto.request;

public record SetupRequest(String username, String name, String password) {
  public String toString() {
    return "SetupRequest[redacted]";
  }
}
