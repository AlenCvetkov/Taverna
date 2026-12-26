package mk.taverna.config;

import jakarta.annotation.PostConstruct;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.*;
import mk.taverna.repository.Db;
import mk.taverna.security.Passwords;
import org.springframework.core.env.Environment;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

@Component
public final class Schema {
  private static final List<String> MIGRATIONS =
      List.of(
          "006_per_schema",
          "007_paid_bill_details",
          "008_staff_details",
          "009_product_sales",
          "010_price_history",
          "011_attendance",
          "012_voids_and_shifts",
          "013_operations",
          "014_floor",
          "015_table_shapes");

  private record Account(String name, String username, String role, String code) {}

  private static final List<Account> ACCOUNTS =
      List.of(
          new Account("Kelner 1", "kelner1", "waiter", "001"),
          new Account("Kelner 2", "kelner2", "waiter", "002"),
          new Account("Menadzer", "menadzer", "manager", null),
          new Account("Direktor", "direktor", "director", null));

  private final Db db;
  private final Environment env;

  public Schema(Db db, Environment env) {
    this.db = db;
    this.env = env;
  }

  @PostConstruct
  public void initialize() {
    db.rows("PRAGMA journal_mode=WAL");
    db.tx(
        () -> {
          db.script(
              "CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY, applied_at"
                  + " TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
          boolean fresh = !applied(6);
          if (fresh
              && db.scalar(
                      "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name NOT IN"
                          + " ('schema_migrations','sqlite_sequence')")
                  > 0)
            throw new IllegalStateException(
                "Unsupported database before PER v6. Upgrade a backup using the legacy migration"
                    + " first.");
          if (db.scalar("SELECT COALESCE(MAX(version),0) FROM schema_migrations") > 15)
            throw new IllegalStateException("The database requires a newer Taverna application.");
          for (String migration : MIGRATIONS) {
            int version = Integer.parseInt(migration.substring(0, 3));
            if (applied(version)) continue;
            execute("migrations/" + migration + ".sql");
            if (version == 6) {
              execute("demo-catalog.sql");
              // A fresh PER database supersedes the old v1–5 table layout.
              db.run("INSERT OR IGNORE INTO schema_migrations(version) VALUES(1),(2),(4),(5)");
            }
            db.run("INSERT INTO schema_migrations(version) VALUES(?)", version);
          }
          if (fresh && env.getProperty("taverna.demo", Boolean.class, false))
            execute("demo-floor.sql");
          if (!applied(3) && db.scalar("SELECT COUNT(*) FROM Lice") == 0) seedAccounts();
          if (!db.rows("PRAGMA foreign_key_check").isEmpty())
            throw new IllegalStateException("Foreign key check failed");
          return null;
        });
  }

  private boolean applied(int version) {
    return db.row("SELECT 1 FROM schema_migrations WHERE version=?", version) != null;
  }

  private void execute(String resource) {
    try {
      db.script(new ClassPathResource(resource).getContentAsString(StandardCharsets.UTF_8));
    } catch (IOException e) {
      throw new IllegalStateException(resource, e);
    }
  }

  private void seedAccounts() {
    boolean demo = env.getProperty("taverna.demo", Boolean.class, false);
    String pass = demo ? Passwords.random(4) : null;
    var passwords =
        ACCOUNTS.stream()
            .map(
                a ->
                    demo
                        ? pass
                        : env.getProperty(
                            "SEED_" + a.username.toUpperCase(Locale.ROOT) + "_PASSWORD", ""))
            .toList();
    if (passwords.stream().anyMatch(String::isEmpty)) return;
    for (int i = 0; i < ACCOUNTS.size(); i++) {
      Account a = ACCOUNTS.get(i);
      var key = Passwords.create(passwords.get(i));
      db.run(
          "INSERT INTO Lice(Ime,KorisnickoIme,Pozicija,Sifra,Sol,LozinkaHash) VALUES(?,?,?,?,?,?)",
          a.name,
          a.username,
          a.role,
          a.code,
          key.salt(),
          key.hash());
    }
    db.run("INSERT INTO schema_migrations(version) VALUES(3)");
    if (demo) {
      System.out.println("\nDEMO  |  kelner1  kelner2  menadzer  direktor");
      System.out.println("Temporary password: " + pass + "\n");
    }
  }
}
