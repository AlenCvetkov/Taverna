package mk.taverna.validation;

import static mk.taverna.validation.Api.check;

import java.time.*;
import mk.taverna.exception.Problem;

public final class Inputs {
  public static String text(String value) {
    return value == null ? "" : value.strip();
  }

  public static long number(String value) {
    try {
      return Long.parseLong(text(value));
    } catch (NumberFormatException e) {
      throw new Problem(400, "Внесете валиден цел број.");
    }
  }

  public static String required(String value, int max) {
    String s = text(value);
    check(!s.isBlank() && s.length() <= max, 400, "Проверете го текстот и должината на полето.");
    return s;
  }

  public static long range(String value, long min, long max) {
    long n = number(value);
    check(n >= min && n <= max, 400, "Дозволен опсег од " + min + " до " + max + ".");
    return n;
  }

  public static LocalDate date(String value) {
    try {
      return LocalDate.parse(value);
    } catch (DateTimeException e) {
      throw new Problem(400, "Невалиден датум.");
    }
  }

  public static YearMonth month(String value) {
    try {
      return YearMonth.parse(value);
    } catch (DateTimeException e) {
      throw new Problem(400, "Невалиден месец.");
    }
  }

  public static long money(String raw) {
    try {
      String value = required(raw, 14).replace(',', '.');
      check(value.matches("[0-9]{1,10}([.][0-9]{1,2})?"), 400, "Внесете до две децимали.");
      long n = new java.math.BigDecimal(value).movePointRight(2).longValueExact();
      check(n >= 0 && n <= 100000000000L, 400, "Проверете го износот.");
      return n;
    } catch (ArithmeticException | NumberFormatException e) {
      throw new Problem(400, "Внесете до две децимали.");
    }
  }
}
