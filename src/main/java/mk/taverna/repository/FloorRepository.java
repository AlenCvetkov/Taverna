package mk.taverna.repository;

import java.util.List;
import mk.taverna.model.Row;
import org.springframework.stereotype.Repository;

@Repository
public class FloorRepository {
  private final Db db;

  public FloorRepository(Db db) {
    this.db = db;
  }

  public long revision() {
    return db.scalar("SELECT version FROM FloorRevision");
  }

  public List<Row> rooms() {
    return db.rows("SELECT id,name FROM Prostor ORDER BY id");
  }

  public List<Row> marks() {
    return db.rows("SELECT room,kind,x,y,x2,y2,name FROM FloorMark ORDER BY id");
  }

  public Row shape(long tableId) {
    return db.row("SELECT shape FROM OblikMasa WHERE MasaID=?", tableId);
  }

  public int renameRoom(String name, long roomId) {
    return db.run("UPDATE Prostor SET name=? WHERE id=?", name, roomId);
  }

  public long insertRoom(String name) {
    return db.insert("INSERT INTO Prostor(name) VALUES(?)", name);
  }

  public Row findRoom(long id) {
    return db.row("SELECT 1 FROM Prostor WHERE id=?", id);
  }

  public int updateName(String name, long id) {
    return db.run("UPDATE Prostor SET name=? WHERE id=? AND name<>?", name, id, name);
  }

  public long roomCount() {
    return db.scalar("SELECT count(*) FROM Prostor");
  }

  public Row findTableByLabel(String type, long number) {
    return db.row("SELECT 1 FROM Masa WHERE Tip=? AND Broj=?", type, number);
  }

  public long insertTable(String type, long number) {
    return db.insert("INSERT INTO Masa(Tip,Broj) VALUES(?,?)", type, number);
  }

  public Row activeTable(long id) {
    return db.row("SELECT 1 FROM Masa WHERE MasaID=? AND Aktivna=1", id);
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

  public int recordEdit(Object directorId, long tableId) {
    return db.run("INSERT OR IGNORE INTO MenuvaDirektorMasa VALUES(?,?)", directorId, tableId);
  }

  public int clearMarks() {
    return db.run("DELETE FROM FloorMark");
  }

  public Row roomHasTables(long id) {
    return db.row("SELECT 1 FROM PozicijaMasa WHERE room=?", id);
  }

  public int deleteRoom(long id) {
    return db.run("DELETE FROM Prostor WHERE id=?", id);
  }

  public int insertMark(long roomId, String kind, long x, long y, long x2, long y2, Object name) {
    return db.run(
        "INSERT INTO FloorMark(room,kind,x,y,x2,y2,name) VALUES(?,?,?,?,?,?,?)",
        roomId,
        kind,
        x,
        y,
        x2,
        y2,
        name);
  }
}
