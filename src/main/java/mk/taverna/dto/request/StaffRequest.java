package mk.taverna.dto.request;

public record StaffRequest(
    String salary,
    String phone,
    String contactEmail,
    String name,
    String username,
    String role,
    String staffCode,
    String password) {
  public String toString() {
    return "StaffRequest[redacted]";
  }
}
