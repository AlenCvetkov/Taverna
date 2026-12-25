package mk.taverna.util;

import static mk.taverna.validation.Api.check;

import java.text.Normalizer;
import java.util.*;
import java.util.regex.Pattern;
import mk.taverna.model.Row;

public final class Products {
  private static final String LETTERS = "абвгдѓежзѕијклљмнњопрстќуфхцчџшёйščžćđ";
  private static final String[] LATIN =
      "a b v g d gj e zh z dz i j k l lj m n nj o p r s t kj u f h c ch dzh sh e j sh ch zh kj gj"
          .split(" ");
  private static final String[][] ICONS = {
    {"espres|kafe|coffee", "espresso"}, {"burger|hamburger", "burger"}, {"salat", "salad"},
    {"piles|chicken", "chicken"}, {"pomfrit|fries", "fries"}, {"limon|lemon", "lemonade"},
    {"voda|water", "water"}, {"sok|juice", "juice"}, {"kaskaval|siren|cheese", "cheese"},
    {"slanina|bacon", "bacon"}, {"sos|sauce", "sauce"}
  };

  public static String key(String text) {
    var value = new StringBuilder();
    for (char c : text.toLowerCase(Locale.ROOT).toCharArray()) {
      int index = LETTERS.indexOf(c);
      value.append(index < 0 ? String.valueOf(c) : LATIN[index]);
    }
    return Normalizer.normalize(value, Normalizer.Form.NFKD)
        .replaceAll("\\p{M}", "")
        .replace("dzh", "dz")
        .replace("zh", "z")
        .replace("sh", "s")
        .replace("ch", "c")
        .replaceAll("([a-z])\\1+", "$1")
        .replaceAll("[^a-z0-9]+", " ")
        .strip();
  }

  public static boolean matches(Row row, String queryKey) {
    return queryKey.isEmpty() || key(row.get("code") + " " + row.get("name")).contains(queryKey);
  }

  public static void decorate(Row product) {
    boolean custom = product.flag("hasPhoto");
    product.remove("hasPhoto");
    Object version = product.remove("photoVersion");
    if (product.containsKey("active")) product.put("active", product.flag("active"));
    else product.put("hasCustomImage", custom);
    String url =
        custom
            ? "/api/products/" + product.get("id") + "/image?v=" + version
            : "/assets/products/" + icon(product) + ".svg";
    product.put("imageUrl", url);
  }

  private static String icon(Row product) {
    String name = key(product.text("name"));
    for (var pair : ICONS) if (Pattern.compile(pair[0]).matcher(name).find()) return pair[1];
    return switch (product.text("category")) {
      case "bar" -> "drink";
      case "addon" -> "addon";
      default -> "meal";
    };
  }

  public record Image(String mime, byte[] bytes) {}

  private static final Pattern DATA =
      Pattern.compile("data:image/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/]+={0,2})");

  public static Image image(String value) {
    var match = DATA.matcher(value);
    check(
        match.matches() && match.group(2).length() % 4 == 0,
        400,
        "Избери PNG, JPEG, WebP или GIF слика.");
    byte[] bytes = Base64.getDecoder().decode(match.group(2));
    check(bytes.length <= 1024 * 1024, 400, "Сликата мора да биде до 1 MB.");
    String head = HexFormat.of().formatHex(bytes, 0, Math.min(bytes.length, 12));
    boolean valid =
        switch (match.group(1)) {
          case "png" -> head.startsWith("89504e470d0a1a0a");
          case "jpeg" -> head.startsWith("ffd8ff");
          case "gif" -> head.matches("474946383[79]61.*");
          case "webp" -> head.matches("52494646.{8}57454250");
          default -> false;
        };
    check(
        valid && Base64.getEncoder().encodeToString(bytes).equals(match.group(2)),
        400,
        "Сликата не е валидна.");
    return new Image("image/" + match.group(1), bytes);
  }
}
