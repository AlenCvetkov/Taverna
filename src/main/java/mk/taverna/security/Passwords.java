package mk.taverna.security;

import static java.nio.charset.StandardCharsets.UTF_8;

import java.security.*;
import java.util.HexFormat;
import java.util.concurrent.Semaphore;
import org.bouncycastle.crypto.generators.SCrypt;

public record Passwords(String salt, String hash) {
  private static final SecureRandom RANDOM = new SecureRandom();
  private static final HexFormat HEX = HexFormat.of();
  private static final Semaphore slots = new Semaphore(2, true);

  public static String random(int bytes) {
    byte[] data = new byte[bytes];
    RANDOM.nextBytes(data);
    return HEX.formatHex(data);
  }

  // Existing Node accounts use the printable salt, not the decoded bytes.
  private static byte[] derive(String password, String salt) {
    slots.acquireUninterruptibly();
    try {
      return SCrypt.generate(password.getBytes(UTF_8), salt.getBytes(UTF_8), 32768, 8, 1, 64);
    } finally {
      slots.release();
    }
  }

  public static Passwords create(String password) {
    String salt = random(16);
    return new Passwords(salt, HEX.formatHex(derive(password, salt)));
  }

  public boolean matches(String password) {
    return MessageDigest.isEqual(derive(password, salt), HEX.parseHex(hash));
  }
}
