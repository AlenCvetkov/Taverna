package mk.taverna.dto.response;

import java.util.List;
import mk.taverna.model.Employee;

public record StaffResponse(List<Employee> users) {}
