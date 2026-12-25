package mk.taverna.repository;

import java.util.List;
import mk.taverna.mapper.TableMapper;
import mk.taverna.model.DiningTable;
import mk.taverna.model.Row;
import org.springframework.stereotype.Repository;

@Repository
public class OrderRepository {
  private final Db db;

  public OrderRepository(Db db) {
    this.db = db;
  }

  private static final String OPEN_BILL =
      "SELECT SmetkaID,Vkupno FROM Smetka WHERE MasaID=? AND Plateno=0 AND Otkazana=0";

  public List<Row> tables(long waiterId) {
    return db.rows(
        """
        SELECT m.MasaID AS id,m.Tip AS type,m.Broj AS number,m.Aktivna AS active,m.Oznaka AS label,
         CASE WHEN m.SlobodnaZafatena='Zafatena' THEN 'occupied' ELSE 'free' END AS status,COALESCE(i.net,0) AS totalMinor,i.gross,i.discount AS discountMinor,
         (SELECT SmetkaID FROM Smetka s WHERE s.MasaID=m.MasaID AND s.Plateno=0 AND s.Otkazana=0) AS billId,
         p.x,p.y,o.shape,p.size,p.seats,r.id AS room,r.name AS roomName,l.Ime AS assigned,
         (z.person=? OR EXISTS(SELECT 1 FROM Narachka n JOIN Smetka s USING(SmetkaID) WHERE n.MasaID=m.MasaID AND n.KelnerID=? AND s.Plateno=0 AND s.Otkazana=0 AND NOT EXISTS(SELECT 1 FROM Storno v WHERE v.NarachkaID=n.NarachkaID))) AS isMine
         FROM MasaPregled m JOIN OblikMasa o ON o.MasaID=m.MasaID LEFT JOIN Smetka activeBill ON activeBill.MasaID=m.MasaID AND activeBill.Plateno=0 AND activeBill.Otkazana=0
         LEFT JOIN IznosSmetka i ON i.bill=activeBill.SmetkaID LEFT JOIN PozicijaMasa p ON p.tableId=m.MasaID JOIN Prostor r ON r.id=COALESCE(p.room,(SELECT MIN(id) FROM Prostor))
         LEFT JOIN Reon z ON z.tableId=m.MasaID LEFT JOIN Lice l ON l.LiceID=z.person WHERE m.Aktivna=1 ORDER BY m.Tip,m.Broj
        """,
        waiterId,
        waiterId);
  }

  public DiningTable findTable(long id) {
    Row row =
        db.row(
            "SELECT MasaID AS id,Tip AS type,Broj AS number,Tip || Broj AS label FROM Masa WHERE"
                + " MasaID=? AND Aktivna=1",
            id);
    return row == null ? null : TableMapper.fromRow(row);
  }

  public List<Row> activeItems(long id) {
    return db.rows(
        """
        SELECT n.*,a.Slika IS NOT NULL AS HasPhoto,a.SlikaVerzija,v.Prichina AS StornoPrichina,l.Ime AS StornoMenager FROM NarachkaPregled n JOIN Smetka s USING(SmetkaID)
         JOIN Article a ON a.ArticleID=n.ArticleID LEFT JOIN Storno v ON v.NarachkaID=n.NarachkaID LEFT JOIN Lice l ON l.LiceID=v.MenagerID WHERE n.MasaID=? AND s.Plateno=0 AND s.Otkazana=0 ORDER BY n.NarachkaID
        """,
        id);
  }

  public List<Row> addons(Object narachkaID) {
    return db.rows(
        """
        SELECT DodatokNaNarachkaID AS id,SifraPriNaracka AS code,ImePriNaracka AS name,CenaPriNaracka AS unitMinor,BrojPoEdinica AS quantity
           FROM DodatokNaNarachka WHERE NarachkaID=? ORDER BY DodatokNaNarachkaID
        """,
        narachkaID);
  }

  public Row openBill(long tableId) {
    return db.row(OPEN_BILL, tableId);
  }

  public List<Row> previewItems(Object smetkaID) {
    return db.rows(
        "SELECT * FROM NarachkaPregled WHERE SmetkaID=? AND Stornirana=0 ORDER BY NarachkaID",
        smetkaID);
  }

  public Row product(boolean addon, long id) {
    return db.row(
        addon
            ? "SELECT * FROM Article WHERE ArticleID=? AND Aktiven=1 AND Kategorija='addon'"
            : "SELECT * FROM Article WHERE ArticleID=? AND Aktiven=1 AND Kategorija"
                  + " IN('kitchen','bar') AND NOT EXISTS(SELECT 1 FROM Nedostapno WHERE"
                  + " product=ArticleID)",
        id);
  }

  public Row previousOrder(String key) {
    return db.row(
        "SELECT NarachkaID,MasaID,KelnerID FROM Narachka WHERE Prakanje=? ORDER BY RedenBroj LIMIT"
            + " 1",
        key);
  }

  public long createBill(long tableId) {
    return db.insert("INSERT INTO Smetka(MasaID) VALUES(?)", tableId);
  }

  public long insertItem(
      long billId,
      long tableId,
      long waiterId,
      long productId,
      long quantity,
      String note,
      long code,
      String name,
      long price,
      String key,
      int lineNumber) {
    return db.insert(
        """
        INSERT INTO Narachka(SmetkaID,MasaID,KelnerID,ArticleID,BrojNaArtikli,Komentar,SifraPriNaracka,ImePriNaracka,CenaPriNaracka,Prakanje,RedenBroj)
            VALUES(?,?,?,?,?,?,?,?,?,?,?)
        """,
        billId,
        tableId,
        waiterId,
        productId,
        quantity,
        note,
        code,
        name,
        price,
        key,
        lineNumber);
  }

  public int insertAddon(
      long itemId, long addonId, long quantity, long code, String name, long price) {
    return db.run(
        """
        INSERT INTO DodatokNaNarachka(NarachkaID,ArticleID,BrojPoEdinica,SifraPriNaracka,ImePriNaracka,CenaPriNaracka)
            VALUES(?,?,?,?,?,?)
        """,
        itemId,
        addonId,
        quantity,
        code,
        name,
        price);
  }

  public long billTotal(long billId) {
    return db.scalar("SELECT Vkupno FROM Smetka WHERE SmetkaID=?", billId);
  }

  public long itemsTotal(long billId) {
    return db.scalar(
        "SELECT COALESCE(SUM(Vkupno),0) n FROM NarachkaPregled WHERE SmetkaID=?", billId);
  }

  public int applyDiscount(long billId, long authorId) {
    return db.run("UPDATE Popust SET applied=? WHERE bill=?", billId, authorId);
  }

  public int markPaid(long total, long billId) {
    return db.run(
        "UPDATE Smetka SET Vkupno=?,Plateno=1,NaplatenoNa=CURRENT_TIMESTAMP WHERE SmetkaID=?",
        total,
        billId);
  }

  public int recordPayment(long billId, long userId, long total, String method) {
    return db.run(
        "INSERT INTO Naplata(SmetkaID,PrimilLiceID,Iznos,Nacin) VALUES(?,?,?,?)",
        billId,
        userId,
        total,
        method);
  }
}
