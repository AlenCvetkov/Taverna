package mk.taverna.repository;

import java.util.List;
import mk.taverna.model.Row;
import org.springframework.stereotype.Repository;

@Repository
public class StockRepository {
  private final Db db;

  public StockRepository(Db db) {
    this.db = db;
  }

  private static final String DRINKS =
      "SELECT ArticleID id,Ime name FROM ShankPregled WHERE Aktiven=1 AND Ime IN"
          + " ('Еспресо','Домашна лимонада','Минерална вода','Сок од"
          + " јаболко','Капучино','Чај','Вода','Лимонада','Кафе','Сок од портокал')";

  public List<Row> drinks() {
    return db.rows(DRINKS);
  }

  public List<Row> quantities(String today) {
    return db.rows(
        """
        SELECT s.*,COALESCE(SUM(CASE WHEN p.expiry>=? THEN p.remaining ELSE 0 END),0) available
        FROM Surovina s LEFT JOIN Partija p ON p.stock=s.id GROUP BY s.id ORDER BY s.name
        """,
        today);
  }

  public List<Row> suppliers() {
    return db.rows("SELECT * FROM Dobavuvac ORDER BY name");
  }

  public List<Row> batches() {
    return db.rows(
        "SELECT p.*,s.name,s.unit,d.name supplierName FROM Partija p JOIN Surovina s ON"
            + " s.id=p.stock JOIN Dobavuvac d ON d.id=p.supplier ORDER BY expiry,p.id");
  }

  public List<Row> recipes() {
    return db.rows(
        "SELECT n.*,s.name,s.unit,a.Ime drink FROM Normativ n JOIN Surovina s ON s.id=n.stock JOIN"
            + " Article a ON a.ArticleID=n.product ORDER BY drink,s.name");
  }

  public List<Row> movements() {
    return db.rows(
        "SELECT v.*,s.name,s.unit,l.Ime actorName FROM Dvizenje v JOIN Partija p ON p.id=v.batch"
            + " JOIN Surovina s ON s.id=p.stock JOIN Lice l ON l.LiceID=v.actor ORDER BY v.id DESC"
            + " LIMIT 150");
  }

  public int insertSupplier(String name, String contact) {
    return db.run("INSERT INTO Dobavuvac(name,contact) VALUES(?,?)", name, contact);
  }

  public int insertStock(String name, String unit, long minimum) {
    return db.run("INSERT INTO Surovina(name,unit,minimum) VALUES(?,?,?)", name, unit, minimum);
  }

  public int changeMinimum(long minimum, long stock) {
    return db.run("UPDATE Surovina SET minimum=? WHERE id=?", minimum, stock);
  }

  public long receiveBatch(long stock, long supplier, String toString, long cost, long qty) {
    return db.insert(
        "INSERT INTO Partija(stock,supplier,expiry,cost,qty,remaining) VALUES(?,?,?,?,?,?)",
        stock,
        supplier,
        toString,
        cost,
        qty,
        qty);
  }

  public int recordReceipt(long batch, long qty, Object id) {
    return db.run(
        "INSERT INTO Dvizenje(batch,delta,actor,reason) VALUES(?,?,?,'Набавка')", batch, qty, id);
  }

  public Row findDrink(long product) {
    return db.row(DRINKS + " AND ArticleID=?", product);
  }

  public int saveRecipe(long product, long stock, long qty) {
    return db.run("INSERT OR REPLACE INTO Normativ VALUES(?,?,?)", product, stock, qty);
  }

  public int deleteRecipe(long product, long stock) {
    return db.run("DELETE FROM Normativ WHERE product=? AND stock=?", product, stock);
  }

  public int reduceBatch(long qty, long batch) {
    return db.run(
        "UPDATE Partija SET remaining=remaining-? WHERE id=? AND remaining>=?", qty, batch, qty);
  }

  public int recordConsumption(long batch, long delta, long actor, Long bill, String reason) {
    return db.run(
        "INSERT INTO Dvizenje(batch,delta,actor,bill,reason) VALUES(?,?,?,?,?)",
        batch,
        delta,
        actor,
        bill,
        reason);
  }

  public List<Row> requiredStock(long bill) {
    return db.rows(
        """
        SELECT n.stock,s.name,SUM(n.qty*p.BrojNaArtikli) needed FROM NarachkaPregled p
        JOIN Normativ n ON n.product=p.ArticleID JOIN Surovina s ON s.id=n.stock
        WHERE p.SmetkaID=? AND p.Stornirana=0 GROUP BY n.stock
        """,
        bill);
  }

  public List<Row> availableBatches(Object stock, String today) {
    return db.rows(
        "SELECT * FROM Partija WHERE stock=? AND remaining>0 AND expiry>=? ORDER BY expiry,id",
        stock,
        today);
  }
}
