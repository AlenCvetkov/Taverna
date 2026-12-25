package mk.taverna.repository;

import java.util.List;
import mk.taverna.model.Row;
import org.springframework.stereotype.Repository;

@Repository
public class VenueRepository {
  private final Db db;

  public VenueRepository(Db db) {
    this.db = db;
  }

  public List<Row> rooms() {
    return db.rows("SELECT * FROM Prostor ORDER BY id");
  }

  public Row brand() {
    return db.row("SELECT name,version,logo IS NOT NULL AS custom FROM Restoran");
  }

  public Row logo() {
    return db.row("SELECT * FROM Restoran WHERE logo IS NOT NULL");
  }

  public int insertRoom(String name) {
    return db.run("INSERT INTO Prostor(name) VALUES(?)", name);
  }

  public int renameRoom(String name, long roomId) {
    return db.run("UPDATE Prostor SET name=? WHERE id=?", name, roomId);
  }

  public int renameVenue(String name) {
    return db.run("UPDATE Restoran SET version=version+1,name=?", name);
  }

  public int setLogo(String mime, byte[] bytes) {
    return db.run("UPDATE Restoran SET mime=?,logo=?", mime, bytes);
  }

  public int clearLogo() {
    return db.run("UPDATE Restoran SET mime=NULL,logo=NULL");
  }

  public int placeTable(
      long tableId, long roomId, long x, long y, String shape, long size, long seats) {
    return db.run(
        "INSERT OR REPLACE INTO PozicijaMasa VALUES(?,?,?,?,?,?,?)",
        tableId,
        roomId,
        x,
        y,
        shape,
        size,
        seats);
  }
}
