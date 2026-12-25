package mk.taverna.repository;

import mk.taverna.model.Row;
import org.springframework.stereotype.Repository;

@Repository
public class AuthRepository {
  private final Db db;

  public AuthRepository(Db db) {
    this.db = db;
  }

  public Row brand() {
    return db.row("SELECT name,version,logo IS NOT NULL AS custom FROM Restoran");
  }

  public long accountCount() {
    return db.scalar("SELECT COUNT(*) FROM Lice");
  }

  public long createDirector(String name, String username, String salt, String hash) {
    return db.insert(
        "INSERT INTO Lice(Ime,KorisnickoIme,Pozicija,Sol,LozinkaHash) VALUES(?,?,'director',?,?)",
        name,
        username,
        salt,
        hash);
  }

  public Row credentials(String username) {
    return db.row(
        "SELECT LiceID,Sol,LozinkaHash FROM Lice WHERE KorisnickoIme=? AND Aktiven=1", username);
  }
}
