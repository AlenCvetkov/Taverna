-- Read-only historical detail views, scoped to one paid receipt rather than table history.
CREATE VIEW SmetkaStavkiPregled AS
SELECT n.NarachkaID,n.SmetkaID,n.KelnerID,n.KelnerIme,n.ArticleID,
 n.BrojNaArtikli,n.Komentar,n.SifraPriNaracka,n.ImePriNaracka,n.CenaPriNaracka,
 n.DodadenoNa,n.Vkupno
FROM NarachkaPregled n JOIN Smetka s ON s.SmetkaID=n.SmetkaID
WHERE s.Plateno=1 AND s.Otkazana=0;

CREATE VIEW SmetkaDodatociPregled AS
SELECT n.SmetkaID,d.DodatokNaNarachkaID,d.NarachkaID,d.ArticleID,d.BrojPoEdinica,
 d.SifraPriNaracka,d.ImePriNaracka,d.CenaPriNaracka
FROM DodatokNaNarachka d JOIN Narachka n ON n.NarachkaID=d.NarachkaID
JOIN Smetka s ON s.SmetkaID=n.SmetkaID
WHERE s.Plateno=1 AND s.Otkazana=0;
