package mk.taverna.repository;

import java.util.List;
import mk.taverna.model.Row;
import org.springframework.stereotype.Repository;

@Repository
public class StaffRepository {
  private final Db db;

  public StaffRepository(Db db) {
    this.db = db;
  }

  public List<Row> staff() {
    return db.rows(
        """
        SELECT LiceID AS id,Ime AS name,KorisnickoIme AS username,Pozicija AS role,Sifra AS staffCode,
        Aktiven AS active,Plata AS salaryMinor,Email AS contactEmail,TelefonskiBroj AS phone
        FROM Lice ORDER BY Pozicija,Ime
        """);
  }

  public Row findPerson(long id) {
    return db.row("SELECT 1 FROM Lice WHERE LiceID=?", id);
  }

  public int updateProfile(long salary, String email, String phone, long id) {
    return db.run(
        "UPDATE Lice SET Plata=?,Email=?,TelefonskiBroj=? WHERE LiceID=?",
        salary,
        email,
        phone,
        id);
  }

  public int insertPerson(
      String name,
      String username,
      String role,
      String salt,
      String hash,
      String code,
      long salary,
      String email,
      String phone) {
    return db.run(
        """
        INSERT INTO Lice(Ime,KorisnickoIme,Pozicija,Sol,LozinkaHash,Sifra,Plata,Email,TelefonskiBroj)
        VALUES(?,?,?,?,?,?,?,?,?)
        """,
        name,
        username,
        role,
        salt,
        hash,
        code,
        salary,
        email,
        phone);
  }
}
