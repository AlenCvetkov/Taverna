package mk.taverna.model;

import static mk.taverna.validation.Inputs.number;

import java.util.LinkedHashMap;

public final class Row extends LinkedHashMap<String, Object> {
  public static Row of(Object... fields) {
    Row result = new Row();
    for (int i = 0; i < fields.length; i += 2) result.put((String) fields[i], fields[i + 1]);
    return result;
  }

  public long number(String key) {
    return ((Number) get(key)).longValue();
  }

  public boolean flag(String key) {
    return number(key) != 0;
  }

  public String text(String key) {
    return (String) get(key);
  }
}
