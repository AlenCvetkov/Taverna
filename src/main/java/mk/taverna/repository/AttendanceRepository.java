package mk.taverna.repository;

import java.util.List;
import mk.taverna.model.Row;
import org.springframework.stereotype.Repository;

@Repository
public class AttendanceRepository {
  private final Db db;

  public AttendanceRepository(Db db) {
    this.db = db;
  }

  private static final String CONDITION =
      """
      (? IS NULL OR julianday(COALESCE(p.IzlezNa,?))>=julianday(?))
      AND (? IS NULL OR julianday(p.VlezNa)<julianday(?)) AND (? IS NULL OR p.LiceID=?)
      """;

  public Row findActivePerson(long id) {
    return db.row("SELECT LiceID,Ime,Sifra FROM Lice WHERE LiceID=? AND Aktiven=1", id);
  }

  public Row findCardByHash(String hash) {
    return db.row("SELECT KartickaID,LiceID FROM Karticka WHERE KodHash=? AND Aktivna=1", hash);
  }

  public int deactivateForPerson(long id) {
    return db.run(
        "UPDATE Karticka SET Aktivna=0,DeaktiviranaNa=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE"
            + " LiceID=? AND Aktivna=1",
        id);
  }

  public long insertCard(long personId, String hash, Object label, String last, Object directorId) {
    return db.insert(
        "INSERT INTO Karticka(LiceID,KodHash,Oznaka,PosledniZnaci,DodelilDirektorID)"
            + " VALUES(?,?,?,?,?)",
        personId,
        hash,
        label,
        last,
        directorId);
  }

  public Row findCardOwner(long id) {
    return db.row("SELECT LiceID FROM Karticka WHERE KartickaID=? AND Aktivna=1", id);
  }

  public Row findOpenAttendance(Object liceID) {
    return db.row("SELECT 1 FROM Prisustvo WHERE LiceID=? AND IzlezNa IS NULL", liceID);
  }

  public int revokeCard(long id) {
    return db.run(
        "UPDATE Karticka SET Aktivna=0,DeaktiviranaNa=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE"
            + " KartickaID=?",
        id);
  }

  public Row personName(Object id) {
    return db.row("SELECT Ime FROM Lice WHERE LiceID=?", id);
  }

  public Row previousScan(String key) {
    return db.row(
        "SELECT e.*,b.KodHash,b.DirektorID FROM CekiranjeBaranje b JOIN Cekiranje e ON"
            + " e.CekiranjeID=b.CekiranjeID WHERE b.BaranjeID=?",
        key);
  }

  public Row cardForScan(String hash) {
    return db.row(
        "SELECT k.KartickaID,k.LiceID,l.Aktiven FROM Karticka k JOIN Lice l USING(LiceID) WHERE"
            + " k.KodHash=? AND k.Aktivna=1",
        hash);
  }

  public Row latestPunch(long person) {
    return db.row(
        "SELECT * FROM Cekiranje WHERE LiceID=? ORDER BY CekiranjeID DESC LIMIT 1", person);
  }

  public int rememberScan(String key, Object cekiranjeID, Object id, String hash) {
    return db.run("INSERT INTO CekiranjeBaranje VALUES(?,?,?,?)", key, cekiranjeID, id, hash);
  }

  public Row openAttendanceId(long person) {
    return db.row("SELECT PrisustvoID FROM Prisustvo WHERE LiceID=? AND IzlezNa IS NULL", person);
  }

  public long startAttendance(long person, String at) {
    return db.insert("INSERT INTO Prisustvo(LiceID,VlezNa) VALUES(?,?)", person, at);
  }

  public int endAttendance(String at, long session) {
    return db.run("UPDATE Prisustvo SET IzlezNa=? WHERE PrisustvoID=?", at, session);
  }

  public long recordPunch(
      long session, long person, Object kartickaID, String action, String at, Object id) {
    return db.insert(
        "INSERT INTO Cekiranje(PrisustvoID,LiceID,KartickaID,Vid,Vreme,EvidentiralDirektorID)"
            + " VALUES(?,?,?,?,?,?)",
        session,
        person,
        kartickaID,
        action,
        at,
        id);
  }

  public List<Row> listPeople() {
    return db.rows(
        """
SELECT l.LiceID AS id,l.Ime AS name,l.Pozicija AS role,l.Sifra AS staffCode,l.Aktiven AS active,
  k.KartickaID AS cardId,k.Oznaka AS cardLabel,k.PosledniZnaci AS cardLast,
  EXISTS(SELECT 1 FROM Prisustvo p WHERE p.LiceID=l.LiceID AND p.IzlezNa IS NULL) AS onSite
  FROM Lice l LEFT JOIN Karticka k ON k.LiceID=l.LiceID AND k.Aktivna=1 ORDER BY l.Ime,l.LiceID
""");
  }

  public long countRecords(Object[] params) {
    return db.scalar("SELECT COUNT(*) FROM Prisustvo p WHERE " + CONDITION, params);
  }

  public List<Row> listRecords(Object[] params) {
    return db.rows(
        """
SELECT p.PrisustvoID AS id,p.LiceID AS personId,l.Ime AS name,l.Pozicija AS role,p.VlezNa AS enteredAt,p.IzlezNa AS exitedAt
FROM Prisustvo p JOIN Lice l ON l.LiceID=p.LiceID WHERE
"""
            + CONDITION
            + " ORDER BY p.VlezNa DESC,p.PrisustvoID DESC LIMIT 500",
        params);
  }
}
