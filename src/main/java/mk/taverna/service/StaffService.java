package mk.taverna.service;

import static mk.taverna.validation.Api.MAX_MINOR;
import static mk.taverna.validation.Api.check;
import static mk.taverna.validation.Api.ok;
import static mk.taverna.validation.Inputs.text;

import java.math.BigDecimal;
import java.util.*;
import mk.taverna.dto.request.StaffRequest;
import mk.taverna.dto.response.StaffResponse;
import mk.taverna.mapper.StaffMapper;
import mk.taverna.model.Row;
import mk.taverna.repository.StaffRepository;
import mk.taverna.security.Passwords;
import org.springframework.stereotype.Service;

@Service
public class StaffService {

  private final StaffRepository repository;

  public StaffService(StaffRepository repository) {
    this.repository = repository;
  }

  private record Profile(long salary, String email, String phone) {}

  private Profile profile(StaffRequest input) {
    String salary = text(input.salary()),
        phone = text(input.phone()),
        email = text(input.contactEmail());
    check(
        salary.length() <= 32 && salary.matches("\\d+(?:[.,]\\d{1,2})?"),
        400,
        "Внеси месечна плата во денари, со најмногу две децимали.");
    var minor = new BigDecimal(salary.replace(',', '.')).movePointRight(2);
    check(
        minor.compareTo(BigDecimal.valueOf(MAX_MINOR)) <= 0, 400, "Износот на платата е преголем.");
    int digits = phone.replaceAll("\\D", "").length();
    check(
        phone.length() <= 40 && phone.matches("\\+?[0-9\\s().-]+") && digits >= 7 && digits <= 15,
        400,
        "Внеси телефонски број со 7–15 цифри.");
    check(
        email.isEmpty() || email.length() <= 254 && email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+"),
        400,
        "Внеси валидна е-пошта или остави го полето празно.");
    return new Profile(minor.longValueExact(), email.isEmpty() ? null : email, phone);
  }

  public StaffResponse list() {
    return new StaffResponse(repository.staff().stream().map(StaffMapper::fromRow).toList());
  }

  public Row update(long id, StaffRequest input) {
    check(id > 0 && id <= MAX_MINOR, 400, "Невалиден корисник.");
    check(repository.findPerson(id) != null, 404, "Лицето не е пронајдено.");
    var p = profile(input);
    repository.updateProfile(p.salary, p.email, p.phone, id);
    return ok();
  }

  public Row add(StaffRequest input) {
    String name = text(input.name()), username = text(input.username()).toLowerCase(Locale.ROOT);
    String password = java.util.Objects.requireNonNullElse(input.password(), ""),
        role = text(input.role());
    String code = role.equals("waiter") ? text(input.staffCode()) : null;
    check(
        !name.isEmpty()
            && !username.isEmpty()
            && !password.isEmpty()
            && Set.of("waiter", "manager", "director").contains(role),
        400,
        "Пополнете ги полињата со валидни податоци.");
    check(
        code == null || code.matches("0(?!00)[0-9]{2}"),
        400,
        "Шифрата на келнер мора да биде од 001 до 099.");
    var p = profile(input);
    var key = Passwords.create(password);
    repository.insertPerson(
        name, username, role, key.salt(), key.hash(), code, p.salary, p.email, p.phone);
    return ok();
  }
}
