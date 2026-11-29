-- Keep original items/addons and record a manager's whole-line void separately.
CREATE TABLE Storno(
 StornoID INTEGER PRIMARY KEY,NarachkaID INTEGER NOT NULL UNIQUE REFERENCES Narachka(NarachkaID),
 MenagerID INTEGER NOT NULL REFERENCES Menager(MenagerID),
 Prichina TEXT NOT NULL CHECK(length(trim(Prichina)) BETWEEN 3 AND 300),
 DatumVreme TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) CHECK(julianday(DatumVreme) IS NOT NULL),
 Iznos INTEGER NOT NULL CHECK(typeof(Iznos)='integer' AND Iznos>=0),BaranjeID TEXT NOT NULL UNIQUE
);
CREATE INDEX storno_time ON Storno(DatumVreme);
DROP VIEW NarachkaPregled;
CREATE VIEW NarachkaPregled AS SELECT n.*,
 CASE WHEN v.StornoID IS NOT NULL THEN 0 ELSE
 n.BrojNaArtikli*(n.CenaPriNaracka+COALESCE((SELECT SUM(d.CenaPriNaracka*d.BrojPoEdinica) FROM DodatokNaNarachka d WHERE d.NarachkaID=n.NarachkaID),0)) END AS Vkupno,
 l.Ime AS KelnerIme,v.StornoID IS NOT NULL AS Stornirana
 FROM Narachka n JOIN Lice l ON l.LiceID=n.KelnerID LEFT JOIN Storno v ON v.NarachkaID=n.NarachkaID;
CREATE TRIGGER storno_check BEFORE INSERT ON Storno BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM Narachka n JOIN Smetka s USING(SmetkaID)
  WHERE n.NarachkaID=NEW.NarachkaID AND s.Plateno=0 AND s.Otkazana=0) THEN RAISE(ABORT,'Only an unpaid open item can be voided') END;
 SELECT CASE WHEN NEW.Iznos<>(SELECT Vkupno FROM NarachkaPregled WHERE NarachkaID=NEW.NarachkaID)
  THEN RAISE(ABORT,'Void amount must match the saved line including addons') END;
END;
CREATE TRIGGER storno_bill_total AFTER INSERT ON Storno BEGIN
 UPDATE Smetka SET Vkupno=COALESCE((SELECT SUM(Vkupno) FROM NarachkaPregled WHERE SmetkaID=Smetka.SmetkaID),0)
  WHERE SmetkaID=(SELECT SmetkaID FROM Narachka WHERE NarachkaID=NEW.NarachkaID);
 UPDATE Smetka SET Otkazana=1 WHERE SmetkaID=(SELECT SmetkaID FROM Narachka WHERE NarachkaID=NEW.NarachkaID)
  AND NOT EXISTS(SELECT 1 FROM NarachkaPregled n WHERE n.SmetkaID=Smetka.SmetkaID AND n.Stornirana=0);
END;
CREATE TRIGGER storno_immutable_update BEFORE UPDATE ON Storno BEGIN SELECT RAISE(ABORT,'Void history is immutable'); END;
CREATE TRIGGER storno_immutable_delete BEFORE DELETE ON Storno BEGIN SELECT RAISE(ABORT,'Void history is retained'); END;
CREATE TRIGGER storno_line_fixed BEFORE UPDATE ON Narachka WHEN EXISTS(SELECT 1 FROM Storno WHERE NarachkaID=OLD.NarachkaID)
 BEGIN SELECT RAISE(ABORT,'Voided items are immutable'); END;
CREATE TRIGGER storno_addon_fixed BEFORE UPDATE ON DodatokNaNarachka WHEN EXISTS(SELECT 1 FROM Storno WHERE NarachkaID=OLD.NarachkaID)
 BEGIN SELECT RAISE(ABORT,'Voided addons are immutable'); END;
CREATE TRIGGER storno_no_new_addon BEFORE INSERT ON DodatokNaNarachka WHEN EXISTS(SELECT 1 FROM Storno WHERE NarachkaID=NEW.NarachkaID)
 BEGIN SELECT RAISE(ABORT,'Cannot add to a voided item'); END;

DROP VIEW ProdadeniArtikliPregled;
CREATE VIEW ProdadeniArtikliPregled AS
SELECT n.SmetkaID,n.NarachkaID AS IzvorID,'article' AS Vid,n.ArticleID,
 n.BrojNaArtikli AS Kolicina,n.BrojNaArtikli*n.CenaPriNaracka AS Iznos,s.NaplatenoNa
 FROM Narachka n JOIN Smetka s USING(SmetkaID)
 WHERE s.Plateno=1 AND s.Otkazana=0 AND NOT EXISTS(SELECT 1 FROM Storno v WHERE v.NarachkaID=n.NarachkaID)
UNION ALL
SELECT n.SmetkaID,d.DodatokNaNarachkaID AS IzvorID,'addon' AS Vid,d.ArticleID,
 n.BrojNaArtikli*d.BrojPoEdinica AS Kolicina,n.BrojNaArtikli*d.BrojPoEdinica*d.CenaPriNaracka AS Iznos,s.NaplatenoNa
 FROM DodatokNaNarachka d JOIN Narachka n USING(NarachkaID) JOIN Smetka s USING(SmetkaID)
 WHERE s.Plateno=1 AND s.Otkazana=0 AND NOT EXISTS(SELECT 1 FROM Storno v WHERE v.NarachkaID=n.NarachkaID);

-- Existing payments have no known tender. Never infer cash/card retroactively.
ALTER TABLE Naplata ADD COLUMN Nacin TEXT NOT NULL DEFAULT 'unknown' CHECK(Nacin IN('cash','card','unknown'));
CREATE TABLE Smena(
 SmenaID INTEGER PRIMARY KEY,MenagerID INTEGER NOT NULL REFERENCES Menager(MenagerID),
 Od TEXT NOT NULL CHECK(julianday(Od) IS NOT NULL),Do TEXT NOT NULL CHECK(julianday(Do)>julianday(Od)),
 ZatvorenaNa TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 BaranjeID TEXT NOT NULL UNIQUE,Izveshtaj TEXT NOT NULL CHECK(json_valid(Izveshtaj))
);
CREATE INDEX smena_range ON Smena(Od,Do);
CREATE TABLE SmenaNaplata(
 SmenaID INTEGER NOT NULL REFERENCES Smena(SmenaID),NaplataID INTEGER NOT NULL UNIQUE REFERENCES Naplata(NaplataID),
 PRIMARY KEY(SmenaID,NaplataID)
);
CREATE TRIGGER smena_no_overlap BEFORE INSERT ON Smena BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM Smena WHERE julianday(Od)<julianday(NEW.Do) AND julianday(Do)>julianday(NEW.Od))
  THEN RAISE(ABORT,'Closed shift periods must not overlap') END;
END;
CREATE TRIGGER smena_fixed BEFORE UPDATE ON Smena BEGIN SELECT RAISE(ABORT,'Closed shift reports are immutable'); END;
CREATE TRIGGER smena_retained BEFORE DELETE ON Smena BEGIN SELECT RAISE(ABORT,'Closed shift reports are retained'); END;
CREATE TRIGGER smena_payment_fixed BEFORE UPDATE ON SmenaNaplata BEGIN SELECT RAISE(ABORT,'Shift payments are immutable'); END;
CREATE TRIGGER smena_payment_retained BEFORE DELETE ON SmenaNaplata BEGIN SELECT RAISE(ABORT,'Shift payments are retained'); END;
CREATE TRIGGER smena_no_payment_edit BEFORE UPDATE ON Naplata WHEN EXISTS(SELECT 1 FROM SmenaNaplata WHERE NaplataID=OLD.NaplataID)
 BEGIN SELECT RAISE(ABORT,'A payment in a closed shift is immutable'); END;
CREATE TRIGGER smena_no_payment_delete BEFORE DELETE ON Naplata WHEN EXISTS(SELECT 1 FROM SmenaNaplata WHERE NaplataID=OLD.NaplataID)
 BEGIN SELECT RAISE(ABORT,'A payment in a closed shift is retained'); END;
CREATE TRIGGER smena_payment_membership BEFORE INSERT ON SmenaNaplata BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM Smena s JOIN Naplata p ON p.NaplataID=NEW.NaplataID
  WHERE s.SmenaID=NEW.SmenaID AND julianday(p.DatumVreme)>=julianday(s.Od) AND julianday(p.DatumVreme)<julianday(s.Do)
  AND EXISTS(SELECT 1 FROM json_each(s.Izveshtaj,'$.payments') j WHERE json_extract(j.value,'$.id')=NEW.NaplataID))
  THEN RAISE(ABORT,'Shift payment must match the saved report and period') END;
END;
CREATE TRIGGER smena_no_backdated_payment BEFORE INSERT ON Naplata
 WHEN EXISTS(SELECT 1 FROM Smena WHERE julianday(NEW.DatumVreme)>=julianday(Od) AND julianday(NEW.DatumVreme)<julianday(Do))
 BEGIN SELECT RAISE(ABORT,'Cannot add payments inside a closed period'); END;
CREATE TRIGGER smena_no_backdated_payment_edit BEFORE UPDATE OF DatumVreme ON Naplata
 WHEN EXISTS(SELECT 1 FROM Smena WHERE julianday(NEW.DatumVreme)>=julianday(Od) AND julianday(NEW.DatumVreme)<julianday(Do))
 BEGIN SELECT RAISE(ABORT,'Cannot move payments inside a closed period'); END;
CREATE TRIGGER smena_no_backdated_void BEFORE INSERT ON Storno
 WHEN EXISTS(SELECT 1 FROM Smena WHERE julianday(NEW.DatumVreme)>=julianday(Od) AND julianday(NEW.DatumVreme)<julianday(Do))
 BEGIN SELECT RAISE(ABORT,'Cannot add voids inside a closed period'); END;
CREATE VIEW StornoPregled AS
 SELECT v.*,n.SmetkaID,n.MasaID,m.Tip||m.Broj AS Masa,n.KelnerID,l.Ime AS KelnerIme,
 n.SifraPriNaracka,n.ImePriNaracka,n.BrojNaArtikli,a.Ime AS MenagerIme
 FROM Storno v JOIN Narachka n USING(NarachkaID) JOIN Masa m USING(MasaID)
 JOIN Lice l ON l.LiceID=n.KelnerID JOIN Lice a ON a.LiceID=v.MenagerID;
