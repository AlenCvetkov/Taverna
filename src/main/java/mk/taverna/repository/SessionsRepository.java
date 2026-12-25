package mk.taverna.repository;

import mk.taverna.model.Row;
import org.springframework.stereotype.Repository;

@Repository
public class SessionsRepository {
  private final Db db;

  public SessionsRepository(Db db) {
    this.db = db;
  }

  public Row account(long id) {
    return db.row(
        "SELECT LiceID AS id,Ime AS name,KorisnickoIme AS email,Pozicija AS role,Sifra AS staffCode"
            + " FROM Lice WHERE LiceID=? AND Aktiven=1",
        id);
  }
}
