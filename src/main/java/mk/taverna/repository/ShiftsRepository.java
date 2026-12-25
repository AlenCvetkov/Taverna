package mk.taverna.repository;

import java.util.List;
import mk.taverna.model.Row;
import org.springframework.stereotype.Repository;

@Repository
public class ShiftsRepository {
  private final Db db;

  public ShiftsRepository(Db db) {
    this.db = db;
  }

  public List<Row> history() {
    return db.rows(
        "SELECT s.SmenaID AS id,s.Od AS fromUtc,s.Do AS toUtc,s.ZatvorenaNa AS closedAt,l.Ime AS"
            + " closedBy FROM Smena s JOIN Lice l ON l.LiceID=s.MenagerID ORDER BY SmenaID DESC"
            + " LIMIT 100");
  }

  public Row findById(long id) {
    return db.row(
        "SELECT s.SmenaID AS id,s.ZatvorenaNa AS closedAt,l.Ime AS closedBy,s.Izveshtaj AS report"
            + " FROM Smena s JOIN Lice l ON l.LiceID=s.MenagerID WHERE s.SmenaID=?",
        id);
  }

  public Row previousRequest(String key) {
    return db.row("SELECT SmenaID,MenagerID,Od,Do FROM Smena WHERE BaranjeID=?", key);
  }

  public long insertShift(
      Object managerId, Object fromUtc, Object toUtc, String key, String report) {
    return db.insert(
        "INSERT INTO Smena(MenagerID,Od,Do,BaranjeID,Izveshtaj) VALUES(?,?,?,?,?)",
        managerId,
        fromUtc,
        toUtc,
        key,
        report);
  }

  public int linkPayment(long shiftId, Object paymentId) {
    return db.run("INSERT INTO SmenaNaplata VALUES(?,?)", shiftId, paymentId);
  }
}
