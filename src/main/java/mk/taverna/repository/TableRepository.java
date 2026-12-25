package mk.taverna.repository;

import mk.taverna.model.Row;
import org.springframework.stereotype.Repository;

@Repository
public class TableRepository {
  private final Db db;

  public TableRepository(Db db) {
    this.db = db;
  }

  public Row brand() {
    return db.row("SELECT name,version,logo IS NOT NULL AS custom FROM Restoran");
  }

  public int selectTable(Object waiterId, long tableId) {
    return db.run("INSERT OR IGNORE INTO Izbira(KelnerID,MasaID) VALUES(?,?)", waiterId, tableId);
  }

  public long insertTable(String type, long number) {
    return db.insert("INSERT INTO Masa(Tip,Broj) VALUES(?,?)", type, number);
  }

  public int updateTable(String type, long number, Long id) {
    return db.run("UPDATE Masa SET Tip=?,Broj=? WHERE MasaID=?", type, number, id);
  }

  public int recordEdit(Object directorId, long tableId) {
    return db.run("INSERT OR IGNORE INTO MenuvaDirektorMasa VALUES(?,?)", directorId, tableId);
  }
}
