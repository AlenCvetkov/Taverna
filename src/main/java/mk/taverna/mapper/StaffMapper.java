package mk.taverna.mapper;

import mk.taverna.model.Employee;
import mk.taverna.model.Row;

public final class StaffMapper {
  private StaffMapper() {}

  public static Employee fromRow(Row row) {
    return new Employee(
        row.number("id"),
        row.text("name"),
        row.text("username"),
        row.text("role"),
        row.text("staffCode"),
        (int) row.number("active"),
        row.get("salaryMinor") == null ? null : row.number("salaryMinor"),
        row.text("contactEmail"),
        row.text("phone"));
  }
}
