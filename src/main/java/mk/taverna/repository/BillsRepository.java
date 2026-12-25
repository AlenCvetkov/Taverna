package mk.taverna.repository;

import java.util.List;
import mk.taverna.model.Row;
import org.springframework.stereotype.Repository;

@Repository
public class BillsRepository {
  private final Db db;

  public BillsRepository(Db db) {
    this.db = db;
  }

  public Row dailyPayments() {
    return db.row(
        "SELECT COUNT(*) count,COALESCE(SUM(Iznos),0) total FROM Naplata WHERE"
            + " date(DatumVreme,'localtime')=date('now','localtime')");
  }

  public long openItemCount() {
    return db.scalar(
        "SELECT COUNT(*) n FROM Narachka n JOIN Smetka s USING(SmetkaID) WHERE s.Plateno=0 AND"
            + " s.Otkazana=0 AND NOT EXISTS(SELECT 1 FROM Storno v WHERE"
            + " v.NarachkaID=n.NarachkaID)");
  }

  public long openTotal() {
    return db.scalar(
        "SELECT COALESCE(SUM(net),0) n FROM Smetka JOIN IznosSmetka ON bill=SmetkaID WHERE"
            + " Plateno=0 AND Otkazana=0");
  }

  public long activeStaffCount() {
    return db.scalar("SELECT COUNT(*) n FROM Lice WHERE Aktiven=1");
  }

  public List<Row> recentPayments() {
    return db.rows(
        """
        SELECT p.Iznos AS amountMinor,p.DatumVreme AS paidAt,l.Ime AS name,m.Tip||m.Broj AS tableLabel,p.SmetkaID AS billId
         FROM Naplata p JOIN Lice l ON l.LiceID=p.PrimilLiceID JOIN Smetka s ON s.SmetkaID=p.SmetkaID JOIN Masa m ON m.MasaID=s.MasaID ORDER BY p.NaplataID DESC LIMIT 30
        """);
  }

  public List<Row> history() {
    return db.rows(
        """
        SELECT s.SmetkaID AS id,s.MasaID AS tableId,s.Oznaka AS tableLabel,s.Plateno AS paid,s.Otkazana AS cancelled,
         i.net AS totalMinor,s.DatumVreme AS openedAt,s.NaplatenoNa AS paidAt,s.TraenjeSekundi AS durationSeconds
         FROM SmetkaPregled s JOIN IznosSmetka i ON i.bill=s.SmetkaID ORDER BY s.SmetkaID DESC LIMIT 100
        """);
  }

  public Row billDetails(long id) {
    return db.row(
        """
        SELECT s.SmetkaID AS id,s.MasaID AS tableId,s.Oznaka AS tableLabel,
          s.Plateno AS paid,s.Otkazana AS cancelled,s.Vkupno AS totalMinor,s.DatumVreme AS openedAt,
          s.NaplatenoNa AS paidAt,s.TraenjeSekundi AS durationSeconds,l.Ime AS receivedBy,p.Nacin AS paymentMethod
          FROM SmetkaPregled s LEFT JOIN Naplata p ON p.SmetkaID=s.SmetkaID
          LEFT JOIN Lice l ON l.LiceID=p.PrimilLiceID WHERE s.SmetkaID=?
        """,
        id);
  }

  public List<Row> items(long id) {
    return db.rows(
        """
        SELECT n.NarachkaID AS id,SifraPriNaracka AS code,ImePriNaracka AS name,
          CenaPriNaracka AS unitMinor,BrojNaArtikli AS quantity,Komentar AS note,
          KelnerID AS waiterId,KelnerIme AS waiter,DodadenoNa AS addedAt,Vkupno AS totalMinor,v.StornoID IS NOT NULL AS voided,v.Prichina AS voidReason
          FROM SmetkaStavkiPregled n LEFT JOIN Storno v ON v.NarachkaID=n.NarachkaID WHERE SmetkaID=? ORDER BY n.NarachkaID
        """,
        id);
  }

  public List<Row> addons(long id) {
    return db.rows(
        """
        SELECT DodatokNaNarachkaID AS id,NarachkaID AS itemId,
          SifraPriNaracka AS code,ImePriNaracka AS name,CenaPriNaracka AS unitMinor,BrojPoEdinica AS quantity
          FROM SmetkaDodatociPregled WHERE SmetkaID=? ORDER BY DodatokNaNarachkaID
        """,
        id);
  }

  public Row discount(long id) {
    return db.row("SELECT applied,reason FROM Popust WHERE bill=?", id);
  }
}
