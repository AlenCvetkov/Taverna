-- One fact row per sold main item or addon, using immutable order prices.
CREATE VIEW ProdadeniArtikliPregled AS
SELECT n.SmetkaID,n.NarachkaID AS IzvorID,'article' AS Vid,n.ArticleID,
 n.BrojNaArtikli AS Kolicina,n.BrojNaArtikli*n.CenaPriNaracka AS Iznos,s.NaplatenoNa
FROM Narachka n JOIN Smetka s ON s.SmetkaID=n.SmetkaID
WHERE s.Plateno=1 AND s.Otkazana=0
UNION ALL
SELECT n.SmetkaID,d.DodatokNaNarachkaID AS IzvorID,'addon' AS Vid,d.ArticleID,
 n.BrojNaArtikli*d.BrojPoEdinica AS Kolicina,
 n.BrojNaArtikli*d.BrojPoEdinica*d.CenaPriNaracka AS Iznos,s.NaplatenoNa
FROM DodatokNaNarachka d JOIN Narachka n ON n.NarachkaID=d.NarachkaID
JOIN Smetka s ON s.SmetkaID=n.SmetkaID
WHERE s.Plateno=1 AND s.Otkazana=0;
