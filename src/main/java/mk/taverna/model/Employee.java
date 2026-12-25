package mk.taverna.model;

public record Employee(
    long id,
    String name,
    String username,
    String role,
    String staffCode,
    int active,
    Long salaryMinor,
    String contactEmail,
    String phone) {
  public String toString() {
    return "Employee[id=" + id + "]";
  }
}
