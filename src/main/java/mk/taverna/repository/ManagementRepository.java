package mk.taverna.repository;

import java.util.List;
import mk.taverna.model.Row;
import org.springframework.stereotype.Repository;

@Repository
public class ManagementRepository {
  private final Db db;

  public ManagementRepository(Db db) {
    this.db = db;
  }

  public List<Row> staff() {
    return db.rows(
        "SELECT LiceID id,Ime name,Pozicija role FROM Lice WHERE Aktiven=1 ORDER BY Ime");
  }

  public List<Row> products() {
    return db.rows(
        "SELECT ArticleID id,Ime name,EXISTS(SELECT 1 FROM Nedostapno WHERE product=ArticleID)"
            + " blocked FROM KujnaPregled WHERE Aktiven=1");
  }

  public List<Row> schedule(String end, String start) {
    return db.rows(
        "SELECT p.*,l.Ime name FROM PlanSmena p JOIN Lice l ON l.LiceID=p.person WHERE start<? AND"
            + " finish>? ORDER BY start",
        end,
        start);
  }

  public List<Row> notes(String month) {
    return db.rows(
        "SELECT d.*,l.Ime name FROM Dnevnik d JOIN Lice l ON l.LiceID=d.author WHERE"
            + " substr(day,1,7)=? ORDER BY day DESC,id DESC",
        month);
  }

  public Row activeWaiter(long person) {
    return db.row("SELECT 1 FROM Lice WHERE LiceID=? AND Pozicija='waiter' AND Aktiven=1", person);
  }

  public List<Row> tablesForAssignment(long id, long room) {
    return db.rows(
        "SELECT m.MasaID id FROM Masa m LEFT JOIN PozicijaMasa p ON p.tableId=m.MasaID WHERE"
            + " m.Aktivna=1 AND ((?<>0 AND m.MasaID=?) OR (?=0 AND COALESCE(p.room,(SELECT MIN(id)"
            + " FROM Prostor))=?))",
        id,
        id,
        id,
        room);
  }

  public int clearAssignment(Object id) {
    return db.run("DELETE FROM Reon WHERE tableId=?", id);
  }

  public int assign(Object id, long person) {
    return db.run("INSERT INTO Reon VALUES(?,?)", id, person);
  }

  public Row openBill(long id) {
    return db.row("SELECT Vkupno FROM Smetka WHERE SmetkaID=? AND Plateno=0 AND Otkazana=0", id);
  }

  public int clearDiscount(long id) {
    return db.run("DELETE FROM Popust WHERE bill=?", id);
  }

  public int applyDiscount(long billId, Object authorId, String kind, long amount, String reason) {
    return db.run(
        "INSERT INTO Popust(bill,author,kind,amount,reason) VALUES(?,?,?,?,?)",
        billId,
        authorId,
        kind,
        amount,
        reason);
  }

  public Row kitchenProduct(long id) {
    return db.row("SELECT 1 FROM Kujna WHERE ArticleID=?", id);
  }

  public int markUnavailable(long id) {
    return db.run("INSERT OR IGNORE INTO Nedostapno VALUES(?)", id);
  }

  public int markAvailable(long id) {
    return db.run("DELETE FROM Nedostapno WHERE product=?", id);
  }

  public Row activePerson(long person) {
    return db.row("SELECT 1 FROM Lice WHERE LiceID=? AND Aktiven=1", person);
  }

  public Row overlappingShift(long person, String finish, String start) {
    return db.row(
        "SELECT 1 FROM PlanSmena WHERE person=? AND start<? AND finish>?", person, finish, start);
  }

  public int addShift(long person, String start, String finish) {
    return db.run(
        "INSERT INTO PlanSmena(person,start,finish) VALUES(?,?,?)", person, start, finish);
  }

  public int deleteShift(long id) {
    return db.run("DELETE FROM PlanSmena WHERE id=?", id);
  }

  public int addNote(String day, Object id, String note) {
    return db.run("INSERT INTO Dnevnik(day,author,note) VALUES(?,?,?)", day, id, note);
  }

  public long discount(long bill, long gross) {
    return db.scalar("SELECT discount FROM IznosSmetka WHERE bill=? AND gross=?", bill, gross);
  }
}
