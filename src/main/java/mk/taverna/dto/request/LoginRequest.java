package mk.taverna.dto.request;

public record LoginRequest(String username, String email, String password) {
  public String toString() {
    return "LoginRequest[redacted]";
  }
}
